import { fireEvent, render, screen } from "@testing-library/react-native";

import Checkin from "../app/checkin";
import { ErroApi } from "../lib/api";
import { lerFila, limparFila } from "../lib/fila";

const mockChamar = jest.fn();
const chamar = mockChamar;

jest.mock("expo-router", () => ({
  router: { push: jest.fn(), back: jest.fn(), replace: jest.fn(), canGoBack: () => true },
  usePathname: () => "/checkin",
  Redirect: ({ href }: { href: string }) => {
    const { Text } = jest.requireActual("react-native");
    return <Text>{`redirecionar:${href}`}</Text>;
  },
}));

jest.mock("react-native-safe-area-context", () => {
  const { View } = jest.requireActual("react-native");
  return { SafeAreaView: View, SafeAreaProvider: View, useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }) };
});

jest.mock("expo-secure-store", () => {
  const mockGuardado = new Map<string, string>();
  return {
    getItemAsync: (k: string) => Promise.resolve(mockGuardado.get(k) ?? null),
    setItemAsync: (k: string, v: string) => Promise.resolve(void mockGuardado.set(k, v)),
    deleteItemAsync: (k: string) => Promise.resolve(void mockGuardado.delete(k)),
  };
});

jest.mock("expo-crypto", () => ({ randomUUID: () => "dddddddd-dddd-4ddd-8ddd-dddddddddddd", getRandomValues: (b: Uint8Array) => b }));

jest.mock("../lib/auth", () => {
  const mockUsuario = { id: "u1", email: "a@b.com", displayName: "Ana", timezone: "America/Sao_Paulo" };
  const mockChamarEstavel = (...args: unknown[]) => mockChamar(...args);
  return { useAuth: () => ({ carregando: false, usuario: mockUsuario, chamar: mockChamarEstavel }) };
});

const checkinSalvo = {
  id: "c1",
  localDate: "2026-12-20",
  focusScore: 3,
  energyScore: 4,
  mood: "calm",
  sleepBand: "h7_8",
  execution: "partial",
  notes: null,
  createdAt: "2026-12-20T10:00:00Z",
  updatedAt: "2026-12-20T10:00:00Z",
};

function respostas(supportPrompt: boolean, consentiu = true) {
  chamar.mockImplementation((caminho: string, opcoes?: { method?: string }) => {
    if (caminho === "/me/consents") return Promise.resolve(consentiu ? [{ purpose: "wellbeing_records", version: "1", grantedAt: "" }] : []);
    if (caminho.startsWith("/checkins?")) return Promise.resolve([]);
    if (caminho === "/checkins" && opcoes?.method === "POST") return Promise.resolve({ checkin: checkinSalvo, supportPrompt });
    return Promise.reject(new Error(`inesperado ${caminho}`));
  });
}

async function preencher() {
  await fireEvent.press(screen.getByLabelText("Como esteve seu foco?: 3 · Médio"));
  await fireEvent.press(screen.getByLabelText("E sua disposição?: 4 · Bom"));
  await fireEvent.press(screen.getByLabelText("Como você se sentiu?: Calmo(a)"));
  await fireEvent.press(screen.getByLabelText("Quanto dormiu?: 7 a 8 h"));
  await fireEvent.press(screen.getByLabelText("Como foi a execução do que planejou?: Fiz parte"));
}

describe("check-in do dia (MEF-CHK-01)", () => {
  beforeEach(() => chamar.mockReset());

  it("sem consentimento, leva para a tela de consentimento", async () => {
    respostas(false, false);
    await render(<Checkin />);
    expect(await screen.findByText("redirecionar:/consentimentos?depois=/checkin")).toBeTruthy();
  });

  it("avisa o que falta e não envia incompleto", async () => {
    respostas(false);
    await render(<Checkin />);
    await fireEvent.press(await screen.findByText("Salvar check-in"));
    expect(screen.getByText(/Faltam algumas respostas/)).toBeTruthy();
    expect(screen.getByText("Escolha o foco de 1 a 5.")).toBeTruthy();
    expect(chamar).not.toHaveBeenCalledWith("/checkins", expect.anything());
  });

  it("salva com toques e confirma", async () => {
    respostas(false);
    await render(<Checkin />);
    await screen.findByText("Salvar check-in");
    await preencher();
    await fireEvent.press(screen.getByText("Salvar check-in"));
    expect(await screen.findByText("Check-in salvo. Obrigado por registrar.")).toBeTruthy();
    const [, opcoes] = chamar.mock.calls.find(([c]) => c === "/checkins") as [string, { body: Record<string, unknown> }];
    expect(opcoes.body).toMatchObject({ focusScore: 3, energyScore: 4, mood: "calm", sleepBand: "h7_8", execution: "partial", notes: null });
    expect(screen.queryByTestId("cartao-ajuda")).toBeNull();
  });

  it("quando a API pede, mostra o cartão discreto de ajuda", async () => {
    respostas(true);
    await render(<Checkin />);
    await screen.findByText("Salvar check-in");
    await preencher();
    await fireEvent.press(screen.getByText("Salvar check-in"));
    expect(await screen.findByTestId("cartao-ajuda")).toBeTruthy();
    expect(screen.getByText("Ver opções de ajuda")).toBeTruthy();
  });

  it("sem internet, guarda no aparelho, avisa e ainda oferece ajuda quando preciso", async () => {
    await limparFila();
    const offline = new ErroApi("Sem conexão", 0, "offline");
    chamar.mockImplementation(() => Promise.reject(offline));
    await render(<Checkin />);
    expect(await screen.findByText(/Pode registrar mesmo assim/)).toBeTruthy();
    await preencher();
    await fireEvent.changeText(screen.getByLabelText("Observação (opcional)"), "hoje eu quero morrer");
    await fireEvent.press(screen.getByText("Salvar check-in"));
    expect(await screen.findByText(/ficou guardado neste aparelho/)).toBeTruthy();
    expect(screen.getByTestId("cartao-ajuda")).toBeTruthy();
    const fila = await lerFila("u1");
    expect(fila).toHaveLength(1);
    expect(fila[0]).toMatchObject({ id: "dddddddd-dddd-4ddd-8ddd-dddddddddddd", op: "upsert", data: { focusScore: 3, mood: "calm" } });
    await limparFila();
  });
});
