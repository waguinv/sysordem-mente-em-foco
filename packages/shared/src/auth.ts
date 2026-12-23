import { z } from "zod";

/** Limites de senha: longas o bastante para resistir a tentativa e erro, sem regras confusas de símbolo. */
export const SENHA_MIN = 10;
export const SENHA_MAX = 128;

const email = z
  .string({ error: "Informe o e-mail." })
  .trim()
  .toLowerCase()
  .pipe(z.email("Informe um e-mail válido.").max(254, "E-mail longo demais."));

const senha = z
  .string({ error: "Informe a senha." })
  .min(SENHA_MIN, `A senha precisa ter pelo menos ${SENHA_MIN} caracteres.`)
  .max(SENHA_MAX, `A senha pode ter no máximo ${SENHA_MAX} caracteres.`);

export const cadastroSchema = z.object({
  email,
  password: senha,
  displayName: z.string().trim().min(1, "Informe como quer ser chamado(a).").max(60, "Nome longo demais."),
  timezone: z.string().trim().min(1).max(64).default("America/Sao_Paulo"),
  ageConfirmed: z.literal(true, { error: "É preciso confirmar que você tem 18 anos ou mais." }),
  termsVersion: z.string().trim().min(1, "É preciso aceitar os termos de uso.").max(20),
  privacyVersion: z.string().trim().min(1, "É preciso ler o aviso de privacidade.").max(20),
});
export type CadastroEntrada = z.infer<typeof cadastroSchema>;

export const loginSchema = z.object({ email, password: z.string().min(1, "Informe a senha.").max(SENHA_MAX) });
export type LoginEntrada = z.infer<typeof loginSchema>;

export const refreshSchema = z.object({ refreshToken: z.string().min(20).max(512) });
export type RefreshEntrada = z.infer<typeof refreshSchema>;

/**
 * Cabeçalho que a versão web manda em toda chamada. Com ele, o token de renovação vai num cookie que o código da
 * página não consegue ler, e nunca no corpo da resposta. Outro site não consegue mandar este cabeçalho.
 */
export const CABECALHO_CLIENTE = "x-mef-cliente";
export const CLIENTE_WEB = "web";

export const esqueciSenhaSchema = z.object({ email });
export type EsqueciSenhaEntrada = z.infer<typeof esqueciSenhaSchema>;

export const redefinirSenhaSchema = z.object({ token: z.string().min(20).max(512), password: senha });
export type RedefinirSenhaEntrada = z.infer<typeof redefinirSenhaSchema>;

/** Resposta de login/cadastro/refresh. */
export interface TokensResposta {
  accessToken: string;
  /** vazio na versão web (vai no cookie) */
  refreshToken: string;
  /** segundos até o token de acesso expirar */
  expiresIn: number;
}

export interface UsuarioResposta {
  id: string;
  email: string;
  displayName: string;
  timezone: string;
}
