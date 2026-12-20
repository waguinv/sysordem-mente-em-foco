import { randomBytes } from "node:crypto";

import { type ArgumentsHost, Catch, type ExceptionFilter, HttpException, HttpStatus, Logger } from "@nestjs/common";
import type { Response } from "express";

/**
 * Erros padronizados: `{ statusCode, code, message, error_id }`.
 * Erro inesperado vira 500 com mensagem genérica; o log leva só o código curto e o tipo do erro,
 * nunca a mensagem (que pode conter dados do usuário), corpo da requisição, token ou senha.
 */
@Catch()
export class ErrorFilter implements ExceptionFilter {
  private readonly logger = new Logger("Erro");

  catch(exception: unknown, host: ArgumentsHost): void {
    const res = host.switchToHttp().getResponse<Response>();
    const errorId = randomBytes(4).toString("hex");

    if (exception instanceof HttpException) {
      const status = exception.getStatus();
      const body = exception.getResponse();
      const base = typeof body === "object" && body !== null ? (body as Record<string, unknown>) : { message: body };
      res.status(status).json({
        statusCode: status,
        code: typeof base["code"] === "string" ? base["code"] : codigoPadrao(status),
        message: mensagemPadrao(status, base),
        ...(Array.isArray(base["fields"]) ? { fields: base["fields"] } : {}),
        error_id: errorId,
      });
      return;
    }

    const tipo = exception instanceof Error ? exception.constructor.name : typeof exception;
    this.logger.error(`erro inesperado error_id=${errorId} tipo=${tipo}`);
    res.status(HttpStatus.INTERNAL_SERVER_ERROR).json({
      statusCode: 500,
      code: "internal_error",
      message: "Algo deu errado do nosso lado. Tente de novo em instantes.",
      error_id: errorId,
    });
  }
}

function codigoPadrao(status: number): string {
  const mapa: Record<number, string> = {
    400: "bad_request",
    401: "unauthorized",
    403: "forbidden",
    404: "not_found",
    409: "conflict",
    422: "validation_error",
    429: "too_many_requests",
  };
  return mapa[status] ?? "error";
}

/** Erro lançado pelo nosso código, com código e mensagem em pt-BR para o usuário. */
export function erroApi(status: number, code: string, message: string): HttpException {
  return new HttpException({ statusCode: status, code, message, own: true }, status);
}

function mensagemPadrao(status: number, base: Record<string, unknown>): string {
  // só repassamos mensagens escritas por nós (erroApi / ZodPipe); as do framework vêm em inglês
  if ((base["own"] === true || base["code"] === "validation_error") && typeof base["message"] === "string") {
    return base["message"];
  }
  const mapa: Record<number, string> = {
    400: "Requisição inválida.",
    401: "Sua sessão expirou. Entre de novo.",
    403: "Você não tem acesso a este recurso.",
    404: "Não encontrado.",
    409: "Conflito com dados existentes.",
    422: "Confira os campos destacados.",
    429: "Muitas tentativas. Aguarde alguns minutos e tente de novo.",
  };
  return mapa[status] ?? "Não foi possível concluir.";
}
