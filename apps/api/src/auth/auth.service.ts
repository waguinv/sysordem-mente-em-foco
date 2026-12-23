import { randomUUID } from "node:crypto";

import type {
  CadastroEntrada,
  EsqueciSenhaEntrada,
  LoginEntrada,
  RedefinirSenhaEntrada,
  TokensResposta,
} from "@mef/shared";
import { HttpStatus, Inject, Injectable, Logger } from "@nestjs/common";
import { JwtService } from "@nestjs/jwt";

import { AuditService } from "../audit/audit.service.js";
import { erroApi } from "../common/error.filter.js";
import { ENV, type Env } from "../config/env.js";
import { Prisma } from "../generated/prisma/client.js";
import { PrismaService } from "../prisma/prisma.service.js";
import { EmailSender } from "./email.sender.js";
import { conferirSenha, gerarHashSenha, HASH_FALSO } from "./password.js";
import { hashToken, novoTokenOpaco } from "./token.js";

export interface AccessPayload {
  sub: string;
  typ: "access";
}

const REDEFINICAO_VALIDADE_MIN = 30;
/** Na web, recarregar no meio da renovação ou abrir duas abas repete o token anterior sem ser ataque. */
const TOLERANCIA_WEB_MS = 20_000;

@Injectable()
export class AuthService {
  private readonly logger = new Logger("Auth");

  constructor(
    private readonly prisma: PrismaService,
    private readonly jwt: JwtService,
    private readonly audit: AuditService,
    private readonly email: EmailSender,
    @Inject(ENV) private readonly env: Env,
  ) {}

