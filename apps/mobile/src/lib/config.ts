import Constants from "expo-constants";

interface Extra {
  apiUrl?: string;
  commit?: string;
}

const extra = (Constants.expoConfig?.extra ?? {}) as Extra;

/** Endereço da API. Em produção: https://mef.sysordemsistemas.com.br/api/v1 (definido no build). */
export const API_URL: string = (extra.apiUrl ?? "http://localhost:3000/api/v1").replace(/\/+$/, "");

/** Versão mostrada no selo de suporte: versão do app + commit curto quando houver. */
export const VERSAO_APP: string = [Constants.expoConfig?.version ?? "0.0.0", extra.commit].filter(Boolean).join("+");
