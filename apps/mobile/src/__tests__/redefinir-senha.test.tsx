import { fireEvent, render, screen, waitFor } from "@testing-library/react-native";
import { router } from "expo-router";

import RedefinirSenha from "../app/redefinir-senha";
import { chamarApi, ErroApi } from "../lib/api";

jest.mock("expo-router", () => ({
  router: { push: jest.fn(), back: jest.fn(), replace: jest.fn(), setParams: jest.fn(), canGoBack: () => true },
  usePathname: () => "/redefinir-senha",
}));
jest.mock("react-native-safe-area-context", () => {
  const { View } = jest.requireActual("react-native");
  return { SafeAreaView: View, SafeAreaProvider: View };
});
jest.mock("../components/sincronizar-fila", () => {
  const mockFila: unknown[] = [];
  return { useFila: () => mockFila };
});
jest.mock("../lib/api", () => ({ ...jest.requireActual("../lib/api"), chamarApi: jest.fn() }));

const TOKEN = "t".repeat(43);

function abrirCom(hash: string) {
  Object.assign(window, { location: { hash, pathname: "/redefinir-senha" } });
}
async function preencher(a: string, b: string) {
  await fireEvent.changeText(await screen.findByLabelText("Nova senha"), a);
  await fireEvent.changeText(screen.getByLabelText("Repita a nova senha"), b);
  await fireEvent.press(screen.getByRole("button", { name: "Salvar nova senha" }));
}

beforeEach(() => {
  jest.mocked(chamarApi).mockReset().mockResolvedValue(undefined);
  jest.mocked(router.setParams).mockReset();
});

describe("criar nova senha (MEF-AUT-04)", () => {
  it("lê o token do link e envia a nova senha", async () => {
    abrirCom(`#token=${TOKEN}`);
    await render(<RedefinirSenha />);
    await preencher("nova-senha-longa", "nova-senha-longa");
    expect(await screen.findByText(/Senha alterada/)).toBeTruthy();
    expect(chamarApi).toHaveBeenCalledWith("/auth/password/reset", { method: "POST", body: { token: TOKEN, password: "nova-senha-longa" } });
  });

  it("tira o token do endereço, insistindo se o primeiro pedido se perder, e depois para", async () => {
    abrirCom(`#token=${TOKEN}`);
    jest.mocked(router.setParams).mockImplementation(() => {
      if (jest.mocked(router.setParams).mock.calls.length === 2) window.location.hash = "";
    });
    await render(<RedefinirSenha />);
    await waitFor(() => expect(window.location.hash).toBe(""), { timeout: 3_000 });
    await new Promise((r) => setTimeout(r, 700));
    expect(jest.mocked(router.setParams).mock.calls).toEqual([[{ "#": undefined }], [{ "#": undefined }]]);
    // o formulário continua com o token lido
    await preencher("nova-senha-longa", "nova-senha-longa");
    expect(chamarApi).toHaveBeenCalledWith("/auth/password/reset", expect.objectContaining({ body: { token: TOKEN, password: "nova-senha-longa" } }));
  });

  it("senha curta ou diferente não é enviada", async () => {
    abrirCom(`#token=${TOKEN}`);
    await render(<RedefinirSenha />);
    await preencher("curta", "curta");
    expect(screen.queryByText(/não é válido/)).toBeNull();
    await preencher("nova-senha-longa", "nova-senha-outra");
    expect(await screen.findByText(/estão diferentes/)).toBeTruthy();
    expect(chamarApi).not.toHaveBeenCalled();
  });

  it("sem token ou com link vencido, mostra como pedir outro", async () => {
    abrirCom("");
    const vazio = await render(<RedefinirSenha />);
    expect(await screen.findByRole("button", { name: "Pedir novo link" })).toBeTruthy();
    await vazio.unmount();

    abrirCom(`#token=${TOKEN}`);
    jest.mocked(chamarApi).mockRejectedValue(new ErroApi("Este link expirou.", 422, "reset_token_invalid"));
    await render(<RedefinirSenha />);
    await preencher("nova-senha-longa", "nova-senha-longa");
    expect(await screen.findByRole("button", { name: "Pedir novo link" })).toBeTruthy();
  });
});
