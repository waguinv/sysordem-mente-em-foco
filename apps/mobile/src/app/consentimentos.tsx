import { TEXTO_CONSENTIMENTO_BEM_ESTAR, VERSAO_REGISTROS_BEM_ESTAR, type ConsentimentoResposta } from "@mef/shared";
import { Redirect, router, useLocalSearchParams } from "expo-router";
import { useCallback, useEffect, useState } from "react";

import { Tela } from "../components/tela";
import { Botao, Carregando, Mensagem, Paragrafo, Titulo } from "../components/ui";
import { mensagemDeErro } from "../lib/api";
import { useAuth } from "../lib/auth";

/** MEF-CON-01 — Consentimento específico para os registros de bem-estar (LGPD art. 11), com opção de retirar. */
export default function Consentimentos() {
  const { carregando, usuario, chamar } = useAuth();
  const { depois } = useLocalSearchParams<{ depois?: string }>();
  const [aceito, setAceito] = useState<boolean | null>(null);
  // aceitou uma versão anterior do texto: mudou o texto, pede de novo
  const [antigo, setAntigo] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  const [aviso, setAviso] = useState<string | null>(null);
  const [salvando, setSalvando] = useState(false);
  const [confirmarRetirada, setConfirmarRetirada] = useState(false);

  const buscar = useCallback(
    () =>
      chamar<ConsentimentoResposta[]>("/me/consents").then(
        (l) => {
          const c = l.find((x) => x.purpose === "wellbeing_records");
          setAceito(c?.version === VERSAO_REGISTROS_BEM_ESTAR);
          setAntigo(c !== undefined && c.version !== VERSAO_REGISTROS_BEM_ESTAR);
        },
        (e: unknown) => setErro(mensagemDeErro(e)),
      ),
    [chamar],
  );

  useEffect(() => {
    if (usuario) void buscar();
  }, [usuario, buscar]);

  if (carregando) return <Carregando />;
  if (!usuario) return <Redirect href="/entrar" />;

  async function definir(granted: boolean) {
    setSalvando(true);
    setErro(null);
    setAviso(null);
    try {
      await chamar("/me/consents", { method: "PUT", body: { purpose: "wellbeing_records", version: VERSAO_REGISTROS_BEM_ESTAR, granted } });
      setAceito(granted);
      setAntigo(false);
      setConfirmarRetirada(false);
      if (granted) {
        // só volta para rotas internas do app
        const tarefa = /^\/retomada\/([0-9a-f-]{36})$/.exec(depois ?? "")?.[1];
        router.replace(tarefa ? `/retomada/${tarefa}` : depois === "/checkin" ? "/checkin" : "/hoje");
      } else {
        setAviso("Consentimento retirado. Seus registros antigos continuam no histórico até você apagá-los; novos check-ins e registros do que travou ficam desligados.");
      }
    } catch (e) {
      setErro(mensagemDeErro(e));
    } finally {
      setSalvando(false);
    }
  }

  return (
    <Tela>
      <Titulo>{TEXTO_CONSENTIMENTO_BEM_ESTAR.titulo}</Titulo>
      {TEXTO_CONSENTIMENTO_BEM_ESTAR.itens.map((t) => (
        <Paragrafo key={t}>{`• ${t}`}</Paragrafo>
      ))}
      <Paragrafo suave>{`Versão ${VERSAO_REGISTROS_BEM_ESTAR} do texto.`}</Paragrafo>
      {erro ? <Mensagem tipo="erro">{erro}</Mensagem> : null}
      {aviso ? <Mensagem tipo="sucesso">{aviso}</Mensagem> : null}
      {aceito === null && !erro ? (
        <Carregando texto="Conferindo…" />
      ) : aceito || (antigo && confirmarRetirada) ? (
        <>
          <Mensagem tipo="sucesso">Você já aceitou. Pode retirar quando quiser.</Mensagem>
          {confirmarRetirada ? (
            <>
              <Paragrafo>Retirar desliga os novos check-ins e os registros do que travou. Confirma?</Paragrafo>
              <Botao titulo="Sim, retirar consentimento" variante="secundaria" carregando={salvando} onPress={() => void definir(false)} />
              <Botao titulo="Não, manter" variante="texto" onPress={() => setConfirmarRetirada(false)} />
            </>
          ) : (
            <Botao titulo="Retirar consentimento" variante="texto" onPress={() => setConfirmarRetirada(true)} />
          )}
        </>
      ) : (
        <>
          {antigo ? <Mensagem tipo="aviso">O texto mudou: agora inclui o que você registra quando trava numa tarefa. Os check-ins continuam funcionando com o aceite anterior.</Mensagem> : null}
          <Botao titulo="Aceito o uso dos meus registros" carregando={salvando} onPress={() => void definir(true)} />
          <Botao titulo="Agora não" variante="texto" onPress={() => router.replace("/hoje")} />
          {antigo ? <Botao titulo="Retirar consentimento" variante="texto" onPress={() => setConfirmarRetirada(true)} /> : null}
        </>
      )}
      {erro && aceito === null ? <Botao titulo="Tentar de novo" variante="secundaria" onPress={() => void buscar()} /> : null}
    </Tela>
  );
}
