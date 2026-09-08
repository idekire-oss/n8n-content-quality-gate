#!/usr/bin/env bash
set -euo pipefail
ROOT="$(cd "$(dirname "$0")" && pwd)"
cd "$ROOT"

if ! command -v ollama >/dev/null 2>&1; then
  echo "Ollama is not installed. See https://ollama.com/download"
  exit 1
fi

if ! curl -sf "http://127.0.0.1:11434/api/tags" >/dev/null; then
  echo "Starting Ollama..."
  ollama serve >/tmp/ollama.log 2>&1 &
  sleep 2
fi

export N8N_RESTRICT_FILE_ACCESS_TO="$ROOT/data"
export N8N_USER_FOLDER="$ROOT/.n8n"
export N8N_SECURE_COOKIE=false
export N8N_PORT=5678
export N8N_DIAGNOSTICS_ENABLED=false
export N8N_PERSONALIZATION_ENABLED=false

echo "n8n: http://localhost:5678"
echo "File writes restricted to $N8N_RESTRICT_FILE_ACCESS_TO"
exec npx --yes n8n@2.37.10
