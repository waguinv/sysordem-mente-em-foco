import { type AddressInfo, createServer, type Server } from "node:net";

import { Logger } from "@nestjs/common";
import type { NestExpressApplication } from "@nestjs/platform-express";
import pg from "pg";
import request from "supertest";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

import { criarApp } from "../src/app.factory.js";
import { carregarEnv } from "../src/config/env.js";
import { URL_TESTE } from "./global-setup.js";

/** Servidor de e-mail simulado (SMTP mínimo): guarda as mensagens e pode falhar de propósito. */
function smtpFalso() {
  const mensagens: string[] = [];
  let recusas: string[] = [];
  let tentativas = 0;
  let atrasoMs = 0;
  const server: Server = createServer((s) => {
    let lendo = false;
    let corpo = "";
    let resto = "";
    s.on("error", () => undefined);
    s.write("220 teste ESMTP\r\n");
    s.on("data", (d) => {
      resto += d.toString("utf8");
      let fim: number;
      while ((fim = resto.indexOf("\r\n")) >= 0) {
        const linha = resto.slice(0, fim);
        resto = resto.slice(fim + 2);
        if (lendo) {
          if (linha === ".") {
            lendo = false;
            mensagens.push(corpo);
            corpo = "";
            s.write("250 ok\r\n");
          } else corpo += `${linha}\r\n`;
          continue;
        }
        const cmd = linha.slice(0, 4).toUpperCase();
        if (cmd === "EHLO") s.write("250-teste\r\n250 AUTH PLAIN\r\n");
        else if (cmd === "AUTH") s.write("235 ok\r\n");
        else if (cmd === "MAIL") {
          tentativas++;
          const recusa = recusas.shift();
          setTimeout(() => s.write(`${recusa ?? "250 ok"}\r\n`), atrasoMs);
        } else if (cmd === "DATA") {
          lendo = true;
          s.write("354 manda\r\n");
        } else if (cmd === "QUIT") s.end("221 tchau\r\n");
        else s.write("250 ok\r\n");
      }
    });
  });
  return {
    mensagens,
    limpar: () => {
      mensagens.length = 0;
      recusas = [];
      tentativas = 0;
      atrasoMs = 0;
    },
    recusar: (...r: string[]) => (recusas = r),
    atrasar: (ms: number) => (atrasoMs = ms),
    tentativas: () => tentativas,
    iniciar: () => new Promise<number>((r) => server.listen(0, "127.0.0.1", () => r((server.address() as AddressInfo).port))),
    parar: () => new Promise<void>((r) => server.close(() => r())),
  };
}

const smtp = smtpFalso();
const SENHA = "senha-bem-longa-123";
let app: NestExpressApplication;
let http: ReturnType<typeof request>;
let db: pg.Client;

