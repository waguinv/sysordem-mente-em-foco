# Instruções do projeto — Mente em Foco

## Antes de qualquer alteração
1. Leia `README.md` e os documentos relevantes em `docs/`.
2. Identifique a fase atual no `docs/STATUS.md` e no `docs/ROADMAP.md`; respeite as decisões de `docs/DECISOES.md`.
3. Consulte o agente especializado em `.claude/agents/` para a tarefa.
4. Não implemente funcionalidades clínicas sem revisar `docs/SAFETY_AND_PRIVACY.md` e `docs/PROTOCOLO_DE_RISCO.md`.
5. Ao fim de cada etapa, atualize `docs/STATUS.md` (verificado × NÃO verificado) e `CHANGELOG.md`.

## Dados do projeto
- Sigla das telas: `MEF` (`MEF-MOD-NN`, catálogo em `mobile/SCREEN_MAP.md` e depois em `packages/shared`).
- API: `https://mentefoco.sysordemsaude.com.br/api/v1`, no servidor compartilhado SysOrdem.
- Identidade visual própria (não usar os tokens de cor SysOrdem).
- Público: somente maiores de 18 anos. Sem chat livre com IA.
- Venda direta ao usuário (B2C); a única vendedora é a SysOrdem Sistemas.
- Gestão comercial (assinantes, planos, financeiro, suporte, acesso) fica na Central SysOrdem: siga `docs/INTEGRACAO_CENTRAL.md`. A Central nunca recebe dados de bem-estar.

## Regras de engenharia
- TypeScript estrito; evitar `any`.
- Código modular, testável, com nomes claros.
- Não colocar segredos no código, mobile bundle ou arquivos versionados.
- Validar todas as entradas no backend.
- Autorização deve ser verificada no servidor em cada recurso.
- Usar migrations versionadas; nunca alterar schema de produção manualmente.
- Registrar eventos de auditoria sem copiar conteúdo sensível desnecessário.
- Tratar erros de rede, indisponibilidade de IA e indisponibilidade de n8n.
- Toda chamada externa deve ter timeout, retry limitado e idempotência quando aplicável.
- Não confiar em dados enviados pelo aplicativo para decisões de segurança.

## Regras de produto e saúde
- O app oferece acompanhamento e educação, não diagnóstico nem tratamento.
- Nunca inferir transtorno a partir de um registro ou score.
- Não recomendar iniciar, parar ou alterar medicamentos.
- Em situações de risco ou sofrimento intenso, exibir orientação segura para procurar ajuda humana/local; não simular atendimento de emergência.
- Questionários validados exigem verificação de licença, versão, idioma e instruções oficiais.
- Não gerar laudo, atestado ou parecer clínico.
- O usuário escolhe explicitamente se compartilha relatórios com um profissional.

## Definition of Done
- Testes unitários e de integração relevantes.
- Estados de carregamento, vazio, erro e offline.
- Acessibilidade básica e interface em português do Brasil.
- Logs sem tokens, senhas ou conteúdo íntimo.
- Atualização da documentação e changelog.
- Revisão de segurança e privacidade para mudanças sensíveis.
