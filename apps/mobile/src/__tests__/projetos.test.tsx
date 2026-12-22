import { fireEvent, render, screen, waitFor } from "@testing-library/react-native";
import { router } from "expo-router";

import DetalheProjeto from "../app/projetos/[id]";
import Projetos from "../app/projetos/index";
import DetalheTarefa from "../app/projetos/tarefa/[id]";
import { ProximaAcao } from "../components/proxima-acao";
import { ErroApi } from "../lib/api";
import { textoPrazo } from "../lib/projetos";

const mockChamar = jest.fn();

jest.mock("expo-router", () => {
  const { useEffect } = jest.requireActual("react");
  return {
    router: { push: jest.fn(), back: jest.fn(), replace: jest.fn(), dismissTo: jest.fn(), canGoBack: () => true },
    usePathname: () => "/projetos",
    useLocalSearchParams: () => ({ id: "x1" }),
    useFocusEffect: (f: () => void) => useEffect(f, [f]),
    Redirect: () => null,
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
  nextAction: "Abrir o livro", createdAt: "2026-12-20T10:00:00Z", updatedAt: "2026-12-20T10:00:00Z", completedAt: null,
};
const projeto = {
  id: "p1", title: "Inglês", status: "active", isPrimary: true, openTasks: 1, doneTasks: 0, nextTask: tarefa,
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
      return Promise.resolve(c === "/projects" ? [{ ...projeto, nextTask: feita ? null : tarefa }] : {});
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
    mockChamar.mockImplementation((_c: string, o?: { method?: string }) => Promise.resolve(o?.method === "PATCH" ? { task: tarefa, supportPrompt: false } : tarefa));
    await render(<DetalheTarefa />);
    await fireEvent.changeText(await screen.findByLabelText("Prazo (opcional)"), "30/02/2027");
    await fireEvent.press(screen.getByText("Salvar tarefa"));
    expect(screen.getByText(/Use dia\/mês\/ano/)).toBeTruthy();
    expect(mockChamar).toHaveBeenCalledTimes(1);
    await fireEvent.changeText(screen.getByLabelText("Prazo (opcional)"), "05/01/2027");
    await fireEvent.press(screen.getByText("Salvar tarefa"));
    expect(await screen.findByText("Alterações salvas.")).toBeTruthy();
    expect(mockChamar.mock.calls[1]![1].body).toMatchObject({ dueDate: "2027-01-05", nextAction: "Abrir o livro", status: "todo" });
  });

  it("descreve o prazo sem tom de cobrança", () => {
    expect(textoPrazo("2026-12-22", "2026-12-22", "2026-12-23")).toBe("Para hoje");
    expect(textoPrazo("2026-12-23", "2026-12-22", "2026-12-23")).toBe("Para amanhã");
    expect(textoPrazo("2026-12-20", "2026-12-22", "2026-12-23")).toBe("Era para 20/12/2026");
  });
});
