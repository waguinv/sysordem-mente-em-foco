import { Injectable, Logger } from "@nestjs/common";

import { PrismaService } from "../prisma/prisma.service.js";

/** Ações auditadas. Metadados só técnicos: nunca texto do usuário, senha, token ou e-mail. */
export type AcaoAuditoria =
  | "user_registered"
  | "login_succeeded"
  | "login_failed"
  | "session_refreshed"
  | "refresh_reuse_detected"
  | "logout"
  | "password_reset_requested"
  | "password_reset_completed"
  | "support_ticket_created"
  | "support_event_applied"
  | "consent_granted"
  | "consent_revoked"
  | "checkin_deleted"
  | "project_deleted"
  | "task_deleted"
  | "obstacle_deleted"
  | "account_deletion_requested"
  | "account_deletion_denied"
  | "accounts_purged"
  | "audit_purged"
  | "support_prompt_shown";

@Injectable()
export class AuditService {
  private readonly logger = new Logger("Auditoria");

  constructor(private readonly prisma: PrismaService) {}

  async registrar(
    action: AcaoAuditoria,
    dados: { userId?: string | null; resourceType?: string; resourceId?: string; metadata?: Record<string, string | number | boolean> } = {},
  ): Promise<void> {
    try {
      await this.prisma.auditEvent.create({
        data: {
          action,
          userId: dados.userId ?? null,
          resourceType: dados.resourceType ?? null,
          resourceId: dados.resourceId ?? null,
          metadata: dados.metadata ?? undefined,
        },
      });
    } catch (e) {
      // auditoria nunca derruba a operação principal
      this.logger.warn(`falha ao registrar auditoria acao=${action} tipo=${e instanceof Error ? e.constructor.name : "desconhecido"}`);
    }
  }
}
