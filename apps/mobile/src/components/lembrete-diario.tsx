import { useFocusEffect } from "expo-router";
import { useCallback, useState } from "react";
import { Linking, StyleSheet, Text, View } from "react-native";

import { desligarLembrete, lerLembrete, ligarLembrete } from "../lib/lembrete";
import { DIAS_AGENDADOS, formatarHorario, lerHorario, type DiasLembrete, type Lembrete } from "../lib/lembrete-regras";
import { temNotificacoes, verPermissao } from "../lib/notificacoes";
import { cores, espaco, fonte } from "../theme";
import { Botao, Campo, Mensagem, Opcoes, Paragrafo } from "./ui";

const DIAS: readonly { valor: DiasLembrete; rotulo: string }[] = [
  { valor: "todos", rotulo: "Todos os dias" },
  { valor: "uteis", rotulo: "Segunda a sexta" },
];

/** Lembrete diário de check-in, dentro de Configurações (MEF-CFG-01). */
export function LembreteDiario({ dono }: { dono: string }) {
  const [ligado, setLigado] = useState<Lembrete | null>(null);
  const [horario, setHorario] = useState("20:00");
  const [dias, setDias] = useState<DiasLembrete>("todos");
  const [erroHorario, setErroHorario] = useState<string | undefined>(undefined);
  const [aviso, setAviso] = useState<{ tipo: "erro" | "sucesso"; texto: string } | null>(null);
  const [semPermissao, setSemPermissao] = useState(false);
  const [ocupado, setOcupado] = useState(false);

  // confere de novo ao voltar para a tela: a permissão pode ter mudado nos ajustes do aparelho
  useFocusEffect(
    useCallback(() => {
      let ativo = true;
      if (temNotificacoes) {
        Promise.all([lerLembrete(dono), verPermissao()]).then(
          ([l, p]) => {
            if (!ativo) return;
            setLigado(l);
            if (l) {
              setHorario(formatarHorario(l));
              setDias(l.dias);
            }
            setSemPermissao(l !== null && p !== "sim");
          },
          () => undefined,
        );
      }
      return () => {
        ativo = false;
      };
    }, [dono]),
  );

  async function salvar() {
    setAviso(null);
    const h = lerHorario(horario);
    if (!h) {
      setErroHorario("Informe um horário entre 00:00 e 23:59, como 20:30.");
      return;
    }
    setErroHorario(undefined);
    setOcupado(true);
    try {
      const novo: Lembrete = { ...h, dias };
      const permissao = await ligarLembrete(dono, novo);
      setSemPermissao(permissao !== "sim");
      if (permissao === "sim") {
        setLigado(novo);
        setHorario(formatarHorario(novo));
        setAviso({ tipo: "sucesso", texto: `Lembrete ligado para perto das ${formatarHorario(novo)}.` });
      }
    } catch {
      setAviso({ tipo: "erro", texto: "Não foi possível salvar o lembrete. Tente de novo." });
    } finally {
      setOcupado(false);
    }
  }

  async function desligar() {
    setOcupado(true);
    try {
      await desligarLembrete();
      setLigado(null);
      setSemPermissao(false);
      setAviso({ tipo: "sucesso", texto: "Lembrete desligado." });
    } catch {
      setAviso({ tipo: "erro", texto: "Não foi possível desligar o lembrete. Tente de novo." });
    } finally {
      setOcupado(false);
    }
  }

  return (
    <View style={estilos.cartao}>
      <Text accessibilityRole="header" style={estilos.titulo}>Lembrete de check-in</Text>
      {!temNotificacoes ? (
        <Paragrafo suave>O lembrete funciona só no app instalado no celular. Aqui no navegador ele não está disponível.</Paragrafo>
      ) : (
        <>
          <Paragrafo suave>{`Um aviso por dia, só se você ainda não fez o check-in. Se passar ${DIAS_AGENDADOS} dias sem abrir o app, os avisos param sozinhos.`}</Paragrafo>
          <Campo rotulo="Horário" value={horario} onChangeText={setHorario} keyboardType="numbers-and-punctuation" maxLength={5} erro={erroHorario} />
          <Opcoes rotulo="Dias" opcoes={DIAS} valor={dias} onMudar={setDias} />
          {aviso ? <Mensagem tipo={aviso.tipo}>{aviso.texto}</Mensagem> : null}
          {semPermissao ? (
            <>
              <Mensagem tipo="aviso">As notificações do Mente em Foco estão desligadas neste aparelho. Permita nos ajustes para receber o lembrete.</Mensagem>
              <Botao titulo="Abrir ajustes do aparelho" variante="secundaria" onPress={() => void Linking.openSettings()} />
            </>
          ) : null}
          <Botao titulo={ligado ? "Salvar lembrete" : "Ligar lembrete"} onPress={() => void salvar()} carregando={ocupado} />
          {ligado ? <Botao titulo="Desligar lembrete" variante="texto" onPress={() => void desligar()} desabilitado={ocupado} /> : null}
        </>
      )}
    </View>
  );
}

const estilos = StyleSheet.create({
  cartao: { backgroundColor: cores.superficie, borderRadius: 12, padding: espaco.md, marginBottom: espaco.md, borderWidth: 1, borderColor: cores.borda },
  titulo: { fontSize: fonte.normal, fontWeight: "700", color: cores.texto, marginBottom: espaco.xs },
});
