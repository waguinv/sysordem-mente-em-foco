import type { ItemSync, ResultadoSync } from "@mef/shared";
import * as SecureStore from "expo-secure-store";
import { Platform } from "react-native";

/**
 * Fila de check-ins feitos sem internet, enviada depois por POST /sync.
 * No celular: armazenamento seguro do aparelho (Keychain/Keystore), um item por dia (o check-in é único por dia),
 * para cada valor ficar pequeno. No navegador: só na memória da aba (nunca em armazenamento comum sem proteção),
 * então recarregar a página perde o que ainda não foi enviado.
 */
export type ItemFila = Extract<ItemSync, { op: "upsert" }>;

/** Guardado com o id da conta: só é enviado (e mostrado) para a mesma pessoa que registrou. */
interface Guardado {
  dono: string;
  item: ItemFila;
}

const INDICE = "mef.fila.indice";
const chaveDo = (dia: string) => `mef.fila.${dia}`;

let memoria = new Map<string, Guardado>();
const ouvintes = new Set<() => void>();

function avisar(): void {
  for (const o of ouvintes) o();
}

/** Chamado quando a fila muda (para a tela mostrar quantos esperam envio). */
export function ouvirFila(o: () => void): () => void {
  ouvintes.add(o);
  return () => ouvintes.delete(o);
}

async function lerIndice(): Promise<string[]> {
  const bruto = await SecureStore.getItemAsync(INDICE);
  const lista: unknown = bruto ? JSON.parse(bruto) : [];
  return Array.isArray(lista) ? lista.filter((d): d is string => typeof d === "string") : [];
}

async function lerTudo(): Promise<Guardado[]> {
  if (Platform.OS === "web") return [...memoria.values()];
  const itens: Guardado[] = [];
  for (const dia of await lerIndice()) {
    const bruto = await SecureStore.getItemAsync(chaveDo(dia));
    if (bruto) itens.push(JSON.parse(bruto) as Guardado);
  }
  return itens;
}

export async function lerFila(dono: string): Promise<ItemFila[]> {
  return (await lerTudo()).filter((g) => g.dono === dono).map((g) => g.item);
}

/** Guarda (ou troca) o check-in do dia na fila. */
export async function guardarNaFila(dono: string, item: ItemFila): Promise<void> {
  const dia = item.data.localDate;
  const guardado: Guardado = { dono, item };
  if (Platform.OS === "web") {
    memoria.set(dia, guardado);
  } else {
    await SecureStore.setItemAsync(chaveDo(dia), JSON.stringify(guardado));
    const indice = await lerIndice();
    if (!indice.includes(dia)) await SecureStore.setItemAsync(INDICE, JSON.stringify([...indice, dia]));
  }
  avisar();
}

export async function tirarDaFila(dias: string[]): Promise<void> {
  if (dias.length === 0) return;
  if (Platform.OS === "web") {
    for (const d of dias) memoria.delete(d);
  } else {
    for (const d of dias) await SecureStore.deleteItemAsync(chaveDo(d));
    const resto = (await lerIndice()).filter((d) => !dias.includes(d));
    await SecureStore.setItemAsync(INDICE, JSON.stringify(resto));
  }
  avisar();
}

/** Apaga a fila inteira (ao sair da conta: o que é de uma pessoa não pode ir para a conta de outra). */
export async function limparFila(): Promise<void> {
  if (Platform.OS === "web") {
    memoria = new Map();
  } else {
    await tirarDaFila(await lerIndice());
  }
  avisar();
}

export interface ResumoEnvio {
  enviados: number;
  /** ficam na fila: sem consentimento ativo, sem internet ou servidor fora */
  pendentes: number;
  /** recusados de vez pelo servidor (ex.: dado inválido); saem da fila */
  recusados: number;
}

/** Códigos em que o item continua guardado para tentar de novo depois. */
const MANTER = new Set(["consent_required"]);

/**
 * Envia a fila. Item aplicado, ou com versão mais nova já no servidor, sai da fila;
 * item recusado por falta de consentimento fica; outros recusados saem (não adianta reenviar).
 */
export async function enviarFila(dono: string, enviar: (itens: ItemFila[]) => Promise<ResultadoSync[]>): Promise<ResumoEnvio> {
  const itens = await lerFila(dono);
  if (itens.length === 0) return { enviados: 0, pendentes: 0, recusados: 0 };
  const resultados = await enviar(itens);
  const porId = new Map(resultados.map((r) => [r.id, r]));
  const sair: string[] = [];
  let enviados = 0;
  let recusados = 0;
  for (const item of itens) {
    const r = porId.get(item.id);
    if (!r) continue;
    if (r.status === "rejected" && r.code && MANTER.has(r.code)) continue;
    sair.push(item.data.localDate);
    if (r.status === "rejected") recusados++;
    else enviados++;
  }
  await tirarDaFila(sair);
  return { enviados, pendentes: itens.length - sair.length, recusados };
}
