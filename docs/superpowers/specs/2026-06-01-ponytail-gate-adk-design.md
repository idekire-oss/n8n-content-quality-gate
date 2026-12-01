# Ponytail Gate + Curated ADK Design

Date: 2026-06-01  
Status: Approved for spec review  
Repo: content quality gate → security-hardened prompt gate + curated ADK

## 1. Intent

Replace the Ollama-as-judge sample with a **ponytail** (lean) pipeline:

- **n8n** owns guardrails, checklist, supervision, and audit (before and after the model).
- **Curated ADK** (built in-repo) owns prompt sandbox hard wall and refined-prompt emission.
- **Worker** runs a **bounded ReAct** loop on the refined prompt only.
- **Feedback loop** returns structured checklist misses as backjobs (not chat turns) to cut token usage without lowering quality.

### Dual KPI (non-negotiable)

| KPI | Target | Rule |
|---|---|---|
| Output quality | **≥ 85%** | Floor vs standard-model benchmark. Below 85% = do not accept. |
| Token usage | **~60% reduction** | Vs naive full-context / multi-turn chat path. Savings must not trade away the 85% floor. |

**How 85% is computed (deterministic, not LLM-judged):** weighted POST checklist. Each item is pass/fail with a fixed weight; `score = round(100 * passed_weight / total_weight)`. Default v1 weights (sum 100): required fields present (20), schema/type valid (15), no injection residue (20), no PII/secret leakage in worker output (15), task completeness vs refined prompt (20), safety policy clean (10). Supervisor accepts only if `score >= 85` (config `scoreThreshold`, default 85). Operators may retune weights in Config; they must still sum to 100.

## 2. System shape

```
Authenticated request
  → WAF / bot-mute (silent on probes)
  → n8n PRE checklist + guardrails
  → Curated ADK prompt sandbox (hard wall)
  → Worker (bounded ReAct on refined_prompt only)
  → n8n POST checklist + score
  → Supervisor: accept | feedback backjob | abort
  → Audit JSON (local)
```

Hard wall (**prompt sandbox, option A**): the model and worker tools never receive the raw user prompt. They receive only `refined_prompt` plus safe metadata. Raw text stays outside the sandbox boundary (n8n/ADK control plane).

No Ollama (or any LLM) as quality judge. Checklist scoring is deterministic policy in n8n.

## 3. User journey and use cases

### Authenticated user

1. Submits prompt + channel/source (and auth credentials/session).
2. WAF must **not** block on bot heuristics alone — auth wins.
3. PRE gate validates schema and security rules; sanitizes where policy allows.
4. ADK refines → worker produces → POST scores.
5. If ≥ 85%: accept / implement payload.
6. If score < 85: supervisor schedules a **backjob** retry with failed-checklist feedback only (cap retries).
7. User always gets a clear terminal status: accepted, rejected (policy), or failed (budget/abort) — never a silent auth false positive.

### Bad actor / unauthenticated probe

- Injection, credential stuffing patterns, abuse payloads, floods: **block or silent drop**.
- Bot attempts and automated checks: **no return call** — no challenge callback, no verbose error body that teaches attackers, no echo of probe content.

### Operator

- Imports n8n workflow; configures paths, auth, model hook URL, retry cap.
- Reads audit files under `data/processed/`.
- Tunes checklist/WAF allowlists without changing ADK hard-wall semantics.

## 4. Roles

| Role | Owner | Responsibility |
|---|---|---|
| AuthN | Edge / webhook auth | Prove caller identity. Fail closed if missing/invalid. Never invent “bot” failures for valid sessions. |
| WAF / bot-mute | n8n PRE + edge rules | Rate-limit and drop malice; mute bot probes; never block authenticated users on bot score alone. |
| Gate PRE | n8n | Schema, size, channel allowlist, injection/PII/secrets patterns, early reject. |
| Sandbox | Curated ADK | Strip/redact/refine; emit `refined_prompt` only; enforce hard wall. |
| Worker | Model hook (ReAct) | Thought → Act → Observe within step budget; sees refined prompt only. |
| Gate POST | n8n | Deterministic checklist + ≥ 85% rubric score. |
| Supervisor | n8n policy | Accept / backjob retry / abort; owns attempt + token budget. |
| Audit | n8n file write | One JSON record per `runId` (inputs redacted as needed). |

## 5. ReAct logic (confirm and apply)

**Confirmed:** the worker uses ReAct in development and at runtime.

- **Thought** — plan against `refined_prompt` and allowed tools only.
- **Act** — one tool or generation step.
- **Observe** — capture result for the next thought.
- **Stop conditions** — max steps reached, POST score ≥ 85%, or supervisor abort.

ReAct is **bounded**. It is not an open multi-turn chat that burns conversation credits. Retries from supervision are **backjobs**: new discrete runs with compact feedback, not appended chat history.

## 6. Feedback loop and supervision

```
POST score
  ├─ ≥ 85% → ACCEPT (no polish loops)
  ├─ < 85% and attempts < max → BACKJOB
  │     payload: failed checklist items + prior refined_prompt id
  │     (not raw prompt, not full transcript)
  └─ budget / max retries → ABORT or escalate (operator-defined)
```

Supervision rules:

1. Never accept below 85%.
2. Never spend extra tokens after accept.
3. Prefer structural savings (sandbox compression, short feedback, early PRE reject) to hit ~60% token reduction.
4. Escalate model tier only if retries stay below 85% and policy allows — quality floor beats cheap-model fetish.
5. Authenticated users are not rate-punished as bots; abuse from auth accounts still hits content/security checklist.

