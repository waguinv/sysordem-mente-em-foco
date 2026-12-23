# Contrato inicial da API REST

Base de produção: `https://mentefoco.sysordemsaude.com.br/api/v1`. Prefixo `/api/v1`.
A documentação completa (OpenAPI/Swagger) será gerada a partir do código na Fase 0.

## Autenticação
- `POST /auth/register` (exige `age_confirmed: true` e aceite de termos/privacidade)
- `POST /auth/verify-email`
- `POST /auth/login`
- `POST /auth/refresh` (celular: token no corpo; web: cabeçalho `x-mef-cliente: web` e cookie, com `refreshToken` vazio na resposta)
- `POST /auth/logout`
- `POST /auth/password/forgot` (resposta sempre igual, exista ou não o e-mail; 503 `email_unavailable` para todos enquanto o servidor não tem e-mail configurado)
- `POST /auth/password/reset` (token + nova senha; revoga todas as sessões)

## Consentimentos e perfil
- `GET /me`
- `PATCH /me`
- `GET /me/consents` (consentimentos de finalidade sensível ativos, com a versão do texto)
- `PUT /me/consents` (`{purpose: "wellbeing_records", version, granted}`; aceitar de novo a mesma versão não duplica)
- `GET /legal-documents/current` (versões atuais de termos e privacidade; público)
- `DELETE /me` (`{password}`; senha errada → 422 `invalid_password`; desativa na hora, encerra as sessões e devolve `{purgeDate}`, o dia até quando tudo estará apagado)
- `POST /account-deletion` (`{email, password}`; público, usado pela página `/excluir-conta`; mesma resposta 401 para senha errada, conta inexistente ou já excluída; limite de tentativas igual ao do login)

## Check-ins
- `POST /checkins` (aceita id gerado no celular; exige consentimento `wellbeing_records`, senão 403 `consent_required`; envio com `clientUpdatedAt` mais antigo que o salvo não sobrescreve)
- `GET /checkins?from=YYYY-MM-DD&to=YYYY-MM-DD&cursor=`
- `GET /checkins/:id`
- `PATCH /checkins/:id`
- `DELETE /checkins/:id` (exclusão definitiva)
- Check-in de outra pessoa responde 404, igual a um inexistente.
- A resposta de criação/edição pode incluir `support_prompt: true` (ver `PROTOCOLO_DE_RISCO.md`).

## Projetos e tarefas
- `GET|POST /projects` (a lista traz `openTasks`, `doneTasks` e `nextTask`, a tarefa sugerida para agora; o primeiro projeto nasce principal)
- `GET|PATCH|DELETE /projects/:id` (`isPrimary: true` só em projeto em andamento, senão 422 `primary_must_be_active`; excluir apaga também as tarefas)
- `GET|POST /projects/:id/tasks`
- `GET|PATCH|DELETE /tasks/:id`
- `POST /tasks/:id/complete` (repetir não muda a data da conclusão)
- Criar aceita id gerado no aparelho; reenviar o mesmo id não duplica. Item de outra pessoa responde 404.
- Criar e editar devolvem `supportPrompt`, como no check-in.
- Não exige o consentimento `wellbeing_records` (não são registros de bem-estar).
- `GET|POST /tasks/:id/obstacles` (registrar trava a tarefa e marca a retomada, até 30 dias; exige `wellbeing_records` na versão atual do texto, senão 403 `consent_required`; registrar com um aberto atualiza o aberto)
- `POST /tasks/:id/resume` (volta para "fazendo", fecha o obstáculo e desmarca o horário; mudar a situação pelo PATCH tem o mesmo efeito)
- `DELETE /obstacles/:id` (exclusão definitiva)
- `GET /projects` traz também `resumeTasks`, as tarefas com retomada marcada.

## Sincronização offline
- `POST /sync` — recebe `{items: [{entity: "checkin", op: "upsert"|"delete", id, clientUpdatedAt, data}]}` (até 50 por vez), aplica cada um de forma idempotente e devolve `{results: [{id, status, code?, checkin?}]}` com `applied`, `conflict_server_newer` ou `rejected` (ex.: `consent_required`, `date_in_future`, `checkin_id_conflict`). Um item recusado não impede os outros. Não repete o cartão de ajuda (o aparelho já mostrou na hora do registro).