  async cadastrar(dados: CadastroEntrada): Promise<TokensResposta> {
    const [termos, privacidade] = await Promise.all([
      this.prisma.legalDocument.findUnique({ where: { kind_version: { kind: "terms", version: dados.termsVersion } } }),
      this.prisma.legalDocument.findUnique({ where: { kind_version: { kind: "privacy", version: dados.privacyVersion } } }),
    ]);
    if (!termos || !privacidade) {
      throw erroApi(HttpStatus.UNPROCESSABLE_ENTITY, "legal_version_outdated", "Os termos foram atualizados. Abra o app de novo e confira a versão atual.");
    }

    const passwordHash = await gerarHashSenha(dados.password);
    const agora = new Date();
    try {
      const user = await this.prisma.user.create({
        data: {
          email: dados.email,
          passwordHash,
          displayName: dados.displayName,
          timezone: dados.timezone,
          ageConfirmedAt: agora,
          consents: {
            create: [
              { purpose: "terms", legalDocumentId: termos.id, grantedAt: agora },
              { purpose: "privacy", legalDocumentId: privacidade.id, grantedAt: agora },
            ],
          },
        },
      });
      await this.audit.registrar("user_registered", { userId: user.id });
      return this.emitirTokens(user.id, randomUUID());
    } catch (e) {
      if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === "P2002") {
        throw erroApi(
          HttpStatus.CONFLICT,
          "email_unavailable",
          "Não foi possível criar a conta com este e-mail. Se você já tem conta, entre ou recupere a senha.",
        );
      }
      throw e;
    }
  }

  async entrar(dados: LoginEntrada): Promise<TokensResposta> {
    const user = await this.prisma.user.findUnique({ where: { email: dados.email } });
    const ativo = user && !user.deletionRequestedAt ? user : null;
    // compara mesmo sem conta, para o tempo de resposta não revelar se o e-mail existe
    const ok = await conferirSenha(dados.password, ativo?.passwordHash ?? HASH_FALSO);
    if (!ativo || !ok) {
      await this.audit.registrar("login_failed", { userId: ativo?.id ?? null });
      throw erroApi(HttpStatus.UNAUTHORIZED, "invalid_credentials", "E-mail ou senha incorretos.");
    }
    await this.audit.registrar("login_succeeded", { userId: ativo.id });
    return this.emitirTokens(ativo.id, randomUUID());
  }

  /** Troca o refresh token por um novo (rotação). Reuso de token já trocado revoga a família inteira. */
  async renovar(refreshToken: string, web = false): Promise<TokensResposta> {
    const sessao = await this.prisma.session.findUnique({ where: { refreshTokenHash: hashToken(refreshToken) }, include: { user: true } });
    const expirada = erroApi(HttpStatus.UNAUTHORIZED, "session_expired", "Sua sessão expirou. Entre de novo.");
    if (!sessao || sessao.user.deletionRequestedAt) throw expirada;

    if (sessao.revokedAt && web && (await this.repetidoHaPouco(sessao.id))) return this.emitirTokens(sessao.userId, sessao.familyId);
    if (sessao.revokedAt) {
      await this.prisma.session.updateMany({ where: { familyId: sessao.familyId, revokedAt: null }, data: { revokedAt: new Date() } });
      await this.audit.registrar("refresh_reuse_detected", { userId: sessao.userId });
      throw expirada;
    }
    if (sessao.expiresAt <= new Date()) throw expirada;

    const tokens = await this.emitirTokens(sessao.userId, sessao.familyId);
    const nova = await this.prisma.session.findUniqueOrThrow({ where: { refreshTokenHash: hashToken(tokens.refreshToken) } });
    // só uma renovação concorrente vence; a outra vira reuso
    const trocada = await this.prisma.session.updateMany({
      where: { id: sessao.id, revokedAt: null },
      data: { revokedAt: new Date(), replacedById: nova.id },
    });
    if (trocada.count === 0 && !(web && (await this.repetidoHaPouco(sessao.id, nova.id)))) {
      await this.prisma.session.updateMany({ where: { familyId: sessao.familyId, revokedAt: null }, data: { revokedAt: new Date() } });
      await this.audit.registrar("refresh_reuse_detected", { userId: sessao.userId });
      throw expirada;
    }
    await this.audit.registrar("session_refreshed", { userId: sessao.userId });
    return tokens;
  }

  /** Trocado por outro há poucos segundos, numa sessão que continua aberta (sair ou trocar a senha fecha todas). */
  private async repetidoHaPouco(id: string, recemCriada?: string): Promise<boolean> {
    const s = await this.prisma.session.findUnique({ where: { id } });
    if (!s?.revokedAt || !s.replacedById || Date.now() - s.revokedAt.getTime() > TOLERANCIA_WEB_MS) return false;
    // a que este pedido acabou de criar não conta: ela não prova que a sessão continua aberta
    const abertas = await this.prisma.session.count({
      where: { familyId: s.familyId, revokedAt: null, expiresAt: { gt: new Date() }, ...(recemCriada ? { id: { not: recemCriada } } : {}) },
    });
    return abertas > 0;
  }

  async sair(refreshToken: string): Promise<void> {
    const sessao = await this.prisma.session.findUnique({ where: { refreshTokenHash: hashToken(refreshToken) } });
    if (!sessao) return;
    await this.prisma.session.updateMany({ where: { familyId: sessao.familyId, revokedAt: null }, data: { revokedAt: new Date() } });
    await this.audit.registrar("logout", { userId: sessao.userId });
  }

  /** Sempre responde igual, exista ou não a conta. Sem e-mail configurado, avisa qualquer pessoa do mesmo jeito. */
  async esqueciSenha(dados: EsqueciSenhaEntrada): Promise<void> {
    if (!this.email.disponivel) {
      throw erroApi(HttpStatus.SERVICE_UNAVAILABLE, "email_unavailable", "A recuperação de senha por e-mail ainda não está disponível. Tente mais tarde.");
    }
    const user = await this.prisma.user.findUnique({ where: { email: dados.email } });
    if (!user || user.deletionRequestedAt) return;
    const token = novoTokenOpaco();
    await this.prisma.passwordResetToken.create({
      data: { userId: user.id, tokenHash: hashToken(token), expiresAt: new Date(Date.now() + REDEFINICAO_VALIDADE_MIN * 60_000) },
    });
    await this.audit.registrar("password_reset_requested", { userId: user.id });
    // depois do "#" o navegador não manda nada ao servidor: o token não aparece nos registros de acesso
    const link = `${this.env.APP_PUBLIC_URL.replace(/\/+$/, "")}/redefinir-senha#token=${token}`;
    // não espera o envio: a demora revelaria que a conta existe
    void this.email.enviarRedefinicaoSenha(user.email, link, REDEFINICAO_VALIDADE_MIN).catch(() => {
      this.logger.error("e-mail de redefinição de senha não enviado");
    });
  }

  async redefinirSenha(dados: RedefinirSenhaEntrada): Promise<void> {
    const invalido = erroApi(HttpStatus.UNPROCESSABLE_ENTITY, "reset_token_invalid", "Este link expirou ou já foi usado. Peça um novo.");
    const registro = await this.prisma.passwordResetToken.findUnique({ where: { tokenHash: hashToken(dados.token) }, include: { user: true } });
    if (!registro || registro.usedAt || registro.expiresAt <= new Date() || registro.user.deletionRequestedAt) throw invalido;
    const passwordHash = await gerarHashSenha(dados.password);
    await this.prisma.$transaction(async (tx) => {
      const agora = new Date();
      // dois usos ao mesmo tempo: só um encontra o link ainda sem uso
      const usado = await tx.passwordResetToken.updateMany({ where: { id: registro.id, usedAt: null }, data: { usedAt: agora } });
      if (usado.count === 0) throw invalido;
      await tx.user.update({ where: { id: registro.userId }, data: { passwordHash } });
      // nova senha encerra as sessões abertas e os outros links pedidos antes
      await tx.passwordResetToken.updateMany({ where: { userId: registro.userId, usedAt: null }, data: { usedAt: agora } });
      await tx.session.updateMany({ where: { userId: registro.userId, revokedAt: null }, data: { revokedAt: agora } });
    });
    await this.audit.registrar("password_reset_completed", { userId: registro.userId });
  }

  async validarAccess(token: string): Promise<AccessPayload> {
    const payload = await this.jwt.verifyAsync<AccessPayload>(token, { algorithms: ["HS256"] });
    if (payload.typ !== "access" || typeof payload.sub !== "string") throw new Error("token inválido");
    return payload;
  }

  private async emitirTokens(userId: string, familyId: string): Promise<TokensResposta> {
    const refreshToken = novoTokenOpaco();
    await this.prisma.session.create({
      data: {
        userId,
        familyId,
        refreshTokenHash: hashToken(refreshToken),
        expiresAt: new Date(Date.now() + this.env.REFRESH_TOKEN_TTL_DAYS * 86_400_000),
      },
    });
    const payload: AccessPayload = { sub: userId, typ: "access" };
    const accessToken = await this.jwt.signAsync(payload, { algorithm: "HS256", expiresIn: this.env.ACCESS_TOKEN_TTL_SECONDS });
    return { accessToken, refreshToken, expiresIn: this.env.ACCESS_TOKEN_TTL_SECONDS };
  }
}
