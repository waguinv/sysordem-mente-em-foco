-- Protocolo de retomada (Fase 1): obstáculos, horário de retomada e texto v2 do consentimento (RASCUNHO até revisão jurídica).
-- Só cria tabela, coluna opcional e travas; não altera nem apaga dados existentes.

-- CreateEnum
CREATE TYPE "ObstacleCategory" AS ENUM ('technical', 'uncertainty', 'frustration', 'fatigue', 'distraction', 'workload', 'other');

-- AlterTable
ALTER TABLE "tasks" ADD COLUMN     "resume_at" TIMESTAMP(3);

-- CreateTable
CREATE TABLE "obstacles" (
    "id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "task_id" UUID NOT NULL,
    "category" "ObstacleCategory" NOT NULL,
    "description_encrypted" TEXT,
    "next_step" VARCHAR(200) NOT NULL,
    "occurred_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "resolved_at" TIMESTAMP(3),

    CONSTRAINT "obstacles_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "obstacles_task_id_user_id_idx" ON "obstacles"("task_id", "user_id");

-- CreateIndex
CREATE INDEX "obstacles_user_id_occurred_at_idx" ON "obstacles"("user_id", "occurred_at");

-- CreateIndex
CREATE UNIQUE INDEX "tasks_id_user_id_key" ON "tasks"("id", "user_id");

-- AddForeignKey
ALTER TABLE "obstacles" ADD CONSTRAINT "obstacles_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "obstacles" ADD CONSTRAINT "obstacles_task_id_user_id_fkey" FOREIGN KEY ("task_id", "user_id") REFERENCES "tasks"("id", "user_id") ON DELETE CASCADE ON UPDATE CASCADE;


-- No máximo um obstáculo aberto por tarefa; horário de retomada só em tarefa travada.
CREATE UNIQUE INDEX "obstacles_um_aberto_por_tarefa" ON "obstacles"("task_id") WHERE "resolved_at" IS NULL;
ALTER TABLE "tasks" ADD CONSTRAINT "tasks_retomada_check" CHECK ("resume_at" IS NULL OR "status" = 'blocked');

INSERT INTO "legal_documents" ("id", "kind", "version", "published_at", "content_url") VALUES
  ('5e0c4f1a-0000-4000-8000-000000000004', 'wellbeing_records', '2', '2026-12-22T00:00:00Z', 'https://mentefoco.sysordemsaude.com.br/privacidade/v2#registros-de-bem-estar');
