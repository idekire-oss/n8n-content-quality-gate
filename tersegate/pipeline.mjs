import { refineText } from "./refine.mjs";
import { scoreRefined } from "./score.mjs";
import { autoFix } from "./autofix.mjs";
import { runPreChecklist } from "../gate/pre-checklist.mjs";
import { refinePrompt, buildWorkerRequest, assertHardWall } from "../adk/sandbox.mjs";
import { invokeWorker } from "../adk/worker-http.mjs";
import { supervise } from "../gate/supervisor.mjs";
import { runPostChecklist } from "../gate/post-checklist.mjs";
import { logEvent } from "./db/workspace.mjs";
import { computeProgress, formatStatusLine } from "./goals.mjs";
import { readConfig } from "./db/workspace.mjs";
import { randomUUID } from "node:crypto";

const SCORE_THRESHOLD = 70; // local clarity gate before safety/model

/**
 * Tersegate every-prompt flow (CLI/ADK surface).
 */
export async function runTersegatePrompt({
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
  let current = String(text || "");
  let refine = refineText(current);
  let scored = scoreRefined(refine);
  let attempts = 0;
  const maxAuto = 2;
  const trail = [];

  while (scored.score < SCORE_THRESHOLD && attempts < maxAuto) {
    attempts += 1;
    const fix = autoFix({
      original: refine.original,
      refined: refine.refined,
      failed: scored.failed,
    });
    if (!fix.changed) break;
    trail.push({ attempt: attempts, applied: fix.applied });
    refine = refineText(fix.text);
    // Keep original for token accounting baseline
    refine.original = String(text || "");
    scored = scoreRefined(refine);
  }

  if (scored.score < SCORE_THRESHOLD) {
    if (interactive && typeof onNeedsJudgment === "function") {
      const edited = await onNeedsJudgment({
        prompt: refine.refined,
        score: scored,
        reason: "needs_judgment",
      });
      if (edited && edited !== refine.refined) {
        refine = refineText(edited);
        refine.original = String(text || "");
        scored = scoreRefined(refine);
      }
    } else {
      const cfg = readConfig(root) || {};
      const progress = computeProgress(root, cfg);
      const event = logEvent(root, {
        runId,
        surface,
        status: "needs_judgment",
        score: scored.score,
        reduction_pct: scored.reduction_pct,
      });
      return {
        runId: event.runId,
        status: "needs_judgment",
        refined: refine.refined,
        score: scored,
        statusLine: formatStatusLine(progress),
        message: "Prompt needs your edit/approval before send.",
      };
    }
  }

  // Guard (safety) — reuse PRE checklist patterns on the refined text
  const pre = runPreChecklist({
    text: refine.refined,
    channel,
    source,
  });
  if (!pre.ok) {
    const cfg = readConfig(root) || {};
    const progress = computeProgress(root, cfg);
    logEvent(root, {
      runId,
      surface,
      status: "blocked_guard",
      detail: pre.errors,
      score: scored.score,
    });
    return {
      runId,
      status: "blocked_guard",
      refined: refine.refined,
      score: scored,
      errors: pre.errors,
      statusLine: formatStatusLine(progress),
    };
  }

  // Hard wall + optional model send
  const adk = refinePrompt({
    text: refine.refined,
    channel: pre.channel,
    source: pre.source,
  });
  const workerReq = buildWorkerRequest({ refined: adk });
  assertHardWall(workerReq, refine.refined);

  let worker = null;
  let post = null;
  let decision = null;
  if (sendToModel) {
    worker = await invokeWorker(workerReq);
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
  }

  const status =
    !sendToModel
      ? "ready"
      : decision?.decision === "accept"
        ? "sent"
        : "rejected_after_model";

  const cfg = readConfig(root) || {};
  const progress = computeProgress(root, cfg);
  logEvent(root, {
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
  });

  return {
    runId,
    status,
    refined: refine.refined,
    score: scored,
    auto_fixes: trail,
    adk,
    worker,
    post,
    decision,
    statusLine: formatStatusLine(progress),
  };
}
