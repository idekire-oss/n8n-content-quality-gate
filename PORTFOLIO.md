# Demo screenshots

Do not include email, phone, Skype, Telegram, or a personal URL.

## Caption

Local n8n + Ollama content quality gate. Webhook intake, JSON payload validation, local llama3.2 validate/correct, disk audit log, and explicit 400/422/502 paths. Import `workflow/content-quality-gate.json`. No cloud API keys.

## Screenshots to take (4 is enough)

1. n8n canvas with this workflow fully visible (sticky notes on). Crop out the account menu.
2. One successful execution: `samples/needs-correction.json` → status `corrected`.
3. The JSON response body in the Webhook output.
4. A file in `data/processed/` opened in an editor.

Optional fifth: 400 on `invalid-payload.json` or 502 with Ollama stopped.

## What not to show

- Login email
- ngrok / public tunnel URLs with your name
- `.n8n` user folder
- Other client workflows

## What to publish

Clone or zip this folder **without** `.n8n/` and `node_modules/`. Keep `workflow/`, `prompts/`, `samples/`, `INSTALL.md`, `README.md`, `NODES.md`.
