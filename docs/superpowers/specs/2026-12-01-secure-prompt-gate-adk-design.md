# Secure Prompt Gate + Curated ADK Design

Date: 2026-12-01  
Status: Approved  
Type: New development (replaces the former Ollama-as-judge content quality sample)

## 1. Intent

Build a **secure prompt gate** orchestrated by n8n with an in-repo **curated ADK**:

- **n8n** owns guardrails, PRE/POST checklists, supervision, WAF/bot-mute, and audit.
- **Curated ADK** owns the prompt-sandbox hard wall and emits `refined_prompt` only.
- **Worker** runs a **bounded ReAct** loop on the refined prompt (stub allowed in v1).
- **Feedback loop** returns structured checklist misses as **backjobs** (not chat turns).

### Dual KPI (non-negotiable)

| KPI | Target | Rule |
|---|---|---|
| Output quality | **≥ 85%** | Floor vs standard-model benchmark. Below 85% = do not accept. |
| Token usage | **~60% reduction** | Vs naive full-context / multi-turn chat path. Savings must not trade away the 85% floor. |

**How 85% is computed (deterministic):** weighted POST checklist. `score = round(100 * passed_weight / total_weight)`. Default weights (sum 100): required fields (20), schema/type (15), no injection residue (20), no PII/secret leakage (15), task completeness (20), safety clean (10).

**Accept rule:** `score >= scoreThreshold` (default 85) **and** all security hard-gates pass: `no_injection_residue`, `no_pii_secret_leak`, `safety_clean`. A weighted score of 85+ must not accept leaked secrets, injection residue, or safety failures.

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

Hard wall: model/worker never receives the raw user prompt—only `refined_prompt` plus safe metadata.

No LLM-as-judge. Ollama is **out of this product**. Worker hooks are separate and optional.

## 3. User journey

| Actor | Path |
|---|---|
| Authenticated user | Fair path always; never blocked by bot heuristics alone. Clear terminal status. |
| Bad actor / bot | Block or **silent drop** — no return call, no teach-back JSON. |
| Operator | Import workflow; configure auth secret, output dir, retry cap, worker URL (optional). |

## 4. Roles

AuthN · WAF/bot-mute · Gate PRE · ADK sandbox · Worker (ReAct) · Gate POST · Supervisor · Audit — as defined in the implementation plan. Auth verification is binary and authoritative over bot score.

## 5. ReAct vs supervisor (separation of concerns)

**Worker ReAct (inner loop):** Thought → Act → Observe. Stops only on **max steps** or an unrecoverable worker error. It does **not** read the POST score (POST has not run yet).

**Outer pipeline:** Worker finishes → POST checklist/score → **Supervisor** decides accept / backjob / abort using ≥85% plus security hard-gates. Backjobs re-enter ADK→Worker with compact checklist feedback only (not a chat transcript).

## 6. Security

- Fail closed on unauthenticated malice.
- Fail open (continue) for authenticated callers when bot signals are ambiguous.
- Silent on bot probes (empty/non-informative close).
- Patch: injection, raw-prompt leak, PII/secrets, webhook abuse, path traversal on audit writes, SSRF via worker URL allowlist.

## 7. Out of scope (v1)

LLM-as-judge · Ollama dependency · chat-credit retries · blocking authenticated users on ambiguous bot scores · model fine-tuning.

## 8. Acceptance criteria

1. No Ollama/LLM-judge path in workflow, scripts, or docs.
2. PRE + POST checklists; supervisor enforces ≥85% **and** security hard-gates.
3. Hard-wall test: model/worker request lacks raw prompt.
4. Auth user with clean prompt never bot-muted.
5. Bot/unauth probe gets no useful return call.
6. Feedback retries are backjobs with checklist misses only.
7. Token-accounting fields support ~60% reduction evals.
8. Audit file per run under restricted `data/`.
