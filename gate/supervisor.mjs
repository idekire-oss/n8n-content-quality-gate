/**
 * Supervision: accept / backjob / abort.
 * Never accept below scoreThreshold (default 85).
 * Security hard-gates must pass even when weighted score >= threshold.
 */

/** Checklist keys that block accept regardless of score. */
export const SECURITY_HARD_GATES = [
  "no_injection_residue",
  "no_pii_secret_leak",
  "safety_clean",
];

export function supervise({
  score,
  attempts = 1,
  maxAttempts = 2,
  scoreThreshold = 85,
  failed = [],
  checks = {},
  tokenEstimate = 0,
  tokenBudget = Infinity,
}) {
  const securityFails = SECURITY_HARD_GATES.filter((key) => {
    if (Object.prototype.hasOwnProperty.call(checks, key)) {
      return checks[key] === false;
    }
    return failed.includes(key);
  });

  const scoreOk = score >= scoreThreshold;
  const securityOk = securityFails.length === 0;

  if (scoreOk && securityOk) {
    return {
      decision: "accept",
      score,
      attempts,
      backjob: null,
    };
  }

  const feedback = [...new Set([...failed, ...securityFails])];

  if (attempts < maxAttempts && tokenEstimate < tokenBudget) {
    return {
      decision: "backjob",
      score,
      attempts,
      backjob: {
        attempt: attempts + 1,
        feedback,
        // Compact miss-list only — no raw prompt, no full transcript
      },
      reason: securityOk ? "score_below_threshold" : "security_hard_gate",
    };
  }

  return {
    decision: "abort",
    score,
    attempts,
    backjob: null,
    reason: !securityOk
      ? "security_hard_gate"
      : attempts >= maxAttempts
        ? "max_attempts"
        : "token_budget",
  };
}
