import { Redirect, router } from "expo-router";

import { Tela } from "../components/tela";
import { Botao, Carregando, Paragrafo, Titulo } from "../components/ui";
import { useAuth } from "../lib/auth";

/** MEF-BOA-01 — Boas-vindas e limites do app. */
export default function BoasVindas() {
  const { carregando, usuario } = useAuth();
  if (carregando) return <Carregando texto="Abrindo o Mente em Foco…" />;
  if (usuario) return <Redirect href="/hoje" />;

  return (
    <Tela voltar={false}>
      <Titulo>Mente em Foco</Titulo>
      <Paragrafo>Registre seu dia em poucos segundos, acompanhe seu foco e sua energia e retome seus projetos com passos pequenos.</Paragrafo>
      <Paragrafo suave>
        O Mente em Foco é uma ferramenta de acompanhamento pessoal. Ele não faz diagnóstico, não substitui profissionais de saúde e não é um
        serviço de emergência. É para maiores de 18 anos.
      </Paragrafo>
      <Botao titulo="Criar conta" onPress={() => router.push("/cadastro")} />
      <Botao titulo="Já tenho conta" variante="secundaria" onPress={() => router.push("/entrar")} />
    </Tela>
  );
}
