import type { ReactNode } from "react";
import { ActivityIndicator, Pressable, StyleSheet, Text, TextInput, type TextInputProps, View } from "react-native";

import { ALVO_TOQUE, cores, espaco, fonte } from "../theme";

type Variante = "primaria" | "secundaria" | "ajuda" | "texto";

export function Botao({
  titulo,
  onPress,
  variante = "primaria",
  carregando = false,
  desabilitado = false,
  dica,
}: {
  titulo: string;
  onPress: () => void;
  variante?: Variante;
  carregando?: boolean;
  desabilitado?: boolean;
  dica?: string;
}) {
  const inativo = desabilitado || carregando;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={titulo}
      accessibilityHint={dica}
      accessibilityState={{ disabled: inativo, busy: carregando }}
      disabled={inativo}
      onPress={onPress}
      style={({ pressed }) => [estilos.botao, estilos[variante], inativo && estilos.inativo, pressed && estilos.pressionado]}
    >
      {carregando ? (
        <ActivityIndicator color={variante === "secundaria" || variante === "texto" ? cores.primaria : cores.primariaTexto} />
      ) : (
        <Text style={[estilos.botaoTexto, estilosTexto[variante]]}>{titulo}</Text>
      )}
    </Pressable>
  );
}

export function Titulo({ children }: { children: ReactNode }) {
  return (
    <Text accessibilityRole="header" style={estilos.titulo}>
      {children}
    </Text>
  );
}

export function Paragrafo({ children, suave = false }: { children: ReactNode; suave?: boolean }) {
  return <Text style={[estilos.paragrafo, suave && { color: cores.textoSuave }]}>{children}</Text>;
}

export function Campo({ rotulo, erro, ...props }: TextInputProps & { rotulo: string; erro?: string }) {
  return (
    <View style={estilos.campo}>
      <Text style={estilos.rotulo}>{rotulo}</Text>
      <TextInput
        accessibilityLabel={rotulo}
        placeholderTextColor={cores.textoSuave}
        style={[estilos.entrada, erro && estilos.entradaErro, props.multiline && estilos.entradaMultilinha]}
        {...props}
      />
      {erro ? (
        <Text accessibilityLiveRegion="polite" style={estilos.erroCampo}>
          {erro}
        </Text>
      ) : null}
    </View>
  );
}

export function Caixa({ marcado, onAlternar, children }: { marcado: boolean; onAlternar: () => void; children: ReactNode }) {
  return (
    <Pressable
      accessibilityRole="checkbox"
      accessibilityState={{ checked: marcado }}
      onPress={onAlternar}
      style={estilos.caixaLinha}
    >
      <View style={[estilos.caixa, marcado && estilos.caixaMarcada]}>{marcado ? <Text style={estilos.caixaV}>✓</Text> : null}</View>
      <Text style={estilos.caixaTexto}>{children}</Text>
    </Pressable>
  );
}

export function Mensagem({ tipo, children }: { tipo: "erro" | "aviso" | "sucesso"; children: ReactNode }) {
  const cor = { erro: [cores.erroFundo, cores.erroTexto], aviso: [cores.avisoFundo, cores.avisoTexto], sucesso: [cores.sucessoFundo, cores.sucessoTexto] }[tipo];
  return (
    <View accessibilityLiveRegion="polite" accessibilityRole={tipo === "erro" ? "alert" : undefined} style={[estilos.mensagem, { backgroundColor: cor[0] }]}>
      <Text style={[estilos.mensagemTexto, { color: cor[1] }]}>{children}</Text>
    </View>
  );
}

export function Carregando({ texto = "Carregando…" }: { texto?: string }) {
  return (
    <View style={estilos.carregando} accessibilityLabel={texto}>
      <ActivityIndicator color={cores.primaria} size="large" />
      <Text style={estilos.paragrafo}>{texto}</Text>
    </View>
  );
}

const estilos = StyleSheet.create({
  botao: {
    minHeight: ALVO_TOQUE + 4,
    borderRadius: 12,
    paddingHorizontal: espaco.lg,
    alignItems: "center",
    justifyContent: "center",
    marginVertical: espaco.xs,
  },
  primaria: { backgroundColor: cores.primaria },
  secundaria: { backgroundColor: cores.superficie, borderWidth: 2, borderColor: cores.primaria },
  ajuda: { backgroundColor: cores.ajuda },
  texto: { backgroundColor: "transparent" },
  inativo: { opacity: 0.55 },
  pressionado: { opacity: 0.85 },
  botaoTexto: { fontSize: fonte.normal, fontWeight: "600", textAlign: "center" },
  titulo: { fontSize: fonte.titulo, fontWeight: "700", color: cores.texto, marginBottom: espaco.md },
  paragrafo: { fontSize: fonte.normal, lineHeight: 25, color: cores.texto, marginBottom: espaco.md },
  campo: { marginBottom: espaco.md },
  rotulo: { fontSize: fonte.normal, fontWeight: "600", color: cores.texto, marginBottom: espaco.xs },
  entrada: {
    minHeight: ALVO_TOQUE,
    borderWidth: 1.5,
    borderColor: cores.borda,
    borderRadius: 10,
    backgroundColor: cores.superficie,
    paddingHorizontal: espaco.md,
    fontSize: fonte.normal,
    color: cores.texto,
  },
  entradaMultilinha: { minHeight: 120, paddingTop: espaco.sm, textAlignVertical: "top" },
  entradaErro: { borderColor: cores.erroTexto },
  erroCampo: { color: cores.erroTexto, fontSize: fonte.pequena, marginTop: espaco.xs },
  caixaLinha: { flexDirection: "row", alignItems: "center", minHeight: ALVO_TOQUE, marginBottom: espaco.sm },
  caixa: {
    width: 28,
    height: 28,
    borderRadius: 6,
    borderWidth: 2,
    borderColor: cores.primaria,
    alignItems: "center",
    justifyContent: "center",
    marginRight: espaco.md,
    backgroundColor: cores.superficie,
  },
  caixaMarcada: { backgroundColor: cores.primaria },
  caixaV: { color: cores.primariaTexto, fontWeight: "700", fontSize: 18 },
  caixaTexto: { flex: 1, fontSize: fonte.normal, color: cores.texto, lineHeight: 23 },
  mensagem: { borderRadius: 10, padding: espaco.md, marginBottom: espaco.md },
  mensagemTexto: { fontSize: fonte.normal, lineHeight: 23 },
  carregando: { alignItems: "center", justifyContent: "center", padding: espaco.xl, gap: espaco.md },
});

const estilosTexto = StyleSheet.create({
  primaria: { color: cores.primariaTexto },
  secundaria: { color: cores.primaria },
  ajuda: { color: cores.ajudaTexto },
  texto: { color: cores.primaria, textDecorationLine: "underline" },
});
