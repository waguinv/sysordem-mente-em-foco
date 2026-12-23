# Status do projeto

**Fase atual:** Fase 1 — MVP 1 (em andamento; Fase 0 concluída e no ar). Ver `ROADMAP.md`.
**Última atualização:** 2026-12-22

## Concluído
- Avaliação do pacote de documentação.
- Correção dos documentos com as sugestões de prioridade alta (protocolo de risco, idade mínima, LGPD, lojas, MVP dividido, contradições, modelo de dados e API completados).

- Integração com a Central SysOrdem planejada (`INTEGRACAO_CENTRAL.md`) para venda direta ao usuário: suporte, assinaturas (loja e, depois, canal direto), cortesia, bloqueio e perfis, com a regra de que a Central nunca recebe dados de bem-estar.

## Fase 0 — feito em 2026-12-20
- Monorepo pnpm: `apps/api` (NestJS 12 + Prisma 7), `apps/mobile` (Expo SDK 58 + Expo Router), `packages/shared`.
- API: cadastro (18+, termos v1), login, refresh com rotação e detecção de reuso, logout, recuperação de senha, `/me`, `/health`, suporte com a Central (envio assinado, fila de reenvio, eventos de resposta).
- App: telas BOA-01, AUT-01/02/03, AJU-01 (offline), HOJ-01, SUP-01/02, ERR-01, selo de suporte em todas.
- Docker Compose local (`infra/`), CI do GitHub (`.github/workflows/ci.yml`), migrações iniciais.

## Fase 1 — feito em 2026-12-20
- Check-in diário (MEF-CHK-01): foco, disposição, como se sentiu, sono, execução e observação opcional; um por dia (segundo envio vira edição); id do celular aceito sem duplicar; envio atrasado não sobrescreve edição mais nova.
- Consentimento específico para registros de bem-estar (MEF-CON-01), versionado, com opção de retirar; sem ele a API recusa check-in.
- Histórico em lista (MEF-HIS-01) e detalhe com edição e exclusão definitiva (MEF-HIS-02); tela Hoje mostra o check-in do dia.
- Observações criptografadas (AES-256-GCM); chave gerada na implantação se faltar, nunca trocada sozinha.
- Protocolo de risco: observação com expressão da lista salva normalmente e mostra o cartão "Parece que hoje está pesado"; auditoria só registra que o cartão apareceu (`origin: free_text`), sem texto.

## Fase 1 — feito em 2026-12-21
- Check-in sem internet: guardado no aparelho (armazenamento seguro no celular; memória da aba na web) e enviado sozinho por `POST /sync` quando a conexão volta; tela Hoje mostra quantos esperam envio; cartão de ajuda funciona sem internet.

## Fase 1 — feito em 2026-12-22
- Projetos (MEF-PRO-01), projeto com tarefas (MEF-PRO-02) e tarefa (MEF-PRO-03): criar, editar, concluir, reabrir e excluir de vez com confirmação; situação, prioridade, prazo opcional e próxima ação.
- Um projeto principal por pessoa, sempre em andamento; pausar, concluir ou arquivar tira o projeto desse lugar.
- Tela Hoje mostra a próxima ação do projeto principal (regra simples, sem IA) e permite concluir ali mesmo.
- Cartão de ajuda também para nomes de projeto, tarefa e próxima ação.

- Retomada (MEF-RET-01): o que travou → passo pequeno → quando voltar; aviso na tela Hoje; histórico do que travou na tarefa, com exclusão; descrição criptografada; consentimento versão 2.
- Painel de 7 dias (MEF-PAI-01): foco e disposição por dia, médias, contagens, tarefas concluídas, retomadas e o que travou.
- Configurações (MEF-CFG-01) e exclusão de conta (MEF-CFG-02), no app e na página pública `/excluir-conta`: senha + confirmação, desativação na hora em todos os aparelhos, dados apagados de vez 7 dias depois.
- Lembrete diário de check-in (em MEF-CFG-01), só no app do celular: horário, dias, aviso neutro, pula o dia já feito, para após 14 dias sem abrir o app, some ao sair ou excluir a conta.
- Instalador de teste para Android gerado pelo GitHub (`.github/workflows/android-teste.yml`), com roteiro em `TESTE_NO_ANDROID.md`.

