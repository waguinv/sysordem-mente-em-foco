# Integração com a Central SysOrdem

**Modelo comercial (decidido pelo dono em 2026-12-19):** venda **direta ao usuário (B2C)**. A única vendedora é a **SysOrdem Sistemas**. Não há empresas clientes revendendo ou comprando licenças para funcionários.

A **Central SysOrdem** (`waguinv/SysOrdem-Central`) é o ponto de gestão de todos os produtos: assinantes, planos, financeiro, suporte, perfis de acesso e auditoria. O Mente em Foco (código **MEF**) é gerenciado por ela.

Antes de implementar, conferir os contratos oficiais:
- Suporte: `docs/support/CENTRAL_CONTRACT.md` no `sysordem-mobile` (`sysordem.support.ticket/v1` e `sysordem.support.event/v1`).
- Administração de produto: `sysordem.product.admin/v1` — ver `docs/integracao/central-admin.md` no Remote Support, `docs/integrations/central-sysordem.md` no Commercial AI e `lib/remote-admin.ts` na Central. O MEF precisará de uma **extensão para assinante individual** (a Central hoje administra empresas); essa extensão deve ser especificada junto com a Central antes de implementar.

## Regra de ouro: a Central gerencia a conta e a assinatura, nunca o conteúdo
O MEF guarda dados de saúde. Saber que alguém usa um app de bem-estar mental já é informação sensível.

| A Central PODE ver/fazer | A Central NUNCA recebe |
|---|---|
| Assinante: nome, e-mail, plano, canal de pagamento, situação e vencimento | Check-ins, humor, sono, observações, obstáculos |
| Números do negócio: assinantes ativos, novos, cancelados, receita, reembolsos | Insights da IA, relatórios, frequência de uso por pessoa |
| Dar cortesia (dias grátis), bloquear conta por fraude/abuso, reativar | Acesso "como se fosse o usuário" (personificação) |
| Chamados de suporte: código da tela, versão, relato escrito pela pessoa | Dados do diário anexados ao chamado |
| Auditoria das ações feitas pela Central | Quem acionou a tela "Ajuda agora" |

**Quem vê assinantes individualmente na Central:** administrador, financeiro e suporte. Comercial, marketing e leitura veem **só números agregados** do MEF. Isso precisa ser configurado nos perfis da Central (mudança na Central).

O MEF **não tem painel administrativo próprio**: toda gestão acontece na Central (perfis, MFA e auditoria já existem lá).

## Etapa 1 — Suporte (Fase 0)
- Botão **"Preciso de ajuda"** (suporte técnico; diferente de "Ajuda agora", que é o protocolo de risco) envia `sysordem.support.ticket/v1` para `POST {SUPPORT_CENTRAL_URL}/v1/tickets` com `X-SysOrdem-Product: sysordem-mente-em-foco`, `X-SysOrdem-Timestamp`, `X-SysOrdem-Signature: sha256=<HMAC("<ts>.<corpo>")>`, `Idempotency-Key` e reenvio com espera exponencial.
- O chamado leva: aplicação, versão, código da tela (`MEF-...`), rota modelo, relato, contato e **situação da assinatura** (plano e canal), para o suporte resolver problemas de cobrança sem precisar perguntar. **Nunca** dados do diário.
- Antes de enviar, o app avisa: "Não escreva aqui informações sobre sua saúde. O suporte cuida de problemas técnicos, de conta e de pagamento." Se o relato bater na lista do protocolo de risco, o app mostra "Ajuda agora" e pergunta se a pessoa ainda quer enviar.
- `POST /api/v1/support/central/events` recebe `sysordem.support.event/v1` (`status_changed`, `replied`); notificação com texto neutro ("Há uma resposta do suporte").
- `GET /api/v1/health` para a Central verificar disponibilidade.
- Na Central: `eventsUrl`, `healthUrl` e segredo próprio em `SUPPORT_PRODUCT_SECRETS`.

