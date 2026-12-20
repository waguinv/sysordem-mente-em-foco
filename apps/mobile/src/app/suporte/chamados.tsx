import { ROTULO_SITUACAO, type ChamadoResposta } from "@mef/shared";
import { Redirect, router } from "expo-router";
import { useCallback, useEffect, useState } from "react";
import { StyleSheet, Text, View } from "react-native";

import { Tela } from "../../components/tela";
import { Botao, Carregando, Mensagem, Paragrafo, Titulo } from "../../components/ui";
import { mensagemDeErro } from "../../lib/api";
import { useAuth } from "../../lib/auth";
import { cores, espaco, fonte } from "../../theme";

/** MEF-SUP-02 — Meus chamados, com situação e resposta do suporte. */
export default function MeusChamados() {
  const { carregando, usuario, chamar } = useAuth();
  const [lista, setLista] = useState<ChamadoResposta[] | null>(null);
  const [erro, setErro] = useState<string | null>(null);

  const buscar = useCallback(
    () =>
      chamar<ChamadoResposta[]>("/support/tickets").then(
        (l) => {
          setErro(null);
          setLista(l);
        },
        (e: unknown) => setErro(mensagemDeErro(e)),
      ),
    [chamar],
  );

  function carregar() {
    setErro(null);
    setLista(null);
    void buscar();
  }

  useEffect(() => {
    if (usuario) void buscar();
  }, [usuario, buscar]);

  if (carregando) return <Carregando />;
  if (!usuario) return <Redirect href="/entrar" />;

  return (
    <Tela>
      <Titulo>Meus chamados</Titulo>
      {erro ? (
        <>
          <Mensagem tipo="erro">{erro}</Mensagem>
          <Botao titulo="Tentar de novo" variante="secundaria" onPress={carregar} />
        </>
      ) : lista === null ? (
        <Carregando texto="Buscando seus chamados…" />
      ) : lista.length === 0 ? (
        <>
          <Paragrafo>Você ainda não abriu nenhum chamado.</Paragrafo>
          <Botao titulo="Preciso de ajuda com o app" onPress={() => router.push("/suporte")} />
        </>
      ) : (
        lista.map((c) => (
          <View key={c.id} style={estilos.cartao} accessible accessibilityLabel={`Protocolo ${c.protocol}, ${ROTULO_SITUACAO[c.status]}`}>
            <Text style={estilos.protocolo}>{`Protocolo ${c.protocol}`}</Text>
            <Text style={estilos.situacao}>{ROTULO_SITUACAO[c.status]}</Text>
            <Text style={estilos.data}>{`Aberto em ${new Date(c.createdAt).toLocaleDateString("pt-BR")}`}</Text>
            {c.lastReply ? <Text style={estilos.resposta}>{`Resposta do suporte: ${c.lastReply}`}</Text> : null}
          </View>
        ))
      )}
    </Tela>
  );
}

const estilos = StyleSheet.create({
  cartao: { backgroundColor: cores.superficie, borderRadius: 12, padding: espaco.md, marginBottom: espaco.md, borderWidth: 1, borderColor: cores.borda },
  protocolo: { fontSize: fonte.normal, fontWeight: "700", color: cores.texto },
  situacao: { fontSize: fonte.normal, color: cores.primaria, marginTop: espaco.xs },
  data: { fontSize: fonte.pequena, color: cores.textoSuave, marginTop: espaco.xs },
  resposta: { fontSize: fonte.normal, color: cores.texto, marginTop: espaco.sm, lineHeight: 23 },
});
