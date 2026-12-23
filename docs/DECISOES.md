# Decisões do projeto

Registro curto das decisões. Mudar uma decisão = nova linha explicando o porquê; não apagar a antiga.

## Tomadas pelo dono
| Data | Decisão |
|---|---|
| 2026-12-19 | Sigla das telas: **MEF** (`MEF-MOD-NN`). |
| 2026-12-19 | API em **mef.sysordemsistemas.com.br** (não no site principal). Substituída em 2026-12-20. |
| 2026-12-20 | Endereço do app e da API: **mentefoco.sysordemsaude.com.br** (domínio sysordemsaude.com.br, mesmo servidor compartilhado). |
| 2026-12-19 | Roda no **servidor compartilhado** SysOrdem, com contêineres, rede, volume, banco e porta próprios. |
| 2026-12-19 | **Marca própria**: o app não usa as cores SysOrdem (exceção à seção 8 do padrão, por ser app de bem-estar para o público geral). |
| 2026-12-19 | Corrigir a documentação (prioridade alta da avaliação) antes de escrever código. |
| 2026-12-19 | **Venda direta ao usuário (B2C).** A única vendedora é a **SysOrdem Sistemas**. Sem empresas clientes nem licenças corporativas. |
| 2026-12-19 | **Planos:** gratuito (check-in, histórico, projetos, retomada, lembrete local, painel de 7 dias) e Premium (IA, relatório para profissional, painel completo, lembretes de retomada). "Ajuda agora", exportar e excluir sempre grátis. |
| 2026-12-19 | **Preços de lançamento:** Premium R$ 14,90/mês ou R$ 119,90/ano, teste grátis de 7 dias; IA limitada a 5 próximas ações/dia e 1 revisão/semana. |

