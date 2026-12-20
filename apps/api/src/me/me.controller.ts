import type { UsuarioResposta } from "@mef/shared";
import { Controller, Get, HttpStatus, UseGuards } from "@nestjs/common";
import { ApiBearerAuth, ApiTags } from "@nestjs/swagger";

import { AuthGuard, UsuarioId } from "../auth/auth.guard.js";
import { erroApi } from "../common/error.filter.js";
import { PrismaService } from "../prisma/prisma.service.js";

@ApiTags("me")
@ApiBearerAuth()
@UseGuards(AuthGuard)
@Controller("me")
export class MeController {
  constructor(private readonly prisma: PrismaService) {}

  @Get()
  async me(@UsuarioId() userId: string): Promise<UsuarioResposta> {
    const u = await this.prisma.user.findUnique({ where: { id: userId } });
    if (!u || u.deletionRequestedAt) throw erroApi(HttpStatus.UNAUTHORIZED, "session_expired", "Sua sessão expirou. Entre de novo.");
    return { id: u.id, email: u.email, displayName: u.displayName, timezone: u.timezone };
  }
}
