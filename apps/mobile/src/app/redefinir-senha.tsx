import { redefinirSenhaSchema } from "@mef/shared";
import { router } from "expo-router";
import { useEffect, useState } from "react";

import { Tela } from "../components/tela";
import { Botao, Campo, Mensagem, Paragrafo, Titulo } from "../components/ui";
import { chamarApi, ErroApi, mensagemDeErro } from "../lib/api";

const MAX_LIMPEZAS = 40;

/** O link do e-mail abre no navegador, com o token depois do "#" (essa parte não vai para o servidor). */
function tokenDoEndereco(): string {
  // no aplicativo do celular e na geração das páginas não há endereço
  const endereco = typeof window === "undefined" ? undefined : (window.location as Location | undefined);
  return new URLSearchParams((endereco?.hash ?? "").replace(/^#/, "")).get("token") ?? "";
}

/** MEF-AUT-04 — Criar nova senha, aberta pelo link do e-mail. */
export default function RedefinirSenha() {
  const [token, setToken] = useState<string | null>(null);
  const [senha, setSenha] = useState("");
  const [repetida, setRepetida] = useState("");
  const [erro, setErro] = useState<string | null>(null);
  const [linkInvalido, setLinkInvalido] = useState(false);
  const [pronto, setPronto] = useState(false);
  const [enviando, setEnviando] = useState(false);

  useEffect(() => {
    const t = tokenDoEndereco();
    // eslint-disable-next-line react-hooks/set-state-in-effect -- o endereço só existe no navegador, depois de montar
    setToken((atual) => atual || t);
    if (!t) return;
    // Tira o token do endereço, para não ficar à vista. Pelo roteador, que guarda essa parte e a recolocaria;
    // e repetindo até sair, porque um pedido feito enquanto a página ainda abre pode se perder.
    let tentativas = 0;
    const relogio = setInterval(() => {
      if (tokenDoEndereco() === "" || ++tentativas > MAX_LIMPEZAS) clearInterval(relogio);
      else router.setParams({ "#": undefined });
    }, 250);
    return () => clearInterval(relogio);
  }, []);

  async function enviar() {
    setErro(null);
    const r = redefinirSenhaSchema.safeParse({ token, password: senha });
    if (!r.success) {
      const daSenha = r.error.issues.find((i) => i.path[0] === "password");
      if (daSenha) setErro(daSenha.message);
      else setLinkInvalido(true);
      return;
    }
    if (senha !== repetida) {
      setErro("As duas senhas estão diferentes. Digite de novo.");
      return;
    }
    setEnviando(true);
    try {
      await chamarApi("/auth/password/reset", { method: "POST", body: r.data });
      setSenha("");
      setRepetida("");
      setPronto(true);
    } catch (e) {
      if (e instanceof ErroApi && e.code === "reset_token_invalid") setLinkInvalido(true);
      else setErro(mensagemDeErro(e));
    } finally {
      setEnviando(false);
    }
  }

  return (
    <Tela>
      <Titulo>Criar nova senha</Titulo>
      {pronto ? (
        <>
          <Mensagem tipo="sucesso">Senha alterada. Por segurança, a conta foi encerrada em todos os aparelhos: entre de novo com a nova senha, aqui ou no app.</Mensagem>
          <Botao titulo="Entrar" onPress={() => router.replace("/entrar")} />
        </>
      ) : linkInvalido || token === "" ? (
        <>
          <Mensagem tipo="aviso">Este link não é válido, expirou ou já foi usado. Peça um novo e abra o link do e-mail mais recente.</Mensagem>
          <Botao titulo="Pedir novo link" onPress={() => router.replace("/recuperar-senha")} />
          <Botao titulo="Voltar para entrar" variante="texto" onPress={() => router.replace("/entrar")} />
        </>
      ) : (
        <>
          <Paragrafo>Escolha uma senha com pelo menos 10 caracteres.</Paragrafo>
          {erro ? <Mensagem tipo="erro">{erro}</Mensagem> : null}
          <Campo rotulo="Nova senha" value={senha} onChangeText={setSenha} secureTextEntry autoComplete="new-password" />
          <Campo rotulo="Repita a nova senha" value={repetida} onChangeText={setRepetida} secureTextEntry autoComplete="new-password" onSubmitEditing={() => void enviar()} />
          <Botao titulo="Salvar nova senha" onPress={() => void enviar()} carregando={enviando} />
        </>
      )}
    </Tela>
  );
}
