import { codigoCompleto, informacoesSuporte, novoCodigoErro, TELA_ERRO, telaDoEndereco } from "@mef/shared";
import * as Clipboard from "expo-clipboard";
import * as Crypto from "expo-crypto";
import { type ErrorBoundaryProps, Stack, usePathname } from "expo-router";
import { StatusBar } from "expo-status-bar";
import { useState } from "react";
import { Platform, StyleSheet, View } from "react-native";
import { SafeAreaProvider, SafeAreaView } from "react-native-safe-area-context";

import { SincronizarFila } from "../components/sincronizar-fila";
import { Botao, Mensagem, Paragrafo, Titulo } from "../components/ui";
import { AuthProvider } from "../lib/auth";
import { VERSAO_APP } from "../lib/config";
import { configurarNotificacoes } from "../lib/notificacoes";
import { cores, espaco } from "../theme";

configurarNotificacoes();

export default function RootLayout() {
  return (
    <SafeAreaProvider>
      <AuthProvider>
        <StatusBar style="dark" />
        <SincronizarFila />
        <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: cores.fundo } }} />
      </AuthProvider>
    </SafeAreaProvider>
  );
}

/** Tela de erro inesperado (MEF-ERR-01): mostra o código da tela e um código curto do erro, sem detalhes internos. */
export function ErrorBoundary({ error, retry }: ErrorBoundaryProps) {
  const pathname = usePathname();
  const [codigo] = useState(() => novoCodigoErro((b) => Crypto.getRandomValues(b)));
  const [copiado, setCopiado] = useState(false);
  const tela = telaDoEndereco(pathname);
  // log só com códigos e o tipo do erro, nunca a mensagem (pode conter dados do usuário)
  console.error(`erro inesperado codigo=${codigo} tela=${tela ? codigoCompleto(tela) : "—"} tipo=${error.name}`);

  return (
    <SafeAreaView style={estilos.raiz}>
      <View style={estilos.caixa}>
        <Titulo>Algo deu errado</Titulo>
        <Paragrafo>Seus registros já salvos continuam guardados. Tente de novo.</Paragrafo>
        <Mensagem tipo="aviso">
          {`Tela ${tela ? codigoCompleto(tela) : codigoCompleto(TELA_ERRO)} · código do erro ${codigo}`}
        </Mensagem>
        <Botao titulo="Tentar de novo" onPress={() => void retry()} />
        <Botao
          titulo={copiado ? "Informações copiadas" : "Copiar informações para o suporte"}
          variante="secundaria"
          onPress={() =>
            void Clipboard.setStringAsync(
              informacoesSuporte({ tela, versao: VERSAO_APP, plataforma: Platform.OS, quando: new Date(), erro: codigo }),
            ).then(() => setCopiado(true))
          }
        />
      </View>
    </SafeAreaView>
  );
}

const estilos = StyleSheet.create({
  raiz: { flex: 1, backgroundColor: cores.fundo },
  caixa: { flex: 1, justifyContent: "center", padding: espaco.lg, maxWidth: 560, width: "100%", alignSelf: "center" },
});
