import { Platform } from "react-native";

import { enviarFila, guardarNaFila, lerFila, limparFila, type ItemFila } from "../lib/fila";

const item = (dia: string, id: string): ItemFila => ({
  entity: "checkin",
  op: "upsert",
  id,
  clientUpdatedAt: `${dia}T10:00:00Z`,
  data: { localDate: dia, focusScore: 3, energyScore: 3, mood: "calm", sleepBand: "h7_8", execution: "partial", notes: null },
});

jest.mock("expo-secure-store", () => {
  const mockGuardado = new Map<string, string>();
  return {
    getItemAsync: (k: string) => Promise.resolve(mockGuardado.get(k) ?? null),
    setItemAsync: (k: string, v: string) => {
      if (!/^[\w.-]+$/.test(k)) return Promise.reject(new Error("chave inválida"));
      mockGuardado.set(k, v);
      return Promise.resolve();
    },
    deleteItemAsync: (k: string) => {
      mockGuardado.delete(k);
      return Promise.resolve();
    },
  };
});

describe.each(["web", "android"] as const)("fila de check-ins feitos sem internet (%s)", (plataforma) => {
  beforeAll(() => {
    Platform.OS = plataforma;
  });
  beforeEach(() => limparFila());

  it("guarda um por dia e só mostra para a mesma conta", async () => {
    await guardarNaFila("ana", item("2026-12-20", "11111111-1111-4111-8111-111111111111"));
    await guardarNaFila("ana", { ...item("2026-12-20", "11111111-1111-4111-8111-111111111111"), clientUpdatedAt: "2026-12-20T12:00:00Z" });
    expect(await lerFila("ana")).toHaveLength(1);
    expect((await lerFila("ana"))[0]?.clientUpdatedAt).toBe("2026-12-20T12:00:00Z");
    expect(await lerFila("bia")).toEqual([]);
  });

  it("tira o que foi aplicado ou já era mais novo no servidor, mantém o que espera consentimento", async () => {
    await guardarNaFila("ana", item("2026-12-18", "a1111111-1111-4111-8111-111111111111"));
    await guardarNaFila("ana", item("2026-12-19", "a2222222-2222-4222-8222-222222222222"));
    await guardarNaFila("ana", item("2026-12-20", "a3333333-3333-4333-8333-333333333333"));
    await guardarNaFila("ana", item("2026-12-21", "a4444444-4444-4444-8444-444444444444"));
    const resumo = await enviarFila("ana", async (itens) => [
      { id: itens[0]!.id, status: "applied" },
      { id: itens[1]!.id, status: "conflict_server_newer" },
      { id: itens[2]!.id, status: "rejected", code: "consent_required" },
      { id: itens[3]!.id, status: "rejected", code: "validation_error" },
    ]);
    expect(resumo).toEqual({ enviados: 2, pendentes: 1, recusados: 1 });
    expect((await lerFila("ana")).map((i) => i.data.localDate)).toEqual(["2026-12-20"]);
  });

  it("sem internet, nada sai da fila", async () => {
    await guardarNaFila("ana", item("2026-12-20", "b1111111-1111-4111-8111-111111111111"));
    await expect(enviarFila("ana", () => Promise.reject(new Error("offline")))).rejects.toThrow();
    expect(await lerFila("ana")).toHaveLength(1);
  });

  it("não envia a fila de outra conta", async () => {
    await guardarNaFila("ana", item("2026-12-20", "c1111111-1111-4111-8111-111111111111"));
    const enviar = jest.fn();
    expect(await enviarFila("bia", enviar)).toEqual({ enviados: 0, pendentes: 0, recusados: 0 });
    expect(enviar).not.toHaveBeenCalled();
  });
});
