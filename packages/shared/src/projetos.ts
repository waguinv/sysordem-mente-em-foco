import { z } from "zod";

/**
 * Projetos, tarefas e próxima ação (MEF-PRO-01, MEF-PRO-02 e MEF-PRO-03).
 * Valores em inglês no banco e na API; a tela usa os rótulos em pt-BR abaixo.
 * Organização pessoal: nada aqui gera cobrança, pontuação ou rótulo sobre a pessoa.
 */

export const SITUACOES_PROJETO = ["active", "paused", "completed", "archived"] as const;
export const SITUACOES_TAREFA = ["todo", "doing", "blocked", "done"] as const;
export const PRIORIDADES = ["low", "medium", "high"] as const;

export type SituacaoProjeto = (typeof SITUACOES_PROJETO)[number];
export type SituacaoTarefa = (typeof SITUACOES_TAREFA)[number];
export type Prioridade = (typeof PRIORIDADES)[number];

export const ROTULO_SITUACAO_PROJETO: Record<SituacaoProjeto, string> = {
  active: "Em andamento",
  paused: "Em pausa",
  completed: "Concluído",
  archived: "Arquivado",
};

export const ROTULO_SITUACAO_TAREFA: Record<SituacaoTarefa, string> = {
  todo: "A fazer",
  doing: "Fazendo",
  blocked: "Travada",
  done: "Concluída",
};

export const ROTULO_PRIORIDADE: Record<Prioridade, string> = { low: "Baixa", medium: "Média", high: "Alta" };

export const MAX_TITULO = 120;
export const MAX_PROXIMA_ACAO = 200;
/** Limites por conta, só para proteger o servidor de uso anormal. */
export const MAX_PROJETOS = 100;
export const MAX_TAREFAS_POR_PROJETO = 200;

const titulo = (campo: string) =>
  z.string({ error: `Escreva ${campo}.` }).trim().min(1, `Escreva ${campo}.`).max(MAX_TITULO, `Use até ${MAX_TITULO} caracteres.`);

const data = z.iso.date("Data inválida.").nullable();
const proximaAcao = z
  .string()
  .trim()
  .max(MAX_PROXIMA_ACAO, `Use até ${MAX_PROXIMA_ACAO} caracteres.`)
  .nullable()
  .transform((s) => (s ? s : null));
const id = z.uuid("Identificador inválido.");
const naoVazio = (o: object): boolean => Object.values(o).some((v) => v !== undefined);

export const novoProjetoSchema = z.object({
  /** id gerado no aparelho, para reenviar sem duplicar */
  id: id.optional(),
  title: titulo("o nome do projeto"),
});
export type NovoProjetoEntrada = z.infer<typeof novoProjetoSchema>;

export const editarProjetoSchema = z
  .object({
    title: titulo("o nome do projeto"),
    status: z.enum(SITUACOES_PROJETO, { error: "Escolha a situação do projeto." }),
    isPrimary: z.boolean(),
  })
  .partial()
  .refine(naoVazio, "Nada para alterar.");
export type EditarProjetoEntrada = z.infer<typeof editarProjetoSchema>;

export const novaTarefaSchema = z.object({
  id: id.optional(),
  title: titulo("o nome da tarefa"),
  priority: z.enum(PRIORIDADES, { error: "Escolha a prioridade." }).default("medium"),
  dueDate: data.default(null),
  nextAction: proximaAcao.default(null),
});
export type NovaTarefaEntrada = z.infer<typeof novaTarefaSchema>;

export const editarTarefaSchema = z
  .object({
    title: titulo("o nome da tarefa"),
    status: z.enum(SITUACOES_TAREFA, { error: "Escolha a situação da tarefa." }),
    priority: z.enum(PRIORIDADES, { error: "Escolha a prioridade." }),
    dueDate: data,
    nextAction: proximaAcao,
  })
  .partial()
  .refine(naoVazio, "Nada para alterar.");
export type EditarTarefaEntrada = z.infer<typeof editarTarefaSchema>;

export interface TarefaResposta {
  id: string;
  projectId: string;
  title: string;
  status: SituacaoTarefa;
  priority: Prioridade;
  /** prazo opcional, AAAA-MM-DD */
  dueDate: string | null;
  /** próximo passo pequeno e concreto */
  nextAction: string | null;
  createdAt: string;
  updatedAt: string;
  completedAt: string | null;
  /** horário de retomada; só existe enquanto a tarefa está travada */
  resumeAt: string | null;
}

export interface ProjetoResposta {
  id: string;
  title: string;
  status: SituacaoProjeto;
  isPrimary: boolean;
  openTasks: number;
  doneTasks: number;
  /** tarefa sugerida para agora (ver `proximaTarefa`); null quando não há tarefa aberta */
  nextTask: TarefaResposta | null;
  /** tarefas travadas com horário de retomada, da mais próxima para a mais distante */
  resumeTasks: TarefaResposta[];
  createdAt: string;
  updatedAt: string;
}

/** `supportPrompt` pede ao app o cartão discreto de ajuda (PROTOCOLO_DE_RISCO.md). */
export interface ProjetoSalvoResposta {
  project: ProjetoResposta;
  supportPrompt: boolean;
}
export interface TarefaSalvaResposta {
  task: TarefaResposta;
  supportPrompt: boolean;
}

const PESO_SITUACAO: Record<SituacaoTarefa, number> = { doing: 0, todo: 1, blocked: 2, done: 3 };
const PESO_PRIORIDADE: Record<Prioridade, number> = { high: 0, medium: 1, low: 2 };

type Ordenavel = Pick<TarefaResposta, "id" | "status" | "priority" | "dueDate" | "createdAt"> & { resumeAt?: string | null };

/**
 * Ordem das tarefas: o que já está em andamento, depois a fazer, travadas e concluídas.
 * Dentro de cada grupo: prioridade, prazo mais próximo (sem prazo por último) e a mais antiga.
 */
export function ordenarTarefas<T extends Ordenavel>(tarefas: readonly T[]): T[] {
  return [...tarefas].sort(
    (a, b) =>
      PESO_SITUACAO[a.status] - PESO_SITUACAO[b.status] ||
      PESO_PRIORIDADE[a.priority] - PESO_PRIORIDADE[b.priority] ||
      (a.dueDate ?? "9999").localeCompare(b.dueDate ?? "9999") ||
      a.createdAt.localeCompare(b.createdAt) ||
      a.id.localeCompare(b.id),
  );
}

/** Tarefa para agora: a primeira da ordem ainda aberta e sem retomada marcada. Regra simples, sem IA. */
export function proximaTarefa<T extends Ordenavel>(tarefas: readonly T[]): T | null {
  return ordenarTarefas(tarefas).find((t) => t.status !== "done" && !t.resumeAt) ?? null;
}

/** "31/12/2026" → "2026-12-31"; null quando a data não existe. */
export function lerDataBr(texto: string): string | null {
  const m = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(texto.trim());
  if (!m) return null;
  const iso = `${m[3]}-${m[2]!.padStart(2, "0")}-${m[1]!.padStart(2, "0")}`;
  return z.iso.date().safeParse(iso).success ? iso : null;
}
