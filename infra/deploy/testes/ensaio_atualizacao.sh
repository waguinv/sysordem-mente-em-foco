#!/usr/bin/env bash
# Ensaio da atualização automática, sem servidor e sem GitHub: um repositório "origin" local, uma cópia que faz
# o papel do servidor, um GitHub falso que responde a situação do CI e um implantar.sh de mentira.
# Cenários: sem mudança, CI pendente, CI reprovado, CI aprovado, "git pull" à mão, falha ao implantar (sem nova
# tentativa), servidor com commit que não está no GitHub e repositório privado (token de leitura). Roda no CI (Linux). Uso: bash ensaio_atualizacao.sh
set -uo pipefail
script="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)/atualizar_automatico.sh"
tmp="$(mktemp -d)"
trap 'kill "$pid_api" 2> /dev/null; rm -rf "$tmp"' EXIT
falhas=0
ok() { echo "OK    $1"; }
falha() { echo "FALHA $1"; falhas=$((falhas + 1)); }

export GIT_AUTHOR_NAME=ensaio GIT_AUTHOR_EMAIL=ensaio@exemplo.com GIT_COMMITTER_NAME=ensaio GIT_COMMITTER_EMAIL=ensaio@exemplo.com

# GitHub falso: /repos/x/y/actions/runs?head_sha=<sha> responde o conteúdo de ci/<sha> (ou lista vazia).
mkdir -p "$tmp/ci"
cat > "$tmp/api.py" <<'PY'
import http.server, os, sys, urllib.parse
pasta = sys.argv[1]
class H(http.server.BaseHTTPRequestHandler):
    def do_GET(self):
        sha = urllib.parse.parse_qs(urllib.parse.urlparse(self.path).query).get("head_sha", [""])[0]
        with open(os.path.join(pasta, "autorizacao"), "w") as f: f.write(self.headers.get("Authorization", ""))
        caminho = os.path.join(pasta, sha)
        corpo = open(caminho).read() if sha and os.path.exists(caminho) else '{"workflow_runs": []}'
        self.send_response(200); self.end_headers(); self.wfile.write(corpo.encode())
    def log_message(self, *a): pass
s = http.server.HTTPServer(("127.0.0.1", 0), H)
print(s.server_port, flush=True)
s.serve_forever()
PY
python3 "$tmp/api.py" "$tmp/ci" > "$tmp/porta" &
pid_api=$!
for _ in $(seq 50); do [ -s "$tmp/porta" ] && break; sleep 0.1; done
ci() { # ci <sha> pendente|sucesso|falha
  case "$2" in
    pendente) echo '{"workflow_runs":[{"status":"in_progress","conclusion":null}]}' ;;
    sucesso) echo '{"workflow_runs":[{"status":"completed","conclusion":"success"}]}' ;;
    falha) echo '{"workflow_runs":[{"status":"completed","conclusion":"success"},{"status":"completed","conclusion":"failure"}]}' ;;
  esac > "$tmp/ci/$1"
}

# Repositório com o script real e um implantar.sh que só publica versao.json (ou falha se houver FALHAR).
git init -q -b main --bare "$tmp/origin.git"
git clone -q "$tmp/origin.git" "$tmp/dev" 2> /dev/null
mkdir -p "$tmp/dev/infra/deploy"
cp "$script" "$tmp/dev/infra/deploy/"
cat > "$tmp/dev/infra/deploy/implantar.sh" <<'SH'
#!/usr/bin/env bash
set -e
raiz="$(cd "$(dirname "$0")/../.." && pwd)"
[ -e "$raiz/FALHAR" ] && { echo "implantação falhou de propósito"; exit 1; }
mkdir -p "$FRONTEND_DIR"
printf '{"commit":"%s"}' "$(git -C "$raiz" rev-parse HEAD)" > "$FRONTEND_DIR/versao.json"
echo "$(git -C "$raiz" rev-parse HEAD)" >> "$IMPLANTACOES"
SH
chmod +x "$tmp/dev/infra/deploy/"*.sh
novo_commit() { echo "$1" > "$tmp/dev/arquivo-$1"; git -C "$tmp/dev" add -A; git -C "$tmp/dev" commit -qm "$1"; git -C "$tmp/dev" push -q origin main 2> /dev/null; git -C "$tmp/dev" rev-parse HEAD; }
c1="$(novo_commit primeiro)"
git clone -q "$tmp/origin.git" "$tmp/servidor" 2> /dev/null

export MEF_GITHUB_API="http://127.0.0.1:$(cat "$tmp/porta")" MEF_REPO=ensaio/mef MEF_LOCK="$tmp/lock" \
  MEF_ESTADO="$tmp/estado/ultima-tentativa" FRONTEND_DIR="$tmp/www" IMPLANTACOES="$tmp/implantacoes" \
  MEF_CREDENCIAIS="$tmp/credenciais"
