#!/usr/bin/env sh
# Instala el orquestador en un proyecto: ./install.sh [ruta-del-proyecto] [opciones]
set -eu
DIR="$(cd "$(dirname "$0")" && pwd)"
command -v node >/dev/null 2>&1 || { echo "Se requiere Node.js >= 18" >&2; exit 1; }
if [ "$#" -gt 0 ] && [ "${1#-}" = "$1" ]; then
  TARGET="$1"; shift
  exec node "$DIR/bin/orchestrator.mjs" install "$TARGET" "$@"
fi
exec node "$DIR/bin/orchestrator.mjs" install "$@"
