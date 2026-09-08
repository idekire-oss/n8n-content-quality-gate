# Demo screenshots

Do not include email, phone, Skype, Telegram, or a personal URL.

## Caption

Local n8n + Ollama content quality gate. Webhook intake, JSON payload validation, local llama3.2 validate/correct, disk audit log, and explicit 400/422/502 paths. Import `workflow/content-quality-gate.json`. No cloud API keys.

## Screenshots

In [`docs/screenshots/`](docs/screenshots/):

1. [01-canvas.png](docs/screenshots/01-canvas.png) — full canvas, sticky notes on
2. [02-success.png](docs/screenshots/02-success.png) — successful run
3. [03-invalid-payload-400.png](docs/screenshots/03-invalid-payload-400.png) — 400 path
4. [04-model-unavailable-502.png](docs/screenshots/04-model-unavailable-502.png) — 502 path
5. [05-parse-validation.png](docs/screenshots/05-parse-validation.png) — node executed

Crop the account menu if you re-shoot. Do not commit `data/processed/*.json` or `.n8n/`.

## What not to show

- Login email
- ngrok / public tunnel URLs with your name
- `.n8n` user folder
- Other client workflows

## What to publish

Clone or zip this folder **without** `.n8n/` and `node_modules/`. Keep `workflow/`, `prompts/`, `samples/`, `docs/screenshots/`, `INSTALL.md`, `README.md`, `NODES.md`.