## Verificado
- Testes de ponta a ponta (2026-12-22), no ensaio do CI com as mesmas imagens, banco e nginx da produção: cadastro, recarregar, consentimento, check-in, histórico, projeto, tarefa, sair, entrar e excluir a conta; check-in sem internet enviado sozinho; duas abas recarregando juntas. Três regras quebradas de propósito: cada uma derrubou o seu fluxo.
- No ar em 2026-12-22, conferido pelo `/versao.json`: conta aberta ao recarregar o site e limpeza da auditoria (`7fa8119`).
- Limpeza da auditoria (2026-12-22): 188 testes; apaga só o que passou de 12 meses e não mexe em contas nem consentimentos. Quebrado de propósito o limite do prazo, 1 teste acusou; restaurado.
- Sessão na web por cookie (2026-12-22): 186 testes; regras quebradas de propósito na API (4) e no app (2) foram acusadas. No navegador, em 375 px e com servidor simulado: recarregar mantém a conta, o cookie não é visível ao código da página, e sair sem internet não reabre a conta depois.
- No ar em 2026-12-22, conferido pelo `/versao.json`: e-mail só em texto, pronto para a Brevo (`055f8ee`).
- Tela "Criar nova senha" (2026-12-22): conferida em 375 px com servidor local simulado. O código do link sai do endereço (7 de 7 aberturas); na versão `b1c934e` ele ficava à vista, sem efeito prático porque nenhum link era enviado.
- Recuperação de senha por e-mail (2026-12-22): testes com servidor de e-mail simulado e banco no GitHub; três regras quebradas de propósito (uso duplo do link, links antigos, demora que revela a conta) foram acusadas. A recusa de link de conta em exclusão tem duas proteções; retirar só uma não é acusado.
- Abrir o app sem internet (2026-12-22, `c174c67`): 54 testes do app; quatro regras quebradas de propósito foram acusadas. No Android 14 simulado, com API e banco próprios: conta criada, lembrete recebido, app fechado e aberto em modo avião com a conta aberta, check-in guardado e enviado sozinho ao banco quando a internet voltou.
- No ar em 2026-12-22, conferido pelo `/versao.json`: lembrete diário (`b89b209`).
- Instalador Android `030ae08` (2026-12-22): compilado no GitHub, íntegro, apontando para o servidor de produção, sem cópia automática (`allowBackup` desligado) e sem permissão de arquivos; no Android 14 simulado o app abriu, mostrou a tela inicial e continuou aberto.
- No ar em 2026-12-22, conferido pelo `/versao.json`: exclusão de conta e página `/excluir-conta` (`cf54c98`).
- Lembrete (2026-12-22): 46 testes no app (9 novos, com as notificações do aparelho simuladas), tipos e lint ok. Quebradas de propósito: dono do lembrete, permissão, dia já feito, texto neutro e limpeza dos avisos antigos; 6 testes falharam; restauradas. Pacote do Android montado sem erro. No navegador em tamanho de celular, Configurações explica que o lembrete só existe no celular.
- No ar em 2026-12-22, conferido pelo `/versao.json`: painel de 7 dias (`fc8e218`).
- Exclusão de conta (2026-12-22): 26 testes no pacote compartilhado, 15 unitários e 62 de integração na API (6 novos, que conferem toda tabela com `user_id`), 37 no app (3 novos). Quebradas de propósito: conta ativa em cada chamada, prazo e alcance da rotina, e envio de chamado depois do pedido; 3 testes falharam; restauradas. Sem migração. No navegador em tamanho de celular, com dados locais: senha errada, exclusão, login recusado e página pública aberta; com o prazo adiantado no banco local, a rotina apagou a conta de vez.
- No ar em 2026-12-22, conferido pelo `/versao.json`: projetos e tarefas (`d8f2384`) e retomada (`d5b1ee9`).
- Painel (2026-12-22): 26 testes no pacote compartilhado, 56 de integração na API (4 novos), 34 no app (3 novos). Quebradas de propósito: o isolamento entre pessoas e o dia no fuso da pessoa; 2 testes falharam; restauradas. Sem migração. Aberto no navegador em tamanho de celular, com dados locais.
- Retomada (2026-12-22): 24 testes no pacote compartilhado, 15 unitários e 52 de integração na API (6 novos), 31 no app (3 novos). Quebradas de propósito: versão do consentimento, isolamento, reenvio antigo, criptografia e fechamento do obstáculo; 5 testes falharam; restauradas, tudo passou. Migração aplicada do zero e sobre o banco local, sem diferença para o modelo.
- No navegador em tamanho de celular, com API e banco locais: travar → consentimento → três passos → retomada marcada em Hoje → chegada do horário (adiantado no banco) → retomar → apagar o registro. No banco a descrição ficou cifrada.
- Projetos e tarefas (2026-12-22): 21 testes no pacote compartilhado, 15 unitários e 46 de integração na API (13 novos: isolamento entre pessoas, principal único com pedidos simultâneos, reenvio sem duplicar, exclusão definitiva, auditoria sem o nome, travas no próprio banco), 28 no app (6 novos). Quebradas de propósito: o isolamento das tarefas, a trava de pedidos simultâneos e a data da primeira conclusão; 3 testes falharam, um para cada; restauradas, tudo passou.
- Migração de projetos aplicada do zero (banco de testes) e sobre o banco local já existente, sem diferença para o modelo.
- No navegador em tamanho de celular, com API e banco locais: criar projeto → tarefa → prioridade e prazo → próxima ação em Hoje → concluir → pausar → excluir projeto; editar e excluir tarefa.
- Check-in sem internet (2026-12-21): 33 testes de integração na API (6 novos de sincronização: consentimento, reenvio sem duplicar, edição mais nova vence, item recusado não trava os outros, isolamento entre pessoas, validação) e 22 no app (fila na web e no celular com armazenamento simulado, tela sem internet). Quebradas de propósito: a exigência de consentimento na sincronização (1 teste falhou) e o isolamento entre pessoas (2 falharam); restauradas, tudo passou.
- No navegador em tamanho de celular, com API local: API desligada → check-in guardado no aparelho → Hoje mostrou "1 check-in guardado…" → API religada → enviado sozinho em cerca de 35 s e conferido no banco.
- Check-in (2026-12-20): 18 testes no pacote compartilhado, 15 unitários e 27 de integração na API (incluindo isolamento entre pessoas, consentimento, criptografia no banco, auditoria sem texto, cartão de ajuda), 13 no app. Quebradas de propósito: a regra de isolamento (1 teste falhou) e a exigência de consentimento (2 falharam); restauradas, tudo passou. Geração da chave ensaiada (cria quando falta, mantém quando existe, recusa formato inválido).
- Fluxo completo aberto no navegador em tamanho de celular, com API e banco locais: cadastro → consentimento → check-in → cartão de ajuda → histórico → edição → exclusão. No banco a observação ficou cifrada (`v1:`).
- **No ar desde 2026-12-20** em https://mentefoco.sysordemsaude.com.br (servidor compartilhado, porta local 8031). Conferido de fora: HTTPS com certificado, HTTP redireciona para HTTPS, `/versao.json` publicado, API com banco saudável, `/me` exige login, documentação da API fechada, cabeçalhos de segurança; teste final no servidor "Tudo certo."; atualização automática ligada (timer a cada 10 minutos); backup diário às 3h agendado e um backup manual feito com sucesso.
- Versão web aberta no navegador em tamanho de celular: tela inicial, aviso "App atualizado" e tela Ajuda agora funcionando.
- Implantação (2026-12-20): imagens da API e da versão web compilam; ensaio completo no CI num Linux limpo (banco, migrações, backup na segunda implantação, API, nginx, cabeçalhos de segurança, versao.json, portas fechadas) passou.
- Atualização automática: 8 cenários ensaiados (sem mudança, CI pendente, reprovado, aprovado, git pull à mão, falha sem nova tentativa, divergência). Quebrada de propósito a checagem do CI: o ensaio acusou 2 falhas; restaurada, passou.
- App: aviso de versão ("App atualizado" / "Atualizar agora") com 4 testes; total 9 testes no app.
- Docker local funcionando (2026-12-20): banco de desenvolvimento no ar, migrações aplicadas e os 15 testes de integração passaram também no computador do dono.
- CI do GitHub aprovado (commit f1286d9): tipos, lint, testes unitários e **15 testes de integração da API com PostgreSQL 18 real**, incluindo as migrações aplicadas do zero.
- Pacote compartilhado: tipos ok, 14 testes passando, build ok.
- API: tipos ok, lint ok, 12 testes unitários passando, build ok, API compilada sobe e mapeia as rotas.
- App: tipos ok, lint ok, 5 testes passando (catálogo de telas × rotas; Ajuda agora sem internet).
- Os documentos foram revisados entre si para não se contradizerem (README, prompt mestre, arquitetura, roadmap, PRD, mapa de telas, dados, API, IA, n8n).

