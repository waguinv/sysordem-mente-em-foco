# Testar o app num celular Android

O instalador de teste (APK) é gerado pelo GitHub, sem conta nova e sem programa no computador. Ele usa o **servidor de produção**: contas e registros criados nele são de verdade.

## Gerar um instalador novo
1. Espere a versão entrar no ar (a atualização automática aguarda todas as execuções do GitHub para aquele commit).
2. No GitHub, abra **Actions → Android de teste → Run workflow**, no ramo `main`. Leva cerca de 20 minutos.
3. No fim da página da execução, em **Artifacts**, baixe `mente-em-foco-android-teste` (precisa estar logado no GitHub; o arquivo fica guardado por 30 dias).

O GitHub também abre o app num Android simulado e reprova se a tela inicial não aparecer.

## Instalar
1. Passe o arquivo `.apk` para o celular (cabo USB, Google Drive ou WhatsApp para você mesmo).
2. Toque no arquivo. O Android avisa que é de "fonte desconhecida": permita só para o aplicativo que abriu o arquivo.
3. O Play Protect pode avisar que não conhece o app. É esperado, porque ele não veio da loja: escolha instalar mesmo assim.
4. Depois de instalar, desligue de novo a permissão de "fonte desconhecida".

Uma versão nova instala por cima da antiga, sem perder a conta aberta.

## Roteiro de conferência (MVP 1)
| # | O que fazer | O que deve acontecer |
|---|---|---|
| 1 | Criar conta e fazer o check-in | Hoje mostra "Check-in de hoje feito" |
| 2 | Fechar o app de vez e abrir de novo | A conta continua aberta |
| 3 | Modo avião → ajustar o check-in → salvar | Hoje avisa que há 1 check-in guardado no aparelho |
| 4 | Fechar e abrir o app ainda em modo avião | Anote o que aparece (sem internet o app pode pedir para entrar de novo) |
| 5 | Desligar o modo avião e esperar 1 minuto com o app aberto | O aviso de check-in guardado some |
| 6 | Modo avião → "Precisa de ajuda agora?" | A tela abre normalmente |
| 7 | Excluir o check-in de hoje no Histórico, voltar a Hoje e ligar o lembrete para daqui a 5 minutos; fechar o app | O aviso "Seu lembrete está disponível." chega em até alguns minutos |
| 8 | Com o lembrete ligado, reiniciar o celular antes do horário | O aviso chega mesmo assim |
| 9 | Fazer o check-in antes do horário do lembrete | O aviso daquele dia não chega |
| 10 | Projeto → tarefa → "Travei nesta tarefa" | A retomada aparece em Hoje |
| 11 | Configurações → Excluir minha conta (use uma conta de teste) | A conta é desativada e não entra mais |

Ao relatar um problema, toque no selo do rodapé ("Tela MEF-…"): ele copia as informações para o suporte.

## Limites
- Assinado com a chave de teste do modelo do React Native, que é pública. Serve só para instalar à mão: **não distribua** e não envie para a loja. A versão da Play Store terá chave própria e exigirá desinstalar esta.
- Ícone ainda é o modelo padrão do Expo.
