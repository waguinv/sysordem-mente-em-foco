# Requisitos do produto (PRD)

## Problema
Pessoas podem ter dificuldade para manter foco, organizar tarefas e retomar projetos após obstáculos. O produto oferece registro estruturado, acompanhamento longitudinal e estratégias práticas.

## Personas iniciais
1. Pessoa que deseja entender seus padrões de foco e energia.
2. Pessoa que começa projetos, perde ritmo e quer apoio para retomar.
3. Pessoa que deseja organizar observações para uma consulta profissional.

## Jornada principal
Onboarding → consentimento → check-in diário → painel → identificar obstáculo → próxima ação → lembrete opcional → revisão semanal.

## Requisitos funcionais
- RF01: criar conta e autenticar com segurança.
- RF02: registrar consentimentos e suas versões.
- RF03: criar, editar e excluir check-ins.
- RF04: criar projetos, tarefas e microações.
- RF05: registrar obstáculos e tempo de retomada.
- RF06: exibir tendências descritivas por período.
- RF07: solicitar análise de IA com explicação e próxima ação.
- RF08: configurar lembretes e horários silenciosos.
- RF09: exportar resumo do período.
- RF10: solicitar exportação e exclusão dos dados.
- RF11: operar check-in em modo offline com sincronização posterior.
- RF12: permitir desativar IA e automações.
- RF13: confirmar idade mínima de 18 anos no cadastro.
- RF14: acessar a tela "Ajuda agora" a qualquer momento, inclusive offline e sem login (ver `PROTOCOLO_DE_RISCO.md`).
- RF15: excluir a conta pelo próprio app e por página web pública.

Entrega: RF01–RF06, RF08 (lembrete local), RF11, RF13–RF15 no **MVP 1**; RF07, RF09, RF10, RF12 e lembretes pelo servidor no **MVP 2** (ver `ROADMAP.md`).

## Planos
Plano **gratuito** (check-in, histórico, projetos, retomada, lembrete local, painel de 7 dias) e **Premium** (IA, relatório para profissional, painel completo, lembretes de retomada pelo servidor). "Ajuda agora", exportar e excluir dados são sempre gratuitos. Detalhes em `INTEGRACAO_CENTRAL.md`, seção "Planos".
- RF16: assinar, restaurar compras e ver como cancelar (tela `MEF-ASS-01`).
- RF17: recursos Premium liberados só com assinatura conferida pelo servidor (nunca pelo app).

## Requisitos não funcionais
- RNF01: português brasileiro e acessibilidade.
- RNF02: API versionada e documentação OpenAPI.
- RNF03: criptografia em trânsito e proteção de dados em repouso.
- RNF04: isolamento de dados por usuário.
- RNF05: logs sem conteúdo sensível.
- RNF06: resiliência a falha de IA, push ou n8n.
- RNF07: backup e teste de restauração.
- RNF08: desempenho adequado em dispositivos Android intermediários.

## Fora do escopo do MVP
- Diagnóstico automático.
- Prescrição ou orientação medicamentosa.
- Teleconsulta ou prontuário clínico.
- Compartilhamento automático com familiares ou empregadores.
- Monitoramento de emergência 24/7.
- Pontuação clínica ou classificação de risco automatizada.
- Conversa livre (chat) com a IA.
- Uso por menores de 18 anos.
- Streaks, rankings ou gamificação que gere culpa.

## Métricas de produto
- taxa de conclusão do onboarding;
- check-ins por semana;
- taxa de retorno após interrupção;
- tarefas/microações concluídas;
- retenção semanal;
- taxa de notificações desativadas;
- satisfação e utilidade percebida.
Não otimizar por quantidade de dados íntimos coletados.
