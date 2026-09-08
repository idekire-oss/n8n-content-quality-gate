# Content Quality Gate

Self-hosted **n8n + Ollama** automation sample. Webhook in → validate with a local model → correct if needed → write an audit JSON file → HTTP response with a clear status.

No cloud LLM keys. No paid APIs.

## What it does

```
POST /webhook/content-quality-gate
  { "text": "...", "channel": "web|support|product", "source": "contact-form" }

→ payload checks (400 if bad)
→ Ollama validate (JSON)
→ Ollama correct only when needed
→ data/processed/<runId>.json
→ 200 accepted | 200 corrected | 422 rejected | 502 model down
```

## Files

| Path | Purpose |
|---|---|
| `INSTALL.md` | Windows / macOS / Linux install |
| `workflow/content-quality-gate.json` | Import this into n8n |
| `prompts/` | Exact system and user prompts |
| `samples/` | Three request bodies for testing |
| `scripts/smoke-test.mjs` | Tests Ollama prompts without n8n |
| `start.ps1` / `start.sh` | Run n8n with file writes locked to `data/` |
| `NODES.md` | Every node and why it exists |
| `PORTFOLIO.md` | Screenshot list for a demo pack |
| `docs/screenshots/` | Canvas shots for GitHub / proposal |

## Quick start

Need Node.js 20+ and [Ollama](https://ollama.com). Then:

```bash
ollama pull llama3.2
npm run smoke
```

Windows:

```powershell
.\start.ps1
```

macOS / Linux:

```bash
chmod +x start.sh
./start.sh
```

Open http://localhost:5678, create a **local** owner account, then **Import from File** → `workflow/content-quality-gate.json`.

Open the **Config** node and set `outputDir` to the **absolute path** of this repo's `data/processed` folder. n8n 2 blocks `$env` in nodes, so this must be a literal string.

Then click **Execute workflow** and POST to the test URL:

```bash
curl -s -X POST http://localhost:5678/webhook-test/content-quality-gate \
  -H "Content-Type: application/json" \
  --data-binary "@samples/needs-correction.json"
```

After you toggle the workflow **Active**, use `/webhook/content-quality-gate` instead of `/webhook-test/...`.

## End-to-end test matrix

| Sample | Expected |
|---|---|
| `samples/invalid-payload.json` | `400` `invalid_payload` |
| `samples/needs-correction.json` | `200` `status: corrected`, cleaned English |
| `samples/valid.json` | `200` `status: accepted` or light `corrected` |
| Ollama stopped | `502` `local_model_unavailable` |

Then confirm a new file in `data/processed/`.

## Screenshots

Canvas shots live in [`docs/screenshots/`](docs/screenshots/). Audit JSON stays local (`data/processed/`, not in git).

| File | What it shows |
|---|---|
| [01-canvas.png](docs/screenshots/01-canvas.png) | Full workflow, sticky notes on |
| [02-success.png](docs/screenshots/02-success.png) | Happy path after a successful run |
| [03-invalid-payload-400.png](docs/screenshots/03-invalid-payload-400.png) | Invalid payload → 400 |
| [04-model-unavailable-502.png](docs/screenshots/04-model-unavailable-502.png) | Ollama down/timeout → 502 |
| [05-parse-validation.png](docs/screenshots/05-parse-validation.png) | Node executed after validation |

## Config

In n8n, open the **Config** node:

- `ollamaUrl` default `http://127.0.0.1:11434`
- `model` default `llama3.2`
- `outputDir` set to the absolute path of `data/processed` on your machine
