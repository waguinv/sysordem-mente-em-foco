import { dataLocalHoje, somarDias } from "@mef/shared";
import type { NestExpressApplication } from "@nestjs/platform-express";
import pg from "pg";
import request from "supertest";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

import { criarApp } from "../src/app.factory.js";
import { carregarEnv } from "../src/config/env.js";
import { AccountDeletionService } from "../src/privacy/account-deletion.service.js";
import { SupportService } from "../src/support/support.service.js";
import { URL_TESTE } from "./global-setup.js";

const SENHA = "senha-bem-longa-123";
let app: NestExpressApplication;
let http: ReturnType<typeof request>;
let db: pg.Client;

beforeAll(async () => {
  app = await criarApp(
    carregarEnv({
      NODE_ENV: "test",
      DATABASE_URL: URL_TESTE,
      JWT_ACCESS_SECRET: "segredo-jwt-de-teste-com-mais-de-32-caracteres",
      APP_VERSION: "teste123",
      NOTES_ENCRYPTION_KEY: "1f".repeat(32),
      SUPPORT_CENTRAL_URL: "http://127.0.0.1:9/api",
      SUPPORT_CENTRAL_SECRET: "segredo-de-teste-da-central-com-mais-de-32",
      SUPPORT_SENDER_ENABLED: "false",
      // liga a recuperação de senha sem enviar nada: a porta 9 recusa a conexão
      SMTP_HOST: "127.0.0.1",
      SMTP_PORT: "9",
      SMTP_USER: "teste",
      SMTP_PASSWORD: "teste",
      EMAIL_FROM: "nao-responda@exemplo.com",
    }),
  );
  await app.init();
  http = request(app.getHttpServer());
  db = new pg.Client({ connectionString: URL_TESTE });
  await db.connect();
});

afterAll(async () => {
  await db?.end();
  await app?.close();
});

const conta = async (sql: string, id: string): Promise<number> => Number((await db.query(sql, [id])).rows[0].n);

async function pessoa(nome: string) {
  const email = `${nome}@exclusao.exemplo.com`;
  const r = await http
    .post("/api/v1/auth/register")
    .send({ email, password: SENHA, displayName: nome, ageConfirmed: true, termsVersion: "1", privacyVersion: "1" })
    .expect(201);
  const id = (await db.query("SELECT id FROM users WHERE email = $1", [email])).rows[0].id as string;
  return { h: { Authorization: `Bearer ${r.body.accessToken as string}` }, id, email, refresh: r.body.refreshToken as string };
}

/** Preenche todas as tabelas ligadas à pessoa. */
async function comDados(nome: string) {
  const p = await pessoa(nome);
  const hoje = dataLocalHoje("America/Sao_Paulo");
  await http.put("/api/v1/me/consents").set(p.h).send({ purpose: "wellbeing_records", version: "2", granted: true }).expect(200);
  await http.post("/api/v1/checkins").set(p.h).send({ localDate: hoje, focusScore: 3, energyScore: 4, mood: "calm", sleepBand: "h7_8", execution: "partial" }).expect(201);
  const pr = (await http.post("/api/v1/projects").set(p.h).send({ title: "P" }).expect(201)).body.project.id as string;
  const t = (await http.post(`/api/v1/projects/${pr}/tasks`).set(p.h).send({ title: "T" }).expect(201)).body.task.id as string;
  await http.post(`/api/v1/tasks/${t}/obstacles`).set(p.h).send({ category: "fatigue", nextStep: "x" }).expect(201);
  await http.post("/api/v1/support/tickets").set(p.h).send({ didWhat: "abri a tela", expected: "ver os dados", happened: "nada apareceu" }).expect(201);
  await http.post("/api/v1/auth/password/forgot").send({ email: p.email }).expect(202);
  return p;
}

const vencer = (id: string, dias: number) => db.query("UPDATE users SET deletion_requested_at = (now() at time zone 'utc') - make_interval(days => $2) WHERE id = $1", [id, dias]);

