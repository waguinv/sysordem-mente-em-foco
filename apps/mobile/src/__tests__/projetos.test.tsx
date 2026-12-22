import { fireEvent, render, screen, waitFor } from "@testing-library/react-native";
import { router } from "expo-router";

import DetalheProjeto from "../app/projetos/[id]";
import Projetos from "../app/projetos/index";
import DetalheTarefa from "../app/projetos/tarefa/[id]";
import { ProximaAcao } from "../components/proxima-acao";
import { ErroApi } from "../lib/api";
import Retomada from "../app/retomada/[id]";
import { textoPrazo } from "../lib/projetos";

const mockChamar = jest.fn();

jest.mock("expo-router", () => {
  const { useEffect } = jest.requireActual("react");
  return {
    router: { push: jest.fn(), back: jest.fn(), replace: jest.fn(), dismissTo: jest.fn(), canGoBack: () => true },
    usePathname: () => "/projetos",
    useLocalSearchParams: () => ({ id: "x1" }),
    useFocusEffect: (f: () => void) => useEffect(f, [f]),
    Redirect: ({ href }: { href: string }) => {
      const { Text } = jest.requireActual("react-native");
      return <Text>{`redirecionar:${href}`}</Text>;
    },
  };
});
jest.mock("react-native-safe-area-context", () => {
  const { View } = jest.requireActual("react-native");
  return { SafeAreaView: View, SafeAreaProvider: View };
});
jest.mock("expo-crypto", () => {
  let mockN = 0;
  return { randomUUID: () => `id-${++mockN}`, getRandomValues: (b: Uint8Array) => b };
});
jest.mock("../lib/auth", () => {
  const mockUsuario = { id: "u1", email: "a@b.com", displayName: "Ana", timezone: "America/Sao_Paulo" };
  const mockEstavel = (...a: unknown[]) => mockChamar(...a);
  return { useAuth: () => ({ carregando: false, usuario: mockUsuario, chamar: mockEstavel }) };
});

const tarefa = {
  id: "t1", projectId: "p1", title: "Estudar lição 3", status: "todo", priority: "medium", dueDate: null,
  nextAction: "Abrir o livro", createdAt: "2026-12-20T10:00:00Z", updatedAt: "2026-12-20T10:00:00Z", completedAt: null, resumeAt: null as string | null,
};
const projeto = {
  id: "p1", title: "Inglês", status: "active", isPrimary: true, openTasks: 1, doneTasks: 0, nextTask: tarefa, resumeTasks: [] as unknown[],
  createdAt: "2026-12-20T10:00:00Z", updatedAt: "2026-12-20T10:00:00Z",
};

beforeEach(() => {
  mockChamar.mockReset();
  jest.mocked(router.push).mockClear();
});

describe("próxima ação na tela Hoje", () => {
  it("mostra o passo do projeto principal e conclui a tarefa", async () => {
    let feita = false;
    mockChamar.mockImplementation((c: string) => {
      if (c === "/tasks/t1/complete") feita = true;
      return Promise.resolve(c === "/projects" ? [{ ...projeto, openTasks: feita ? 0 : 1, nextTask: feita ? null : tarefa }] : {});
    });
    await render(<ProximaAcao />);
    expect(await screen.findByText("Abrir o livro")).toBeTruthy();
    await fireEvent.press(screen.getByText("Concluir tarefa"));
    expect(await screen.findByText("Tarefa concluída.")).toBeTruthy();
    expect(await screen.findByText("Inglês está sem tarefas em aberto.")).toBeTruthy();
  });

  it("sem projeto, sem principal e sem internet: sempre mostra um caminho", async () => {
    mockChamar.mockResolvedValueOnce([]);
    const a = await render(<ProximaAcao />);
    expect(await screen.findByText("Criar meu primeiro projeto")).toBeTruthy();
    await a.unmount();
    mockChamar.mockResolvedValueOnce([{ ...projeto, isPrimary: false }]);
    const b = await render(<ProximaAcao />);
    expect(await screen.findByText("Escolher projeto principal")).toBeTruthy();
    await b.unmount();
    mockChamar.mockRejectedValueOnce(new ErroApi("Sem conexão", 0, "offline"));
    await render(<ProximaAcao />);
    expect(await screen.findByText("Buscar a próxima ação")).toBeTruthy();
  });
});

