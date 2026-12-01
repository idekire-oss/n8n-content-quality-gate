# Secure Prompt Gate

New development: **n8n + curated ADK** secure prompt gate.

Webhook in → auth + WAF/bot-mute → PRE checklist → ADK prompt sandbox (hard wall) → bounded ReAct worker → POST checklist (≥85%) → supervisor (accept / backjob / abort) → audit JSON.

No Ollama. No LLM-as-judge. No chat-credit retries.

## Flow

```
POST /webhook/secure-prompt-gate
Auth: Bearer <token>
  or HMAC: X-Gate-Timestamp + X-Gate-Signature (raw body must be forwarded unchanged)
{ "text", "channel", "source" }

→ auth (401 if missing/invalid; HMAC recommended on direct :8787/v1/gate)
→ bot-mute silent 204 for unauth probes
→ PRE checklist (400 if bad schema)
→ ADK refine (model sees refined_prompt only)
→ worker stub / hook
→ POST score; accept ≥85 or backjob feedback
→ data/processed/<runId>.json
```

HMAC tip: prefer signing calls to `http://127.0.0.1:8787/v1/gate` directly. Through n8n, the workflow forwards `X-Gate-*` and the inbound raw body (webhook `rawBody: true`) so the signature still matches.

## KPIs

| KPI | Target |
|---|---|
| Output quality | ≥ 85% weighted checklist |
| Token usage | ~60% reduction vs naive multi-turn chat |

## Files

| Path | Purpose |
|---|---|
| `INSTALL.md` | Install and run |
| `workflow/secure-prompt-gate.json` | Import into n8n |
| `gate/` | Auth, WAF, PRE/POST, supervisor |
| `adk/` | Prompt sandbox + ReAct stub |
| `scripts/gate-server.mjs` | Local gate engine (`:8787`) |
| `samples/` | Request bodies |
| `docs/superpowers/specs/2026-12-01-secure-prompt-gate-adk-design.md` | Design |
| `NODES.md` | Node map |

## Quick start

Need Node.js 20+.

```bash
npm test
npm run smoke
npm run eval
npm run build:workflow
npm run gate-server
```

In another terminal:

```bash
chmod +x start.sh
./start.sh
```

Open http://localhost:5678 → import `workflow/secure-prompt-gate.json`.

```bash
curl -s -X POST http://127.0.0.1:8787/v1/gate \
  -H "Authorization: Bearer dev-test-token" \
  -H "Content-Type: application/json" \
  --data-binary "@samples/auth-valid.json"
```

Set `GATE_AUTH_TOKEN` in production. Default `dev-test-token` is for local demos only.

## Security notes

- Authenticated users are **never** muted on User-Agent alone.
- Unauthenticated bot probes get **no useful return body** (204).
- Raw prompt never enters the worker request (hard wall).
