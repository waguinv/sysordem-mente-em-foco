# Modelo de dados inicial

Entidades sugeridas. **Nomes e valores em inglês no banco**; a tradução para pt-BR fica só na interface.
Ids gerados no celular (UUID) são aceitos nas entidades criadas offline (check-in, tarefa, obstáculo), para permitir sincronização sem duplicar.

## User
- id UUID PK
- email unique
- email_verified_at nullable
- password_hash (argon2id; login próprio — ver `DECISOES.md`)
- display_name
- timezone
- age_confirmed_at (confirmação de 18+ no cadastro; não guardamos data de nascimento)
- ai_enabled boolean default false
- created_at, updated_at
- deletion_requested_at nullable (conta desativada na hora; apagada de vez 7 dias depois, por rotina de hora em hora)

## Session (refresh tokens)
- id UUID
- user_id FK
- refresh_token_hash (nunca o token em texto)
- family_id (para detectar reuso e revogar a família inteira)
- device_label nullable (ex.: "Android")
- expires_at, revoked_at nullable, created_at

## PasswordResetToken / EmailVerificationToken
- id UUID, user_id FK, token_hash, expires_at (curto), used_at nullable

## LegalDocument
- id UUID
- kind (terms, privacy, ai_processing, reminders, report_sharing)
- version
- published_at
- content_url (texto público do documento)

## Consent
- id UUID
- user_id FK
- purpose (terms, privacy, wellbeing_records, ai_processing, reminders, report_sharing)
- legal_document_id FK (versão exata aceita)
- granted_at
- revoked_at nullable

## DailyCheckin
- id UUID (pode vir do celular)
- user_id FK
- local_date
- focus_score SMALLINT 1..5
- energy_score SMALLINT 1..5
- mood enum (calm, motivated, anxious, frustrated, discouraged, other)
- sleep_band enum (lt5, h5_6, h7_8, gt8, unknown)
- execution enum (completed, partial, blocked, not_started)
- notes_encrypted nullable (criptografado na aplicação; ver "Criptografia")
- client_updated_at (horário da última edição no celular, para resolver conflito)
- created_at, updated_at
- Excluir apaga de verdade (sem cópia "apagada"); notas de 1 a 5 conferidas também no banco.
- **Unique(user_id, local_date)**: um check-in por dia; um segundo envio do mesmo dia vira edição.

## Project
- id UUID
- user_id FK
- title (até 120 caracteres)
- status (active, paused, completed, archived)
- is_primary boolean (no máximo um por usuário e só em andamento; garantido também no banco)
- created_at, updated_at

## Task
- id UUID (pode vir do celular)
- project_id FK
- user_id FK (deve ser o mesmo dono do projeto; conferido no servidor e no banco, pela ligação `project_id + user_id`)
- title (até 120 caracteres)
- status (todo, doing, blocked, done)
- due_date nullable (só o dia, sem hora)
- priority (low, medium, high)
- next_action nullable (até 200 caracteres)
- created_at, updated_at, completed_at (preenchido só quando concluída)
- resume_at nullable (horário de retomada; só em tarefa travada, garantido no banco)
- Ainda não criado: `client_updated_at` entra quando houver tarefas sem internet.

## Obstacle
- id UUID (pode vir do celular)
- user_id FK
- task_id FK (mesmo dono, garantido no banco; no máximo um obstáculo aberto por tarefa)
- category (technical, uncertainty, frustration, fatigue, distraction, workload, other)
- description_encrypted optional
- occurred_at
- resolved_at nullable (tempo de retomada = resolved_at − occurred_at)
- next_step (até 200 caracteres; vira a próxima ação da tarefa)

## Device (MVP 2)
- id UUID
- user_id FK
- platform (android, ios)
- push_token (criptografado)
- last_seen_at (removido após 90 dias sem uso)
- created_at

## AiInsight (MVP 2)
- id UUID
- user_id FK
- period_start, period_end
- provider, model, prompt_version
- insight_type (next_step, weekly_review)
- output_json
- user_feedback nullable (useful, not_useful)
- created_at
- expires_at (created_at + 90 dias; apagado pelo job de retenção)

