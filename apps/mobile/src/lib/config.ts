import Constants from "expo-constants";

interface Extra {
  apiUrl?: string;
}

const extra = (Constants.expoConfig?.extra ?? {}) as Extra;

/**
 * Endereço da API. Na versão web publicada vem do build (EXPO_PUBLIC_API_URL=/api/v1, mesmo domínio);
 * no desenvolvimento, de app.json.
 */
export const API_URL: string = (process.env.EXPO_PUBLIC_API_URL || extra.apiUrl || "http://localhost:3000/api/v1").replace(/\/+$/, "");

/** Commit do build publicado (vazio no desenvolvimento). */
export const COMMIT: string = process.env.EXPO_PUBLIC_COMMIT ?? "";

/** Versão mostrada no selo de suporte: versão do app + commit curto quando houver. */
export const VERSAO_APP: string = [Constants.expoConfig?.version ?? "0.0.0", COMMIT.slice(0, 7)].filter(Boolean).join("+");
