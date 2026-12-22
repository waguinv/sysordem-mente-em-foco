import { descreverHorario, type TarefaResposta } from "@mef/shared";
import { router } from "expo-router";
import { useEffect, useState } from "react";
import { StyleSheet, Text, View } from "react-native";

import { passoDa } from "../lib/projetos";
import { cores, espaco, fonte } from "../theme";
import { Botao } from "./ui";

/** Na tela Hoje: tarefas com retomada marcada. Quando chega a hora, oferece "Retomar agora"; nunca cobra atraso. */
export function Retomadas({
  tarefas,
  fuso,
  ocupado,
  onRetomar,
}: {
  tarefas: TarefaResposta[];
  fuso: string;
  ocupado: boolean;
  onRetomar: (id: string) => void;
}) {
  const [agora, setAgora] = useState(() => new Date());
  useEffect(() => {
    const t = setInterval(() => setAgora(new Date()), 30_000);
    return () => clearInterval(t);
  }, []);

  return tarefas.map((t) => {
    const chegou = t.resumeAt !== null && new Date(t.resumeAt) <= agora;
    return (
      <View key={t.id} style={[estilos.cartao, chegou && estilos.agora]}>
        <Text style={estilos.titulo}>{chegou ? "Hora de retomar" : `Retomar ${descreverHorario(t.resumeAt ?? "", fuso, agora)}`}</Text>
        <Text style={estilos.passo}>{passoDa(t)}</Text>
        {t.nextAction ? <Text style={estilos.suave}>{t.title}</Text> : null}
        <Botao titulo="Retomar agora" dica={t.title} variante={chegou ? "primaria" : "secundaria"} desabilitado={ocupado} onPress={() => onRetomar(t.id)} />
        {chegou ? <Botao titulo="Marcar outro horário" dica={t.title} variante="texto" onPress={() => router.push(`/retomada/${t.id}`)} /> : null}
      </View>
    );
  });
}

const estilos = StyleSheet.create({
  cartao: { backgroundColor: cores.superficie, borderRadius: 12, padding: espaco.md, marginTop: espaco.md, borderWidth: 1, borderColor: cores.borda },
  agora: { borderWidth: 2, borderColor: cores.primaria },
  titulo: { fontSize: fonte.normal, fontWeight: "700", color: cores.primaria, marginBottom: espaco.xs },
  passo: { fontSize: fonte.grande, fontWeight: "600", color: cores.texto },
  suave: { fontSize: fonte.normal, color: cores.textoSuave, marginTop: espaco.xs, marginBottom: espaco.sm },
});
