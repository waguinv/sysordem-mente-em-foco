import type { Prisma } from "../generated/prisma/client.js";
import type { PrismaService } from "../prisma/prisma.service.js";

/** Uma alteração por vez para cada conta: evita estados duplicados com pedidos simultâneos. */
export function comTrava<T>(prisma: PrismaService, userId: string, acao: (tx: Prisma.TransactionClient) => Promise<T>): Promise<T> {
  return prisma.$transaction(async (tx) => {
    await tx.$queryRaw`SELECT id FROM users WHERE id = ${userId}::uuid FOR UPDATE`;
    return acao(tx);
  });
}
