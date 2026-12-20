import { fireEvent, render, screen } from "@testing-library/react-native";
import { Linking } from "react-native";

import AjudaAgora from "../app/ajuda-agora";

jest.mock("expo-router", () => ({
  router: { push: jest.fn(), back: jest.fn(), replace: jest.fn(), canGoBack: () => true },
  usePathname: () => "/ajuda-agora",
}));

jest.mock("react-native-safe-area-context", () => {
  const { View } = jest.requireActual("react-native");
  return { SafeAreaView: View, SafeAreaProvider: View, useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }) };
});

describe("tela Ajuda agora (MEF-AJU-01)", () => {
  beforeEach(() => {
    jest.spyOn(Linking, "openURL").mockResolvedValue(undefined);
    global.fetch = jest.fn(() => Promise.reject(new Error("sem internet"))) as jest.Mock;
  });

  it("mostra CVV 188 e SAMU 192 sem precisar de internet nem login", async () => {
    await render(<AjudaAgora />);
    expect(screen.getByText("Ligar 188 (CVV)")).toBeTruthy();
    expect(screen.getByText("Ligar 192 (SAMU)")).toBeTruthy();
    expect(screen.getByText(/não avisa ninguém automaticamente/)).toBeTruthy();
    expect(global.fetch).not.toHaveBeenCalled();
  });

  it("o botão só abre o discador com o número", async () => {
    await render(<AjudaAgora />);
    await fireEvent.press(screen.getByText("Ligar 188 (CVV)"));
    expect(Linking.openURL).toHaveBeenCalledWith("tel:188");
  });

  it("mostra o selo da tela para o suporte", async () => {
    await render(<AjudaAgora />);
    expect(screen.getByTestId("selo-tela")).toBeTruthy();
    expect(screen.getByText(/Tela MEF-AJU-01/)).toBeTruthy();
  });
});
