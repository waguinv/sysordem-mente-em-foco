import { describe, expect, it } from "vitest";

import {
  cadastroSchema,
  dataLocalHoje,
  contar,
  descreverHorario,
  diaDaSemana,
  media,
  horarioDaOpcao,
  lerDataBr,
  ordenarTarefas,
  proximaTarefa,
  editarCheckinSchema,
  formatarData,
  novoCheckinSchema,
  somarDias,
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

describe("check-in", () => {
  const base = { localDate: "2026-12-20", focusScore: 3, energyScore: 4, mood: "calm", sleepBand: "h7_8", execution: "partial" };

  it("aceita check-in válido e transforma observação vazia em null", () => {
    const r = novoCheckinSchema.parse({ ...base, notes: "   " });
    expect(r.notes).toBeNull();
  });

  it("recusa nota fora de 1 a 5, data impossível e valores desconhecidos", () => {
    expect(novoCheckinSchema.safeParse({ ...base, focusScore: 0 }).success).toBe(false);
    expect(novoCheckinSchema.safeParse({ ...base, energyScore: 2.5 }).success).toBe(false);
    expect(novoCheckinSchema.safeParse({ ...base, localDate: "2026-02-30" }).success).toBe(false);
    expect(novoCheckinSchema.safeParse({ ...base, mood: "depressed" }).success).toBe(false);
  });

  it("edição precisa alterar algo", () => {
    expect(editarCheckinSchema.safeParse({}).success).toBe(false);
    expect(editarCheckinSchema.safeParse({ mood: "other" }).success).toBe(true);
  });

  it("calcula a data local no fuso da pessoa", () => {
    // 01:30 UTC ainda é o dia anterior em São Paulo
    expect(dataLocalHoje("America/Sao_Paulo", new Date("2026-12-21T01:30:00Z"))).toBe("2026-12-20");
    expect(somarDias("2026-12-31", 1)).toBe("2027-01-01");
    expect(formatarData("2026-12-20")).toBe("20/12/2026");
  });
});

describe("projetos e tarefas", () => {
  const t = (id: string, extra: Partial<Parameters<typeof ordenarTarefas>[0][number]> = {}) => ({
    id,
    status: "todo" as const,
    priority: "medium" as const,
    dueDate: null,
    createdAt: "2026-12-01T00:00:00Z",
    ...extra,
  });

  it("ordena por andamento, prioridade, prazo e a mais antiga", () => {
    const lista = [
      t("feita", { status: "done", priority: "high" }),
      t("travada", { status: "blocked", priority: "high" }),
      t("sem-prazo"),
      t("nova", { createdAt: "2026-12-05T00:00:00Z" }),
      t("com-prazo", { dueDate: "2026-12-30" }),
      t("alta", { priority: "high" }),
      t("fazendo", { status: "doing", priority: "low" }),
    ];
    expect(ordenarTarefas(lista).map((x) => x.id)).toEqual(["fazendo", "alta", "com-prazo", "sem-prazo", "nova", "travada", "feita"]);
    expect(proximaTarefa(lista)?.id).toBe("fazendo");
  });

  it("não sugere tarefa concluída", () => {
    expect(proximaTarefa([t("a", { status: "done" })])).toBeNull();
    expect(proximaTarefa([])).toBeNull();
  });

  it("lê data brasileira e recusa a que não existe", () => {
    expect(lerDataBr("5/1/2027")).toBe("2027-01-05");
    expect(lerDataBr("31/12/2026")).toBe("2026-12-31");
    expect(lerDataBr("30/02/2026")).toBeNull();
    expect(lerDataBr("2026-12-31")).toBeNull();
  });
});

describe("retomada", () => {
  it("calcula o horário de cada opção", () => {
    const agora = new Date(2026, 11, 31, 22, 30);
    expect(horarioDaOpcao("sem", agora)).toBeNull();
    expect(horarioDaOpcao("15min", agora)).toBe(new Date(2026, 11, 31, 22, 45).toISOString());
    expect(horarioDaOpcao("amanha", agora)).toBe(new Date(2027, 0, 1, 9).toISOString());
  });

  it("descreve o horário no fuso da pessoa", () => {
    const agora = new Date("2026-12-22T15:00:00Z");
    const sp = "America/Sao_Paulo";
    expect(descreverHorario("2026-12-22T18:00:00Z", sp, agora)).toBe("hoje às 15:00");
    expect(descreverHorario("2026-12-23T12:00:00Z", sp, agora)).toBe("amanhã às 09:00");
    expect(descreverHorario("2026-12-30T12:00:00Z", sp, agora)).toBe("30/12/2026 às 09:00");
  });

  it("tarefa com retomada marcada não vira próxima ação", () => {
    const t = { id: "a", status: "blocked" as const, priority: "high" as const, dueDate: null, createdAt: "2026-12-01T00:00:00Z" };
    expect(proximaTarefa([{ ...t, resumeAt: "2026-12-22T18:00:00Z" }])).toBeNull();
    expect(proximaTarefa([t])?.id).toBe("a");
  });
});

describe("painel", () => {
  it("dia sem registro não puxa a média para baixo", () => {
    expect(media([5, null, 2, null])).toBe(3.5);
    expect(media([null, null])).toBeNull();
    expect(media([3, 3, 4])).toBe(3.3);
  });

  it("conta na ordem oficial e nomeia o dia da semana", () => {
    expect(contar(["a", "b", "c"], ["c", "a", "c"])).toEqual([{ value: "a", count: 1 }, { value: "c", count: 2 }]);
    expect(diaDaSemana("2026-12-22")).toBe("ter");
  });
});
