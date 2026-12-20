import { loginSchema } from "@mef/shared";
import { router } from "expo-router";
import { useState } from "react";

import { Tela } from "../components/tela";
import { Botao, Campo, Mensagem, Titulo } from "../components/ui";
import { mensagemDeErro } from "../lib/api";
import { useAuth } from "../lib/auth";

/** MEF-AUT-01 — Entrar. */
export default function Entrar() {
  const { entrar } = useAuth();
  const [email, setEmail] = useState("");
  const [senha, setSenha] = useState("");
  const [erro, setErro] = useState<string | null>(null);
  const [enviando, setEnviando] = useState(false);

  async function enviar() {
    setErro(null);
    const r = loginSchema.safeParse({ email, password: senha });
    if (!r.success) {
      setErro(r.error.issues[0]?.message ?? "Confira os campos.");
      return;
    }
    setEnviando(true);
    try {
      await entrar(r.data);
      router.replace("/hoje");
    } catch (e) {
      setErro(mensagemDeErro(e));
    } finally {
      setEnviando(false);
    }
  }

  return (
    <Tela>
      <Titulo>Entrar</Titulo>
      {erro ? <Mensagem tipo="erro">{erro}</Mensagem> : null}
      <Campo rotulo="E-mail" value={email} onChangeText={setEmail} autoCapitalize="none" autoComplete="email" keyboardType="email-address" inputMode="email" />
      <Campo rotulo="Senha" value={senha} onChangeText={setSenha} secureTextEntry autoComplete="current-password" onSubmitEditing={() => void enviar()} />
      <Botao titulo="Entrar" onPress={() => void enviar()} carregando={enviando} />
      <Botao titulo="Esqueci minha senha" variante="texto" onPress={() => router.push("/recuperar-senha")} />
      <Botao titulo="Criar conta" variante="texto" onPress={() => router.replace("/cadastro")} />
    </Tela>
  );
}
