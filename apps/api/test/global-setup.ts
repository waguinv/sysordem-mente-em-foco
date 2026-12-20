import { execSync } from "node:child_process";

import pg from "pg";

export const URL_TESTE =
  process.env["TEST_DATABASE_URL"] ?? "postgresql://mef:mef_local_dev_only@127.0.0.1:5442/mente_em_foco_test";

/** Recria o banco de testes do zero e aplica as migrações versionadas (as mesmas da produção). */
export default async function setup(): Promise<void> {
  const nome = new URL(URL_TESTE).pathname.slice(1);
  if (!nome.endsWith("_test")) throw new Error(`Recusado: o banco de testes precisa terminar em "_test" (recebido: ${nome})`);
  const cliente = new pg.Client({ connectionString: URL_TESTE });
  await cliente.connect();
  await cliente.query("DROP SCHEMA IF EXISTS public CASCADE; CREATE SCHEMA public;");
  await cliente.end();
  execSync("npx prisma migrate deploy", { env: { ...process.env, DATABASE_URL: URL_TESTE }, stdio: "pipe" });
}
