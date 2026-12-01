import { authenticateRequest } from "./auth.mjs";
import { evaluateWaf } from "./waf.mjs";
import { runPreChecklist } from "./pre-checklist.mjs";
import { runPostChecklist } from "./post-checklist.mjs";
import { supervise } from "./supervisor.mjs";
import { refinePrompt, buildWorkerRequest, assertHardWall } from "../adk/sandbox.mjs";
import { invokeWorker } from "../adk/worker-http.mjs";
import { randomUUID } from "node:crypto";

/**
 * Local end-to-end pipeline (same policy as n8n workflow).
 * Worker defaults to in-process ReAct stub; optional allowlisted HTTP worker.
 */
export async function runPipeline({
  body = {},
  headers = {},
  expectedToken,
  authMode = "either",
  rawBody,
  maxAttempts = 2,
  scoreThreshold = 85,
  bodyBytes,
  workerUrl,
  workerAllowlist,
  fetchImpl,
}) {
  const runId = randomUUID();
  const receivedAt = new Date().toISOString();
  const bodyStr =
    typeof rawBody === "string"
      ? rawBody
      : Buffer.isBuffer(rawBody)
        ? rawBody.toString("utf8")
        : JSON.stringify(body ?? {});
  const auth = authenticateRequest({
    headers,
    body,
    rawBody: bodyStr,
    expectedToken,
    authMode,
  });

  const waf = evaluateWaf({
    authenticated: auth.authenticated,
    headers,
    bodyBytes: bodyBytes ?? Buffer.byteLength(JSON.stringify(body)),
  });

  if (waf.mute) {
    return {
      runId,
      mute: true,
      httpStatus: 204,
      response: null,
      audit: { runId, receivedAt, mute: true, reasons: waf.reasons },
    };
  }

  if (!auth.authenticated) {
    return {
      runId,
      mute: false,
      httpStatus: 401,
      response: { status: "error", error: auth.reason, runId },
      audit: { runId, receivedAt, auth },
    };
  }

  if (!waf.allow) {
    return {
      runId,
      mute: false,
      httpStatus: 429,
      response: { status: "error", error: "blocked", detail: waf.reasons.join(","), runId },
      audit: { runId, receivedAt, auth, waf },
    };
  }

  const pre = runPreChecklist(body);
  if (!pre.ok) {
    return {
      runId,
      mute: false,
      httpStatus: 400,
      response: {
        status: "error",
        error: "invalid_payload",
        detail: pre.errors.join("; "),
        runId,
      },
      audit: { runId, receivedAt, auth, pre },
    };
  }

  let attempts = 0;
  let feedback = [];
  let lastPost = null;
  let lastDecision = null;
  let lastWorker = null;
  let lastRefined = null;
  let tokens = 0;
  const loopErrors = [];

  while (attempts < maxAttempts) {
    attempts += 1;
    try {
      const refined = refinePrompt({
        text: pre.text,
        channel: pre.channel,
        source: pre.source,
        feedback,
      });
      lastRefined = refined;
      const workerReq = buildWorkerRequest({ refined });
      assertHardWall(workerReq, pre.text);

      let worker;
      try {
        worker = await invokeWorker(workerReq, {
          workerUrl,
          allowlist: workerAllowlist,
          fetchImpl,
        });
      } catch (err) {
        worker = {
          status: "error",
          output: "",
          steps: [{ type: "observe", content: String(err?.message || "worker_error").slice(0, 120) }],
          token_estimate: 0,
        };
        loopErrors.push({ attempt: attempts, stage: "worker", error: worker.steps[0].content });
      }
      lastWorker = worker;
      tokens += worker.token_estimate || 0;

      const post = runPostChecklist({
        refinedPrompt: refined.refined_prompt,
        workerResult: worker,
        preFlags: pre.flags,
      });
      lastPost = post;

      const decision = supervise({
        score: post.score,
        attempts,
        maxAttempts,
        scoreThreshold,
        failed: post.failed,
        checks: post.checks,
        tokenEstimate: tokens,
      });
      lastDecision = decision;

      if (decision.decision === "accept") break;
      if (decision.decision === "backjob") {
        feedback = decision.backjob?.feedback || [];
        continue;
      }
      break;
    } catch (err) {
      loopErrors.push({
        attempt: attempts,
        stage: "loop",
        error: String(err?.message || err).slice(0, 160),
      });
      lastDecision = {
        decision: "abort",
        score: lastPost?.score ?? 0,
        attempts,
        backjob: null,
        reason: "loop_error",
      };
      // Retry once more only when attempts remain; otherwise abort.
      if (attempts >= maxAttempts) break;
      feedback = [...new Set([...(feedback || []), "loop_error"])];
    }
  }

  if (!lastDecision) {
    lastDecision = {
      decision: "abort",
      score: 0,
      attempts,
      backjob: null,
      reason: loopErrors.length ? "loop_error" : "no_decision",
    };
  }

  const accepted = lastDecision?.decision === "accept";
  const status = accepted ? "accepted" : lastDecision?.decision === "abort" ? "aborted" : "rejected";
  const httpStatus = accepted ? 200 : 422;

  const response = {
    status,
    score: lastPost?.score ?? 0,
    runId,
    attempts,
    result: { output: lastPost?.output || "" },
    checklist: { passed: lastPost?.passed || [], failed: lastPost?.failed || [] },
  };

  const audit = {
    runId,
    receivedAt,
    subject: auth.subject,
    channel: pre.channel,
    source: pre.source,
    pre_flags: pre.flags,
    refined_meta: {
      raw_hash: lastRefined?.raw_hash,
      policy_flags: lastRefined?.policy_flags,
      redactions: lastRefined?.redactions,
      sandbox: lastRefined?.sandbox,
    },
    score: lastPost?.score,
    attempts,
    decision: lastDecision?.decision,
    token_estimate: tokens,
    worker_status: lastWorker?.status,
    worker_mode: workerUrl ? "http" : "stub",
    loop_errors: loopErrors,
    // raw prompt intentionally omitted from model-bound fields; hash only
  };

  return { runId, mute: false, httpStatus, response, audit };
}
