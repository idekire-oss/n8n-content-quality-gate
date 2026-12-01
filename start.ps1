$Root = Split-Path -Parent $MyInvocation.MyCommand.Path
Set-Location $Root

$env:N8N_RESTRICT_FILE_ACCESS_TO = Join-Path $Root "data"
$env:N8N_USER_FOLDER = Join-Path $Root ".n8n"
$env:N8N_SECURE_COOKIE = "false"
$env:N8N_PORT = "5678"
$env:N8N_DIAGNOSTICS_ENABLED = "false"
$env:N8N_PERSONALIZATION_ENABLED = "false"

try {
  Invoke-WebRequest -Uri "http://127.0.0.1:8787/health" -UseBasicParsing | Out-Null
} catch {
  Write-Host "Starting gate-server on :8787..."
  if (-not $env:GATE_AUTH_TOKEN) { $env:GATE_AUTH_TOKEN = "dev-test-token" }
  $env:GATE_OUTPUT_DIR = Join-Path $Root "data\processed"
  Start-Process -WindowStyle Hidden -FilePath "node" -ArgumentList "scripts/gate-server.mjs"
  Start-Sleep -Seconds 1
}

Write-Host "n8n: http://localhost:5678"
Write-Host "gate: http://127.0.0.1:8787"
npx --yes n8n@2.37.10
