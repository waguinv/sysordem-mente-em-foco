import { type CanActivate, createParamDecorator, type ExecutionContext, HttpStatus, Injectable } from "@nestjs/common";
import type { Request } from "express";

import { erroApi } from "../common/error.filter.js";
import { AuthService } from "./auth.service.js";

interface RequestComUsuario extends Request {
  userId?: string;
}

/** Exige token de acesso válido. O id do usuário vem SEMPRE do token, nunca do corpo ou da URL. */
@Injectable()
export class AuthGuard implements CanActivate {
  constructor(private readonly auth: AuthService) {}

  async canActivate(ctx: ExecutionContext): Promise<boolean> {
    const req = ctx.switchToHttp().getRequest<RequestComUsuario>();
    const [tipo, token] = (req.headers.authorization ?? "").split(" ");
    if (tipo !== "Bearer" || !token) throw erroApi(HttpStatus.UNAUTHORIZED, "unauthorized", "Entre na sua conta para continuar.");
    try {
      req.userId = (await this.auth.validarAccess(token)).sub;
      return true;
    } catch {
      throw erroApi(HttpStatus.UNAUTHORIZED, "session_expired", "Sua sessão expirou. Entre de novo.");
    }
  }
}

export const UsuarioId = createParamDecorator((_: unknown, ctx: ExecutionContext): string => {
  const id = ctx.switchToHttp().getRequest<RequestComUsuario>().userId;
  if (!id) throw erroApi(HttpStatus.UNAUTHORIZED, "unauthorized", "Entre na sua conta para continuar.");
  return id;
});
