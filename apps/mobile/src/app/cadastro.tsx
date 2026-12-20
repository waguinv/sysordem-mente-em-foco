import { cadastroSchema, SENHA_MIN } from "@mef/shared";
import { router } from "expo-router";
import { useState } from "react";
import { Linking } from "react-native";

import { Tela } from "../components/tela";
import { Botao, Caixa, Campo, Mensagem, Paragrafo, Titulo } from "../components/ui";
import { ErroApi, mensagemDeErro } from "../lib/api";
import { useAuth } from "../lib/auth";

/** Versões atuais dos termos (iguais às da migração `documentos_legais_v1`). */
const VERSAO_TERMOS = "1";
const VERSAO_PRIVACIDADE = "1";

/** MEF-AUT-02 — Criar conta. Exige confirmação de 18+ e aceite dos termos e do aviso de privacidade. */
export default function Cadastro() {
  const { cadastrar } = useAuth();
  const [nome, setNome] = useState("");
  const [email, setEmail] = useState("");
  const [senha, setSenha] = useState("");
  const [maior, setMaior] = useState(false);
  const [aceite, setAceite] = useState(false);
  const [erros, setErros] = useState<Record<string, string>>({});
  const [erroGeral, setErroGeral] = useState<string | null>(null);
  const [enviando, setEnviando] = useState(false);

  async function enviar() {
    setErroGeral(null);
    const r = cadastroSchema.safeParse({
      email,
      password: senha,
      displayName: nome,
      timezone: Intl.DateTimeFormat().resolvedOptions().timeZone || "America/Sao_Paulo",
      ageConfirmed: maior,
      termsVersion: aceite ? VERSAO_TERMOS : "",
      privacyVersion: aceite ? VERSAO_PRIVACIDADE : "",
    });
    if (!r.success) {
      const mapa: Record<string, string> = {};
      for (const i of r.error.issues) mapa[String(i.path[0])] ??= i.message;
      setErros(mapa);
      return;
    }
    setErros({});
    setEnviando(true);
    try {
      await cadastrar(r.data);
      router.replace("/hoje");
    } catch (e) {
      if (e instanceof ErroApi && e.campos.length) {
        setErros(Object.fromEntries(e.campos.map((c) => [c.field, c.message])));
      }
      setErroGeral(mensagemDeErro(e));
    } finally {
      setEnviando(false);
    }
  }

  return (
    <Tela>
      <Titulo>Criar conta</Titulo>
      {erroGeral ? <Mensagem tipo="erro">{erroGeral}</Mensagem> : null}
      <Campo rotulo="Como quer ser chamado(a)" value={nome} onChangeText={setNome} autoComplete="name" erro={erros["displayName"]} />
      <Campo rotulo="E-mail" value={email} onChangeText={setEmail} autoCapitalize="none" autoComplete="email" keyboardType="email-address" inputMode="email" erro={erros["email"]} />
      <Campo rotulo={`Senha (mínimo ${SENHA_MIN} caracteres)`} value={senha} onChangeText={setSenha} secureTextEntry autoComplete="new-password" erro={erros["password"]} />

      <Caixa marcado={maior} onAlternar={() => setMaior(!maior)}>
        Confirmo que tenho 18 anos ou mais.
      </Caixa>
      {erros["ageConfirmed"] ? <Mensagem tipo="erro">{erros["ageConfirmed"]}</Mensagem> : null}

      <Caixa marcado={aceite} onAlternar={() => setAceite(!aceite)}>
        Li e aceito os termos de uso e o aviso de privacidade.
      </Caixa>
      {erros["termsVersion"] || erros["privacyVersion"] ? <Mensagem tipo="erro">É preciso aceitar os termos e o aviso de privacidade.</Mensagem> : null}
      <Botao titulo="Ler os termos de uso" variante="texto" onPress={() => void Linking.openURL(`https://mentefoco.sysordemsaude.com.br/termos/v${VERSAO_TERMOS}`)} />
      <Botao titulo="Ler o aviso de privacidade" variante="texto" onPress={() => void Linking.openURL(`https://mentefoco.sysordemsaude.com.br/privacidade/v${VERSAO_PRIVACIDADE}`)} />

      <Paragrafo suave>Seus registros são seus. Nada é compartilhado com ninguém sem você escolher.</Paragrafo>
      <Botao titulo="Criar conta" onPress={() => void enviar()} carregando={enviando} />
      <Botao titulo="Já tenho conta" variante="texto" onPress={() => router.replace("/entrar")} />
    </Tela>
  );
}
