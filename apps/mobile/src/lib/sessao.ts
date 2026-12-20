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
