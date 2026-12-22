import type { CadastroEntrada, ExclusaoResposta, LoginEntrada, TokensResposta, UsuarioResposta } from "@mef/shared";
import { createContext, type ReactNode, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";

import { chamarApi, ErroApi } from "./api";
import { limparFila } from "./fila";
import { desligarLembrete } from "./lembrete";
import { apagarRefreshToken, lerRefreshToken, salvarRefreshToken } from "./sessao";

interface EstadoAuth {
  carregando: boolean;
  usuario: UsuarioResposta | null;
  entrar: (dados: LoginEntrada) => Promise<void>;
  cadastrar: (dados: CadastroEntrada) => Promise<void>;
  sair: () => Promise<void>;
  /** Exclui a conta (confere a senha no servidor) e limpa o que é dela neste aparelho. */
  excluirConta: (senha: string) => Promise<ExclusaoResposta>;
  /** Chamada autenticada; renova a sessão uma vez se o token de acesso expirou. */
  chamar: <T>(caminho: string, opcoes?: { method?: "GET" | "POST" | "PUT" | "PATCH" | "DELETE"; body?: unknown }) => Promise<T>;
}

const AuthContext = createContext<EstadoAuth | null>(null);

/** Troca o refresh guardado por uma sessão nova; null se não houver sessão válida. */
async function restaurarSessao(): Promise<{ accessToken: string; usuario: UsuarioResposta } | null> {
  const refresh = await lerRefreshToken();
  if (!refresh) return null;
  try {
    const t = await chamarApi<TokensResposta>("/auth/refresh", { method: "POST", body: { refreshToken: refresh } });
    await salvarRefreshToken(t.refreshToken);
    const usuario = await chamarApi<UsuarioResposta>("/me", { token: t.accessToken });
    return { accessToken: t.accessToken, usuario };
  } catch (e) {
    if (e instanceof ErroApi && e.status === 401) await apagarRefreshToken();
    return null;
  }
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [carregando, setCarregando] = useState(true);
  const [usuario, setUsuario] = useState<UsuarioResposta | null>(null);
  // token de acesso só na memória; o refresh fica no armazenamento seguro
  const acesso = useRef<string | null>(null);

  const aplicarTokens = useCallback(async (t: TokensResposta) => {
    acesso.current = t.accessToken;
    await salvarRefreshToken(t.refreshToken);
    setUsuario(await chamarApi<UsuarioResposta>("/me", { token: t.accessToken }));
  }, []);

  const renovar = useCallback(async (): Promise<boolean> => {
    const refresh = await lerRefreshToken();
    if (!refresh) return false;
    try {
      const t = await chamarApi<TokensResposta>("/auth/refresh", { method: "POST", body: { refreshToken: refresh } });
      await aplicarTokens(t);
      return true;
    } catch (e) {
      if (e instanceof ErroApi && e.status === 401) {
        await apagarRefreshToken();
        acesso.current = null;
        setUsuario(null);
      }
      return false;
    }
  }, [aplicarTokens]);

  // ao abrir o app: tenta restaurar a sessão guardada; o estado só muda quando a resposta chega
  useEffect(() => {
    let ativo = true;
    restaurarSessao()
      .then((r) => {
        if (!ativo) return;
        if (r) {
          acesso.current = r.accessToken;
          setUsuario(r.usuario);
        }
      })
      .finally(() => {
        if (ativo) setCarregando(false);
      });
    return () => {
      ativo = false;
    };
  }, []);

  const entrar = useCallback(
    async (dados: LoginEntrada) => aplicarTokens(await chamarApi<TokensResposta>("/auth/login", { method: "POST", body: dados })),
    [aplicarTokens],
  );

  const cadastrar = useCallback(
    async (dados: CadastroEntrada) => aplicarTokens(await chamarApi<TokensResposta>("/auth/register", { method: "POST", body: dados })),
    [aplicarTokens],
  );

  const sair = useCallback(async () => {
    const refresh = await lerRefreshToken();
    if (refresh) await chamarApi("/auth/logout", { method: "POST", body: { refreshToken: refresh } }).catch(() => undefined);
    await apagarRefreshToken();
    // o que ficou na fila é desta pessoa: não pode ser enviado na conta de quem entrar depois
    await limparFila().catch(() => undefined);
    await desligarLembrete().catch(() => undefined);
    acesso.current = null;
    setUsuario(null);
  }, []);

  const chamar = useCallback(
    async <T,>(caminho: string, opcoes: { method?: "GET" | "POST" | "PUT" | "PATCH" | "DELETE"; body?: unknown } = {}): Promise<T> => {
      try {
        return await chamarApi<T>(caminho, { ...opcoes, token: acesso.current });
      } catch (e) {
        if (e instanceof ErroApi && e.status === 401 && (await renovar())) {
          return chamarApi<T>(caminho, { ...opcoes, token: acesso.current });
        }
        throw e;
      }
    },
    [renovar],
  );

  const excluirConta = useCallback(
    async (senha: string) => {
      const r = await chamar<ExclusaoResposta>("/me", { method: "DELETE", body: { password: senha } });
      // a conta já foi excluída: falha ao limpar o aparelho não pode parecer que a exclusão falhou
      await apagarRefreshToken().catch(() => undefined);
      await limparFila().catch(() => undefined);
      await desligarLembrete().catch(() => undefined);
      acesso.current = null;
      setUsuario(null);
      return r;
    },
    [chamar],
  );

  const valor = useMemo(
    () => ({ carregando, usuario, entrar, cadastrar, sair, excluirConta, chamar }),
    [carregando, usuario, entrar, cadastrar, sair, excluirConta, chamar],
  );
  return <AuthContext.Provider value={valor}>{children}</AuthContext.Provider>;
}

export function useAuth(): EstadoAuth {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth fora do AuthProvider");
  return ctx;
}