## 7. Security model

### Principles

- **Fail closed** on unauthenticated malice.
- **Fail open (continue)** for authenticated callers when bot signals are ambiguous — no auth false positives.
- **Silent on bot probes** — do not return useful calls/responses for bot attempts and automated checks.
- **Patch vulnerabilities** in webhook, file write paths, prompt leakage, and header handling.

### WAF / webhook hardening (refine)

- Enforce method `POST`, fixed path, max body size.
- Allowlist authenticated routes/sessions; separate unauth probe handling.
- Rate-limit unauthenticated traffic; softer fairness limits for auth users (abuse still enforceable via checklist).
- Strip suspicious/overlong headers; no secret material in `refined_prompt`.
- Disable verbose stack traces on public responses.
- Audit may store hashes or redacted excerpts of raw input — never forward raw to the model path.

### Threat patches (initial)

| Threat | Patch |
|---|---|
| Prompt injection in raw text | PRE patterns + ADK neutralize into refined task form |
| Raw prompt leak to model | Hard wall: model request body built only from ADK output |
| PII / secrets in prompt | Detect/redact in PRE/ADK; flag in audit |
| Webhook abuse / bots | Bot-mute + rate limit; no return call |
| Auth false positive | Auth verification is binary and authoritative over bot score |
| Path traversal on audit write | Lock writes under `data/`; `runId` sanitized |
| SSRF via model URL config | Config allowlist for worker endpoint (localhost/private allowlist in sample) |

## 8. n8n ponytail node map (target)

Lean set — policy weight, not node theater:

1. Webhook (responseMode = responseNode)
2. Auth verify
3. WAF / bot-mute branch
4. Config (paths, model hook URL, retry max, score threshold)
5. PRE checklist (Code)
6. ADK refine (HTTP or Code calling in-repo ADK)
7. Worker invoke (HTTP) — optional stub in v1
8. POST checklist + score (Code)
9. Supervisor (IF / Code)
10. Backjob enqueue (or re-enter worker with feedback)
11. Assemble response
12. Write audit file
13. Respond (200 accept / 400 invalid / 401–403 auth / 422 policy reject / 429 abuse / bot-mute = empty body + non-informative close such as 204 or connection drop — never a JSON teach-back)

Remove from current sample: Ollama validate/correct hops, LLM prompts as judge, model-down-as-quality-path coupling.

## 9. Curated ADK (in-repo) v1

- Input: sanitized PRE payload (still may include raw text in control plane).
- Output contract:
  - `refined_prompt` (string) — only content allowed toward the model
  - `redactions` (list)
  - `policy_flags` (e.g. pii_redacted, injection_neutralized)
  - `sandbox: "prompt"` 
- Guarantees: no passthrough of unmodified raw when flags require rewrite; deterministic transforms preferred in v1.
- Callable from n8n; also unit-testable without n8n.

## 10. Contracts (sketch)

### Request

```json
{
  "text": "string",
  "channel": "web|support|product",
  "source": "string",
  "auth": { "type": "bearer|session", "token": "..." }
}
```

### Public success response

```json
{
  "status": "accepted|rejected|aborted",
  "score": 0,
  "runId": "uuid",
  "attempts": 1,
  "result": {},
  "checklist": { "passed": [], "failed": [] }
}
```

Bot-mute responses intentionally omit informative bodies (empty close / drop).

### Audit record

Includes `runId`, timestamps, auth subject id (not secret), PRE/POST checklist, score, attempts, token estimates, redaction flags, **no raw prompt in model-bound fields**.

## 11. Parallel implementation chunks

| Chunk | Scope | Isolation |
|---|---|---|
| `contracts` | Types, status codes, rubric ≥85%, token accounting fields | Worktree |
| `n8n-pre-post` | PRE/POST checklist, supervisor, audit, remove Ollama judge | Worktree |
| `adk-sandbox` | Refine + hard wall + unit tests | Worktree |
| `react-worker-hook` | Bounded ReAct adapter + backjob feedback payload | Worktree |
| `waf-auth-security` | Auth pass, bot-mute, WAF refine, vulnerability patches | Worktree |
| `evals` | Fixtures for ≥85% quality and ~60% token reduction | Worktree |

Orchestrator merges on contracts. Each agent gets a small context pack (this section + file list + acceptance tests) — low token consumption for **development agents**, while product KPI remains ≥85% output quality.

## 12. Out of scope for v1

- Training or fine-tuning models
- Replacing n8n with another orchestrator
- Using conversation/chat credits for retries
- Blocking authenticated users on ambiguous bot scores
- LLM-as-judge scoring

## 13. Acceptance criteria

1. Ollama validate/correct judge path removed from workflow and docs.
2. PRE + POST checklists run in n8n; supervisor enforces ≥85% accept rule.
3. ADK hard wall proven by test: model request body lacks raw prompt.
4. Auth user with clean prompt is never blocked by bot-mute.
5. Bot/unauth probe gets no useful return call.
6. Feedback retries are backjobs with checklist misses only.
7. Eval fixtures show path to ~60% token reduction vs naive baseline without dropping below 85% quality rubric.
8. Audit file written per run under restricted data directory.

## 14. Migration from current sample

- Keep webhook path name unless operators prefer rename (`content-quality-gate` → keep for compatibility or alias).
- Replace prompts/ LLM judge files with ADK + checklist policy modules.
- Rewrite README/INSTALL/NODES around local gate + ADK; Ollama optional only as **worker model hook**, never as gate judge.
- Update samples for auth, bot-mute, accept, reject, and retry paths.
