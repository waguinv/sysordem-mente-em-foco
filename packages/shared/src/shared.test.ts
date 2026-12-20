import { describe, expect, it } from "vitest";

import {
  cadastroSchema,
  codigoCompleto,
  CONTATOS_AJUDA,
  deveOferecerAjuda,
  eventoCentralSchema,
  informacoesSuporte,
  novoChamadoSchema,
  novoCodigoErro,
  TELAS,
  telaDoEndereco,
} from "./index.js";

describe("catálogo de telas", () => {
  it("códigos no formato MOD-NN e sem repetição", () => {
    for (const t of TELAS) expect(t.codigo).toMatch(/^[A-Z]{3}-\d{2}$/);
    expect(new Set(TELAS.map((t) => t.codigo)).size).toBe(TELAS.length);
  });

  it("rotas sem repetição", () => {
    const rotas = TELAS.flatMap((t) => (t.rota ? [t.rota] : []));
    expect(new Set(rotas).size).toBe(rotas.length);
  });

  it("código completo leva a sigla MEF", () => {
    expect(codigoCompleto(telaDoEndereco("/ajuda-agora")!)).toBe("MEF-AJU-01");
  });

  it("reconhece rota com barra no fim e com parâmetros de busca", () => {
    expect(telaDoEndereco("/")?.codigo).toBe("BOA-01");
    expect(telaDoEndereco("/entrar/")?.codigo).toBe("AUT-01");
    expect(telaDoEndereco("/suporte/chamados?x=1")?.codigo).toBe("SUP-02");
    expect(telaDoEndereco("/nao-existe")).toBeNull();
  });
});

describe("informações para o suporte", () => {
  it("leva aplicação, versão, tela e rota modelo, sem dados pessoais", () => {
    const texto = informacoesSuporte({
      tela: telaDoEndereco("/suporte")!,
      versao: "abc1234",
      plataforma: "android",
      quando: new Date(2026, 11, 20, 9, 5),
      erro: "a1b2c3d4",
    });
    expect(texto).toContain("Aplicação: Mente em Foco (MEF)");
    expect(texto).toContain("Tela: MEF-SUP-01 · Preciso de ajuda");
    expect(texto).toContain("Rota: /suporte");
    expect(texto).toContain("Quando: 20/12/2026 09:05");
    expect(texto).toContain("Código do erro: a1b2c3d4");
    expect(texto).not.toMatch(/@|senha|token/i);
  });

  it("código do erro tem 8 caracteres hexadecimais", () => {
    const gerar = (b: Uint8Array) => {
      b.set([0xde, 0xad, 0xbe, 0xef]);
      return b;
    };
    expect(novoCodigoErro(gerar)).toBe("deadbeef");
  });
});

describe("cadastro", () => {
  const base = {
    email: "  Pessoa@Exemplo.COM ",
    password: "senha-bem-longa",
    displayName: "Ana",
    ageConfirmed: true,
    termsVersion: "1",
    privacyVersion: "1",
  };

  it("normaliza o e-mail e aplica o fuso padrão", () => {
    const r = cadastroSchema.parse(base);
    expect(r.email).toBe("pessoa@exemplo.com");
    expect(r.timezone).toBe("America/Sao_Paulo");
  });

  it("exige confirmação de 18+", () => {
    const r = cadastroSchema.safeParse({ ...base, ageConfirmed: false });
    expect(r.success).toBe(false);
    expect(r.error?.issues[0]?.message).toContain("18 anos");
  });

  it("recusa senha curta", () => {
    expect(cadastroSchema.safeParse({ ...base, password: "curta" }).success).toBe(false);
  });
});

describe("ajuda agora", () => {
  it("tem CVV 188 e SAMU 192", () => {
    const numeros = CONTATOS_AJUDA.map((c) => c.telefone);
    expect(numeros).toContain("188");
    expect(numeros).toContain("192");
  });

  it("oferece ajuda para expressões de sofrimento, com ou sem acento", () => {
    expect(deveOferecerAjuda("Hoje eu só queria morrer, quero morrer")).toBe(true);
    expect(deveOferecerAjuda("Pensei em SUICÍDIO")).toBe(true);
    expect(deveOferecerAjuda("não quero mais viver assim")).toBe(true);
  });

  it("não oferece para texto comum", () => {
    expect(deveOferecerAjuda("Dia cansativo, mas terminei o relatório")).toBe(false);
    expect(deveOferecerAjuda("")).toBe(false);
    expect(deveOferecerAjuda(null)).toBe(false);
  });
});

describe("suporte", () => {
  it("exige relato com pelo menos 10 caracteres", () => {
    expect(novoChamadoSchema.safeParse({ happened: "erro" }).success).toBe(false);
    expect(novoChamadoSchema.parse({ happened: "O botão de salvar não responde" }).screenCode).toBeNull();
  });

  it("valida evento da Central", () => {
    const ok = eventoCentralSchema.safeParse({
      schema: "sysordem.support.event/v1",
      event_id: "ev-1",
      type: "replied",
      ticket_id: "6f1c2a8e-1b2c-4d5e-8f90-123456789abc",
      central_ref: "CTR-00001",
      status: "IN_REVIEW",
      reply: "Olá!",
      occurred_at: "2026-12-20T10:00:00+00:00",
    });
    expect(ok.success).toBe(true);
    expect(eventoCentralSchema.safeParse({ schema: "outro" }).success).toBe(false);
  });
});
