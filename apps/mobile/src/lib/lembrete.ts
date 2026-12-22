import * as SecureStore from "expo-secure-store";

import { proximosLembretes, type Lembrete } from "./lembrete-regras";
import { agendarLembretes, cancelarLembretes, pedirPermissao, temNotificacoes, verPermissao, type Permissao } from "./notificacoes";

/**
 * Lembrete diário de check-in, só neste aparelho (não passa pelo servidor).
 * Guardado com o id da conta: outra pessoa que entre no mesmo aparelho não herda o lembrete.
 */
interface Guardado extends Lembrete {
  dono: string;
  /** último dia com check-in feito: nesse dia não avisa */
  feitoEm: string | null;
}

const CHAVE = "mef.lembrete";

// uma alteração por vez: duas ao mesmo tempo misturariam os avisos agendados
let fila: Promise<unknown> = Promise.resolve();
function emOrdem<T>(acao: () => Promise<T>): Promise<T> {
  const r = fila.then(acao, acao);
  fila = r.catch(() => undefined);
  return r;
}

async function ler(): Promise<Guardado | null> {
  const bruto = await SecureStore.getItemAsync(CHAVE);
  if (!bruto) return null;
  try {
    return JSON.parse(bruto) as Guardado;
  } catch {
    return null;
  }
}

async function apagar(): Promise<void> {
  await SecureStore.deleteItemAsync(CHAVE);
  await cancelarLembretes();
}

export async function lerLembrete(dono: string): Promise<Lembrete | null> {
  if (!temNotificacoes) return null;
  const g = await ler();
  return g && g.dono === dono ? { hora: g.hora, minuto: g.minuto, dias: g.dias } : null;
}

/** Liga ou muda o lembrete. Sem permissão do aparelho, nada é guardado nem agendado. */
export function ligarLembrete(dono: string, l: Lembrete, agora: () => Date = () => new Date()): Promise<Permissao> {
  return emOrdem(async () => {
    const permissao = await pedirPermissao();
    if (permissao !== "sim") return permissao;
    const antes = await ler();
    const g: Guardado = { ...l, dono, feitoEm: antes?.dono === dono ? antes.feitoEm : null };
    await agendarLembretes(proximosLembretes(g, agora(), g.feitoEm));
    await SecureStore.setItemAsync(CHAVE, JSON.stringify(g));
    return permissao;
  });
}

/** Ao desligar, sair da conta ou excluí-la. */
export async function desligarLembrete(): Promise<void> {
  if (temNotificacoes) await emOrdem(apagar);
}

/**
 * Renova os avisos ao abrir a tela Hoje. `feito`: check-in do dia feito (true), não feito (false)
 * ou desconhecido por falta de internet (null, vale o último valor guardado).
 */
export async function renovarLembrete(dono: string, dia: string, feito: boolean | null, agora: () => Date = () => new Date()): Promise<void> {
  if (!temNotificacoes) return;
  await emOrdem(async () => {
    const g = await ler();
    if (!g) return;
    if (g.dono !== dono) {
      await apagar();
      return;
    }
    if ((await verPermissao()) !== "sim") return;
    const feitoEm = feito === null ? g.feitoEm : feito ? dia : null;
    await agendarLembretes(proximosLembretes(g, agora(), feitoEm));
    await SecureStore.setItemAsync(CHAVE, JSON.stringify({ ...g, feitoEm }));
  });
}
