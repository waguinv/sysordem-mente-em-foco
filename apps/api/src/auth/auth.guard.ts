import { type CanActivate, createParamDecorator, type ExecutionContext, HttpStatus, Injectable } from "@nestjs/common";
import type { Request } from "express";

import { erroApi } from "../common/error.filter.js";
import { usuarioAtivo } from "../common/usuario-ativo.js";
import { PrismaService } from "../prisma/prisma.service.js";
import { AuthService } from "./auth.service.js";

interface RequestComUsuario extends Request {
  userId?: string;
}

/** Exige token de acesso válido e conta ativa (conta excluída perde o acesso na hora, mesmo com token ainda válido). O id do usuário vem SEMPRE do token, nunca do corpo ou da URL. */
@Injectable()
export class AuthGuard implements CanActivate {
  constructor(
    private readonly auth: AuthService,
    private readonly prisma: PrismaService,
  ) {}

  async canActivate(ctx: ExecutionContext): Promise<boolean> {
    const req = ctx.switchToHttp().getRequest<RequestComUsuario>();
    const [tipo, token] = (req.headers.authorization ?? "").split(" ");
    if (tipo !== "Bearer" || !token) throw erroApi(HttpStatus.UNAUTHORIZED, "unauthorized", "Entre na sua conta para continuar.");
    let userId: string;
    try {
      userId = (await this.auth.validarAccess(token)).sub;
    } catch {
      throw erroApi(HttpStatus.UNAUTHORIZED, "session_expired", "Sua sessão expirou. Entre de novo.");
    }
    await usuarioAtivo(this.prisma, userId);
    req.userId = userId;
    return true;
  }
}

export const UsuarioId = createParamDecorator((_: unknown, ctx: ExecutionContext): string => {
  const id = ctx.switchToHttp().getRequest<RequestComUsuario>().userId;
  if (!id) throw erroApi(HttpStatus.UNAUTHORIZED, "unauthorized", "Entre na sua conta para continuar.");
  return id;
});
