import {
  CATEGORIAS_OBSTACULO,
  contar,
  dataLocalHoje,
  DIAS_PAINEL,
  EXECUCOES,
  FAIXAS_SONO,
  HUMORES,
  media,
  somarDias,
  type PainelResposta,
} from "@mef/shared";
import { Injectable } from "@nestjs/common";

import { usuarioAtivo } from "../common/usuario-ativo.js";
import { PrismaService } from "../prisma/prisma.service.js";

/** Resumo descritivo dos últimos dias, no fuso da pessoa. Não lê nem devolve textos livres. */
@Injectable()
export class DashboardService {
  constructor(private readonly prisma: PrismaService) {}

  async obter(userId: string, agora: Date = new Date()): Promise<PainelResposta> {
    const { timezone } = await usuarioAtivo(this.prisma, userId);
    const to = dataLocalHoje(timezone, agora);
    const from = somarDias(to, -(DIAS_PAINEL - 1));
    // busca com folga de um dia e confere pelo dia local, para não errar perto da meia-noite
    const desde = new Date(`${somarDias(from, -1)}T00:00:00Z`);
    const noPeriodo = (d: Date | null): boolean => {
      if (!d) return false;
      const dia = dataLocalHoje(timezone, d);
      return dia >= from && dia <= to;
    };

    const [checkins, tarefas, obstaculos] = await Promise.all([
      this.prisma.dailyCheckin.findMany({
        where: { userId, localDate: { gte: new Date(`${from}T00:00:00Z`), lte: new Date(`${to}T00:00:00Z`) } },
        select: { localDate: true, focusScore: true, energyScore: true, mood: true, sleepBand: true, execution: true },
      }),
      this.prisma.task.findMany({ where: { userId, completedAt: { gte: desde } }, select: { completedAt: true } }),
      this.prisma.obstacle.findMany({
        where: { userId, OR: [{ occurredAt: { gte: desde } }, { resolvedAt: { gte: desde } }] },
        select: { category: true, occurredAt: true, resolvedAt: true },
      }),
    ]);

    const porDia = new Map(checkins.map((c) => [c.localDate.toISOString().slice(0, 10), c]));
    const days = Array.from({ length: DIAS_PAINEL }, (_, i) => {
      const date = somarDias(from, i);
      const c = porDia.get(date);
      return { date, focusScore: c?.focusScore ?? null, energyScore: c?.energyScore ?? null };
    });

    return {
      from,
      to,
      days,
      checkins: checkins.length,
      focusAverage: media(days.map((d) => d.focusScore)),
      energyAverage: media(days.map((d) => d.energyScore)),
      mood: contar(HUMORES, checkins.map((c) => c.mood)),
      sleep: contar(FAIXAS_SONO, checkins.map((c) => c.sleepBand)),
      execution: contar(EXECUCOES, checkins.map((c) => c.execution)),
      tasksDone: tarefas.filter((t) => noPeriodo(t.completedAt)).length,
      obstacles: contar(CATEGORIAS_OBSTACULO, obstaculos.filter((o) => noPeriodo(o.occurredAt)).map((o) => o.category)),
      resumed: obstaculos.filter((o) => noPeriodo(o.resolvedAt)).length,
    };
  }
}
