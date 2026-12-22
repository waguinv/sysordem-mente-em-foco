/** Regras do lembrete diário de check-in: puras, sem depender do aparelho. */

/** Dias seguidos agendados de cada vez. Sem abrir o app nesse tempo, os lembretes param sozinhos (não insistir). */
export const DIAS_AGENDADOS = 14;

export type DiasLembrete = "todos" | "uteis";

export interface Lembrete {
  hora: number;
  minuto: number;
  dias: DiasLembrete;
}

const dois = (n: number): string => String(n).padStart(2, "0");

export const formatarHorario = (l: Pick<Lembrete, "hora" | "minuto">): string => `${dois(l.hora)}:${dois(l.minuto)}`;

/** Aceita "20:30", "20h30", "20h" e "20"; null se não for um horário do dia. */
export function lerHorario(texto: string): { hora: number; minuto: number } | null {
  const m = /^(\d{1,2})(?:\s*[:hH]\s*(\d{2})?)?$/.exec(texto.trim());
  if (!m) return null;
  const hora = Number(m[1]);
  const minuto = Number(m[2] ?? 0);
  return hora <= 23 && minuto <= 59 ? { hora, minuto } : null;
}

/** Dia do aparelho em AAAA-MM-DD. */
export const diaDoAparelho = (d: Date): string => `${d.getFullYear()}-${dois(d.getMonth() + 1)}-${dois(d.getDate())}`;

/**
 * Próximos avisos, no horário do aparelho. Pula o que já passou, o fim de semana (se pedido)
 * e o dia em que o check-in já foi feito.
 */
export function proximosLembretes(l: Lembrete, agora: Date, feitoEm: string | null): Date[] {
  return Array.from({ length: DIAS_AGENDADOS }, (_, i) => new Date(agora.getFullYear(), agora.getMonth(), agora.getDate() + i, l.hora, l.minuto)).filter(
    (d) => d > agora && diaDoAparelho(d) !== feitoEm && (l.dias === "todos" || (d.getDay() !== 0 && d.getDay() !== 6)),
  );
}
