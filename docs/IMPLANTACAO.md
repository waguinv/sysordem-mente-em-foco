# Implantação no servidor — Mente em Foco

Endereço: `https://mentefoco.sysordemsaude.com.br`. O site (versão web do app) fica na raiz e a API em `/api/v1`.
Servidor compartilhado SysOrdem: o projeto usa só os próprios nomes (`mente-em-foco`), a porta local `8021`
e o site `mentefoco.sysordemsaude.com.br` no nginx. Não mexe nos outros sistemas.

**Todos os comandos abaixo rodam no terminal do servidor (Linux), não no PowerShell do Windows.**

## Antes de começar (uma vez)
1. No painel do domínio, crie o registro **A** de `mentefoco.sysordemsaude.com.br` apontando para o IP do servidor.
2. Confira que a porta 8021 está livre. O comando abaixo não pode mostrar nada:

```bash
ss -ltn | grep 8021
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