## Etapa 2 — Assinaturas e financeiro (Fase 1, antes de vender)

### Planos (decidido pelo dono em 2026-12-19)
| Recurso | Gratuito | Premium |
|---|---|---|
| Check-in diário (com offline) | ✔ | ✔ |
| Histórico, edição e exclusão | ✔ | ✔ |
| Projetos, tarefas e próxima ação | ✔ | ✔ |
| Protocolo de retomada | ✔ | ✔ |
| Lembrete diário local | ✔ | ✔ |
| Painel básico (últimos 7 dias) | ✔ | ✔ |
| Tela "Ajuda agora", exportar e excluir dados | ✔ sempre | ✔ |
| Painel completo (30/90 dias e comparações) | — | ✔ |
| Assistente IA (próxima ação e revisão semanal) | — | ✔ |
| Relatório para levar ao profissional | — | ✔ |
| Lembretes de retomada pelo servidor | — | ✔ |

- O gratuito é útil sozinho: ninguém precisa pagar para registrar o dia e se organizar.
- O pago concentra o que tem custo por uso (IA) e o que agrega mais valor.
- O app nunca usa culpa, contagem regressiva ou pressão para vender ("oferta acaba em 5 minutos").
### Preços de lançamento (decidido pelo dono em 2026-12-19)
| Plano | Preço | Código |
|---|---|---|
| Premium mensal | **R$ 14,90/mês** | `premium_monthly` |
| Premium anual | **R$ 119,90/ano** (≈ R$ 10/mês) | `premium_yearly` |
| Teste grátis | **7 dias**, sem cobrança se cancelar antes | — |

- O teste grátis vale uma vez por pessoa (controle da própria loja).
- **Limite de uso da IA no Premium:** 5 sugestões de próxima ação por dia e 1 revisão semanal. Ao atingir: "Você já usou as sugestões de hoje. Amanhã tem mais." — sem oferta de compra extra.
- Preço revisto depois de haver avaliações nas lojas e o custo real da IA medido. Mudança de preço não afeta quem já assina até a próxima renovação, conforme as regras de cada loja.
- Referência de mercado (App Store BR, ago/2026): Daylio Pro R$ 24,90/mês, Headspace R$ 19,90/mês, Calm R$ 199,90/ano.
- Estimativa por assinante mensal, antes de IA e servidor: ~R$ 11–12 (descontando ~15% da loja e imposto). **Não confirmado:** taxa da loja nas páginas oficiais e imposto com o contador.

### Canais de pagamento
No Brasil, desde 2026, Apple e Google permitem, para apps que não são jogos, oferecer pagamento fora da loja além (ou no lugar) do sistema da loja, com taxas e regras próprias. Por isso o MEF prevê dois canais, todos registrados na Central:

| Canal | Como funciona | Quando |
|---|---|---|
| **Loja** (compra no app pela Apple / Google) | A loja cobra, renova, cancela e (na Apple) reembolsa. O servidor do MEF recebe os avisos oficiais da loja, confere e atualiza a assinatura; depois repassa à Central. | **Lançamento** (padrão: mais simples, confiável para o usuário, reembolso e fraude tratados pela loja) |
| **Direto SysOrdem** (PIX/cartão/boleto pelo Asaas, emitido pela Central) | A Central cobra; ao confirmar o pagamento, manda o MEF liberar o período. A SysOrdem assume reembolso, fraude e suporte de pagamento. | **Depois**, se a taxa menor compensar — exige conferir as regras e taxas oficiais vigentes de cada loja e usar as APIs de pagamento alternativo exigidas por elas |
| **Cortesia** | A Central concede dias grátis (ex.: parceiro, teste, compensação), com motivo. | Qualquer momento |

Uma pessoa tem **uma assinatura por vez**, independente do canal. A **Central é o painel único** de assinantes e receita, venha o dinheiro da loja ou do Asaas.

