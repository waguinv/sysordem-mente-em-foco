import { z } from "zod";

/**
 * Chamados de suporte técnico, no contrato da Central SysOrdem (`sysordem.support.ticket/v1`).
 * Referência: docs/support/CENTRAL_CONTRACT.md no repositório sysordem-mobile.
 * Nunca enviar dados de bem-estar (check-in, humor, observações) no chamado.
 */

export const novoChamadoSchema = z.object({
  screenCode: z
    .string()
    .regex(/^[A-Z]{3}-\d{2}$/, "Código de tela inválido.")
    .nullable()
    .default(null),
  errorCode: z
    .string()
    .regex(/^[0-9a-f]{8}$/, "Código de erro inválido.")
    .nullable()
    .default(null),
  clientVersion: z.string().trim().max(40).nullable().default(null),
  didWhat: z.string().trim().max(1000).default(""),
  expected: z.string().trim().max(1000).default(""),
  happened: z
    .string({ error: "Conte o que aconteceu." })
    .trim()
    .min(10, "Conte com um pouco mais de detalhe (pelo menos 10 caracteres).")
    .max(2000, "Texto longo demais (máximo 2000 caracteres)."),
});
export type NovoChamadoEntrada = z.infer<typeof novoChamadoSchema>;

export const SITUACOES_CHAMADO = ["PENDING", "SENT", "FAILED", "NEW", "IN_REVIEW", "RESOLVED"] as const;
export type SituacaoChamado = (typeof SITUACOES_CHAMADO)[number];

export const ROTULO_SITUACAO: Record<SituacaoChamado, string> = {
  PENDING: "Aguardando envio",
  SENT: "Enviado",
  FAILED: "Não foi possível enviar",
  NEW: "Recebido",
  IN_REVIEW: "Em análise",
  RESOLVED: "Resolvido",
};

export interface ChamadoResposta {
  id: string;
  protocol: string;
  centralRef: string | null;
  status: SituacaoChamado;
  screenCode: string | null;
  lastReply: string | null;
  createdAt: string;
  updatedAt: string;
}

/** Corpo enviado à Central (`sysordem.support.ticket/v1`). */
export interface TicketCentralV1 {
  schema: "sysordem.support.ticket/v1";
  product: string;
  instance: string;
  ticket_id: string;
  protocol: string;
  created_at: string;
  app_version: string;
  client_version: string | null;
  tenant: { id: string; name: string };
  requester: { id: string; name: string; email: string; role: string };
  screen: { code: string; name: string; module: string; path: string | null; label: string } | null;
  error_code: string | null;
  report: { did_what: string; expected: string; happened: string };
}

/** Evento recebido da Central (`sysordem.support.event/v1`). */
export const eventoCentralSchema = z.object({
  schema: z.literal("sysordem.support.event/v1"),
  event_id: z.string().min(1).max(100),
  type: z.enum(["status_changed", "replied"]),
  ticket_id: z.uuid(),
  central_ref: z.string().min(1).max(40),
  status: z.enum(["NEW", "IN_REVIEW", "RESOLVED"]),
  reply: z.string().max(4000).nullish(),
  occurred_at: z.iso.datetime({ offset: true }),
});
export type EventoCentralV1 = z.infer<typeof eventoCentralSchema>;

export const AVISO_SUPORTE =
  "Não escreva aqui informações sobre sua saúde. O suporte cuida de problemas técnicos, de conta e de pagamento.";
