# Node map

Workflow: `Secure Prompt Gate (n8n + curated ADK)`

Policy lives in `gate/` + `adk/` and runs via `scripts/gate-server.mjs`. n8n orchestrates HTTP + response contracts.

| Node | Type | Why |
|---|---|---|
| Webhook | Trigger | POST JSON. `responseMode=responseNode` for real status codes. Path: `secure-prompt-gate`. |
| Config | Set | `gateUrl`, `outputDir`. |
| Prepare Gate Call | Code | Forward inbound `Authorization`, `User-Agent`, `X-Gate-Timestamp`, `X-Gate-Signature`, and exact `rawBody` (HMAC must not re-serialize). |
| Call Secure Gate | HTTP Request | POST `http://127.0.0.1:8787/v1/gate` with raw JSON body + forwarded auth/HMAC/UA headers. Full response + neverError so 401/204/422 are visible. |
| Normalize Gate Response | Code | Map status codes; treat 204 as mute. |
| Bot Mute? | IF | Silent path vs JSON path. |
| Respond Mute | Respond to Webhook | Empty 204 — no teach-back. |
| Respond Gate Result | Respond to Webhook | Pass-through status + JSON body. |
| Handle Gate Transport Error | Code | 502 `gate_unavailable` if engine is down. |
| Sticky note | Notes | Contract on canvas. |

## Engine responsibilities (not separate n8n LLM nodes)

| Module | Role |
|---|---|
| `gate/auth.mjs` | Bearer verify; auth wins over bot UA |
| `gate/waf.mjs` | Bot-mute + size limits |
| `gate/pre-checklist.mjs` | Schema + injection/PII/secret flags |
| `adk/sandbox.mjs` | Prompt sandbox hard wall |
| `adk/react-worker-stub.mjs` | Bounded ReAct stub (v1) |
| `gate/post-checklist.mjs` | Weighted ≥85% score |
| `gate/supervisor.mjs` | Accept / backjob / abort |

## Why not Ollama / AI agent nodes

This product type does not use a model as judge. Optional future worker hooks call allowlisted URLs with `refined_prompt` only.
