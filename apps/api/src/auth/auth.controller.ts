import {
  cadastroSchema,
  esqueciSenhaSchema,
  loginSchema,
  redefinirSenhaSchema,
  refreshSchema,
  type CadastroEntrada,
  type EsqueciSenhaEntrada,
  type LoginEntrada,
  type RedefinirSenhaEntrada,
  type RefreshEntrada,
  type TokensResposta,
} from "@mef/shared";
import { Body, Controller, HttpCode, HttpStatus, Post } from "@nestjs/common";
import { ApiTags } from "@nestjs/swagger";
import { hours, minutes, SkipThrottle, Throttle } from "@nestjs/throttler";

import { ZodPipe } from "../common/zod.pipe.js";
import { AuthService } from "./auth.service.js";

@ApiTags("auth")
@Controller("auth")
export class AuthController {
  constructor(private readonly auth: AuthService) {}

  @SkipThrottle({ account: true })
  @Throttle({ default: { limit: 10, ttl: hours(1) } })
  @Post("register")
  cadastrar(@Body(new ZodPipe(cadastroSchema)) dados: CadastroEntrada): Promise<TokensResposta> {
    return this.auth.cadastrar(dados);
  }

  @Throttle({ default: { limit: 30, ttl: minutes(15) }, account: { limit: 5, ttl: minutes(15) } })
  @HttpCode(HttpStatus.OK)
  @Post("login")
  entrar(@Body(new ZodPipe(loginSchema)) dados: LoginEntrada): Promise<TokensResposta> {
    return this.auth.entrar(dados);
  }

  @SkipThrottle({ account: true })
  @HttpCode(HttpStatus.OK)
  @Post("refresh")
  renovar(@Body(new ZodPipe(refreshSchema)) dados: RefreshEntrada): Promise<TokensResposta> {
    return this.auth.renovar(dados.refreshToken);
  }

  @SkipThrottle({ account: true })
  @HttpCode(HttpStatus.NO_CONTENT)
  @Post("logout")
  async sair(@Body(new ZodPipe(refreshSchema)) dados: RefreshEntrada): Promise<void> {
    await this.auth.sair(dados.refreshToken);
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
