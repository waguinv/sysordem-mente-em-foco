# Changelog

## 2026-12-22 — Testes de ponta a ponta
- A cada publicação, um navegador usa o sistema completo como uma pessoa (cadastro, check-in, projeto, sair, entrar e excluir a conta) antes de a versão poder ir para o servidor.

## 2026-12-22 — Prazo dos registros de auditoria
- Uma rotina diária apaga os registros de auditoria com mais de 12 meses. Ela não toca em contas, check-ins, projetos nem consentimentos.

## 2026-12-22 — Conta aberta ao recarregar o site
- No site, recarregar a página não encerra mais a conta. Ao fechar o navegador, é preciso entrar de novo.
- Sair sem internet vale mesmo depois de recarregar a página.
- Se outra aba entrar com outra conta, a primeira pede para entrar de novo em vez de gravar na conta errada.

## 2026-12-22 — Recuperar a senha por e-mail
- Nova tela "Criar nova senha" (MEF-AUT-04), aberta pelo link do e-mail. O link vale 30 minutos e uma vez só; trocar a senha encerra as sessões abertas.
- Enquanto o servidor não tiver e-mail configurado, o app avisa que a recuperação ainda não está disponível, em vez de prometer uma mensagem.
- O e-mail vai só em texto, para o serviço de envio não trocar o link.
- O código do link some do endereço do navegador logo que a tela abre.

## 2026-12-22 — Abrir o app sem internet
- No celular, o app abre com a conta aberta mesmo sem conexão, e o check-in pode ser feito e guardado.
- A renovação do acesso acontece uma vez só, mesmo com vários pedidos ao mesmo tempo (antes podia encerrar a sessão).
- Sair, excluir a conta ou perder a sessão apaga do aparelho os dados de quem estava usando.

## 2026-12-22 — Versão de teste para Android
- O GitHub gera o instalador (APK) e confere se ele abre num Android simulado.
- O app não entra na cópia automática do Android e não pede acesso a arquivos.

## 2026-12-22 — Lembrete diário de check-in
- Em Configurações, no app do celular: horário e dias (todos ou segunda a sexta).
- O aviso não aparece no dia em que o check-in já foi feito, e para sozinho depois de 14 dias sem abrir o app.
- Texto neutro na tela bloqueada. No navegador, a tela explica que o lembrete só existe no celular.

## 2026-12-22 — Exclusão de conta
- Tela Configurações, com consentimentos e "Excluir minha conta".
- Excluir pede a senha e uma confirmação; a conta é desativada na hora e os dados são apagados de vez em cerca de 7 dias.
- Página pública `/excluir-conta`, para pedir a exclusão sem abrir o app.
- Conta excluída perde o acesso na hora em todos os aparelhos.

## 2026-12-22 — Painel de 7 dias
- Foco e disposição por dia, com a média dos dias registrados; dia sem check-in não conta como zero.
- Contagem de como a pessoa se sentiu, sono, execução, tarefas concluídas, retomadas e o que travou.
- O painel só resume os registros; não faz avaliação de saúde.

## 2026-12-22 — Retomada
- Botão "Travei nesta tarefa": em três passos, a pessoa diz o que travou, escolhe um passo pequeno e quando voltar.
- A tela Hoje mostra a retomada marcada e, na hora, o botão "Retomar agora".
- A tarefa guarda o que já travou, com opção de apagar cada registro.
- Texto do consentimento de bem-estar na versão 2, incluindo esses registros (rascunho, a revisar por advogado).

## 2026-12-22 — Projetos, tarefas e próxima ação
- Projetos com situação (em andamento, em pausa, concluído, arquivado) e um projeto principal.
- Tarefas com próxima ação, situação, prioridade e prazo opcional.
- A tela Hoje mostra a próxima ação do projeto principal, com o botão Concluir.
- Excluir projeto ou tarefa apaga de vez, com confirmação.

