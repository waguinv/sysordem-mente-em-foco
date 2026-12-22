import { MAX_TITULO, ROTULO_SITUACAO_PROJETO, type ProjetoResposta, type ProjetoSalvoResposta } from "@mef/shared";
import * as Crypto from "expo-crypto";
import { Redirect, router, useFocusEffect } from "expo-router";
import { useCallback, useState } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";

import { CartaoAjuda } from "../../components/cartao-ajuda";
import { Tela } from "../../components/tela";
import { Botao, Campo, Carregando, Mensagem, Paragrafo, Titulo } from "../../components/ui";
import { mensagemDeErro } from "../../lib/api";
import { useAuth } from "../../lib/auth";
import { passoDa } from "../../lib/projetos";
import { cores, espaco, fonte } from "../../theme";

/** MEF-PRO-01 — Projetos: lista (o principal primeiro) e criação. */
export default function Projetos() {
  const { carregando, usuario, chamar } = useAuth();
  const [lista, setLista] = useState<ProjetoResposta[] | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const [nome, setNome] = useState("");
  // o mesmo id é usado se a pessoa tentar de novo depois de uma falha: não duplica
  const [idNovo, setIdNovo] = useState(() => Crypto.randomUUID());
  const [erroNome, setErroNome] = useState<string | undefined>(undefined);
  const [criando, setCriando] = useState(false);
  const [ajuda, setAjuda] = useState(false);
  const logado = usuario !== null;

  const buscar = useCallback(
    () =>
      chamar<ProjetoResposta[]>("/projects").then(
        (l) => {
          setErro(null);
          setLista(l);
        },
        (e: unknown) => setErro(mensagemDeErro(e)),
      ),
    [chamar],
  );

  useFocusEffect(
    useCallback(() => {
      if (logado) void buscar();
    }, [logado, buscar]),
  );

  if (carregando) return <Carregando />;
  if (!usuario) return <Redirect href="/entrar" />;

  async function criar() {
    if (!nome.trim()) {
      setErroNome("Escreva o nome do projeto.");
      return;
    }
    setErroNome(undefined);
    setCriando(true);
    try {
      const r = await chamar<ProjetoSalvoResposta>("/projects", { method: "POST", body: { id: idNovo, title: nome } });
      setNome("");
      setIdNovo(Crypto.randomUUID());
      setAjuda(r.supportPrompt);
      if (r.supportPrompt) await buscar();
      else router.push(`/projetos/${r.project.id}`);
    } catch (e) {
      setErroNome(mensagemDeErro(e));
    } finally {
      setCriando(false);
    }
  }

  return (
    <Tela>
      <Titulo>Projetos</Titulo>
      {ajuda ? <CartaoAjuda /> : null}
      {erro ? (
        <>
          <Mensagem tipo="erro">{erro}</Mensagem>
          <Botao titulo="Tentar de novo" variante="secundaria" onPress={() => void buscar()} />
        </>
      ) : null}
      {lista === null ? (
        erro ? null : <Carregando texto="Buscando seus projetos…" />
      ) : (
        <>
          {lista.length === 0 ? (
            <Paragrafo>Você ainda não tem projetos. Comece com um só: pode ser um curso, uma arrumação ou um trabalho.</Paragrafo>
          ) : (
            lista.map((p) => (
              <Pressable
                key={p.id}
                accessibilityRole="button"
                accessibilityLabel={`${p.title}, ${p.isPrimary ? "projeto principal" : ROTULO_SITUACAO_PROJETO[p.status]}. Toque para abrir.`}
                onPress={() => router.push(`/projetos/${p.id}`)}
                style={({ pressed }) => [estilos.cartao, p.isPrimary && estilos.principal, pressed && { opacity: 0.85 }]}
              >
                <Text style={estilos.nome}>{p.title}</Text>
                <Text style={estilos.suave}>
                  {`${p.isPrimary ? "Principal" : ROTULO_SITUACAO_PROJETO[p.status]} · ${p.openTasks} em aberto · ${p.doneTasks} ${p.doneTasks === 1 ? "concluída" : "concluídas"}`}
                </Text>
                {p.status === "active" && p.nextTask ? <Text style={estilos.passo}>{`Próxima ação: ${passoDa(p.nextTask)}`}</Text> : null}
              </Pressable>
            ))
          )}
          <View style={estilos.espaco} />
          <Campo rotulo="Novo projeto" value={nome} onChangeText={setNome} maxLength={MAX_TITULO} placeholder="Ex.: Curso de inglês" erro={erroNome} />
          <Botao titulo="Criar projeto" carregando={criando} onPress={() => void criar()} />
        </>
      )}
    </Tela>
  );
}

const estilos = StyleSheet.create({
  espaco: { height: espaco.md },
  cartao: { backgroundColor: cores.superficie, borderRadius: 12, padding: espaco.md, marginBottom: espaco.sm, borderWidth: 1, borderColor: cores.borda },
  principal: { borderWidth: 2, borderColor: cores.primaria },
  nome: { fontSize: fonte.normal, fontWeight: "700", color: cores.texto },
  suave: { fontSize: fonte.pequena, color: cores.textoSuave, marginTop: espaco.xs },
  passo: { fontSize: fonte.normal, color: cores.texto, marginTop: espaco.sm },
});
