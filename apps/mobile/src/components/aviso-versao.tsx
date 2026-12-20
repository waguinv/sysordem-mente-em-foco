import { useEffect, useState } from "react";
import { StyleSheet, Text, View } from "react-native";

import {
  avisoDeVersaoLigado,
  buscarVersao,
  lerVista,
  marcarVista,
  situacaoVersao,
  versaoCarregada,
  type Versao,
} from "../lib/versao";
import { cores, espaco, fonte } from "../theme";
import { Botao } from "./ui";

const INTERVALO_MS = 5 * 60 * 1000;

/** Avisa que o app foi atualizado (e o que mudou) e oferece "Atualizar agora" quando sai versão nova. */
export function AvisoVersao() {
  const [carregada, setCarregada] = useState<Versao | null>(null);
  const [noServidor, setNoServidor] = useState<Versao | null>(null);
  const [vista, setVista] = useState(lerVista);

  useEffect(() => {
    if (!avisoDeVersaoLigado()) return;
    let ativo = true;
    void versaoCarregada().then((v) => {
      if (ativo) setCarregada(v);
    });
    const conferir = () =>
      void buscarVersao().then((v) => {
        if (ativo && v) setNoServidor(v);
      });
    const aoVoltar = () => {
      if (document.visibilityState === "visible") conferir();
    };
    const timer = setInterval(conferir, INTERVALO_MS);
    document.addEventListener("visibilitychange", aoVoltar);
    return () => {
      ativo = false;
      clearInterval(timer);
      document.removeEventListener("visibilitychange", aoVoltar);
    };
  }, []);

  const situacao = situacaoVersao(carregada, noServidor, vista);
  if (situacao === "nova" && noServidor) {
    return (
      <View style={estilos.caixa} accessibilityRole="alert">
        <Text style={estilos.titulo}>{`Nova versão disponível (${noServidor.versao}).`}</Text>
        <Text style={estilos.texto}>Termine o que está digitando e atualize.</Text>
        <Botao titulo="Atualizar agora" onPress={() => window.location.reload()} />
      </View>
    );
  }
  if (situacao === "atualizado" && carregada) {
    return (
      <View style={estilos.caixa} accessibilityRole="alert">
        <Text style={estilos.titulo}>{`App atualizado para a versão ${carregada.versao}.`}</Text>
        {carregada.mudancas.map((m) => (
          <Text key={m} style={estilos.texto}>{`• ${m}`}</Text>
        ))}
        <Botao
          titulo="Entendi"
          variante="secundaria"
          onPress={() => {
            marcarVista(carregada.commit);
            setVista(carregada.commit);
          }}
        />
      </View>
    );
  }
  return null;
}

const estilos = StyleSheet.create({
  caixa: { backgroundColor: cores.sucessoFundo, borderRadius: 12, padding: espaco.md, marginBottom: espaco.md },
  titulo: { fontSize: fonte.normal, fontWeight: "700", color: cores.sucessoTexto, marginBottom: espaco.xs },
  texto: { fontSize: fonte.normal, color: cores.sucessoTexto, lineHeight: 23 },
});
