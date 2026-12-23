import { CABECALHO_CLIENTE, CLIENTE_WEB, refreshSchema, type TokensResposta } from "@mef/shared";
import { HttpStatus, Inject, Injectable } from "@nestjs/common";
import type { CookieOptions, Request, Response } from "express";

import { erroApi } from "../common/error.filter.js";
import { ZodPipe } from "../common/zod.pipe.js";
import { ENV, type Env } from "../config/env.js";

/**
 * Sessão da versão web: o token de renovação vai num cookie HttpOnly (o código da página não lê) em vez do corpo.
 * O cookie só é aceito junto do cabeçalho do app: outro site, mesmo um subdomínio vizinho, não consegue mandá-lo
 * sem permissão de CORS, que esta API não dá a ninguém.
 */
@Injectable()
export class SessaoWeb {
  private readonly seguro: boolean;
  private readonly nome: string;
  private readonly pipe = new ZodPipe(refreshSchema);

  constructor(@Inject(ENV) env: Env) {
    this.seguro = env.NODE_ENV === "production";
    // "__Host-": o navegador recusa se um subdomínio vizinho tentar gravar um cookie com este nome
    this.nome = this.seguro ? "__Host-mef_sessao" : "mef_sessao";
  }

  eWeb(req: Request): boolean {
    return req.headers[CABECALHO_CLIENTE] === CLIENTE_WEB;
  }

  temCookie(req: Request): boolean {
    return this.doCookie(req) !== null;
  }

  /** Token de renovação: do cookie na web; do corpo no celular. */
  ler(req: Request, corpo: unknown): string {
    if (!this.eWeb(req)) return this.pipe.transform(corpo).refreshToken;
    const token = this.doCookie(req);
    if (!token) throw erroApi(HttpStatus.UNAUTHORIZED, "session_expired", "Sua sessão expirou. Entre de novo.");
    return token;
  }

  entregar(req: Request, res: Response, t: TokensResposta): TokensResposta {
    res.setHeader("Cache-Control", "no-store");
    if (!this.eWeb(req)) return t;
    // sem validade: dura até fechar o navegador, para não deixar a conta aberta em computador compartilhado
    res.cookie(this.nome, t.refreshToken, this.opcoes());
    return { ...t, refreshToken: "" };
  }

  limpar(req: Request, res: Response): void {
    if (this.eWeb(req)) res.clearCookie(this.nome, this.opcoes());
  }

  private opcoes(): CookieOptions {
    return { httpOnly: true, secure: this.seguro, sameSite: "strict", path: "/" };
  }

  private doCookie(req: Request): string | null {
    for (const parte of (req.headers.cookie ?? "").split(";")) {
      const i = parte.indexOf("=");
      if (i < 0 || parte.slice(0, i).trim() !== this.nome) continue;
      const r = refreshSchema.safeParse({ refreshToken: parte.slice(i + 1).trim() });
      return r.success ? r.data.refreshToken : null;
    }
    return null;
  }
}
