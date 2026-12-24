# Implantação no servidor — Mente em Foco

Endereço: `https://mentefoco.sysordemsaude.com.br`. O site (versão web do app) fica na raiz e a API em `/api/v1`.
Servidor compartilhado SysOrdem: o projeto usa só os próprios nomes (`mente-em-foco`), a porta local `8031`
e o site `mentefoco.sysordemsaude.com.br` no nginx. Não mexe nos outros sistemas.

**Todos os comandos abaixo rodam no terminal do servidor (Linux), não no PowerShell do Windows.**

## Antes de começar (uma vez)
1. No painel do domínio, crie o registro **A** de `mentefoco.sysordemsaude.com.br` apontando para o IP do servidor.
2. Confira que a porta 8031 está livre. O comando abaixo não pode mostrar nada:

```bash
ss -ltn | grep 8031
```

Se mostrar algo, outra aplicação já usa a porta: avise antes de continuar.

## Instalação (uma vez)
1. Baixe o código:

```bash
sudo git clone https://github.com/waguinv/sysordem-mente-em-foco.git /opt/mente-em-foco
```

2. Crie o arquivo de segredos. Os valores são gerados no próprio servidor e não aparecem na tela:

```bash
cd /opt/mente-em-foco/infra/deploy && sudo cp .env.example .env.producao && sudo chmod 600 .env.producao
```

```bash
sudo sed -i "s/^JWT_ACCESS_SECRET=.*/JWT_ACCESS_SECRET=$(openssl rand -hex 32)/; s/^POSTGRES_PASSWORD=.*/POSTGRES_PASSWORD=$(openssl rand -hex 16)/" .env.producao
```

3. Implante (compila, cria o banco, aplica as migrações e publica o site):

```bash
sudo ./implantar.sh
```

4. Instale o site no nginx e confira:

```bash
sudo ./instalar_nginx.sh
```

```bash
bash teste_fumaca.sh
```

Deve terminar com "Tudo certo.".

5. Ligue o HTTPS:

```bash
sudo certbot --nginx -d mentefoco.sysordemsaude.com.br
```

6. Ligue a atualização automática (a cada 10 minutos o servidor confere o GitHub):

```bash
sudo ./instalar_atualizacao_automatica.sh
```

7. Agende o backup diário do banco às 3h:

```bash
(sudo crontab -l 2>/dev/null; echo "0 3 * * * /opt/mente-em-foco/infra/deploy/backup.sh") | sudo crontab -
```

8. **Guarde fora do servidor** uma cópia do `.env.producao` e, de tempos em tempos, dos backups em
   `/var/backups/mente-em-foco`.

## Como funciona a atualização automática
- Só implanta quando há commit novo no `main`, o avanço é fast-forward e **todas** as execuções do CI desse commit
  foram aprovadas. CI pendente: espera a próxima rodada. CI reprovado: não implanta.
- Compara o GitHub com a versão **no ar** (`/versao.json`), não com o código baixado.
- Uma versão que falhou não é tentada de novo sozinha. Para tentar de novo à mão: `sudo ./implantar.sh`.
- Se o servidor tiver commits que não estão no GitHub, para sem mexer em nada.
- Cada implantação faz backup do banco antes de migrar.
- Os cenários acima são ensaiados no CI (`infra/deploy/testes/ensaio_atualizacao.sh`), assim como a implantação
  completa num Linux limpo.

## Ligar o e-mail de recuperação de senha (Brevo)
Sem isto o app avisa que a recuperação ainda não está disponível. A conta da Brevo é a mesma do e-commerce, e o domínio `sysordemsistemas.com.br` já está autenticado nela: não é preciso mexer no DNS.

