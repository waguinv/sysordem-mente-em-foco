import { describe, expect, it } from "vitest";

import { conferirSenha, gerarHashSenha, HASH_FALSO } from "./auth/password.js";
import { hashToken, novoTokenOpaco } from "./auth/token.js";
import { carregarEnv } from "./config/env.js";
import { assinar, conferirAssinatura } from "./support/central-signature.js";
import { classificarResposta, esperaReenvio } from "./support/support.service.js";

describe("senha (argon2id)", () => {
  it("confere a senha certa e recusa a errada", async () => {
    const h = await gerarHashSenha("senha-bem-longa");
    expect(h).toMatch(/^\$argon2id\$v=19\$m=19456,t=2,p=1\$/);
    expect(await conferirSenha("senha-bem-longa", h)).toBe(true);
    expect(await conferirSenha("senha-errada!!", h)).toBe(false);
  });

  it("hashes diferentes para a mesma senha (salt aleatório)", async () => {
    expect(await gerarHashSenha("x".repeat(12))).not.toBe(await gerarHashSenha("x".repeat(12)));
  });

  it("hash falso nunca confere e formato inválido devolve false", async () => {
    expect(await conferirSenha("qualquer", HASH_FALSO)).toBe(false);
    expect(await conferirSenha("qualquer", "lixo")).toBe(false);
  });
});

describe("tokens opacos", () => {
  it("são aleatórios e o hash é estável", () => {
    const a = novoTokenOpaco();
    expect(a).not.toBe(novoTokenOpaco());
    expect(a.length).toBeGreaterThanOrEqual(40);
    expect(hashToken(a)).toBe(hashToken(a));
    expect(hashToken(a)).not.toContain(a);
  });
});

describe("assinatura da Central", () => {
  const segredo = "s".repeat(40);
  const corpo = '{"a":1}';

  it("aceita assinatura correta dentro da janela", () => {
    const ts = 1_800_000_000;
    expect(conferirAssinatura(segredo, String(ts), assinar(segredo, ts, corpo), corpo, ts + 10)).toBe(true);
  });

  it("recusa corpo alterado, segredo errado e cabeçalhos ausentes", () => {
    const ts = 1_800_000_000;
    const sig = assinar(segredo, ts, corpo);
    expect(conferirAssinatura(segredo, String(ts), sig, '{"a":2}', ts)).toBe(false);
    expect(conferirAssinatura("o".repeat(40), String(ts), sig, corpo, ts)).toBe(false);
    expect(conferirAssinatura(segredo, undefined, sig, corpo, ts)).toBe(false);
    expect(conferirAssinatura(segredo, String(ts), undefined, corpo, ts)).toBe(false);
  });

  it("recusa fora da janela de 300 s (anti-replay)", () => {
    const ts = 1_800_000_000;
    const sig = assinar(segredo, ts, corpo);
    expect(conferirAssinatura(segredo, String(ts), sig, corpo, ts + 301)).toBe(false);
    expect(conferirAssinatura(segredo, String(ts), sig, corpo, ts - 301)).toBe(false);
  });
});

describe("envio de chamados", () => {
  it("classifica respostas conforme o contrato v1", () => {
    expect(classificarResposta(201)).toBe("enviado");
    expect(classificarResposta(409)).toBe("enviado");
    expect(classificarResposta(429)).toBe("reenviar");
    expect(classificarResposta(503)).toBe("reenviar");
    expect(classificarResposta(401)).toBe("falhou");
    expect(classificarResposta(422)).toBe("falhou");
  });

  it("espera cresce 1, 2, 4… minutos e para em 60", () => {
    expect(esperaReenvio(1, 0)).toBe(60_000);
    expect(esperaReenvio(3, 0)).toBe(4 * 60_000);
    expect(esperaReenvio(12, 0)).toBe(60 * 60_000);
    expect(esperaReenvio(1, 1)).toBe(72_000);
  });
});

describe("configuração", () => {
  const base = { DATABASE_URL: "postgresql://x", JWT_ACCESS_SECRET: "a".repeat(40) };

  it("aplica padrões e trata campos vazios da Central como ausentes", () => {
    const env = carregarEnv({ ...base, SUPPORT_CENTRAL_URL: "", SUPPORT_CENTRAL_SECRET: "" });
    expect(env.PORT).toBe(3000);
    expect(env.SUPPORT_CENTRAL_URL).toBeUndefined();
    expect(env.SUPPORT_SENDER_ENABLED).toBe(true);
  });

  it("recusa segredo curto sem mostrar o valor", () => {
    expect(() => carregarEnv({ ...base, JWT_ACCESS_SECRET: "curto-demais" })).toThrow(/JWT_ACCESS_SECRET/);
    expect(() => carregarEnv({ ...base, JWT_ACCESS_SECRET: "curto-demais" })).not.toThrow(/curto-demais/);
  });

  it("em produção recusa o segredo de exemplo", () => {
    expect(() =>
      carregarEnv({ ...base, NODE_ENV: "production", JWT_ACCESS_SECRET: "replace_with_long_random_secret_at_least_32_chars" }),
    ).toThrow(/exemplo/);
  });
});
