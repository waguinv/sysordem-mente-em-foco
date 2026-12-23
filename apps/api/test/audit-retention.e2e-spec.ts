import { randomUUID } from "node:crypto";

import type { NestExpressApplication } from "@nestjs/platform-express";
import pg from "pg";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { criarApp } from "../src/app.factory.js";
import { AuditRetentionService } from "../src/audit/audit-retention.service.js";
import { carregarEnv } from "../src/config/env.js";
import { URL_TESTE } from "./global-setup.js";

let app: NestExpressApplication;
let db: pg.Client;

beforeAll(async () => {
  app = await criarApp(
    carregarEnv({
      NODE_ENV: "test",
      DATABASE_URL: URL_TESTE,
      JWT_ACCESS_SECRET: "segredo-jwt-de-teste-com-mais-de-32-caracteres",
      NOTES_ENCRYPTION_KEY: "1f".repeat(32),
      SUPPORT_SENDER_ENABLED: "false",
    }),
  );
  await app.init();
  db = new pg.Client({ connectionString: URL_TESTE });
  await db.connect();
});

afterAll(async () => {
  await db?.end();
  await app?.close();
});

/** Datas em UTC, como o sistema grava. */
async function evento(quando: string): Promise<string> {
  const id = randomUUID();
  await db.query("INSERT INTO audit_events (id, action, created_at) VALUES ($1, 'login_succeeded', $2::timestamp)", [id, quando]);
  return id;
}
const existe = async (id: string) => (await db.query("SELECT 1 FROM audit_events WHERE id = $1", [id])).rowCount === 1;
const linhas = async (tabela: string) => Number((await db.query(`SELECT count(*) n FROM "${tabela}"`)).rows[0].n);

describe("prazo da auditoria", () => {
  it("apaga só o que tem mais de 12 meses e registra apenas a quantidade", async () => {
    // datas antigas de propósito: não alcançam os eventos dos outros testes, que usam o mesmo banco
    const agora = new Date("2021-06-15T12:00:00.000Z");
    const antigo = await evento("2019-01-01 00:00:00");
    const venceu = await evento("2020-06-15 11:59:59.999");
    const noLimite = await evento("2020-06-15 12:00:00");
    const recente = await evento("2021-06-15 11:00:00");
    const usuarios = await linhas("users");
    const consentimentos = await linhas("consents");
    const rotina = app.get(AuditRetentionService);

    expect(await rotina.apagarAntigos(agora)).toBe(2);
    expect(await Promise.all([antigo, venceu, noLimite, recente].map(existe))).toEqual([false, false, true, true]);
    expect([await linhas("users"), await linhas("consents")]).toEqual([usuarios, consentimentos]);

    const registro = await db.query("SELECT user_id, resource_id, metadata FROM audit_events WHERE action = 'audit_purged'");
    expect(registro.rows).toEqual([{ user_id: null, resource_id: null, metadata: { count: 2 } }]);

    // sem nada vencido, não apaga nem registra
    expect(await rotina.apagarAntigos(agora)).toBe(0);
    expect((await db.query("SELECT 1 FROM audit_events WHERE action = 'audit_purged'")).rowCount).toBe(1);
  });
});
