import { formatarData, ROTULO_EXECUCAO, ROTULO_HUMOR, somarDias, type CheckinResposta } from "@mef/shared";
import { Redirect, router } from "expo-router";
import { useCallback, useEffect, useState } from "react";
import { Pressable, StyleSheet, Text } from "react-native";

import { Tela } from "../../components/tela";
import { Botao, Carregando, Mensagem, Paragrafo, Titulo } from "../../components/ui";
import { mensagemDeErro } from "../../lib/api";
import { useAuth } from "../../lib/auth";
import { hojeDe, resumoNotas } from "../../lib/checkins";
import { cores, espaco, fonte } from "../../theme";

const DIAS_POR_PAGINA = 30;

/** MEF-HIS-01 — Histórico: lista dos check-ins, do mais recente ao mais antigo. */
export default function Historico() {
  const { carregando, usuario, chamar } = useAuth();
  const [lista, setLista] = useState<CheckinResposta[] | null>(null);
  const [desde, setDesde] = useState<string | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const [maisCarregando, setMaisCarregando] = useState(false);
  const hoje = usuario ? hojeDe(usuario) : "";

  const buscar = useCallback(
    async (de: string, ate: string) => chamar<CheckinResposta[]>(`/checkins?from=${de}&to=${ate}`),
    [chamar],
  );

  const primeiraPagina = useCallback(() => {
    const de = somarDias(hoje, -(DIAS_POR_PAGINA - 1));
    buscar(de, somarDias(hoje, 1)).then(
      (l) => {
        setErro(null);
        setLista(l);
        setDesde(de);
      },
      (e: unknown) => setErro(mensagemDeErro(e)),
    );
  }, [buscar, hoje]);

  useEffect(() => {
    if (usuario) primeiraPagina();
  }, [usuario, primeiraPagina]);

  if (carregando) return <Carregando />;
  if (!usuario) return <Redirect href="/entrar" />;

  async function maisAntigos() {
    if (!desde) return;
    setMaisCarregando(true);
    const de = somarDias(desde, -DIAS_POR_PAGINA);
    try {
      const l = await buscar(de, somarDias(desde, -1));
      setLista((atual) => [...(atual ?? []), ...l]);
      setDesde(de);
    } catch (e) {
      setErro(mensagemDeErro(e));
    } finally {
      setMaisCarregando(false);
    }
  }

  return (
    <Tela>
      <Titulo>Histórico</Titulo>
      {erro ? (
        <>
          <Mensagem tipo="erro">{erro}</Mensagem>
          <Botao titulo="Tentar de novo" variante="secundaria" onPress={() => {
            setErro(null);
            setLista(null);
            primeiraPagina();
          }} />
        </>
      ) : null}
      {lista === null ? (
        erro ? null : <Carregando texto="Buscando seus registros…" />
      ) : (
        <>
          {desde ? <Paragrafo suave>{`Mostrando desde ${formatarData(desde)}.`}</Paragrafo> : null}
          {lista.length === 0 ? (
            <>
              <Paragrafo>Nenhum check-in neste período.</Paragrafo>
              <Botao titulo="Fazer o check-in de hoje" onPress={() => router.push("/checkin")} />
            </>
          ) : (
            lista.map((c) => (
              <Pressable
                key={c.id}
                accessibilityRole="button"
                accessibilityLabel={`${formatarData(c.localDate)}: ${resumoNotas(c)}, ${ROTULO_HUMOR[c.mood]}. Toque para ver ou editar.`}
                onPress={() => router.push(`/historico/${c.id}`)}
                style={({ pressed }) => [estilos.cartao, pressed && { opacity: 0.85 }]}
              >
                <Text style={estilos.data}>{formatarData(c.localDate)}</Text>
                <Text style={estilos.linha}>{resumoNotas(c)}</Text>
                <Text style={estilos.suave}>{`${ROTULO_HUMOR[c.mood]} · ${ROTULO_EXECUCAO[c.execution]}`}</Text>
              </Pressable>
            ))
          )}
          <Botao titulo="Ver mais antigos" variante="secundaria" carregando={maisCarregando} onPress={() => void maisAntigos()} />
        </>
      )}
    </Tela>
  );
}

const estilos = StyleSheet.create({
  cartao: { backgroundColor: cores.superficie, borderRadius: 12, padding: espaco.md, marginBottom: espaco.sm, borderWidth: 1, borderColor: cores.borda },
  data: { fontSize: fonte.normal, fontWeight: "700", color: cores.texto },
  linha: { fontSize: fonte.normal, color: cores.texto, marginTop: espaco.xs },
  suave: { fontSize: fonte.pequena, color: cores.textoSuave, marginTop: espaco.xs },
});
