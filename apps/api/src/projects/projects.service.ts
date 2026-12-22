import { randomUUID } from "node:crypto";

import {
  MAX_PROJETOS,
  MAX_TAREFAS_POR_PROJETO,
  ordenarTarefas,
  proximaTarefa,
  type EditarProjetoEntrada,
  type EditarTarefaEntrada,
  type NovaTarefaEntrada,
  type NovoProjetoEntrada,
  type ProjetoResposta,
  type ProjetoSalvoResposta,
  type TarefaResposta,
  type TarefaSalvaResposta,
} from "@mef/shared";
import { HttpStatus, Injectable } from "@nestjs/common";

import { AuditService } from "../audit/audit.service.js";
import { oferecerAjuda } from "../common/ajuda.js";
import { erroApi } from "../common/error.filter.js";
import { comTrava } from "../common/trava.js";
import { usuarioAtivo } from "../common/usuario-ativo.js";
import type { Prisma, Project, Task } from "../generated/prisma/client.js";
import { PrismaService } from "../prisma/prisma.service.js";

const projetoNaoEncontrado = () => erroApi(HttpStatus.NOT_FOUND, "project_not_found", "Projeto não encontrado.");
export const tarefaNaoEncontrada = () => erroApi(HttpStatus.NOT_FOUND, "task_not_found", "Tarefa não encontrada.");
const conflitoDeId = () => erroApi(HttpStatus.CONFLICT, "id_conflict", "Não foi possível salvar. Tente de novo.");

const ORDEM_SITUACAO: Record<Project["status"], number> = { active: 0, paused: 1, completed: 2, archived: 3 };

