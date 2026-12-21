import { dataLocalHoje, type CheckinResposta, type ConsentimentoResposta, type UsuarioResposta } from "@mef/shared";

type Chamar = <T>(caminho: string, opcoes?: { method?: "GET" | "POST" | "PUT" | "PATCH" | "DELETE"; body?: unknown }) => Promise<T>;

/** Hoje no fuso da conta (o mesmo que o servidor usa), com o fuso do aparelho como reserva. */
export function hojeDe(usuario: UsuarioResposta): string {
  try {
    return dataLocalHoje(usuario.timezone);
  } catch {
    return dataLocalHoje(Intl.DateTimeFormat().resolvedOptions().timeZone);
  }
}

export async function checkinDoDia(chamar: Chamar, dia: string): Promise<CheckinResposta | null> {
  const lista = await chamar<CheckinResposta[]>(`/checkins?from=${dia}&to=${dia}`);
  return lista[0] ?? null;
}

export async function aceitouRegistros(chamar: Chamar): Promise<boolean> {
  const lista = await chamar<ConsentimentoResposta[]>("/me/consents");
  return lista.some((c) => c.purpose === "wellbeing_records");
}

/** Texto curto para listas: "Foco 3 · Disposição 4". */
export const resumoNotas = (c: CheckinResposta): string => `Foco ${c.focusScore} · Disposição ${c.energyScore}`;
