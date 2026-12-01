# Tersegate Product Design

Date: 2026-12-01  
Status: Active  
Flows: `docs/product/tersegate-setup-flow.jpg`, `docs/product/tersegate-every-prompt-flow.jpg`

## 1. What it is

Tersegate is a free, open-source program that checks prompts **before** they go to an AI model. It shortens each one, checks that it is still clear, and only sends it once it passes. Goal: pay for fewer tokens and get the same or better answers.

**Public savings claim:** target **50–60%** token reduction, but **must be proven by published tests** before promising that number.

This repo’s `gate/` + `adk/` modules are the **policy kernel**. Tersegate wraps them with CLI-first UX, local workspace DB, progress tracking, and multi-surface entry (CLI, ADK/local server, MCP later).

## 2. Setup (one time)

```
Install tersegate
  → Run init
  → Pick goals source: ROADMAP.md | goals.yaml | GitHub issues
  → Harness ready?
       No  → Show fix hint → Run init
       Yes → Session starts; status line appears
```

## 3. Every prompt

```
You type a prompt in CLI, ADK or MCP
  → Refine: trim and tighten it
  → Score the result
  → Gate: good enough?
       No, simple fix     → Auto retry, no tokens → Score again
       No, needs judgment → Ask you to confirm or edit → (back to prompt)
       Yes                → Guard: safety check → Send to the model
  → Log event (surface label + run id)
  → Workspace database
  → Update status line %
  → Click it to open the panel
```

## 4. Surfaces

| Surface | Role |
|---|---|
| CLI | Primary daily use |
| Local server / ADK | Editors and agents |
| Python / MCP (later) | Programmatic agents |

All surfaces write the **same local workspace DB** so every run is counted once.

## 5. Progress

One status line shows project % from the chosen goals source. Click opens a local browser panel with details.

## 6. Kernel mapping (existing → Tersegate)

| Tersegate step | Kernel today |
|---|---|
| Refine | `adk/sandbox.mjs` (+ new trimmer) |
| Score / Gate | `gate/post-checklist.mjs`, `gate/supervisor.mjs` |
| Auto retry | supervisor backjob + deterministic fixes |
| Guard | `gate/pre-checklist.mjs` + hard-gates |
| Send to model | `adk/worker-http.mjs` / stub |
| Log | JSON audit → migrate to workspace DB |

## 7. Known limits

- Rating may cost some tokens; net savings = cut − rating cost.
- Auto-fix is for simple, predictable problems only.
- Do not publish a savings % until evals prove it.

## 8. v1 acceptance (CLI MVP)

1. `tersegate init` creates config + picks/creates goals source.
2. `tersegate prompt "..."` runs refine → score → gate → guard → log.
3. Simple fails auto-retry without model tokens.
4. Unsafe content blocked by guard.
5. Status line prints project % from goals file.
6. All runs stored in local SQLite workspace DB.
7. Eval suite still reports measured reduction (no unverified marketing number in README hero).
