import type { NestExpressApplication } from "@nestjs/platform-express";
import pg from "pg";
import request from "supertest";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { criarApp } from "../src/app.factory.js";
import { carregarEnv } from "../src/config/env.js";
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
  const r = await http
    .post("/api/v1/auth/register")
    .send({ email: `${nome}@projetos.exemplo.com`, password: "senha-bem-longa-123", displayName: nome, ageConfirmed: true, termsVersion: "1", privacyVersion: "1" })
    .expect(201);
  const h = { Authorization: `Bearer ${r.body.accessToken as string}` };
  return {
    h,
    projeto: async (title: string) => (await http.post("/api/v1/projects").set(h).send({ title }).expect(201)).body.project,
    tarefa: async (projeto: string, dados: Record<string, unknown>) =>
      (await http.post(`/api/v1/projects/${projeto}/tasks`).set(h).send(dados).expect(201)).body.task,
    lista: async () => (await http.get("/api/v1/projects").set(h).expect(200)).body as { id: string; isPrimary: boolean; status: string }[],
  };
}

describe("projetos", () => {
  it("não depende do consentimento de bem-estar, e o primeiro vira principal", async () => {
    const p = await pessoa("primeiro");
    const a = await p.projeto("  Curso de inglês ");
    expect(a).toMatchObject({ title: "Curso de inglês", status: "active", isPrimary: true, openTasks: 0, doneTasks: 0, nextTask: null });
    expect((await p.projeto("Reforma")).isPrimary).toBe(false);
  });

  it("trocar o principal deixa só um, mesmo com pedidos ao mesmo tempo", async () => {
    const p = await pessoa("principal");
    const ids: string[] = [];
    for (const t of ["A", "B", "C", "D"]) ids.push((await p.projeto(t)).id);
    const rs = await Promise.all(ids.map((id) => http.patch(`/api/v1/projects/${id}`).set(p.h).send({ isPrimary: true })));
    expect(rs.map((r) => r.status)).toEqual([200, 200, 200, 200]);
    const lista = await p.lista();
    expect(lista.filter((x) => x.isPrimary)).toHaveLength(1);
    expect(lista[0]!.isPrimary).toBe(true);
  });

  it("pausar tira do lugar de principal, e projeto parado não pode ser principal", async () => {
    const p = await pessoa("pausa");
    const a = await p.projeto("A");
    const r = await http.patch(`/api/v1/projects/${a.id}`).set(p.h).send({ status: "paused" }).expect(200);
    expect(r.body.project).toMatchObject({ status: "paused", isPrimary: false });
    const e = await http.patch(`/api/v1/projects/${a.id}`).set(p.h).send({ isPrimary: true }).expect(422);
    expect(e.body.code).toBe("primary_must_be_active");
  });

  it("reenviar o mesmo id não duplica", async () => {
    const p = await pessoa("reenvio");
    const id = "bbbbbbbb-0000-4000-8000-000000000001";
    await http.post("/api/v1/projects").set(p.h).send({ id, title: "Um" }).expect(201);
    await http.post("/api/v1/projects").set(p.h).send({ id, title: "Um" }).expect(201);
    expect(await p.lista()).toHaveLength(1);
    const tid = "bbbbbbbb-0000-4000-8000-000000000002";
    await p.tarefa(id, { id: tid, title: "T" });
    await p.tarefa(id, { id: tid, title: "T" });
    expect((await http.get(`/api/v1/projects/${id}/tasks`).set(p.h).expect(200)).body).toHaveLength(1);
  });

  it("valida nome vazio e edição sem nada", async () => {
    const p = await pessoa("valida");
    const r = await http.post("/api/v1/projects").set(p.h).send({ title: "   " }).expect(422);
    expect(r.body.fields[0]).toEqual({ field: "title", message: "Escreva o nome do projeto." });
    const a = await p.projeto("A");
    await http.patch(`/api/v1/projects/${a.id}`).set(p.h).send({}).expect(422);
    await http.post(`/api/v1/projects/${a.id}/tasks`).set(p.h).send({ title: "x", dueDate: "2026-02-30" }).expect(422);
  });

  it("excluir apaga de verdade o projeto e as tarefas, e a auditoria não guarda o nome", async () => {
    const p = await pessoa("exclui");
    const a = await p.projeto("Nome particular");
    const t = await p.tarefa(a.id, { title: "Tarefa particular" });
    await http.delete(`/api/v1/projects/${a.id}`).set(p.h).expect(204);
    await http.get(`/api/v1/projects/${a.id}`).set(p.h).expect(404);
    await http.get(`/api/v1/tasks/${t.id}`).set(p.h).expect(404);
    expect((await db.query("SELECT 1 FROM tasks WHERE id = $1", [t.id])).rowCount).toBe(0);
    const ev = await db.query("SELECT metadata FROM audit_events WHERE action = 'project_deleted' AND resource_id = $1", [a.id]);
    expect(ev.rows).toEqual([{ metadata: null }]);
  });
});

