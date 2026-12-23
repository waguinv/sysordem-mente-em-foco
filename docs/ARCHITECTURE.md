# Arquitetura

## Visão lógica
```
App (Expo) ──→ API NestJS ──→ PostgreSQL
   │                 ↘ Serviço IA (provedores intercambiáveis)   [MVP 2]
   │                 ↘ n8n (webhooks autenticados)                [MVP 2]
   │                 ↘ Expo Push (retomada / revisão pronta)      [MVP 2]
   └─ lembrete diário de check-in agendado no próprio celular (sem servidor)
```

## Endereços e servidor
- API de produção: `https://mentefoco.sysordemsaude.com.br/api/v1`.
- Roda no **servidor compartilhado SysOrdem**, com contêineres, rede, volume, banco e porta próprios do MEF e site próprio no nginx. Nunca usar comandos que afetem os outros projetos (ver padrão SysOrdem, seção 7).
- Versão no ar publicada em `https://mentefoco.sysordemsaude.com.br/versao.json`.

## Monorepo
- `apps/mobile`: Expo + React Native + Expo Router (decidido)
- `apps/api`: NestJS
- `packages/shared`: tipos, schemas (validação), catálogo de telas, lista de expressões do protocolo de risco
- `infra`: Docker Compose, nginx, scripts de implantação, backup e atualização automática
- `n8n/workflows`: exports JSON e documentação

## Módulos backend
- AuthModule
- UsersModule
- ConsentModule
- CheckinsModule
- ProjectsModule
- TasksModule
- SyncModule (envio de alterações feitas offline)
- DevicesModule (tokens de push)
- InsightsModule
- AiAssistantModule
- AutomationModule
- ReportsModule
- PrivacyModule (exportação, exclusão, retenção)
- SupportModule (código de erro, versão)
- AuditModule

## Autenticação (decidido como padrão — ver `DECISOES.md`)
Login próprio com e-mail e senha: senha com hash forte (argon2id), token de acesso curto e refresh token com rotação e revogação, guardados no celular em armazenamento seguro. Motivo: os dados ficam só no nosso servidor, sem mais um operador de dados. Login social fica para depois (se entrar, "Entrar com Apple" é obrigatório no iOS).

Na versão web (cabeçalho `x-mef-cliente: web`), o refresh token vai num cookie `__Host-mef_sessao` (HttpOnly, Secure, SameSite=Strict, sem validade: termina ao fechar o navegador) e nunca no corpo da resposta. O cookie só vale junto do cabeçalho; não há CORS liberado. Repetir o token trocado há até 20 s é aceito só na web e só com a sessão ainda aberta (duas abas, recarregar no meio da renovação). O app do celular continua com o token no corpo e no armazenamento seguro.

## Offline e sincronização (decidido como padrão — ver `DECISOES.md`)
- O app cria os registros com **id gerado no celular** (UUID) e guarda numa fila local criptografada.
- Ao voltar a internet, envia a fila; o servidor aceita o mesmo id mais de uma vez sem duplicar (idempotência).
- Conflito: vence a alteração mais recente por registro (`updated_at` do cliente, conferido pelo servidor); check-in é único por dia (`user_id` + `local_date`), então dois check-ins do mesmo dia viram uma edição.
- Tokens e fila local ficam em armazenamento seguro/criptografado no aparelho, nunca em armazenamento comum sem proteção.
- Fila (feita em 2026-12-21): só check-ins, um item por dia, guardado com o id da conta (só é enviado para a mesma pessoa). Envio ao entrar, a cada minuto com o app aberto, ao voltar para o app e quando o navegador avisa que a internet voltou. Sair da conta apaga a fila (com aviso se houver itens não enviados).
- Na versão web a fila fica só na memória da aba: recarregar a página perde o que não foi enviado.

## Lembretes
- **Lembrete diário de check-in:** agendado no próprio celular (notificação local). Funciona offline, não precisa de servidor nem de token de push, e respeita horário e dias escolhidos pelo usuário. Agenda 14 avisos de cada vez (`mobile/src/lib/lembrete.ts`), renovados ao abrir a tela Hoje; pula o dia com check-in feito. Sair ou excluir a conta apaga tudo do aparelho. Na web não existe.
- **Lembrete de retomada e "revisão semanal pronta":** pelo servidor (n8n + Expo Push), no MVP 2.

## Fluxo IA (MVP 2)
1. App solicita análise (só "próxima ação" ou "revisão semanal"; sem chat).
2. API autentica e verifica consentimento de IA.
3. API roda a verificação do protocolo de risco no texto livre.
4. API seleciona somente campos necessários e remove identificadores.
5. Orquestrador chama adaptador do provedor com timeout e limites.
6. Validador verifica estrutura e regras de segurança da resposta.
7. API salva apenas metadados necessários e devolve sugestão identificada como IA.
8. Usuário pode avaliar, ignorar ou editar a próxima ação.

## Fluxo n8n (MVP 2)
1. API registra evento e chama webhook interno autenticado.
2. n8n valida origem/segredo e idempotência.
3. Workflow executa lembrete ou resumo, sempre chamando a API (nunca o banco).
4. n8n retorna status técnico; API mantém a fonte da verdade.

## Redis / filas
Não entra no MVP 1. Jobs simples (retenção diária) rodam com agendador do próprio NestJS. Redis/BullMQ só se surgir necessidade medida.

## Central SysOrdem (gestão comercial)
Venda **direta ao usuário**; a única vendedora é a SysOrdem Sistemas. Toda a gestão de assinantes, planos, financeiro, suporte e perfis de acesso fica na **Central SysOrdem**. O MEF não tem painel administrativo próprio. A Central gerencia a conta e a assinatura, **nunca o conteúdo** de bem-estar. Detalhes em `INTEGRACAO_CENTRAL.md`.
```
Apple / Google ──(avisos oficiais)──→ MEF /api/v1/billing/...               compras na loja
Central SysOrdem ──(interno, 127.0.0.1, segredo)──→ MEF /api/central/v1   assinantes, cortesia, bloqueio
MEF ──(HMAC, fila)──→ Central                                              eventos de assinatura e chamados
Central ──(HMAC)──→ MEF /api/v1/support/central/events                      respostas do suporte
```
Módulos backend adicionais: `BillingModule` (planos, assinaturas, avisos das lojas) e `CentralAdminModule` (contrato `product.admin/v1`).

## Suporte e versão (padrão SysOrdem adaptado ao celular)
- Toda tela tem código fixo `MEF-MOD-NN` (catálogo em `packages/shared`, ver `mobile/SCREEN_MAP.md`).
- Selo no rodapé das telas logadas com código da tela e versão; o toque copia: aplicação, versão, código da tela e rota modelo. Nunca dados pessoais.
- Erro inesperado: tela com código da tela e código curto do erro.
- Aviso de versão no celular: atualização "pelo ar" do Expo (para mudanças só de JavaScript) e aviso "App atualizado para a versão X" com a lista de mudanças; mudanças nativas exigem nova versão nas lojas. A API publica `versao.json` como no padrão.

## Ambientes
- local: Docker Compose
- staging: dados sintéticos
- produção: servidor compartilhado com TLS, firewall, backups criptografados, monitoramento e atualização automática pelo padrão SysOrdem

## Decisões ainda abertas
- provedor de IA de produção e país de processamento (antes do MVP 2);
- encarregado de dados (antes do lançamento);
- modelo de cobrança (afeta planos; não bloqueia o MVP 1).
