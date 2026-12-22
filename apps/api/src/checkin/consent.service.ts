import type { ConsentimentoEntrada, ConsentimentoResposta, FinalidadeConsentimento } from "@mef/shared";
import { HttpStatus, Injectable } from "@nestjs/common";

import { AuditService } from "../audit/audit.service.js";
import { erroApi } from "../common/error.filter.js";
import { PrismaService } from "../prisma/prisma.service.js";

/** Consentimentos de finalidade sensível (LGPD art. 11), cada um ligado à versão exata do texto aceito. */
@Injectable()
export class ConsentService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
  ) {}

  async listar(userId: string): Promise<ConsentimentoResposta[]> {
    const ativos = await this.prisma.consent.findMany({
      where: { userId, revokedAt: null, purpose: { in: ["wellbeing_records"] } },
      include: { legalDocument: true },
      orderBy: { grantedAt: "desc" },
    });
    return ativos.map((c) => ({
      purpose: c.purpose as FinalidadeConsentimento,
      version: c.legalDocument.version,
      grantedAt: c.grantedAt.toISOString(),
    }));
  }

  /** Aceita (na versão informada) ou retira. Aceitar de novo a mesma versão não duplica. */
  async definir(userId: string, dados: ConsentimentoEntrada): Promise<ConsentimentoResposta[]> {
    if (dados.granted) {
      const doc = await this.prisma.legalDocument.findUnique({ where: { kind_version: { kind: dados.purpose, version: dados.version } } });
      if (!doc) throw erroApi(HttpStatus.UNPROCESSABLE_ENTITY, "legal_document_not_found", "Versão do texto não encontrada. Atualize o app.");
      const ativo = await this.prisma.consent.findFirst({ where: { userId, purpose: dados.purpose, legalDocumentId: doc.id, revokedAt: null } });
      if (!ativo) {
        await this.prisma.$transaction([
          this.prisma.consent.updateMany({ where: { userId, purpose: dados.purpose, revokedAt: null }, data: { revokedAt: new Date() } }),
          this.prisma.consent.create({ data: { userId, purpose: dados.purpose, legalDocumentId: doc.id } }),
        ]);
        await this.audit.registrar("consent_granted", { userId, resourceType: "consent", metadata: { purpose: dados.purpose, version: doc.version } });
      }
    } else {
      const r = await this.prisma.consent.updateMany({ where: { userId, purpose: dados.purpose, revokedAt: null }, data: { revokedAt: new Date() } });
      if (r.count > 0) await this.audit.registrar("consent_revoked", { userId, resourceType: "consent", metadata: { purpose: dados.purpose } });
    }
    return this.listar(userId);
  }

  /** Com `versao`, só vale o aceite daquela versão do texto. */
  async temAtivo(userId: string, purpose: FinalidadeConsentimento, versao?: string): Promise<boolean> {
    const where = { userId, purpose, revokedAt: null, ...(versao ? { legalDocument: { version: versao } } : {}) };
    return (await this.prisma.consent.count({ where })) > 0;
  }
}
