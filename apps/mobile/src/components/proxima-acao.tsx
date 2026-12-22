import type { ProjetoResposta, TarefaSalvaResposta } from "@mef/shared";
import { router, useFocusEffect } from "expo-router";
import { useCallback, useState } from "react";
import { StyleSheet, Text, View } from "react-native";

import { mensagemDeErro } from "../lib/api";
import { useAuth } from "../lib/auth";
import { passoDa } from "../lib/projetos";
import { cores, espaco, fonte } from "../theme";
import { Botao, Mensagem, Paragrafo } from "./ui";

/** Na tela Hoje: o próximo passo do projeto principal, com "Concluir". Escolha por regra simples, sem IA. */
export function ProximaAcao() {
  const { chamar } = useAuth();
  const [projetos, setProjetos] = useState<ProjetoResposta[] | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const [concluindo, setConcluindo] = useState(false);
  const [feita, setFeita] = useState(false);

  const buscar = useCallback(
    () =>
      chamar<ProjetoResposta[]>("/projects").then(
        (l) => {
          setErro(null);
          setProjetos(l);
        },
        (e: unknown) => setErro(mensagemDeErro(e)),
      ),
    [chamar],
  );

  useFocusEffect(
    useCallback(() => {
      void buscar();
      return () => setFeita(false);
    }, [buscar]),
  );

  async function concluir(id: string) {
    setConcluindo(true);
    try {
      await chamar<TarefaSalvaResposta>(`/tasks/${id}/complete`, { method: "POST" });
      setFeita(true);
      await buscar();
    } catch (e) {
      setErro(mensagemDeErro(e));
    } finally {
      setConcluindo(false);
    }
  }

  const principal = projetos?.find((p) => p.isPrimary);
  const tarefa = principal?.nextTask;

  return (
    <View style={estilos.cartao}>
      <Text accessibilityRole="header" style={estilos.titulo}>Próxima ação</Text>
      {feita ? <Mensagem tipo="sucesso">Tarefa concluída.</Mensagem> : null}
      {erro ? (
        <>
          <Mensagem tipo="aviso">{erro}</Mensagem>
          <Botao titulo="Buscar a próxima ação" variante="secundaria" onPress={() => void buscar()} />
        </>
      ) : projetos === null ? (
        <Paragrafo suave>Buscando…</Paragrafo>
      ) : principal && tarefa ? (
        <>
          <Text style={estilos.passo}>{passoDa(tarefa)}</Text>
          <Paragrafo suave>{tarefa.nextAction ? `${tarefa.title} · ${principal.title}` : principal.title}</Paragrafo>
          <Botao titulo="Concluir tarefa" carregando={concluindo} onPress={() => void concluir(tarefa.id)} />
          <Botao titulo="Abrir tarefa" variante="secundaria" onPress={() => router.push(`/projetos/tarefa/${tarefa.id}`)} />
        </>
      ) : principal ? (
        <>
          <Paragrafo>{`${principal.title} está sem tarefas em aberto.`}</Paragrafo>
          <Botao titulo="Adicionar uma tarefa" variante="secundaria" onPress={() => router.push(`/projetos/${principal.id}`)} />
        </>
      ) : projetos.length > 0 ? (
        <>
          <Paragrafo>Escolha um projeto principal para ver aqui o próximo passo.</Paragrafo>
          <Botao titulo="Escolher projeto principal" variante="secundaria" onPress={() => router.push("/projetos")} />
        </>
      ) : (
        <>
          <Paragrafo>Crie um projeto e veja aqui o próximo passo dele.</Paragrafo>
          <Botao titulo="Criar meu primeiro projeto" variante="secundaria" onPress={() => router.push("/projetos")} />
        </>
      )}
    </View>
  );
}

const estilos = StyleSheet.create({
  cartao: { backgroundColor: cores.superficie, borderRadius: 12, padding: espaco.md, marginVertical: espaco.md, borderWidth: 1, borderColor: cores.borda },
  titulo: { fontSize: fonte.normal, fontWeight: "700", color: cores.primaria, marginBottom: espaco.xs },
  passo: { fontSize: fonte.grande, fontWeight: "600", color: cores.texto, marginBottom: espaco.xs },
});
