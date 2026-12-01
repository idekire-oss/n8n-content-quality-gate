# Install Tersegate

Local only. No Ollama judge. No paid LLM-as-judge APIs.

## Requirements

- Node.js 20+
- Optional: n8n via `npx` for webhook orchestration

```bash
node -v
```

## CLI setup

```bash
npm test
node bin/tersegate init
node bin/tersegate status
node bin/tersegate prompt "Draft a short status update for the launch." --no-model
```

Goals source options:

```bash
node bin/tersegate init --goals ROADMAP.md
node bin/tersegate init --goals goals.yaml
node bin/tersegate init --goals github
```

## Kernel / n8n setup

```bash
npm run smoke
npm run eval
npm run build:workflow
```

## Run gate engine

```bash
export GATE_AUTH_TOKEN=dev-test-token
export GATE_OUTPUT_DIR="$(pwd)/data/processed"
npm run gate-server
```

Health: `curl -s http://127.0.0.1:8787/health`

## Run n8n

```bash
chmod +x start.sh
./start.sh
```

Windows: `.\start.ps1`

Open http://localhost:5678 → create a local owner account → **Import from File** → `workflow/secure-prompt-gate.json`.

Confirm **Config → gateUrl** is `http://127.0.0.1:8787/v1/gate`.

Toggle workflow **Active** for `/webhook/secure-prompt-gate`.

## Test matrix

| Sample / case | Expected |
|---|---|
| `samples/auth-valid.json` + Bearer | `200` `accepted`, score ≥ 85 |
| `samples/invalid-payload.json` + Bearer | `400` `invalid_payload` |
| `samples/auth-injection.json` + Bearer | accepted or aborted after neutralize; worker request has no raw injection string |
| curl UA, no auth | `204` empty (mute) |
| browser UA, no auth | `401` |

## Env

| Var | Default | Meaning |
|---|---|---|
| `GATE_AUTH_TOKEN` | `dev-test-token` | Shared secret (Bearer and/or HMAC) |
| `GATE_AUTH_MODE` | `either` | `bearer` \| `hmac` \| `either` |
| `GATE_PORT` | `8787` | Gate engine port |
| `GATE_OUTPUT_DIR` | `data/processed` | Audit directory |
| `GATE_SCORE_THRESHOLD` | `85` | Accept floor |
| `GATE_MAX_ATTEMPTS` | `2` | Supervisor retry cap |
| `GATE_WORKER_URL` | _(empty = stub)_ | Optional allowlisted worker HTTP URL |
| `GATE_WORKER_ALLOWLIST` | `127.0.0.1,localhost,::1` | Comma-separated worker host allowlist |

## HMAC auth (recommended)

Sign the raw JSON body with HMAC-SHA256 over `${unix_ts}.${rawBody}`:

```bash
BODY='{"text":"Please summarize the onboarding checklist for new support agents.","channel":"support","source":"intake"}'
TS=$(date +%s)
SIG=$(GATE_AUTH_TOKEN=dev-test-token BODY="$BODY" TS="$TS" node --input-type=module -e \
  "import {signRequest} from './gate/auth.mjs'; console.log(signRequest({secret:process.env.GATE_AUTH_TOKEN, timestamp:process.env.TS, rawBody:process.env.BODY}));")

curl -s -X POST http://127.0.0.1:8787/v1/gate \
  -H "Content-Type: application/json" \
  -H "X-Gate-Timestamp: $TS" \
  -H "X-Gate-Signature: $SIG" \
  --data-binary "$BODY"
```

Bearer remains supported for local demos (`Authorization: Bearer …`). Prefer `GATE_AUTH_MODE=hmac` in shared environments.

## Stop

Ctrl+C in gate-server and n8n terminals.
