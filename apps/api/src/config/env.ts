import { z } from "zod";

/**
 * Variáveis de ambiente validadas na subida. Falta ou valor inválido impede a API de iniciar,
 * com mensagem que diz qual variável corrigir (nunca o valor).
 */
const vazioParaUndefined = (v: unknown): unknown => (v === "" ? undefined : v);

const envSchema = z.object({
  NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
  PORT: z.coerce.number().int().min(1).max(65535).default(3000),
  DATABASE_URL: z.string().min(1),
  JWT_ACCESS_SECRET: z.string().min(32, "JWT_ACCESS_SECRET precisa de pelo menos 32 caracteres"),
  ACCESS_TOKEN_TTL_SECONDS: z.coerce.number().int().min(60).max(3600).default(900),
  REFRESH_TOKEN_TTL_DAYS: z.coerce.number().int().min(1).max(90).default(30),
  APP_VERSION: z.string().default("dev"),
  NOTES_ENCRYPTION_KEY: z
    .string({ error: "NOTES_ENCRYPTION_KEY é obrigatória (gere com: openssl rand -hex 32)" })
    .regex(/^[0-9a-f]{64}$/i, "NOTES_ENCRYPTION_KEY precisa de 64 caracteres hexadecimais (gere com: openssl rand -hex 32)"),
  SUPPORT_CENTRAL_URL: z.preprocess(vazioParaUndefined, z.url().optional()),
  SUPPORT_CENTRAL_SECRET: z.preprocess(vazioParaUndefined, z.string().min(32).optional()),
  SUPPORT_INSTANCE_ID: z.string().default("mef-dev"),
  SUPPORT_SENDER_ENABLED: z
    .enum(["true", "false"])
    .default("true")
    .transform((v) => v === "true"),
});

export type Env = z.infer<typeof envSchema>;

export function carregarEnv(fonte: NodeJS.ProcessEnv = process.env): Env {
  const r = envSchema.safeParse(fonte);
  if (!r.success) {
    const campos = r.error.issues.map((i) => `${i.path.join(".")}: ${i.message}`).join("; ");
    throw new Error(`Configuração inválida: ${campos}`);
  }
  if (r.data.NODE_ENV === "production" && /replace_with|exemplo|example/i.test(r.data.JWT_ACCESS_SECRET)) {
    throw new Error("Configuração inválida: JWT_ACCESS_SECRET ainda é o valor de exemplo");
  }
  return r.data;
}

export const ENV = Symbol("ENV");
