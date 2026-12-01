# Tersegate

Free, open-source prompt gate: **refine → score → gate → guard → model**.

Shortens prompts before they hit an AI model, blocks unsafe content, and logs every run locally. Target savings are **50–60%** tokens — **measured in `npm run eval`**, not promised as marketing until more public proof lands.

Flowcharts: [`docs/product/`](docs/product/) · Product design: [`docs/superpowers/specs/2026-12-01-tersegate-product-design.md`](docs/superpowers/specs/2026-12-01-tersegate-product-design.md)

## Quick start (CLI)

```bash
npm test
node bin/tersegate init
node bin/tersegate status
node bin/tersegate prompt "Summarize onboarding for new support agents in three bullets." --no-model
node bin/tersegate prompt "Summarize onboarding for new support agents in three bullets."
```

`init` creates `.tersegate/` and a goals file (`ROADMAP.md` by default). The status line shows project %.

## What happens on each prompt

1. Refine (trim fluff, no model tokens)
2. Score clarity + token delta
3. Gate — simple fails auto-retry; hard cases ask you to edit
4. Guard — secrets / injection / unsafe patterns
5. Send refined prompt through the hard-wall ADK kernel to the model stub/hook
6. Log to the local workspace DB and refresh status %

## Kernel (n8n + local server)

The policy engine under `gate/` + `adk/` still powers HTTP/n8n:

```bash
npm run gate-server
./start.sh   # n8n on :5678, import workflow/secure-prompt-gate.json
```

See `INSTALL.md` and `NODES.md` for HMAC/Bearer, bot-mute, and webhook details.

## Evals

```bash
npm run eval
```

Reports measured reduction vs a naive multi-turn baseline. Do not treat the target band as a guarantee until you are satisfied with those numbers.

## Layout

| Path | Role |
|---|---|
| `bin/tersegate` | CLI |
| `tersegate/` | CLI pipeline, goals, workspace DB |
| `gate/` | Auth, WAF, PRE/POST, supervisor |
| `adk/` | Prompt sandbox hard wall + worker |
| `evals/` | Token-reduction fixtures |
| `workflow/` | Optional n8n orchestration |