## Painel
- `GET /dashboard?period=7d` — médias e contagens descritivas dos últimos 7 dias no fuso da pessoa, sem rótulos clínicos nem textos livres. `30d` e `90d` respondem 422 até existir o plano Premium.

## Lembretes e aparelhos
- `GET|PUT /preferences/reminders` (ainda não feito; o lembrete diário de check-in fica só no aparelho e não usa a API)
- `POST /devices` (registrar token de push — MVP 2)
- `DELETE /devices/:id`

## IA e relatórios (MVP 2)
- `POST /ai/next-action`
- `POST /ai/weekly-review`
- `GET /insights`
- `DELETE /insights` (apagar todo o histórico de insights)
- `PUT /me/ai` (`{enabled: boolean}`)
- `POST /reports/export`
- `GET /reports/:id`

## Privacidade
- `POST /me/export` — pede cópia de todos os dados do usuário (arquivo disponível por 7 dias).

## Suporte e versão
- `GET /versao.json` (na raiz do domínio, fora do `/api/v1`): `versao`, `commit`, `data`, `mudancas`.
- `GET /health` — saúde técnica, sem dados.

## Suporte (Central SysOrdem — ver `INTEGRACAO_CENTRAL.md`)
- `POST /support/tickets` (app → MEF; o MEF assina e envia à Central `sysordem.support.ticket/v1`)
- `GET /support/tickets` (chamados do próprio usuário)
- `POST /support/central/events` (Central → MEF, `sysordem.support.event/v1`, HMAC)

## Assinatura (usuário)
- `GET /plans` (planos e o que cada um libera)
- `GET /me/subscription` (plano, canal, situação, vencimento)
- `POST /me/subscription/store-purchase` (app envia o comprovante da compra na loja; o servidor confere com a loja antes de liberar)
- `POST /me/subscription/restore` ("Restaurar compras")

## Avisos das lojas (servidor da loja → MEF)
- `POST /billing/apple/notifications` (avisos oficiais da App Store, assinatura conferida)
- `POST /billing/google/notifications` (avisos em tempo real do Google Play, origem conferida)
Idempotentes pelo id do aviso.

## Administração pela Central (`sysordem.product.admin/v1`, extensão B2C)
Prefixo separado `/api/central/v1`, **somente endereço interno** (127.0.0.1), com `CENTRAL_ADMIN_SECRET`. Pela internet, 404.
- `GET /summary` (ativos, teste, atraso, cancelados no mês, receita por canal, reembolsos — só números)
- `GET /subscribers?email=<exato>` ou `?ticket=<CTR-...>` (sem listagem livre; cada busca é auditada)
- `GET /subscribers/:id` (nome, e-mail, plano, canal, situação, vencimento — nada de bem-estar)
- `POST /subscribers/:id/courtesy` / `DELETE /subscribers/:id/courtesy`
- `POST /subscribers/:id/payment-confirmed` (canal direto)
- `POST /subscribers/:id/block|reactivate`
- `GET|POST|PUT /plans`
- `GET /audit`
Eventos de assinatura do MEF para a Central: assinados com HMAC, com fila e reenvio.
Rotas exatas a alinhar com o contrato oficial da Central antes de implementar.

## Automação
- `POST /internal/automation/events` (somente serviço para serviço, com HMAC; nunca exposto ao app)

## Página pública
- `https://mentefoco.sysordemsaude.com.br/excluir-conta` — instrução e formulário de exclusão com e-mail e senha (exigência do Google Play; a mesma tela MEF-CFG-02 do app).

## Regras gerais
- JWT de acesso curto + refresh token com rotação e detecção de reuso.
- Rate limit por IP e usuário; mais rígido em login, cadastro e recuperação de senha.
- DTOs validados no servidor (schemas em `packages/shared`).
- `user_id` sempre derivado do token, nunca aceito do app.
- Paginação por cursor em histórico.
- Erros padronizados (`code`, `message` em pt-BR, `error_id` curto) sem vazar detalhes internos.
- Idempotency-Key em operações de criação sensíveis a repetição.
