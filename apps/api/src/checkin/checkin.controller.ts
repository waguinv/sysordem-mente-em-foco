import {
  consentimentoSchema,
  editarCheckinSchema,
  filtroCheckinsSchema,
  novoCheckinSchema,
  type CheckinResposta,
  type CheckinSalvoResposta,
  type ConsentimentoEntrada,
  type ConsentimentoResposta,
  type EditarCheckinEntrada,
  type FiltroCheckins,
  type NovoCheckinEntrada,
} from "@mef/shared";
import { Body, Controller, Delete, Get, HttpCode, HttpStatus, Param, ParseUUIDPipe, Patch, Post, Put, Query, UseGuards } from "@nestjs/common";
import { ApiBearerAuth, ApiTags } from "@nestjs/swagger";
import { SkipThrottle } from "@nestjs/throttler";

import { AuthGuard, UsuarioId } from "../auth/auth.guard.js";
import { erroApi } from "../common/error.filter.js";
import { ZodPipe } from "../common/zod.pipe.js";
import { CheckinService } from "./checkin.service.js";
import { ConsentService } from "./consent.service.js";

const idValido = new ParseUUIDPipe({ exceptionFactory: () => erroApi(HttpStatus.NOT_FOUND, "checkin_not_found", "Check-in não encontrado.") });

@ApiTags("checkins")
@ApiBearerAuth()
@UseGuards(AuthGuard)
@SkipThrottle({ account: true })
@Controller("checkins")
export class CheckinController {
  constructor(private readonly checkins: CheckinService) {}

  @Post()
  salvar(@UsuarioId() userId: string, @Body(new ZodPipe(novoCheckinSchema)) dados: NovoCheckinEntrada): Promise<CheckinSalvoResposta> {
    return this.checkins.salvar(userId, dados);
  }

  @Get()
  listar(@UsuarioId() userId: string, @Query(new ZodPipe(filtroCheckinsSchema)) filtro: FiltroCheckins): Promise<CheckinResposta[]> {
    return this.checkins.listar(userId, filtro);
  }

  @Get(":id")
  obter(@UsuarioId() userId: string, @Param("id", idValido) id: string): Promise<CheckinResposta> {
    return this.checkins.obter(userId, id);
  }

  @Patch(":id")
  editar(
    @UsuarioId() userId: string,
    @Param("id", idValido) id: string,
    @Body(new ZodPipe(editarCheckinSchema)) dados: EditarCheckinEntrada,
  ): Promise<CheckinSalvoResposta> {
    return this.checkins.editar(userId, id, dados);
  }

  @Delete(":id")
  @HttpCode(HttpStatus.NO_CONTENT)
  excluir(@UsuarioId() userId: string, @Param("id", idValido) id: string): Promise<void> {
    return this.checkins.excluir(userId, id);
  }
}

@ApiTags("me")
@ApiBearerAuth()
@UseGuards(AuthGuard)
@SkipThrottle({ account: true })
@Controller("me/consents")
export class ConsentController {
  constructor(private readonly consentimentos: ConsentService) {}

  @Get()
  listar(@UsuarioId() userId: string): Promise<ConsentimentoResposta[]> {
    return this.consentimentos.listar(userId);
  }

  @Put()
  definir(@UsuarioId() userId: string, @Body(new ZodPipe(consentimentoSchema)) dados: ConsentimentoEntrada): Promise<ConsentimentoResposta[]> {
    return this.consentimentos.definir(userId, dados);
  }
}