## Padrões adotados na revisão da documentação (podem ser revistos pelo dono)
| Data | Decisão | Motivo |
|---|---|---|
| 2026-12-19 | MVP dividido em **MVP 1** (sem IA/n8n) e **MVP 2** (IA, n8n, relatórios). | Validar o essencial com usuários reais mais cedo. |
| 2026-12-19 | **Sem chat livre** com a IA no MVP. | É a função de maior risco em app de bem-estar. |
| 2026-12-19 | **Somente maiores de 18 anos**, com confirmação no cadastro (sem data de nascimento). | Dados de saúde de menores têm regras mais rígidas. |
| 2026-12-19 | Lembrete diário de check-in **agendado no celular**, sem n8n. | Mais simples, mais privado, funciona offline. |
| 2026-12-19 | **Login próprio** (e-mail e senha, argon2id, refresh com rotação). | Dados só no nosso servidor, sem mais um operador. |
| 2026-12-19 | Offline: id gerado no celular + envio idempotente + vence a edição mais recente; um check-in por dia. | Simples e previsível. |
| 2026-12-19 | Expo Router confirmado; Redis/BullMQ fora do MVP 1. | Remover contradição e complexidade desnecessária. |
| 2026-12-19 | Valores de enums do banco em inglês (`calm`, `anxious`...). | Seguir a regra "nomes em inglês no banco". |
| 2026-12-19 | Gestão de clientes, planos, licenças, cobrança, suporte e acesso **na Central SysOrdem**; MEF sem painel administrativo próprio. Contratos `support.ticket/v1` e `product.admin/v1`, como os outros produtos. | Pedido do dono; padrão do universo SysOrdem. |
| 2026-12-19 | A Central gerencia a conta e a assinatura, **nunca o conteúdo** de bem-estar; só admin, financeiro e suporte veem assinantes individualmente. | Dados de saúde; LGPD; confiança do usuário. |
| 2026-12-19 | Cobrança no lançamento **pela loja** (Apple/Google); canal direto SysOrdem (Asaas pela Central) previsto para depois. A Central é o painel único de assinantes e receita nos dois casos. | Mais simples e confiável no início; o Brasil já permite pagamento fora da loja, mas taxas e regras precisam ser conferidas. |
| 2026-12-19 | Validação das compras direto nas APIs oficiais das lojas, sem intermediário. | Evitar mais um operador de dados. |
| 2026-12-19 | Cobrança nunca bloqueia exportar/excluir dados nem a tela "Ajuda agora". | Direitos do titular e segurança. |
| 2026-12-20 | Excluir um check-in apaga de verdade, sem cópia "apagada" guardada. | Privacidade: o que a pessoa apaga some do banco (e dos backups em até 30 dias). |
| 2026-12-20 | Observações criptografadas com AES-256-GCM e chave `NOTES_ENCRYPTION_KEY` no arquivo de segredos do servidor, gerada na primeira implantação e nunca trocada automaticamente. | Perder a chave = perder as observações: o dono guarda cópia do `.env.producao` fora do servidor. |
| 2026-12-21 | Sem internet, o protocolo de risco roda no próprio aparelho (mesma lista do servidor) para mostrar o cartão de ajuda na hora; a sincronização não repete o cartão. | A ajuda não pode depender de internet. |
| 2026-12-21 | Na web, a fila de check-ins fica só na memória da aba. | Mesmo critério do token: nada sensível em armazenamento comum do navegador. |
| 2026-12-22 | "Próxima ação" escolhida por regra simples (em andamento, depois prioridade, prazo e a mais antiga), sem IA. | Previsível, gratuita e funciona sem IA. |
| 2026-12-22 | Projetos e tarefas não exigem o consentimento de bem-estar, e os nomes ficam sem criptografia própria no banco (só observações e obstáculos são cifrados). | São organização pessoal, não registro de saúde; segue o modelo de dados. A rever na revisão jurídica. |
| 2026-12-22 | Registrar o que travou exige o consentimento de bem-estar na **versão 2** do texto. Quem aceitou a versão 1 continua fazendo check-in e só vê o pedido novo ao usar a retomada. | Motivos como cansaço e frustração podem ser dado sensível, e o texto anterior não os citava. |
| 2026-12-22 | A retomada marcada aparece na tela Hoje, sem notificação. | O lembrete pelo servidor é do MVP 2 (Premium). |
| 2026-12-22 | Conta excluída é apagada de vez **7 dias** depois do pedido; não há botão para desfazer. | Cabe no limite de 30 dias já com a rotação dos backups. |
| 2026-12-22 | Toda chamada com login confere no banco se a conta segue ativa. | O token de acesso vale até 15 minutos; sem isso, a conta excluída continuaria aberta nesse tempo. |
| 2026-12-22 | Lembrete diário: um aviso por dia, com horário e escolha de dias; não avisa se o check-in já foi feito e para após 14 dias sem abrir o app. O "silêncio" é atendido por essas escolhas, sem uma faixa de horário separada. | Não ser insistente; com um só aviso, no horário que a pessoa escolheu, a faixa de silêncio não acrescenta nada. |
| 2026-12-22 | O horário do lembrete é aproximado no Android (sem pedir a permissão de alarme exato). | Alguns minutos de diferença não atrapalham, e a permissão extra pesa na análise da loja. |
| 2026-12-22 | No celular, nome, e-mail, id e fuso de quem está com a conta aberta ficam no armazenamento seguro do aparelho. | Sem isso o app não abre sem internet. São apagados ao sair, excluir a conta ou perder a sessão. |
| 2026-12-22 | E-mail por SMTP padrão, configurado só no servidor (`SMTP_*`, `EMAIL_FROM`). | Serve para qualquer provedor e permite trocar sem mudar o app. O link leva o token depois do `#`, para não aparecer nos registros de acesso. |
| 2026-12-22 | **Brevo**, plano gratuito, para os e-mails (escolha do dono), com chave própria deste app. | Conta e domínio já prontos, os mesmos do e-commerce. E-mail só em texto: no HTML ela troca os links para contar cliques. A Brevo processa o e-mail da pessoa e o texto da mensagem, inclusive o link; por isso ele vale 30 minutos e uma vez só. |
| 2026-12-22 | Na web, a conta continua aberta ao recarregar, por cookie que o código da página não lê, e termina ao fechar o navegador. | Os dados são íntimos e o computador pode ser compartilhado; no celular a sessão segue por 30 dias. |
| 2026-12-22 | Rotina diária apaga registros de auditoria com mais de 12 meses. Publicação autorizada pelo dono. | Cumprir o prazo proposto em `SAFETY_AND_PRIVACY.md`; o prazo ainda passa pela revisão jurídica. |
| 2026-12-22 | Testes de ponta a ponta com Playwright, dentro do ensaio de implantação do CI, com endereço `mef.test`. | Usa as mesmas imagens, banco e nginx da produção; o teste recusa qualquer endereço que não seja de teste. |

## Pendentes
| Decisão | Até quando | Quem |
|---|---|---|
| Atualização automática e aviso de versão ligados desde o início? (padrão SysOrdem: sim) | Fase 0 | Dono |
| Protocolo de risco validado por profissional de saúde mental | Antes da Fase 2 | Dono + profissional |
| Provedor de IA de produção e país de processamento | Antes da Fase 2 | Dono |
| Encarregado de dados (DPO) e canal de contato | Antes do lançamento | Dono |
| Revisão jurídica LGPD e prazos de retenção | Antes do lançamento | Dono + advogado |
| Marca "Mente em Foco" livre no INPI e nas lojas | Antes de investir em marca | Dono |
| Nota fiscal e tributação das vendas pela loja e pelo canal direto | Antes de vender | Dono + contador |
| Extensão do contrato `product.admin/v1` para assinante individual na Central | Antes da etapa 2 | Dono (mudança na Central) |
| Nome técnico do produto na Central (proposto: `sysordem-mente-em-foco`) e porta interna | Fase 0 | Dono |
| Contas de desenvolvedor Apple (anual) e Google Play (taxa única) | Antes de publicar | Dono |
