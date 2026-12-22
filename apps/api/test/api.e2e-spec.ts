import { createServer, type IncomingMessage, type Server } from "node:http";
import type { AddressInfo } from "node:net";

import type { NestExpressApplication } from "@nestjs/platform-express";
import pg from "pg";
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
    NOTES_ENCRYPTION_KEY: "1f".repeat(32),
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

describe("recuperação de senha sem e-mail configurado", () => {
  it("avisa que não está disponível, exista ou não a conta", async () => {
    await http.post("/api/v1/auth/register").send(cadastro("rec@exemplo.com")).expect(201);
    const a = await http.post("/api/v1/auth/password/forgot").send({ email: "rec@exemplo.com" }).expect(503);
    const b = await http.post("/api/v1/auth/password/forgot").send({ email: "nao-existe@exemplo.com" }).expect(503);
    expect(a.body.code).toBe("email_unavailable");
    expect(b.body.message).toBe(a.body.message);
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

describe("check-in diário", () => {
  const hoje = new Date().toISOString().slice(0, 10);
  const ontem = new Date(Date.now() - 86_400_000).toISOString().slice(0, 10);
  const base = { focusScore: 3, energyScore: 4, mood: "calm", sleepBand: "h7_8", execution: "partial" };
  let token = "";
  const auth = () => ({ Authorization: `Bearer ${token}` });
  const aceitar = (t: string) =>
    http.put("/api/v1/me/consents").set("Authorization", `Bearer ${t}`).send({ purpose: "wellbeing_records", version: "1", granted: true });

  beforeAll(async () => {
    const r = await http.post("/api/v1/auth/register").send(cadastro("chk@exemplo.com")).expect(201);
    token = r.body.accessToken;
  });

  it("sem consentimento de registros de bem-estar, não aceita check-in", async () => {
    const r = await http.post("/api/v1/checkins").set(auth()).send({ ...base, localDate: hoje }).expect(403);
    expect(r.body.code).toBe("consent_required");
  });

  it("aceita o consentimento na versão do texto e não duplica", async () => {
    await aceitar(token).expect(200);
    const r = await aceitar(token).expect(200);
    expect(r.body).toEqual([expect.objectContaining({ purpose: "wellbeing_records", version: "1" })]);
    await http.put("/api/v1/me/consents").set(auth()).send({ purpose: "wellbeing_records", version: "9", granted: true }).expect(422);
  });

  it("cria, e um segundo envio do mesmo dia vira edição", async () => {
    const a = await http.post("/api/v1/checkins").set(auth()).send({ ...base, localDate: hoje, notes: "Dia produtivo" }).expect(201);
    expect(a.body).toMatchObject({ supportPrompt: false, checkin: { localDate: hoje, focusScore: 3, notes: "Dia produtivo" } });
    const b = await http.post("/api/v1/checkins").set(auth()).send({ ...base, localDate: hoje, focusScore: 5 }).expect(201);
    expect(b.body.checkin.id).toBe(a.body.checkin.id);
    expect(b.body.checkin).toMatchObject({ focusScore: 5, notes: null });
    const lista = await http.get(`/api/v1/checkins?from=${hoje}&to=${hoje}`).set(auth()).expect(200);
    expect(lista.body).toHaveLength(1);
  });

  it("aceita id gerado no celular e reenviar o mesmo id não duplica", async () => {
    const id = "9b1d3c5e-1111-4222-8333-444455556666";
    await http.post("/api/v1/checkins").set(auth()).send({ ...base, id, localDate: ontem }).expect(201);
    const r = await http.post("/api/v1/checkins").set(auth()).send({ ...base, id, localDate: ontem }).expect(201);
    expect(r.body.checkin.id).toBe(id);
    const lista = await http.get(`/api/v1/checkins?from=${ontem}&to=${ontem}`).set(auth()).expect(200);
    expect(lista.body).toHaveLength(1);
  });

  it("envio atrasado (feito antes da última edição) não sobrescreve", async () => {
    const dia = "2026-01-10";
    await http.post("/api/v1/checkins").set(auth()).send({ ...base, localDate: dia, focusScore: 4, clientUpdatedAt: "2026-01-10T20:00:00Z" }).expect(201);
    const r = await http.post("/api/v1/checkins").set(auth()).send({ ...base, localDate: dia, focusScore: 1, clientUpdatedAt: "2026-01-10T08:00:00Z" }).expect(201);
    expect(r.body.checkin.focusScore).toBe(4);
  });

  it("valida os campos e recusa dia que ainda não chegou", async () => {
    const r = await http.post("/api/v1/checkins").set(auth()).send({ ...base, localDate: hoje, focusScore: 7 }).expect(422);
    expect(r.body.fields[0]).toMatchObject({ field: "focusScore" });
    await http.post("/api/v1/checkins").set(auth()).send({ ...base, localDate: "2026-02-30" }).expect(422);
    const futuro = await http.post("/api/v1/checkins").set(auth()).send({ ...base, localDate: "2099-01-01" }).expect(422);
    expect(futuro.body.code).toBe("date_in_future");
  });

  it("observação fica criptografada no banco e nunca vai para a auditoria", async () => {
    const texto = "Observacao secreta do teste";
    const r = await http.post("/api/v1/checkins").set(auth()).send({ ...base, localDate: "2026-01-11", notes: texto }).expect(201);
    const db = new pg.Client({ connectionString: URL_TESTE });
    await db.connect();
    try {
      const linha = await db.query("SELECT notes_encrypted FROM daily_checkins WHERE id = $1", [r.body.checkin.id]);
      expect(linha.rows[0].notes_encrypted).toMatch(/^v1:/);
      expect(linha.rows[0].notes_encrypted).not.toContain("secreta");
      const auditoria = await db.query("SELECT count(*)::int AS n FROM audit_events WHERE metadata::text ILIKE '%secreta%'");
      expect(auditoria.rows[0].n).toBe(0);
    } finally {
      await db.end();
    }
  });

  it("observação com sofrimento intenso salva normalmente e pede o cartão de ajuda, sem guardar o motivo", async () => {
    const r = await http.post("/api/v1/checkins").set(auth()).send({ ...base, localDate: "2026-01-12", notes: "hoje eu quero morrer" }).expect(201);
    expect(r.body.supportPrompt).toBe(true);
    expect(r.body.checkin.notes).toBe("hoje eu quero morrer");
    const db = new pg.Client({ connectionString: URL_TESTE });
    await db.connect();
    try {
      const ev = await db.query("SELECT metadata FROM audit_events WHERE action = 'support_prompt_shown' ORDER BY created_at DESC LIMIT 1");
      expect(ev.rows[0].metadata).toEqual({ origin: "free_text" });
    } finally {
      await db.end();
    }
  });

  it("edita e exclui de verdade", async () => {
    const c = await http.post("/api/v1/checkins").set(auth()).send({ ...base, localDate: "2026-01-13" }).expect(201);
    const id = c.body.checkin.id as string;
    const e = await http.patch(`/api/v1/checkins/${id}`).set(auth()).send({ mood: "motivated", notes: "melhorou" }).expect(200);
    expect(e.body.checkin).toMatchObject({ mood: "motivated", notes: "melhorou", focusScore: 3 });
    await http.delete(`/api/v1/checkins/${id}`).set(auth()).expect(204);
    await http.get(`/api/v1/checkins/${id}`).set(auth()).expect(404);
  });

  it("uma pessoa não vê, edita, exclui nem sobrescreve o check-in de outra", async () => {
    const c = await http.post("/api/v1/checkins").set(auth()).send({ ...base, localDate: "2026-01-14", notes: "meu" }).expect(201);
    const id = c.body.checkin.id as string;
    const outro = await http.post("/api/v1/auth/register").send(cadastro("chk-outro@exemplo.com")).expect(201);
    const t2 = outro.body.accessToken as string;
    await aceitar(t2).expect(200);
    const h2 = { Authorization: `Bearer ${t2}` };
    await http.get(`/api/v1/checkins/${id}`).set(h2).expect(404);
    await http.patch(`/api/v1/checkins/${id}`).set(h2).send({ focusScore: 1 }).expect(404);
    await http.delete(`/api/v1/checkins/${id}`).set(h2).expect(404);
    await http.post("/api/v1/checkins").set(h2).send({ ...base, id, localDate: "2026-01-14" }).expect(409);
    const lista = await http.get("/api/v1/checkins?from=2026-01-01&to=2026-01-31").set(h2).expect(200);
    expect(lista.body).toEqual([]);
    const meu = await http.get(`/api/v1/checkins/${id}`).set(auth()).expect(200);
    expect(meu.body).toMatchObject({ notes: "meu", focusScore: 3 });
  });

  it("retirar o consentimento impede novos check-ins", async () => {
    const outro = await http.post("/api/v1/auth/register").send(cadastro("chk-retira@exemplo.com")).expect(201);
    const t = outro.body.accessToken as string;
    await aceitar(t).expect(200);
    const r = await http.put("/api/v1/me/consents").set("Authorization", `Bearer ${t}`).send({ purpose: "wellbeing_records", version: "1", granted: false }).expect(200);
    expect(r.body).toEqual([]);
    await http.post("/api/v1/checkins").set("Authorization", `Bearer ${t}`).send({ ...base, localDate: hoje }).expect(403);
  });

  it("sem login não acessa check-ins", async () => {
    await http.get("/api/v1/checkins").expect(401);
    await http.post("/api/v1/checkins").send({ ...base, localDate: hoje }).expect(401);
  });
});

describe("sincronização da fila feita sem internet", () => {
  const dados = { focusScore: 2, energyScore: 2, mood: "anxious", sleepBand: "lt5", execution: "blocked", notes: "feito sem internet" };
  let token = "";
  const auth = () => ({ Authorization: `Bearer ${token}` });
  const item = (id: string, localDate: string, clientUpdatedAt: string, extra: Record<string, unknown> = {}) => ({
    entity: "checkin",
    op: "upsert",
    id,
    clientUpdatedAt,
    data: { ...dados, localDate, ...extra },
  });

  beforeAll(async () => {
    const r = await http.post("/api/v1/auth/register").send(cadastro("sync@exemplo.com")).expect(201);
    token = r.body.accessToken;
  });

  it("sem consentimento, recusa cada item sem perder nada no celular", async () => {
    const r = await http.post("/api/v1/sync").set(auth()).send({ items: [item("aaaaaaaa-0000-4000-8000-000000000001", "2026-02-01", "2026-02-01T10:00:00Z")] }).expect(200);
    expect(r.body.results).toEqual([{ id: "aaaaaaaa-0000-4000-8000-000000000001", status: "rejected", code: "consent_required" }]);
  });

  it("aplica a fila, e reenviar a mesma fila não duplica", async () => {
    await http.put("/api/v1/me/consents").set(auth()).send({ purpose: "wellbeing_records", version: "1", granted: true }).expect(200);
    const fila = {
      items: [
        item("aaaaaaaa-0000-4000-8000-000000000001", "2026-02-01", "2026-02-01T10:00:00Z"),
        item("aaaaaaaa-0000-4000-8000-000000000002", "2026-02-02", "2026-02-02T10:00:00Z"),
      ],
    };
    const r = await http.post("/api/v1/sync").set(auth()).send(fila).expect(200);
    expect(r.body.results.map((x: { status: string }) => x.status)).toEqual(["applied", "applied"]);
    expect(r.body.results[0].checkin).toMatchObject({ id: "aaaaaaaa-0000-4000-8000-000000000001", notes: "feito sem internet" });
    await http.post("/api/v1/sync").set(auth()).send(fila).expect(200);
    const lista = await http.get("/api/v1/checkins?from=2026-02-01&to=2026-02-28").set(auth()).expect(200);
    expect(lista.body).toHaveLength(2);
  });

  it("edição mais nova no servidor vence a da fila atrasada", async () => {
    await http.post("/api/v1/checkins").set(auth()).send({ ...dados, localDate: "2026-02-03", focusScore: 5, clientUpdatedAt: "2026-02-03T22:00:00Z" }).expect(201);
    const r = await http.post("/api/v1/sync").set(auth()).send({ items: [item("aaaaaaaa-0000-4000-8000-000000000003", "2026-02-03", "2026-02-03T09:00:00Z")] }).expect(200);
    expect(r.body.results[0]).toMatchObject({ status: "conflict_server_newer", checkin: { focusScore: 5 } });
  });

  it("um item recusado não impede os outros", async () => {
    const r = await http.post("/api/v1/sync").set(auth()).send({
      items: [item("aaaaaaaa-0000-4000-8000-000000000004", "2099-01-01", "2026-02-04T10:00:00Z"), item("aaaaaaaa-0000-4000-8000-000000000005", "2026-02-05", "2026-02-05T10:00:00Z")],
    }).expect(200);
    expect(r.body.results).toEqual([
      { id: "aaaaaaaa-0000-4000-8000-000000000004", status: "rejected", code: "date_in_future" },
      expect.objectContaining({ id: "aaaaaaaa-0000-4000-8000-000000000005", status: "applied" }),
    ]);
  });

  it("não aplica nada no registro de outra pessoa", async () => {
    const outro = await http.post("/api/v1/auth/register").send(cadastro("sync-outro@exemplo.com")).expect(201);
    const t2 = outro.body.accessToken as string;
    await http.put("/api/v1/me/consents").set("Authorization", `Bearer ${t2}`).send({ purpose: "wellbeing_records", version: "1", granted: true }).expect(200);
    const id = "aaaaaaaa-0000-4000-8000-000000000001";
    const r = await http.post("/api/v1/sync").set("Authorization", `Bearer ${t2}`).send({
      items: [item(id, "2026-02-01", "2030-01-01T00:00:00Z", { focusScore: 1 }), { entity: "checkin", op: "delete", id, clientUpdatedAt: "2030-01-01T00:00:00Z" }],
    }).expect(200);
    expect(r.body.results[0]).toEqual({ id, status: "rejected", code: "checkin_id_conflict" });
    const meu = await http.get(`/api/v1/checkins/${id}`).set(auth()).expect(200);
    expect(meu.body.focusScore).toBe(2);
  });

  it("valida a fila inteira antes de aplicar", async () => {
    await http.post("/api/v1/sync").set(auth()).send({ items: [] }).expect(422);
    await http.post("/api/v1/sync").set(auth()).send({ items: [{ entity: "checkin", op: "upsert", id: "nao-e-uuid", clientUpdatedAt: "x", data: {} }] }).expect(422);
    const muitos = Array.from({ length: 51 }, (_, i) => item(`aaaaaaaa-0000-4000-8000-${String(100 + i).padStart(12, "0")}`, "2026-03-01", "2026-03-01T10:00:00Z"));
    await http.post("/api/v1/sync").set(auth()).send({ items: muitos }).expect(422);
    await http.post("/api/v1/sync").send({ items: [] }).expect(401);
  });
});
