import {
  formatarData,
  lerDataBr,
  MAX_PROXIMA_ACAO,
  MAX_TITULO,
  PRIORIDADES,
  ROTULO_PRIORIDADE,
  ROTULO_SITUACAO_TAREFA,
  SITUACOES_TAREFA,
  type EditarTarefaEntrada,
  type TarefaResposta,
  type TarefaSalvaResposta,
} from "@mef/shared";
import { Redirect, router, useFocusEffect, useLocalSearchParams } from "expo-router";
import { useCallback, useState } from "react";

import { CartaoAjuda } from "../../../components/cartao-ajuda";
import { Obstaculos } from "../../../components/obstaculos";
import { Tela } from "../../../components/tela";
import { Botao, Campo, Carregando, Mensagem, Opcoes, Paragrafo, Titulo } from "../../../components/ui";
import { mensagemDeErro } from "../../../lib/api";
import { useAuth } from "../../../lib/auth";

/** MEF-PRO-03 — Tarefa: próxima ação, situação, prioridade, prazo e exclusão. */
export default function DetalheTarefa() {
  const { carregando, usuario, chamar } = useAuth();
  const { id = "" } = useLocalSearchParams<{ id: string }>();
  const [tarefa, setTarefa] = useState<TarefaResposta | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const [resultado, setResultado] = useState<TarefaSalvaResposta | null>(null);
  const [confirmar, setConfirmar] = useState(false);
  const [excluindo, setExcluindo] = useState(false);
  const caminho = `/tasks/${encodeURIComponent(id)}`;

  const buscar = useCallback(
    () =>
      chamar<TarefaResposta>(caminho).then(
        (t) => {
          setErro(null);
          setTarefa(t);
        },
        (e: unknown) => setErro(mensagemDeErro(e)),
      ),
    [chamar, caminho],
  );

  const logado = usuario !== null;
  useFocusEffect(
    useCallback(() => {
      if (logado) void buscar();
    }, [logado, buscar]),
  );

  if (carregando) return <Carregando />;
  if (!usuario) return <Redirect href="/entrar" />;

  async function salvar(dados: EditarTarefaEntrada) {
    setResultado(null);
    const r = await chamar<TarefaSalvaResposta>(caminho, { method: "PATCH", body: dados });
    setErro(null);
    setResultado(r);
    setTarefa(r.task);
  }

  async function excluir(projeto: string) {
    setExcluindo(true);
    try {
      await chamar(caminho, { method: "DELETE" });
      if (router.canGoBack()) router.back();
      else router.replace(`/projetos/${projeto}`);
    } catch (e) {
      setErro(mensagemDeErro(e));
      setExcluindo(false);
    }
  }

  return (
    <Tela>
      <Titulo>Tarefa</Titulo>
      {erro ? (
        <>
          <Mensagem tipo="erro">{erro}</Mensagem>
          <Botao titulo="Tentar de novo" variante="secundaria" onPress={() => void buscar()} />
          <Botao titulo="Ir para Projetos" variante="texto" onPress={() => router.replace("/projetos")} />
        </>
      ) : null}
      {!tarefa ? (
        erro ? null : <Carregando />
      ) : (
        <>
          {resultado?.supportPrompt ? <CartaoAjuda /> : null}
          <Formulario key={tarefa.updatedAt} tarefa={tarefa} onSalvar={salvar} />
          {resultado ? (
            <>
              <Mensagem tipo="sucesso">Alterações salvas.</Mensagem>
              <Botao titulo="Ver o projeto" variante="secundaria" onPress={() => router.dismissTo(`/projetos/${tarefa.projectId}`)} />
            </>
          ) : null}
          {tarefa.status === "done" ? null : (
            <Botao titulo={tarefa.status === "blocked" ? "Combinar a retomada" : "Travei nesta tarefa"} variante="secundaria" onPress={() => router.push(`/retomada/${tarefa.id}`)} />
          )}
          <Obstaculos key={`obstaculos-${tarefa.updatedAt}`} tarefaId={tarefa.id} fuso={usuario.timezone} />
          {confirmar ? (
            <>
              <Paragrafo>Esta tarefa será apagada de vez e não poderá ser recuperada. Confirma?</Paragrafo>
              <Botao titulo="Sim, excluir esta tarefa" variante="secundaria" carregando={excluindo} onPress={() => void excluir(tarefa.projectId)} />
              <Botao titulo="Não, manter" variante="texto" onPress={() => setConfirmar(false)} />
            </>
          ) : (
            <Botao titulo="Excluir tarefa" variante="texto" onPress={() => setConfirmar(true)} />
          )}
        </>
      )}
    </Tela>
  );
}

function Formulario({ tarefa, onSalvar }: { tarefa: TarefaResposta; onSalvar: (d: EditarTarefaEntrada) => Promise<void> }) {
  const [titulo, setTitulo] = useState(tarefa.title);
  const [passo, setPasso] = useState(tarefa.nextAction ?? "");
  const [situacao, setSituacao] = useState(tarefa.status);
  const [prioridade, setPrioridade] = useState(tarefa.priority);
  const [prazo, setPrazo] = useState(tarefa.dueDate ? formatarData(tarefa.dueDate) : "");
  const [erros, setErros] = useState<{ titulo?: string; prazo?: string; geral?: string }>({});
  const [salvando, setSalvando] = useState(false);

  async function salvar() {
    const dueDate = prazo.trim() ? lerDataBr(prazo) : null;
    const e = {
      titulo: titulo.trim() ? undefined : "Escreva o nome da tarefa.",
      prazo: prazo.trim() && !dueDate ? "Use dia/mês/ano, por exemplo 31/12/2026." : undefined,
    };
    setErros(e);
    if (e.titulo || e.prazo) return;
    setSalvando(true);
    try {
      await onSalvar({ title: titulo, nextAction: passo.trim() || null, status: situacao, priority: prioridade, dueDate });
    } catch (falha) {
      setErros({ geral: mensagemDeErro(falha) });
    } finally {
      setSalvando(false);
    }
  }

  return (
    <>
      <Campo rotulo="Nome da tarefa" value={titulo} onChangeText={setTitulo} maxLength={MAX_TITULO} erro={erros.titulo} />
      <Campo
        rotulo="Próxima ação (opcional)"
        value={passo}
        onChangeText={setPasso}
        maxLength={MAX_PROXIMA_ACAO}
        placeholder="Ex.: abrir o livro"
      />
      <Opcoes
        rotulo="Situação"
        opcoes={SITUACOES_TAREFA.map((s) => ({ valor: s, rotulo: ROTULO_SITUACAO_TAREFA[s] }))}
        valor={situacao}
        onMudar={setSituacao}
      />
      <Opcoes
        rotulo="Prioridade"
        opcoes={PRIORIDADES.map((p) => ({ valor: p, rotulo: ROTULO_PRIORIDADE[p] }))}
        valor={prioridade}
        onMudar={setPrioridade}
      />
      <Campo rotulo="Prazo (opcional)" value={prazo} onChangeText={setPrazo} placeholder="dia/mês/ano" maxLength={10} erro={erros.prazo} />
      {erros.geral ? <Mensagem tipo="erro">{erros.geral}</Mensagem> : null}
      <Botao titulo="Salvar tarefa" carregando={salvando} onPress={() => void salvar()} />
    </>
  );
}
