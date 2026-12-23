import { CABECALHO_CLIENTE, CLIENTE_WEB } from "@mef/shared";
import { Platform } from "react-native";

import { API_URL } from "./config";

/** Erro da API já com mensagem em português para mostrar na tela. */
export class ErroApi extends Error {
  constructor(
    message: string,
    readonly status: number,
    readonly code: string,
    readonly campos: { field: string; message: string }[] = [],
  ) {
    super(message);
  }

  get semConexao(): boolean {
    return this.status === 0;
  }
}

const TIMEOUT_MS = 15_000;

interface Opcoes {
  method?: "GET" | "POST" | "PUT" | "PATCH" | "DELETE";
  body?: unknown;
  token?: string | null;
}

/** Chamada à API com tempo limite e erros traduzidos. Não tenta de novo sozinha. */
export async function chamarApi<T>(caminho: string, opcoes: Opcoes = {}): Promise<T> {
  const controle = new AbortController();
  const timer = setTimeout(() => controle.abort(), TIMEOUT_MS);
  let resp: Response;
  try {
    resp = await fetch(`${API_URL}${caminho}`, {
      method: opcoes.method ?? "GET",
      headers: {
        Accept: "application/json",
        ...(Platform.OS === "web" ? { [CABECALHO_CLIENTE]: CLIENTE_WEB } : {}),
        ...(opcoes.body !== undefined ? { "Content-Type": "application/json" } : {}),
        ...(opcoes.token ? { Authorization: `Bearer ${opcoes.token}` } : {}),
      },
      body: opcoes.body !== undefined ? JSON.stringify(opcoes.body) : undefined,
      signal: controle.signal,
    });
  } catch {
    throw new ErroApi("Sem conexão com o servidor. Confira sua internet e tente de novo.", 0, "offline");
  } finally {
    clearTimeout(timer);
  }

  if (resp.status === 204) return undefined as T;
  const json: unknown = await resp.json().catch(() => null);
  if (!resp.ok) {
    const corpo = (json ?? {}) as { message?: unknown; code?: unknown; fields?: unknown };
    throw new ErroApi(
      typeof corpo.message === "string" ? corpo.message : "Não foi possível concluir. Tente de novo.",
      resp.status,
      typeof corpo.code === "string" ? corpo.code : "error",
      Array.isArray(corpo.fields) ? (corpo.fields as { field: string; message: string }[]) : [],
    );
  }
  return json as T;
}

export function mensagemDeErro(e: unknown): string {
  return e instanceof ErroApi ? e.message : "Algo deu errado. Tente de novo.";
}
