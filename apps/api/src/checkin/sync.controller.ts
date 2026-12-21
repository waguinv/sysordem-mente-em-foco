import { syncSchema, type ResultadoSync, type SyncEntrada } from "@mef/shared";
import { Body, Controller, HttpCode, HttpStatus, Post, UseGuards } from "@nestjs/common";
import { ApiBearerAuth, ApiTags } from "@nestjs/swagger";
import { minutes, SkipThrottle, Throttle } from "@nestjs/throttler";

import { AuthGuard, UsuarioId } from "../auth/auth.guard.js";
import { ZodPipe } from "../common/zod.pipe.js";
import { CheckinService } from "./checkin.service.js";

/** Recebe a fila de alterações feitas sem internet e devolve o resultado de cada item. */
@ApiTags("sync")
@ApiBearerAuth()
@UseGuards(AuthGuard)
@SkipThrottle({ account: true })
@Controller("sync")
export class SyncController {
  constructor(private readonly checkins: CheckinService) {}

  @Throttle({ default: { limit: 30, ttl: minutes(1) } })
  @Post()
  @HttpCode(HttpStatus.OK)
  async sincronizar(@UsuarioId() userId: string, @Body(new ZodPipe(syncSchema)) dados: SyncEntrada): Promise<{ results: ResultadoSync[] }> {
    return { results: await this.checkins.sincronizar(userId, dados.items) };
  }
}
