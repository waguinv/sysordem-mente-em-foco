/**
 * Identidade visual própria do Mente em Foco (não usa as cores SysOrdem — ver docs/DECISOES.md).
 * Tons calmos e quentes, contraste de texto ≥ 4,5:1 (WCAG AA) e alvos de toque ≥ 48 px.
 */
export const cores = {
  fundo: "#F4F1EA",
  superficie: "#FFFFFF",
  texto: "#1F2A2E",
  textoSuave: "#4F5E63",
  borda: "#D6CFC0",
  primaria: "#2F6F62",
  primariaTexto: "#FFFFFF",
  ajuda: "#9C3D2E",
  ajudaTexto: "#FFFFFF",
  erroFundo: "#FBE9E6",
  erroTexto: "#8A2F22",
  avisoFundo: "#FFF5D9",
  avisoTexto: "#6B4E00",
  sucessoFundo: "#E3F1EC",
  sucessoTexto: "#1E5446",
} as const;

export const espaco = { xs: 4, sm: 8, md: 16, lg: 24, xl: 32 } as const;

export const fonte = { pequena: 14, normal: 17, grande: 20, titulo: 26 } as const;

export const ALVO_TOQUE = 48;
export const LARGURA_MAXIMA = 560;
