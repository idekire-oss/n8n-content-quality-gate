/**
 * Ingest: accept user text, normalize, reject empty or oversized input.
 */

const DEFAULT_MAX_CHARS = 20_000;

export function ingestPrompt({
  text,
  channel = "web",
  source = "cli",
  maxChars = DEFAULT_MAX_CHARS,
} = {}) {
  try {
    const raw = text == null ? "" : String(text);
    const normalized = raw.replace(/\r\n/g, "\n").trim();

    if (!normalized) {
      return {
        ok: false,
        error: "empty_prompt",
        message: "No text to check.",
        prompt: null,
      };
    }

    if (normalized.length > maxChars) {
      return {
        ok: false,
        error: "prompt_too_large",
        message: `Text is too long (max ${maxChars} characters).`,
        prompt: null,
      };
    }

    return {
      ok: true,
      error: null,
      message: null,
      prompt: {
        text: normalized,
        channel: String(channel || "web").trim() || "web",
        source: String(source || "cli").trim() || "cli",
        char_count: normalized.length,
        ingested_at: new Date().toISOString(),
      },
    };
  } catch (err) {
    return {
      ok: false,
      error: "ingest_failed",
      message: "Could not read the text.",
      detail: String(err?.message || err).slice(0, 200),
      prompt: null,
    };
  }
}