describe("projetos (MEF-PRO-01)", () => {
  it("vazio orienta, exige nome, e tentar de novo após falha usa o mesmo id", async () => {
    let falhar = true;
    mockChamar.mockImplementation((_c: string, o?: { method?: string }) => {
      if (o?.method !== "POST") return Promise.resolve([]);
      return falhar ? Promise.reject(new ErroApi("Sem conexão", 0, "offline")) : Promise.resolve({ project: projeto, supportPrompt: false });
    });
    await render(<Projetos />);
    expect(await screen.findByText(/ainda não tem projetos/)).toBeTruthy();
    await fireEvent.press(screen.getByText("Criar projeto"));
    expect(screen.getByText("Escreva o nome do projeto.")).toBeTruthy();
    await fireEvent.changeText(screen.getByLabelText("Novo projeto"), "Inglês");
    await fireEvent.press(screen.getByText("Criar projeto"));
    expect(await screen.findByText("Sem conexão")).toBeTruthy();
    falhar = false;
    await fireEvent.press(screen.getByText("Criar projeto"));
    await waitFor(() => expect(router.push).toHaveBeenCalledWith("/projetos/p1"));
    const ids = mockChamar.mock.calls.filter(([, o]) => o?.method === "POST").map(([, o]) => o.body.id);
    expect(ids).toHaveLength(2);
    expect(ids[0]).toBe(ids[1]);
  });
});

describe("projeto e tarefas (MEF-PRO-02)", () => {
  it("adiciona tarefa, mostra o cartão de ajuda quando a API pede e só exclui com confirmação", async () => {
    mockChamar.mockImplementation((c: string, o?: { method?: string }) => {
      if (o?.method === "POST") return Promise.resolve({ task: tarefa, supportPrompt: true });
      return Promise.resolve(c.endsWith("/tasks") ? [tarefa] : projeto);
    });
    await render(<DetalheProjeto />);
    expect(await screen.findByText("Próxima ação: Abrir o livro")).toBeTruthy();
    await fireEvent.changeText(screen.getByLabelText("Nova tarefa"), "Outra");
    await fireEvent.press(screen.getByText("Adicionar tarefa"));
    expect(await screen.findByTestId("cartao-ajuda")).toBeTruthy();
    await fireEvent.press(screen.getByText("Editar projeto"));
    await fireEvent.press(screen.getByText("Excluir projeto"));
    expect(mockChamar).not.toHaveBeenCalledWith(expect.anything(), { method: "DELETE" });
    await fireEvent.press(screen.getByText("Sim, excluir este projeto"));
    expect(mockChamar).toHaveBeenCalledWith("/projects/x1", { method: "DELETE" });
  });
});

describe("tarefa (MEF-PRO-03)", () => {
  it("recusa prazo impossível e envia a data no formato da API", async () => {
    mockChamar.mockImplementation((_c: string, o?: { method?: string }) => Promise.resolve(o?.method === "PATCH" ? { task: tarefa, supportPrompt: false } : _c.endsWith("/obstacles") ? [] : tarefa));
    await render(<DetalheTarefa />);
    await fireEvent.changeText(await screen.findByLabelText("Prazo (opcional)"), "30/02/2027");
    await fireEvent.press(screen.getByText("Salvar tarefa"));
    expect(screen.getByText(/Use dia\/mês\/ano/)).toBeTruthy();
    expect(mockChamar).not.toHaveBeenCalledWith(expect.anything(), expect.objectContaining({ method: "PATCH" }));
    await fireEvent.changeText(screen.getByLabelText("Prazo (opcional)"), "05/01/2027");
    await fireEvent.press(screen.getByText("Salvar tarefa"));
    expect(await screen.findByText("Alterações salvas.")).toBeTruthy();
    expect(mockChamar.mock.calls.find(([, o]) => o?.method === "PATCH")![1].body).toMatchObject({ dueDate: "2027-01-05", nextAction: "Abrir o livro", status: "todo" });
  });

  it("descreve o prazo sem tom de cobrança", () => {
    expect(textoPrazo("2026-12-22", "2026-12-22", "2026-12-23")).toBe("Para hoje");
    expect(textoPrazo("2026-12-23", "2026-12-22", "2026-12-23")).toBe("Para amanhã");
    expect(textoPrazo("2026-12-20", "2026-12-22", "2026-12-23")).toBe("Era para 20/12/2026");
  });
});

