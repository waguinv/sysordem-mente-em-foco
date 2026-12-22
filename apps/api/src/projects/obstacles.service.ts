import { randomUUID } from "node:crypto";

import {
  MAX_DIAS_RETOMADA,
  VERSAO_REGISTROS_BEM_ESTAR,
  type NovoObstaculoEntrada,
  type ObstaculoResposta,
  type TarefaSalvaResposta,
} from "@mef/shared";
import { HttpStatus, Inject, Injectable } from "@nestjs/common";

import { AuditService } from "../audit/audit.service.js";
import { Cifra } from "../checkin/cifra.js";
import { ConsentService } from "../checkin/consent.service.js";
import { oferecerAjuda } from "../common/ajuda.js";
import { erroApi } from "../common/error.filter.js";
import { comTrava } from "../common/trava.js";
import { usuarioAtivo } from "../common/usuario-ativo.js";
import { ENV, type Env } from "../config/env.js";
import type { Obstacle } from "../generated/prisma/client.js";
import { PrismaService } from "../prisma/prisma.service.js";
import { tarefaNaoEncontrada, tarefaParaResposta } from "./projects.service.js";

/** Protocolo de retomada: o que travou, o próximo passo e quando retomar. A descrição vai cifrada para o banco. */
@Injectable()
export class ObstaclesService {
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
   * Registra o obstáculo e deixa a tarefa travada, com a próxima ação e o horário de retomada.
   * Só há um obstáculo aberto por tarefa: registrar de novo atualiza o que está aberto.
   */
  async registrar(userId: string, taskId: string, dados: NovoObstaculoEntrada): Promise<TarefaSalvaResposta> {
    await usuarioAtivo(this.prisma, userId);
    // o texto do consentimento só cita obstáculos a partir da versão atual: aceite antigo não vale aqui
    if (!(await this.consentimentos.temAtivo(userId, "wellbeing_records", VERSAO_REGISTROS_BEM_ESTAR))) {
      throw erroApi(HttpStatus.FORBIDDEN, "consent_required", "Para registrar o que travou, aceite o uso dos seus registros de bem-estar.");
    }
    const resumeAt = dados.resumeAt ? new Date(dados.resumeAt) : null;
    if (resumeAt && resumeAt.getTime() > Date.now() + MAX_DIAS_RETOMADA * 86_400_000) {
      throw erroApi(HttpStatus.UNPROCESSABLE_ENTITY, "resume_too_far", `Escolha um horário nos próximos ${MAX_DIAS_RETOMADA} dias.`);
    }
    const tarefa = await comTrava(this.prisma, userId, async (tx) => {
      const atual = await tx.task.findFirst({ where: { id: taskId, userId } });
      if (!atual) throw tarefaNaoEncontrada();
      const mesmoId = dados.id ? await tx.obstacle.findUnique({ where: { id: dados.id } }) : null;
      if (mesmoId) {
        if (mesmoId.userId !== userId || mesmoId.taskId !== taskId) {
          throw erroApi(HttpStatus.CONFLICT, "id_conflict", "Não foi possível salvar. Tente de novo.");
        }
        // reenvio de um obstáculo já resolvido não trava a tarefa outra vez
        if (mesmoId.resolvedAt) return atual;
      }
      const conteudo = {
        category: dados.category,
        descriptionEncrypted: dados.description ? this.cifra.cifrar(dados.description) : null,
        nextStep: dados.nextStep,
      };
      const aberto = await tx.obstacle.findFirst({ where: { taskId, userId, resolvedAt: null } });
      if (aberto) await tx.obstacle.update({ where: { id: aberto.id }, data: conteudo });
      else await tx.obstacle.create({ data: { id: dados.id ?? randomUUID(), userId, taskId, ...conteudo } });
      return tx.task.update({ where: { id: taskId }, data: { status: "blocked", completedAt: null, nextAction: dados.nextStep, resumeAt } });
    });
    return { task: tarefaParaResposta(tarefa), supportPrompt: await oferecerAjuda(this.audit, userId, dados.description, dados.nextStep) };
  }

  async listar(userId: string, taskId: string): Promise<ObstaculoResposta[]> {
    await usuarioAtivo(this.prisma, userId);
    const tarefa = await this.prisma.task.findFirst({ where: { id: taskId, userId }, include: { obstacles: { orderBy: { occurredAt: "desc" } } } });
    if (!tarefa) throw tarefaNaoEncontrada();
    return tarefa.obstacles.map((o) => this.paraResposta(o));
  }

  /** Exclusão definitiva do registro; a tarefa continua como está. */
  async excluir(userId: string, id: string): Promise<void> {
    await usuarioAtivo(this.prisma, userId);
    const r = await this.prisma.obstacle.deleteMany({ where: { id, userId } });
    if (r.count === 0) throw erroApi(HttpStatus.NOT_FOUND, "obstacle_not_found", "Registro não encontrado.");
    await this.audit.registrar("obstacle_deleted", { userId, resourceType: "obstacle", resourceId: id });
  }

  private paraResposta(o: Obstacle): ObstaculoResposta {
    return {
      id: o.id,
      taskId: o.taskId,
      category: o.category,
      description: o.descriptionEncrypted ? this.cifra.decifrar(o.descriptionEncrypted) : null,
      nextStep: o.nextStep,
      occurredAt: o.occurredAt.toISOString(),
      resolvedAt: o.resolvedAt?.toISOString() ?? null,
    };
  }
}
