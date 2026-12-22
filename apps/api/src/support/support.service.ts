import { randomBytes } from "node:crypto";

import {
  codigoCompleto,
  deveOferecerAjuda,
  PRODUTO_CENTRAL,
  TELAS,
  type ChamadoResposta,
  type EventoCentralV1,
  type NovoChamadoEntrada,
  type TicketCentralV1,
} from "@mef/shared";
import { HttpStatus, Inject, Injectable, Logger, type OnModuleDestroy, type OnModuleInit } from "@nestjs/common";

import { AuditService } from "../audit/audit.service.js";
import { erroApi } from "../common/error.filter.js";
import { ENV, type Env } from "../config/env.js";
import type { SupportTicket, User } from "../generated/prisma/client.js";
import { PrismaService } from "../prisma/prisma.service.js";
import { assinar } from "./central-signature.js";

export const MAX_TENTATIVAS = 12;
const TIMEOUT_MS = 10_000;
const INTERVALO_FILA_MS = 30_000;

/** Espera antes da tentativa N (1, 2, 4… minutos, até 60), com variação aleatória de até 20%. */
export function esperaReenvio(tentativa: number, aleatorio: number = Math.random()): number {
  const minutos = Math.min(60, 2 ** Math.max(0, tentativa - 1));
  return Math.round(minutos * 60_000 * (1 + 0.2 * aleatorio));
}

export type ResultadoEnvio = "enviado" | "reenviar" | "falhou";

/** Classifica a resposta da Central conforme o contrato v1. */
export function classificarResposta(status: number): ResultadoEnvio {
  if (status === 200 || status === 201 || status === 202 || status === 409) return "enviado";
  if (status === 429 || status >= 500) return "reenviar";
  return "falhou";
}

