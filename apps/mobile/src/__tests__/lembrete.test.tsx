import { fireEvent, render, screen, waitFor } from "@testing-library/react-native";
import * as Notifications from "expo-notifications";

import { LembreteDiario } from "../components/lembrete-diario";
import { desligarLembrete, lerLembrete, ligarLembrete, renovarLembrete } from "../lib/lembrete";
import { lerHorario, proximosLembretes } from "../lib/lembrete-regras";

const mockCofre = new Map<string, string>();
const mockAgendados = new Map<string, { content: { title: string; body: string }; trigger: { date: Date } }>();
let mockPermissao = { granted: true, canAskAgain: true };

jest.mock("expo-secure-store", () => ({
  getItemAsync: async (k: string) => mockCofre.get(k) ?? null,
  setItemAsync: async (k: string, v: string) => void mockCofre.set(k, v),
  deleteItemAsync: async (k: string) => void mockCofre.delete(k),
}));
jest.mock("expo-notifications", () => ({
  IosAuthorizationStatus: { PROVISIONAL: 3 },
  AndroidImportance: { DEFAULT: 5 },
  SchedulableTriggerInputTypes: { DATE: "date" },
  setNotificationChannelAsync: jest.fn(),
  getPermissionsAsync: jest.fn(async () => mockPermissao),
  requestPermissionsAsync: jest.fn(async () => mockPermissao),
  cancelScheduledNotificationAsync: async (id: string) => void mockAgendados.delete(id),
  scheduleNotificationAsync: async (r: { identifier: string; content: { title: string; body: string }; trigger: { date: Date } }) => {
    mockAgendados.set(r.identifier, r);
    return r.identifier;
  },
}));
jest.mock("expo-router", () => {
  const { useEffect } = jest.requireActual("react");
  return { useFocusEffect: (f: () => void) => useEffect(f, [f]) };
});

// terça-feira, 22/12/2026, 10h no horário do aparelho
const terca10h = () => new Date(2026, 11, 22, 10, 0);
const as20 = { hora: 20, minuto: 0, dias: "todos" } as const;
const datas = () => [...mockAgendados.values()].map((r) => r.trigger.date);

beforeEach(() => {
  mockCofre.clear();
  mockAgendados.clear();
  mockPermissao = { granted: true, canAskAgain: true };
  jest.mocked(Notifications.requestPermissionsAsync).mockClear();
});

describe("regras do lembrete", () => {
  it("lê os jeitos comuns de escrever o horário e recusa o que não existe", () => {
    expect(lerHorario("20:30")).toEqual({ hora: 20, minuto: 30 });
    expect(lerHorario(" 7h ")).toEqual({ hora: 7, minuto: 0 });
    expect(lerHorario("8h05")).toEqual({ hora: 8, minuto: 5 });
    for (const t of ["24:00", "10:60", "10:5", "", "abc"]) expect(lerHorario(t)).toBeNull();
  });

  it("agenda 14 dias, pula horário que já passou, dia já feito e fim de semana", () => {
    expect(proximosLembretes(as20, terca10h(), null)).toHaveLength(14);
    expect(proximosLembretes({ ...as20, hora: 9 }, terca10h(), null)[0]).toEqual(new Date(2026, 11, 23, 9, 0));
    expect(proximosLembretes(as20, terca10h(), "2026-12-22")[0]).toEqual(new Date(2026, 11, 23, 20, 0));
    const uteis = proximosLembretes({ ...as20, dias: "uteis" }, terca10h(), null);
    expect(uteis).toHaveLength(10);
    expect(uteis.some((d) => d.getDay() === 0 || d.getDay() === 6)).toBe(false);
  });
});

describe("lembrete no aparelho", () => {
  it("o aviso tem texto neutro", async () => {
    await ligarLembrete("ana", as20, terca10h);
    expect(mockAgendados.size).toBe(14);
    for (const r of mockAgendados.values()) expect(r.content).toEqual({ title: "Mente em Foco", body: "Seu lembrete está disponível." });
  });

  it("sem permissão, não guarda nem agenda", async () => {
    mockPermissao = { granted: false, canAskAgain: false };
    expect(await ligarLembrete("ana", as20, terca10h)).toBe("bloqueada");
    expect(mockAgendados.size).toBe(0);
    expect(await lerLembrete("ana")).toBeNull();
  });

  it("check-in feito tira o aviso de hoje, e sem internet ele não volta", async () => {
    await ligarLembrete("ana", as20, terca10h);
    await renovarLembrete("ana", "2026-12-22", true, terca10h);
    expect(datas()).not.toContainEqual(new Date(2026, 11, 22, 20, 0));
    await renovarLembrete("ana", "2026-12-22", null, terca10h);
    expect(datas()).toHaveLength(13);
    await renovarLembrete("ana", "2026-12-22", false, terca10h);
    expect(datas()).toContainEqual(new Date(2026, 11, 22, 20, 0));
  });

  it("mudar para menos dias não deixa aviso antigo sobrando", async () => {
    await ligarLembrete("ana", as20, terca10h);
    await ligarLembrete("ana", { ...as20, hora: 8, dias: "uteis" }, terca10h);
    expect(datas().every((d) => d.getHours() === 8)).toBe(true);
    expect(mockAgendados.size).toBe(9);
  });

  it("outra pessoa no mesmo aparelho não herda o lembrete, e sair apaga tudo", async () => {
    await ligarLembrete("ana", as20, terca10h);
    expect(await lerLembrete("bia")).toBeNull();
    await renovarLembrete("bia", "2026-12-22", false, terca10h);
    expect(mockAgendados.size).toBe(0);
    await ligarLembrete("bia", as20, terca10h);
    await desligarLembrete();
    expect([mockAgendados.size, mockCofre.size]).toEqual([0, 0]);
  });
});

describe("lembrete em Configurações", () => {
  it("só pede permissão ao ligar; depois mostra como desligar", async () => {
    await render(<LembreteDiario dono="ana" />);
    expect(await screen.findByText("Ligar lembrete")).toBeTruthy();
    expect(Notifications.requestPermissionsAsync).not.toHaveBeenCalled();
    await fireEvent.changeText(screen.getByLabelText("Horário"), "25:00");
    await fireEvent.press(screen.getByRole("button", { name: "Ligar lembrete" }));
    expect(await screen.findByText(/Informe um horário/)).toBeTruthy();
    await fireEvent.changeText(screen.getByLabelText("Horário"), "21h30");
    await fireEvent.press(screen.getByRole("button", { name: "Ligar lembrete" }));
    expect(await screen.findByText("Lembrete ligado para perto das 21:30.")).toBeTruthy();
    await fireEvent.press(screen.getByRole("button", { name: "Desligar lembrete" }));
    await waitFor(() => expect(mockAgendados.size).toBe(0));
  });

  it("com a permissão negada, mostra o caminho para os ajustes", async () => {
    mockPermissao = { granted: false, canAskAgain: false };
    await render(<LembreteDiario dono="ana" />);
    await fireEvent.press(await screen.findByRole("button", { name: "Ligar lembrete" }));
    expect(await screen.findByRole("button", { name: "Abrir ajustes do aparelho" })).toBeTruthy();
  });
});