/** Projetos e tarefas. O dono vem sempre do token; item de outra pessoa responde igual a um inexistente. */
@Injectable()
export class ProjectsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
  ) {}

  /** Principal primeiro, depois em andamento, em pausa, concluídos e arquivados. */
  async listar(userId: string): Promise<ProjetoResposta[]> {
    await usuarioAtivo(this.prisma, userId);
    const projetos = await this.prisma.project.findMany({ where: { userId }, include: { tasks: true }, orderBy: { createdAt: "asc" } });
    return projetos
      .sort((a, b) => Number(b.isPrimary) - Number(a.isPrimary) || ORDEM_SITUACAO[a.status] - ORDEM_SITUACAO[b.status])
      .map(projetoParaResposta);
  }

  async obter(userId: string, id: string): Promise<ProjetoResposta> {
    await usuarioAtivo(this.prisma, userId);
    return this.lerProjeto(this.prisma, userId, id);
  }

  /** O primeiro projeto em andamento já nasce como principal. Reenviar o mesmo id devolve o que já existe. */
  async criar(userId: string, dados: NovoProjetoEntrada): Promise<ProjetoSalvoResposta> {
    await usuarioAtivo(this.prisma, userId);
    const project = await comTrava(this.prisma, userId, async (tx) => {
      const existente = dados.id ? await tx.project.findUnique({ where: { id: dados.id } }) : null;
      if (existente) {
        if (existente.userId !== userId) throw conflitoDeId();
        return this.lerProjeto(tx, userId, existente.id);
      }
      if ((await tx.project.count({ where: { userId } })) >= MAX_PROJETOS) {
        throw erroApi(HttpStatus.UNPROCESSABLE_ENTITY, "project_limit", `O limite é de ${MAX_PROJETOS} projetos. Exclua algum que não usa mais.`);
      }
      const temPrincipal = (await tx.project.count({ where: { userId, isPrimary: true } })) > 0;
      const novo = await tx.project.create({ data: { id: dados.id ?? randomUUID(), userId, title: dados.title, isPrimary: !temPrincipal } });
      return this.lerProjeto(tx, userId, novo.id);
    });
    return { project, supportPrompt: await oferecerAjuda(this.audit, userId, dados.title) };
  }

  async editar(userId: string, id: string, dados: EditarProjetoEntrada): Promise<ProjetoSalvoResposta> {
    await usuarioAtivo(this.prisma, userId);
    const project = await comTrava(this.prisma, userId, async (tx) => {
      const atual = await tx.project.findFirst({ where: { id, userId } });
      if (!atual) throw projetoNaoEncontrado();
      const status = dados.status ?? atual.status;
      if (dados.isPrimary && status !== "active") {
        throw erroApi(HttpStatus.UNPROCESSABLE_ENTITY, "primary_must_be_active", "Só um projeto em andamento pode ser o principal.");
      }
      // pausar, concluir ou arquivar tira o projeto do lugar de principal
      const isPrimary = status === "active" && (dados.isPrimary ?? atual.isPrimary);
      if (isPrimary && !atual.isPrimary) await tx.project.updateMany({ where: { userId, isPrimary: true }, data: { isPrimary: false } });
      await tx.project.update({ where: { id: atual.id }, data: { title: dados.title, status, isPrimary } });
      return this.lerProjeto(tx, userId, atual.id);
    });
    return { project, supportPrompt: await oferecerAjuda(this.audit, userId, dados.title) };
  }

  /** Exclusão definitiva do projeto e das tarefas dele. */
  async excluir(userId: string, id: string): Promise<void> {
    await usuarioAtivo(this.prisma, userId);
    const r = await this.prisma.project.deleteMany({ where: { id, userId } });
    if (r.count === 0) throw projetoNaoEncontrado();
    await this.audit.registrar("project_deleted", { userId, resourceType: "project", resourceId: id });
  }

  async listarTarefas(userId: string, projectId: string): Promise<TarefaResposta[]> {
    await usuarioAtivo(this.prisma, userId);
    const projeto = await this.prisma.project.findFirst({ where: { id: projectId, userId }, include: { tasks: true } });
    if (!projeto) throw projetoNaoEncontrado();
    return ordenarTarefas(projeto.tasks.map(tarefaParaResposta));
  }

  async criarTarefa(userId: string, projectId: string, dados: NovaTarefaEntrada): Promise<TarefaSalvaResposta> {
    await usuarioAtivo(this.prisma, userId);
    const tarefa = await comTrava(this.prisma, userId, async (tx) => {
      if (!(await tx.project.findFirst({ where: { id: projectId, userId }, select: { id: true } }))) throw projetoNaoEncontrado();
      const existente = dados.id ? await tx.task.findUnique({ where: { id: dados.id } }) : null;
      if (existente) {
        if (existente.userId !== userId || existente.projectId !== projectId) throw conflitoDeId();
        return existente;
      }
      if ((await tx.task.count({ where: { projectId, userId } })) >= MAX_TAREFAS_POR_PROJETO) {
        throw erroApi(HttpStatus.UNPROCESSABLE_ENTITY, "task_limit", `O limite é de ${MAX_TAREFAS_POR_PROJETO} tarefas por projeto.`);
      }
      return tx.task.create({
        data: {
          id: dados.id ?? randomUUID(),
          projectId,
          userId,
          title: dados.title,
          priority: dados.priority,
          dueDate: paraData(dados.dueDate),
          nextAction: dados.nextAction,
        },
      });
    });
    return { task: tarefaParaResposta(tarefa), supportPrompt: await oferecerAjuda(this.audit, userId, dados.title, dados.nextAction) };
  }

  async obterTarefa(userId: string, id: string): Promise<TarefaResposta> {
    await usuarioAtivo(this.prisma, userId);
    const t = await this.prisma.task.findFirst({ where: { id, userId } });
    if (!t) throw tarefaNaoEncontrada();
    return tarefaParaResposta(t);
  }

  async editarTarefa(userId: string, id: string, dados: EditarTarefaEntrada): Promise<TarefaSalvaResposta> {
    await usuarioAtivo(this.prisma, userId);
    const tarefa = await comTrava(this.prisma, userId, async (tx) => {
      const atual = await tx.task.findFirst({ where: { id, userId } });
      if (!atual) throw tarefaNaoEncontrada();
      const status = dados.status ?? atual.status;
      // sair de "travada" é retomar: fecha o obstáculo aberto e desmarca o horário
      if (status !== "blocked") await tx.obstacle.updateMany({ where: { taskId: id, userId, resolvedAt: null }, data: { resolvedAt: new Date() } });
      return tx.task.update({
        where: { id: atual.id },
        data: {
          title: dados.title,
          status,
          priority: dados.priority,
          ...(dados.dueDate !== undefined ? { dueDate: paraData(dados.dueDate) } : {}),
          ...(dados.nextAction !== undefined ? { nextAction: dados.nextAction } : {}),
          // concluir de novo não muda a data da primeira conclusão; reabrir limpa
          completedAt: status === "done" ? (atual.completedAt ?? new Date()) : null,
          resumeAt: status === "blocked" ? atual.resumeAt : null,
        },
      });
    });
    return { task: tarefaParaResposta(tarefa), supportPrompt: await oferecerAjuda(this.audit, userId, dados.title, dados.nextAction) };
  }

  async concluirTarefa(userId: string, id: string): Promise<TarefaSalvaResposta> {
    return this.editarTarefa(userId, id, { status: "done" });
  }

  async retomarTarefa(userId: string, id: string): Promise<TarefaSalvaResposta> {
    return this.editarTarefa(userId, id, { status: "doing" });
  }

  async excluirTarefa(userId: string, id: string): Promise<void> {
    await usuarioAtivo(this.prisma, userId);
    const r = await this.prisma.task.deleteMany({ where: { id, userId } });
    if (r.count === 0) throw tarefaNaoEncontrada();
    await this.audit.registrar("task_deleted", { userId, resourceType: "task", resourceId: id });
  }

  private async lerProjeto(tx: Prisma.TransactionClient, userId: string, id: string): Promise<ProjetoResposta> {
    const p = await tx.project.findFirst({ where: { id, userId }, include: { tasks: true } });
    if (!p) throw projetoNaoEncontrado();
    return projetoParaResposta(p);
  }
}

const paraData = (s: string | null): Date | null => (s ? new Date(`${s}T00:00:00Z`) : null);

export function tarefaParaResposta(t: Task): TarefaResposta {
  return {
    id: t.id,
    projectId: t.projectId,
    title: t.title,
    status: t.status,
    priority: t.priority,
    dueDate: t.dueDate?.toISOString().slice(0, 10) ?? null,
    nextAction: t.nextAction,
    createdAt: t.createdAt.toISOString(),
    updatedAt: t.updatedAt.toISOString(),
    completedAt: t.completedAt?.toISOString() ?? null,
    resumeAt: t.resumeAt?.toISOString() ?? null,
  };
}

function projetoParaResposta(p: Project & { tasks: Task[] }): ProjetoResposta {
  const tarefas = p.tasks.map(tarefaParaResposta);
  const feitas = tarefas.filter((t) => t.status === "done").length;
  return {
    id: p.id,
    title: p.title,
    status: p.status,
    isPrimary: p.isPrimary,
    openTasks: tarefas.length - feitas,
    doneTasks: feitas,
    nextTask: proximaTarefa(tarefas),
    resumeTasks: tarefas.filter((t) => t.resumeAt).sort((a, b) => (a.resumeAt ?? "").localeCompare(b.resumeAt ?? "")),
    createdAt: p.createdAt.toISOString(),
    updatedAt: p.updatedAt.toISOString(),
  };
}
