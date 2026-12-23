import { describe, expect, it } from "vitest";

import { limiteDaAuditoria } from "./audit/audit-retention.service.js";
import { conferirSenha, gerarHashSenha, HASH_FALSO } from "./auth/password.js";
import { SessaoWeb } from "./auth/sessao-web.js";
import { hashToken, novoTokenOpaco } from "./auth/token.js";
import { Cifra } from "./checkin/cifra.js";
import { criarEmailSender, mensagemRedefinicao } from "./auth/email.sender.js";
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
  const base = { DATABASE_URL: "postgresql://x", JWT_ACCESS_SECRET: "a".repeat(40), NOTES_ENCRYPTION_KEY: "ab".repeat(32) };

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

describe("criptografia das observações", () => {
  const cifra = new Cifra("ab".repeat(32));

  it("cifra com versão da chave e volta ao texto original", () => {
    const c = cifra.cifrar("texto íntimo do usuário");
    expect(c).toMatch(/^v1:/);
    expect(c).not.toContain("íntimo");
    expect(cifra.decifrar(c)).toBe("texto íntimo do usuário");
    expect(cifra.cifrar("igual")).not.toBe(cifra.cifrar("igual"));
  });

  it("recusa texto adulterado ou chave errada", () => {
    const c = cifra.cifrar("original");
    const partes = c.split(":");
    partes[3] = Buffer.from("adulterado").toString("base64");
    expect(() => cifra.decifrar(partes.join(":"))).toThrow();
    expect(() => new Cifra("cd".repeat(32)).decifrar(c)).toThrow();
  });

  it("exige chave de 64 caracteres hexadecimais, sem mostrar o valor no erro", () => {
    expect(() => new Cifra("curta")).toThrow(/NOTES_ENCRYPTION_KEY/);
    expect(() => carregarEnv({ DATABASE_URL: "postgresql://x", JWT_ACCESS_SECRET: "a".repeat(40) })).toThrow(/NOTES_ENCRYPTION_KEY/);
    expect(() => carregarEnv({ DATABASE_URL: "postgresql://x", JWT_ACCESS_SECRET: "a".repeat(40), NOTES_ENCRYPTION_KEY: "zz-valor" })).not.toThrow(/zz-valor/);
  });
});

describe("configuração do e-mail", () => {
  const base = { DATABASE_URL: "postgresql://x", JWT_ACCESS_SECRET: "x".repeat(32), NOTES_ENCRYPTION_KEY: "1f".repeat(32) };
  const smtp = { SMTP_HOST: "smtp.exemplo.com", SMTP_USER: "u", SMTP_PASSWORD: "p", EMAIL_FROM: "nao-responda@exemplo.com" };

  it("vazia sobe com o envio desligado; completa liga", () => {
    const vazia = carregarEnv({ ...base, SMTP_HOST: "", SMTP_PORT: "", SMTP_USER: "", SMTP_PASSWORD: "", EMAIL_FROM: "", APP_PUBLIC_URL: "" });
    expect(criarEmailSender(vazia).disponivel).toBe(false);
    expect(vazia.APP_PUBLIC_URL).toBe("https://mentefoco.sysordemsaude.com.br");
    expect(criarEmailSender(carregarEnv({ ...base, ...smtp })).disponivel).toBe(true);
  });

  it("pela metade, diz o que falta sem mostrar valores", () => {
    expect(() => carregarEnv({ ...base, ...smtp, SMTP_PASSWORD: "" })).toThrow(/falta preencher SMTP_PASSWORD$/);
  });

  it("a mensagem vai só em texto, com o link inteiro (no HTML, o provedor trocaria o link para contar cliques)", () => {
    const m = mensagemRedefinicao("https://exemplo.com/redefinir-senha#token=abc", 30);
    expect(Object.keys(m).sort((a, b) => a.localeCompare(b))).toEqual(["subject", "text"]);
    expect(m.text).toContain("\nhttps://exemplo.com/redefinir-senha#token=abc\n");
    expect(m.text).toContain("30 minutos");
  });

  it("em produção, o link do e-mail precisa ser https", () => {
    expect(() => carregarEnv({ ...base, NODE_ENV: "production", APP_PUBLIC_URL: "http://exemplo.com" })).toThrow(/https/);
  });
});

describe("cookie da sessão web em produção", () => {
  it("só vai por HTTPS e não pode ser gravado por um subdomínio vizinho", () => {
    const web = new SessaoWeb({ ...carregarEnv({ DATABASE_URL: "postgresql://x", JWT_ACCESS_SECRET: "x".repeat(32), NOTES_ENCRYPTION_KEY: "1f".repeat(32) }), NODE_ENV: "production" });
    const gravados: unknown[][] = [];
    const req = { headers: { "x-mef-cliente": "web" } } as never;
    const res = { setHeader: () => undefined, cookie: (...a: unknown[]) => gravados.push(a) } as never;
    web.entregar(req, res, { accessToken: "a", refreshToken: "r", expiresIn: 1 });
    // o prefixo "__Host-" exige secure, path "/" e nenhum domain; sem maxAge, termina ao fechar o navegador
    expect(gravados).toEqual([["__Host-mef_sessao", "r", { httpOnly: true, secure: true, sameSite: "strict", path: "/" }]]);
  });
});

describe("prazo da auditoria", () => {
  it("são 12 meses de calendário, inclusive em ano bissexto", () => {
    expect(limiteDaAuditoria(new Date("2027-12-22T10:00:00.000Z")).toISOString()).toBe("2026-12-22T10:00:00.000Z");
    expect(limiteDaAuditoria(new Date("2028-02-29T10:00:00.000Z")).toISOString()).toBe("2027-03-01T10:00:00.000Z");
  });
});
