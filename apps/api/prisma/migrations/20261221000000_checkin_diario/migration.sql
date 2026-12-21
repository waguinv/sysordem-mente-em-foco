-- Check-in diário (Fase 1) e texto v1 do consentimento de registros de bem-estar (RASCUNHO até revisão jurídica).
-- Só cria; não altera nem apaga dados existentes.

-- CreateEnum
CREATE TYPE "Mood" AS ENUM ('calm', 'motivated', 'anxious', 'frustrated', 'discouraged', 'other');

-- CreateEnum
CREATE TYPE "SleepBand" AS ENUM ('lt5', 'h5_6', 'h7_8', 'gt8', 'unknown');

-- CreateEnum
CREATE TYPE "Execution" AS ENUM ('completed', 'partial', 'blocked', 'not_started');

-- CreateTable
CREATE TABLE "daily_checkins" (
    "id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "local_date" DATE NOT NULL,
    "focus_score" SMALLINT NOT NULL,
    "energy_score" SMALLINT NOT NULL,
    "mood" "Mood" NOT NULL,
    "sleep_band" "SleepBand" NOT NULL,
    "execution" "Execution" NOT NULL,
    "notes_encrypted" TEXT,
    "client_updated_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "daily_checkins_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "daily_checkins_user_id_local_date_key" ON "daily_checkins"("user_id", "local_date");

-- AddForeignKey
ALTER TABLE "daily_checkins" ADD CONSTRAINT "daily_checkins_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;


-- Notas de 1 a 5 conferidas também no banco.
ALTER TABLE "daily_checkins" ADD CONSTRAINT "daily_checkins_focus_score_check" CHECK ("focus_score" BETWEEN 1 AND 5);
ALTER TABLE "daily_checkins" ADD CONSTRAINT "daily_checkins_energy_score_check" CHECK ("energy_score" BETWEEN 1 AND 5);

INSERT INTO "legal_documents" ("id", "kind", "version", "published_at", "content_url") VALUES
  ('5e0c4f1a-0000-4000-8000-000000000003', 'wellbeing_records', '1', '2026-12-20T00:00:00Z', 'https://mentefoco.sysordemsaude.com.br/privacidade/v1#registros-de-bem-estar');
