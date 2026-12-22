import { z } from "zod";

import type { Execucao, FaixaSono, Humor } from "./checkin.js";
import type { CategoriaObstaculo } from "./retomada.js";

/**
 * Painel (MEF-PAI-01): só descreve o que a pessoa registrou. Sem nota geral, sem rótulo clínico e sem conclusão.
 * O plano gratuito mostra 7 dias; 30 e 90 dias entram com o Premium.
 */
export const DIAS_PAINEL = 7;

export const filtroPainelSchema = z.object({ period: z.enum(["7d"], { error: "Período indisponível." }).default("7d") });
export type FiltroPainel = z.infer<typeof filtroPainelSchema>;

export interface Contagem<V extends string> {
  value: V;
  count: number;
}

export interface PainelResposta {
  from: string;
  to: string;
  /** um item por dia, do mais antigo ao mais novo; null = dia sem check-in */
  days: { date: string; focusScore: number | null; energyScore: number | null }[];
  checkins: number;
  /** médias com uma casa; null quando não há check-in no período */
  focusAverage: number | null;
  energyAverage: number | null;
  mood: Contagem<Humor>[];
  sleep: Contagem<FaixaSono>[];
  execution: Contagem<Execucao>[];
  tasksDone: number;
  obstacles: Contagem<CategoriaObstaculo>[];
  /** tarefas retomadas no período */
  resumed: number;
}

/** Média dos dias registrados, com uma casa. Dia sem registro não conta como zero. */
export function media(valores: readonly (number | null)[]): number | null {
  const v = valores.filter((x): x is number => x !== null);
  return v.length === 0 ? null : Math.round((v.reduce((a, b) => a + b, 0) / v.length) * 10) / 10;
}

/** Conta cada valor, na ordem oficial das opções e sem as que não apareceram. */
export function contar<V extends string>(ordem: readonly V[], valores: readonly V[]): Contagem<V>[] {
  return ordem.map((value) => ({ value, count: valores.filter((v) => v === value).length })).filter((c) => c.count > 0);
}

/** "seg", "ter"… de uma data AAAA-MM-DD. */
export function diaDaSemana(data: string): string {
  return ["dom", "seg", "ter", "qua", "qui", "sex", "sáb"][new Date(`${data}T00:00:00Z`).getUTCDay()]!;
}
