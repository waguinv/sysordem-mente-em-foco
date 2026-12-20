import { codigoCompleto, informacoesSuporte, telaDoEndereco } from "@mef/shared";
import * as Clipboard from "expo-clipboard";
import { usePathname } from "expo-router";
import { useEffect, useState } from "react";
import { Platform, Pressable, StyleSheet, Text } from "react-native";

import { VERSAO_APP } from "../lib/config";
import { ALVO_TOQUE, cores, fonte } from "../theme";

/** Selo "Tela MEF-SUP-01 · v0.1.0" no rodapé. O toque copia as informações técnicas para o suporte. */
export function SeloTela() {
  const tela = telaDoEndereco(usePathname());
  const codigo = tela ? codigoCompleto(tela) : "—";
  const [aviso, setAviso] = useState<string | null>(null);

  useEffect(() => {
    if (!aviso) return;
    const t = setTimeout(() => setAviso(null), 5000);
    return () => clearTimeout(t);
  }, [aviso]);

  async function copiar() {
    const texto = informacoesSuporte({ tela, versao: VERSAO_APP, plataforma: Platform.OS, quando: new Date() });
    try {
      await Clipboard.setStringAsync(texto);
      setAviso("Informações copiadas. Cole na conversa com o suporte.");
    } catch {
      setAviso(`Não foi possível copiar. Informe ao suporte o código ${codigo}.`);
    }
  }

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`Tela ${codigo}, versão ${VERSAO_APP}. Toque para copiar as informações para o suporte.`}
      onPress={() => void copiar()}
      style={estilos.selo}
      testID="selo-tela"
    >
      <Text style={estilos.texto}>{aviso ?? `Tela ${codigo} · v${VERSAO_APP}`}</Text>
    </Pressable>
  );
}

const estilos = StyleSheet.create({
  selo: { minHeight: ALVO_TOQUE, alignItems: "center", justifyContent: "center", paddingHorizontal: 12 },
  texto: { color: cores.textoSuave, fontSize: fonte.pequena, textAlign: "center" },
});
