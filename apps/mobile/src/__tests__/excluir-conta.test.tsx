import { fireEvent, render, screen, waitFor } from "@testing-library/react-native";

import ExcluirConta from "../app/excluir-conta";
import { chamarApi, ErroApi } from "../lib/api";

const mockExcluir = jest.fn();
let mockUsuario: { id: string; email: string } | null = null;

jest.mock("expo-router", () => ({
  router: { push: jest.fn(), back: jest.fn(), replace: jest.fn(), canGoBack: () => true },
  usePathname: () => "/excluir-conta",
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
jest.mock("../lib/auth", () => ({ useAuth: () => ({ carregando: false, usuario: mockUsuario, excluirConta: mockExcluir }) }));

const botao = () => screen.getByRole("button", { name: "Excluir minha conta" });

beforeEach(() => {
  mockExcluir.mockReset();
  jest.mocked(chamarApi).mockReset();
  mockUsuario = { id: "u1", email: "a@b.com" };
});

describe("excluir conta (MEF-CFG-02)", () => {
  it("sem senha ou sem marcar a caixa, não envia nada", async () => {
    await render(<ExcluirConta />);
    await fireEvent.press(botao());
    expect(await screen.findByText("Informe a senha.")).toBeTruthy();
    await fireEvent.changeText(screen.getByLabelText("Sua senha"), "senha-longa-1");
    await fireEvent.press(botao());
    expect(await screen.findByText(/Marque a caixa/)).toBeTruthy();
    expect(mockExcluir).not.toHaveBeenCalled();
  });

  it("com a conta aberta, senha errada mostra o erro; certa mostra até quando apaga", async () => {
    mockExcluir.mockRejectedValueOnce(new ErroApi("Senha incorreta. Sua conta não foi excluída.", 422, "invalid_password")).mockResolvedValueOnce({ purgeDate: "2026-12-29" });
    await render(<ExcluirConta />);
    expect(screen.queryByLabelText("E-mail da conta")).toBeNull();
    await fireEvent.press(screen.getByRole("checkbox"));
    await fireEvent.changeText(screen.getByLabelText("Sua senha"), "errada");
    await fireEvent.press(botao());
    expect(await screen.findByText(/Senha incorreta/)).toBeTruthy();
    await fireEvent.changeText(screen.getByLabelText("Sua senha"), "senha-longa-1");
    await fireEvent.press(botao());
    expect(await screen.findByText(/apagados de vez até 29\/12\/2026/)).toBeTruthy();
    expect(mockExcluir).toHaveBeenLastCalledWith("senha-longa-1");
  });

  it("na página pública, pede também o e-mail", async () => {
    mockUsuario = null;
    jest.mocked(chamarApi).mockResolvedValue({ purgeDate: "2026-12-29" });
    await render(<ExcluirConta />);
    await fireEvent.changeText(screen.getByLabelText("E-mail da conta"), "a@b.com");
    await fireEvent.changeText(screen.getByLabelText("Sua senha"), "senha-longa-1");
    await fireEvent.press(screen.getByRole("checkbox"));
    await fireEvent.press(botao());
    await waitFor(() => expect(chamarApi).toHaveBeenCalledWith("/account-deletion", { method: "POST", body: { email: "a@b.com", password: "senha-longa-1" } }));
    expect(await screen.findByText("Conta excluída")).toBeTruthy();
  });
});
