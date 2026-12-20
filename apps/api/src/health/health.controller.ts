import { Controller, Get, Inject } from "@nestjs/common";
import { ApiTags } from "@nestjs/swagger";
import { SkipThrottle } from "@nestjs/throttler";

import { ENV, type Env } from "../config/env.js";
import { PrismaService } from "../prisma/prisma.service.js";

/** Verificação de disponibilidade (usada pela Central SysOrdem). Sem dados de usuário. */
@ApiTags("health")
@SkipThrottle()
@Controller("health")
export class HealthController {
  constructor(
    private readonly prisma: PrismaService,
    @Inject(ENV) private readonly env: Env,
  ) {}

  @Get()
  async health(): Promise<{ status: "ok" | "degraded"; version: string; database: "ok" | "unavailable" }> {
    let database: "ok" | "unavailable" = "ok";
    try {
      await this.prisma.$queryRaw`SELECT 1`;
    } catch {
      database = "unavailable";
    }
    return { status: database === "ok" ? "ok" : "degraded", version: this.env.APP_VERSION, database };
  }
}
