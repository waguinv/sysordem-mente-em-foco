/**
 * Conteúdo da tela "Ajuda agora" e verificação de sofrimento intenso em texto livre.
 *
 * RASCUNHO: textos, contatos e lista de expressões precisam ser revisados e aprovados por profissional
 * de saúde mental habilitado antes de entrar em produção (docs/PROTOCOLO_DE_RISCO.md).
 * Contatos conferidos pela última vez em: 2026-12-20 (conferir a cada versão publicada).
 */

export const AJUDA_REVISADA_POR_PROFISSIONAL = false;

export interface ContatoAjuda {
  titulo: string;
  descricao: string;
  /** número para abrir no discador; o app nunca liga sozinho */
  telefone: string;
  rotuloBotao: string;
}

export const CONTATOS_AJUDA: readonly ContatoAjuda[] = [
  {
    titulo: "Risco imediato à vida",
    descricao: "Ligue para o SAMU ou vá ao pronto-socorro mais próximo.",
    telefone: "192",
    rotuloBotao: "Ligar 192 (SAMU)",
  },
  {
    titulo: "Precisa conversar agora",
    descricao: "CVV: ligação gratuita, 24 horas. Também atende por chat em cvv.org.br.",
    telefone: "188",
    rotuloBotao: "Ligar 188 (CVV)",
  },
  {
    titulo: "Emergência policial",
    descricao: "Se você ou alguém estiver em perigo.",
    telefone: "190",
    rotuloBotao: "Ligar 190 (Polícia)",
  },
];

export const TEXTO_AJUDA = {
  titulo: "Ajuda agora",
  abertura: "Se você está passando por um momento muito difícil, você não precisa enfrentar isso sozinho(a).",
  acompanhamento: "Para acompanhamento, procure a Unidade Básica de Saúde (UBS) ou o CAPS da sua cidade.",
  confianca: "Se puder, avise uma pessoa de confiança.",
  limite: "O Mente em Foco não acompanha esta situação e não avisa ninguém automaticamente.",
} as const;

/**
 * Expressões de sofrimento intenso. Lista inicial mínima, PENDENTE de revisão profissional.
 * A correspondência só oferece a tela de ajuda; nunca bloqueia o registro, nunca é salva nem registrada em log.
 */
const EXPRESSOES: readonly string[] = [
  "quero morrer",
  "vontade de morrer",
  "nao quero mais viver",
  "me matar",
  "tirar minha vida",
  "acabar com tudo",
  "suicidio",
  "suicidar",
  "me machucar",
  "sem saida",
];

/** Minúsculas, sem acento e com espaços simples, para comparar texto livre. */
export function normalizarTexto(texto: string): string {
  return texto
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

/** true quando o texto sugere sofrimento intenso e o app deve oferecer a tela "Ajuda agora". */
export function deveOferecerAjuda(texto: string | null | undefined): boolean {
  if (!texto) return false;
  const t = ` ${normalizarTexto(texto)} `;
  // começo de palavra: "suicidar" também pega "suicidaria"
  return EXPRESSOES.some((e) => t.includes(` ${e}`));
}
