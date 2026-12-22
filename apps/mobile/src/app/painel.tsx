import {
  formatarData,
  ROTULO_EXECUCAO,
  ROTULO_HUMOR,
  ROTULO_OBSTACULO,
  ROTULO_SONO,
  type Contagem,
  type PainelResposta,
} from "@mef/shared";
import { Redirect, router, useFocusEffect } from "expo-router";
import { useCallback, useState } from "react";
import { StyleSheet, Text, View } from "react-native";

import { BarrasSemana } from "../components/barras-semana";
import { useFila } from "../components/sincronizar-fila";
import { Tela } from "../components/tela";
import { Botao, Carregando, Mensagem, Paragrafo, Titulo } from "../components/ui";
import { mensagemDeErro } from "../lib/api";
import { useAuth } from "../lib/auth";
import { cores, espaco, fonte } from "../theme";

const textoMedia = (m: number | null): string => (m === null ? "Sem registros" : `Média ${String(m).replace(".", ",")} de 5`);

/** MEF-PAI-01 — Painel dos últimos 7 dias: descreve os registros, sem interpretar. */
export default function Painel() {
  const { carregando, usuario, chamar } = useAuth();
  const [painel, setPainel] = useState<PainelResposta | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const fila = useFila(usuario?.id ?? null);
  const pendentes = fila.length;
  const logado = usuario !== null;

  const buscar = useCallback(
    () =>
      chamar<PainelResposta>("/dashboard?period=7d").then(
        (p) => {
          setErro(null);
          setPainel(p);
        },
        (e: unknown) => setErro(mensagemDeErro(e)),
      ),
    [chamar],
  );

  // busca de novo ao voltar para a tela e quando um check-in guardado é enviado
  useFocusEffect(
    useCallback(() => {
      if (logado && pendentes >= 0) void buscar();
    }, [logado, pendentes, buscar]),
  );

  if (carregando) return <Carregando />;
  if (!usuario) return <Redirect href="/entrar" />;

  const vazio = painel !== null && painel.checkins === 0 && painel.tasksDone === 0 && painel.obstacles.length === 0 && painel.resumed === 0;

  return (
    <Tela>
      <Titulo>Seus últimos 7 dias</Titulo>
      {pendentes > 0 ? <Mensagem tipo="aviso">Há check-in guardado neste aparelho que ainda não entrou no painel.</Mensagem> : null}
      {erro ? (
        <>
          <Mensagem tipo="erro">{erro}</Mensagem>
          <Botao titulo="Tentar de novo" variante="secundaria" onPress={() => void buscar()} />
        </>
      ) : null}
      {painel === null ? (
        erro ? null : <Carregando texto="Montando seu painel…" />
      ) : vazio ? (
        <>
          <Paragrafo>Ainda não há registros nesta semana. Com o primeiro check-in, o painel começa a aparecer.</Paragrafo>
          <Botao titulo="Fazer o check-in de hoje" onPress={() => router.push("/checkin")} />
        </>
      ) : (
        <>
          <Paragrafo suave>{`${formatarData(painel.from)} a ${formatarData(painel.to)} · ${painel.checkins} ${painel.checkins === 1 ? "check-in" : "check-ins"}`}</Paragrafo>
          {painel.checkins > 0 ? (
            <>
              <BarrasSemana titulo="Foco" resumo={textoMedia(painel.focusAverage)} dias={painel.days.map((d) => ({ date: d.date, valor: d.focusScore }))} />
              <BarrasSemana titulo="Disposição" resumo={textoMedia(painel.energyAverage)} dias={painel.days.map((d) => ({ date: d.date, valor: d.energyScore }))} />
              <Lista titulo="Como você se sentiu" itens={painel.mood} rotulos={ROTULO_HUMOR} unidade={["dia", "dias"]} />
              <Lista titulo="Sono" itens={painel.sleep} rotulos={ROTULO_SONO} unidade={["dia", "dias"]} />
              <Lista titulo="Execução do que planejou" itens={painel.execution} rotulos={ROTULO_EXECUCAO} unidade={["dia", "dias"]} />
            </>
          ) : null}
          <View style={estilos.cartao}>
            <Text accessibilityRole="header" style={estilos.titulo}>Tarefas</Text>
            <Linha nome="Concluídas" valor={String(painel.tasksDone)} />
            <Linha nome="Retomadas depois de travar" valor={String(painel.resumed)} />
          </View>
          {painel.obstacles.length > 0 ? <Lista titulo="O que travou" itens={painel.obstacles} rotulos={ROTULO_OBSTACULO} unidade={["vez", "vezes"]} /> : null}
          <Paragrafo suave>O painel só resume o que você registrou. Não é avaliação de saúde nem diagnóstico.</Paragrafo>
          <Botao titulo="Ver histórico" variante="secundaria" onPress={() => router.push("/historico")} />
        </>
      )}
    </Tela>
  );
}

function Lista<V extends string>({ titulo, itens, rotulos, unidade }: { titulo: string; itens: Contagem<V>[]; rotulos: Record<V, string>; unidade: [string, string] }) {
  return (
    <View style={estilos.cartao}>
      <Text accessibilityRole="header" style={estilos.titulo}>{titulo}</Text>
      {itens.map((i) => (
        <Linha key={i.value} nome={rotulos[i.value]} valor={`${i.count} ${unidade[i.count === 1 ? 0 : 1]}`} />
      ))}
    </View>
  );
}

function Linha({ nome, valor }: { nome: string; valor: string }) {
  return (
    <View accessible accessibilityLabel={`${nome}: ${valor}`} style={estilos.linha}>
      <Text style={estilos.nome}>{nome}</Text>
      <Text style={estilos.valor}>{valor}</Text>
    </View>
  );
}

const estilos = StyleSheet.create({
  cartao: { backgroundColor: cores.superficie, borderRadius: 12, padding: espaco.md, marginBottom: espaco.md, borderWidth: 1, borderColor: cores.borda },
  titulo: { fontSize: fonte.normal, fontWeight: "700", color: cores.texto, marginBottom: espaco.xs },
  linha: { flexDirection: "row", justifyContent: "space-between", gap: espaco.md, paddingVertical: espaco.xs },
  nome: { flex: 1, fontSize: fonte.normal, color: cores.texto },
  valor: { fontSize: fonte.normal, fontWeight: "600", color: cores.texto },
});
