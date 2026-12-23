import { act, render, waitFor } from "@testing-library/react-native";
import { useEffect } from "react";
import { Platform } from "react-native";

import { chamarApi, ErroApi } from "../lib/api";
import { AuthProvider, useAuth } from "../lib/auth";

jest.mock("../lib/lembrete", () => ({ desligarLembrete: async () => undefined }));
jest.mock("../lib/api", () => ({ ...jest.requireActual("../lib/api"), chamarApi: jest.fn() }));

const ana = { id: "u1", email: "ana@exemplo.com", displayName: "Ana", timezone: "America/Sao_Paulo" };
const bia = { id: "u2", email: "bia@exemplo.com", displayName: "Bia", timezone: "America/Sao_Paulo" };

/** Navegador e servidor simulados: o cookie só existe do lado de fora do app. */
let cookie: typeof ana | null = null;
let online = true;
let acessoVale = true;
const feitos: string[] = [];
const armazenamento = new Map<string, string>();
const sistema = Platform.OS;

let auth: ReturnType<typeof useAuth>;
function Espia() {
  const atual = useAuth();
  useEffect(() => {
    auth = atual;
  });
  return null;
}
async function abrirPagina() {
  const r = await render(
    <AuthProvider>
      <Espia />
    </AuthProvider>,
  );
  await waitFor(() => expect(auth.carregando).toBe(false));
  return r;
}

beforeAll(() => {
  Platform.OS = "web";
  Object.defineProperty(globalThis, "localStorage", {
    configurable: true,
    value: {
      getItem: (k: string) => armazenamento.get(k) ?? null,
      setItem: (k: string, v: string) => void armazenamento.set(k, v),
      removeItem: (k: string) => void armazenamento.delete(k),
    },
  });
});
afterAll(() => {
  Platform.OS = sistema;
});

beforeEach(() => {
  cookie = ana;
  online = true;
  acessoVale = true;
  feitos.length = 0;
  armazenamento.clear();
  jest.mocked(chamarApi).mockImplementation(async (caminho, opcoes) => {
    if (!online) throw new ErroApi("Sem conexão", 0, "offline");
    if (caminho === "/auth/refresh") {
      expect(opcoes?.body).toEqual({});
      if (!cookie) throw new ErroApi("Sua sessão expirou.", 401, "session_expired");
      acessoVale = true;
      return { accessToken: cookie.id, refreshToken: "", expiresIn: 900 };
    }
    if (caminho === "/auth/logout") return void (cookie = null);
    if (caminho === "/auth/login") {
      cookie = bia;
      return { accessToken: bia.id, refreshToken: "", expiresIn: 900 };
    }
    if (!opcoes?.token || !acessoVale) throw new ErroApi("Entre na sua conta.", 401, "unauthorized");
    if (caminho === "/me") return opcoes.token === ana.id ? { ...ana } : { ...bia };
    feitos.push(`${opcoes.token} ${caminho}`);
    return { ok: true };
  });
});

describe("sessão no navegador", () => {
  it("recarregar a página reabre a conta, sem guardar nada no navegador", async () => {
    await abrirPagina();
    expect(auth.usuario).toEqual(ana);
    expect(armazenamento.size).toBe(0);
  });

  it("quem não tem conta aberta vê a entrada", async () => {
    cookie = null;
    await abrirPagina();
    expect(auth.usuario).toBeNull();
  });

  it("sair sem internet: recarregar não reabre a conta, nem depois que a internet volta", async () => {
    const pagina = await abrirPagina();
    online = false;
    await act(() => auth.sair());
    expect(auth.usuario).toBeNull();
    await pagina.unmount();

    const semRede = await abrirPagina();
    expect(auth.usuario).toBeNull();
    await semRede.unmount();

    online = true;
    await abrirPagina();
    expect(auth.usuario).toBeNull();
    expect(cookie).toBeNull();
    expect(armazenamento.size).toBe(0);
  });

  it("outra aba entrou com outra conta: nada desta aba é gravado na conta errada", async () => {
    await abrirPagina();
    cookie = bia;
    acessoVale = false;
    await act(async () => {
      await expect(auth.chamar("/checkins", { method: "POST", body: {} })).rejects.toMatchObject({ code: "account_changed" });
    });
    expect(auth.usuario).toBeNull();
    expect(feitos).toEqual([]);
  });

  it("entrar de novo depois de sair funciona normalmente", async () => {
    await abrirPagina();
    await act(() => auth.sair());
    await act(() => auth.entrar({ email: bia.email, password: "senha-bem-longa" }));
    expect(auth.usuario).toEqual(bia);
    await act(async () => void (await auth.chamar("/projects")));
    expect(feitos).toEqual(["u2 /projects"]);
  });
});
