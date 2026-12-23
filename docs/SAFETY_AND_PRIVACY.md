# Segurança, privacidade e responsabilidade

> Este documento descreve controles técnicos e de produto. **Não substitui revisão jurídica.** Nada aqui declara conformidade com a LGPD; isso exige avaliação de advogado especializado antes do lançamento.

## Dados
Registros de humor, sono e funcionamento podem revelar informações de saúde e devem ser tratados como **dado pessoal sensível** (LGPD, art. 5º, II, e art. 11). Isso implica, entre outros pontos a confirmar com a assessoria jurídica:
- consentimento **específico e destacado**, separado dos termos de uso, para cada finalidade sensível;
- proibição de usar esses dados para finalidades não informadas (publicidade, perfilamento, venda);
- proteção reforçada em trânsito, em repouso e nos backups.

## Idade mínima
- O MVP é **somente para maiores de 18 anos**.
- No cadastro, o usuário confirma que tem 18 anos ou mais (caixa obrigatória, sem pedir data de nascimento, para não coletar dado desnecessário). O servidor grava `age_confirmed_at`.
- A loja de aplicativos deve ser configurada com a classificação etária correspondente.
- Atendimento a menores só poderá ser estudado em fase futura, com revisão jurídica própria.

## Finalidades e consentimentos
| Finalidade | Obrigatório para usar o app? | Pode revogar? |
|---|---|---|
| Termos de uso | Sim | Encerrando a conta |
| Aviso de privacidade | Sim (ciência) | — |
| Registros de bem-estar (check-in, diário) | Sim, para a função principal | Sim (encerra a função) |
| Processamento por IA | **Não** — opcional, desligado por padrão | Sim, a qualquer momento |
| Lembretes | Não | Sim |
| Compartilhar relatório com profissional | Não — pedido a cada envio | Sim |

Cada consentimento guarda a **versão do texto** aceito. Mudou o texto, pede de novo.

## Transferência internacional
Se o provedor de IA processar dados fora do Brasil, isso é transferência internacional (LGPD, art. 33). Antes de ativar a IA em produção:
- informar no aviso de privacidade qual provedor, qual país e quais dados vão;
- confirmar no contrato do provedor que os dados **não são usados para treinamento** e o prazo de retenção do lado dele;
- enviar ao provedor só o mínimo (ver `AI_GUARDRAILS.md`): sem nome, e-mail ou identificador direto.

## Encarregado de dados (DPO)
Definir antes do lançamento o encarregado e um canal de contato publicado no app e no aviso de privacidade. **Pendente: decisão do dono.**

## Retenção e descarte (proposta, a validar juridicamente)
| Dado | Prazo |
|---|---|
| Check-ins, projetos, tarefas, obstáculos | Enquanto a conta existir |
| Insights da IA | 90 dias, depois apagados automaticamente |
| Relatórios exportados (arquivo gerado) | 7 dias, depois apagados |
| Conta excluída | Desativada na hora; apagada de vez 7 dias depois do pedido |
| Backups | Rotação de 30 dias (dados excluídos somem dos backups nesse prazo) |
| Logs técnicos | 30 dias, sem conteúdo pessoal |
| Eventos de auditoria | 12 meses, sem conteúdo íntimo |
| Tokens de push de aparelhos inativos | Removidos após 90 dias sem uso |

Uma rotina na API passa de hora em hora, apaga as contas com pedido de exclusão vencido e registra só a quantidade. Outra rotina passa uma vez por dia e ao iniciar a API, apaga os eventos de auditoria com mais de 12 meses e registra só a quantidade. Os outros prazos da tabela ainda não têm rotina.

**Backups:** o prazo de 30 dias só vale se a cópia diária estiver agendada no servidor (é ela que descarta as antigas, com mais de 14 dias) e se as cópias guardadas fora do servidor também forem descartadas. Depois de restaurar uma cópia, é preciso excluir de novo as contas cujo pedido foi feito depois dela.

**Chamados já enviados** ficam na Central SysOrdem; apagar lá depende de contrato com a Central (pendente). Chamado ainda não enviado não sai depois do pedido de exclusão.

## Exigências das lojas de aplicativos
Conferir as regras atuais da Apple e do Google antes de publicar. Itens já conhecidos:
- **excluir a conta pelo próprio app** (Configurações → Dados → Excluir conta), não só por e-mail;
- **Google Play:** link público na web para pedir exclusão de conta e dados (ex.: `https://mentefoco.sysordemsaude.com.br/excluir-conta`) e preenchimento do formulário de segurança dos dados;
- **Apple:** rótulos de privacidade na App Store; se houver login com Google ou outro login social, oferecer também "Entrar com Apple";
- aviso de privacidade acessível por link público;
- o app não pode se apresentar como dispositivo médico nem prometer resultado de saúde.

## Controles mínimos
- mapear finalidade e base legal para cada tratamento;
- consentimentos granulares, sem consentimento genérico;
- aviso de privacidade claro e linguagem acessível;
- coletar apenas o necessário;
- criptografia TLS em trânsito e criptografia em repouso;
- gestão de chaves e segredos fora do repositório;
- controle de acesso por função e por usuário;
- MFA para contas administrativas;
- logs de auditoria sem notas íntimas;
- backups criptografados e testes de restauração;
- plano de incidentes e canal de atendimento;
- exportação, correção e exclusão;
- contratos e avaliação de operadores/suboperadores (hoje: Brevo, que recebe o endereço de e-mail e a mensagem de recuperação de senha; citar no aviso de privacidade, com o país de processamento);
- política de retenção e descarte (tabela acima).

## Situações de risco
Ver `PROTOCOLO_DE_RISCO.md`. O app oferece caminhos de ajuda humana; não avalia risco nem monitora.

## Compartilhamento
Relatório só é compartilhado mediante ação explícita do usuário, com seleção de conteúdo e destinatário. Não compartilhar com empregador, familiares, clínicas ou profissionais por padrão.

## Notificações
Push deve usar texto neutro: “Seu lembrete está disponível”, nunca expor humor, suspeita clínica ou observações na tela bloqueada.

## Segurança operacional
- OWASP MASVS/MSTG como referência para mobile;
- OWASP ASVS/API Security como referência para backend;
- dependências atualizadas e análise de vulnerabilidades;
- rate limiting, proteção contra brute force e abuso;
- testes de autorização horizontal/vertical;
- segregação staging/produção;
- resposta a incidentes documentada.
- servidor compartilhado SysOrdem: contêineres, rede, volume, banco e porta **exclusivos** do MEF; o banco do MEF não é acessível pelos outros projetos.

## Antes do lançamento
Revisão jurídica LGPD, relatório de impacto (RIPD) quando indicado, definição do encarregado, revisão de segurança independente, validação das mensagens de saúde e do protocolo de risco por profissional habilitado, e conferência das regras das lojas.
