import { estimateTokens } from "./refine.mjs";

export const CLARITY_THRESHOLD = 70;

export const CLARITY_WEIGHTS = {
  non_empty: 30,
  has_verb_or_ask: 25,
  not_too_short: 25,
  reduced_or_equal: 20,
};

export const TASK_VERB_RE =
  /\b(?:please|write|summarize|draft|explain|list|fix|create|help|how|what|why|review|audit|check|analyze|compare|refactor|update|generate|translate|test|build|debug|convert|describe|outline|rewrite|edit|shorten|format|verify)\b/i;

/**
 * Local clarity score (0–100).
 */
export function scoreRefined({ original, refined }) {
  try {
    const before = estimateTokens(original);
    const after = estimateTokens(refined);
    const saved = Math.max(0, before - after);
    const reductionPct = before === 0 ? 0 : Math.round((100 * saved) / before);

    const checks = {
      non_empty: String(refined || "").trim().length >= 8,
      has_verb_or_ask: TASK_VERB_RE.test(String(refined || "")),
      not_too_short: String(refined || "").trim().length >= 12,
      reduced_or_equal: after <= before,
    };

    let passed = 0;
    let total = 0;
    for (const [k, w] of Object.entries(CLARITY_WEIGHTS)) {
      total += w;
      if (checks[k]) passed += w;
    }
    const score = Math.round((100 * passed) / total);

    return {
      score,
      pass: score >= CLARITY_THRESHOLD,
      threshold: CLARITY_THRESHOLD,
      weights: CLARITY_WEIGHTS,
      checks,
      tokens_before: before,
      tokens_after: after,
      reduction_pct: reductionPct,
      failed: Object.entries(checks)
        .filter(([, ok]) => !ok)
        .map(([k]) => k),
      error: null,
    };
  } catch (err) {
    return {
      score: 0,
      pass: false,
      threshold: CLARITY_THRESHOLD,
      weights: CLARITY_WEIGHTS,
      checks: {},
      tokens_before: estimateTokens(original),
      tokens_after: estimateTokens(refined),
      reduction_pct: 0,
      failed: ["score_error"],
      error: String(err?.message || err).slice(0, 120),
    };
  }
}
