import { z } from "zod";

/**
 * Check-in diário (MEF-CHK-01). Um por dia; um segundo envio do mesmo dia vira edição.
 * Valores em inglês no banco e na API; a tela usa os rótulos em pt-BR abaixo.
 * Registro de acompanhamento pessoal: nada aqui é avaliação clínica, e nenhum valor gera rótulo de risco.
 */

export const HUMORES = ["calm", "motivated", "anxious", "frustrated", "discouraged", "other"] as const;
export const FAIXAS_SONO = ["lt5", "h5_6", "h7_8", "gt8", "unknown"] as const;
export const EXECUCOES = ["completed", "partial", "blocked", "not_started"] as const;

export type Humor = (typeof HUMORES)[number];
export type FaixaSono = (typeof FAIXAS_SONO)[number];
export type Execucao = (typeof EXECUCOES)[number];

export const ROTULO_HUMOR: Record<Humor, string> = {
  calm: "Calmo(a)",
  motivated: "Motivado(a)",
  anxious: "Ansioso(a)",
  frustrated: "Frustrado(a)",
  discouraged: "Desanimado(a)",
  other: "Outro",
};

export const ROTULO_SONO: Record<FaixaSono, string> = {
  lt5: "Menos de 5 h",
  h5_6: "5 a 6 h",
  h7_8: "7 a 8 h",
  gt8: "Mais de 8 h",
  unknown: "Não sei",
};

export const ROTULO_EXECUCAO: Record<Execucao, string> = {
  completed: "Fiz o que planejei",
  partial: "Fiz parte",
  blocked: "Travei",
  not_started: "Não comecei",
};

/** Rótulos das notas de 1 a 5 (foco e disposição). */
export const ROTULO_NOTA: Record<1 | 2 | 3 | 4 | 5, string> = {
  1: "Muito baixo",
  2: "Baixo",
  3: "Médio",
  4: "Bom",
  5: "Muito bom",
};

export const MAX_OBSERVACAO = 1000;

const dataLocal = z
  .string({ error: "Informe a data." })
  .regex(/^\d{4}-\d{2}-\d{2}$/, "Data inválida.")
  .refine((s) => {
    const d = new Date(`${s}T00:00:00Z`);
    return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === s;
  }, "Data inválida.");

const nota = (campo: string) =>
  z
    .number({ error: `Escolha ${campo} de 1 a 5.` })
    .int(`Escolha ${campo} de 1 a 5.`)
    .min(1, `Escolha ${campo} de 1 a 5.`)
    .max(5, `Escolha ${campo} de 1 a 5.`);

const camposCheckin = {
  focusScore: nota("o foco"),
  energyScore: nota("a disposição"),
  mood: z.enum(HUMORES, { error: "Escolha como você se sentiu." }),
  sleepBand: z.enum(FAIXAS_SONO, { error: "Escolha quanto dormiu." }),
  execution: z.enum(EXECUCOES, { error: "Escolha como foi a execução." }),
  notes: z
    .string()
    .trim()
    .max(MAX_OBSERVACAO, `Observação longa demais (máximo ${MAX_OBSERVACAO} caracteres).`)
    .nullable()
    .transform((s) => (s ? s : null)),
};

export const novoCheckinSchema = z.object({
  /** id gerado no celular (UUID), para reenviar sem duplicar */
  id: z.uuid("Identificador inválido.").optional(),
  localDate: dataLocal,
  ...camposCheckin,
  notes: camposCheckin.notes.default(null),
  /** horário da edição no celular; o servidor ignora envio mais antigo que o já salvo */
  clientUpdatedAt: z.iso.datetime({ offset: true }).optional(),
});
export type NovoCheckinEntrada = z.infer<typeof novoCheckinSchema>;

export const editarCheckinSchema = z
  .object({ ...camposCheckin, clientUpdatedAt: z.iso.datetime({ offset: true }).optional() })
  .partial()
  .refine((o) => Object.keys(o).some((k) => k !== "clientUpdatedAt"), "Nada para alterar.");
export type EditarCheckinEntrada = z.infer<typeof editarCheckinSchema>;

export const filtroCheckinsSchema = z
  .object({ from: dataLocal.optional(), to: dataLocal.optional() })
  .refine((o) => !o.from || !o.to || o.from <= o.to, "O início precisa ser antes do fim.");
export type FiltroCheckins = z.infer<typeof filtroCheckinsSchema>;

/** Máximo de alterações enviadas de uma vez pela fila do celular. */
export const MAX_ITENS_SYNC = 50;

const dadosCheckinSync = z.object({ localDate: dataLocal, ...camposCheckin, notes: camposCheckin.notes.default(null) });