describe("tarefas e próxima ação", () => {
  it("sugere a tarefa em andamento, depois a de maior prioridade", async () => {
    const p = await pessoa("ordem");
    const a = await p.projeto("A");
    await p.tarefa(a.id, { title: "comum" });
    const alta = await p.tarefa(a.id, { title: "alta", priority: "high", dueDate: "2026-12-31", nextAction: "Abrir o arquivo" });
    const baixa = await p.tarefa(a.id, { title: "baixa", priority: "low" });
    const ver = async () => (await http.get(`/api/v1/projects/${a.id}`).set(p.h).expect(200)).body;
    expect((await ver()).nextTask).toMatchObject({ id: alta.id, nextAction: "Abrir o arquivo", dueDate: "2026-12-31" });
    await http.patch(`/api/v1/tasks/${baixa.id}`).set(p.h).send({ status: "doing" }).expect(200);
    expect((await ver()).nextTask.id).toBe(baixa.id);
    await http.post(`/api/v1/tasks/${baixa.id}/complete`).set(p.h).expect(200);
    expect(await ver()).toMatchObject({ openTasks: 2, doneTasks: 1, nextTask: { id: alta.id } });
  });

  it("concluir duas vezes mantém a data, e reabrir limpa", async () => {
    const p = await pessoa("conclui");
    const a = await p.projeto("A");
    const t = await p.tarefa(a.id, { title: "T" });
    const um = await http.post(`/api/v1/tasks/${t.id}/complete`).set(p.h).expect(200);
    const dois = await http.post(`/api/v1/tasks/${t.id}/complete`).set(p.h).expect(200);
    expect(um.body.task.completedAt).toBeTruthy();
    expect(dois.body.task.completedAt).toBe(um.body.task.completedAt);
    const r = await http.patch(`/api/v1/tasks/${t.id}`).set(p.h).send({ status: "todo" }).expect(200);
    expect(r.body.task.completedAt).toBeNull();
  });

  it("edita só o que foi enviado e permite limpar prazo e próxima ação", async () => {
    const p = await pessoa("edita");
    const a = await p.projeto("A");
    const t = await p.tarefa(a.id, { title: "T", dueDate: "2026-12-31", nextAction: "passo" });
    const r = await http.patch(`/api/v1/tasks/${t.id}`).set(p.h).send({ title: "Novo" }).expect(200);
    expect(r.body.task).toMatchObject({ title: "Novo", dueDate: "2026-12-31", nextAction: "passo" });
    const l = await http.patch(`/api/v1/tasks/${t.id}`).set(p.h).send({ dueDate: null, nextAction: "" }).expect(200);
    expect(l.body.task).toMatchObject({ dueDate: null, nextAction: null });
    await http.delete(`/api/v1/tasks/${t.id}`).set(p.h).expect(204);
    await http.delete(`/api/v1/tasks/${t.id}`).set(p.h).expect(404);
  });

  it("texto com sofrimento intenso salva normalmente e pede o cartão de ajuda", async () => {
    const p = await pessoa("ajuda");
    const a = await p.projeto("A");
    const r = await http.post(`/api/v1/projects/${a.id}/tasks`).set(p.h).send({ title: "T", nextAction: "eu quero morrer" }).expect(201);
    expect(r.body).toMatchObject({ supportPrompt: true, task: { nextAction: "eu quero morrer" } });
  });
});

