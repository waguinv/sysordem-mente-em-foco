import type { INestApplication } from "@nestjs/common";
import { NestFactory } from "@nestjs/core";
import type { NestExpressApplication } from "@nestjs/platform-express";
import { DocumentBuilder, SwaggerModule } from "@nestjs/swagger";

import { criarAppModule } from "./app.module.js";
import type { Env } from "./config/env.js";

/** Configuração comum à API real e aos testes de integração. */
export function configurarApp(app: NestExpressApplication, env: Env): INestApplication {
  app.setGlobalPrefix("api/v1");
  app.disable("x-powered-by");
  // atrás do nginx do servidor: o IP real vem do proxy (usado no limite de tentativas)
  app.set("trust proxy", 1);
  app.enableShutdownHooks();
  if (env.NODE_ENV !== "production") {
    const doc = SwaggerModule.createDocument(
      app,
      new DocumentBuilder().setTitle("Mente em Foco API").setVersion(env.APP_VERSION).addBearerAuth().build(),
    );
    SwaggerModule.setup("api/docs", app, doc);
  }
  return app;
}

export async function criarApp(env: Env): Promise<NestExpressApplication> {
  const app = await NestFactory.create<NestExpressApplication>(criarAppModule(env), {
    rawBody: true,
    logger: env.NODE_ENV === "test" ? ["error"] : ["log", "warn", "error"],
  });
  configurarApp(app, env);
  return app;
}
