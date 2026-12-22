import { z } from "zod";

import { loginSchema, SENHA_MAX } from "./auth.js";

/** Exclusão de conta (MEF-CFG-02): desativada na hora; os dados são apagados de vez depois deste prazo. */
export const DIAS_ATE_APAGAR_CONTA = 7;

/** Prazo máximo, contado do pedido, para os dados sumirem também das cópias de segurança. */
export const DIAS_ATE_SAIR_DOS_BACKUPS = 30;

/** Pelo app, com a conta aberta: pede a senha de novo. */
export const excluirContaSchema = z.object({ password: z.string({ error: "Informe a senha." }).min(1, "Informe a senha.").max(SENHA_MAX) });
export type ExcluirContaEntrada = z.infer<typeof excluirContaSchema>;

/** Pela página pública, sem estar com a conta aberta: e-mail e senha. */
export const excluirContaPublicaSchema = loginSchema;
export type ExcluirContaPublicaEntrada = z.infer<typeof excluirContaPublicaSchema>;

export interface ExclusaoResposta {
  /** dia local (AAAA-MM-DD) até quando tudo estará apagado do sistema */
  purgeDate: string;
}