beforeAll(async () => {
  const porta = await smtp.iniciar();
  app = await criarApp(
    carregarEnv({
      NODE_ENV: "test",
      DATABASE_URL: URL_TESTE,
      JWT_ACCESS_SECRET: "segredo-jwt-de-teste-com-mais-de-32-caracteres",
      NOTES_ENCRYPTION_KEY: "1f".repeat(32),
      SUPPORT_SENDER_ENABLED: "false",
      SMTP_HOST: "127.0.0.1",
      SMTP_PORT: String(porta),
      SMTP_USER: "teste",
      SMTP_PASSWORD: "teste",
      EMAIL_FROM: "nao-responda@exemplo.com",
      APP_PUBLIC_URL: "https://app.exemplo.com/",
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
  await smtp.parar();
});

beforeEach(() => smtp.limpar());

async function pessoa(nome: string) {
  const email = `${nome}@senha.exemplo.com`;
  const r = await http
    .post("/api/v1/auth/register")
    .send({ email, password: SENHA, displayName: nome, ageConfirmed: true, termsVersion: "1", privacyVersion: "1" })
    .expect(201);
  return { email, refresh: r.body.refreshToken as string };
}

const pedir = (email: string) => http.post("/api/v1/auth/password/forgot").send({ email });
const redefinir = (token: string, password: string) => http.post("/api/v1/auth/password/reset").send({ token, password });
const entrar = (email: string, password: string) => http.post("/api/v1/auth/login").send({ email, password });

/** Desfaz a codificação do e-mail (quoted-printable) e lê o token do link. */
function tokenDe(mensagem: string): string {
  const texto = mensagem.replace(/=\r\n/g, "").replace(/=3D/gi, "=");
  return /https:\/\/app\.exemplo\.com\/redefinir-senha#token=([\w-]{43})/.exec(texto)?.[1] ?? "";
}

async function pedirToken(email: string): Promise<string> {
  const antes = smtp.mensagens.length;
  await pedir(email).expect(202);
  await vi.waitFor(() => expect(smtp.mensagens.length).toBe(antes + 1), 5_000);
  const token = tokenDe(smtp.mensagens.at(-1)!);
  expect(token).not.toBe("");
  return token;
}

describe("recuperação de senha por e-mail", () => {
  it("o link recebido troca a senha, vale uma vez e encerra as sessões abertas", async () => {
    const p = await pessoa("troca");
    const token = await pedirToken(p.email);
    // só texto: numa versão HTML, o provedor trocaria o link para contar cliques
    expect(smtp.mensagens[0]).toMatch(/content-type: text\/plain/i);
    expect(smtp.mensagens[0]).not.toMatch(/text\/html|multipart/i);
    await redefinir(token, "nova-senha-longa").expect(204);
    await entrar(p.email, SENHA).expect(401);
    await entrar(p.email, "nova-senha-longa").expect(200);
    await http.post("/api/v1/auth/refresh").send({ refreshToken: p.refresh }).expect(401);
    const r = await redefinir(token, "outra-senha-longa").expect(422);
    expect(r.body.code).toBe("reset_token_invalid");
  });

  it("responde igual para e-mail sem conta, e não envia nada", async () => {
    const p = await pessoa("igual");
    const a = await pedir(p.email).expect(202);
    await vi.waitFor(() => expect(smtp.mensagens.length).toBe(1), 5_000);
    const b = await pedir("nao-existe@senha.exemplo.com").expect(202);
    expect(b.body).toEqual(a.body);
    await new Promise((r) => setTimeout(r, 200));
    expect(smtp.mensagens.length).toBe(1);
  });

  it("não espera o envio para responder (a demora revelaria a conta)", async () => {
    const p = await pessoa("demora");
    smtp.atrasar(1_500);
    await pedir(p.email).expect(202);
    expect(smtp.mensagens.length).toBe(0);
    await vi.waitFor(() => expect(smtp.mensagens.length).toBe(1), 5_000);
  });

  it("trocar a senha invalida os outros links já pedidos", async () => {
    const p = await pessoa("varios");
    const primeiro = await pedirToken(p.email);
    const segundo = await pedirToken(p.email);
    await redefinir(segundo, "nova-senha-longa").expect(204);
    await redefinir(primeiro, "outra-senha-longa").expect(422);
  });

  it("dois usos do mesmo link ao mesmo tempo: só um vale", async () => {
    const p = await pessoa("corrida");
    const token = await pedirToken(p.email);
    const r = await Promise.all([redefinir(token, "senha-nova-aaaa"), redefinir(token, "senha-nova-bbbb"), redefinir(token, "senha-nova-cccc")]);
    expect(r.map((x) => x.status).sort((a, b) => a - b)).toEqual([204, 422, 422]);
  });

  it("link vencido ou de conta em exclusão é recusado", async () => {
    const p = await pessoa("vencido");
    const vencido = await pedirToken(p.email);
    await db.query("UPDATE password_reset_tokens SET expires_at = now() - interval '1 minute' WHERE user_id = (SELECT id FROM users WHERE email = $1)", [p.email]);
    await redefinir(vencido, "nova-senha-longa").expect(422);

    const valido = await pedirToken(p.email);
    await http.post("/api/v1/account-deletion").send({ email: p.email, password: SENHA }).expect((r) => expect(r.status).toBeLessThan(300));
    await redefinir(valido, "nova-senha-longa").expect(422);
  });

  it("falha passageira tenta de novo; recusa definitiva não insiste; o log não leva o e-mail nem o link", async () => {
    const p = await pessoa("falha");
    const log = [vi.spyOn(Logger.prototype, "warn"), vi.spyOn(Logger.prototype, "error")];
    smtp.recusar("451 tente depois");
    await pedirToken(p.email);
    expect(smtp.tentativas()).toBe(2);

    smtp.limpar();
    smtp.recusar(`550 ${p.email} recusado`);
    await pedir(p.email).expect(202);
    await vi.waitFor(() => expect(log[1]).toHaveBeenCalled(), 5_000);
    expect(smtp.tentativas()).toBe(1);
    const escrito = JSON.stringify(log.flatMap((l) => l.mock.calls));
    expect(escrito).not.toContain(p.email);
    expect(escrito).not.toContain("token=");
    log.forEach((l) => l.mockRestore());
  });
});
