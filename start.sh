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
# Keep the UI strictly on loopback regardless of inherited environment variables.
export N8N_HOST=localhost
export N8N_LISTEN_ADDRESS=localhost
GATE_HOST="${GATE_HOST:-localhost}"
GATE_HOST_CLEAN="${GATE_HOST#[}"
GATE_HOST_CLEAN="${GATE_HOST_CLEAN%]}"
if [[ "$GATE_HOST_CLEAN" != "localhost" && "$GATE_HOST_CLEAN" != "::1" && ! "$GATE_HOST_CLEAN" =~ ^127\.([0-9]{1,3}\.){2}[0-9]{1,3}$ ]]; then
  if [[ "${GATE_ALLOW_REMOTE:-}" != "1" ]]; then
    echo "Refusing non-loopback GATE_HOST ($GATE_HOST). Use localhost or ::1."
    exit 1
  fi
fi
if [[ "$GATE_HOST_CLEAN" == *:* ]]; then
  GATE_URL_HOST="[$GATE_HOST_CLEAN]"
else
  GATE_URL_HOST="$GATE_HOST_CLEAN"
fi
export N8N_PORT
export GATE_PORT
export GATE_HOST="$GATE_HOST_CLEAN"
export N8N_DIAGNOSTICS_ENABLED=false
export N8N_PERSONALIZATION_ENABLED=false
export N8N_VERSION_NOTIFICATIONS_ENABLED=false
export N8N_TEMPLATES_ENABLED=false
export N8N_HIRING_BANNER_ENABLED=false
# Needed by the Sign-In Code node (crypto + GATE_AUTH_TOKEN).
export NODE_FUNCTION_ALLOW_BUILTIN=crypto
export N8N_BLOCK_ENV_ACCESS_IN_NODE=false

mkdir -p "$ROOT/.prompt-refiner"
chmod 700 "$ROOT/.prompt-refiner"

if ! curl -sf "http://${GATE_URL_HOST}:${GATE_PORT}/health" >/dev/null 2>&1; then
  echo "Starting local check server on ${GATE_URL_HOST}:${GATE_PORT}..."
  GATE_AUTH_TOKEN="$GATE_AUTH_TOKEN" \
  GATE_BIND="$GATE_HOST_CLEAN" \
  GATE_OUTPUT_DIR="$ROOT/data/processed" \
  node scripts/gate-server.mjs >"$ROOT/.prompt-refiner/gate-server.log" 2>&1 &
  sleep 1
fi

echo "ui: http://${N8N_HOST}:${N8N_PORT}"
echo "check server: http://${GATE_URL_HOST}:${GATE_PORT}"
echo "File writes restricted to $N8N_RESTRICT_FILE_ACCESS_TO"
exec npx --yes n8n@2.37.10
