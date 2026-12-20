import {
  eventoCentralSchema,
  novoChamadoSchema,
  type ChamadoResposta,
  type NovoChamadoEntrada,
} from "@mef/shared";
import { Body, Controller, Get, Headers, HttpCode, HttpStatus, Inject, Post, type RawBodyRequest, Req, UseGuards } from "@nestjs/common";
import { ApiBearerAuth, ApiExcludeEndpoint, ApiTags } from "@nestjs/swagger";
import { hours, SkipThrottle, Throttle } from "@nestjs/throttler";
import type { Request } from "express";

import { AuthGuard, UsuarioId } from "../auth/auth.guard.js";
import { erroApi } from "../common/error.filter.js";
import { ZodPipe } from "../common/zod.pipe.js";
import { ENV, type Env } from "../config/env.js";
import { conferirAssinatura } from "./central-signature.js";
import { SupportService } from "./support.service.js";

@ApiTags("support")
@Controller("support")
export class SupportController {
  constructor(
    private readonly suporte: SupportService,
    @Inject(ENV) private readonly env: Env,
  ) {}

  @ApiBearerAuth()
  @UseGuards(AuthGuard)
  @SkipThrottle({ account: true })
  @Throttle({ default: { limit: 10, ttl: hours(1) } })
  @Post("tickets")
  criar(@UsuarioId() userId: string, @Body(new ZodPipe(novoChamadoSchema)) dados: NovoChamadoEntrada) {
    return this.suporte.criar(userId, dados);
  }

  @ApiBearerAuth()
  @UseGuards(AuthGuard)
  @SkipThrottle({ account: true })
  @Get("tickets")
  listar(@UsuarioId() userId: string): Promise<ChamadoResposta[]> {
    return this.suporte.listar(userId);
  }

  /** Central SysOrdem → MEF: situação e resposta do chamado (`sysordem.support.event/v1`), assinado com HMAC. */
  @ApiExcludeEndpoint()
  @SkipThrottle({ account: true })
  @HttpCode(HttpStatus.NO_CONTENT)
  @Post("central/events")
  async evento(
    @Req() req: RawBodyRequest<Request>,
    @Headers("x-sysordem-timestamp") ts: string | undefined,
    @Headers("x-sysordem-signature") assinatura: string | undefined,
  ): Promise<void> {
    const segredo = this.env.SUPPORT_CENTRAL_SECRET;
    if (!segredo) throw erroApi(HttpStatus.NOT_FOUND, "not_found", "Não encontrado.");
    const bruto = req.rawBody?.toString("utf8") ?? "";
    if (!conferirAssinatura(segredo, ts, assinatura, bruto)) {
      throw erroApi(HttpStatus.UNAUTHORIZED, "invalid_signature", "Assinatura inválida.");
    }
    let json: unknown;
    try {
      json = JSON.parse(bruto);
    } catch {
      throw erroApi(HttpStatus.UNPROCESSABLE_ENTITY, "validation_error", "Corpo inválido.");
    }
    await this.suporte.aplicarEvento(new ZodPipe(eventoCentralSchema).transform(json));
  }
}
