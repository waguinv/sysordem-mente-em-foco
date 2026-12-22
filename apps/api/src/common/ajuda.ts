import { deveOferecerAjuda } from "@mef/shared";

import type { AuditService } from "../audit/audit.service.js";

/** Protocolo de risco: só oferece a tela de ajuda. Não guarda o motivo nem o texto; audita apenas que o cartão apareceu. */
export async function oferecerAjuda(audit: AuditService, userId: string, ...textos: (string | null | undefined)[]): Promise<boolean> {
  if (!textos.some((t) => deveOferecerAjuda(t))) return false;
  await audit.registrar("support_prompt_shown", { userId, metadata: { origin: "free_text" } });
  return true;
}