## NÃO verificado
- Abrir o app sem internet foi conferido só no Android simulado; falta num celular de verdade.
- **O lembrete tocou só no Android simulado** (2 min depois do horário marcado); falta um celular de verdade, Android e iPhone.
- O ícone do app e o do aviso ainda são o modelo padrão do Expo; falta a arte do Mente em Foco.
- Exclusão de conta não testada em celular de verdade nem com conta em produção. Quem esqueceu a senha ainda não consegue excluir sozinho: depende do provedor de e-mail.
- Agendamento da cópia diária no servidor: informado como ok pelo dono em 2026-12-22 (não conferido por mim). Sem ele, cópias antigas não são descartadas e o prazo de 30 dias da exclusão não vale.
- Limpeza da auditoria com mais de 12 meses: ainda não rodou sobre dados reais, porque o sistema começou em dezembro de 2026 (os primeiros registros vencem em dezembro de 2027). O prazo ainda depende da revisão jurídica.
- Texto da versão 2 do consentimento é RASCUNHO (revisão jurídica pendente). Retomada não testada em celular de verdade nem com conta em produção; não há notificação no horário.
- Projetos e tarefas exigem internet (só o check-in do dia funciona sem conexão) e não foram testados num celular de verdade nem com conta em produção.
- O Prisma não tem migração de descida: o ciclo conferido é apagar o banco de testes e aplicar tudo de novo (feito a cada execução do CI).
- App não foi aberto num celular de verdade nem nos apps das lojas; cadastro, login e check-in **no ar** não foram testados (não criei conta em produção; o mesmo sistema é testado inteiro no ensaio do CI).
- Fila no celular de verdade (Keychain/Keystore) não foi testada num aparelho; o iOS antigo recusava valores acima de ~2 KB e uma observação longa com acentos pode passar disso. Na web a fila se perde ao recarregar a página.
- Edição e exclusão pelo histórico ainda exigem internet (só o check-in do dia funciona sem conexão).
- Histórico em calendário e painel de 30/90 dias (Premium) ainda não existem.
- Lista de expressões do protocolo de risco e texto do consentimento continuam RASCUNHO (revisão profissional e jurídica pendentes).
- Recuperação de senha: nenhum e-mail de verdade foi enviado ainda. Provedor escolhido: Brevo; falta o dono criar a chave e preencher `SMTP_*` no servidor (`IMPLANTACAO.md`), e conferir que o link chega sem troca.
- O aviso de privacidade (versão 1, rascunho) ainda não cita a Brevo.
- Contrato com a Central: `tenant` do chamado usa o próprio usuário (venda direta) — alinhar com a Central.
- Integração com a Central no ar: `SUPPORT_CENTRAL_URL` e `SUPPORT_CENTRAL_SECRET` ainda vazios no servidor; chamados ficam na fila até configurar.
- Cópia do `.env.producao` e dos backups fora do servidor: a fazer pelo dono.
- Aviso de versão só na versão web; nos apps das lojas, atualização pela loja (fase futura).
- Sessão web por cookie não testada no site com conta de verdade; os testes de ponta a ponta usam só o Chrome, não o Safari nem o Firefox. Alguns navegadores, ao "continuar de onde parou", mantêm o cookie mesmo depois de fechados.
- O texto do protocolo de risco e os contatos de ajuda **não foram validados** por profissional de saúde.
- Prazos de retenção e pontos de LGPD **não foram validados** juridicamente.
- Regras atuais das lojas Apple/Google não foram conferidas nas fontes oficiais (inclusive sobre cobrança de assinatura). Pesquisa de 2026-12-19 em notícias e páginas de ajuda indica que, no Brasil, Apple e Google já permitem pagamento fora da loja para apps que não são jogos, mas as taxas divergem entre fontes e não foram confirmadas nas tabelas oficiais.
- O contrato `sysordem.product.admin/v1` foi lido só pelo resumo da Central; as rotas exatas precisam ser conferidas no contrato oficial antes de implementar. O contrato de suporte (`CENTRAL_CONTRACT.md` do sysordem-mobile) também não foi lido na íntegra.

## Próximo passo
Fase 1: o dono segue o roteiro de `TESTE_NO_ANDROID.md` no celular; em paralelo, o dono liga a Brevo no servidor (`IMPLANTACAO.md`). Pendência paralela: integração com a Central.

## Pendências do dono
Ver `DECISOES.md`, seção "Pendentes".
