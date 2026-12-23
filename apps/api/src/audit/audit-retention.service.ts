import { Inject, Injectable, Logger, type OnModuleDestroy, type OnModuleInit } from "@nestjs/common";

import { ENV, type Env } from "../config/env.js";
import { PrismaService } from "../prisma/prisma.service.js";
import { AuditService } from "./audit.service.js";

export const MESES_GUARDANDO_AUDITORIA = 12;
const DIA_MS = 24 * 3_600_000;

/** Tudo que foi registrado antes desta data já passou do prazo. */
export function limiteDaAuditoria(agora: Date): Date {
  const limite = new Date(agora);
  limite.setUTCMonth(limite.getUTCMonth() - MESES_GUARDANDO_AUDITORIA);
  return limite;
}

/** Apaga uma vez por dia os eventos de auditoria com mais de 12 meses. Não toca em nenhuma outra tabela. */
@Injectable()
export class AuditRetentionService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger("Retencao");
  private timer: NodeJS.Timeout | null = null;

  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
    @Inject(ENV) private readonly env: Env,
  ) {}

  onModuleInit(): void {
    if (this.env.NODE_ENV === "test") return;
    void this.rodar();
    this.timer = setInterval(() => void this.rodar(), DIA_MS);
    this.timer.unref();
  }

  onModuleDestroy(): void {
    if (this.timer) clearInterval(this.timer);
  }

  private async rodar(): Promise<void> {
    try {
      const n = await this.apagarAntigos();
      if (n > 0) this.logger.log(`eventos de auditoria apagados: ${n}`);
    } catch (e) {
      this.logger.error(`falha ao apagar auditoria antiga tipo=${e instanceof Error ? e.constructor.name : "desconhecido"}`);
    }
  }

  async apagarAntigos(agora: Date = new Date()): Promise<number> {
    const { count } = await this.prisma.auditEvent.deleteMany({ where: { createdAt: { lt: limiteDaAuditoria(agora) } } });
    // fica registrado que houve limpeza, só com a quantidade
    if (count > 0) await this.audit.registrar("audit_purged", { metadata: { count } });
    return count;
  }
}
