import {
  CATEGORIAS_OBSTACULO,
  descreverHorario,
  EXEMPLO_PASSO,
  horarioDaOpcao,
  MAX_DESCRICAO_OBSTACULO,
  MAX_PROXIMA_ACAO,
  OPCOES_RETOMADA,
  ROTULO_OBSTACULO,
  ROTULO_RETOMADA,
  VERSAO_REGISTROS_BEM_ESTAR,
  type CategoriaObstaculo,
  type ConsentimentoResposta,
  type OpcaoRetomada,
  type TarefaResposta,
  type TarefaSalvaResposta,
} from "@mef/shared";
import * as Crypto from "expo-crypto";
import { Redirect, router, useLocalSearchParams } from "expo-router";
import { useCallback, useEffect, useState } from "react";

import { CartaoAjuda } from "../../components/cartao-ajuda";
import { Tela } from "../../components/tela";
import { Botao, Campo, Carregando, Mensagem, Opcoes, Paragrafo, Titulo } from "../../components/ui";
import { mensagemDeErro } from "../../lib/api";
import { useAuth } from "../../lib/auth";

/** MEF-RET-01 — Retomada em três passos: o que travou, um passo pequeno e quando voltar. */
export default function Retomada() {
  const { carregando, usuario, chamar } = useAuth();
  const { id = "" } = useLocalSearchParams<{ id: string }>();
  const [tarefa, setTarefa] = useState<TarefaResposta | null>(null);
  const [consentiu, setConsentiu] = useState(true);
  const [erro, setErro] = useState<string | null>(null);
  const [passo, setPasso] = useState<1 | 2 | 3>(1);
  const [motivo, setMotivo] = useState<CategoriaObstaculo | null>(null);
  const [descricao, setDescricao] = useState("");
  const [acao, setAcao] = useState("");
  const [quando, setQuando] = useState<OpcaoRetomada | null>(null);
  const [falta, setFalta] = useState<string | undefined>(undefined);
  const [salvando, setSalvando] = useState(false);
  const [salvo, setSalvo] = useState<TarefaSalvaResposta | null>(null);
  // o mesmo id é usado se a pessoa tentar de novo depois de uma falha: não duplica
  const [idNovo] = useState(() => Crypto.randomUUID());
  const caminho = `/tasks/${encodeURIComponent(id)}`;

  const buscar = useCallback(
    () =>
      Promise.all([chamar<TarefaResposta>(caminho), chamar<ConsentimentoResposta[]>("/me/consents")]).then(
        ([t, c]) => {
          setErro(null);
          setConsentiu(c.some((x) => x.purpose === "wellbeing_records" && x.version === VERSAO_REGISTROS_BEM_ESTAR));
          setTarefa(t);
        },
        (e: unknown) => setErro(mensagemDeErro(e)),
      ),
    [chamar, caminho],
  );

  useEffect(() => {
    if (usuario) void buscar();
  }, [usuario, buscar]);

  if (carregando) return <Carregando />;
  if (!usuario) return <Redirect href="/entrar" />;
  if (!consentiu) return <Redirect href={`/consentimentos?depois=/retomada/${id}`} />;

  function avancar() {
    const problema = passo === 1 ? (motivo ? undefined : "Escolha o que travou.") : acao.trim() ? undefined : "Escreva um passo pequeno.";
    setFalta(problema);
    if (!problema) setPasso(passo === 1 ? 2 : 3);
  }

  async function salvar() {
    if (!quando) {
      setFalta("Escolha quando quer voltar.");
      return;
    }
    setFalta(undefined);
    setErro(null);
    setSalvando(true);
    try {
      const body = { id: idNovo, category: motivo, description: descricao.trim() || null, nextStep: acao, resumeAt: horarioDaOpcao(quando) };
      setSalvo(await chamar<TarefaSalvaResposta>(`${caminho}/obstacles`, { method: "POST", body }));
    } catch (e) {
      setErro(mensagemDeErro(e));
    } finally {
      setSalvando(false);
    }
  }

  return (
    <Tela>
      <Titulo>Retomada</Titulo>
      {erro ? (
        <>
          <Mensagem tipo="erro">{erro}</Mensagem>
          {tarefa ? null : <Botao titulo="Tentar de novo" variante="secundaria" onPress={() => void buscar()} />}
          {tarefa ? null : <Botao titulo="Ir para Projetos" variante="texto" onPress={() => router.replace("/projetos")} />}
        </>
      ) : null}
      {!tarefa ? (
        erro ? null : <Carregando />
      ) : salvo ? (
        <>
          <Mensagem tipo="sucesso">
            {salvo.task.resumeAt ? `Combinado: voltar ${descreverHorario(salvo.task.resumeAt, usuario.timezone)}.` : "Combinado. Volte quando fizer sentido para você."}
          </Mensagem>
          <Paragrafo>{`Primeiro passo: ${salvo.task.nextAction ?? ""}`}</Paragrafo>
          {salvo.task.resumeAt ? <Paragrafo suave>A tela Hoje mostra a tarefa nesse horário. O app ainda não envia notificação.</Paragrafo> : null}
          {salvo.supportPrompt ? <CartaoAjuda /> : null}
          <Botao titulo="Ir para Hoje" onPress={() => router.dismissTo("/hoje")} />
          <Botao titulo="Ver o projeto" variante="secundaria" onPress={() => router.dismissTo(`/projetos/${salvo.task.projectId}`)} />
        </>
      ) : (
        <>
          <Paragrafo suave>{`${tarefa.title} · passo ${passo} de 3`}</Paragrafo>
          {passo === 1 ? (
            <>
              <Paragrafo>Travar acontece. Vamos deixar a volta mais fácil.</Paragrafo>
              <Opcoes
                rotulo="O que travou?"
                opcoes={CATEGORIAS_OBSTACULO.map((c) => ({ valor: c, rotulo: ROTULO_OBSTACULO[c] }))}
                valor={motivo}
                onMudar={setMotivo}
                erro={falta}
              />
              <Campo
                rotulo="Quer contar mais? (opcional)"
                value={descricao}
                onChangeText={setDescricao}
                multiline
                maxLength={MAX_DESCRICAO_OBSTACULO}
              />
              <Paragrafo suave>O que você escrever fica guardado criptografado e só você vê.</Paragrafo>
            </>
          ) : passo === 2 ? (
            <>
              <Paragrafo>Qual é o menor passo para voltar? Algo que caiba em poucos minutos.</Paragrafo>
              <Campo
                rotulo="Primeiro passo"
                value={acao}
                onChangeText={setAcao}
                maxLength={MAX_PROXIMA_ACAO}
                placeholder={motivo ? `Ex.: ${EXEMPLO_PASSO[motivo]}` : undefined}
                erro={falta}
              />
            </>
          ) : (
            <Opcoes
              rotulo="Quando quer voltar?"
              opcoes={OPCOES_RETOMADA.map((o) => ({ valor: o, rotulo: ROTULO_RETOMADA[o] }))}
              valor={quando}
              onMudar={setQuando}
              erro={falta}
            />
          )}
          {passo === 3 ? <Botao titulo="Salvar retomada" carregando={salvando} onPress={() => void salvar()} /> : <Botao titulo="Continuar" onPress={avancar} />}
          {passo === 1 ? null : (
            <Botao
              titulo="Passo anterior"
              variante="texto"
              onPress={() => {
                setFalta(undefined);
                setPasso(passo === 3 ? 2 : 1);
              }}
            />
          )}
        </>
      )}
    </Tela>
  );
}
