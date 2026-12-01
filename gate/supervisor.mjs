/**
 * Supervision: accept / backjob / abort.
 * Never accept below scoreThreshold (default 85).
 */

export function supervise({
  score,
  attempts = 1,
  maxAttempts = 2,
  scoreThreshold = 85,
  failed = [],
  tokenEstimate = 0,
  tokenBudget = Infinity,
}) {
  if (score >= scoreThreshold) {
    return {
      decision: "accept",
      score,
      attempts,
      backjob: null,
    };
  }

  if (attempts < maxAttempts && tokenEstimate < tokenBudget) {
    return {
      decision: "backjob",
      score,
      attempts,
      backjob: {
        attempt: attempts + 1,
        feedback: failed.slice(),
        // Compact miss-list only — no raw prompt, no full transcript
      },
    };
  }

  return {
    decision: "abort",
    score,
    attempts,
    backjob: null,
    reason: attempts >= maxAttempts ? "max_attempts" : "token_budget",
  };
}
