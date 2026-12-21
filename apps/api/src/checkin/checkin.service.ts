import { randomUUID } from "node:crypto";

import {
  dataLocalHoje,
  deveOferecerAjuda,
  somarDias,
  type CheckinResposta,
  type CheckinSalvoResposta,
  type EditarCheckinEntrada,
  type FiltroCheckins,
  type ItemSync,
  type NovoCheckinEntrada,
  type ResultadoSync,
} from "@mef/shared";
import { HttpException, HttpStatus, Inject, Injectable } from "@nestjs/common";

import { AuditService } from "../audit/audit.service.js";
import { erroApi } from "../common/error.filter.js";
import { ENV, type Env } from "../config/env.js";
import type { DailyCheckin } from "../generated/prisma/client.js";
import { PrismaService } from "../prisma/prisma.service.js";
import { Cifra } from "./cifra.js";
import { ConsentService } from "./consent.service.js";

/** Maior intervalo pedido de uma vez no histórico. */
export const MAX_DIAS_HISTORICO = 366;

const naoEncontrado = () => erroApi(HttpStatus.NOT_FOUND, "checkin_not_found", "Check-in não encontrado.");

const paraData = (s: string): Date => new Date(`${s}T00:00:00Z`);
const deData = (d: Date): string => d.toISOString().slice(0, 10);