## ReminderPreference
- id UUID
- user_id FK
- type (checkin_local, task_resume, weekly_review)
- enabled
- local_time
- quiet_hours_start, quiet_hours_end
- timezone
Observação: o lembrete de check-in é agendado no celular; hoje a preferência fica só no aparelho. Esta tabela ainda não existe; entra com os lembretes pelo servidor (MVP 2).

## ReportExport (MVP 2)
- id UUID
- user_id FK
- period_start, period_end
- sections (lista do que o usuário escolheu incluir)
- file_ref (arquivo gerado)
- created_at, expires_at (7 dias)

## Plan
- id UUID
- code (free, premium_monthly, premium_yearly)
- name
- features (lista do que o plano libera; o plano gratuito nunca bloqueia "Ajuda agora", exportar, excluir nem ver o histórico)
- store_product_id_apple, store_product_id_google nullable
- reference_price (o preço cobrado vale o da loja ou o da Central). Lançamento: premium_monthly R$ 14,90; premium_yearly R$ 119,90; teste de 7 dias.
- ai_daily_next_action_limit (Premium: 5), ai_weekly_review_limit (Premium: 1)

## Subscription (uma ativa por usuário)
- id UUID
- user_id FK
- plan_id FK
- channel (apple, google, sysordem_direct, courtesy)
- status (trial, active, grace, canceled, expired, refunded, blocked)
- current_period_end
- auto_renew boolean
- store_original_transaction_id nullable (id da compra na loja; nunca dados de cartão)
- central_ref nullable (cobrança na Central, canal direto)
- created_at, updated_at

## SubscriptionEvent
- id UUID
- subscription_id FK
- type (purchased, renewed, grace_started, canceled, expired, refunded, courtesy_granted, courtesy_revoked, blocked, reactivated)
- source (apple_notification, google_notification, central, system)
- external_event_id (para não processar o mesmo aviso duas vezes)
- amount_cents nullable, currency
- occurred_at
- sent_to_central_at nullable (fila de envio à Central)

## CentralAdminAudit
- id UUID
- action (courtesy_granted, courtesy_revoked, payment_confirmed, plan_changed, blocked, reactivated, subscriber_lookup)
- user_id nullable
- operator (nome do operador informado pela Central)
- reason
- created_at
A própria busca de assinante pela Central fica registrada (`subscriber_lookup`).

## SupportTicket (cópia local do chamado)
- id UUID
- user_id FK
- central_ref nullable (protocolo `CTR-...` devolvido pela Central)
- screen_code, app_version
- status (NEW, IN_REVIEW, RESOLVED)
- last_reply nullable
- created_at, updated_at
Apagado junto com a conta.

## IdempotencyKey
- key, user_id, endpoint, response_hash, created_at (guardado 24 h)

## AuditEvent
- id UUID
- user_id nullable
- action (ex.: login, consent_granted, checkin_deleted, account_deletion_requested, support_prompt_shown)
- resource_type
- resource_id
- timestamp
- metadata redacted (nunca texto do usuário)
- retido por 12 meses (apagado por rotina diária; a prova de consentimento fica em `consents` e não é tocada)
- quando a conta é apagada, `user_id` e `resource_id` dos eventos dela ficam vazios

## Criptografia
- Campos de texto livre (`notes_encrypted`, `description_encrypted`) são criptografados na aplicação antes de ir ao banco.
- A chave fica em variável de ambiente do servidor (arquivo de segredos fora do Git, `chmod 600`), com versão da chave guardada junto do dado para permitir troca de chave.
- Backups do banco também são criptografados.

## Regras
- Todas as tabelas com dados do usuário são protegidas por autorização no servidor; o `user_id` vem sempre do token, nunca do app.
- Avaliar PostgreSQL Row Level Security como defesa adicional.
- Índices em user_id, local_date, project_id, status e expires_at.
- Soft delete não substitui exclusão efetiva quando solicitada; prazos em `SAFETY_AND_PRIVACY.md`.
