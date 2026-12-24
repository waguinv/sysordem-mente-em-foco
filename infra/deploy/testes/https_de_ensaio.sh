#!/usr/bin/env bash
# Só para o CI: liga HTTPS no site do ensaio, como o certbot faz no servidor, com certificado descartável e o nome mef.test.
# O cookie da sessão web exige HTTPS. Uso (no CI): sudo CI=true bash https_de_ensaio.sh
set -euo pipefail
[ "${CI:-}" = "true" ] || { echo "Este script só roda no CI: ele altera o nginx."; exit 1; }
site="/etc/nginx/sites-available/mentefoco.sysordemsaude.com.br"
openssl req -x509 -newkey rsa:2048 -nodes -days 2 -subj "/CN=mef.test" -addext "subjectAltName=DNS:mef.test" \
  -keyout /etc/ssl/private/mef-ensaio.key -out /etc/ssl/certs/mef-ensaio.crt 2> /dev/null
# Só em 127.0.0.1: algumas máquinas do GitHub já usam a 443 em 127.0.0.2, e o nginx não abriria a porta em todos os endereços.
sed -i -e "s|^    listen 80;|    listen 80;\n    listen 127.0.0.1:443 ssl;\n    ssl_certificate /etc/ssl/certs/mef-ensaio.crt;\n    ssl_certificate_key /etc/ssl/private/mef-ensaio.key;|" \
  -e "s|^    server_name .*;|    server_name mentefoco.sysordemsaude.com.br mef.test;|" "$site"
echo "127.0.0.1 mef.test" >> /etc/hosts
nginx -t
systemctl reload nginx
for _ in $(seq 1 20); do curl -fsk -o /dev/null https://mef.test/api/v1/health && exit 0; sleep 1; done
echo "O site do ensaio não respondeu em HTTPS."; exit 1
