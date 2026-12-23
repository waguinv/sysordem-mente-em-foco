import { Module } from "@nestjs/common";
import { APP_FILTER, APP_GUARD } from "@nestjs/core";
import { JwtModule } from "@nestjs/jwt";
import { minutes, normalizeIp, ThrottlerGuard, ThrottlerModule } from "@nestjs/throttler";
import type { Request } from "express";

import { AuditRetentionService } from "./audit/audit-retention.service.js";
import { AuditService } from "./audit/audit.service.js";
import { AuthController } from "./auth/auth.controller.js";
import { AuthGuard } from "./auth/auth.guard.js";
import { AuthService } from "./auth/auth.service.js";
import { CheckinController, ConsentController } from "./checkin/checkin.controller.js";
import { CheckinService } from "./checkin/checkin.service.js";
import { ConsentService } from "./checkin/consent.service.js";
import { SyncController } from "./checkin/sync.controller.js";
import { criarEmailSender, EmailSender } from "./auth/email.sender.js";
import { SessaoWeb } from "./auth/sessao-web.js";
import { ErrorFilter } from "./common/error.filter.js";
import { ENV, type Env } from "./config/env.js";
import { DashboardController } from "./dashboard/dashboard.controller.js";
import { DashboardService } from "./dashboard/dashboard.service.js";
import { HealthController } from "./health/health.controller.js";
import { MeController } from "./me/me.controller.js";
import { AccountDeletionController } from "./privacy/account-deletion.controller.js";
import { AccountDeletionService } from "./privacy/account-deletion.service.js";
import { PrismaService } from "./prisma/prisma.service.js";
import { ObstaclesService } from "./projects/obstacles.service.js";
import { ObstaclesController, ProjectsController, TasksController } from "./projects/projects.controller.js";
import { ProjectsService } from "./projects/projects.service.js";
import { SupportController } from "./support/support.controller.js";
import { SupportService } from "./support/support.service.js";

/** E-mail citado no corpo (login, recuperação), usado para limitar tentativas por conta. */
function emailDoCorpo(req: Request): string | null {
  const body: unknown = req.body;
  const email = typeof body === "object" && body !== null ? (body as Record<string, unknown>)["email"] : undefined;
  return typeof email === "string" ? email.trim().toLowerCase().slice(0, 254) : null;
}

export function criarAppModule(env: Env) {
  @Module({
    imports: [
      JwtModule.register({ secret: env.JWT_ACCESS_SECRET }),
      ThrottlerModule.forRoot([
        { name: "default", ttl: minutes(1), limit: 100, skipIf: () => env.NODE_ENV === "test" },
        {
          name: "account",
          ttl: minutes(15),
          limit: 5,
          skipIf: (ctx) => env.NODE_ENV === "test" || !emailDoCorpo(ctx.switchToHttp().getRequest<Request>()),
          getTracker: (req) => `${emailDoCorpo(req as Request)}|${normalizeIp((req as Request).ip ?? "")}`,
        },
      ]),
    ],
    controllers: [HealthController, AuthController, MeController, SupportController, ConsentController, CheckinController, SyncController, ProjectsController, TasksController, ObstaclesController, DashboardController, AccountDeletionController],
    providers: [
      { provide: ENV, useValue: env },
      PrismaService,
      AuditService,
      AuditRetentionService,
      AuthService,
      AuthGuard,
      SessaoWeb,
      SupportService,
      ConsentService,
      CheckinService,
      ProjectsService,
      ObstaclesService,
      DashboardService,
      AccountDeletionService,
      { provide: EmailSender, useFactory: () => criarEmailSender(env) },
      { provide: APP_GUARD, useClass: ThrottlerGuard },
      { provide: APP_FILTER, useClass: ErrorFilter },
    ],
  })
  class AppModule {}
  return AppModule;
}
