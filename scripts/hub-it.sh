#!/bin/bash
# Um erro aqui nunca atrapalha a sessão: os ganchos sempre saem com 0.
NODE=$(command -v node || ls -t "$HOME"/.nvm/versions/node/*/bin/node /opt/homebrew/bin/node 2>/dev/null | head -1)
D="$(cd "$(dirname "$0")" && pwd)"
if [ "$(uname)" = Darwin ]; then LOG="$HOME/Library/Logs/hub-it.log"; else LOG="$HOME/.hub-it/hub-it.log"; fi
mkdir -p "$(dirname "$LOG")" 2>/dev/null
# Fora do Mac, cada evento deixa uma linha antes de qualquer decisão, sem conteúdo: log vazio quer dizer que nenhum gancho rodou.
[ "$(uname)" = Darwin ] || case "$1" in inicio|pergunta|fim|skill|sai) echo "$(date -u +%FT%TZ) $1 gancho remoto=${CLAUDE_CODE_REMOTE:-nao} entrada=${CLAUDE_CODE_ENTRYPOINT:-nao} desligado=$([ "$HUB_IT" = 0 ] && echo sim || echo nao) node=$([ -n "$NODE" ] && echo sim || echo nao)" >>"$LOG";; esac
# Na nuvem não há hub: as falas vão para o repositório privado de dados.
if [ "$CLAUDE_CODE_REMOTE" = true ]; then
  [ "$HUB_IT" = 0 ] && exit 0
  [ -n "$NODE" ] || { echo "$(date -u +%FT%TZ) $1 sem-node" >>"$LOG"; exit 0; }
  case "$1" in inicio|fim|pergunta|sai|atrasadas) "$NODE" "$D/nuvem.mjs" "$1" 2>>"$LOG";; esac; exit 0
fi
case "$1" in inicio|pergunta|fim|skill|sai) [ -n "$NODE" ] && "$NODE" "$D/hub-it.mjs" "$@" 2>>"$LOG"; exit 0;; esac
[ -n "$NODE" ] || { echo "ERRO: node não encontrado"; exit 1; }
[ "$1" = puxa ] && exec "$NODE" "$D/puxa.mjs"
exec "$NODE" "$D/hub-it.mjs" "$@"
