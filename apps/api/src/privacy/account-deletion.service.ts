import { dataLocalHoje, DIAS_ATE_APAGAR_CONTA, type ExclusaoResposta, type LoginEntrada } from "@mef/shared";
import { HttpStatus, Inject, Injectable, Logger, type OnModuleDestroy, type OnModuleInit } from "@nestjs/common";

import { AuditService } from "../audit/audit.service.js";
import { conferirSenha, HASH_FALSO } from "../auth/password.js";
import { erroApi } from "../common/error.filter.js";
import { comTrava } from "../common/trava.js";
import { ENV, type Env } from "../config/env.js";
import { PrismaService } from "../prisma/prisma.service.js";

const HORA_MS = 3_600_000;
const PRAZO_MS = DIAS_ATE_APAGAR_CONTA * 24 * HORA_MS;

/**
 * Exclusão de conta pedida pela própria pessoa: desativa na hora e, passado o prazo, apaga de vez.
 * A rotina só alcança contas com pedido de exclusão registrado e vencido.
 */
@Injectable()
export class AccountDeletionService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger("Exclusao");
  private timer: NodeJS.Timeout | null = null;

  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
    @Inject(ENV) private readonly env: Env,
  ) {}

  onModuleInit(): void {
    if (this.env.NODE_ENV === "test") return;
    void this.rodar();
    this.timer = setInterval(() => void this.rodar(), HORA_MS);
    this.timer.unref();
  }

  onModuleDestroy(): void {
    if (this.timer) clearInterval(this.timer);
  }

  /** Conta aberta no app: confere a senha de novo. 422 (e não 401) para o app não achar que a sessão caiu. */
  async pedirLogado(userId: string, senha: string): Promise<ExclusaoResposta> {
    const u = await this.prisma.user.findUniqueOrThrow({ where: { id: userId } });
    if (!(await conferirSenha(senha, u.passwordHash))) {
      await this.audit.registrar("account_deletion_denied", { userId });
      throw erroApi(HttpStatus.UNPROCESSABLE_ENTITY, "invalid_password", "Senha incorreta. Sua conta não foi excluída.");
    }
    return this.desativar(u.id, u.timezone);
  }

  /** Página pública: mesma resposta para senha errada, conta inexistente ou já excluída. */
  async pedirPublico(dados: LoginEntrada): Promise<ExclusaoResposta> {
    const u = await this.prisma.user.findUnique({ where: { email: dados.email } });
    const ativo = u && !u.deletionRequestedAt ? u : null;
    const ok = await conferirSenha(dados.password, ativo?.passwordHash ?? HASH_FALSO);
    if (!ativo || !ok) {
      await this.audit.registrar("account_deletion_denied", { userId: ativo?.id ?? null });
      throw erroApi(HttpStatus.UNAUTHORIZED, "invalid_credentials", "E-mail ou senha incorretos.");
    }
    return this.desativar(ativo.id, ativo.timezone);
  }

  private async desativar(userId: string, timezone: string): Promise<ExclusaoResposta> {
    const agora = new Date();
    const pedidoEm = await comTrava(this.prisma, userId, async (tx) => {
      // pedidos simultâneos: vale a data do primeiro
      await tx.user.updateMany({ where: { id: userId, deletionRequestedAt: null }, data: { deletionRequestedAt: agora } });
      await tx.session.updateMany({ where: { userId, revokedAt: null }, data: { revokedAt: agora } });
      await tx.passwordResetToken.deleteMany({ where: { userId } });
      return (await tx.user.findUniqueOrThrow({ where: { id: userId } })).deletionRequestedAt ?? agora;
    });
    await this.audit.registrar("account_deletion_requested", { userId });
    // a rotina passa de hora em hora: a data informada já conta essa folga
    return { purgeDate: dataLocalHoje(timezone, new Date(pedidoEm.getTime() + PRAZO_MS + HORA_MS)) };
  }

  private async rodar(): Promise<void> {
    try {
      const n = await this.apagarVencidas();
      if (n > 0) this.logger.log(`contas apagadas de vez: ${n}`);
    } catch (e) {
      this.logger.error(`falha ao apagar contas vencidas tipo=${e instanceof Error ? e.constructor.name : "desconhecido"}`);
    }
  }

  /** Apaga de vez as contas com prazo vencido; os registros ligados a elas somem junto (cascata no banco). */
  async apagarVencidas(agora: Date = new Date()): Promise<number> {
    const limite = new Date(agora.getTime() - PRAZO_MS);
    const vencidas = await this.prisma.user.findMany({ where: { deletionRequestedAt: { lte: limite } }, select: { id: true }, take: 100 });
    let apagadas = 0;
    for (const { id } of vencidas) {
      apagadas += await this.prisma.$transaction(async (tx) => {
        const { count } = await tx.user.deleteMany({ where: { id, deletionRequestedAt: { lte: limite } } });
        // a auditoria continua, mas sem nada que aponte para a pessoa
        if (count > 0) await tx.auditEvent.updateMany({ where: { userId: id }, data: { userId: null, resourceId: null } });
        return count;
      });
    }
    if (apagadas > 0) await this.audit.registrar("accounts_purged", { metadata: { count: apagadas } });
    return apagadas;
  }
}