@Injectable()
export class SupportService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger("Suporte");
  private timer: NodeJS.Timeout | null = null;
  private processando = false;

  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
    @Inject(ENV) private readonly env: Env,
  ) {}

  onModuleInit(): void {
    if (this.env.SUPPORT_SENDER_ENABLED && this.centralConfigurada()) {
      this.timer = setInterval(() => void this.processarFila(), INTERVALO_FILA_MS);
      this.timer.unref();
    }
  }

  onModuleDestroy(): void {
    if (this.timer) clearInterval(this.timer);
  }

  centralConfigurada(): boolean {
    return Boolean(this.env.SUPPORT_CENTRAL_URL && this.env.SUPPORT_CENTRAL_SECRET);
  }

  async criar(userId: string, dados: NovoChamadoEntrada): Promise<ChamadoResposta & { supportPrompt: boolean }> {
    const chamado = await this.prisma.supportTicket.create({
      data: {
        userId,
        protocol: `MEF-${randomBytes(3).toString("hex").toUpperCase()}`,
        screenCode: dados.screenCode,
        errorCode: dados.errorCode,
        clientVersion: dados.clientVersion,
        didWhat: dados.didWhat,
        expected: dados.expected,
        happened: dados.happened,
        nextAttemptAt: new Date(),
      },
      include: { user: true },
    });
    await this.audit.registrar("support_ticket_created", { userId, resourceType: "support_ticket", resourceId: chamado.id });

    let atual: SupportTicket = chamado;
    if (this.env.SUPPORT_SENDER_ENABLED && this.centralConfigurada()) atual = await this.enviar(chamado, chamado.user);

    const texto = `${dados.didWhat} ${dados.expected} ${dados.happened}`;
    return { ...paraResposta(atual), supportPrompt: deveOferecerAjuda(texto) };
  }

  async listar(userId: string): Promise<ChamadoResposta[]> {
    const lista = await this.prisma.supportTicket.findMany({ where: { userId }, orderBy: { createdAt: "desc" }, take: 50 });
    return lista.map(paraResposta);
  }

  /** Reenvia chamados pendentes cujo horário de nova tentativa chegou. */
  async processarFila(agora: Date = new Date()): Promise<number> {
    if (this.processando || !this.centralConfigurada()) return 0;
    this.processando = true;
    try {
      const pendentes = await this.prisma.supportTicket.findMany({
        where: { status: "PENDING", nextAttemptAt: { lte: agora }, user: { deletionRequestedAt: null } },
        include: { user: true },
        take: 20,
        orderBy: { nextAttemptAt: "asc" },
      });
      for (const c of pendentes) await this.enviar(c, c.user);
      return pendentes.length;
    } finally {
      this.processando = false;
    }
  }

  /** Aplica evento da Central. Eventos mais antigos que o último aplicado são ignorados. */
  async aplicarEvento(evento: EventoCentralV1): Promise<void> {
    const chamado = await this.prisma.supportTicket.findUnique({ where: { id: evento.ticket_id } });
    if (!chamado) throw erroApi(HttpStatus.NOT_FOUND, "ticket_not_found", "Chamado não encontrado.");
    const quando = new Date(evento.occurred_at);
    if (chamado.lastEventAt && quando < chamado.lastEventAt) return;
    await this.prisma.supportTicket.update({
      where: { id: chamado.id },
      data: {
        status: evento.status,
        centralRef: evento.central_ref,
        lastEventAt: quando,
        ...(evento.type === "replied" && evento.reply ? { lastReply: evento.reply } : {}),
      },
    });
    await this.audit.registrar("support_event_applied", {
      userId: chamado.userId,
      resourceType: "support_ticket",
      resourceId: chamado.id,
      metadata: { type: evento.type, status: evento.status },
    });
  }

  montarTicket(c: SupportTicket, user: User): TicketCentralV1 {
    const tela = c.screenCode ? TELAS.find((t) => t.codigo === c.screenCode) : undefined;
    return {
      schema: "sysordem.support.ticket/v1",
      product: PRODUTO_CENTRAL,
      instance: this.env.SUPPORT_INSTANCE_ID,
      ticket_id: c.id,
      protocol: c.protocol,
      created_at: c.createdAt.toISOString(),
      app_version: this.env.APP_VERSION,
      client_version: c.clientVersion,
      // venda direta ao usuário: cada assinante é o próprio "tenant" (alinhar com a Central)
      tenant: { id: user.id, name: "Assinante individual" },
      requester: { id: user.id, name: user.displayName, email: user.email, role: "assinante" },
      screen: tela
        ? { code: tela.codigo, name: tela.nome, module: tela.modulo, path: tela.rota, label: `${codigoCompleto(tela)} · ${tela.nome}` }
        : c.screenCode
          ? { code: c.screenCode, name: "Tela desconhecida", module: "—", path: null, label: c.screenCode }
          : null,
      error_code: c.errorCode,
      report: { did_what: c.didWhat, expected: c.expected, happened: c.happened },
    };
  }

  private async enviar(c: SupportTicket, user: User): Promise<SupportTicket> {
    const corpo = JSON.stringify(this.montarTicket(c, user));
    const ts = Math.floor(Date.now() / 1000);
    const tentativa = c.sendAttempts + 1;
    let resultado: ResultadoEnvio;
    let centralRef: string | null = null;
    try {
      const resp = await fetch(`${this.env.SUPPORT_CENTRAL_URL!.replace(/\/+$/, "")}/v1/tickets`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "Idempotency-Key": c.id,
          "X-SysOrdem-Product": PRODUTO_CENTRAL,
          "X-SysOrdem-Instance": this.env.SUPPORT_INSTANCE_ID,
          "X-SysOrdem-Timestamp": String(ts),
          "X-SysOrdem-Signature": assinar(this.env.SUPPORT_CENTRAL_SECRET!, ts, corpo),
        },
        body: corpo,
        signal: AbortSignal.timeout(TIMEOUT_MS),
      });
      resultado = classificarResposta(resp.status);
      if (resultado === "enviado") {
        const json: unknown = await resp.json().catch(() => null);
        const ref = (json as { central_ref?: unknown } | null)?.central_ref;
        centralRef = typeof ref === "string" ? ref.slice(0, 40) : null;
      } else if (resultado === "falhou") {
        this.logger.error(`central recusou o chamado status=${resp.status} protocolo=${c.protocol}`);
      }
    } catch {
      resultado = "reenviar";
    }

    if (resultado === "reenviar" && tentativa >= MAX_TENTATIVAS) resultado = "falhou";
    return this.prisma.supportTicket.update({
      where: { id: c.id },
      data: {
        sendAttempts: tentativa,
        status: resultado === "enviado" ? "SENT" : resultado === "falhou" ? "FAILED" : "PENDING",
        nextAttemptAt: resultado === "reenviar" ? new Date(Date.now() + esperaReenvio(tentativa)) : null,
        ...(centralRef ? { centralRef } : {}),
      },
    });
  }
}

function paraResposta(c: SupportTicket): ChamadoResposta {
  return {
    id: c.id,
    protocol: c.protocol,
    centralRef: c.centralRef,
    status: c.status,
    screenCode: c.screenCode,
    lastReply: c.lastReply,
    createdAt: c.createdAt.toISOString(),
    updatedAt: c.updatedAt.toISOString(),
  };
}
