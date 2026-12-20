import { createServer, type IncomingMessage, type Server } from "node:http";
import type { AddressInfo } from "node:net";

import type { NestExpressApplication } from "@nestjs/platform-express";
import request from "supertest";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";

import { criarApp } from "../src/app.factory.js";
import { carregarEnv } from "../src/config/env.js";
import { assinar, conferirAssinatura } from "../src/support/central-signature.js";
import { SupportService } from "../src/support/support.service.js";
import { URL_TESTE } from "./global-setup.js";

const SEGREDO = "segredo-de-teste-da-central-com-mais-de-32";

interface Recebido {
  headers: IncomingMessage["headers"];
  corpo: string;
}

/** Central SysOrdem simulada: confere a assinatura e responde o status configurado. */
function centralFalsa() {
  const recebidos: Recebido[] = [];
  let status = 201;
  const server: Server = createServer((req, res) => {
    let corpo = "";
    req.on("data", (c: Buffer) => (corpo += c.toString("utf8")));
    req.on("end", () => {
      recebidos.push({ headers: req.headers, corpo });
      const ok = conferirAssinatura(
        SEGREDO,
        req.headers["x-sysordem-timestamp"] as string,
        req.headers["x-sysordem-signature"] as string,
        corpo,
      );
      res.statusCode = ok ? status : 401;
      res.setHeader("Content-Type", "application/json");
      res.end(JSON.stringify(ok && status < 300 ? { central_ref: `CTR-${String(recebidos.length).padStart(5, "0")}` } : {}));
    });
  });
  return {
    recebidos,
    definirStatus: (s: number) => (status = s),
    iniciar: () => new Promise<string>((r) => server.listen(0, "127.0.0.1", () => r(`http://127.0.0.1:${(server.address() as AddressInfo).port}/api`))),
    parar: () => new Promise<void>((r) => server.close(() => r())),
  };
}

const central = centralFalsa();
let app: NestExpressApplication;
let http: ReturnType<typeof request>;

const cadastro = (email: string) => ({
  email,
  password: "senha-bem-longa-123",
  displayName: "Pessoa Teste",
  ageConfirmed: true,
  termsVersion: "1",
  privacyVersion: "1",
});

beforeAll(async () => {
  const urlCentral = await central.iniciar();
  const env = carregarEnv({
    NODE_ENV: "test",
    DATABASE_URL: URL_TESTE,
    JWT_ACCESS_SECRET: "segredo-jwt-de-teste-com-mais-de-32-caracteres",
    APP_VERSION: "teste123",
    SUPPORT_CENTRAL_URL: urlCentral,
    SUPPORT_CENTRAL_SECRET: SEGREDO,
    SUPPORT_INSTANCE_ID: "mef-test",
    SUPPORT_SENDER_ENABLED: "true",
  });
  app = await criarApp(env);
  await app.init();
  http = request(app.getHttpServer());
});

afterAll(async () => {
  await app?.close();
  await central.parar();
});

describe("saúde", () => {
  it("responde com versão e banco disponível, sem dados de usuário", async () => {
    const r = await http.get("/api/v1/health").expect(200);
    expect(r.body).toEqual({ status: "ok", version: "teste123", database: "ok" });
  });
});

