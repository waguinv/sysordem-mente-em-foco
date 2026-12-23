import {
  cadastroSchema,
  esqueciSenhaSchema,
  loginSchema,
  redefinirSenhaSchema,
  type CadastroEntrada,
  type EsqueciSenhaEntrada,
  type LoginEntrada,
  type RedefinirSenhaEntrada,
  type TokensResposta,
} from "@mef/shared";
import { Body, Controller, HttpCode, HttpStatus, Post, Req, Res } from "@nestjs/common";
import { ApiTags } from "@nestjs/swagger";
import { hours, minutes, SkipThrottle, Throttle } from "@nestjs/throttler";
import type { Request, Response } from "express";

import { ZodPipe } from "../common/zod.pipe.js";
import { AuthService } from "./auth.service.js";
import { SessaoWeb } from "./sessao-web.js";

@ApiTags("auth")
@Controller("auth")
export class AuthController {
  constructor(
    private readonly auth: AuthService,
    private readonly web: SessaoWeb,
  ) {}

  @SkipThrottle({ account: true })
  @Throttle({ default: { limit: 10, ttl: hours(1) } })
  @Post("register")
  async cadastrar(
    @Body(new ZodPipe(cadastroSchema)) dados: CadastroEntrada,
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ): Promise<TokensResposta> {
    return this.web.entregar(req, res, await this.auth.cadastrar(dados));
  }

  @Throttle({ default: { limit: 30, ttl: minutes(15) }, account: { limit: 5, ttl: minutes(15) } })
  @HttpCode(HttpStatus.OK)
  @Post("login")
  async entrar(
    @Body(new ZodPipe(loginSchema)) dados: LoginEntrada,
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ): Promise<TokensResposta> {
    return this.web.entregar(req, res, await this.auth.entrar(dados));
  }

  @SkipThrottle({ account: true })
  @HttpCode(HttpStatus.OK)
  @Post("refresh")
  async renovar(@Body() corpo: unknown, @Req() req: Request, @Res({ passthrough: true }) res: Response): Promise<TokensResposta> {
    return this.web.entregar(req, res, await this.auth.renovar(this.web.ler(req, corpo), this.web.eWeb(req)));
  }

  @SkipThrottle({ account: true })
  @HttpCode(HttpStatus.NO_CONTENT)
  @Post("logout")
  async sair(@Body() corpo: unknown, @Req() req: Request, @Res({ passthrough: true }) res: Response): Promise<void> {
    if (this.web.eWeb(req) && !this.web.temCookie(req)) return;
    await this.auth.sair(this.web.ler(req, corpo));
    this.web.limpar(req, res);
  }

  @Throttle({ default: { limit: 10, ttl: hours(1) }, account: { limit: 3, ttl: hours(1) } })
  @HttpCode(HttpStatus.ACCEPTED)
  @Post("password/forgot")
  async esqueciSenha(@Body(new ZodPipe(esqueciSenhaSchema)) dados: EsqueciSenhaEntrada): Promise<{ message: string }> {
    await this.auth.esqueciSenha(dados);
    return { message: "Se houver uma conta com este e-mail, enviaremos as instruções." };
  }

  @SkipThrottle({ account: true })
  @Throttle({ default: { limit: 10, ttl: hours(1) } })
  @HttpCode(HttpStatus.NO_CONTENT)
  @Post("password/reset")
  async redefinirSenha(@Body(new ZodPipe(redefinirSenhaSchema)) dados: RedefinirSenhaEntrada): Promise<void> {
    await this.auth.redefinirSenha(dados);
  }
}
