import {
  DIAS_ATE_APAGAR_CONTA,
  DIAS_ATE_SAIR_DOS_BACKUPS,
  excluirContaPublicaSchema,
  excluirContaSchema,
  formatarData,
  type ExclusaoResposta,
} from "@mef/shared";
import { router } from "expo-router";
import { useState } from "react";

import { useFila } from "../components/sincronizar-fila";
import { Tela } from "../components/tela";
import { Botao, Caixa, Campo, Carregando, Mensagem, Paragrafo, Titulo } from "../components/ui";
import { chamarApi, mensagemDeErro } from "../lib/api";
import { useAuth } from "../lib/auth";

/**
 * MEF-CFG-02 — Excluir conta. Com a conta aberta, pede só a senha. Sem conta aberta, é a página pública
 * exigida pelas lojas: pede e-mail e senha.
 */
export default function ExcluirConta() {
  const { carregando, usuario, excluirConta } = useAuth();
  const [email, setEmail] = useState("");
  const [senha, setSenha] = useState("");
  const [ciente, setCiente] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  const [enviando, setEnviando] = useState(false);
  const [feito, setFeito] = useState<ExclusaoResposta | null>(null);
  const fila = useFila(usuario?.id ?? null);

  if (carregando) return <Carregando />;

  if (feito) {
    return (
      <Tela voltar={false}>
        <Titulo>Conta excluída</Titulo>
        <Mensagem tipo="sucesso">{`Sua conta foi desativada agora. Seus dados serão apagados de vez até ${formatarData(feito.purgeDate)}.`}</Mensagem>
        <Paragrafo>{`As cópias de segurança são descartadas em até ${DIAS_ATE_SAIR_DOS_BACKUPS} dias a partir de hoje.`}</Paragrafo>
        <Botao titulo="Ir para o início" onPress={() => router.replace("/")} />
      </Tela>
    );
  }

  async function enviar() {
    setErro(null);
    const r = usuario ? excluirContaSchema.safeParse({ password: senha }) : excluirContaPublicaSchema.safeParse({ email, password: senha });
    if (!r.success) {
      setErro(r.error.issues[0]?.message ?? "Confira os campos.");
      return;
    }
    if (!ciente) {
      setErro("Marque a caixa para confirmar que entendeu.");
      return;
    }
    setEnviando(true);
    try {
      setFeito(
        usuario ? await excluirConta(r.data.password) : await chamarApi<ExclusaoResposta>("/account-deletion", { method: "POST", body: r.data }),
      );
    } catch (e) {
      setErro(mensagemDeErro(e));
    } finally {
      setEnviando(false);
      setSenha("");
    }
  }

  return (
    <Tela>
      <Titulo>Excluir conta</Titulo>
      <Paragrafo>{`Aqui você exclui sua conta do Mente em Foco, da SysOrdem Sistemas${usuario ? ` (${usuario.email})` : ""}. Veja o que acontece:`}</Paragrafo>
      <Paragrafo>• A conta é desativada na hora, em todos os aparelhos.</Paragrafo>
      <Paragrafo>{`• Em cerca de ${DIAS_ATE_APAGAR_CONTA} dias, apagamos de vez seu nome, e-mail, check-ins, projetos, tarefas, registros do que travou, consentimentos e chamados guardados no app.`}</Paragrafo>
      <Paragrafo>{`• As cópias de segurança são descartadas em até ${DIAS_ATE_SAIR_DOS_BACKUPS} dias.`}</Paragrafo>
      <Paragrafo>• Chamados que já foram enviados ao suporte ficam no sistema de atendimento da SysOrdem.</Paragrafo>
      <Paragrafo>• Registros técnicos de segurança ficam por até 12 meses, sem nada que identifique você.</Paragrafo>
      {fila.length > 0 ? <Mensagem tipo="aviso">Os check-ins guardados neste aparelho, ainda não enviados, também serão apagados.</Mensagem> : null}
      {usuario ? null : (
        <Campo rotulo="E-mail da conta" value={email} onChangeText={setEmail} autoCapitalize="none" autoComplete="email" keyboardType="email-address" inputMode="email" />
      )}
      <Campo rotulo="Sua senha" value={senha} onChangeText={setSenha} secureTextEntry autoComplete="current-password" />
      <Caixa marcado={ciente} onAlternar={() => setCiente(!ciente)}>
        Entendo que não dá para desfazer nem recuperar meus registros.
      </Caixa>
      {erro ? <Mensagem tipo="erro">{erro}</Mensagem> : null}
      <Botao titulo="Excluir minha conta" onPress={() => void enviar()} carregando={enviando} />
      {usuario ? (
        <Botao titulo="Manter minha conta" variante="texto" onPress={() => (router.canGoBack() ? router.back() : router.replace("/hoje"))} />
      ) : (
        <Botao titulo="Esqueci minha senha" variante="texto" onPress={() => router.push("/recuperar-senha")} />
      )}
    </Tela>
  );
}
