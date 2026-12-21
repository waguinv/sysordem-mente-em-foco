import type { ResultadoSync } from "@mef/shared";
import { useCallback, useEffect, useRef, useState } from "react";
import { AppState, Platform } from "react-native";

import { useAuth } from "../lib/auth";
import { enviarFila, lerFila, ouvirFila, type ItemFila } from "../lib/fila";

const INTERVALO_MS = 60_000;

/**
 * Envia sozinho a fila de check-ins feitos sem internet: ao entrar, a cada minuto com o app aberto,
 * ao voltar para o app e quando o navegador avisa que a internet voltou. Falha de rede só espera a próxima vez.
 */
export function SincronizarFila() {
  const { usuario, chamar } = useAuth();
  const enviando = useRef(false);

  const dono = usuario?.id ?? null;

  const tentar = useCallback(async () => {
    if (enviando.current || !dono) return;
    enviando.current = true;
    try {
      await enviarFila(dono, async (items: ItemFila[]) => (await chamar<{ results: ResultadoSync[] }>("/sync", { method: "POST", body: { items } })).results);
    } catch {
      // sem internet ou servidor fora: fica para a próxima tentativa
    } finally {
      enviando.current = false;
    }
  }, [chamar, dono]);

  useEffect(() => {
    if (!usuario) return;
    void tentar();
    const timer = setInterval(() => void tentar(), INTERVALO_MS);
    const app = AppState.addEventListener("change", (s) => {
      if (s === "active") void tentar();
    });
    const online = () => void tentar();
    if (Platform.OS === "web" && typeof window !== "undefined") window.addEventListener("online", online);
    return () => {
      clearInterval(timer);
      app.remove();
      if (Platform.OS === "web" && typeof window !== "undefined") window.removeEventListener("online", online);
    };
  }, [usuario, tentar]);

  return null;
}

/** Itens que ainda esperam envio (atualiza quando a fila muda). */
export function useFila(dono: string | null): ItemFila[] {
  const [itens, setItens] = useState<ItemFila[]>([]);
  useEffect(() => {
    let ativo = true;
    const ler = () =>
      void (dono ? lerFila(dono) : Promise.resolve([])).then(
        (l) => {
          if (ativo) setItens(l);
        },
        () => undefined,
      );
    ler();
    const parar = ouvirFila(ler);
    return () => {
      ativo = false;
      parar();
    };
  }, [dono]);
  return itens;
}