: > "$IMPLANTACOES"
rodar() { "$tmp/servidor/infra/deploy/atualizar_automatico.sh" > "$tmp/saida" 2>&1; echo $?; }
no_ar() { python3 -c 'import json,sys; print(json.load(open(sys.argv[1]))["commit"])' "$FRONTEND_DIR/versao.json" 2> /dev/null; }
implantadas() { wc -l < "$IMPLANTACOES" | tr -d ' '; }

# 0. primeira implantação (nada no ar ainda) com CI aprovado
ci "$c1" sucesso
[ "$(rodar)" = 0 ] && [ "$(no_ar)" = "$c1" ] && ok "primeira versão implantada" || falha "primeira versão ($(cat "$tmp/saida"))"

# 1. sem mudança: não faz nada
[ "$(rodar)" = 0 ] && [ "$(implantadas)" = 1 ] && ok "sem mudança: nada a fazer" || falha "sem mudança"

# 2. CI pendente: espera
c2="$(novo_commit segundo)"; ci "$c2" pendente
[ "$(rodar)" = 0 ] && grep -q "aguardando o CI" "$tmp/saida" && [ "$(no_ar)" = "$c1" ] && ok "CI pendente: espera" || falha "CI pendente"

# 3. CI reprovado: não implanta
ci "$c2" falha
[ "$(rodar)" = 0 ] && grep -q "reprovada" "$tmp/saida" && [ "$(no_ar)" = "$c1" ] && ok "CI reprovado: não implanta" || falha "CI reprovado"

# 4. CI aprovado: implanta
c3="$(novo_commit terceiro)"; ci "$c3" sucesso
[ "$(rodar)" = 0 ] && [ "$(no_ar)" = "$c3" ] && ok "CI aprovado: implanta" || falha "CI aprovado ($(cat "$tmp/saida"))"

# 4b. repositório público (sem arquivo de credenciais): nada de token para o GitHub
[ -z "$(cat "$tmp/ci/autorizacao")" ] && ok "sem credenciais: acesso público" || falha "enviou token sem credenciais"

# 4c. repositório privado: usa só o nosso token, mesmo com o de outro sistema no arquivo, e não o deixa no log
printf 'https://waguinv:token-de-outro-sistema@github.com\nhttps://x-access-token:token-de-ensaio@github.com\n' > "$tmp/credenciais"
cp="$(novo_commit privado)"; ci "$cp" sucesso
[ "$(rodar)" = 0 ] && [ "$(no_ar)" = "$cp" ] && [ "$(cat "$tmp/ci/autorizacao")" = "Bearer token-de-ensaio" ] \
  && ! grep -q "token-de" "$tmp/saida" && ok "repositório privado: token certo" || falha "repositório privado ($(cat "$tmp/saida"))"

# 4d. arquivo sem o nosso token: para e avisa, em vez de ficar "aguardando o CI" para sempre
echo 'https://waguinv:token-de-outro-sistema@github.com' > "$tmp/credenciais"
[ "$(rodar)" = 1 ] && grep -q "x-access-token" "$tmp/saida" && ok "credencial errada: avisa" || falha "credencial errada"
rm "$tmp/credenciais"

# 5. "git pull" à mão: código baixado, mas não implantado. Tem de implantar mesmo assim.
c4="$(novo_commit quarto)"; ci "$c4" sucesso
git -C "$tmp/servidor" pull -q --ff-only 2> /dev/null
[ "$(rodar)" = 0 ] && [ "$(no_ar)" = "$c4" ] && ok "git pull à mão: implanta mesmo assim" || falha "git pull à mão"

# 6. falha ao implantar: registra e não tenta de novo sozinho
touch "$tmp/dev/FALHAR"; c5="$(novo_commit quinto)"; ci "$c5" sucesso
r1="$(rodar)"; antes="$(implantadas)"
r2="$(rodar)"
[ "$r1" = 1 ] && [ "$r2" = 0 ] && [ "$(no_ar)" = "$c4" ] && [ "$(implantadas)" = "$antes" ] \
  && ok "falha ao implantar: não tenta de novo sozinho" || falha "falha ao implantar (r1=$r1 r2=$r2)"

# 7. servidor com commit que não está no GitHub: para sem mexer
git -C "$tmp/dev" rm -q FALHAR; c6="$(novo_commit sexto)"; ci "$c6" sucesso
echo x > "$tmp/servidor/local"; git -C "$tmp/servidor" add -A; git -C "$tmp/servidor" commit -qm local
cabeca="$(git -C "$tmp/servidor" rev-parse HEAD)"
[ "$(rodar)" = 1 ] && grep -q "não estão no GitHub" "$tmp/saida" && [ "$(git -C "$tmp/servidor" rev-parse HEAD)" = "$cabeca" ] \
  && [ "$(no_ar)" = "$c4" ] && ok "divergência: para sem mexer" || falha "divergência ($(cat "$tmp/saida"))"

if [ "$falhas" -gt 0 ]; then echo "$falhas cenário(s) falharam."; exit 1; fi
echo "Todos os cenários passaram."
