#!/usr/bin/env bash
# Atualização automática: roda pelo agendamento do systemd (instalar_atualizacao_automatica.sh).
# Só implanta quando o main do GitHub avançou, o avanço é "fast-forward" e o CI desse commit passou.
# Commit com CI pendente: espera a próxima rodada. CI reprovado: não implanta e registra no log.
# Uso manual: sudo ./atualizar_automatico.sh   (log: journalctl -u mente-em-foco-atualizar)
#
# Repositório privado: o token de leitura fica em MEF_CREDENCIAIS (padrão /etc/mente-em-foco/git-credenciais, uma
# linha https://x-access-token:TOKEN@github.com, chmod 600). Sem esse arquivo, o acesso é o de repositório público.
# Vale só a linha x-access-token e só este arquivo: o servidor é compartilhado e o root pode ter um
# credential.helper global com o token de outros sistemas.
set -euo pipefail

# Responde "sucesso", "pendente" ou "falha" para o CI do commit. Sem resposta do GitHub: "pendente".
situacao_ci() {
  local resposta
  resposta="$(curl -fsS --max-time 20 -H 'Accept: application/vnd.github+json' \
    ${CABECALHO:+-H "@$CABECALHO"} "$API/repos/$REPO/actions/runs?head_sha=$1&per_page=20")" || { echo pendente; return; }
  printf '%s' "$resposta" | python3 -c '
import json, sys
runs = json.load(sys.stdin).get("workflow_runs", [])
if not runs or any(r.get("status") != "completed" for r in runs):
    print("pendente")
elif all(r.get("conclusion") == "success" for r in runs):
    print("sucesso")
else:
    print("falha")'
}

# Tudo dentro de uma função: o "git merge" troca este arquivo, e o bash já terá lido o script inteiro.
main() {
  local dir raiz atual novo situacao no_ar estado de credenciais token
  local -a acesso=()
  dir="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
  raiz="$(cd "$dir/../.." && pwd)"
  API="${MEF_GITHUB_API:-https://api.github.com}"
  REPO="${MEF_REPO:-$(git -C "$raiz" remote get-url origin | sed -E 's#^.*github\.com[:/]##; s#\.git$##')}"

  # Uma atualização por vez, mesmo que alguém rode à mão durante o agendamento.
  if command -v flock > /dev/null; then
    exec 9> "${MEF_LOCK:-/run/lock/mente-em-foco-atualizar.lock}"
    flock -n 9 || { echo "Outra atualização está em andamento."; return 0; }
  fi

  # O token vai num arquivo temporário, nunca na linha de comando (que aparece no "ps").
  CABECALHO=""
  credenciais="${MEF_CREDENCIAIS:-/etc/mente-em-foco/git-credenciais}"
  if [ -e "$credenciais" ]; then
    token="$(sed -nE 's#^https://x-access-token:([^@]+)@github\.com.*#\1#p' "$credenciais" | head -1)"
    [ -n "$token" ] || { echo "O arquivo $credenciais existe, mas não tem a linha x-access-token. Nada foi alterado."; return 1; }
    CABECALHO="$(mktemp)"
    trap 'rm -f "$CABECALHO"' EXIT
    printf 'Authorization: Bearer %s\n' "$token" > "$CABECALHO"
    token=""
    # "credential.helper=" vazio descarta os helpers globais; depois, só o nosso arquivo.
    acesso=(-c credential.helper= -c "credential.helper=store --file=$credenciais")
  fi

  cd "$raiz"
  git "${acesso[@]}" fetch --quiet origin main
  atual="$(git rev-parse HEAD)"
  novo="$(git rev-parse origin/main)"

  # Compara com a versão NO AR (versao.json, escrito por implantar.sh), não com o código baixado:
  # um "git pull" feito à mão baixa o código sem implantar.
  no_ar="$(python3 -c 'import json, sys; print(json.load(open(sys.argv[1])).get("commit", ""))' \
    "${FRONTEND_DIR:-/var/www/mef}/versao.json" 2> /dev/null || true)"
  [ "$novo" = "$no_ar" ] && return 0

  # Uma versão que já falhou não é tentada de novo: cada tentativa faz backup e compila.
  estado="${MEF_ESTADO:-/var/lib/mente-em-foco/ultima-tentativa}"
  [ "$novo" = "$(cat "$estado" 2> /dev/null || true)" ] && return 0

  if ! git merge-base --is-ancestor "$atual" "$novo"; then
    echo "O servidor tem commits que não estão no GitHub ($atual). Nada foi alterado; resolva à mão."
    return 1
  fi

  situacao="$(situacao_ci "$novo")"
  case "$situacao" in
    pendente) echo "Versão ${novo:0:7} aguardando o CI."; return 0 ;;
    falha) echo "Versão ${novo:0:7} reprovada no CI: não foi implantada."; return 0 ;;
  esac

  de="${no_ar:0:7}"
  echo "Atualizando de ${de:-versão sem registro} para ${novo:0:7}."
  git merge --ff-only --quiet "$novo"
  mkdir -p "$(dirname "$estado")"
  echo "$novo" > "$estado"
  if "$dir/implantar.sh"; then
    echo "Versão ${novo:0:7} implantada."
  else
    echo "FALHA ao implantar ${novo:0:7}. Ela não será tentada de novo sozinha; veja o log e rode implantar.sh à mão."
    return 1
  fi
}

main "$@"
exit $?
