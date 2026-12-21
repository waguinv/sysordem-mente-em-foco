import { formatarData, type CheckinResposta, type CheckinSalvoResposta } from "@mef/shared";
import { Redirect, router } from "expo-router";
import { useCallback, useEffect, useState } from "react";

import { CartaoAjuda } from "../components/cartao-ajuda";
import { FormularioCheckin, type DadosFormulario } from "../components/formulario-checkin";
import { Tela } from "../components/tela";
import { Botao, Carregando, Mensagem, Paragrafo, Titulo } from "../components/ui";
import { mensagemDeErro } from "../lib/api";
import { useAuth } from "../lib/auth";
import { aceitouRegistros, checkinDoDia, hojeDe } from "../lib/checkins";

type Estado = { tipo: "carregando" } | { tipo: "erro"; mensagem: string } | { tipo: "sem-consentimento" } | { tipo: "pronto"; atual: CheckinResposta | null };

async function lerEstado(chamar: Parameters<typeof aceitouRegistros>[0], dia: string): Promise<Estado> {
  if (!(await aceitouRegistros(chamar))) return { tipo: "sem-consentimento" };
  return { tipo: "pronto", atual: await checkinDoDia(chamar, dia) };
}

/** MEF-CHK-01 — Check-in do dia. Se já houver um hoje, abre para editar. */
export default function Checkin() {
  const { carregando, usuario, chamar } = useAuth();
  const [estado, setEstado] = useState<Estado>({ tipo: "carregando" });
  const [salvo, setSalvo] = useState<CheckinSalvoResposta | null>(null);
  const dia = usuario ? hojeDe(usuario) : "";

  const buscar = useCallback(
    () =>
      lerEstado(chamar, dia).then(setEstado, (e: unknown) => setEstado({ tipo: "erro", mensagem: mensagemDeErro(e) })),
    [chamar, dia],
  );

  useEffect(() => {
    if (usuario) void buscar();
  }, [usuario, buscar]);

  if (carregando) return <Carregando />;
  if (!usuario) return <Redirect href="/entrar" />;
  if (estado.tipo === "sem-consentimento") return <Redirect href="/consentimentos?depois=/checkin" />;

  async function salvar(dados: DadosFormulario) {
    setSalvo(await chamar<CheckinSalvoResposta>("/checkins", { method: "POST", body: { ...dados, localDate: dia, clientUpdatedAt: new Date().toISOString() } }));
  }

  return (
    <Tela>
      <Titulo>Check-in de hoje</Titulo>
      <Paragrafo suave>{formatarData(dia)}</Paragrafo>
      {salvo ? (
        <>
          <Mensagem tipo="sucesso">Check-in salvo. Obrigado por registrar.</Mensagem>
          {salvo.supportPrompt ? <CartaoAjuda /> : null}
          <Botao titulo="Voltar para Hoje" onPress={() => router.replace("/hoje")} />
          <Botao titulo="Ver histórico" variante="secundaria" onPress={() => router.push("/historico")} />
          <Botao titulo="Editar de novo" variante="texto" onPress={() => {
            setEstado({ tipo: "pronto", atual: salvo.checkin });
            setSalvo(null);
          }} />
        </>
      ) : estado.tipo === "carregando" ? (
        <Carregando />
      ) : estado.tipo === "erro" ? (
        <>
          <Mensagem tipo="erro">{estado.mensagem}</Mensagem>
          <Botao titulo="Tentar de novo" variante="secundaria" onPress={() => {
            setEstado({ tipo: "carregando" });
            void buscar();
          }} />
        </>
      ) : (
        <>
          {estado.atual ? <Mensagem tipo="aviso">Você já fez o check-in hoje. Pode ajustar as respostas.</Mensagem> : null}
          <FormularioCheckin
            key={estado.atual?.id ?? "novo"}
            inicial={estado.atual}
            tituloBotao={estado.atual ? "Salvar alterações" : "Salvar check-in"}
            onSalvar={salvar}
          />
        </>
      )}
    </Tela>
  );
}
