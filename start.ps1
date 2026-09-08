$ErrorActionPreference = "Stop"
$root = Split-Path -Parent $MyInvocation.MyCommand.Path
Set-Location $root

if (-not (Get-Command ollama -ErrorAction SilentlyContinue)) {
  throw "Ollama is not installed. Install from https://ollama.com/download then run: ollama pull llama3.2"
}

try {
  Invoke-RestMethod -Uri "http://127.0.0.1:11434/api/tags" -TimeoutSec 3 | Out-Null
} catch {
  Write-Host "Starting Ollama..."
  Start-Process ollama "serve" | Out-Null
  Start-Sleep -Seconds 2
}

$env:N8N_RESTRICT_FILE_ACCESS_TO = Join-Path $root "data"
$env:N8N_USER_FOLDER = Join-Path $root ".n8n"
$env:N8N_SECURE_COOKIE = "false"
$env:N8N_PORT = "5678"
$env:N8N_DIAGNOSTICS_ENABLED = "false"
$env:N8N_PERSONALIZATION_ENABLED = "false"

Write-Host "n8n: http://localhost:5678"
Write-Host "File writes restricted to $($env:N8N_RESTRICT_FILE_ACCESS_TO)"
npx --yes n8n@2.37.10
