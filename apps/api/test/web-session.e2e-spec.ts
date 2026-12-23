import type { NestExpressApplication } from "@nestjs/platform-express";
import pg from "pg";
import request from "supertest";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { criarApp } from "../src/app.factory.js";
import { carregarEnv } from "../src/config/env.js";
import { URL_TESTE } from "./global-setup.js";

const SENHA = "senha-bem-longa-123";
const WEB = { "x-mef-cliente": "web" };
let app: NestExpressApplication;
let http: ReturnType<typeof request>;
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
  http = request(app.getHttpServer());
  db = new pg.Client({ connectionString: URL_TESTE });
  await db.connect();
});

afterAll(async () => {
  await db?.end();
  await app?.close();
});

const setCookie = (r: request.Response): string => (r.headers["set-cookie"] as unknown as string[] | undefined)?.[0] ?? "";
/** O que o navegador guardaria e mandaria de volta. */
const cookieDe = (r: request.Response): string => setCookie(r).split(";")[0] ?? "";

async function pessoa(nome: string) {
  const email = `${nome}@web.exemplo.com`;
  const r = await http
    .post("/api/v1/auth/register")
    .set(WEB)
    .send({ email, password: SENHA, displayName: nome, ageConfirmed: true, termsVersion: "1", privacyVersion: "1" })
    .expect(201);
  return { email, r, cookie: cookieDe(r) };
}

const renovar = (cookie: string) => http.post("/api/v1/auth/refresh").set(WEB).set("Cookie", cookie).send({});
const sair = (cookie: string) => http.post("/api/v1/auth/logout").set(WEB).set("Cookie", cookie).send({});
const envelhecer = () => db.query("UPDATE sessions SET revoked_at = revoked_at - interval '1 minute' WHERE revoked_at IS NOT NULL");

describe("sessão da versão web", () => {
  it("o token de renovação vai só no cookie protegido, nunca no corpo", async () => {
    const p = await pessoa("cookie");
    expect(p.r.body.refreshToken).toBe("");
    expect(p.r.body.accessToken).toBeTruthy();
    expect(setCookie(p.r)).toMatch(/^mef_sessao=[\w-]{43}; Path=\/; HttpOnly; SameSite=Strict$/);
    expect(p.r.headers["cache-control"]).toBe("no-store");
    const login = await http.post("/api/v1/auth/login").set(WEB).send({ email: p.email, password: SENHA }).expect(200);
    expect(login.body.refreshToken).toBe("");
    expect(cookieDe(login)).not.toBe(p.cookie);
  });

  it("recarregar a página renova com o cookie e o troca", async () => {
    const p = await pessoa("recarregar");
    const r = await renovar(p.cookie).expect(200);
    expect(r.body.refreshToken).toBe("");
    expect(cookieDe(r)).not.toBe(p.cookie);
    const me = await http.get("/api/v1/me").set("Authorization", `Bearer ${r.body.accessToken as string}`).expect(200);
    expect(me.body.email).toBe(p.email);
  });

  it("o cookie sem o cabeçalho do app não vale (pedido vindo de outro site)", async () => {
    const p = await pessoa("outrosite");
    await http.post("/api/v1/auth/refresh").set("Cookie", p.cookie).send({}).expect(422);
    await http.post("/api/v1/auth/logout").set("Cookie", p.cookie).send({}).expect(422);
    await renovar(p.cookie).expect(200);
  });

  it("sem cookie, ou com cookie estranho, pede para entrar", async () => {
    await http.post("/api/v1/auth/refresh").set(WEB).send({}).expect(401);
    await renovar("mef_sessao=curto").expect(401);
    await renovar(`mef_sessao=${"x".repeat(43)}`).expect(401);
  });

  it("no celular nada muda: token no corpo e nenhum cookie", async () => {
    const p = await pessoa("celular");
    const r = await http.post("/api/v1/auth/login").send({ email: p.email, password: SENHA }).expect(200);
    expect(r.body.refreshToken).toHaveLength(43);
    expect(setCookie(r)).toBe("");
  });

  it("duas abas, ou recarregar no meio da renovação, não encerram a sessão", async () => {
    const p = await pessoa("abas");
    const juntas = await Promise.all([renovar(p.cookie), renovar(p.cookie), renovar(p.cookie)]);
    expect(juntas.map((r) => r.status)).toEqual([200, 200, 200]);
    const depois = await renovar(p.cookie).expect(200);
    await renovar(cookieDe(depois)).expect(200);
  });

  it("token antigo reapresentado depois do prazo é tratado como roubo: encerra tudo", async () => {
    const p = await pessoa("roubo");
    const novo = await renovar(p.cookie).expect(200);
    await envelhecer();
    await renovar(p.cookie).expect(401);
    await renovar(cookieDe(novo)).expect(401);
  });

  it("sair encerra e apaga o cookie; nem o token trocado há pouco reabre", async () => {
    const p = await pessoa("sair");
    const novo = await renovar(p.cookie).expect(200);
    const r = await sair(cookieDe(novo)).expect(204);
    expect(setCookie(r)).toMatch(/^mef_sessao=; Path=\/; Expires=Thu, 01 Jan 1970/);
    await renovar(cookieDe(novo)).expect(401);
    await renovar(p.cookie).expect(401);
    await http.post("/api/v1/auth/logout").set(WEB).send({}).expect(204);
  });
});
