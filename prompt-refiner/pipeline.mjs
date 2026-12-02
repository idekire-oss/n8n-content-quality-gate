import { ingestPrompt } from "./ingest.mjs";
import { readPromptContext } from "./context.mjs";
import { refineText } from "./refine.mjs";
import { scoreRefined } from "./score.mjs";
import { autoFix } from "./autofix.mjs";
import { runPreChecklist } from "../gate/pre-checklist.mjs";
import { refinePrompt, buildWorkerRequest, assertHardWall } from "../adk/sandbox.mjs";
import { invokeWorker } from "../adk/worker-http.mjs";
import { supervise } from "../gate/supervisor.mjs";
import { runPostChecklist } from "../gate/post-checklist.mjs";
import { logEvent, readConfig } from "./db/workspace.mjs";
import { computeProgress, formatStatusLine } from "./goals.mjs";
import { randomUUID } from "node:crypto";

const SCORE_THRESHOLD = 70;
const MAX_AUTO = 2;

function statusLineFor(root) {
  try {
    const cfg = readConfig(root) || {};
    return formatStatusLine(computeProgress(root, cfg));
  } catch {
    return "prompt-refiner  0%  (0/0 · unknown)";
  }
}

function safeLog(root, event) {
  try {
    return logEvent(root, event);
  } catch {
    return { runId: event.runId, at: new Date().toISOString(), ...event, log_error: true };
  }
}

/**
 * Initial phase: ingest → read context → refine (with auto-fix loop).
 */
function runInitialPhase({ root, text, channel, source }) {
  const phases = [];

  const ingested = ingestPrompt({ text, channel, source });
  phases.push({ step: "ingest", ok: ingested.ok, error: ingested.error || null });
  if (!ingested.ok) {
    return {
      ok: false,
      status: "ingest_error",
      message: ingested.message || "Could not read the text.",
      error: ingested.error,
      phases,
      prompt: null,
      context: null,
      refine: null,
      scored: null,
      trail: [],
    };
  }

  let context;
  try {
    context = readPromptContext(root, {
      channel: ingested.prompt.channel,
      source: ingested.prompt.source,
    });
    phases.push({
      step: "context",
      ok: true,
      fallback: Boolean(context.fallback),
      notes: context.notes || [],
    });
  } catch (err) {
    context = {
      ok: true,
      fallback: true,
      channel: ingested.prompt.channel,
      source: ingested.prompt.source,
      progress_pct: 0,
      open_goals: [],
      recent_status: [],
      notes: ["context_exception"],
      detail: String(err?.message || err).slice(0, 120),
    };
    phases.push({ step: "context", ok: true, fallback: true, error: context.detail });
  }

  let refine;
  let scored;
  const trail = [];
  let attempts = 0;
  let lastGood = null;

  try {
    refine = refineText(ingested.prompt.text, { context });
    refine.original = ingested.prompt.text;
    scored = scoreRefined(refine);
    lastGood = { refine, scored };
    phases.push({
      step: "refine",
      ok: true,
      fallback: Boolean(refine.fallback),
      score: scored.score,
    });
  } catch (err) {
    refine = {
      original: ingested.prompt.text,
      refined: ingested.prompt.text,
      notes: ["initial_refine_exception"],
      tokens_before: Math.ceil(ingested.prompt.text.length / 4),
      tokens_after: Math.ceil(ingested.prompt.text.length / 4),
      fallback: true,
    };
    scored = scoreRefined(refine);
    lastGood = { refine, scored };
    phases.push({
      step: "refine",
      ok: true,
      fallback: true,
      error: String(err?.message || err).slice(0, 120),
      score: scored.score,
    });
  }

  while (scored.score < SCORE_THRESHOLD && attempts < MAX_AUTO) {
    attempts += 1;
    try {
      const fix = autoFix({
        original: refine.original,
        refined: refine.refined,
        failed: scored.failed,
      });
      if (!fix.changed) {
        trail.push({ attempt: attempts, applied: [], stopped: "no_change" });
        break;
      }
      trail.push({ attempt: attempts, applied: fix.applied, error: fix.error || null });

      const next = refineText(fix.text, { context });
      next.original = ingested.prompt.text;
      const nextScore = scoreRefined(next);

      // No progress → stop and keep last good result.
      if (nextScore.score <= scored.score && next.refined === refine.refined) {
        trail[trail.length - 1].stopped = "no_progress";
        break;
      }

      refine = next;
      scored = nextScore;
      lastGood = { refine, scored };
    } catch (err) {
      trail.push({
        attempt: attempts,
        applied: [],
        error: String(err?.message || err).slice(0, 120),
        stopped: "loop_error_fallback",
      });
      if (lastGood) {
        refine = lastGood.refine;
        scored = lastGood.scored;
      }
      break;
    }
  }

  phases.push({
    step: "refine_loop",
    ok: true,
    attempts,
    trail_length: trail.length,
    score: scored.score,
  });

  return {
    ok: true,
    status: "initial_ok",
    message: null,
    error: null,
    phases,
    prompt: ingested.prompt,
    context,
    refine,
    scored,
    trail,
  };
}

