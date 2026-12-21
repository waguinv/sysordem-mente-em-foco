#!/usr/bin/env bash
# Implanta ou atualiza o Mente em Foco a partir do código já baixado. Pode ser repetido; os dados são preservados.
# Uso: sudo ./implantar.sh
set -euo pipefail
dir="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
raiz="$(cd "$dir/../.." && pwd)"
FRONTEND_DIR="${FRONTEND_DIR:-/var/www/mef}"
compose="$dir/compose.sh"

[ -f "$dir/.env.producao" ] || { echo "Falta $dir/.env.producao (copie de .env.example)."; exit 1; }
if grep -q 'troque-por-um-valor-gerado' "$dir/.env.producao"; then
  echo "O .env.producao ainda tem valores de exemplo."; exit 1
fi

# Chave das observações criptografadas: gerada só quando falta. Uma chave já existente nunca é trocada
# (trocar deixaria ilegíveis as observações já guardadas).
chave="$(grep -E '^NOTES_ENCRYPTION_KEY=' "$dir/.env.producao" | tail -1 | cut -d= -f2- || true)"
if [ -z "$chave" ]; then
  sed -i '/^NOTES_ENCRYPTION_KEY=/d' "$dir/.env.producao"
  echo "NOTES_ENCRYPTION_KEY=$(openssl rand -hex 32)" >> "$dir/.env.producao"
  echo "Chave de criptografia das observações criada. Guarde uma cópia do .env.producao fora do servidor."
elif ! printf '%s' "$chave" | grep -qE '^[0-9a-fA-F]{64}$'; then
  echo "NOTES_ENCRYPTION_KEY no .env.producao está em formato inválido (precisa de 64 caracteres hexadecimais). Nada foi alterado."
  exit 1
fi
unset chave

# O disco é compartilhado: encher o servidor derrubaria os outros sistemas também.
livre_gb="$(df -BG --output=avail / | tail -1 | tr -dc '0-9')"
if [ "$livre_gb" -lt "${DISCO_MINIMO_GB:-4}" ]; then
  echo "Só há ${livre_gb} GB livres no disco; o mínimo é ${DISCO_MINIMO_GB:-4} GB. Nada foi alterado."
  exit 1
fi

commit="$(git -c "safe.directory=$raiz" -C "$raiz" rev-parse HEAD)"
export APP_VERSION="${commit:0:7}"

echo "== Compilando a versão web e a API"
novo="$(mktemp -d)"
trap 'rm -rf "$novo"' EXIT
docker build --quiet -f "$raiz/infra/docker/web.Dockerfile" --target dist \
  --build-arg "EXPO_PUBLIC_COMMIT=$commit" --output "type=local,dest=$novo" "$raiz" > /dev/null
[ -f "$novo/index.html" ] || { echo "A versão web não gerou index.html."; exit 1; }

# versao.json: o app avisa a pessoa da versão nova e do que mudou desde a anterior implantada aqui.
anterior="$(python3 -c 'import json, sys; print(json.load(open(sys.argv[1])).get("commit", ""))' \
  "$FRONTEND_DIR/versao.json" 2> /dev/null || true)"
python3 - "$raiz" "$anterior" > "$novo/versao.json" <<'PY'
import json, subprocess, sys

raiz, anterior = sys.argv[1], sys.argv[2]


def git(*args):
    r = subprocess.run(["git", "-c", f"safe.directory={raiz}", "-C", raiz, *args], capture_output=True, text=True)
    return r.returncode, r.stdout.strip()


_, atual = git("rev-parse", "HEAD")
mudancas = []
if anterior and atual and git("merge-base", "--is-ancestor", anterior, atual)[0] == 0:
    mudancas = git("log", "--no-merges", "--format=%s", f"{anterior}..{atual}")[1].splitlines()
if not mudancas:
    mudancas = [git("log", "-1", "--format=%s")[1]]
print(json.dumps({"versao": atual[:7] or "desconhecida", "commit": atual,
                  "data": git("log", "-1", "--format=%cI")[1],
                  "mudancas": [m for m in mudancas if m][:15]}, ensure_ascii=False))
PY
"$compose" build --quiet api

echo "== Banco"
"$compose" up -d --wait db
if [ "$("$compose" exec -T db psql -U mef -d mente_em_foco -Atc "select count(*) from information_schema.tables where table_name='_prisma_migrations'")" = "1" ]; then
  echo "== Backup antes de migrar"
  "$dir/backup.sh"
fi

echo "== Migrações"
"$compose" run --rm --no-deps api npx prisma migrate deploy

echo "== API"
"$compose" up -d --wait api

echo "== Site"
mkdir -p "$(dirname "$FRONTEND_DIR")"
rm -rf "$FRONTEND_DIR.novo" "$FRONTEND_DIR.antigo"
cp -a "$novo" "$FRONTEND_DIR.novo"
chmod -R a+rX "$FRONTEND_DIR.novo"
if [ -e "$FRONTEND_DIR" ]; then mv "$FRONTEND_DIR" "$FRONTEND_DIR.antigo"; fi
mv "$FRONTEND_DIR.novo" "$FRONTEND_DIR"
rm -rf "$FRONTEND_DIR.antigo"

echo "Implantado: $(git -c "safe.directory=$raiz" -C "$raiz" log -1 --format='%h %s')"

# Sobras de compilação, para o disco não encher a cada versão. Só imagens antigas deste projeto e cache parado
# há mais de 7 dias; nenhum dado, contêiner ou volume. Nunca "system prune"/"volume prune": o servidor é compartilhado.
echo "== Limpeza de sobras de compilação"
docker image prune -f --filter "label=com.docker.compose.project=mente-em-foco" > /dev/null || true
docker builder prune -f --filter "until=168h" > /dev/null || true
echo "Livre no disco: $(df -h --output=avail / | tail -1 | tr -d ' ')"
