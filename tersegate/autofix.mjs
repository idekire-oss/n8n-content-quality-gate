/**
 * Simple local fixes when clarity checks fail.
 */

export function autoFix({ original, refined, failed = [] }) {
  try {
    let text = refined || original || "";
    const applied = [];

    if (failed.includes("non_empty") || failed.includes("not_too_short")) {
      if (String(original || "").trim().length >= 8) {
        text = String(original).trim();
        applied.push("restore_original_length");
      }
    }

    if (failed.includes("has_verb_or_ask")) {
      if (!/\b(?:please|write|summarize|draft|explain|list|fix|create|help)\b/i.test(text)) {
        text = `Please help with this request: ${text}`.trim();
        applied.push("prepend_task_verb");
      }
    }

    text = text.replace(/\s{2,}/g, " ").trim();

    if (!text && String(original || "").trim()) {
      text = String(original).trim();
      applied.push("autofix_fallback_original");
    }

    return { text, applied, changed: applied.length > 0, error: null };
  } catch (err) {
    const text = String(refined || original || "").trim();
    return {
      text,
      applied: ["autofix_error_fallback"],
      changed: false,
      error: String(err?.message || err).slice(0, 120),
    };
  }
}
