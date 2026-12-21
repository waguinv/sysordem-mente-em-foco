import { deveOferecerAjuda, formatarData, type CheckinResposta, type CheckinSalvoResposta } from "@mef/shared";
import * as Crypto from "expo-crypto";
import { Redirect, router } from "expo-router";
import { useCallback, useEffect, useState } from "react";

import { CartaoAjuda } from "../components/cartao-ajuda";
import { FormularioCheckin, type DadosFormulario } from "../components/formulario-checkin";
import { Tela } from "../components/tela";
import { Botao, Carregando, Mensagem, Paragrafo, Titulo } from "../components/ui";
import { ErroApi, mensagemDeErro } from "../lib/api";
import { useAuth } from "../lib/auth";
import { aceitouRegistros, checkinDoDia, hojeDe } from "../lib/checkins";
import { guardarNaFila, lerFila, type ItemFila } from "../lib/fila";

type Estado =
  | { tipo: "carregando" }
  | { tipo: "erro"; mensagem: string }
  | { tipo: "sem-consentimento" }
  | { tipo: "pronto"; atual: CheckinResposta | null; semInternet: boolean };

type Resultado = { guardadoNoAparelho: boolean; supportPrompt: boolean; checkin: CheckinResposta | null };

/** Item da fila no formato do formulário, para continuar editando sem internet. */
function deFila(item: ItemFila): CheckinResposta {
  return { ...item.data, id: item.id, createdAt: item.clientUpdatedAt, updatedAt: item.clientUpdatedAt };
}

async function lerEstado(chamar: Parameters<typeof aceitouRegistros>[0], dono: string, dia: string): Promise<Estado> {
  const naFila = (await lerFila(dono)).find((i) => i.data.localDate === dia);
  try {
    if (!(await aceitouRegistros(chamar))) return { tipo: "sem-consentimento" };
    // o que está na fila é mais novo que o servidor (ainda não foi enviado)
    return { tipo: "pronto", atual: naFila ? deFila(naFila) : await checkinDoDia(chamar, dia), semInternet: false };
  } catch (e) {
    if (e instanceof ErroApi && e.semConexao) return { tipo: "pronto", atual: naFila ? deFila(naFila) : null, semInternet: true };
    throw e;
  }
}

/** MEF-CHK-01 — Check-in do dia. Se já houver um hoje, abre para editar. Sem internet, guarda no aparelho e envia depois. */
export default function Checkin() {
  const { carregando, usuario, chamar } = useAuth();
  const [estado, setEstado] = useState<Estado>({ tipo: "carregando" });
  const [resultado, setResultado] = useState<Resultado | null>(null);
  const dia = usuario ? hojeDe(usuario) : "";
  const dono = usuario?.id ?? "";

  const buscar = useCallback(
    () =>
      lerEstado(chamar, dono, dia).then(setEstado, (e: unknown) => setEstado({ tipo: "erro", mensagem: mensagemDeErro(e) })),
    [chamar, dono, dia],
  );

  useEffect(() => {
    if (usuario) void buscar();
  }, [usuario, buscar]);

  if (carregando) return <Carregando />;
  if (!usuario) return <Redirect href="/entrar" />;
  if (estado.tipo === "sem-consentimento") return <Redirect href="/consentimentos?depois=/checkin" />;

  async function salvar(dados: DadosFormulario) {
    const clientUpdatedAt = new Date().toISOString();
    try {
      const r = await chamar<CheckinSalvoResposta>("/checkins", { method: "POST", body: { ...dados, localDate: dia, clientUpdatedAt } });
      setResultado({ guardadoNoAparelho: false, supportPrompt: r.supportPrompt, checkin: r.checkin });
    } catch (e) {
      if (!(e instanceof ErroApi && e.semConexao)) throw e;
      const atual = estado.tipo === "pronto" ? estado.atual : null;
      const item: ItemFila = {
        entity: "checkin",
        op: "upsert",
        id: atual?.id ?? Crypto.randomUUID(),
        clientUpdatedAt,
        data: { ...dados, localDate: dia },
      };
      await guardarNaFila(dono, item);
      // sem servidor, a verificação do protocolo de risco roda no próprio aparelho (mesma lista)
      setResultado({ guardadoNoAparelho: true, supportPrompt: deveOferecerAjuda(dados.notes), checkin: deFila(item) });
    }
  }

  return (
    <Tela>
      <Titulo>Check-in de hoje</Titulo>
      <Paragrafo suave>{formatarData(dia)}</Paragrafo>
      {resultado ? (
        <>
          {resultado.guardadoNoAparelho ? (
            <Mensagem tipo="aviso">Sem internet agora. Seu check-in ficou guardado neste aparelho e será enviado sozinho quando a conexão voltar.</Mensagem>
          ) : (
            <Mensagem tipo="sucesso">Check-in salvo. Obrigado por registrar.</Mensagem>
          )}
          {resultado.supportPrompt ? <CartaoAjuda /> : null}
          <Botao titulo="Voltar para Hoje" onPress={() => router.replace("/hoje")} />
          {resultado.guardadoNoAparelho ? null : <Botao titulo="Ver histórico" variante="secundaria" onPress={() => router.push("/historico")} />}
          <Botao
            titulo="Editar de novo"
            variante="texto"
            onPress={() => {
              setEstado({ tipo: "pronto", atual: resultado.checkin, semInternet: resultado.guardadoNoAparelho });
              setResultado(null);
            }}
          />
        </>
      ) : estado.tipo === "carregando" ? (
        <Carregando />
      ) : estado.tipo === "erro" ? (
        <>
          <Mensagem tipo="erro">{estado.mensagem}</Mensagem>
          <Botao
            titulo="Tentar de novo"
            variante="secundaria"
            onPress={() => {
              setEstado({ tipo: "carregando" });
              void buscar();
            }}
          />
        </>
      ) : (
        <>
          {estado.semInternet ? (
            <Mensagem tipo="aviso">Sem internet agora. Pode registrar mesmo assim: o check-in fica guardado neste aparelho e é enviado depois.</Mensagem>
          ) : null}
          {estado.atual ? <Mensagem tipo="aviso">Você já fez o check-in hoje. Pode ajustar as respostas.</Mensagem> : null}
          <FormularioCheckin
            key={estado.atual ? `${estado.atual.id}-${estado.atual.updatedAt}` : "novo"}
            inicial={estado.atual}
            tituloBotao={estado.atual ? "Salvar alterações" : "Salvar check-in"}
            onSalvar={salvar}
          />
        </>
      )}
    </Tela>
  );
}