/** Uma alteração feita sem internet: o id é sempre o gerado no celular. */
export const itemSyncSchema = z.discriminatedUnion("op", [
  z.object({
    entity: z.literal("checkin"),
    op: z.literal("upsert"),
    id: z.uuid("Identificador inválido."),
    clientUpdatedAt: z.iso.datetime({ offset: true }),
    data: dadosCheckinSync,
  }),
  z.object({
    entity: z.literal("checkin"),
    op: z.literal("delete"),
    id: z.uuid("Identificador inválido."),
    clientUpdatedAt: z.iso.datetime({ offset: true }),
  }),
]);
export type ItemSync = z.infer<typeof itemSyncSchema>;

export const syncSchema = z.object({
  items: z.array(itemSyncSchema).min(1, "Nada para enviar.").max(MAX_ITENS_SYNC, `Envie no máximo ${MAX_ITENS_SYNC} alterações por vez.`),
});
export type SyncEntrada = z.infer<typeof syncSchema>;

export interface ResultadoSync {
  id: string;
  /** applied: salvo; conflict_server_newer: o servidor tem versão mais nova (a do celular é descartada); rejected: recusado (ver code) */
  status: "applied" | "conflict_server_newer" | "rejected";
  code?: string;
  checkin?: CheckinResposta;
}

export interface CheckinResposta {
  id: string;
  localDate: string;
  focusScore: number;
  energyScore: number;
  mood: Humor;
  sleepBand: FaixaSono;
  execution: Execucao;
  notes: string | null;
  createdAt: string;
  updatedAt: string;
}

/** Resposta de criação e edição: `supportPrompt` pede ao app o cartão discreto de ajuda (PROTOCOLO_DE_RISCO.md). */
export interface CheckinSalvoResposta {
  checkin: CheckinResposta;
  supportPrompt: boolean;
}

export const TEXTO_CARTAO_AJUDA = "Parece que hoje está pesado. Se quiser, veja opções de ajuda.";

/** Data local (AAAA-MM-DD) no fuso informado, sem depender do fuso do aparelho. */
export function dataLocalHoje(timeZone: string, agora: Date = new Date()): string {
  const partes = new Intl.DateTimeFormat("en-CA", { timeZone, year: "numeric", month: "2-digit", day: "2-digit" }).formatToParts(agora);
  const p = (t: string) => partes.find((x) => x.type === t)?.value ?? "";
  return `${p("year")}-${p("month")}-${p("day")}`;
}

/** Soma dias a uma data AAAA-MM-DD. */
export function somarDias(data: string, dias: number): string {
  const d = new Date(`${data}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + dias);
  return d.toISOString().slice(0, 10);
}

/** "2026-12-20" → "20/12/2026" */
export function formatarData(data: string): string {
  const [a, m, d] = data.split("-");
  return `${d}/${m}/${a}`;
}

/** Consentimentos de finalidade sensível (LGPD art. 11), cada um com versão do texto aceito. */
export const FINALIDADES_CONSENTIMENTO = ["wellbeing_records"] as const;
export type FinalidadeConsentimento = (typeof FINALIDADES_CONSENTIMENTO)[number];

export const consentimentoSchema = z.object({
  purpose: z.enum(FINALIDADES_CONSENTIMENTO, { error: "Finalidade inválida." }),
  version: z.string().trim().min(1).max(20),
  granted: z.boolean({ error: "Informe se aceita ou não." }),
});
export type ConsentimentoEntrada = z.infer<typeof consentimentoSchema>;

export interface ConsentimentoResposta {
  purpose: FinalidadeConsentimento;
  version: string;
  grantedAt: string;
}

export const VERSAO_REGISTROS_BEM_ESTAR = "2";

export const TEXTO_CONSENTIMENTO_BEM_ESTAR = {
  titulo: "Seus registros de bem-estar",
  itens: [
    "Os check-ins guardam foco, disposição, como você se sentiu, sono e execução. Pela LGPD, isso pode ser dado pessoal sensível de saúde.",
    "Quando você trava numa tarefa e usa a retomada, guardamos o motivo que você escolher (por exemplo, cansaço ou frustração) e o que você quiser contar.",
    "Usamos esses registros só para mostrar seu histórico e seu painel. Não vendemos, não usamos para publicidade e não compartilhamos sem você pedir.",
    "As observações e o que você contar sobre o que travou são guardadas criptografadas.",
    "Você pode apagar cada registro, ou a conta inteira, quando quiser. Pode também retirar este consentimento: aí o app deixa de aceitar novos check-ins e registros do que travou.",
    "O Mente em Foco não faz diagnóstico e não avalia risco.",
  ],
} as const;
