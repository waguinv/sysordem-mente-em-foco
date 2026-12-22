import { Logger } from "@nestjs/common";
import nodemailer from "nodemailer";

import type { Env } from "../config/env.js";

/** Envio de e-mail (recuperação de senha). Nenhuma implementação registra destino, link ou token em log. */
export abstract class EmailSender {
  /** false: o servidor ainda não tem e-mail configurado, e o app avisa em vez de prometer uma mensagem. */
  abstract readonly disponivel: boolean;
  abstract enviarRedefinicaoSenha(destino: string, link: string, validadeMin: number): Promise<void>;
}

export class EmailSenderDesligado extends EmailSender {
  readonly disponivel = false;

  enviarRedefinicaoSenha(): Promise<void> {
    return Promise.reject(new Error("envio de e-mail não configurado"));
  }
}

const TENTATIVAS = 2;

/** Envia pelo SMTP do provedor escolhido (qualquer um), sempre com conexão cifrada em produção. */
export class EmailSenderSmtp extends EmailSender {
  readonly disponivel = true;
  private readonly logger = new Logger("Email");
  private readonly transporte;
  private readonly esperaMs: number;

  constructor(
    smtp: { host: string; user: string; password: string },
    private readonly remetente: string,
    env: Pick<Env, "NODE_ENV" | "SMTP_PORT">,
  ) {
    super();
    this.esperaMs = env.NODE_ENV === "test" ? 10 : 5_000;
    this.transporte = nodemailer.createTransport({
      host: smtp.host,
      port: env.SMTP_PORT,
      secure: env.SMTP_PORT === 465,
      requireTLS: env.NODE_ENV === "production",
      auth: { user: smtp.user, pass: smtp.password },
      connectionTimeout: 10_000,
      greetingTimeout: 10_000,
      socketTimeout: 15_000,
    });
  }

  async enviarRedefinicaoSenha(destino: string, link: string, validadeMin: number): Promise<void> {
    for (let tentativa = 1; ; tentativa++) {
      try {
        await this.transporte.sendMail({
          from: { name: "Mente em Foco", address: this.remetente },
          to: { name: "", address: destino },
          subject: "Criar uma nova senha",
          text: textoRedefinicao(link, validadeMin),
          html: htmlRedefinicao(link, validadeMin),
        });
        return;
      } catch (e) {
        // só o código do erro: a mensagem do servidor de e-mail costuma repetir o endereço da pessoa
        const { code } = e as { code?: unknown };
        const codigo = typeof code === "string" ? code : "desconhecido";
        const recusado = Number((e as { responseCode?: unknown }).responseCode ?? 0) >= 500;
        this.logger.warn(`falha ao enviar e-mail tentativa=${tentativa} codigo=${codigo}`);
        if (recusado || tentativa >= TENTATIVAS) throw new Error("e-mail não enviado", { cause: codigo });
        await new Promise((r) => setTimeout(r, this.esperaMs));
      }
    }
  }
}

const textoRedefinicao = (link: string, min: number): string => `Olá!

Recebemos um pedido para criar uma nova senha no Mente em Foco. Abra este link em até ${min} minutos:

${link}

O link só funciona uma vez. Se não foi você quem pediu, ignore esta mensagem: sua senha continua a mesma.
`;

/** O link é montado por nós (endereço do app + token base64url), sem nada digitado pela pessoa. */
const htmlRedefinicao = (link: string, min: number): string => `<!doctype html>
<html lang="pt-BR"><body style="margin:0;padding:24px;background:#F4F1EA;color:#1F2A2A;font-family:Arial,sans-serif;font-size:16px;line-height:1.5">
<h1 style="font-size:22px">Criar uma nova senha</h1>
<p>Recebemos um pedido para criar uma nova senha no Mente em Foco. O link vale por ${min} minutos e só funciona uma vez.</p>
<p><a href="${link}" style="display:inline-block;padding:14px 24px;border-radius:12px;background:#2F6F62;color:#ffffff;text-decoration:none;font-weight:bold">Criar nova senha</a></p>
<p>Se não foi você quem pediu, ignore esta mensagem: sua senha continua a mesma.</p>
</body></html>`;

/** Sem as variáveis SMTP_*, a recuperação de senha fica indisponível (e o app diz isso). */
export function criarEmailSender(env: Env): EmailSender {
  if (!env.SMTP_HOST || !env.SMTP_USER || !env.SMTP_PASSWORD || !env.EMAIL_FROM) return new EmailSenderDesligado();
  return new EmailSenderSmtp({ host: env.SMTP_HOST, user: env.SMTP_USER, password: env.SMTP_PASSWORD }, env.EMAIL_FROM, env);
}
