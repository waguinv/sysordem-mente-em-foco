# Protocolo de risco e sofrimento intenso

> **Status: RASCUNHO.** Este texto precisa ser revisado e aprovado por profissional de saúde mental habilitado antes de entrar em produção (ver `SAFETY_AND_PRIVACY.md`, "Antes do lançamento"). Enquanto não houver aprovação, a funcionalidade de IA (Fase 2) não pode ser liberada a usuários reais.

## Princípios
- O Mente em Foco **não é serviço de emergência** e **não monitora** o usuário. Nunca prometer acompanhamento, resposta ou contato humano.
- O app **não avalia risco** nem gera pontuação de risco. Ele apenas **oferece caminhos de ajuda humana** quando há sinais de sofrimento intenso, ou quando o usuário pede.
- A orientação deve ser curta, acolhedora, sem julgamento e sem culpa.
- O acesso à ajuda nunca depende de IA, internet ou login.

## Botão "Precisa de ajuda agora?"
- Fica sempre visível no menu (Perfil) e na tela de check-in, inclusive antes do login (tela de boas-vindas).
- Abre a tela **Ajuda agora** (código `MEF-AJU-01`), com o conteúdo abaixo **embutido no app** (funciona offline).

### Conteúdo da tela Ajuda agora (Brasil)
Texto proposto, a validar:

> Se você está passando por um momento muito difícil, você não precisa enfrentar isso sozinho(a).
>
> - **Risco imediato à vida:** ligue **192 (SAMU)** ou **190 (Polícia)**, ou vá ao pronto-socorro mais próximo.
> - **Precisa conversar agora:** **CVV — 188**, ligação gratuita, 24 horas. Também atende por chat em cvv.org.br.
> - **Acompanhamento:** procure a Unidade Básica de Saúde (UBS) ou o CAPS da sua cidade.
> - Se puder, avise uma pessoa de confiança.
>
> O Mente em Foco não acompanha esta situação e não avisa ninguém automaticamente.

Botões: "Ligar 188", "Ligar 192" (abrem o discador do celular; o app não liga sozinho) e "Voltar".

**Verificação periódica:** conferir números e endereços a cada nova versão publicada e registrar a data no `CHANGELOG.md`.

## Quando o app oferece a ajuda sem o usuário pedir
1. **Texto livre do usuário** (observações do check-in, nomes de projetos e tarefas, próxima ação, descrição de obstáculo): o backend aplica uma verificação de **palavras e expressões** de sofrimento intenso (lista versionada em `packages/shared`, revisada pelo profissional). Se houver correspondência, a resposta da API inclui `support_prompt: true` e o app mostra um cartão discreto: "Parece que hoje está pesado. Se quiser, veja opções de ajuda." com link para `MEF-AJU-01`.
   - O registro é salvo normalmente. Nada é bloqueado.
   - **Não** se guarda o motivo nem a palavra encontrada; não se cria marcação de risco no perfil.
2. **Resposta da IA** com `needs_human_support: true`: a sugestão da IA **não é mostrada**. No lugar dela aparece o mesmo cartão de ajuda.
3. **Antes de enviar texto à IA**, a verificação do item 1 roda primeiro. Se houver correspondência, o texto **não é enviado** ao provedor de IA e o app mostra o cartão de ajuda.

## O que NUNCA fazer
- Avisar familiares, contatos, empregador ou profissional automaticamente.
- Mostrar conteúdo de risco em notificação push.
- Usar a IA para "conversar" com a pessoa em crise ou tentar acalmá-la.
- Registrar em log o texto que disparou a ajuda.

## Auditoria permitida
Apenas o evento técnico `support_prompt_shown` com data e origem (`free_text`, `ai_response`, `manual`), **sem** texto e **sem** a palavra encontrada. Serve para medir se o recurso funciona, não para acompanhar a pessoa.

## Testes obrigatórios
- Tela Ajuda agora abre offline e sem login.
- Texto com expressão da lista mostra o cartão e não chama a IA.
- Resposta da IA com `needs_human_support: true` nunca exibe a sugestão.
- Nenhum log contém o texto do usuário.