describe("retomada (MEF-RET-01)", () => {
  const aceite = (version: string) => (c: string, o?: { method?: string; body?: { resumeAt: string } }) =>
    Promise.resolve(
      c === "/me/consents"
        ? [{ purpose: "wellbeing_records", version, grantedAt: "" }]
        : o?.method === "POST"
          ? { task: { ...tarefa, status: "blocked", nextAction: "Reler", resumeAt: o.body?.resumeAt ?? null }, supportPrompt: true }
          : tarefa,
    );

  it("com aceite da versão antiga do texto, pede o consentimento de novo", async () => {
    mockChamar.mockImplementation(aceite("1"));
    await render(<Retomada />);
    expect(await screen.findByText("redirecionar:/consentimentos?depois=/retomada/x1")).toBeTruthy();
  });

  it("guia em três passos, exige cada resposta e oferece ajuda quando a API pede", async () => {
    mockChamar.mockImplementation(aceite("2"));
    await render(<Retomada />);
    await fireEvent.press(await screen.findByText("Continuar"));
    expect(screen.getByText("Escolha o que travou.")).toBeTruthy();
    await fireEvent.press(screen.getByText("Cansaço"));
    await fireEvent.press(screen.getByText("Continuar"));
    await fireEvent.press(screen.getByText("Continuar"));
    expect(screen.getByText("Escreva um passo pequeno.")).toBeTruthy();
    await fireEvent.changeText(screen.getByLabelText("Primeiro passo"), "Reler");
    await fireEvent.press(screen.getByText("Continuar"));
    await fireEvent.press(screen.getByText("Salvar retomada"));
    expect(screen.getByText("Escolha quando quer voltar.")).toBeTruthy();
    await fireEvent.press(screen.getByText("Em 1 hora"));
    await fireEvent.press(screen.getByText("Salvar retomada"));
    expect(await screen.findByText(/Combinado: voltar/)).toBeTruthy();
    expect(screen.getByTestId("cartao-ajuda")).toBeTruthy();
    const corpo = mockChamar.mock.calls.find(([, o]) => o?.method === "POST")![1].body;
    expect(corpo).toMatchObject({ category: "fatigue", description: null, nextStep: "Reler" });
    expect(new Date(corpo.resumeAt).getTime()).toBeGreaterThan(Date.now() + 59 * 60_000);
  });

  it("em Hoje, na hora marcada oferece retomar; antes, mostra o horário", async () => {
    const marcada = (id: string, minutos: number) => ({ ...tarefa, id, status: "blocked", resumeAt: new Date(Date.now() + minutos * 60_000).toISOString() });
    mockChamar.mockImplementation(() => Promise.resolve([{ ...projeto, openTasks: 2, nextTask: null, resumeTasks: [marcada("t8", -5), marcada("t9", 60)] }]));
    await render(<ProximaAcao />);
    expect(await screen.findByText("Hora de retomar")).toBeTruthy();
    expect(screen.getByText(/^Retomar (hoje|amanhã) às/)).toBeTruthy();
    expect(screen.getByText("As tarefas de Inglês estão com retomada marcada.")).toBeTruthy();
    await fireEvent.press(screen.getAllByText("Retomar agora")[0]!);
    expect(mockChamar).toHaveBeenCalledWith("/tasks/t8/resume", { method: "POST" });
  });
});
