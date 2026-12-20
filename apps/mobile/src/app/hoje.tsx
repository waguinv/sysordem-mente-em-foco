import { Redirect, router } from "expo-router";

import { Tela } from "../components/tela";
import { Botao, Carregando, Mensagem, Paragrafo, Titulo } from "../components/ui";
import { useAuth } from "../lib/auth";

/** MEF-HOJ-01 — Hoje. Na Fase 0 só a base; o check-in diário chega na Fase 1. */
export default function Hoje() {
  const { carregando, usuario, sair } = useAuth();
  if (carregando) return <Carregando />;
  if (!usuario) return <Redirect href="/entrar" />;

  return (
    <Tela voltar={false}>
      <Titulo>{`Olá, ${usuario.displayName}`}</Titulo>
      <Mensagem tipo="aviso">O check-in diário chega na próxima versão. Sua conta já está pronta.</Mensagem>
      <Paragrafo suave>Teve algum problema com o app? Fale com o suporte.</Paragrafo>
      <Botao titulo="Preciso de ajuda com o app" variante="secundaria" onPress={() => router.push("/suporte")} />
      <Botao titulo="Meus chamados" variante="secundaria" onPress={() => router.push("/suporte/chamados")} />
      <Botao
        titulo="Sair da conta"
        variante="texto"
        onPress={() => void sair().then(() => router.replace("/"))}
      />
    </Tela>
  );
}
