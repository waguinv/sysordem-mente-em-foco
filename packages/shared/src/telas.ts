import { NOME_APP, SIGLA_APP } from "./app.js";

/**
 * Catálogo de telas do Mente em Foco, no padrão de suporte SysOrdem (`MEF-MOD-NN`).
 * O catálogo guarda só `MOD-NN`; a sigla (MEF) entra na hora de mostrar e de enviar.
 * Toda rota nova do app (apps/mobile/app) precisa entrar aqui: o teste do app acusa rota sem código.
 * Códigos nunca mudam nem são reaproveitados, mesmo quando a tela sai do app.
 */
export interface Tela {
  /** "CHK-01": 3 letras do módulo + 2 dígitos */
  codigo: string;
  /** rota no formato do Expo Router ("/historico/[id]"); null = tela mostrada sem rota própria */
  rota: string | null;
  nome: string;
  modulo: string;
}

const T = (codigo: string, rota: string | null, nome: string, modulo: string): Tela => ({ codigo, rota, nome, modulo });

export const TELAS: readonly Tela[] = [
  T("BOA-01", "/", "Boas-vindas", "Boas-vindas"),
  T("AUT-01", "/entrar", "Entrar", "Acesso"),
  T("AUT-02", "/cadastro", "Criar conta", "Acesso"),
  T("AUT-03", "/recuperar-senha", "Recuperar senha", "Acesso"),
  T("AUT-04", "/redefinir-senha", "Criar nova senha", "Acesso"),
  T("AJU-01", "/ajuda-agora", "Ajuda agora", "Ajuda"),
  T("HOJ-01", "/hoje", "Hoje", "Hoje"),
  T("CON-01", "/consentimentos", "Consentimentos", "Consentimentos"),
  T("CHK-01", "/checkin", "Check-in do dia", "Check-in"),
  T("HIS-01", "/historico", "Histórico", "Histórico"),
  T("HIS-02", "/historico/[id]", "Detalhe do check-in", "Histórico"),
  T("PRO-01", "/projetos", "Projetos", "Projetos"),
  T("PRO-02", "/projetos/[id]", "Projeto e tarefas", "Projetos"),
  T("PRO-03", "/projetos/tarefa/[id]", "Tarefa", "Projetos"),
  T("RET-01", "/retomada/[id]", "Retomada", "Retomada"),
  T("PAI-01", "/painel", "Painel de 7 dias", "Painel"),
  T("CFG-01", "/configuracoes", "Configurações", "Configurações"),
  T("CFG-02", "/excluir-conta", "Excluir conta", "Configurações"),
  T("SUP-01", "/suporte", "Preciso de ajuda", "Suporte"),
  T("SUP-02", "/suporte/chamados", "Meus chamados", "Suporte"),
  T("ERR-01", null, "Erro inesperado", "Erro"),
];

export const TELA_ERRO = TELAS.find((t) => t.codigo === "ERR-01")!;

/** Código completo, como o usuário vê e o suporte procura: "MEF-CHK-01". */
export const codigoCompleto = (t: Tela): string => `${SIGLA_APP}-${t.codigo}`;

function casa(rota: string, caminho: string): boolean {
  const r = rota.split("/");
  const c = caminho.split("/");
  return r.length === c.length && r.every((seg, i) => (seg.startsWith("[") ? c[i] !== "" : seg === c[i]));
}

const parametros = (rota: string): number => rota.split("/").filter((s) => s.startsWith("[")).length;

/** Tela do endereço atual; rota fixa ganha da rota com parâmetro. */
export function telaDoEndereco(pathname: string): Tela | null {
  const caminho = (pathname.split(/[?#]/)[0] ?? "").replace(/\/+$/, "") || "/";
  const achadas = TELAS.filter((t) => t.rota !== null && casa(t.rota, caminho));
  return achadas.sort((a, b) => parametros(a.rota!) - parametros(b.rota!))[0] ?? null;
}

export interface DadosSuporte {
  tela: Tela | null;
  versao: string | null;
  plataforma: string;
  quando: Date;
  erro?: string;
}

const doisDigitos = (n: number): string => String(n).padStart(2, "0");

/**
 * Texto copiado pelo selo para o suporte. Só identificadores técnicos: a rota vai como modelo
 * (sem id de registro) e nunca leva token, senha, e-mail ou dado de bem-estar.
 */
export function informacoesSuporte(d: DadosSuporte): string {
  const q = d.quando;
  const data = `${doisDigitos(q.getDate())}/${doisDigitos(q.getMonth() + 1)}/${q.getFullYear()} ${doisDigitos(q.getHours())}:${doisDigitos(q.getMinutes())}`;
  const linhas = [
    `Aplicação: ${NOME_APP} (${SIGLA_APP})`,
    `Versão: ${d.versao ?? "desconhecida"}`,
    `Tela: ${d.tela ? `${codigoCompleto(d.tela)} · ${d.tela.nome}` : "sem código"}`,
    `Rota: ${d.tela?.rota ?? "—"}`,
    `Plataforma: ${d.plataforma}`,
    `Quando: ${data}`,
  ];
  if (d.erro) linhas.push(`Código do erro: ${d.erro}`);
  return linhas.join("\n");
}

/** Fonte de bytes aleatórios: `crypto.getRandomValues` no app (expo-crypto) e no Node. */
export type GeradorAleatorio = (bytes: Uint8Array) => Uint8Array;

/** Código curto de erro (8 caracteres hexadecimais) mostrado na tela de erro e registrado no log. */
export function novoCodigoErro(gerar: GeradorAleatorio): string {
  return Array.from(gerar(new Uint8Array(4)), (b) => b.toString(16).padStart(2, "0")).join("");
}
