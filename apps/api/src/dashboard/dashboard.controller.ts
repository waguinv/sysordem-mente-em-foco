import { filtroPainelSchema, type FiltroPainel, type PainelResposta } from "@mef/shared";
import { Controller, Get, Query, UseGuards } from "@nestjs/common";
import { ApiBearerAuth, ApiTags } from "@nestjs/swagger";
import { SkipThrottle } from "@nestjs/throttler";

import { AuthGuard, UsuarioId } from "../auth/auth.guard.js";
import { ZodPipe } from "../common/zod.pipe.js";
import { DashboardService } from "./dashboard.service.js";

@ApiTags("dashboard")
@ApiBearerAuth()
@UseGuards(AuthGuard)
@SkipThrottle({ account: true })
@Controller("dashboard")
export class DashboardController {
  constructor(private readonly painel: DashboardService) {}

  @Get()
  obter(@UsuarioId() userId: string, @Query(new ZodPipe(filtroPainelSchema)) _filtro: FiltroPainel): Promise<PainelResposta> {
    return this.painel.obter(userId);
  }
}
