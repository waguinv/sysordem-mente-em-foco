import { CONTATOS_AJUDA, TEXTO_AJUDA } from "@mef/shared";
import { Linking, StyleSheet, Text, View } from "react-native";

import { Tela } from "../components/tela";
import { Botao, Paragrafo, Titulo } from "../components/ui";
import { cores, espaco, fonte } from "../theme";

/**
 * MEF-AJU-01 — Ajuda agora. Conteúdo embutido no app: funciona sem internet e sem login.
 * Os botões só abrem o discador do celular; o app nunca liga nem avisa ninguém sozinho.
 * RASCUNHO até revisão por profissional de saúde mental (docs/PROTOCOLO_DE_RISCO.md).
 */
export default function AjudaAgora() {
  return (
    <Tela ajuda={false}>
      <Titulo>{TEXTO_AJUDA.titulo}</Titulo>
      <Paragrafo>{TEXTO_AJUDA.abertura}</Paragrafo>
      {CONTATOS_AJUDA.map((c) => (
        <View key={c.telefone} style={estilos.cartao}>
          <Text accessibilityRole="header" style={estilos.cartaoTitulo}>
            {c.titulo}
          </Text>
          <Text style={estilos.cartaoTexto}>{c.descricao}</Text>
          <Botao titulo={c.rotuloBotao} variante="ajuda" onPress={() => void Linking.openURL(`tel:${c.telefone}`)} />
        </View>
      ))}
      <Paragrafo>{TEXTO_AJUDA.acompanhamento}</Paragrafo>
      <Paragrafo>{TEXTO_AJUDA.confianca}</Paragrafo>
      <Paragrafo suave>{TEXTO_AJUDA.limite}</Paragrafo>
    </Tela>
  );
}

const estilos = StyleSheet.create({
  cartao: { backgroundColor: cores.superficie, borderRadius: 12, padding: espaco.md, marginBottom: espaco.md, borderWidth: 1, borderColor: cores.borda },
  cartaoTitulo: { fontSize: fonte.grande, fontWeight: "700", color: cores.texto, marginBottom: espaco.xs },
  cartaoTexto: { fontSize: fonte.normal, lineHeight: 24, color: cores.texto, marginBottom: espaco.sm },
});
