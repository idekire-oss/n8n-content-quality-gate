#!/usr/bin/env bash
set -euo pipefail
ROOT="$(cd "$(dirname "$0")" && pwd)"
cd "$ROOT"

if [[ -z "${GATE_AUTH_TOKEN:-}" ]]; then
  echo "Set GATE_AUTH_TOKEN first, then run again."
  exit 1
fi

export N8N_RESTRICT_FILE_ACCESS_TO="$ROOT/data"
export N8N_USER_FOLDER="$ROOT/.n8n"
export N8N_SECURE_COOKIE=false
N8N_PORT="${N8N_PORT:-5678}"
GATE_PORT="${GATE_PORT:-8787}"
N8N_HOST="${N8N_HOST:-localhost}"
GATE_HOST="${GATE_HOST:-localhost}"
export N8N_PORT
export GATE_PORT
export N8N_HOST
export N8N_LISTEN_ADDRESS="$N8N_HOST"
export GATE_HOST
export N8N_DIAGNOSTICS_ENABLED=false
export N8N_PERSONALIZATION_ENABLED=false
export N8N_VERSION_NOTIFICATIONS_ENABLED=false
export N8N_TEMPLATES_ENABLED=false
export N8N_HIRING_BANNER_ENABLED=false
# Needed by the Sign-In Code node (crypto + GATE_AUTH_TOKEN).
export NODE_FUNCTION_ALLOW_BUILTIN=crypto
export N8N_BLOCK_ENV_ACCESS_IN_NODE=false

mkdir -p "$ROOT/.tersegate"
chmod 700 "$ROOT/.tersegate"

if ! curl -sf "http://${GATE_HOST}:${GATE_PORT}/health" >/dev/null 2>&1; then
  echo "Starting local check server on ${GATE_HOST}:${GATE_PORT}..."
  GATE_AUTH_TOKEN="$GATE_AUTH_TOKEN" \
  GATE_BIND="$GATE_HOST" \
  GATE_OUTPUT_DIR="$ROOT/data/processed" \
  node scripts/gate-server.mjs >"$ROOT/.tersegate/gate-server.log" 2>&1 &
  sleep 1
fi

echo "ui: http://${N8N_HOST}:${N8N_PORT}"
echo "check server: http://${GATE_HOST}:${GATE_PORT}"
echo "File writes restricted to $N8N_RESTRICT_FILE_ACCESS_TO"
exec npx --yes n8n@2.37.10
