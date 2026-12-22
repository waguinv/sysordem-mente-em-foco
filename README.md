# Mente em Foco — Pacote de desenvolvimento

Aplicativo mobile de autoconhecimento, acompanhamento de foco, bem-estar e continuidade de projetos, com IA, agentes especializados e automações n8n.

## Objetivo
Ajudar o usuário a registrar seu dia, acompanhar padrões ao longo do tempo, retomar tarefas após dificuldades e organizar informações úteis para conversar com profissionais habilitados.

**Limite clínico:** o produto não diagnostica TDAH, ansiedade, depressão, apneia ou qualquer condição. Questionários são instrumentos de rastreamento/auto-observação, quando licenciados e implementados corretamente. Resultados não substituem avaliação clínica.

## Stack proposta
- Mobile: React Native + Expo + TypeScript
- Navegação: Expo Router
- Estado/cache: TanStack Query + Zustand
- Backend: NestJS + TypeScript
- Banco: PostgreSQL + Prisma
- Filas/cache: Redis + BullMQ só se houver necessidade medida (fora do MVP 1)
- Automação: n8n (MVP 2)
- IA: camada de abstração de provedores (Claude/OpenAI/outros), sem acoplamento
- Push: Expo Notifications inicialmente; avaliar FCM/APNs para produção
- Infra: Docker, VPS, proxy reverso, TLS, backups e observabilidade

## Estrutura
- `CLAUDE.md`: instruções centrais para Claude Code
- `PROMPT_MESTRE.md`: prompt para iniciar o projeto
- `docs/`: requisitos, arquitetura, dados, API, segurança, IA, n8n e roadmap
  - `docs/STATUS.md`: onde o projeto está (verificado × não verificado)
  - `docs/DECISOES.md`: decisões tomadas e pendentes
  - `docs/PROTOCOLO_DE_RISCO.md`: o que o app faz em sofrimento intenso (rascunho a validar)
  - `docs/TESTE_NO_ANDROID.md`: gerar e instalar a versão de teste no celular, com roteiro de conferência
  - `docs/INTEGRACAO_CENTRAL.md`: gestão pela Central SysOrdem (suporte, empresas, planos, cobrança, acesso)
- `CHANGELOG.md`: histórico de mudanças
- `.claude/agents/`: agentes especializados para Claude Code
- `n8n/`: especificações de workflows e contratos de webhook
- `mobile/`: diretrizes e mapa de telas (com códigos `MEF-...`)
- `backend/`: diretrizes do backend
- O schema do banco (Prisma) será criado em `apps/api` na Fase 0, a partir de `docs/DATA_MODEL.md`.

## Dados do projeto
- Sigla das telas: **MEF**
- API: `https://mentefoco.sysordemsaude.com.br/api/v1` (servidor compartilhado SysOrdem)
- Identidade visual: marca própria
- Público: maiores de 18 anos

## Como começar
1. Crie um repositório Git vazio.
2. Copie todo o conteúdo deste pacote para a raiz.
3. Abra a pasta no Claude Code.
4. Cole o conteúdo de `PROMPT_MESTRE.md` como primeira solicitação.
5. Peça ao Claude para ler `CLAUDE.md`, os documentos e os agentes antes de codificar.
6. Desenvolva por fases, executando testes a cada entrega.

## Princípios obrigatórios
- Mobile-first, acessibilidade e linguagem simples.
- Privacidade por padrão e minimização de dados.
- Dados sensíveis protegidos e segregados por usuário/tenant.
- IA apresenta hipóteses e sugestões, nunca diagnóstico.
- Não usar dados pessoais para treinamento de modelos.
- Não criar pontuações clínicas proprietárias que pareçam diagnóstico.
- O usuário controla consentimentos, exportação e exclusão.
- A aplicação deve continuar útil mesmo quando IA ou n8n estiverem indisponíveis.

## Implantação
Passos para instalar no servidor: [docs/IMPLANTACAO.md](docs/IMPLANTACAO.md).
