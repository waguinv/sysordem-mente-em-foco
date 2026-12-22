import type { ProjetoResposta, TarefaSalvaResposta } from "@mef/shared";
import { router, useFocusEffect } from "expo-router";
import { useCallback, useState } from "react";
import { StyleSheet, Text, View } from "react-native";

import { mensagemDeErro } from "../lib/api";
import { useAuth } from "../lib/auth";
import { passoDa } from "../lib/projetos";
import { cores, espaco, fonte } from "../theme";
import { Retomadas } from "./retomadas";
import { Botao, Mensagem, Paragrafo } from "./ui";

/** Na tela Hoje: o próximo passo do projeto principal, com "Concluir". Escolha por regra simples, sem IA. */
export function ProximaAcao() {
  const { chamar, usuario } = useAuth();
  const [projetos, setProjetos] = useState<ProjetoResposta[] | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const [concluindo, setConcluindo] = useState(false);
  const [feito, setFeito] = useState<string | null>(null);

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
      return () => setFeito(null);
    }, [buscar]),
  );

  async function executar(caminho: string, aviso: string) {
    setConcluindo(true);
    try {
      await chamar<TarefaSalvaResposta>(caminho, { method: "POST" });
      setFeito(aviso);
      await buscar();
    } catch (e) {
      setErro(mensagemDeErro(e));
    } finally {
      setConcluindo(false);
    }
  }

  const principal = projetos?.find((p) => p.isPrimary);
  const tarefa = principal?.nextTask;
  const marcadas = (projetos ?? [])
    .filter((p) => p.status === "active")
    .flatMap((p) => p.resumeTasks)
    .sort((a, b) => (a.resumeAt ?? "").localeCompare(b.resumeAt ?? ""));

  return (
    <>
      <Retomadas
        tarefas={marcadas}
        fuso={usuario?.timezone ?? "America/Sao_Paulo"}
        ocupado={concluindo}
        onRetomar={(id) => void executar(`/tasks/${id}/resume`, "Tarefa retomada. Comece pelo passo combinado.")}
      />
      <View style={estilos.cartao}>
        <Text accessibilityRole="header" style={estilos.titulo}>Próxima ação</Text>
        {feito ? <Mensagem tipo="sucesso">{feito}</Mensagem> : null}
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
            <Botao titulo="Concluir tarefa" carregando={concluindo} onPress={() => void executar(`/tasks/${tarefa.id}/complete`, "Tarefa concluída.")} />
            <Botao titulo="Travei nesta tarefa" variante="secundaria" onPress={() => router.push(`/retomada/${tarefa.id}`)} />
            <Botao titulo="Abrir tarefa" variante="texto" onPress={() => router.push(`/projetos/tarefa/${tarefa.id}`)} />
          </>
        ) : principal ? (
          <>
            <Paragrafo>{principal.openTasks > 0 ? `As tarefas de ${principal.title} estão com retomada marcada.` : `${principal.title} está sem tarefas em aberto.`}</Paragrafo>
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
    </>
  );
}

const estilos = StyleSheet.create({
  cartao: { backgroundColor: cores.superficie, borderRadius: 12, padding: espaco.md, marginVertical: espaco.md, borderWidth: 1, borderColor: cores.borda },
  titulo: { fontSize: fonte.normal, fontWeight: "700", color: cores.primaria, marginBottom: espaco.xs },
  passo: { fontSize: fonte.grande, fontWeight: "600", color: cores.texto, marginBottom: espaco.xs },
});