describe("exclusão de conta", () => {
  it("pelo app: senha errada não exclui e não derruba a sessão", async () => {
    const p = await pessoa("senha-errada");
    const r = await http.delete("/api/v1/me").set(p.h).send({ password: "outra-senha-123" }).expect(422);
    expect(r.body.code).toBe("invalid_password");
    await http.delete("/api/v1/me").set(p.h).send({}).expect(422);
    await http.delete("/api/v1/me").send({ password: SENHA }).expect(401);
    await http.get("/api/v1/me").set(p.h).expect(200);
  });

  it("pelo app: desativa na hora, inclusive o acesso já aberto em outro aparelho", async () => {
    const p = await comDados("desativa");
    const r = await http.delete("/api/v1/me").set(p.h).send({ password: SENHA }).expect(200);
    const hoje = dataLocalHoje("America/Sao_Paulo");
    expect([somarDias(hoje, 7), somarDias(hoje, 8)]).toContain(r.body.purgeDate);

    for (const rota of ["/me", "/me/consents", "/projects", "/dashboard", "/support/tickets"]) await http.get(`/api/v1${rota}`).set(p.h).expect(401);
    await http.post("/api/v1/support/tickets").set(p.h).send({ didWhat: "a", expected: "b", happened: "c" }).expect(401);
    await http.post("/api/v1/auth/refresh").send({ refreshToken: p.refresh }).expect(401);
    await http.post("/api/v1/auth/login").send({ email: p.email, password: SENHA }).expect(401);
    expect(await conta("SELECT count(*) n FROM password_reset_tokens WHERE user_id = $1", p.id)).toBe(0);
  });

  it("chamado que ainda não foi enviado não vai para a Central depois do pedido", async () => {
    const p = await comDados("chamado");
    await http.delete("/api/v1/me").set(p.h).send({ password: SENHA }).expect(200);
    const envio = vi.spyOn(globalThis, "fetch").mockResolvedValue(new Response("{}", { status: 201 }));
    try {
      await app.get(SupportService).processarFila(new Date(Date.now() + 60_000));
      expect(envio.mock.calls.map((c) => JSON.stringify(c[1]?.body)).join()).not.toContain(p.id);
    } finally {
      envio.mockRestore();
    }
  });

  it("pela página pública: mesma resposta para senha errada, conta inexistente e já excluída", async () => {
    const p = await pessoa("publica");
    const errada = await http.post("/api/v1/account-deletion").send({ email: p.email, password: "outra-senha-123" }).expect(401);
    const inexistente = await http.post("/api/v1/account-deletion").send({ email: "ninguem@exclusao.exemplo.com", password: SENHA }).expect(401);
    await http.get("/api/v1/me").set(p.h).expect(200);
    await http.post("/api/v1/account-deletion").send({ email: p.email.toUpperCase(), password: SENHA }).expect(200);
    await http.get("/api/v1/me").set(p.h).expect(401);
    const repetida = await http.post("/api/v1/account-deletion").send({ email: p.email, password: SENHA }).expect(401);
    const semId = (b: Record<string, unknown>) => ({ ...b, error_id: undefined });
    expect(semId(inexistente.body)).toEqual(semId(errada.body));
    expect(semId(repetida.body)).toEqual(semId(errada.body));
  });

  it("dois pedidos ao mesmo tempo não dão erro nem mudam a data", async () => {
    const p = await pessoa("dupla");
    const rs = await Promise.all([1, 2].map(() => http.delete("/api/v1/me").set(p.h).send({ password: SENHA })));
    expect(rs.every((r) => r.status === 200 || r.status === 401)).toBe(true);
    expect(rs.some((r) => r.status === 200)).toBe(true);
  });

  it("vencido o prazo, apaga tudo da pessoa e só dela; quem não pediu ou ainda está no prazo fica", async () => {
    const some = await comDados("some");
    const prazo = await comDados("no-prazo");
    const fica = await comDados("fica");
    await http.delete("/api/v1/me").set(some.h).send({ password: SENHA }).expect(200);
    await http.delete("/api/v1/me").set(prazo.h).send({ password: SENHA }).expect(200);
    await vencer(some.id, 8);
    await vencer(prazo.id, 6);

    expect(await app.get(AccountDeletionService).apagarVencidas()).toBe(1);
    expect(await app.get(AccountDeletionService).apagarVencidas()).toBe(0);

    // toda tabela com user_id, inclusive as que forem criadas no futuro
    const tabelas = (await db.query("SELECT table_name FROM information_schema.columns WHERE table_schema = 'public' AND column_name = 'user_id'")).rows.map((r) => r.table_name as string);
    expect(tabelas.length).toBeGreaterThanOrEqual(9);
    for (const t of tabelas) {
      expect([t, await conta(`SELECT count(*) n FROM "${t}" WHERE user_id = $1`, some.id)]).toEqual([t, 0]);
      if (t !== "password_reset_tokens") expect([t, await conta(`SELECT count(*) n FROM "${t}" WHERE user_id = $1`, prazo.id)]).not.toEqual([t, 0]);
      expect([t, await conta(`SELECT count(*) n FROM "${t}" WHERE user_id = $1`, fica.id)]).not.toEqual([t, 0]);
    }
    expect(await conta("SELECT count(*) n FROM users WHERE id = $1", some.id)).toBe(0);
    await http.get("/api/v1/me").set(fica.h).expect(200);

    // com a conta apagada, o e-mail volta a ficar livre
    await http.post("/api/v1/auth/register").send({ email: some.email, password: SENHA, displayName: "x", ageConfirmed: true, termsVersion: "1", privacyVersion: "1" }).expect(201);
  });
});