@Injectable()
export class CheckinService {
  private readonly cifra: Cifra;

  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
    private readonly consentimentos: ConsentService,
    @Inject(ENV) env: Env,
  ) {
    this.cifra = new Cifra(env.NOTES_ENCRYPTION_KEY);
  }

  /**
   * Cria o check-in do dia; se já existe um no mesmo dia (ou o mesmo id), vira edição.
   * O dono vem sempre do token. Um id que pertence a outra pessoa é recusado sem revelar nada sobre ele.
   */
  async salvar(userId: string, dados: NovoCheckinEntrada): Promise<CheckinSalvoResposta> {
    const usuario = await this.usuarioAtivo(userId);
    await this.exigirConsentimento(userId);
    const r = await this.aplicar(userId, usuario.timezone, dados);
    return { checkin: r.checkin, supportPrompt: r.conflito ? false : await this.oferecerAjuda(userId, dados.notes) };
  }

  /**
   * Fila enviada pelo celular depois de ficar sem internet. Cada item é aplicado sozinho e de forma
   * idempotente (mesmo id reenviado não duplica); um item recusado não impede os outros.
   * O cartão de ajuda já foi oferecido no aparelho na hora do registro, então aqui não se repete.
   */
  async sincronizar(userId: string, itens: ItemSync[]): Promise<ResultadoSync[]> {
    const usuario = await this.usuarioAtivo(userId);
    const consentiu = await this.consentimentos.temAtivo(userId, "wellbeing_records");
    const resultados: ResultadoSync[] = [];
    for (const item of itens) {
      if (!consentiu) {
        resultados.push({ id: item.id, status: "rejected", code: "consent_required" });
        continue;
      }
      try {
        if (item.op === "delete") {
          const r = await this.prisma.dailyCheckin.deleteMany({ where: { id: item.id, userId } });
          if (r.count > 0) await this.audit.registrar("checkin_deleted", { userId, resourceType: "daily_checkin", resourceId: item.id });
          resultados.push({ id: item.id, status: "applied" });
        } else {
          const r = await this.aplicar(userId, usuario.timezone, { ...item.data, id: item.id, clientUpdatedAt: item.clientUpdatedAt });
          resultados.push({ id: item.id, status: r.conflito ? "conflict_server_newer" : "applied", checkin: r.checkin });
        }
      } catch (e) {
        const corpo = e instanceof HttpException ? (e.getResponse() as { code?: unknown }) : null;
        if (!corpo) throw e;
        resultados.push({ id: item.id, status: "rejected", code: typeof corpo.code === "string" ? corpo.code : "rejected" });
      }
    }
    return resultados;
  }

  private async aplicar(userId: string, timezone: string, dados: NovoCheckinEntrada): Promise<{ checkin: CheckinResposta; conflito: boolean }> {
    if (dados.localDate > somarDias(dataLocalHoje(timezone), 1)) {
      throw erroApi(HttpStatus.UNPROCESSABLE_ENTITY, "date_in_future", "Não dá para registrar um dia que ainda não chegou.");
    }

    const porId = dados.id ? await this.prisma.dailyCheckin.findUnique({ where: { id: dados.id } }) : null;
    if (porId && porId.userId !== userId) throw erroApi(HttpStatus.CONFLICT, "checkin_id_conflict", "Não foi possível salvar. Tente de novo.");
    const doDia = await this.prisma.dailyCheckin.findUnique({ where: { userId_localDate: { userId, localDate: paraData(dados.localDate) } } });
    const existente = doDia ?? (porId && deData(porId.localDate) === dados.localDate ? porId : null);

    const clientUpdatedAt = dados.clientUpdatedAt ? new Date(dados.clientUpdatedAt) : null;
    const conteudo = {
      focusScore: dados.focusScore,
      energyScore: dados.energyScore,
      mood: dados.mood,
      sleepBand: dados.sleepBand,
      execution: dados.execution,
      notesEncrypted: dados.notes ? this.cifra.cifrar(dados.notes) : null,
      clientUpdatedAt,
    };

    let salvo: DailyCheckin;
    if (existente) {
      // envio atrasado (feito offline antes da última edição) não sobrescreve o que já está salvo
      if (clientUpdatedAt && existente.clientUpdatedAt && clientUpdatedAt < existente.clientUpdatedAt) {
        return { checkin: this.paraResposta(existente), conflito: true };
      }
      salvo = await this.prisma.dailyCheckin.update({ where: { id: existente.id }, data: conteudo });
    } else if (porId) {
      // mesmo id, outro dia: o registro mudou de data
      salvo = await this.prisma.dailyCheckin.update({ where: { id: porId.id }, data: { ...conteudo, localDate: paraData(dados.localDate) } });
    } else {
      salvo = await this.prisma.dailyCheckin.create({
        data: { id: dados.id ?? randomUUID(), userId, localDate: paraData(dados.localDate), ...conteudo },
      });
    }
    return { checkin: this.paraResposta(salvo), conflito: false };
  }

  async listar(userId: string, filtro: FiltroCheckins): Promise<CheckinResposta[]> {
    const usuario = await this.usuarioAtivo(userId);
    const ate = filtro.to ?? somarDias(dataLocalHoje(usuario.timezone), 1);
    const de = filtro.from ?? somarDias(ate, -30);
    if (somarDias(de, MAX_DIAS_HISTORICO) < ate) {
      throw erroApi(HttpStatus.UNPROCESSABLE_ENTITY, "range_too_large", `Escolha um período de até ${MAX_DIAS_HISTORICO} dias.`);
    }
    const lista = await this.prisma.dailyCheckin.findMany({
      where: { userId, localDate: { gte: paraData(de), lte: paraData(ate) } },
      orderBy: { localDate: "desc" },
    });
    return lista.map((c) => this.paraResposta(c));
  }

  async obter(userId: string, id: string): Promise<CheckinResposta> {
    await this.usuarioAtivo(userId);
    return this.paraResposta(await this.doUsuario(userId, id));
  }

  async editar(userId: string, id: string, dados: EditarCheckinEntrada): Promise<CheckinSalvoResposta> {
    await this.usuarioAtivo(userId);
    await this.exigirConsentimento(userId);
    const atual = await this.doUsuario(userId, id);
    const clientUpdatedAt = dados.clientUpdatedAt ? new Date(dados.clientUpdatedAt) : undefined;
    if (clientUpdatedAt && atual.clientUpdatedAt && clientUpdatedAt < atual.clientUpdatedAt) {
      return { checkin: this.paraResposta(atual), supportPrompt: false };
    }
    const salvo = await this.prisma.dailyCheckin.update({
      where: { id: atual.id },
      data: {
        focusScore: dados.focusScore,
        energyScore: dados.energyScore,
        mood: dados.mood,
        sleepBand: dados.sleepBand,
        execution: dados.execution,
        ...(dados.notes !== undefined ? { notesEncrypted: dados.notes ? this.cifra.cifrar(dados.notes) : null } : {}),
        ...(clientUpdatedAt ? { clientUpdatedAt } : {}),
      },
    });
    return { checkin: this.paraResposta(salvo), supportPrompt: await this.oferecerAjuda(userId, dados.notes) };
  }

  /** Exclusão definitiva: o registro some do banco (não fica cópia "apagada"). */
  async excluir(userId: string, id: string): Promise<void> {
    await this.usuarioAtivo(userId);
    const atual = await this.doUsuario(userId, id);
    await this.prisma.dailyCheckin.delete({ where: { id: atual.id } });
    await this.audit.registrar("checkin_deleted", { userId, resourceType: "daily_checkin", resourceId: atual.id });
  }

  private async doUsuario(userId: string, id: string): Promise<DailyCheckin> {
    // mesmo "não encontrado" para id inexistente e id de outra pessoa
    const c = await this.prisma.dailyCheckin.findFirst({ where: { id, userId } });
    if (!c) throw naoEncontrado();
    return c;
  }

  private async usuarioAtivo(userId: string) {
    const u = await this.prisma.user.findUnique({ where: { id: userId }, select: { timezone: true, deletionRequestedAt: true } });
    if (!u || u.deletionRequestedAt) throw erroApi(HttpStatus.UNAUTHORIZED, "session_expired", "Sua sessão expirou. Entre de novo.");
    return u;
  }

  private async exigirConsentimento(userId: string): Promise<void> {
    if (!(await this.consentimentos.temAtivo(userId, "wellbeing_records"))) {
      throw erroApi(HttpStatus.FORBIDDEN, "consent_required", "Para registrar check-ins, aceite o uso dos seus registros de bem-estar.");
    }
  }

  /** Protocolo de risco: só oferece a tela de ajuda. Não guarda o motivo nem o texto; audita apenas que o cartão apareceu. */
  private async oferecerAjuda(userId: string, texto: string | null | undefined): Promise<boolean> {
    if (!deveOferecerAjuda(texto)) return false;
    await this.audit.registrar("support_prompt_shown", { userId, metadata: { origin: "free_text" } });
    return true;
  }

  private paraResposta(c: DailyCheckin): CheckinResposta {
    return {
      id: c.id,
      localDate: deData(c.localDate),
      focusScore: c.focusScore,
      energyScore: c.energyScore,
      mood: c.mood,
      sleepBand: c.sleepBand,
      execution: c.execution,
      notes: c.notesEncrypted ? this.cifra.decifrar(c.notesEncrypted) : null,
      createdAt: c.createdAt.toISOString(),
      updatedAt: c.updatedAt.toISOString(),
    };
  }
}
