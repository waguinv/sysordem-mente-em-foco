import { formatarData, type CheckinResposta, type CheckinSalvoResposta } from "@mef/shared";
import { Redirect, router, useLocalSearchParams } from "expo-router";
import { useCallback, useEffect, useState } from "react";

import { CartaoAjuda } from "../../components/cartao-ajuda";
import { FormularioCheckin, type DadosFormulario } from "../../components/formulario-checkin";
import { Tela } from "../../components/tela";
import { Botao, Carregando, Mensagem, Paragrafo, Titulo } from "../../components/ui";
import { mensagemDeErro } from "../../lib/api";
import { useAuth } from "../../lib/auth";

/** MEF-HIS-02 — Detalhe de um check-in: editar ou excluir (exclusão definitiva, com confirmação). */
export default function DetalheCheckin() {
  const { carregando, usuario, chamar } = useAuth();
  const { id } = useLocalSearchParams<{ id: string }>();
  const [checkin, setCheckin] = useState<CheckinResposta | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const [salvo, setSalvo] = useState<CheckinSalvoResposta | null>(null);
  const [confirmar, setConfirmar] = useState(false);
  const [excluindo, setExcluindo] = useState(false);

  const buscar = useCallback(
    () =>
      chamar<CheckinResposta>(`/checkins/${encodeURIComponent(id ?? "")}`).then(
        (c) => {
          setErro(null);
          setCheckin(c);
        },
        (e: unknown) => setErro(mensagemDeErro(e)),
      ),
    [chamar, id],
  );

  useEffect(() => {
    if (usuario) void buscar();
  }, [usuario, buscar]);

  if (carregando) return <Carregando />;
  if (!usuario) return <Redirect href="/entrar" />;

  async function salvar(dados: DadosFormulario) {
    if (!checkin) return;
    const r = await chamar<CheckinSalvoResposta>(`/checkins/${checkin.id}`, {
      method: "PATCH",
      body: { ...dados, clientUpdatedAt: new Date().toISOString() },
    });
    setSalvo(r);
    setCheckin(r.checkin);
  }

  async function excluir() {
    if (!checkin) return;
    setExcluindo(true);
    try {
      await chamar(`/checkins/${checkin.id}`, { method: "DELETE" });
      router.replace("/historico");
    } catch (e) {
      setErro(mensagemDeErro(e));
      setExcluindo(false);
    }
  }

  return (
    <Tela>
      <Titulo>{checkin ? `Check-in de ${formatarData(checkin.localDate)}` : "Check-in"}</Titulo>
      {erro ? (
        <>
          <Mensagem tipo="erro">{erro}</Mensagem>
          <Botao titulo="Voltar para o histórico" variante="secundaria" onPress={() => router.replace("/historico")} />
        </>
      ) : null}
      {!checkin ? (
        erro ? null : <Carregando />
      ) : (
        <>
          {salvo ? <Mensagem tipo="sucesso">Alterações salvas.</Mensagem> : null}
          {salvo?.supportPrompt ? <CartaoAjuda /> : null}
          <FormularioCheckin key={checkin.updatedAt} inicial={checkin} tituloBotao="Salvar alterações" onSalvar={salvar} />
          {confirmar ? (
            <>
              <Paragrafo>Este check-in será apagado de vez e não poderá ser recuperado. Confirma?</Paragrafo>
              <Botao titulo="Sim, excluir este check-in" variante="secundaria" carregando={excluindo} onPress={() => void excluir()} />
              <Botao titulo="Não, manter" variante="texto" onPress={() => setConfirmar(false)} />
            </>
          ) : (
            <Botao titulo="Excluir check-in" variante="texto" onPress={() => setConfirmar(true)} />
          )}
        </>
      )}
    </Tela>
  );
}