describe("cadastro e login", () => {
  it("cria conta, entra e lê o próprio perfil", async () => {
    const r = await http.post("/api/v1/auth/register").send(cadastro("ana@exemplo.com")).expect(201);
    expect(r.body.accessToken).toBeTruthy();
    expect(r.body.refreshToken).toBeTruthy();

    const login = await http.post("/api/v1/auth/login").send({ email: "ANA@exemplo.com", password: "senha-bem-longa-123" }).expect(200);
    const me = await http.get("/api/v1/me").set("Authorization", `Bearer ${login.body.accessToken}`).expect(200);
    expect(me.body).toMatchObject({ email: "ana@exemplo.com", displayName: "Pessoa Teste" });
    expect(me.body.passwordHash).toBeUndefined();
  });

  it("exige 18+ e aceite de versão existente dos termos", async () => {
    const r = await http.post("/api/v1/auth/register").send({ ...cadastro("b@exemplo.com"), ageConfirmed: false }).expect(422);
    expect(r.body.code).toBe("validation_error");
    expect(r.body.fields[0].message).toContain("18 anos");
    const v = await http.post("/api/v1/auth/register").send({ ...cadastro("b@exemplo.com"), termsVersion: "99" }).expect(422);
    expect(v.body.code).toBe("legal_version_outdated");
  });

  it("e-mail repetido não cria segunda conta", async () => {
    await http.post("/api/v1/auth/register").send(cadastro("dup@exemplo.com")).expect(201);
    const r = await http.post("/api/v1/auth/register").send(cadastro("dup@exemplo.com")).expect(409);
    expect(r.body.code).toBe("email_unavailable");
  });

  it("senha errada e conta inexistente dão a mesma resposta", async () => {
    await http.post("/api/v1/auth/register").send(cadastro("c@exemplo.com")).expect(201);
    const errada = await http.post("/api/v1/auth/login").send({ email: "c@exemplo.com", password: "outra-senha-qualquer" }).expect(401);
    const inexistente = await http.post("/api/v1/auth/login").send({ email: "ninguem@exemplo.com", password: "outra-senha-qualquer" }).expect(401);
    expect(errada.body.message).toBe(inexistente.body.message);
    expect(errada.body.code).toBe("invalid_credentials");
  });

  it("sem token ou com token inválido não acessa /me", async () => {
    await http.get("/api/v1/me").expect(401);
    await http.get("/api/v1/me").set("Authorization", "Bearer abc.def.ghi").expect(401);
  });
});

describe("sessões (refresh com rotação)", () => {
  it("renova, e reusar o token antigo derruba a família inteira", async () => {
    const r = await http.post("/api/v1/auth/register").send(cadastro("rot@exemplo.com")).expect(201);
    const antigo = r.body.refreshToken as string;
    const novo = await http.post("/api/v1/auth/refresh").send({ refreshToken: antigo }).expect(200);
    expect(novo.body.refreshToken).not.toBe(antigo);

    // reuso do token já trocado (possível roubo): recusa e revoga também o novo
    await http.post("/api/v1/auth/refresh").send({ refreshToken: antigo }).expect(401);
    await http.post("/api/v1/auth/refresh").send({ refreshToken: novo.body.refreshToken }).expect(401);
  });

  it("logout encerra a sessão", async () => {
    const r = await http.post("/api/v1/auth/register").send(cadastro("sair@exemplo.com")).expect(201);
    await http.post("/api/v1/auth/logout").send({ refreshToken: r.body.refreshToken }).expect(204);
    await http.post("/api/v1/auth/refresh").send({ refreshToken: r.body.refreshToken }).expect(401);
  });
});

describe("recuperação de senha", () => {
  it("responde igual para conta existente e inexistente", async () => {
    await http.post("/api/v1/auth/register").send(cadastro("rec@exemplo.com")).expect(201);
    const a = await http.post("/api/v1/auth/password/forgot").send({ email: "rec@exemplo.com" }).expect(202);
    const b = await http.post("/api/v1/auth/password/forgot").send({ email: "nao-existe@exemplo.com" }).expect(202);
    expect(a.body).toEqual(b.body);
  });

  it("token inválido é recusado", async () => {
    const r = await http.post("/api/v1/auth/password/reset").send({ token: "x".repeat(43), password: "nova-senha-longa" }).expect(422);
    expect(r.body.code).toBe("reset_token_invalid");
  });
});

