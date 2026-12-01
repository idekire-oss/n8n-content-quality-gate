/**
 * Deterministic refine: trim fluff without model tokens.
 */

const FILLER =
  /\b(?:please\s+be\s+detailed|as\s+an?\s+ai|in\s+your\s+response|make\s+sure\s+to|I\s+want\s+you\s+to)\b/gi;

const REPEAT_SPACE = /\s{2,}/g;

export function refineText(raw) {
  const original = String(raw || "");
  let text = original.trim();
  const notes = [];

  const beforeFiller = text;
  text = text.replace(FILLER, "").replace(REPEAT_SPACE, " ").trim();
  if (text !== beforeFiller) notes.push("removed_filler");

  // Collapse duplicate consecutive sentences (simple).
  const sentences = text.split(/(?<=[.!?])\s+/).filter(Boolean);
  const deduped = [];
  for (const s of sentences) {
    if (deduped.length && deduped[deduped.length - 1].toLowerCase() === s.toLowerCase()) {
      notes.push("removed_duplicate_sentence");
      continue;
    }
    deduped.push(s);
  }
  text = deduped.join(" ").trim();

  if (!text && original.trim()) {
    text = original.trim();
    notes.push("refine_fallback_original");
  }

  return {
    original,
    refined: text,
    notes,
    tokens_before: estimateTokens(original),
    tokens_after: estimateTokens(text),
  };
}

export function estimateTokens(s) {
  return Math.ceil(String(s || "").length / 4);
}