/**
 * Full ADK Prompt Refiner run for CLI and local surfaces.
 */
export async function runPromptRefinerPrompt({
  root,
  text,
  channel = "web",
  source = "cli",
  surface = "cli",
  sendToModel = true,
  interactive = false,
  onNeedsJudgment,
}) {
  const runId = randomUUID();

  let initial;
  try {
    initial = runInitialPhase({ root, text, channel, source });
  } catch (err) {
    safeLog(root, {
      runId,
      surface,
      status: "pipeline_error",
      detail: String(err?.message || err).slice(0, 200),
    });
    return {
      runId,
      status: "pipeline_error",
      message: "The check stopped early. Please try again.",
      score: { score: 0, reduction_pct: 0, tokens_before: 0, tokens_after: 0, failed: [] },
      statusLine: statusLineFor(root),
      phases: [{ step: "pipeline", ok: false }],
    };
  }

  if (!initial.ok) {
    safeLog(root, {
      runId,
      surface,
      status: initial.status,
      error: initial.error,
      phases: initial.phases,
    });
    return {
      runId,
      status: initial.status,
      message: initial.message,
      error: initial.error,
      score: { score: 0, reduction_pct: 0, tokens_before: 0, tokens_after: 0, failed: [] },
      statusLine: statusLineFor(root),
      phases: initial.phases,
    };
  }

  let { refine, scored, trail, context, prompt, phases } = initial;
  let humanApproved = false;

  if (scored.score < SCORE_THRESHOLD) {
    if (interactive && typeof onNeedsJudgment === "function") {
      try {
        const judgment = await onNeedsJudgment({
          prompt: refine.refined,
          score: scored,
          reason: "needs_judgment",
        });

        // Support structured { action, text } and legacy string returns.
        let action = "approve";
        let nextText = refine.refined;
        if (judgment == null) {
          action = "abort";
        } else if (typeof judgment === "string") {
          nextText = judgment;
        } else if (typeof judgment === "object") {
          action = judgment.action === "abort" ? "abort" : "approve";
          if (typeof judgment.text === "string" && judgment.text.trim()) {
            nextText = judgment.text.trim();
          }
        }

        if (action === "abort") {
          phases.push({ step: "human_edit", ok: true, action: "abort" });
          safeLog(root, {
            runId,
            surface,
            status: "aborted",
            score: scored.score,
            phases,
          });
          return {
            runId,
            status: "aborted",
            refined: refine.refined,
            score: scored,
            context,
            phases,
            auto_fixes: trail,
            statusLine: statusLineFor(root),
            message: "Stopped at your request.",
          };
        }

        if (nextText !== refine.refined) {
          refine = refineText(nextText, { context });
          refine.original = prompt.text;
          scored = scoreRefined(refine);
        }
        humanApproved = true;
        phases.push({
          step: "human_edit",
          ok: true,
          action: "approve",
          score: scored.score,
        });
      } catch (err) {
        phases.push({
          step: "human_edit",
          ok: false,
          error: String(err?.message || err).slice(0, 120),
        });
      }
    }

    // Explicit human approval may continue even when clarity stays below threshold.
    if (scored.score < SCORE_THRESHOLD && !humanApproved) {
      safeLog(root, {
        runId,
        surface,
        status: "needs_judgment",
        score: scored.score,
        reduction_pct: scored.reduction_pct,
        phases,
      });
      return {
        runId,
        status: "needs_judgment",
        refined: refine.refined,
        score: scored,
        context,
        phases,
        auto_fixes: trail,
        statusLine: statusLineFor(root),
        message: "This text still needs your edit or approval before send.",
      };
    }
  }

  let pre;
  try {
    pre = runPreChecklist({
      text: refine.refined,
      channel: prompt.channel,
      source: prompt.source,
    });
  } catch (err) {
    safeLog(root, {
      runId,
      surface,
      status: "guard_error",
      detail: String(err?.message || err).slice(0, 200),
    });
    return {
      runId,
      status: "guard_error",
      refined: refine.refined,
      score: scored,
      phases,
      message: "Safety check failed to run.",
      statusLine: statusLineFor(root),
    };
  }

  if (!pre.ok) {
    safeLog(root, {
      runId,
      surface,
      status: "blocked_guard",
      detail: pre.errors,
      score: scored.score,
      phases,
    });
    return {
      runId,
      status: "blocked_guard",
      refined: refine.refined,
      score: scored,
      errors: pre.errors,
      phases,
      statusLine: statusLineFor(root),
    };
  }

  let adk;
  let workerReq;
  try {
    adk = refinePrompt({
      text: refine.refined,
      channel: pre.channel,
      source: pre.source,
    });
    workerReq = buildWorkerRequest({ refined: adk });
    assertHardWall(workerReq, refine.refined);
  } catch (err) {
    safeLog(root, {
      runId,
      surface,
      status: "prepare_error",
      detail: String(err?.message || err).slice(0, 200),
      phases,
    });
    return {
      runId,
      status: "prepare_error",
      refined: refine.refined,
      score: scored,
      phases,
      message: "Could not prepare the cleaned text for send.",
      statusLine: statusLineFor(root),
    };
  }

  let worker = null;
  let post = null;
  let decision = null;
  if (sendToModel) {
    try {
      worker = await invokeWorker(workerReq);
    } catch (err) {
      worker = {
        status: "error",
        output: "",
        steps: [{ type: "observe", content: String(err?.message || "worker_error").slice(0, 120) }],
        token_estimate: 0,
      };
      phases.push({ step: "send", ok: false, fallback: true });
    }

    try {
      post = runPostChecklist({
        refinedPrompt: adk.refined_prompt,
        workerResult: worker,
        preFlags: pre.flags,
      });
      decision = supervise({
        score: post.score,
        attempts: 1,
        maxAttempts: 1,
        failed: post.failed,
        checks: post.checks,
      });
    } catch (err) {
      decision = { decision: "abort", reason: "post_check_error" };
      phases.push({
        step: "post_check",
        ok: false,
        error: String(err?.message || err).slice(0, 120),
      });
    }
  }

  const status =
    !sendToModel
      ? "ready"
      : decision?.decision === "accept"
        ? "sent"
        : "rejected_after_model";

  safeLog(root, {
    runId,
    surface,
    status,
    score: scored.score,
    reduction_pct: scored.reduction_pct,
    tokens_before: scored.tokens_before,
    tokens_after: scored.tokens_after,
    auto_fixes: trail,
    worker_status: worker?.status,
    post_score: post?.score,
    phases,
    context_fallback: Boolean(context?.fallback),
  });

  return {
    runId,
    status,
    refined: adk?.sanitized_text ?? refine.refined,
    score: scored,
    auto_fixes: trail,
    context,
    phases,
    adk,
    worker,
    post,
    decision,
    statusLine: statusLineFor(root),
  };
}