describe("retomada (obstáculos)", () => {
  const aceitar = (h: { Authorization: string }, version = "2") =>
    http.put("/api/v1/me/consents").set(h).send({ purpose: "wellbeing_records", version, granted: true }).expect(200);
  const daqui = (min: number) => new Date(Date.now() + min * 60_000).toISOString();

  async function comTarefa(nome: string) {
    const p = await pessoa(nome);
    const a = await p.projeto("A");
    const t = await p.tarefa(a.id, { title: "T" });
    return { ...p, a, t, url: `/api/v1/tasks/${t.id}` };
  }

  it("exige o aceite da versão do texto que cita obstáculos", async () => {
    const p = await comTarefa("ret-consent");
    const corpo = { category: "fatigue", nextStep: "passo" };
    expect((await http.post(`${p.url}/obstacles`).set(p.h).send(corpo).expect(403)).body.code).toBe("consent_required");
    await aceitar(p.h, "1");
    await http.post(`${p.url}/obstacles`).set(p.h).send(corpo).expect(403);
    await aceitar(p.h);
    await http.post(`${p.url}/obstacles`).set(p.h).send(corpo).expect(201);
  });

  it("trava com passo e horário, sai da próxima ação e retomar limpa tudo", async () => {
    const p = await comTarefa("ret-fluxo");
    await aceitar(p.h);
    const resumeAt = daqui(60);
    const r = await http.post(`${p.url}/obstacles`).set(p.h).send({ category: "uncertainty", nextStep: "Escrever a dúvida", resumeAt }).expect(201);
    expect(r.body.task).toMatchObject({ status: "blocked", nextAction: "Escrever a dúvida", resumeAt });
    const projeto = async () => (await http.get(`/api/v1/projects/${p.a.id}`).set(p.h).expect(200)).body;
    expect(await projeto()).toMatchObject({ openTasks: 1, nextTask: null, resumeTasks: [{ id: p.t.id }] });
    const v = await http.post(`${p.url}/resume`).set(p.h).expect(200);
    expect(v.body.task).toMatchObject({ status: "doing", resumeAt: null, nextAction: "Escrever a dúvida" });
    expect(await projeto()).toMatchObject({ nextTask: { id: p.t.id }, resumeTasks: [] });
    const l = await http.get(`${p.url}/obstacles`).set(p.h).expect(200);
    expect(l.body).toEqual([expect.objectContaining({ category: "uncertainty", resolvedAt: expect.any(String) })]);
  });

  it("um obstáculo aberto por tarefa: registrar de novo atualiza, e reenvio antigo não trava outra vez", async () => {
    const p = await comTarefa("ret-um");
    await aceitar(p.h);
    const id = "cccccccc-0000-4000-8000-000000000001";
    await http.post(`${p.url}/obstacles`).set(p.h).send({ id, category: "fatigue", nextStep: "um" }).expect(201);
    await Promise.all(["dois", "três"].map((nextStep) => http.post(`${p.url}/obstacles`).set(p.h).send({ category: "workload", nextStep }).expect(201)));
    expect((await http.get(`${p.url}/obstacles`).set(p.h)).body).toEqual([expect.objectContaining({ id, category: "workload", resolvedAt: null })]);
    await http.post(`${p.url}/complete`).set(p.h).expect(200);
    const r = await http.post(`${p.url}/obstacles`).set(p.h).send({ id, category: "fatigue", nextStep: "um" }).expect(201);
    expect(r.body.task.status).toBe("done");
  });

  it("descrição fica cifrada, pede o cartão de ajuda quando preciso e não vai para a auditoria", async () => {
    const p = await comTarefa("ret-cifra");
    await aceitar(p.h);
    const description = "segredinho: eu quero morrer";
    const r = await http.post(`${p.url}/obstacles`).set(p.h).send({ category: "other", description, nextStep: "passo" }).expect(201);
    expect(r.body.supportPrompt).toBe(true);
    const l = await http.get(`${p.url}/obstacles`).set(p.h).expect(200);
    expect(l.body[0].description).toBe(description);
    const linha = await db.query("SELECT description_encrypted FROM obstacles WHERE id = $1", [l.body[0].id]);
    expect(linha.rows[0].description_encrypted).toMatch(/^v1:/);
    expect((await db.query("SELECT 1 FROM audit_events WHERE metadata::text ILIKE '%segredinho%'")).rowCount).toBe(0);
    await http.delete(`/api/v1/obstacles/${l.body[0].id}`).set(p.h).expect(204);
    expect((await db.query("SELECT 1 FROM obstacles WHERE id = $1", [l.body[0].id])).rowCount).toBe(0);
  });

  it("valida motivo, passo e horário distante", async () => {
    const p = await comTarefa("ret-valida");
    await aceitar(p.h);
    const r = await http.post(`${p.url}/obstacles`).set(p.h).send({ category: "depressed", nextStep: " " }).expect(422);
    expect(r.body.fields.map((f: { field: string }) => f.field).sort()).toEqual(["category", "nextStep"]);
    await http.post(`${p.url}/obstacles`).set(p.h).send({ category: "other", nextStep: "x", resumeAt: daqui(60 * 24 * 40) }).expect(422);
  });

  it("ninguém registra, vê, apaga nem retoma na tarefa de outra pessoa", async () => {
    const p = await comTarefa("ret-dona");
    const o = await pessoa("ret-outra");
    await aceitar(p.h);
    await aceitar(o.h);
    await http.post(`${p.url}/obstacles`).set(p.h).send({ category: "other", nextStep: "x" }).expect(201);
    const id = (await http.get(`${p.url}/obstacles`).set(p.h)).body[0].id as string;
    await http.post(`${p.url}/obstacles`).set(o.h).send({ category: "other", nextStep: "y" }).expect(404);
    await http.get(`${p.url}/obstacles`).set(o.h).expect(404);
    await http.post(`${p.url}/resume`).set(o.h).expect(404);
    await http.delete(`/api/v1/obstacles/${id}`).set(o.h).expect(404);
    expect((await http.get(`${p.url}/obstacles`).set(p.h)).body).toHaveLength(1);
    await http.get(`${p.url}/obstacles`).expect(401);
  });
});

