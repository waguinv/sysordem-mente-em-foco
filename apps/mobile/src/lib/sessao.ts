import type { UsuarioResposta } from "@mef/shared";
import * as SecureStore from "expo-secure-store";
import { Platform } from "react-native";

/**
 * Guarda o refresh token no armazenamento seguro do aparelho (Keychain/Keystore).
 * Nunca em AsyncStorage. No navegador (só para conferência em desenvolvimento) fica apenas na memória.
 */
const CHAVE = "mef.refresh_token";
let memoria: string | null = null;

export async function lerRefreshToken(): Promise<string | null> {
  if (Platform.OS === "web") return memoria;
  try {
    return await SecureStore.getItemAsync(CHAVE);
  } catch {
    return null;
  }
}

export async function salvarRefreshToken(token: string): Promise<void> {
  if (Platform.OS === "web") {
    memoria = token;
    return;
  }
  await SecureStore.setItemAsync(CHAVE, token);
}

export async function apagarRefreshToken(): Promise<void> {
  memoria = null;
  if (Platform.OS === "web") return;
  try {
    await SecureStore.deleteItemAsync(CHAVE);
  } catch {
    // já não existia
  }
}

/**
 * Quem está com a conta aberta (id, nome, e-mail e fuso), para o app abrir sem internet.
 * Só no celular, no mesmo armazenamento seguro; no navegador a sessão não sobrevive a recarregar a página.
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
