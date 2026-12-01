import { estimateTokens } from "./refine.mjs";

/**
 * Local clarity/token score (0–100). No model tokens.
 */
export function scoreRefined({ original, refined }) {
  const before = estimateTokens(original);
  const after = estimateTokens(refined);
  const saved = Math.max(0, before - after);
  const reductionPct = before === 0 ? 0 : Math.round((100 * saved) / before);

  const checks = {
    non_empty: refined.trim().length >= 8,
    has_verb_or_ask: /\b(?:please|write|summarize|draft|explain|list|fix|create|help|how|what|why)\b/i.test(
      refined,
    ),
    not_too_short: refined.trim().length >= 12,
    reduced_or_equal: after <= before,
  };

  const weights = {
    non_empty: 30,
    has_verb_or_ask: 25,
    not_too_short: 25,
    reduced_or_equal: 20,
  };

  let passed = 0;
  let total = 0;
  for (const [k, w] of Object.entries(weights)) {
    total += w;
    if (checks[k]) passed += w;
  }
  const score = Math.round((100 * passed) / total);

  return {
    score,
    checks,
    tokens_before: before,
    tokens_after: after,
    reduction_pct: reductionPct,
    failed: Object.entries(checks)
      .filter(([, ok]) => !ok)
      .map(([k]) => k),
  };
}
