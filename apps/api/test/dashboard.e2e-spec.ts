import { dataLocalHoje, somarDias } from "@mef/shared";
import type { NestExpressApplication } from "@nestjs/platform-express";
import pg from "pg";
import request from "supertest";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { criarApp } from "../src/app.factory.js";
import { carregarEnv } from "../src/config/env.js";
import { DashboardService } from "../src/dashboard/dashboard.service.js";
import { URL_TESTE } from "./global-setup.js";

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

async function pessoa(nome: string) {
  const email = `${nome}@painel.exemplo.com`;
  const r = await http
    .post("/api/v1/auth/register")
    .send({ email, password: "senha-bem-longa-123", displayName: nome, ageConfirmed: true, termsVersion: "1", privacyVersion: "1" })
    .expect(201);
  const h = { Authorization: `Bearer ${r.body.accessToken as string}` };
  await http.put("/api/v1/me/consents").set(h).send({ purpose: "wellbeing_records", version: "2", granted: true }).expect(200);
  const id = (await db.query("SELECT id FROM users WHERE email = $1", [email])).rows[0].id as string;
  return { h, id };
}

describe("painel de 7 dias", () => {
  const hoje = dataLocalHoje("America/Sao_Paulo");
  const checkin = (h: { Authorization: string }, dias: number, extra: Record<string, unknown> = {}) =>
    http
      .post("/api/v1/checkins")
      .set(h)
      .send({ localDate: somarDias(hoje, -dias), focusScore: 3, energyScore: 4, mood: "calm", sleepBand: "h7_8", execution: "partial", notes: "texto particular", ...extra })
      .expect(201);

  it("vazio: sete dias sem valor e médias nulas, nunca zero", async () => {
    const p = await pessoa("vazio");
    const r = await http.get("/api/v1/dashboard").set(p.h).expect(200);
    expect(r.body).toMatchObject({ from: somarDias(hoje, -6), to: hoje, checkins: 0, focusAverage: null, energyAverage: null, mood: [], tasksDone: 0, obstacles: [], resumed: 0 });
    expect(r.body.days).toHaveLength(7);
    expect(r.body.days[6]).toEqual({ date: hoje, focusScore: null, energyScore: null });
  });

  it("soma só os 7 dias, só da própria pessoa e sem textos livres", async () => {
    const p = await pessoa("soma");
    const outra = await pessoa("soma-outra");
    await checkin(p.h, 0, { focusScore: 5 });
    await checkin(p.h, 6, { focusScore: 2, mood: "anxious" });
    await checkin(p.h, 7, { focusScore: 1, mood: "other" });
    await checkin(outra.h, 1, { focusScore: 1, mood: "frustrated" });
    for (const [h, title] of [[p.h, "minha"], [outra.h, "dela"]] as const) {
      const a = (await http.post("/api/v1/projects").set(h).send({ title }).expect(201)).body.project.id as string;
      const t = (await http.post(`/api/v1/projects/${a}/tasks`).set(h).send({ title }).expect(201)).body.task.id as string;
      await http.post(`/api/v1/tasks/${t}/obstacles`).set(h).send({ category: "fatigue", nextStep: "x", description: "texto particular" }).expect(201);
      await http.post(`/api/v1/tasks/${t}/complete`).set(h).expect(200);
    }
    const r = await http.get("/api/v1/dashboard?period=7d").set(p.h).expect(200);
    expect(r.body).toMatchObject({
      checkins: 2,
      focusAverage: 3.5,
      energyAverage: 4,
      mood: [{ value: "calm", count: 1 }, { value: "anxious", count: 1 }],
      execution: [{ value: "partial", count: 2 }],
      tasksDone: 1,
      obstacles: [{ value: "fatigue", count: 1 }],
      resumed: 1,
    });
    expect(r.body.days.map((d: { focusScore: number | null }) => d.focusScore)).toEqual([2, null, null, null, null, null, 5]);
    expect(JSON.stringify(r.body)).not.toContain("particular");
  });

  it("perto da meia-noite, vale o dia no fuso da pessoa", async () => {
    const p = await pessoa("fuso");
    const a = (await http.post("/api/v1/projects").set(p.h).send({ title: "A" }).expect(201)).body.project.id as string;
    for (const concluida of ["2026-03-04T02:30:00Z", "2026-03-04T03:30:00Z"]) {
      const t = (await http.post(`/api/v1/projects/${a}/tasks`).set(p.h).send({ title: "T" }).expect(201)).body.task.id as string;
      await db.query("UPDATE tasks SET status = 'done', completed_at = $2::timestamp WHERE id = $1", [t, concluida.slice(0, 19)]);
    }
    // 01:00 UTC de 11/03 ainda é 10/03 em São Paulo: o período é 04/03 a 10/03, e 02:30 UTC de 04/03 ainda é 03/03
    const r = await app.get(DashboardService).obter(p.id, new Date("2026-03-11T01:00:00Z"));
    expect(r).toMatchObject({ from: "2026-03-04", to: "2026-03-10", tasksDone: 1 });
  });

  it("recusa período do Premium e acesso sem login", async () => {
    const p = await pessoa("periodo");
    await http.get("/api/v1/dashboard?period=90d").set(p.h).expect(422);
    await http.get("/api/v1/dashboard").expect(401);
  });
});