## 2026-12-21 — Check-in sem internet
- Sem internet, o check-in fica guardado no aparelho e é enviado sozinho quando a conexão volta.
- A tela Hoje mostra quantos check-ins esperam envio; sair da conta avisa antes de apagar os não enviados.
- O cartão de ajuda aparece mesmo sem internet.

## 2026-12-20 — Check-in diário
- Check-in do dia com foco, disposição, como se sentiu, sono, execução e observação opcional (guardada criptografada).
- Consentimento específico para os registros de bem-estar, com opção de retirar.
- Histórico com edição e exclusão definitiva; a tela Hoje mostra o check-in do dia.
- Observação com sinal de sofrimento intenso mostra um cartão discreto com opções de ajuda (sem guardar o motivo).

## 2026-12-20 — No ar
- App e API instalados em https://mentefoco.sysordemsaude.com.br, com HTTPS, atualização automática e backup diário.

## 2026-12-20 — Novo endereço
- O app e a API passam a ficar em mentefoco.sysordemsaude.com.br (antes mef.sysordemsistemas.com.br). Nada estava no ar.
- A API passa a usar a porta local 8031 no servidor (a 8021 já é da loja virtual).

## 2026-12-20 — Implantação e atualização automática
- Scripts para instalar no servidor compartilhado (docs/IMPLANTACAO.md), com backup antes de migrar.
- Atualização automática a cada 10 minutos, só com CI aprovado; versão web do app com aviso de versão.
- Docker local voltou a funcionar; testes de integração passam também no computador do dono.

## 2026-12-20 — Fase 0 (fundação, parcial)
- Monorepo com API, app e pacote compartilhado; login, suporte com a Central, telas iniciais e Ajuda agora.
- Testes de integração escritos, mas ainda não rodados (Docker indisponível).

## 2026-12-19 — Venda direta ao usuário
- Modelo comercial definido: venda direta ao usuário, vendedora única SysOrdem Sistemas.
- Removidas empresas clientes e licenças; entram planos, assinatura individual, avisos das lojas, cortesia e bloqueio pela Central.
- Cobrança no lançamento pela loja (Apple/Google); canal direto pelo Asaas previsto para depois.
- Grátis para sempre: "Ajuda agora", exportar, excluir e ver o histórico.
- Planos definidos: gratuito (registro e organização) e Premium (IA, relatório, painel completo, lembretes de retomada). 
- Preços de lançamento: Premium R$ 14,90/mês ou R$ 119,90/ano, 7 dias grátis; limite diário de uso da IA.

## 2026-12-19 — Integração com a Central SysOrdem
- Criado `docs/INTEGRACAO_CENTRAL.md`: suporte (chamados e respostas), empresas, planos, licenças, situação da assinatura, cobrança pela Central e perfis de acesso.
- Regra: a Central gerencia a conta, nunca o conteúdo de bem-estar; responsável da empresa não vê dados de colaboradores.
- Banco, API, arquitetura, telas, roadmap e variáveis de ambiente atualizados.

## 2026-12-19 — Revisão da documentação
- Criado o protocolo de risco (rascunho a validar por profissional), com tela "Ajuda agora" offline.
- Definido público de maiores de 18 anos.
- Privacidade: dados de saúde como sensíveis, transferência internacional, encarregado, tabela de retenção e exigências das lojas.
- MVP dividido em MVP 1 (sem IA/n8n) e MVP 2; chat livre com IA retirado.
- Lembrete diário de check-in passa a ser agendado no celular.
- Modelo de dados e API completados (sessões, termos versionados, aparelhos, sincronização offline, exclusão de conta, exportação).
- Contradições corrigidas (pasta `database/`, Expo Router, Redis, chat).
- Registradas as decisões do dono: sigla MEF, API em mef.sysordemsistemas.com.br (trocado depois por mentefoco.sysordemsaude.com.br), servidor compartilhado, marca própria.
- Criados `docs/STATUS.md`, `docs/DECISOES.md` e este changelog.