describe("isolamento entre pessoas", () => {
  it("ninguém vê, altera, apaga nem usa projeto ou tarefa de outra pessoa", async () => {
    const dona = await pessoa("dona");
    const outra = await pessoa("outra");
    const a = await dona.projeto("Da dona");
    const t = await dona.tarefa(a.id, { title: "Tarefa da dona" });
    const dela = await outra.projeto("Da outra");
    const h = outra.h;
    await http.get(`/api/v1/projects/${a.id}`).set(h).expect(404);
    await http.patch(`/api/v1/projects/${a.id}`).set(h).send({ title: "x" }).expect(404);
    await http.delete(`/api/v1/projects/${a.id}`).set(h).expect(404);
    await http.get(`/api/v1/projects/${a.id}/tasks`).set(h).expect(404);
    await http.post(`/api/v1/projects/${a.id}/tasks`).set(h).send({ title: "x" }).expect(404);
    await http.get(`/api/v1/tasks/${t.id}`).set(h).expect(404);
    await http.patch(`/api/v1/tasks/${t.id}`).set(h).send({ title: "x" }).expect(404);
    await http.post(`/api/v1/tasks/${t.id}/complete`).set(h).expect(404);
    await http.delete(`/api/v1/tasks/${t.id}`).set(h).expect(404);
    // tentar aproveitar o id de outra pessoa
    await http.post("/api/v1/projects").set(h).send({ id: a.id, title: "x" }).expect(409);
    await http.post(`/api/v1/projects/${dela.id}/tasks`).set(h).send({ id: t.id, title: "x" }).expect(409);
    expect((await outra.lista()).map((p) => p.id)).toEqual([dela.id]);
    expect((await http.get(`/api/v1/tasks/${t.id}`).set(dona.h).expect(200)).body).toMatchObject({ title: "Tarefa da dona", status: "todo" });
  });

  it("o próprio banco recusa tarefa de uma pessoa no projeto de outra e dois principais", async () => {
    const x = await pessoa("banco-x");
    const y = await pessoa("banco-y");
    const px = await x.projeto("X");
    const px2 = await x.projeto("X2");
    await y.projeto("Y");
    const dono = await db.query("SELECT id FROM users WHERE email = 'banco-y@projetos.exemplo.com'");
    await expect(
      db.query("INSERT INTO tasks (id, project_id, user_id, title, updated_at) VALUES (gen_random_uuid(), $1, $2, 't', now())", [px.id, dono.rows[0].id]),
    ).rejects.toThrow(/tasks_project_id_user_id_fkey/);
    await expect(db.query("UPDATE projects SET is_primary = true WHERE id = $1", [px2.id])).rejects.toThrow(/projects_um_principal_por_pessoa/);
  });

  it("sem login não acessa", async () => {
    await http.get("/api/v1/projects").expect(401);
    await http.post("/api/v1/projects").send({ title: "x" }).expect(401);
    await http.get("/api/v1/tasks/bbbbbbbb-0000-4000-8000-000000000002").expect(401);
  });
});
