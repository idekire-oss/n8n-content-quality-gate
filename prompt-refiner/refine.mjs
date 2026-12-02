/**
 * Refine: shorten text while keeping the request clear.
 */

import { contextFocusLine } from "./context.mjs";

const FILLER =
  /\b(?:please\s+be\s+detailed|as\s+an?\s+ai|in\s+your\s+response|make\s+sure\s+to|I\s+want\s+you\s+to|kindly\s+note\s+that|to\s+be\s+honest)\b/gi;

const REPEAT_SPACE = /\s{2,}/g;
const HEDGE = /\b(?:basically|actually|literally|just|really|very)\b/gi;

export function estimateTokens(s) {
  return Math.ceil(String(s || "").length / 4);
}

/**
 * Clean punctuation left behind by removed words, then capitalize sentence starts.
 */
function tidyPunctuation(text) {
  let out = text
    .replace(/\s+([,.;:!?])/g, "$1")
    .replace(/([.!?])\s*[,;:]+/g, "$1")
    .replace(/^[,.;:\-\s]+/, "")
    .replace(/([,;:])\s*(?=[,.;:]|$)/g, "")
    .replace(/,\s*,+/g, ",")
    .replace(REPEAT_SPACE, " ")
    .trim();
  out = out.replace(/(^|[.!?]\s+)([a-z])/g, (_, p, c) => p + c.toUpperCase());
  return out;
}

function collapseDuplicates(text, notes) {
  const sentences = text.split(/(?<=[.!?])\s+/).filter(Boolean);
  const deduped = [];
  for (const s of sentences) {
    if (deduped.length && deduped[deduped.length - 1].toLowerCase() === s.toLowerCase()) {
      notes.push("removed_duplicate_sentence");
      continue;
    }
    deduped.push(s);
  }
  return deduped.join(" ").trim();
}

/**
 * @param {string} raw
 * @param {{ context?: object }} [opts]
 */
export function refineText(raw, opts = {}) {
  const original = String(raw || "");
  const notes = [];
  const focus = contextFocusLine(opts.context);
  if (focus) notes.push("context_focus_available");

  try {
    let text = original.trim();
    if (!text) {
      return {
        original,
        refined: "",
        notes: ["empty"],
        tokens_before: 0,
        tokens_after: 0,
        fallback: false,
        context_focus: focus || "",
      };
    }

    const beforeFiller = text;
    text = text.replace(FILLER, "").replace(HEDGE, "").replace(REPEAT_SPACE, " ").trim();
    if (text !== beforeFiller) notes.push("removed_filler");

    text = tidyPunctuation(text);
    text = collapseDuplicates(text, notes);
    text = tidyPunctuation(text);

    // Prefer shorter output. Context is recorded, not appended, so size does not grow.
    if (!text && original.trim()) {
      text = original.trim();
      notes.push("refine_fallback_original");
      return {
        original,
        refined: text,
        notes,
        tokens_before: estimateTokens(original),
        tokens_after: estimateTokens(text),
        fallback: true,
        context_focus: focus || "",
      };
    }

    return {
      original,
      refined: text,
      notes,
      tokens_before: estimateTokens(original),
      tokens_after: estimateTokens(text),
      fallback: false,
      context_focus: focus || "",
    };
  } catch (err) {
    const text = original.trim();
    return {
      original,
      refined: text,
      notes: ["refine_error_fallback", String(err?.message || err).slice(0, 80)],
      tokens_before: estimateTokens(original),
      tokens_after: estimateTokens(text),
      fallback: true,
      context_focus: focus || "",
    };
  }
}
