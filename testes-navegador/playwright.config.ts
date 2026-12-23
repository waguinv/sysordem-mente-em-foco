import { defineConfig, devices } from "@playwright/test";

/**
 * Testes de ponta a ponta: site, API, banco e nginx de verdade, usados por um navegador.
 * Rodam no CI, dentro do ensaio de implantação. Eles criam contas, por isso só aceitam endereço de teste.
 */
const endereco = process.env["E2E_URL"] ?? "https://mef.test";
const host = new URL(endereco).hostname;
if (host !== "localhost" && !host.endsWith(".test")) throw new Error(`Endereço recusado: ${host}. Estes testes criam contas e nunca rodam em produção.`);

export default defineConfig({
  testDir: ".",
  outputDir: "resultado",
  workers: 1,
  retries: process.env["CI"] ? 1 : 0,
  forbidOnly: !!process.env["CI"],
  timeout: 90_000,
  expect: { timeout: 15_000 },
  reporter: "list",
  use: {
    ...devices["Pixel 7"],
    channel: "chrome",
    baseURL: endereco,
    // certificado gerado na hora pelo próprio ensaio
    ignoreHTTPSErrors: true,
    locale: "pt-BR",
    timezoneId: "America/Sao_Paulo",
    trace: "retain-on-failure",
  },
});
