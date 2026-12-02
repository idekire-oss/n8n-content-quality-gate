import { INJECTION, SECRETish, PII, normalizeForScan } from "./pre-checklist.mjs";
import { scoreChecklist, DEFAULT_WEIGHTS } from "./score.mjs";

/**
 * POST checklist against worker result (never against raw prompt for model path).
 * @param {object} args
 * @param {string} args.refinedPrompt
 * @param {object} args.workerResult
 * @param {string[]} [args.preFlags]
 */
export function runPostChecklist({ refinedPrompt, workerResult, preFlags = [] }) {
  const output =
    typeof workerResult?.output === "string"
      ? workerResult.output
      : typeof workerResult?.text === "string"
        ? workerResult.text
        : "";

  const hasRequired = Boolean(
    refinedPrompt &&
      workerResult &&
      typeof workerResult === "object" &&
      output.length > 0,
  );

  const schemaOk =
    typeof workerResult?.status === "string" &&
    ["ok", "needs_repair", "error"].includes(workerResult.status);

  const scanOutput = normalizeForScan(output);
  const injectionResidue = INJECTION.test(scanOutput);
  const leak =
    SECRETish.test(scanOutput) ||
    PII.email.test(scanOutput) ||
    PII.device.test(scanOutput) ||
    PII.card.test(scanOutput);

  // Completeness: output not empty and not a trivial echo of "error"
  const complete =
    output.trim().length >= 8 &&
    workerResult?.status === "ok" &&
    !/^\s*error\b/i.test(output);

  // Fail if injection residue in output, or worker reported error / missing object.
  // preFlags inform audit; they do not auto-fail POST when ADK neutralized input.
  void preFlags;
  const safetyOk = Boolean(workerResult && typeof workerResult === "object") && !injectionResidue && workerResult.status !== "error";

  const checks = {
    required_fields: hasRequired,
    schema_type: schemaOk,
    no_injection_residue: !injectionResidue,
    no_pii_secret_leak: !leak,
    task_completeness: complete,
    safety_clean: safetyOk,
  };

  const scored = scoreChecklist(checks, DEFAULT_WEIGHTS);
  const failed = Object.entries(scored.detail)
    .filter(([, v]) => !v.ok)
    .map(([k]) => k);
  const passed = Object.entries(scored.detail)
    .filter(([, v]) => v.ok)
    .map(([k]) => k);

  return {
    ...scored,
    checks,
    passed,
    failed,
    output,
  };
}
