#!/usr/bin/env bash
set -euo pipefail
ROOT="$(cd "$(dirname "$0")" && pwd)"
cd "$ROOT"

export N8N_RESTRICT_FILE_ACCESS_TO="$ROOT/data"
export N8N_USER_FOLDER="$ROOT/.n8n"
export N8N_SECURE_COOKIE=false
export N8N_PORT=5678
export N8N_DIAGNOSTICS_ENABLED=false
export N8N_PERSONALIZATION_ENABLED=false

if ! curl -sf "http://127.0.0.1:8787/health" >/dev/null 2>&1; then
  echo "Starting gate-server on :8787..."
  GATE_AUTH_TOKEN="${GATE_AUTH_TOKEN:-dev-test-token}" \
  GATE_OUTPUT_DIR="$ROOT/data/processed" \
  node scripts/gate-server.mjs >/tmp/secure-prompt-gate.log 2>&1 &
  sleep 1
fi

echo "n8n: http://localhost:5678"
echo "gate: http://127.0.0.1:8787"
echo "File writes restricted to $N8N_RESTRICT_FILE_ACCESS_TO"
exec npx --yes n8n@2.37.10
