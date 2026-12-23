import type { UsuarioResposta } from "@mef/shared";
import * as SecureStore from "expo-secure-store";
import { Platform } from "react-native";

/**
 * No celular, o refresh token fica no armazenamento seguro do aparelho (Keychain/Keystore), nunca em AsyncStorage.
 * Na versão web ele não passa por aqui: vai num cookie que só o servidor lê (ver sessao-web.ts na API).
 */
const CHAVE = "mef.refresh_token";

export const naWeb = (): boolean => Platform.OS === "web";

export async function lerRefreshToken(): Promise<string | null> {
  if (naWeb()) return null;
  try {
    return await SecureStore.getItemAsync(CHAVE);
  } catch {
    return null;
  }
}

export async function salvarRefreshToken(token: string): Promise<void> {
  if (naWeb()) return;
  await SecureStore.setItemAsync(CHAVE, token);
}

export async function apagarRefreshToken(): Promise<void> {
  if (naWeb()) return;
  try {
    await SecureStore.deleteItemAsync(CHAVE);
  } catch {
    // já não existia
  }
}

/**
 * Web: a pessoa saiu sem internet, e só o servidor consegue apagar o cookie. Fica anotado (só um "1", sem dado
 * nenhum) para terminar de sair antes de qualquer renovação; sem isto, recarregar a página reabriria a conta.
 */
const CHAVE_SAIDA = "mef.saida_pendente";

export function saidaPendente(): boolean {
  try {
    return naWeb() && globalThis.localStorage.getItem(CHAVE_SAIDA) === "1";
  } catch {
    return false;
  }
}

export function anotarSaida(pendente: boolean): void {
  if (!naWeb()) return;
  try {
    if (pendente) globalThis.localStorage.setItem(CHAVE_SAIDA, "1");
    else globalThis.localStorage.removeItem(CHAVE_SAIDA);
  } catch {
    // navegador sem armazenamento: vale a tentativa de sair feita na hora
  }
}

/**
 * Quem está com a conta aberta (id, nome, e-mail e fuso), para o app abrir sem internet.
 * Só no celular, no mesmo armazenamento seguro; no navegador esses dados vêm do servidor a cada abertura.
 */
const CHAVE_USUARIO = "mef.usuario";

export async function lerUsuarioGuardado(): Promise<UsuarioResposta | null> {
  if (Platform.OS === "web") return null;
  try {
    const u = JSON.parse((await SecureStore.getItemAsync(CHAVE_USUARIO)) ?? "null") as Partial<UsuarioResposta> | null;
    if (typeof u?.id !== "string" || typeof u.email !== "string" || typeof u.displayName !== "string" || typeof u.timezone !== "string") return null;
    return { id: u.id, email: u.email, displayName: u.displayName, timezone: u.timezone };
  } catch {
    return null;
  }
}

export async function salvarUsuarioGuardado(u: UsuarioResposta): Promise<void> {
  if (Platform.OS === "web") return;
  try {
    await SecureStore.setItemAsync(CHAVE_USUARIO, JSON.stringify(u));
  } catch {
    // sem isto o app só deixa de abrir a conta sem internet
  }
}

/** Ao sair, excluir a conta ou perder a sessão: nada da pessoa fica no aparelho. */
export async function apagarSessao(): Promise<void> {
  await apagarRefreshToken();
  if (Platform.OS === "web") return;
  try {
    await SecureStore.deleteItemAsync(CHAVE_USUARIO);
  } catch {
    // já não existia
  }
}
