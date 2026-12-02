/** Default POST rubric weights (must sum to 100). */
export const DEFAULT_WEIGHTS = {
  required_fields: 20,
  schema_type: 15,
  no_injection_residue: 20,
  no_pii_secret_leak: 15,
  task_completeness: 20,
  safety_clean: 10,
};

/**
 * @param {Record<string, boolean>} checks - pass/fail per weight key
 * @param {Record<string, number>} [weights]
 */
export function scoreChecklist(checks, weights = DEFAULT_WEIGHTS) {
  let total = 0;
  let passed = 0;
  const detail = {};
  for (const [key, weight] of Object.entries(weights)) {
    total += weight;
    const ok = Boolean(checks[key]);
    detail[key] = { ok, weight };
    if (ok) passed += weight;
  }
  const score = total === 0 ? 0 : Math.round((100 * passed) / total);
  return { score, detail, totalWeight: total, passedWeight: passed };
}
