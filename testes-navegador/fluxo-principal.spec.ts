import { randomUUID } from "node:crypto";

import { expect, type Page, test } from "@playwright/test";

const COOKIE = "__Host-mef_sessao";
let problemas: string[] = [];

/** Erros que a pessoa não vê: exceção na página ou algo barrado pela política de segurança do site. */
function vigiar(page: Page): void {
  page.on("pageerror", (e) => problemas.push(`exceção: ${e.message}`));
  page.on("console", (m) => {
    if (m.type() === "error" && /content security policy|refused to/i.test(m.text())) problemas.push(m.text());
  });
}

test.beforeEach(({ page }) => {
  problemas = [];
  vigiar(page);
});
test.afterEach(() => expect(problemas).toEqual([]));

const botao = (page: Page, nome: string | RegExp) => page.getByRole("button", { name: nome, exact: true });
const campo = (page: Page, rotulo: string) => page.getByRole("textbox", { name: rotulo, exact: true });
const ola = (page: Page) => page.getByRole("heading", { name: "Olá, Teste" });

/** Conta nova a cada execução; a senha é aleatória e não aparece em lugar nenhum. */
async function criarConta(page: Page) {
  const conta = { email: `${randomUUID()}@exemplo.com`, senha: randomUUID() };
  await page.goto("/");
  await botao(page, "Criar conta").click();
  await campo(page, "Como quer ser chamado(a)").fill("Teste");
  await campo(page, "E-mail").fill(conta.email);
  await campo(page, "Senha (mínimo 10 caracteres)").fill(conta.senha);
  await page.getByRole("checkbox", { name: /18 anos ou mais/ }).click();
  await page.getByRole("checkbox", { name: /Li e aceito/ }).click();
  await botao(page, "Criar conta").click();
  await expect(ola(page)).toBeVisible();
  return conta;
}

async function entrar(page: Page, conta: { email: string; senha: string }) {
  await page.goto("/entrar");
  await campo(page, "E-mail").fill(conta.email);
  await campo(page, "Senha").fill(conta.senha);
  await botao(page, "Entrar").click();
}

async function aceitarConsentimento(page: Page) {
  await botao(page, "Fazer o check-in de hoje").click();
  await botao(page, "Aceito o uso dos meus registros").click();
  await expect(page.getByRole("heading", { name: "Check-in de hoje" })).toBeVisible();
}

async function preencherCheckin(page: Page) {
  const opcao = async (grupo: string, valor: string) => page.getByRole("radio", { name: `${grupo}: ${valor}` }).click();
  await opcao("Como esteve seu foco?", "4");
  await opcao("E sua disposição?", "3");
  await opcao("Como você se sentiu?", "Calmo(a)");
  await opcao("Quanto dormiu?", "7 a 8 h");
  await opcao("Como foi a execução do que planejou?", "Fiz parte");
  await botao(page, "Salvar check-in").click();
}

test("do cadastro à exclusão da conta", async ({ page, context }) => {
  const conta = await criarConta(page);

  await test.step("recarregar mantém a conta, com o cookie protegido", async () => {
    const cookie = (await context.cookies()).find((c) => c.name === COOKIE);
    expect(cookie).toMatchObject({ httpOnly: true, secure: true, sameSite: "Strict", path: "/", expires: -1 });
    await page.reload();
    await expect(ola(page)).toBeVisible();
    expect(await page.evaluate(() => [document.cookie, localStorage.length])).toEqual(["", 0]);
  });

  await test.step("check-in, só depois do consentimento", async () => {
    await aceitarConsentimento(page);
    await preencherCheckin(page);
    await expect(page.getByText("Check-in salvo. Obrigado por registrar.")).toBeVisible();
    await botao(page, "Ver histórico").click();
    await expect(page.getByRole("button", { name: /Calmo\(a\)\. Toque para ver ou editar/ })).toBeVisible();
  });

  await test.step("projeto, tarefa e próxima ação na tela Hoje", async () => {
    await page.goto("/projetos");
    await campo(page, "Novo projeto").fill("Curso de inglês");
    await botao(page, "Criar projeto").click();
    await expect(page.getByRole("heading", { name: "Curso de inglês" })).toBeVisible();
    // o primeiro projeto já nasce como principal
    await expect(page.getByText("Este é o seu projeto principal: aparece na tela Hoje.")).toBeVisible();
    await campo(page, "Nova tarefa").fill("Estudar a lição 3");
    await campo(page, "Próxima ação (opcional)").fill("Abrir o livro");
    await botao(page, "Adicionar tarefa").click();
    await expect(page.getByRole("button", { name: /^Estudar a lição 3,/ })).toBeVisible();
    await page.goto("/hoje");
    await expect(page.getByText("Abrir o livro", { exact: true })).toBeVisible();
    await botao(page, "Concluir tarefa").click();
    await expect(page.getByText("Tarefa concluída.")).toBeVisible();
  });

  await test.step("sair fecha a conta de verdade; entrar de novo traz os registros", async () => {
    await botao(page, "Sair da conta").click();
    await expect(botao(page, "Já tenho conta")).toBeVisible();
    await page.goto("/hoje");
    await expect(page.getByRole("heading", { name: "Entrar" })).toBeVisible();
    await entrar(page, conta);
    await expect(page.getByText(/^Check-in de hoje feito: /)).toBeVisible();
  });

  await test.step("excluir a conta impede entrar de novo", async () => {
    await page.goto("/excluir-conta");
    await campo(page, "Sua senha").fill(conta.senha);
    await page.getByRole("checkbox", { name: /não dá para desfazer/ }).click();
    await botao(page, "Excluir minha conta").click();
    await expect(page.getByRole("heading", { name: "Conta excluída" })).toBeVisible();
    await entrar(page, conta);
    await expect(page.getByText("E-mail ou senha incorretos.")).toBeVisible();
  });
});

test("check-in sem internet é enviado sozinho quando a conexão volta", async ({ page, context }) => {
  await criarConta(page);
  await aceitarConsentimento(page);
  await expect(botao(page, "Salvar check-in")).toBeVisible();
  await context.setOffline(true);
  await preencherCheckin(page);
  await expect(page.getByText(/ficou guardado neste aparelho/)).toBeVisible();
  await botao(page, "Voltar para Hoje").click();
  // o app mantém telas anteriores escondidas na página: vale só a que a pessoa vê
  const aviso = page.getByText(/1 check-in guardado neste aparelho/).filter({ visible: true });
  await expect(aviso).toBeVisible();
  await context.setOffline(false);
  await expect(aviso).toBeHidden({ timeout: 70_000 });
  // recarregar apaga a memória da aba: o que aparecer agora veio do servidor
  await page.reload();
  await expect(page.getByText(/^Check-in de hoje feito: /)).toBeVisible();
});

test("duas abas recarregando juntas continuam com a conta aberta", async ({ page, context }) => {
  await criarConta(page);
  const outra = await context.newPage();
  vigiar(outra);
  await outra.goto("/hoje");
  await expect(ola(outra)).toBeVisible();
  for (let i = 0; i < 3; i++) {
    await Promise.all([page.reload(), outra.reload()]);
    await expect(ola(page)).toBeVisible();
    await expect(ola(outra)).toBeVisible();
  }
});
