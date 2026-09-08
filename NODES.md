# Node map

Workflow: `Content Quality Gate (n8n + Ollama)`

| Node | Type | Why |
|---|---|---|
| Webhook | Trigger | Public entry. POST JSON. `responseMode=responseNode` so status codes are real (400/422/502), not a fake 200. Path: `content-quality-gate`. |
| Config | Set | One place for Ollama URL, model name, output directory. Change model without editing HTTP nodes. |
| Validate Payload | Code | Schema check before any model call. Rejects missing/short/oversized `text`. Saves tokens and gives a deterministic 400. |
| Payload Valid? | IF | Splits 400 vs happy path. |
| Respond 400 | Respond to Webhook | Client-visible contract: `{ status, error, detail, runId }`. |
| Prepare Validate Request | Code | Builds the Ollama `/api/chat` body with `format: json`. Keeps the HTTP node dumb. |
| Ollama Validate | HTTP Request | Required local-AI hop. POST `http://127.0.0.1:11434/api/chat`. Timeout 120s. Error output enabled. |
| Parse Validation | Code | Models sometimes wrap JSON. This extracts `{valid, needs_correction, severity, issues, pii_detected}`. High severity cannot skip to “accepted”. |
| Needs Correction? | IF | Second Ollama call only when it pays off. |
| Prepare Correct Request | Code | Feeds severity + issues into the editor prompt. |
| Ollama Correct | HTTP Request | Same local endpoint. Same error output into the 502 path. |
| Parse Correction | Code | Normalizes `{corrected_text, changes}`. |
| Skip Correction | Code | Same shape as Parse Correction so Assemble has one input contract. |
| Assemble Result | Code | Maps validation + correction into `accepted` / `corrected` / `rejected` and the public `response` object. |
| Convert to JSON File | Convert to File | Turns the audit record into binary JSON. |
| Write Audit File | Read/Write Files from Disk | Durable local log. One file per `runId`. Continues if disk write fails so the client still gets an HTTP body. |
| Handle Ollama Error | Code | Maps HTTP/node errors to `local_model_unavailable`. |
| Respond 502 | Respond to Webhook | Failure is explicit. |
| Respond Success | Respond to Webhook | Uses Assemble `httpStatus` (200 or 422). |
| Sticky notes | Notes | Explains the webhook contract and error path on the canvas. |

## Why HTTP Request, not the n8n AI agent node

The workflow uses HTTP Request nodes against Ollama, not the n8n AI agent node. That keeps the integration explicit: URL, JSON body, timeout, error output, parse, branch. The same shape works for any HTTP model API later.
