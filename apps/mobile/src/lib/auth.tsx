import type { CadastroEntrada, ExclusaoResposta, LoginEntrada, TokensResposta, UsuarioResposta } from "@mef/shared";
import { createContext, type ReactNode, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";

import { chamarApi, ErroApi } from "./api";
import { limparFila } from "./fila";
import { desligarLembrete } from "./lembrete";
import { anotarSaida, apagarSessao, lerRefreshToken, lerUsuarioGuardado, naWeb, saidaPendente, salvarRefreshToken, salvarUsuarioGuardado } from "./sessao";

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

const mesmoUsuario = (a: UsuarioResposta | null, b: UsuarioResposta): boolean =>
  a !== null && a.id === b.id && a.email === b.email && a.displayName === b.displayName && a.timezone === b.timezone;

export function AuthProvider({ children }: { children: ReactNode }) {
  const [carregando, setCarregando] = useState(true);
  const [usuario, setUsuario] = useState<UsuarioResposta | null>(null);
  // token de acesso só na memória; o refresh fica no armazenamento seguro
  const acesso = useRef<string | null>(null);

  // muda ao entrar e ao sair: uma renovação que começou antes não pode reabrir a conta de quem já saiu
  const geracao = useRef(0);
  const renovacao = useRef<Promise<boolean> | null>(null);

  /** de quem é a conta aberta nesta aba */
  const idAberto = useRef<string | null>(null);

  const definirUsuario = useCallback(async (u: UsuarioResposta) => {
    idAberto.current = u.id;
    setUsuario((atual) => (mesmoUsuario(atual, u) ? atual : u));
    await salvarUsuarioGuardado(u);
  }, []);

  const aplicarTokens = useCallback(
    async (t: TokensResposta) => {
      geracao.current++;
      anotarSaida(false);
      acesso.current = t.accessToken;
      await salvarRefreshToken(t.refreshToken);
      await definirUsuario(await chamarApi<UsuarioResposta>("/me", { token: t.accessToken }));
    },
    [definirUsuario],
  );

  /** false: não há sessão válida. Sem internet ou servidor fora: lança o erro e a conta continua aberta. */
  const renovar = useCallback(async (): Promise<boolean> => {
    const minha = geracao.current;
    const web = naWeb();
    const refresh = await lerRefreshToken();
    if (!refresh && !web) return false;
    // na web, o token vai no cookie
    const corpo = web ? {} : { refreshToken: refresh };
    if (saidaPendente()) {
      await chamarApi("/auth/logout", { method: "POST", body: corpo });
      anotarSaida(false);
      return false;
    }
    let t: TokensResposta;
    try {
      t = await chamarApi<TokensResposta>("/auth/refresh", { method: "POST", body: corpo });
    } catch (e) {
      if (!(e instanceof ErroApi && e.status === 401)) throw e;
      if (minha === geracao.current) {
        await apagarSessao();
        acesso.current = null;
        idAberto.current = null;
        setUsuario(null);
      }
      return false;
    }
    if (minha !== geracao.current) {
      await chamarApi("/auth/logout", { method: "POST", body: web ? {} : { refreshToken: t.refreshToken } }).catch(() => undefined);
      return false;
    }
    if (web) {
      // o cookie é do navegador inteiro: outra aba pode ter entrado com outra conta
      const u = await chamarApi<UsuarioResposta>("/me", { token: t.accessToken });
      if (minha !== geracao.current) return false;
      if (idAberto.current && idAberto.current !== u.id) {
        acesso.current = null;
        idAberto.current = null;
        setUsuario(null);
        throw new ErroApi("Outra conta foi aberta neste navegador. Entre de novo.", 409, "account_changed");
      }
      acesso.current = t.accessToken;
      await definirUsuario(u);
      return true;
    }
    acesso.current = t.accessToken;
    await salvarRefreshToken(t.refreshToken);
    const u = await chamarApi<UsuarioResposta>("/me", { token: t.accessToken }).catch(() => null);
    if (u && minha === geracao.current) await definirUsuario(u);
    return true;
  }, [definirUsuario]);

  /** Uma renovação por vez: usar o mesmo token duas vezes faz o servidor encerrar a sessão por segurança. */
  const renovarUmaVez = useCallback((): Promise<boolean> => {
    renovacao.current ??= renovar().finally(() => {
      renovacao.current = null;
    });
    return renovacao.current;
  }, [renovar]);

  // Ao abrir o app: mostra a conta guardada na hora, com ou sem internet. A sessão é renovada na primeira
  // chamada; se o servidor disser que ela acabou, o app volta para a tela de entrada.
  useEffect(() => {
    let ativo = true;
    async function abrir() {
      const [refresh, guardado] = await Promise.all([lerRefreshToken(), lerUsuarioGuardado()]);
      if (!ativo || (!refresh && !naWeb())) return;
      if (guardado) setUsuario(guardado);
      else await renovarUmaVez();
    }
    abrir()
      .catch(() => undefined)
      .finally(() => {
        if (ativo) setCarregando(false);
      });
    return () => {
      ativo = false;
    };
  }, [renovarUmaVez]);

  const entrar = useCallback(
    async (dados: LoginEntrada) => {
      await renovacao.current?.catch(() => undefined); // na web, a resposta atrasada trocaria o cookie novo
      await aplicarTokens(await chamarApi<TokensResposta>("/auth/login", { method: "POST", body: dados }));
    },
    [aplicarTokens],
  );

  const cadastrar = useCallback(
    async (dados: CadastroEntrada) => {
      await renovacao.current?.catch(() => undefined);
      await aplicarTokens(await chamarApi<TokensResposta>("/auth/register", { method: "POST", body: dados }));
    },
    [aplicarTokens],
  );

  const sair = useCallback(async () => {
    geracao.current++;
    const refresh = await lerRefreshToken();
    if (naWeb()) {
      anotarSaida(true);
      await chamarApi("/auth/logout", { method: "POST", body: {} }).then(
        () => anotarSaida(false),
        () => undefined, // fica anotado para terminar de sair quando a internet voltar
      );
    } else if (refresh) {
      await chamarApi("/auth/logout", { method: "POST", body: { refreshToken: refresh } }).catch(() => undefined);
    }
    await apagarSessao();
    // o que ficou na fila é desta pessoa: não pode ser enviado na conta de quem entrar depois
    await limparFila().catch(() => undefined);
    await desligarLembrete().catch(() => undefined);
    acesso.current = null;
    idAberto.current = null;
    setUsuario(null);
  }, []);

  const chamar = useCallback(
    async <T,>(caminho: string, opcoes: { method?: "GET" | "POST" | "PUT" | "PATCH" | "DELETE"; body?: unknown } = {}): Promise<T> => {
      if (!acesso.current) await renovarUmaVez();
      try {
        return await chamarApi<T>(caminho, { ...opcoes, token: acesso.current });
      } catch (e) {
        if (e instanceof ErroApi && e.status === 401 && (await renovarUmaVez())) {
          return chamarApi<T>(caminho, { ...opcoes, token: acesso.current });
        }
        throw e;
      }
    },
    [renovarUmaVez],
  );

  const excluirConta = useCallback(
    async (senha: string) => {
      const r = await chamar<ExclusaoResposta>("/me", { method: "DELETE", body: { password: senha } });
      // a conta já foi excluída: falha ao limpar o aparelho não pode parecer que a exclusão falhou
      geracao.current++;
      await apagarSessao().catch(() => undefined);
      await limparFila().catch(() => undefined);
      await desligarLembrete().catch(() => undefined);
      acesso.current = null;
      idAberto.current = null;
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
