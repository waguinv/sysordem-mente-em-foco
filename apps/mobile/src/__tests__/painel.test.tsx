import { render, screen } from "@testing-library/react-native";

import Painel from "../app/painel";
import { ErroApi } from "../lib/api";

const mockChamar = jest.fn();

jest.mock("expo-router", () => {
  const { useEffect } = jest.requireActual("react");
  return {
    router: { push: jest.fn(), back: jest.fn(), replace: jest.fn(), canGoBack: () => true },
    usePathname: () => "/painel",
    useFocusEffect: (f: () => void) => useEffect(f, [f]),
    Redirect: () => null,
  };
});
jest.mock("react-native-safe-area-context", () => {
  const { View } = jest.requireActual("react-native");
  return { SafeAreaView: View, SafeAreaProvider: View };
});
jest.mock("../components/sincronizar-fila", () => {
  const mockFila: unknown[] = [];
  return { useFila: () => mockFila };
});
jest.mock("../lib/auth", () => {
  const mockUsuario = { id: "u1", email: "a@b.com", displayName: "Ana", timezone: "America/Sao_Paulo" };
  const mockEstavel = (...a: unknown[]) => mockChamar(...a);
  return { useAuth: () => ({ carregando: false, usuario: mockUsuario, chamar: mockEstavel }) };
});

const dia = (n: number, v: number | null) => ({ date: `2026-12-${n}`, focusScore: v, energyScore: v });
const vazio = {
  from: "2026-12-16", to: "2026-12-22", days: [16, 17, 18, 19, 20, 21, 22].map((n) => dia(n, null)), checkins: 0,
  focusAverage: null, energyAverage: null, mood: [], sleep: [], execution: [], tasksDone: 0, obstacles: [], resumed: 0,
};

describe("painel de 7 dias (MEF-PAI-01)", () => {
  it("sem registros, orienta em vez de mostrar gráfico zerado", async () => {
    mockChamar.mockResolvedValue(vazio);
    await render(<Painel />);
    expect(await screen.findByText(/Ainda não há registros/)).toBeTruthy();
    expect(screen.queryByText("Foco")).toBeNull();
  });

  it("mostra médias, dias sem registro e contagens, com aviso de que não é diagnóstico", async () => {
    mockChamar.mockResolvedValue({
      ...vazio, checkins: 2, days: [...vazio.days.slice(0, 5), dia(21, 3), dia(22, 4)], focusAverage: 3.5, energyAverage: 3.5,
      mood: [{ value: "anxious", count: 2 }], tasksDone: 1, obstacles: [{ value: "fatigue", count: 1 }],
    });
    await render(<Painel />);
    expect(await screen.findAllByText("Média 3,5 de 5")).toHaveLength(2);
    expect(screen.getByLabelText("Foco, 16/12/2026: sem registro")).toBeTruthy();
    expect(screen.getByLabelText("Foco, 22/12/2026: 4 de 5, bom")).toBeTruthy();
    expect(screen.getByLabelText("Ansioso(a): 2 dias")).toBeTruthy();
    expect(screen.getByLabelText("Cansaço: 1 vez")).toBeTruthy();
    expect(screen.getByText(/Não é avaliação de saúde nem diagnóstico/)).toBeTruthy();
  });

  it("sem internet, mostra o erro e como tentar de novo", async () => {
    mockChamar.mockRejectedValue(new ErroApi("Sem conexão", 0, "offline"));
    await render(<Painel />);
    expect(await screen.findByText("Tentar de novo")).toBeTruthy();
  });
});
