import {
  descreverHorario,
  MAX_PROXIMA_ACAO,
  MAX_TITULO,
  ROTULO_PRIORIDADE,
  ROTULO_SITUACAO_PROJETO,
  ROTULO_SITUACAO_TAREFA,
  SITUACOES_PROJETO,
  somarDias,
  type EditarProjetoEntrada,
  type ProjetoResposta,
  type ProjetoSalvoResposta,
  type TarefaResposta,
  type TarefaSalvaResposta,
} from "@mef/shared";
import * as Crypto from "expo-crypto";
import { Redirect, router, useFocusEffect, useLocalSearchParams } from "expo-router";
import { useCallback, useState } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";

import { CartaoAjuda } from "../../components/cartao-ajuda";
import { Tela } from "../../components/tela";
import { Botao, Campo, Carregando, Mensagem, Opcoes, Paragrafo, Titulo } from "../../components/ui";
import { mensagemDeErro } from "../../lib/api";
import { useAuth } from "../../lib/auth";
import { hojeDe } from "../../lib/checkins";
import { textoPrazo } from "../../lib/projetos";
import { cores, espaco, fonte } from "../../theme";

/** MEF-PRO-02 — Projeto: tarefas, situação, projeto principal e exclusão. */
export default function DetalheProjeto() {
  const { carregando, usuario, chamar } = useAuth();
  const { id = "" } = useLocalSearchParams<{ id: string }>();
  const [projeto, setProjeto] = useState<ProjetoResposta | null>(null);
  const [tarefas, setTarefas] = useState<TarefaResposta[]>([]);
  const [erro, setErro] = useState<string | null>(null);
  const [ajuda, setAjuda] = useState(false);
  const [ocupado, setOcupado] = useState(false);
  const [nova, setNova] = useState({ id: "", titulo: "", passo: "" });
  const [erroNova, setErroNova] = useState<string | undefined>(undefined);
  const [editando, setEditando] = useState(false);
  const [nome, setNome] = useState("");
  const [verFeitas, setVerFeitas] = useState(false);
  const [confirmar, setConfirmar] = useState(false);
  const caminho = `/projects/${encodeURIComponent(id)}`;
  const logado = usuario !== null;

  const buscar = useCallback(
    () =>
      Promise.all([chamar<ProjetoResposta>(caminho), chamar<TarefaResposta[]>(`${caminho}/tasks`)]).then(
        ([p, t]) => {
          setErro(null);
          setProjeto(p);
          setTarefas(t);
        },
        (e: unknown) => setErro(mensagemDeErro(e)),
      ),
    [chamar, caminho],
  );

  useFocusEffect(
    useCallback(() => {
      if (logado) void buscar();
    }, [logado, buscar]),
  );

  if (carregando) return <Carregando />;
  if (!usuario) return <Redirect href="/entrar" />;

  const hoje = hojeDe(usuario);
  const abertas = tarefas.filter((t) => t.status !== "done");
  const feitas = tarefas.filter((t) => t.status === "done");

  /** Faz a alteração e atualiza a tela; devolve se deu certo. */
  async function executar(acao: () => Promise<unknown>): Promise<boolean> {
    setOcupado(true);
    try {
      await acao();
      await buscar();
      return true;
    } catch (e) {
      setErro(mensagemDeErro(e));
      return false;
    } finally {
      setOcupado(false);
    }
  }

  const alterar = (dados: EditarProjetoEntrada) =>
    executar(async () => setAjuda((await chamar<ProjetoSalvoResposta>(caminho, { method: "PATCH", body: dados })).supportPrompt));

  async function adicionar() {
    if (!nova.titulo.trim()) {
      setErroNova("Escreva o nome da tarefa.");
      return;
    }
    setErroNova(undefined);
    // o mesmo id é usado se a pessoa tentar de novo depois de uma falha: não duplica
    const idNova = nova.id || Crypto.randomUUID();
    setNova({ ...nova, id: idNova });
    const ok = await executar(async () => {
      const r = await chamar<TarefaSalvaResposta>(`${caminho}/tasks`, {
        method: "POST",
        body: { id: idNova, title: nova.titulo, nextAction: nova.passo.trim() || null },
      });
      setAjuda(r.supportPrompt);
    });
    if (ok) setNova({ id: "", titulo: "", passo: "" });
  }

  async function excluir() {
    setOcupado(true);
    try {
      await chamar(caminho, { method: "DELETE" });
      router.replace("/projetos");
    } catch (e) {
      setErro(mensagemDeErro(e));
      setOcupado(false);
    }
  }

  const cartao = (t: TarefaResposta) => (
    <View key={t.id} style={estilos.cartao}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`${t.title}, ${ROTULO_SITUACAO_TAREFA[t.status]}. Toque para ver ou editar.`}
        onPress={() => router.push(`/projetos/tarefa/${t.id}`)}
        style={({ pressed }) => [estilos.toque, pressed && { opacity: 0.85 }]}
      >
        <Text style={estilos.nome}>{t.title}</Text>
        {t.nextAction && t.status !== "done" ? <Text style={estilos.passo}>{`Próxima ação: ${t.nextAction}`}</Text> : null}
        <Text style={estilos.suave}>
          {[
            ROTULO_SITUACAO_TAREFA[t.status],
            ...(t.priority === "medium" ? [] : [`Prioridade ${ROTULO_PRIORIDADE[t.priority].toLowerCase()}`]),
            ...(t.resumeAt ? [`Retomar ${descreverHorario(t.resumeAt, usuario.timezone)}`] : []),
            ...(t.dueDate && t.status !== "done" ? [textoPrazo(t.dueDate, hoje, somarDias(hoje, 1))] : []),
          ].join(" · ")}
        </Text>
      </Pressable>
      {t.status === "done" ? null : (
        <Botao
          titulo="Concluir"
          dica={`Marca a tarefa ${t.title} como concluída`}
          variante="secundaria"
          desabilitado={ocupado}
          onPress={() => void executar(() => chamar(`/tasks/${t.id}/complete`, { method: "POST" }))}
        />
      )}
    </View>
  );

  return (
    <Tela>
      <Titulo>{projeto?.title ?? "Projeto"}</Titulo>
      {ajuda ? <CartaoAjuda /> : null}
      {erro ? (
        <>
          <Mensagem tipo="erro">{erro}</Mensagem>
          <Botao titulo="Tentar de novo" variante="secundaria" onPress={() => void buscar()} />
          <Botao titulo="Ir para Projetos" variante="texto" onPress={() => router.replace("/projetos")} />
        </>
      ) : null}
      {!projeto ? (
        erro ? null : <Carregando />
      ) : (
        <>
          <Paragrafo suave>{projeto.isPrimary ? "Este é o seu projeto principal: aparece na tela Hoje." : ROTULO_SITUACAO_PROJETO[projeto.status]}</Paragrafo>
          {!projeto.isPrimary && projeto.status === "active" ? (
            <Botao titulo="Tornar projeto principal" variante="secundaria" desabilitado={ocupado} onPress={() => void alterar({ isPrimary: true })} />
          ) : null}

          <Text accessibilityRole="header" style={estilos.secao}>Tarefas</Text>
          {abertas.length === 0 ? (
            <Paragrafo>{feitas.length > 0 ? "Nenhuma tarefa em aberto." : "Ainda sem tarefas. Qual seria um primeiro passo?"}</Paragrafo>
          ) : (
            abertas.map(cartao)
          )}

          <View style={estilos.espaco} />
          <Campo
            rotulo="Nova tarefa"
            value={nova.titulo}
            onChangeText={(titulo) => setNova((n) => ({ ...n, titulo }))}
            maxLength={MAX_TITULO}
            placeholder="Ex.: Estudar a lição 3"
            erro={erroNova}
          />
          <Campo
            rotulo="Próxima ação (opcional)"
            value={nova.passo}
            onChangeText={(passo) => setNova((n) => ({ ...n, passo }))}
            maxLength={MAX_PROXIMA_ACAO}
            placeholder="Ex.: abrir o livro"
          />
          <Botao titulo="Adicionar tarefa" carregando={ocupado} onPress={() => void adicionar()} />

          {feitas.length > 0 ? (
            <Botao titulo={verFeitas ? "Esconder concluídas" : `Ver concluídas (${feitas.length})`} variante="texto" onPress={() => setVerFeitas(!verFeitas)} />
          ) : null}
          {verFeitas ? feitas.map(cartao) : null}

          {editando ? (
            <>
              <Text accessibilityRole="header" style={estilos.secao}>Editar projeto</Text>
              <Campo rotulo="Nome do projeto" value={nome} onChangeText={setNome} maxLength={MAX_TITULO} erro={nome.trim() ? undefined : "Escreva o nome do projeto."} />
              <Botao titulo="Salvar nome" desabilitado={ocupado || !nome.trim() || nome.trim() === projeto.title} onPress={() => void alterar({ title: nome })} />
              <Opcoes
                rotulo="Situação"
                opcoes={SITUACOES_PROJETO.map((s) => ({ valor: s, rotulo: ROTULO_SITUACAO_PROJETO[s] }))}
                valor={projeto.status}
                onMudar={(status) => {
                  if (!ocupado && status !== projeto.status) void alterar({ status });
                }}
              />
              {confirmar ? (
                <>
                  <Paragrafo>O projeto e todas as tarefas dele serão apagados de vez e não poderão ser recuperados. Confirma?</Paragrafo>
                  <Botao titulo="Sim, excluir este projeto" variante="secundaria" carregando={ocupado} onPress={() => void excluir()} />
                  <Botao titulo="Não, manter" variante="texto" onPress={() => setConfirmar(false)} />
                </>
              ) : (
                <Botao titulo="Excluir projeto" variante="texto" onPress={() => setConfirmar(true)} />
              )}
              <Botao
                titulo="Fechar edição"
                variante="texto"
                onPress={() => {
                  setEditando(false);
                  setConfirmar(false);
                }}
              />
            </>
          ) : (
            <Botao
              titulo="Editar projeto"
              variante="secundaria"
              onPress={() => {
                setNome(projeto.title);
                setEditando(true);
              }}
            />
          )}
        </>
      )}
    </Tela>
  );
}

const estilos = StyleSheet.create({
  secao: { fontSize: fonte.grande, fontWeight: "700", color: cores.texto, marginTop: espaco.md, marginBottom: espaco.sm },
  cartao: { backgroundColor: cores.superficie, borderRadius: 12, padding: espaco.md, marginBottom: espaco.sm, borderWidth: 1, borderColor: cores.borda },
  espaco: { height: espaco.md },
  toque: { minHeight: 48, justifyContent: "center" },
  nome: { fontSize: fonte.normal, fontWeight: "700", color: cores.texto },
  passo: { fontSize: fonte.normal, color: cores.texto, marginTop: espaco.xs },
  suave: { fontSize: fonte.pequena, color: cores.textoSuave, marginTop: espaco.xs },
});
