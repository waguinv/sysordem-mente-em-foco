import { AVISO_SUPORTE, deveOferecerAjuda, novoChamadoSchema, type ChamadoResposta } from "@mef/shared";
import { Redirect, router } from "expo-router";
import { useState } from "react";

import { Tela } from "../../components/tela";
import { Botao, Campo, Carregando, Mensagem, Paragrafo, Titulo } from "../../components/ui";
import { mensagemDeErro } from "../../lib/api";
import { useAuth } from "../../lib/auth";
import { VERSAO_APP } from "../../lib/config";

/** MEF-SUP-01 — Preciso de ajuda: chamado de suporte técnico enviado à Central SysOrdem. */
export default function NovoChamado() {
  const { carregando, usuario, chamar } = useAuth();
  const [fazendo, setFazendo] = useState("");
  const [aconteceu, setAconteceu] = useState("");
  const [erro, setErro] = useState<string | null>(null);
  const [enviando, setEnviando] = useState(false);
  const [confirmarMesmoAssim, setConfirmarMesmoAssim] = useState(false);
  const [criado, setCriado] = useState<ChamadoResposta | null>(null);

  if (carregando) return <Carregando />;
  if (!usuario) return <Redirect href="/entrar" />;

  async function enviar() {
    setErro(null);
    const r = novoChamadoSchema.safeParse({ didWhat: fazendo, happened: aconteceu, clientVersion: VERSAO_APP });
    if (!r.success) {
      setErro(r.error.issues[0]?.message ?? "Confira o texto.");
      return;
    }
    // protocolo de risco: oferece ajuda antes de enviar; a pessoa decide se ainda quer abrir o chamado
    if (!confirmarMesmoAssim && deveOferecerAjuda(`${fazendo} ${aconteceu}`)) {
      setConfirmarMesmoAssim(true);
      return;
    }
    setEnviando(true);
    try {
      setCriado(await chamar<ChamadoResposta>("/support/tickets", { method: "POST", body: r.data }));
    } catch (e) {
      setErro(mensagemDeErro(e));
    } finally {
      setEnviando(false);
    }
  }

  if (criado) {
    return (
      <Tela>
        <Titulo>Chamado registrado</Titulo>
        <Mensagem tipo="sucesso">{`Protocolo ${criado.protocol}. A resposta aparece em "Meus chamados".`}</Mensagem>
        {criado.status === "PENDING" ? (
          <Paragrafo suave>A central de suporte está fora do ar agora. Vamos reenviar seu chamado automaticamente.</Paragrafo>
        ) : null}
        <Botao titulo="Ver meus chamados" onPress={() => router.replace("/suporte/chamados")} />
      </Tela>
    );
  }

  return (
    <Tela>
      <Titulo>Preciso de ajuda com o app</Titulo>
      <Mensagem tipo="aviso">{AVISO_SUPORTE}</Mensagem>
      {confirmarMesmoAssim ? (
        <Mensagem tipo="aviso">
          Parece que hoje está pesado. Se quiser, veja opções de ajuda agora. Se o seu pedido é sobre o app, você pode enviar mesmo assim.
        </Mensagem>
      ) : null}
      {erro ? <Mensagem tipo="erro">{erro}</Mensagem> : null}
      <Campo rotulo="O que você estava fazendo? (opcional)" value={fazendo} onChangeText={setFazendo} multiline maxLength={1000} />
      <Campo rotulo="O que aconteceu?" value={aconteceu} onChangeText={setAconteceu} multiline maxLength={2000} />
      <Botao titulo={confirmarMesmoAssim ? "Enviar mesmo assim" : "Enviar para o suporte"} onPress={() => void enviar()} carregando={enviando} />
      {confirmarMesmoAssim ? <Botao titulo="Ver opções de ajuda agora" variante="ajuda" onPress={() => router.push("/ajuda-agora")} /> : null}
    </Tela>
  );
}
