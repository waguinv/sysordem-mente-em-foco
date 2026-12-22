import { dataLocalHoje, formatarData, ROTULO_OBSTACULO, type ObstaculoResposta } from "@mef/shared";
import { useCallback, useEffect, useState } from "react";
import { StyleSheet, Text, View } from "react-native";

import { mensagemDeErro } from "../lib/api";
import { useAuth } from "../lib/auth";
import { cores, espaco, fonte } from "../theme";
import { Botao, Mensagem, Paragrafo } from "./ui";

/** Na tela da tarefa: o que já travou, com exclusão definitiva de cada registro. */
export function Obstaculos({ tarefaId, fuso }: { tarefaId: string; fuso: string }) {
  const { chamar } = useAuth();
  const [lista, setLista] = useState<ObstaculoResposta[]>([]);
  const [erro, setErro] = useState<string | null>(null);
  const [confirmar, setConfirmar] = useState<string | null>(null);
  const [excluindo, setExcluindo] = useState(false);

  const buscar = useCallback(
    () =>
      chamar<ObstaculoResposta[]>(`/tasks/${encodeURIComponent(tarefaId)}/obstacles`).then(
        (l) => {
          setErro(null);
          setLista(l);
        },
        (e: unknown) => setErro(mensagemDeErro(e)),
      ),
    [chamar, tarefaId],
  );

  useEffect(() => {
    void buscar();
  }, [buscar]);

  async function excluir(id: string) {
    setExcluindo(true);
    try {
      await chamar(`/obstacles/${id}`, { method: "DELETE" });
      setConfirmar(null);
      await buscar();
    } catch (e) {
      setErro(mensagemDeErro(e));
    } finally {
      setExcluindo(false);
    }
  }

  if (lista.length === 0 && !erro) return null;
  return (
    <View style={estilos.bloco}>
      <Text accessibilityRole="header" style={estilos.titulo}>O que já travou</Text>
      {erro ? (
        <>
          <Mensagem tipo="erro">{erro}</Mensagem>
          <Botao titulo="Buscar de novo" variante="secundaria" onPress={() => void buscar()} />
        </>
      ) : null}
      {lista.map((o) => (
        <View key={o.id} style={estilos.cartao}>
          <Text style={estilos.nome}>{ROTULO_OBSTACULO[o.category]}</Text>
          {o.description ? <Text style={estilos.texto}>{o.description}</Text> : null}
          <Text style={estilos.suave}>{`${formatarData(dataLocalHoje(fuso, new Date(o.occurredAt)))} · ${o.resolvedAt ? "Retomada" : "Em aberto"}`}</Text>
          {confirmar === o.id ? (
            <>
              <Paragrafo>Este registro será apagado de vez. Confirma?</Paragrafo>
              <Botao titulo="Sim, apagar registro" variante="secundaria" carregando={excluindo} onPress={() => void excluir(o.id)} />
              <Botao titulo="Manter registro" variante="texto" onPress={() => setConfirmar(null)} />
            </>
          ) : (
            <Botao titulo="Apagar registro" dica={ROTULO_OBSTACULO[o.category]} variante="texto" onPress={() => setConfirmar(o.id)} />
          )}
        </View>
      ))}
    </View>
  );
}

const estilos = StyleSheet.create({
  bloco: { marginTop: espaco.lg },
  titulo: { fontSize: fonte.grande, fontWeight: "700", color: cores.texto, marginBottom: espaco.sm },
  cartao: { backgroundColor: cores.superficie, borderRadius: 12, padding: espaco.md, marginBottom: espaco.sm, borderWidth: 1, borderColor: cores.borda },
  nome: { fontSize: fonte.normal, fontWeight: "700", color: cores.texto },
  texto: { fontSize: fonte.normal, color: cores.texto, marginTop: espaco.xs, lineHeight: 23 },
  suave: { fontSize: fonte.pequena, color: cores.textoSuave, marginTop: espaco.xs },
});
