# Secure Prompt Gate + Curated ADK Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Replace the Ollama content-quality sample with a new n8n secure prompt gate + in-repo curated ADK (prompt sandbox, PRE/POST checklists, supervision, auth-safe WAF).

**Architecture:** Deterministic `gate/` policy modules + `adk/` sandbox called from n8n Code/HTTP nodes; optional ReAct worker stub; local audit JSON; no LLM judge.

**Tech Stack:** Node.js 20+ (ESM), n8n workflow JSON, plain Node tests (no framework required).

## Global Constraints

- Quality floor ≥ 85% (weighted checklist); token-reduction target ~60%.
- Never block authenticated users on bot score alone.
- Bot probes: no useful return call.
- Raw prompt never enters worker/model request body.
- Do not reintroduce Ollama or LLM-as-judge.
- Do not use the informal “ponytail” name in product docs or code.

---

### Task 1: Contracts + gate + ADK core

**Files:**
- Create: `gate/*.mjs`, `adk/*.mjs`, `tests/*.mjs`
- Modify: `package.json`
- Delete: `prompts/**`, Ollama smoke path

- [x] **Step 1:** Implement auth, waf, pre/post checklist, score, supervisor, ADK sandbox, worker stub
- [x] **Step 2:** Add unit/smoke tests that pass without any LLM
- [x] **Step 3:** Commit

### Task 2: n8n workflow rebuild

**Files:**
- Create: `scripts/build-workflow.mjs` (rewrite), `workflow/secure-prompt-gate.json`
- Delete: `workflow/content-quality-gate.json`

- [x] **Step 1:** Generate lean workflow: webhook → auth → waf → pre → adk → worker stub → post → supervisor → audit → respond
- [x] **Step 2:** `npm run build:workflow` + smoke
- [x] **Step 3:** Commit

### Task 3: Docs + samples + start scripts

**Files:**
- Rewrite: `README.md`, `INSTALL.md`, `NODES.md`, `start.sh`, `start.ps1`
- Replace: `samples/*`
- Remove: Ollama screenshots / unused assets

- [x] **Step 1:** Operator-facing docs for the new type
- [x] **Step 2:** Commit

### Task 4: Polish backlog (next)

- [x] Rubric weight tuning + eval fixtures for 60% token cut (`npm run eval`)
- [x] Real worker HTTP adapter + allowlisted SSRF guards (`adk/worker-http.mjs`)
- [x] Stronger auth (HMAC request signatures; Bearer still for demos)
- [x] Tersegate product spec + CLI MVP (`bin/tersegate`, workspace DB, goals/status %)
- [ ] Browser status panel
- [ ] MCP / Python surfaces
- [ ] Parallel worktree chunk agents for WAF edge cases
- [ ] Optional richer n8n canvas checklist nodes (engine remains source of truth)
- [ ] Optional JWT auth mode (later)