**No site da Brevo**
1. Em remetentes, crie `Mente em Foco` com o endereço `mentefoco@sysordemsistemas.com.br`. Se a Brevo pedir um código enviado para esse endereço, use um remetente que você consiga ler ou o que já está verificado.
2. Em SMTP e API, crie uma chave SMTP **só para o Mente em Foco** (assim ela pode ser cancelada sem parar o e-commerce). Copie a chave e o usuário SMTP mostrado na mesma página.
3. Se o bloqueio por IP estiver ligado, confirme que o IP do servidor está liberado.

**No terminal do servidor**

4. Abra o arquivo de segredos:
```bash
sudo nano /opt/mente-em-foco/infra/deploy/.env.producao
```
5. Acrescente no fim as linhas abaixo, com o usuário e a chave entre as aspas. Nunca envie a chave por chat, e-mail ou Git. Para salvar: `Ctrl+O`, `Enter`, `Ctrl+X`.
```
SMTP_HOST=smtp-relay.brevo.com
SMTP_PORT=587
SMTP_USER=''
SMTP_PASSWORD=''
EMAIL_FROM=mentefoco@sysordemsistemas.com.br
```
6. Aplique (faz backup antes, como toda implantação). Se faltar algum campo, a API não sobe e o registro diz qual:
```bash
cd /opt/mente-em-foco/infra/deploy && sudo ./implantar.sh
```

**Conferir**

7. No app, toque em "Esqueci minha senha" com a sua conta. O e-mail deve chegar fora do spam.
8. O link do e-mail precisa começar com `https://mentefoco.sysordemsaude.com.br/redefinir-senha`. Se começar com outro endereço, a Brevo está trocando os links: não divulgue a recuperação de senha e avise no projeto.
9. Se não chegar, veja o motivo (o registro mostra só códigos, nunca o e-mail da pessoa):
```bash
sudo /opt/mente-em-foco/infra/deploy/compose.sh logs --tail 50 api
```

Limite do plano gratuito: 300 e-mails por dia **na conta toda**, somando o e-commerce.

## Consultas úteis

```bash
journalctl -u mente-em-foco-atualizar -n 50
```

```bash
sudo /opt/mente-em-foco/infra/deploy/compose.sh logs --tail 50 api
```

```bash
curl -s https://mentefoco.sysordemsaude.com.br/versao.json
```

Nunca rode `docker system prune`, `docker volume prune` nem `docker compose down -v`: o servidor é compartilhado e o
volume `mente-em-foco-pgdata` guarda os dados.

## Repositório privado: token de leitura do servidor
Com o repositório privado, o servidor precisa de um token **só de leitura** para baixar o código e consultar o CI.
Instale-o **antes** de mudar a visibilidade. Sem ele o sistema continua no ar, mas para de receber atualizações.
Enquanto o arquivo não existir, a atualização automática usa o acesso de repositório público.

1. No GitHub: Settings > Developer settings > Personal access tokens > Fine-grained tokens > Generate new token.
   Em "Only select repositories", escolha só `sysordem-mente-em-foco`. Permissões: **Contents: Read-only** e **Actions: Read-only**.
   Anote a data de validade: quando o token vence, as atualizações param até ele ser trocado.
2. No terminal do servidor, crie a pasta e grave o token (cole quando pedir; ele não aparece na tela):

```bash
sudo install -d -m 700 /etc/mente-em-foco
```

```bash
read -rsp "Token: " T && printf 'https://x-access-token:%s@github.com\n' "$T" | sudo install -m 600 /dev/stdin /etc/mente-em-foco/git-credenciais; unset T; echo
```

3. Para o `git pull` à mão também funcionar, sem usar o token de outro sistema do servidor:

```bash
sudo git -C /opt/mente-em-foco config --replace-all credential.helper "" && sudo git -C /opt/mente-em-foco config --add credential.helper "store --file=/etc/mente-em-foco/git-credenciais"
```

4. Depois de mudar a visibilidade, confira (não pode aparecer erro nem "aguardando o CI" com o CI já aprovado):

```bash
sudo systemctl start mente-em-foco-atualizar; sudo journalctl -u mente-em-foco-atualizar -n 10 --no-pager
```
