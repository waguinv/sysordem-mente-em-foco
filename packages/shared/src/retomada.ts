import { z } from "zod";

import { dataLocalHoje, formatarData, somarDias } from "./checkin.js";
import { MAX_PROXIMA_ACAO } from "./projetos.js";

/**
 * Protocolo de retomada (MEF-RET-01): o que travou → um passo pequeno → quando retomar.
 * O motivo é só um registro da própria pessoa: não gera pontuação, rótulo nem conclusão sobre ela.
 */
export const CATEGORIAS_OBSTACULO = ["technical", "uncertainty", "frustration", "fatigue", "distraction", "workload", "other"] as const;
export type CategoriaObstaculo = (typeof CATEGORIAS_OBSTACULO)[number];

export const ROTULO_OBSTACULO: Record<CategoriaObstaculo, string> = {
  technical: "Problema técnico",
  uncertainty: "Não sei por onde seguir",
  frustration: "Frustração",
  fatigue: "Cansaço",
  distraction: "Distração",
  workload: "Coisa demais",
  other: "Outro motivo",
};

/** Exemplos fixos de passo pequeno para cada motivo (sem IA e sem orientação de saúde). */
export const EXEMPLO_PASSO: Record<CategoriaObstaculo, string> = {
  technical: "Anotar o erro em uma frase",
  uncertainty: "Escrever a primeira dúvida",
  frustration: "Refazer só a menor parte",
  fatigue: "Deixar o material separado",
  distraction: "Guardar o celular e abrir a tarefa",
  workload: "Escolher só um item da lista",
  other: "Abrir a tarefa e reler o começo",
};

export const MAX_DESCRICAO_OBSTACULO = 1000;
/** Retomada marcada para no máximo tantos dias à frente. */
export const MAX_DIAS_RETOMADA = 30;

export const novoObstaculoSchema = z.object({
  id: z.uuid("Identificador inválido.").optional(),
  category: z.enum(CATEGORIAS_OBSTACULO, { error: "Escolha o que travou." }),
  description: z
    .string()
    .trim()
    .max(MAX_DESCRICAO_OBSTACULO, `Use até ${MAX_DESCRICAO_OBSTACULO} caracteres.`)
    .nullable()
    .default(null)
    .transform((s) => (s ? s : null)),
  nextStep: z
    .string({ error: "Escreva um passo pequeno." })
    .trim()
    .min(1, "Escreva um passo pequeno.")
    .max(MAX_PROXIMA_ACAO, `Use até ${MAX_PROXIMA_ACAO} caracteres.`),
  /** horário de retomada; null = sem horário marcado */
  resumeAt: z.iso.datetime({ offset: true, error: "Horário inválido." }).nullable().default(null),
});
export type NovoObstaculoEntrada = z.infer<typeof novoObstaculoSchema>;

export interface ObstaculoResposta {
  id: string;
  taskId: string;
  category: CategoriaObstaculo;
  description: string | null;
  nextStep: string;
  occurredAt: string;
  /** quando a pessoa retomou a tarefa; null enquanto está travada */
  resolvedAt: string | null;
}

export const OPCOES_RETOMADA = ["15min", "1h", "3h", "amanha", "sem"] as const;
export type OpcaoRetomada = (typeof OPCOES_RETOMADA)[number];
export const ROTULO_RETOMADA: Record<OpcaoRetomada, string> = {
  "15min": "Em 15 minutos",
  "1h": "Em 1 hora",
  "3h": "Em 3 horas",
  amanha: "Amanhã às 9h",
  sem: "Sem horário",
};

/** Converte a opção em horário. "Amanhã às 9h" segue o relógio do aparelho. */
export function horarioDaOpcao(opcao: OpcaoRetomada, agora: Date = new Date()): string | null {
  if (opcao === "sem") return null;
  if (opcao === "amanha") return new Date(agora.getFullYear(), agora.getMonth(), agora.getDate() + 1, 9).toISOString();
  const minutos = { "15min": 15, "1h": 60, "3h": 180 }[opcao];
  return new Date(agora.getTime() + minutos * 60_000).toISOString();
}

/** "hoje às 15:00", "amanhã às 09:00" ou "24/12/2026 às 09:00", no fuso informado. */
export function descreverHorario(iso: string, timeZone: string, agora: Date = new Date()): string {
  const quando = new Date(iso);
  const dia = dataLocalHoje(timeZone, quando);
  const hoje = dataLocalHoje(timeZone, agora);
  const hora = new Intl.DateTimeFormat("pt-BR", { timeZone, hour: "2-digit", minute: "2-digit", hour12: false }).format(quando);
  const texto = dia === hoje ? "hoje" : dia === somarDias(hoje, 1) ? "amanhã" : formatarData(dia);
  return `${texto} às ${hora}`;
}
