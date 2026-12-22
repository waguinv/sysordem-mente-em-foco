import { act, render, waitFor } from "@testing-library/react-native";
import { useEffect } from "react";

import { chamarApi, ErroApi } from "../lib/api";
import { AuthProvider, useAuth } from "../lib/auth";

const mockCofre = new Map<string, string>();

jest.mock("expo-secure-store", () => ({
  getItemAsync: async (k: string) => mockCofre.get(k) ?? null,
  setItemAsync: async (k: string, v: string) => void mockCofre.set(k, v),
  deleteItemAsync: async (k: string) => void mockCofre.delete(k),
}));
jest.mock("../lib/lembrete", () => ({ desligarLembrete: async () => undefined }));
jest.mock("../lib/api", () => ({ ...jest.requireActual("../lib/api"), chamarApi: jest.fn() }));

const ana = { id: "u1", email: "ana@exemplo.com", displayName: "Ana", timezone: "America/Sao_Paulo" };
const REFRESH = "mef.refresh_token";
const USUARIO = "mef.usuario";
const semInternet = () => new ErroApi("Sem conexão", 0, "offline");

/** Servidor simulado: cada token de renovação vale uma vez; repetir encerra a sessão, como na API real. */
let online = true;
let refreshValido = "r1";
let renovacoes = 0;
let segurar: Promise<void> | null = null;
const saidas: string[] = [];

let auth: ReturnType<typeof useAuth>;
function Espia() {
  const atual = useAuth();
  useEffect(() => {
    auth = atual;
  });
  return null;
}
async function abrirApp() {
  await render(
    <AuthProvider>
      <Espia />
    </AuthProvider>,
  );
  await waitFor(() => expect(auth.carregando).toBe(false));
}

beforeEach(() => {
  mockCofre.clear();
  mockCofre.set(REFRESH, "r1");
  mockCofre.set(USUARIO, JSON.stringify(ana));
  online = true;
  refreshValido = "r1";
  renovacoes = 0;
  segurar = null;
  saidas.length = 0;
  jest.mocked(chamarApi).mockImplementation(async (caminho, opcoes) => {
    if (!online) throw semInternet();
    const token = (opcoes?.body as { refreshToken?: string } | undefined)?.refreshToken;
    if (caminho === "/auth/refresh") {
      if (segurar) await segurar;
      if (token !== refreshValido) {
        refreshValido = "encerrada";
        throw new ErroApi("Sua sessão expirou.", 401, "session_expired");
      }
      refreshValido = `r${++renovacoes + 1}`;
      return { accessToken: `a${renovacoes}`, refreshToken: refreshValido, expiresIn: 900 };
    }
    if (caminho === "/auth/logout") return void saidas.push(token ?? "");
    if (!opcoes?.token) throw new ErroApi("Entre na sua conta.", 401, "unauthorized");
    return caminho === "/me" ? { ...ana } : { ok: caminho };
  });
});

describe("abrir o app", () => {
  it("sem internet, a conta continua aberta e a chamada avisa que falta conexão", async () => {
    online = false;
    await abrirApp();
    expect(auth.usuario).toEqual(ana);
    await expect(auth.chamar("/projects")).rejects.toMatchObject({ status: 0 });
    expect(auth.usuario).toEqual(ana);
    expect(mockCofre.get(REFRESH)).toBe("r1");
  });

  it("quando a internet volta, renova a sessão sozinho", async () => {
    online = false;
    await abrirApp();
    await expect(auth.chamar("/projects")).rejects.toMatchObject({ status: 0 });
    online = true;
    await act(async () => expect(await auth.chamar("/projects")).toEqual({ ok: "/projects" }));
    expect(mockCofre.get(REFRESH)).toBe("r2");
  });

  it("várias chamadas juntas renovam uma vez só", async () => {
    await abrirApp();
    await act(async () => {
      await Promise.all(["/projects", "/checkins", "/dashboard"].map((c) => auth.chamar(c)));
    });
    expect(renovacoes).toBe(1);
    expect(auth.usuario).toEqual(ana);
  });

  it("sessão encerrada no servidor: volta para a entrada e apaga os dados da pessoa", async () => {
    refreshValido = "outro";
    await abrirApp();
    await act(async () => {
      await auth.chamar("/projects").catch(() => undefined);
    });
    expect(auth.usuario).toBeNull();
    expect(mockCofre.size).toBe(0);
  });

  it("quem atualiza de uma versão antiga (sem os dados guardados) continua com a conta aberta", async () => {
    mockCofre.delete(USUARIO);
    await abrirApp();
    expect(auth.usuario).toEqual(ana);
    expect(JSON.parse(mockCofre.get(USUARIO)!)).toEqual(ana);
  });

  it("sem conta aberta ou com dado estragado, não inventa usuário", async () => {
    mockCofre.set(USUARIO, "{estragado");
    online = false;
    await abrirApp();
    expect(auth.usuario).toBeNull();
  });
});

describe("sair da conta", () => {
  it("sem internet, apaga tudo do aparelho", async () => {
    online = false;
    await abrirApp();
    await act(() => auth.sair());
    expect(auth.usuario).toBeNull();
    expect(mockCofre.size).toBe(0);
  });

  it("sair durante uma renovação não reabre a conta e encerra a sessão nova", async () => {
    await abrirApp();
    let soltar = () => {};
    segurar = new Promise((r) => (soltar = r));
    const chamada = auth.chamar("/projects").catch(() => "recusada");
    await act(() => auth.sair());
    await act(async () => {
      soltar();
      expect(await chamada).toBe("recusada");
    });
    expect(auth.usuario).toBeNull();
    expect(mockCofre.size).toBe(0);
    expect(saidas).toContain("r2");
  });
});
