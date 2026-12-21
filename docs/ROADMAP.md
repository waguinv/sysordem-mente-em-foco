# Roadmap de implantação

**Fase atual: Fase 1 — MVP 1 (em andamento).** Fase 0 concluída e no ar em 2026-12-20. Acompanhe em `STATUS.md`.

O MVP foi dividido em duas entregas para colocar o essencial nas mãos de usuários reais mais cedo:
- **MVP 1:** conta, consentimentos, check-in, histórico, projetos/tarefas, retomada, painel simples, lembrete local, exclusão de conta.
- **MVP 2:** IA, n8n, exportação de relatório, lembretes pelo servidor.

## Fase 0 — Fundação
- repositório Git e monorepo (`apps/mobile`, `apps/api`, `packages/shared`, `infra`, `n8n`);
- lint, typecheck, testes e CI;
- Docker Compose local (PostgreSQL);
- autenticação (cadastro com confirmação de 18+, login, refresh, logout, recuperação de senha);
- catálogo de telas `MEF-...` com teste, selo de suporte e tela de erro;
- tela **Ajuda agora** (`MEF-AJU-01`) funcionando offline;
- **Central SysOrdem, etapa 1:** botão "Preciso de ajuda" enviando chamado assinado, rota de eventos de resposta e `/api/v1/health` (ver `INTEGRACAO_CENTRAL.md`);
- identidade visual própria (paleta e tipografia acolhedoras).

## Fase 1 — MVP 1
- onboarding com limites do app e consentimentos versionados;
- check-in diário (meta: até 90 segundos) com modo offline;
- histórico com edição e exclusão;
- projetos, tarefas e próxima ação;
- protocolo de retomada (obstáculo → microação → horário de retomada);
- painel com tendências descritivas;
- lembrete diário local com horário e silêncio;
- excluir conta pelo app e página web de exclusão;
- verificação de texto livre do protocolo de risco;
- **Central SysOrdem, etapa 2:** planos, assinatura pela loja (Apple/Google), cortesia e bloqueio, com a Central como painel único de assinantes e receita (necessário antes de vender);
- testes de ponta a ponta do fluxo crítico.

## Fase 2 — IA (MVP 2) — exige protocolo de risco aprovado
- camada de provedores (com `mock` para testes);
- próxima ação e revisão semanal (sem chat);
- guardrails, validação de resposta e casos adversariais;
- consentimento de IA, desligamento e exclusão de insights;
- aviso de transferência internacional no aviso de privacidade.

## Fase 3 — n8n e push (MVP 2)
- lembrete de retomada pelo servidor;
- aviso de revisão semanal pronta;
- alerta de falha de integração;
- monitoramento, retries e exports JSON.

## Fase 4 — Preparação de lançamento
- exportação de dados e relatório para profissional;
- job de retenção conforme tabela de `SAFETY_AND_PRIVACY.md`;
- acessibilidade e testes em Android/iOS;
- revisão jurídica LGPD, encarregado de dados, RIPD;
- requisitos das lojas (exclusão de conta, segurança dos dados, rótulos de privacidade);
- backups, restauração testada, monitoramento e suporte via Central SysOrdem.

## Critérios de saída do MVP 1
- usuário maior de 18 cria conta e registra check-in, inclusive offline;
- vê e edita o histórico;
- cria projeto e microação de retomada;
- recebe lembrete local no horário escolhido;
- encontra a tela Ajuda agora em qualquer momento;
- exclui a conta pelo app.

## Critérios de saída do MVP 2
- recebe sugestão de IA com ressalvas, ou o cartão de ajuda quando aplicável;
- lembrete de retomada respeita preferências;
- exporta resumo;
- falha de IA/n8n não bloqueia o app.
