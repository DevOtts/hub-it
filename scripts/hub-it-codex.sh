#!/bin/bash
# Entrada do Codex do terminal, chamada por ~/.codex/hooks.json. Não muda com o plugin: mudar o comando de lá pede nova aprovação no Codex.
HUBIT_CODEX=1 exec bash "$(cd "$(dirname "$0")" && pwd)/hub-it.sh" "$@"
