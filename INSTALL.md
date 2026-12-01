# Install Tersegate

This page has two parts:

1. **Simple start** — for everyone  
2. **Extra options** — for people connecting automation tools  

---

## 1. Simple start

### What you need

- A computer with [Node.js 20+](https://nodejs.org) installed  
- This Tersegate folder on your machine  

Check Node:

```bash
node -v
```

### Set up once

```bash
node bin/tersegate init
```

You should see a short “you’re set up” style message and a progress line.

### Everyday use

See progress:

```bash
node bin/tersegate status
```

Check a prompt (practice mode — does not call an AI model):

```bash
node bin/tersegate prompt "Draft a short status update for the launch." --no-model
```

Check a prompt and allow the local model hook:

```bash
node bin/tersegate prompt "Draft a short status update for the launch."
```

### Choose how progress is measured (optional)

```bash
node bin/tersegate init --goals ROADMAP.md
node bin/tersegate init --goals goals.yaml
node bin/tersegate init --goals github
```

---

## 2. Extra options (technical)

Use this section only if you want the local HTTP engine or n8n automation.

### Tests and checks

```bash
npm test
npm run smoke
npm run eval
npm run build:workflow
```

### Local gate engine

```bash
export GATE_AUTH_TOKEN=dev-test-token
export GATE_OUTPUT_DIR="$(pwd)/data/processed"
npm run gate-server
```

Health check: `curl -s http://127.0.0.1:8787/health`

### n8n

```bash
chmod +x start.sh
./start.sh
```

Windows: `.\start.ps1`

Open http://localhost:5678 → create a local account → import `workflow/secure-prompt-gate.json`.

Confirm **Config → gateUrl** is `http://127.0.0.1:8787/v1/gate`.

### Sign-in options for the engine

| Setting | Default | Meaning |
|---|---|---|
| `GATE_AUTH_TOKEN` | `dev-test-token` | Shared secret (demo only — change in real use) |
| `GATE_AUTH_MODE` | `either` | `bearer`, `hmac`, or `either` |
| `GATE_PORT` | `8787` | Engine port |
| `GATE_OUTPUT_DIR` | `data/processed` | Where run records are saved |
| `GATE_SCORE_THRESHOLD` | `85` | Accept threshold after model checks |
| `GATE_MAX_ATTEMPTS` | `2` | How many repair tries |
| `GATE_WORKER_URL` | _(empty)_ | Optional model worker URL |
| `GATE_WORKER_ALLOWLIST` | loopback only | Allowed worker hosts |

HMAC (recommended for shared setups) signs the raw JSON body. Examples are in the repo history / ask the maintainer if you need a copy-paste snippet for your shell.

Bearer still works for local demos: `Authorization: Bearer …`.

### Stop

Press Ctrl+C in the terminal(s) running the engine or n8n.
