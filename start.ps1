$Root = Split-Path -Parent $MyInvocation.MyCommand.Path
Set-Location $Root

if (-not $env:GATE_AUTH_TOKEN) {
  Write-Error "Set GATE_AUTH_TOKEN first, then run again."
  exit 1
}

$env:N8N_RESTRICT_FILE_ACCESS_TO = Join-Path $Root "data"
$env:N8N_USER_FOLDER = Join-Path $Root ".n8n"
$env:N8N_SECURE_COOKIE = "false"
if (-not $env:N8N_PORT) { $env:N8N_PORT = "5678" }
if (-not $env:GATE_PORT) { $env:GATE_PORT = "8787" }
# Keep the UI strictly on loopback regardless of inherited environment variables.
$env:N8N_HOST = "localhost"
$env:N8N_LISTEN_ADDRESS = "localhost"
if (-not $env:GATE_HOST) { $env:GATE_HOST = "localhost" }
$GateHostClean = $env:GATE_HOST.Trim().TrimStart("[").TrimEnd("]")
$IsLoopback = ($GateHostClean -eq "localhost") -or ($GateHostClean -eq "::1") -or ($GateHostClean -match '^127\.(\d{1,3}\.){2}\d{1,3}$')
if (-not $IsLoopback -and $env:GATE_ALLOW_REMOTE -ne "1") {
  Write-Error "Refusing non-loopback GATE_HOST ($($env:GATE_HOST)). Use localhost or ::1."
  exit 1
}
$GateUrlHost = if ($GateHostClean.Contains(":")) { "[$GateHostClean]" } else { $GateHostClean }
$env:GATE_HOST = $GateHostClean
$env:GATE_BIND = $GateHostClean
$env:N8N_DIAGNOSTICS_ENABLED = "false"
$env:N8N_PERSONALIZATION_ENABLED = "false"
$env:N8N_VERSION_NOTIFICATIONS_ENABLED = "false"
$env:N8N_TEMPLATES_ENABLED = "false"
$env:N8N_HIRING_BANNER_ENABLED = "false"
# Needed by the Sign-In Code node (crypto + GATE_AUTH_TOKEN).
$env:NODE_FUNCTION_ALLOW_BUILTIN = "crypto"
$env:N8N_BLOCK_ENV_ACCESS_IN_NODE = "false"

try {
  Invoke-WebRequest -Uri "http://$($GateUrlHost):$($env:GATE_PORT)/health" -UseBasicParsing | Out-Null
} catch {
  Write-Host "Starting local check server on $($GateUrlHost):$($env:GATE_PORT)..."
  $env:GATE_OUTPUT_DIR = Join-Path $Root "data\processed"
  Start-Process -WindowStyle Hidden -FilePath "node" -ArgumentList "scripts/gate-server.mjs"
  Start-Sleep -Seconds 1
}

Write-Host "ui: http://$($env:N8N_HOST):$($env:N8N_PORT)"
Write-Host "check server: http://$($GateUrlHost):$($env:GATE_PORT)"
npx --yes n8n@2.37.10
