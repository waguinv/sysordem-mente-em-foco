import { TEXTO_CARTAO_AJUDA } from "@mef/shared";
import { router } from "expo-router";
import { StyleSheet, Text, View } from "react-native";

import { cores, espaco, fonte } from "../theme";
import { Botao } from "./ui";

/** Cartão discreto do protocolo de risco: só oferece a tela de ajuda; não bloqueia nada nem avisa ninguém. */
export function CartaoAjuda() {
  return (
    <View style={estilos.cartao} accessibilityRole="summary" testID="cartao-ajuda">
      <Text style={estilos.texto}>{TEXTO_CARTAO_AJUDA}</Text>
      <Botao titulo="Ver opções de ajuda" variante="ajuda" onPress={() => router.push("/ajuda-agora")} />
    </View>
  );
}

const estilos = StyleSheet.create({
  cartao: { backgroundColor: cores.superficie, borderRadius: 12, borderWidth: 1.5, borderColor: cores.ajuda, padding: espaco.md, marginBottom: espaco.md },
  texto: { fontSize: fonte.normal, color: cores.texto, lineHeight: 23, marginBottom: espaco.sm },
});
