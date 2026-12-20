# n8n — automações propostas

O backend é a fonte da verdade. n8n coordena tarefas assíncronas, sem acesso direto e amplo ao banco.

Entra no **MVP 2** (ver `ROADMAP.md`). O app precisa funcionar completo sem n8n.

## ~~Workflow 01 — Lembrete de check-in~~ (substituído)
O lembrete diário de check-in é agendado **no próprio celular** (notificação local), sem n8n e sem servidor: é mais simples, mais privado e funciona offline. Ver `ARCHITECTURE.md`, "Lembretes". Se no futuro for preciso lembrete pelo servidor, o payload mínimo seria: event_id, user_id pseudonimizado, preferred_time, timezone, push_token_ref — sem humor, sintomas ou texto do diário.

## Workflow 02 — Lembrete de retomada
Trigger: tarefa marcada como bloqueada ou próxima ação agendada.
Ações: verificar preferência → enviar notificação neutra → registrar entrega.
Exemplo de texto: “Você programou um momento para retomar sua tarefa. Quer revisar sua próxima ação?”

## Workflow 03 — Revisão semanal
Trigger: agendamento semanal ou evento solicitado pelo usuário.
Ações: pedir ao backend um resumo minimizado → gerar análise via serviço IA do backend → devolver insight → notificar que a revisão está pronta.
Preferir que n8n chame endpoints do backend; não armazenar diário no histórico do workflow.

## Workflow 04 — Falha de automação
Trigger: erro de workflow.
Ações: retry limitado com backoff → alerta técnico sem conteúdo pessoal → dead-letter/manual review.
Não repetir notificações indefinidamente.

## Segurança
- Webhook com segredo forte ou HMAC.
- Rotação de segredo.
- Idempotency key.
- Allowlist de origem quando viável.
- Rate limit no gateway.
- Credenciais n8n em vault/credentials manager.
- Não expor editor n8n publicamente sem SSO/MFA e restrição de rede.
- Desativar salvamento de payloads sensíveis em execuções, quando possível.