### Situação da assinatura
- **Teste grátis** (se houver) → **Ativa** → **Em atraso/tolerância** (a loja tenta cobrar de novo; acesso mantido) → **Expirada** (volta ao plano gratuito) / **Cancelada** (vale até o fim do período pago) / **Reembolsada**.
- **Bloqueada pela Central**: só por fraude ou abuso, com motivo e auditoria.

### O que a Central consegue fazer (contrato `product.admin/v1`, extensão B2C)
| Ação | Perfis na Central (proposta) |
|---|---|
| Painel: ativos, em teste, em atraso, cancelados no mês, receita por canal, reembolsos | todos leem (agregado) |
| Buscar assinante **pelo e-mail exato ou pelo protocolo do chamado** e ver plano, canal, situação e vencimento | admin, financeiro, suporte |
| Dar ou retirar cortesia (dias), com motivo | admin, financeiro |
| Confirmar pagamento do canal direto (+1, 3, 6 ou 12 meses) | admin, financeiro |
| Bloquear / reativar conta (fraude, abuso) | admin |
| Planos e preços de referência | admin, financeiro |
| Auditoria das ações da Central (operador e motivo) | admin |

Não há listagem livre de todos os assinantes com dados pessoais para perfis comerciais ou de marketing.

A Central **não cancela nem reembolsa** assinatura de loja: isso é feito pelo usuário na loja (Apple) ou pelo console do Google Play. A Central mostra o resultado.

### Ligação técnica
- Endereço **somente interno** (mesmo servidor): `http://127.0.0.1:<porta do MEF>/api/central/v1`. Pela internet, 404.
- Segredo de servidor `CENTRAL_ADMIN_SECRET` (32+ caracteres), copiado de servidor para servidor.
- Eventos de assinatura (nova, renovada, cancelada, reembolsada, expirada) do MEF para a Central: assinados com HMAC, idempotentes, com fila e reenvio. Levam o id do assinante no MEF, plano, canal, valor e datas — nunca dados de uso.

### Regras que a cobrança nunca quebra
- **Grátis para sempre:** tela "Ajuda agora", exportar e excluir os próprios dados, ver o histórico já registrado.
- Assinatura vencida não apaga dados; o usuário volta ao plano gratuito.
- Excluir a conta com assinatura de loja ativa: o app avisa que é preciso **cancelar a assinatura na loja** e mostra o caminho (a exclusão da conta não cancela a cobrança da loja).
- Sem cobrança de menores (o app já é 18+).
- Botão "Restaurar compras" na tela de assinatura (exigência das lojas para compras na loja).

### Pendências antes de cobrar
- **Contador:** emissão de nota fiscal e tributação das vendas pela loja e pelo canal direto.
- **Planos e preços:** o que é gratuito e o que é pago (ver `DECISOES.md`).
- Conferir nas páginas oficiais da Apple e do Google as regras e taxas vigentes no Brasil.
- Decidir se a validação de compras da loja será feita direto pelas APIs oficiais (padrão proposto: sim, sem intermediário, para não incluir mais um operador de dados).

## Perfis dentro do MEF
| Perfil | Quem é | O que faz |
|---|---|---|
| `user` | Pessoa que usa o app | Seus próprios dados e sua assinatura |
| Central (serviço) | A Central SysOrdem | Contrato `product.admin/v1`, só pelo endereço interno |

Não existe perfil "administrador SysOrdem" dentro do MEF com acesso a dados de usuários.

## Testes obrigatórios da integração
- Assinatura HMAC inválida ou fora da janela de 300 s é recusada.
- Mesmo chamado ou evento enviado duas vezes não duplica.
- Caminho `/api/central/v1` não responde pela internet.
- Nenhuma resposta ou evento para a Central contém dados de bem-estar (teste que varre os campos).
- Aviso de loja falso ou com assinatura inválida é recusado.
- Assinatura expirada: o usuário ainda vê o histórico, exporta, exclui e abre "Ajuda agora".
