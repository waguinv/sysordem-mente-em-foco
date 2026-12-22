import { HttpStatus } from "@nestjs/common";

import type { PrismaService } from "../prisma/prisma.service.js";
import { erroApi } from "./error.filter.js";

/** Confere que a conta do token ainda existe e não pediu exclusão. */
export async function usuarioAtivo(prisma: PrismaService, userId: string): Promise<{ timezone: string }> {
  const u = await prisma.user.findUnique({ where: { id: userId }, select: { timezone: true, deletionRequestedAt: true } });
  if (!u || u.deletionRequestedAt) throw erroApi(HttpStatus.UNAUTHORIZED, "session_expired", "Sua sessão expirou. Entre de novo.");
  return { timezone: u.timezone };
}
