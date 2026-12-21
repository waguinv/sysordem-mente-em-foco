import { ROTULO_EXECUCAO, ROTULO_HUMOR, type CheckinResposta } from "@mef/shared";
import { Redirect, router } from "expo-router";
import { useCallback, useEffect, useState } from "react";

import { Tela } from "../components/tela";
import { Botao, Carregando, Mensagem, Paragrafo, Titulo } from "../components/ui";
import { mensagemDeErro } from "../lib/api";
import { useAuth } from "../lib/auth";
import { checkinDoDia, hojeDe, resumoNotas } from "../lib/checkins";

/** MEF-HOJ-01 — Hoje: check-in do dia e atalhos. */
export default function Hoje() {
  const { carregando, usuario, sair, chamar } = useAuth();
  const [doDia, setDoDia] = useState<CheckinResposta | null | undefined>(undefined);
  const [erro, setErro] = useState<string | null>(null);
  const dia = usuario ? hojeDe(usuario) : "";

  const buscar = useCallback(
    () =>
      checkinDoDia(chamar, dia).then(
        (c) => {
          setErro(null);
          setDoDia(c);
        },
        (e: unknown) => setErro(mensagemDeErro(e)),
      ),
    [chamar, dia],
  );

  useEffect(() => {
    if (usuario) void buscar();
  }, [usuario, buscar]);

  if (carregando) return <Carregando />;
  if (!usuario) return <Redirect href="/entrar" />;

  return (
    <Tela voltar={false}>
      <Titulo>{`Olá, ${usuario.displayName}`}</Titulo>
      {erro ? (
        <>
          <Mensagem tipo="erro">{erro}</Mensagem>
          <Botao titulo="Tentar de novo" variante="secundaria" onPress={() => void buscar()} />
        </>
      ) : doDia === undefined ? (
        <Carregando texto="Conferindo seu dia…" />
      ) : doDia ? (
        <>
          <Mensagem tipo="sucesso">{`Check-in de hoje feito: ${resumoNotas(doDia)}, ${ROTULO_HUMOR[doDia.mood].toLowerCase()}, ${ROTULO_EXECUCAO[doDia.execution].toLowerCase()}.`}</Mensagem>
          <Botao titulo="Ajustar o check-in de hoje" variante="secundaria" onPress={() => router.push("/checkin")} />
        </>
      ) : (
        <>
          <Paragrafo>Como foi seu dia? Leva menos de um minuto.</Paragrafo>
          <Botao titulo="Fazer o check-in de hoje" onPress={() => router.push("/checkin")} />
        </>
      )}
      <Botao titulo="Histórico" variante="secundaria" onPress={() => router.push("/historico")} />
      <Botao titulo="Meus consentimentos" variante="texto" onPress={() => router.push("/consentimentos")} />
      <Paragrafo suave>Teve algum problema com o app? Fale com o suporte.</Paragrafo>
      <Botao titulo="Preciso de ajuda com o app" variante="secundaria" onPress={() => router.push("/suporte")} />
      <Botao titulo="Meus chamados" variante="secundaria" onPress={() => router.push("/suporte/chamados")} />
      <Botao titulo="Sair da conta" variante="texto" onPress={() => void sair().then(() => router.replace("/"))} />
    </Tela>
  );
}
