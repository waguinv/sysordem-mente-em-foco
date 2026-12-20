import { esqueciSenhaSchema } from "@mef/shared";
import { router } from "expo-router";
import { useState } from "react";

import { Tela } from "../components/tela";
import { Botao, Campo, Mensagem, Paragrafo, Titulo } from "../components/ui";
import { chamarApi, mensagemDeErro } from "../lib/api";

/** MEF-AUT-03 — Recuperar senha. A resposta é sempre a mesma, exista ou não a conta. */
export default function RecuperarSenha() {
  const [email, setEmail] = useState("");
  const [erro, setErro] = useState<string | null>(null);
  const [enviado, setEnviado] = useState(false);
  const [enviando, setEnviando] = useState(false);

  async function enviar() {
    setErro(null);
    const r = esqueciSenhaSchema.safeParse({ email });
    if (!r.success) {
      setErro(r.error.issues[0]?.message ?? "Informe um e-mail válido.");
      return;
    }
    setEnviando(true);
    try {
      await chamarApi("/auth/password/forgot", { method: "POST", body: r.data });
      setEnviado(true);
    } catch (e) {
      setErro(mensagemDeErro(e));
    } finally {
      setEnviando(false);
    }
  }

  return (
    <Tela>
      <Titulo>Recuperar senha</Titulo>
      {enviado ? (
        <>
          <Mensagem tipo="sucesso">Se houver uma conta com este e-mail, enviaremos as instruções. Confira também a caixa de spam.</Mensagem>
          <Botao titulo="Voltar para entrar" onPress={() => router.replace("/entrar")} />
        </>
      ) : (
        <>
          <Paragrafo>Informe o e-mail da sua conta. Vamos enviar um link para criar uma nova senha.</Paragrafo>
          {erro ? <Mensagem tipo="erro">{erro}</Mensagem> : null}
          <Campo rotulo="E-mail" value={email} onChangeText={setEmail} autoCapitalize="none" autoComplete="email" keyboardType="email-address" inputMode="email" />
          <Botao titulo="Enviar link" onPress={() => void enviar()} carregando={enviando} />
        </>
      )}
    </Tela>
  );
}
