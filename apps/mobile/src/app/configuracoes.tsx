import { Redirect, router } from "expo-router";

import { LembreteDiario } from "../components/lembrete-diario";
import { Tela } from "../components/tela";
import { Botao, Carregando, Paragrafo, Titulo } from "../components/ui";
import { useAuth } from "../lib/auth";

/** MEF-CFG-01 — Configurações: lembrete, consentimentos e conta. */
export default function Configuracoes() {
  const { carregando, usuario } = useAuth();
  if (carregando) return <Carregando />;
  if (!usuario) return <Redirect href="/entrar" />;

  return (
    <Tela>
      <Titulo>Configurações</Titulo>
      <Paragrafo suave>{`Conta: ${usuario.email}`}</Paragrafo>
      <LembreteDiario dono={usuario.id} />
      <Botao titulo="Meus consentimentos" variante="secundaria" onPress={() => router.push("/consentimentos")} />
      <Botao titulo="Excluir minha conta" variante="secundaria" onPress={() => router.push("/excluir-conta")} />
    </Tela>
  );
}
