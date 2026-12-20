import { router } from "expo-router";
import type { ReactNode } from "react";
import { KeyboardAvoidingView, Platform, ScrollView, StyleSheet, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

import { cores, espaco, LARGURA_MAXIMA } from "../theme";
import { AvisoVersao } from "./aviso-versao";
import { SeloTela } from "./selo";
import { Botao } from "./ui";

/**
 * Moldura de toda tela: área segura, rolagem, largura confortável, atalho para "Ajuda agora"
 * e selo de suporte no rodapé. Toda tela tem saída (botão Voltar quando não é a inicial).
 */
export function Tela({ children, voltar = true, ajuda = true }: { children: ReactNode; voltar?: boolean; ajuda?: boolean }) {
  return (
    <SafeAreaView style={estilos.raiz} edges={["top", "bottom"]}>
      <KeyboardAvoidingView style={estilos.raiz} behavior={Platform.OS === "ios" ? "padding" : undefined}>
        <ScrollView contentContainerStyle={estilos.rolagem} keyboardShouldPersistTaps="handled">
          <View style={estilos.conteudo}>
            <AvisoVersao />
            {voltar ? (
              <View style={estilos.topo}>
                <Botao
                  titulo="‹ Voltar"
                  variante="texto"
                  onPress={() => (router.canGoBack() ? router.back() : router.replace("/"))}
                />
              </View>
            ) : null}
            {children}
            {ajuda ? (
              <View style={estilos.ajuda}>
                <Botao titulo="Precisa de ajuda agora?" variante="ajuda" onPress={() => router.push("/ajuda-agora")} />
              </View>
            ) : null}
          </View>
        </ScrollView>
        <SeloTela />
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const estilos = StyleSheet.create({
  raiz: { flex: 1, backgroundColor: cores.fundo },
  rolagem: { flexGrow: 1, padding: espaco.lg },
  conteudo: { width: "100%", maxWidth: LARGURA_MAXIMA, alignSelf: "center" },
  topo: { alignItems: "flex-start", marginBottom: espaco.sm, marginLeft: -espaco.lg },
  ajuda: { marginTop: espaco.xl },
});