describe("suporte com a Central SysOrdem", () => {
  let token: string;

  beforeAll(async () => {
    const r = await http.post("/api/v1/auth/register").send(cadastro("suporte@exemplo.com")).expect(201);
    token = r.body.accessToken;
  });

  beforeEach(() => {
    central.recebidos.length = 0;
    central.definirStatus(201);
  });

  it("envia chamado assinado no contrato v1, sem dados de bem-estar", async () => {
    const r = await http
      .post("/api/v1/support/tickets")
      .set("Authorization", `Bearer ${token}`)
      .send({ screenCode: "SUP-01", happened: "O botão de enviar não responde", clientVersion: "abc1234" })
      .expect(201);
    expect(r.body.status).toBe("SENT");
    expect(r.body.centralRef).toMatch(/^CTR-/);
    expect(r.body.supportPrompt).toBe(false);

    expect(central.recebidos).toHaveLength(1);
    const { headers, corpo } = central.recebidos[0]!;
    expect(headers["x-sysordem-product"]).toBe("sysordem-mente-em-foco");
    expect(headers["idempotency-key"]).toBe(r.body.id);
    const ticket = JSON.parse(corpo);
    expect(ticket.schema).toBe("sysordem.support.ticket/v1");
    expect(ticket.screen.label).toBe("MEF-SUP-01 · Preciso de ajuda");
    expect(ticket.report.happened).toBe("O botão de enviar não responde");
    expect(Object.keys(ticket).sort()).toEqual(
      ["app_version", "client_version", "created_at", "error_code", "instance", "product", "protocol", "report", "requester", "schema", "screen", "tenant", "ticket_id"].sort(),
    );
  });

  it("Central fora do ar: guarda e reenvia depois", async () => {
    central.definirStatus(503);
    const r = await http.post("/api/v1/support/tickets").set("Authorization", `Bearer ${token}`).send({ happened: "Não consigo entrar no app" }).expect(201);
    expect(r.body.status).toBe("PENDING");

    central.definirStatus(201);
    const suporte = app.get(SupportService);
    const futuro = new Date(Date.now() + 2 * 60 * 60_000);
    expect(await suporte.processarFila(futuro)).toBeGreaterThanOrEqual(1);
    const lista = await http.get("/api/v1/support/tickets").set("Authorization", `Bearer ${token}`).expect(200);
    expect(lista.body.find((c: { id: string }) => c.id === r.body.id).status).toBe("SENT");
  });

  it("relato com sofrimento intenso sinaliza a tela de ajuda", async () => {
    const r = await http.post("/api/v1/support/tickets").set("Authorization", `Bearer ${token}`).send({ happened: "nada funciona e eu quero morrer" }).expect(201);
    expect(r.body.supportPrompt).toBe(true);
  });

  it("aplica evento assinado da Central e recusa assinatura inválida", async () => {
    const criado = await http.post("/api/v1/support/tickets").set("Authorization", `Bearer ${token}`).send({ happened: "Dúvida sobre a assinatura" }).expect(201);
    const evento = JSON.stringify({
      schema: "sysordem.support.event/v1",
      event_id: "ev-1",
      type: "replied",
      ticket_id: criado.body.id,
      central_ref: "CTR-00099",
      status: "IN_REVIEW",
      reply: "Estamos verificando.",
      occurred_at: new Date().toISOString(),
    });
    const ts = Math.floor(Date.now() / 1000);

    await http
      .post("/api/v1/support/central/events")
      .set("Content-Type", "application/json")
      .set("X-SysOrdem-Timestamp", String(ts))
      .set("X-SysOrdem-Signature", "sha256=deadbeef")
      .send(evento)
      .expect(401);

    await http
      .post("/api/v1/support/central/events")
      .set("Content-Type", "application/json")
      .set("X-SysOrdem-Timestamp", String(ts))
      .set("X-SysOrdem-Signature", assinar(SEGREDO, ts, evento))
      .send(evento)
      .expect(204);

    const lista = await http.get("/api/v1/support/tickets").set("Authorization", `Bearer ${token}`).expect(200);
    const c = lista.body.find((x: { id: string }) => x.id === criado.body.id);
    expect(c).toMatchObject({ status: "IN_REVIEW", lastReply: "Estamos verificando.", centralRef: "CTR-00099" });
  });

  it("um usuário não vê chamados de outro", async () => {
    const outro = await http.post("/api/v1/auth/register").send(cadastro("outro@exemplo.com")).expect(201);
    const lista = await http.get("/api/v1/support/tickets").set("Authorization", `Bearer ${outro.body.accessToken}`).expect(200);
    expect(lista.body).toEqual([]);
  });
});
