import { ROTULO_EXECUCAO, ROTULO_HUMOR, type CheckinResposta } from "@mef/shared";
import { Redirect, router } from "expo-router";
import { useCallback, useEffect, useState } from "react";

import { ProximaAcao } from "../components/proxima-acao";
import { useFila } from "../components/sincronizar-fila";
import { Tela } from "../components/tela";
import { Botao, Carregando, Mensagem, Paragrafo, Titulo } from "../components/ui";
import { ErroApi, mensagemDeErro } from "../lib/api";
import { useAuth } from "../lib/auth";
import { checkinDoDia, hojeDe, resumoNotas } from "../lib/checkins";
import { renovarLembrete } from "../lib/lembrete";

/** MEF-HOJ-01 — Hoje: check-in do dia, próxima ação do projeto principal e atalhos. */
export default function Hoje() {
  const { carregando, usuario, sair, chamar } = useAuth();
  const [doDia, setDoDia] = useState<CheckinResposta | null | undefined>(undefined);
  const [erro, setErro] = useState<{ mensagem: string; semInternet: boolean } | null>(null);
  const [confirmarSaida, setConfirmarSaida] = useState(false);
  const dia = usuario ? hojeDe(usuario) : "";
  const fila = useFila(usuario?.id ?? null);
  const hojeNaFila = fila.find((i) => i.data.localDate === dia);

  const buscar = useCallback(
    () =>
      checkinDoDia(chamar, dia).then(
        (c) => {
          setErro(null);
          setDoDia(c);
        },
        (e: unknown) => setErro({ mensagem: mensagemDeErro(e), semInternet: e instanceof ErroApi && e.semConexao }),
      ),
    [chamar, dia],
  );

  // busca de novo quando a fila muda (ex.: o check-in guardado acabou de ser enviado)
  useEffect(() => {
    if (usuario) void buscar();
  }, [usuario, buscar, fila.length]);

  // renova os avisos do lembrete; com o check-in feito, o de hoje sai
  const dono = usuario?.id ?? null;
  const feito = hojeNaFila || doDia ? true : erro ? null : doDia === null ? false : undefined;
  useEffect(() => {
    if (dono && feito !== undefined) renovarLembrete(dono, dia, feito).catch(() => undefined);
  }, [dono, dia, feito]);

  if (carregando) return <Carregando />;
  if (!usuario) return <Redirect href="/entrar" />;

  return (
    <Tela voltar={false}>
      <Titulo>{`Olá, ${usuario.displayName}`}</Titulo>
      {fila.length > 0 ? (
        <Mensagem tipo="aviso">
          {fila.length === 1
            ? "1 check-in guardado neste aparelho, esperando para ser enviado."
            : `${fila.length} check-ins guardados neste aparelho, esperando para serem enviados.`}
        </Mensagem>
      ) : null}
      {hojeNaFila ? (
        <>
          <Mensagem tipo="sucesso">{`Check-in de hoje feito (guardado no aparelho): ${resumoNotas({ ...hojeNaFila.data, id: hojeNaFila.id, createdAt: "", updatedAt: "" })}.`}</Mensagem>
          <Botao titulo="Ajustar o check-in de hoje" variante="secundaria" onPress={() => router.push("/checkin")} />
        </>
      ) : erro ? (
        <>
          <Mensagem tipo="erro">{erro.mensagem}</Mensagem>
          {erro.semInternet ? <Botao titulo="Fazer o check-in sem internet" onPress={() => router.push("/checkin")} /> : null}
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
      <ProximaAcao />
      <Botao titulo="Projetos" variante="secundaria" onPress={() => router.push("/projetos")} />
      <Botao titulo="Painel de 7 dias" variante="secundaria" onPress={() => router.push("/painel")} />
      <Botao titulo="Histórico" variante="secundaria" onPress={() => router.push("/historico")} />
      <Botao titulo="Configurações" variante="secundaria" onPress={() => router.push("/configuracoes")} />
      <Paragrafo suave>Teve algum problema com o app? Fale com o suporte.</Paragrafo>
      <Botao titulo="Preciso de ajuda com o app" variante="secundaria" onPress={() => router.push("/suporte")} />
      <Botao titulo="Meus chamados" variante="secundaria" onPress={() => router.push("/suporte/chamados")} />
      {confirmarSaida ? (
        <>
          <Paragrafo>{`Há ${fila.length === 1 ? "1 check-in que ainda não foi enviado" : `${fila.length} check-ins que ainda não foram enviados`}. Sair apaga ${fila.length === 1 ? "ele" : "eles"} deste aparelho. Confirma?`}</Paragrafo>
          <Botao titulo="Sim, sair e apagar" variante="secundaria" onPress={() => void sair().then(() => router.replace("/"))} />
          <Botao titulo="Não, continuar" variante="texto" onPress={() => setConfirmarSaida(false)} />
        </>
      ) : (
        <Botao
          titulo="Sair da conta"
          variante="texto"
          onPress={() => (fila.length > 0 ? setConfirmarSaida(true) : void sair().then(() => router.replace("/")))}
        />
      )}
    </Tela>
  );
}
