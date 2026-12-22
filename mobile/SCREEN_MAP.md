# Mapa de telas mobile

Cada tela tem um **código fixo** no padrão `MEF-MOD-NN` (padrão SysOrdem). Códigos nunca mudam nem são reaproveitados. O catálogo oficial ficará em `packages/shared` com teste que acusa rota sem código e código repetido; esta tabela é a proposta inicial.

| Código | Tela | Entrega |
|---|---|---|
| MEF-BOA-01 | Boas-vindas e limites do app (o que é e o que não é) | MVP 1 |
| MEF-AUT-01 | Login | MVP 1 |
| MEF-AUT-02 | Cadastro (com confirmação de 18+) | MVP 1 |
| MEF-AUT-03 | Recuperar senha | MVP 1 |
| MEF-AUT-04 | Criar nova senha, aberta pelo link do e-mail — `/redefinir-senha` | MVP 1 (feita) |
| MEF-CON-01 | Consentimentos (registros de bem-estar; aceitar e retirar) — `/consentimentos` | MVP 1 (feita) |
| MEF-HOJ-01 | Hoje: check-in do dia, próxima ação e projeto principal | MVP 1 |
| MEF-CHK-01 | Check-in: foco, disposição, emoção, sono, execução, nota opcional — `/checkin` | MVP 1 (feita) |
| MEF-HIS-01 | Histórico: lista (calendário depois) — `/historico` | MVP 1 (lista feita) |
| MEF-HIS-02 | Detalhe/edição/exclusão de um check-in — `/historico/[id]` | MVP 1 (feita) |
| MEF-PRO-01 | Projetos: lista e criação — `/projetos` | MVP 1 (feita) |
| MEF-PRO-02 | Projeto: detalhe e tarefas — `/projetos/[id]` | MVP 1 (feita) |
| MEF-PRO-03 | Tarefa: próxima ação, situação, prioridade, prazo, o que já travou e exclusão — `/projetos/tarefa/[id]` | MVP 1 (feita) |
| MEF-RET-01 | Retomada: protocolo guiado em três passos — `/retomada/[id]` | MVP 1 (feita) |
| MEF-PAI-01 | Painel dos últimos 7 dias: resumo descritivo — `/painel` | MVP 1 (feita) |
| MEF-AJU-01 | **Ajuda agora** (offline, também antes do login) | MVP 1 |
| MEF-CFG-01 | Configurações: lembrete diário, consentimentos e conta — `/configuracoes` | MVP 1 (feita) |
| MEF-CFG-02 | Excluir conta, no app e como página pública — `/excluir-conta` | MVP 1 (feita) |
| MEF-SUP-01 | Preciso de ajuda (chamado de suporte técnico para a Central) | MVP 1 |
| MEF-SUP-02 | Meus chamados e respostas | MVP 1 |
| MEF-ASS-01 | Planos e assinatura (assinar, restaurar compras, situação, como cancelar) | MVP 1 |
| MEF-ERR-01 | Erro inesperado (código da tela + código do erro) | MVP 1 |
| MEF-IAS-01 | Sugestão da IA: próxima ação (sempre identificada como IA, sem chat) | MVP 2 |
| MEF-IAS-02 | Revisão semanal | MVP 2 |
| MEF-REL-01 | Relatórios: pré-visualização e exportação voluntária | MVP 2 |

Não existe tela de conversa livre com a IA (decisão em `DECISOES.md`).

Navegação inferior sugerida: Hoje | Projetos | Histórico | Painel | Perfil.

Identidade visual: **marca própria** do Mente em Foco (não usa as cores SysOrdem), com tom acolhedor, bom contraste (acessibilidade) e botões grandes.
