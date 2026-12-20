#!/usr/bin/env bash
# Confere o sistema implantado passando pelo nginx em HTTP local (ensaio do CI ou antes do certbot).
# Não cria conta nem lê dados de ninguém. Uso: bash teste_fumaca.sh
set -uo pipefail
HOST="${SMOKE_HOST:-mentefoco.sysordemsaude.com.br}"
BASE="http://127.0.0.1"
falhas=0
ok() { echo "OK    $1"; }
falha() { echo "FALHA $1"; falhas=$((falhas + 1)); }
confere() { if [ "$2" = "$3" ]; then ok "$1"; else falha "$1 (esperado $3, veio $2)"; fi; }
tem() { if printf '%s' "$2" | grep -qi -- "$3"; then ok "$1"; else falha "$1 (não encontrei: $3)"; fi; }
nao_tem() { if printf '%s' "$2" | grep -qi -- "$3"; then falha "$1 (encontrei: $3)"; else ok "$1"; fi; }
req() { curl -s --max-time 30 -H "Host: $HOST" "$@"; }
codigo() { req -o /dev/null -w '%{http_code}' "$@"; }

echo "--- site"
pagina="$(req "$BASE/")"
tem "página inicial" "$pagina" "_expo/static/js"
tem "link direto cai no app" "$(req "$BASE/ajuda-agora")" "_expo/static/js"
cabecalho="$(req -D - -o /dev/null "$BASE/")"
tem "CSP" "$cabecalho" "content-security-policy: default-src 'self'"
tem "nosniff" "$cabecalho" "x-content-type-options: nosniff"
tem "página inicial sem cache" "$cabecalho" "cache-control: no-cache"
nao_tem "não revela versão do nginx" "$cabecalho" "server: nginx/"
js="$(printf '%s' "$pagina" | grep -oE '/_expo/static/js/[^"]+\.js' | head -1)"
tem "arquivos do app com cache longo" "$(req -D - -o /dev/null "$BASE$js")" "immutable"
versao="$(req "$BASE/versao.json")"
tem "versao.json publicado" "$versao" '"commit"'
tem "versao.json lista o que mudou" "$versao" '"mudancas"'

echo "--- API"
saude="$(req "$BASE/api/v1/health")"
tem "API no ar com banco" "$saude" '"database":"ok"'
confere "API exige login" "$(codigo "$BASE/api/v1/me")" 401
confere "documentação da API fechada" "$(codigo "$BASE/api/docs")" 404

echo "--- portas"
portas="$(ss -ltn | awk 'NR>1 {print $4}')"
nao_tem "banco sem porta publicada" "$portas" ":5432"
tem "API só em 127.0.0.1" "$portas" "127.0.0.1:${API_PORT:-8021}"

if [ "$falhas" -gt 0 ]; then echo "$falhas verificação(ões) falharam."; exit 1; fi
echo "Tudo certo."
