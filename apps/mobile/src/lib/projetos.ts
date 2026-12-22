import { formatarData, type TarefaResposta } from "@mef/shared";

/** "Para hoje", "Para amanhã" ou a data; sem tom de cobrança quando o dia já passou. */
export function textoPrazo(prazo: string, hoje: string, amanha: string): string {
  if (prazo === hoje) return "Para hoje";
  if (prazo === amanha) return "Para amanhã";
  return prazo < hoje ? `Era para ${formatarData(prazo)}` : `Para ${formatarData(prazo)}`;
}

/** O passo a mostrar para a pessoa: a próxima ação escrita ou, sem ela, o nome da tarefa. */
export const passoDa = (t: TarefaResposta): string => t.nextAction ?? t.title;
