import {
  EXECUCOES,
  FAIXAS_SONO,
  HUMORES,
  MAX_OBSERVACAO,
  ROTULO_EXECUCAO,
  ROTULO_HUMOR,
  ROTULO_NOTA,
  ROTULO_SONO,
  type CheckinResposta,
  type Execucao,
  type FaixaSono,
  type Humor,
} from "@mef/shared";
import { useState } from "react";

import { ErroApi } from "../lib/api";
import { Botao, Campo, Mensagem, Opcoes, Paragrafo } from "./ui";

export interface DadosFormulario {
  focusScore: number;
  energyScore: number;
  mood: Humor;
  sleepBand: FaixaSono;
  execution: Execucao;
  notes: string | null;
}

const NOTAS = ([1, 2, 3, 4, 5] as const).map((n) => ({ valor: n as number, rotulo: `${n} · ${ROTULO_NOTA[n]}` }));
const opcoesDe = <V extends string>(valores: readonly V[], rotulos: Record<V, string>) => valores.map((v) => ({ valor: v, rotulo: rotulos[v] }));

/**
 * Formulário do check-in (criar e editar). Tudo em toques; a observação é opcional.
 * Mostra no campo certo o erro que a API devolver.
 */
export function FormularioCheckin({
  inicial,
  tituloBotao,
  onSalvar,
}: {
  inicial: CheckinResposta | null;
  tituloBotao: string;
  onSalvar: (dados: DadosFormulario) => Promise<void>;
}) {
  const [foco, setFoco] = useState<number | null>(inicial?.focusScore ?? null);
  const [disposicao, setDisposicao] = useState<number | null>(inicial?.energyScore ?? null);
  const [humor, setHumor] = useState<Humor | null>(inicial?.mood ?? null);
  const [sono, setSono] = useState<FaixaSono | null>(inicial?.sleepBand ?? null);
  const [execucao, setExecucao] = useState<Execucao | null>(inicial?.execution ?? null);
  const [nota, setNota] = useState(inicial?.notes ?? "");
  const [erros, setErros] = useState<Record<string, string>>({});
  const [erroGeral, setErroGeral] = useState<string | null>(null);
  const [salvando, setSalvando] = useState(false);

  async function salvar() {
    const faltando: Record<string, string> = {};
    if (foco === null) faltando["focusScore"] = "Escolha o foco de 1 a 5.";
    if (disposicao === null) faltando["energyScore"] = "Escolha a disposição de 1 a 5.";
    if (humor === null) faltando["mood"] = "Escolha como você se sentiu.";
    if (sono === null) faltando["sleepBand"] = "Escolha quanto dormiu.";
    if (execucao === null) faltando["execution"] = "Escolha como foi a execução.";
    setErros(faltando);
    setErroGeral(null);
    if (foco === null || disposicao === null || humor === null || sono === null || execucao === null) {
      setErroGeral("Faltam algumas respostas. Confira os campos destacados.");
      return;
    }
    setSalvando(true);
    try {
      await onSalvar({ focusScore: foco, energyScore: disposicao, mood: humor, sleepBand: sono, execution: execucao, notes: nota.trim() || null });
    } catch (e) {
      if (e instanceof ErroApi && e.campos.length > 0) setErros(Object.fromEntries(e.campos.map((c) => [c.field, c.message])));
      setErroGeral(e instanceof ErroApi ? e.message : "Não foi possível salvar. Tente de novo.");
    } finally {
      setSalvando(false);
    }
  }

  return (
    <>
      <Opcoes rotulo="Como esteve seu foco?" opcoes={NOTAS} valor={foco} onMudar={setFoco} erro={erros["focusScore"]} />
      <Opcoes rotulo="E sua disposição?" opcoes={NOTAS} valor={disposicao} onMudar={setDisposicao} erro={erros["energyScore"]} />
      <Opcoes rotulo="Como você se sentiu?" opcoes={opcoesDe(HUMORES, ROTULO_HUMOR)} valor={humor} onMudar={setHumor} erro={erros["mood"]} />
      <Opcoes rotulo="Quanto dormiu?" opcoes={opcoesDe(FAIXAS_SONO, ROTULO_SONO)} valor={sono} onMudar={setSono} erro={erros["sleepBand"]} />
      <Opcoes
        rotulo="Como foi a execução do que planejou?"
        opcoes={opcoesDe(EXECUCOES, ROTULO_EXECUCAO)}
        valor={execucao}
        onMudar={setExecucao}
        erro={erros["execution"]}
      />
      <Campo
        rotulo="Observação (opcional)"
        value={nota}
        onChangeText={setNota}
        multiline
        maxLength={MAX_OBSERVACAO}
        placeholder="Algo que queira lembrar sobre hoje"
        erro={erros["notes"]}
      />
      <Paragrafo suave>A observação fica guardada criptografada e só você vê.</Paragrafo>
      {erroGeral ? <Mensagem tipo="erro">{erroGeral}</Mensagem> : null}
      <Botao titulo={tituloBotao} carregando={salvando} onPress={() => void salvar()} />
    </>
  );
}
