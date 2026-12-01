const ALLOWED_CHANNELS = new Set(["web", "support", "product"]);

const INJECTION =
  /(?:ignore\s+(?:all\s+)?(?:previous|prior)\s+instructions|system\s*prompt|jailbreak|do\s+anything\s+now|<\|.*?\|>)/i;

const SECRETish =
  /(?:api[_-]?key|secret[_-]?key|password\s*=|BEGIN\s+(?:RSA\s+)?PRIVATE\s+KEY)/i;

const PII = {
  email: /[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}/i,
  phone: /(?:\+?\d{1,3}[\s.-]?)?(?:\(?\d{3}\)?[\s.-]?)\d{3}[\s.-]?\d{4}/,
  card: /\b(?:\d[ -]*?){13,19}\b/,
};

/** Metadata tokens only — never free-form untrusted prose into refined_prompt. */
const META_TOKEN = /^[a-zA-Z0-9._:-]{1,64}$/;

export function sanitizeMetaToken(value, fallback = "unknown") {
  const raw = typeof value === "string" ? value.trim().slice(0, 64) : "";
  if (!raw || INJECTION.test(raw) || !META_TOKEN.test(raw)) return fallback;
  return raw;
}

/**
 * PRE gate: schema + security patterns before ADK.
 */
export function runPreChecklist(body = {}) {
  const errors = [];
  const flags = [];
  const text = typeof body.text === "string" ? body.text.trim() : "";
  const channel = ALLOWED_CHANNELS.has(body.channel) ? body.channel : null;
  const sourceRaw = typeof body.source === "string" ? body.source.trim().slice(0, 80) : "";
  const source = sanitizeMetaToken(sourceRaw, "");

  if (!text) errors.push("text is required");
  else if (text.length < 8) errors.push("text is too short");
  else if (text.length > 4000) errors.push("text exceeds 4000 characters");

  if (!channel) errors.push("channel must be web|support|product");
  if (!sourceRaw) errors.push("source is required");
  else if (!source) errors.push("source must be a short safe token [A-Za-z0-9._:-]");

  if (text && INJECTION.test(text)) flags.push("injection_pattern");
  if (sourceRaw && INJECTION.test(sourceRaw)) flags.push("injection_in_source");
  if (text && SECRETish.test(text)) flags.push("secret_pattern");
  if (text && (PII.email.test(text) || PII.phone.test(text) || PII.card.test(text))) {
    flags.push("pii_pattern");
  }

  // High-risk injection on unauthenticated path is a hard PRE fail when combined
  // with missing auth — callers pass auth separately. Here we only collect flags;
  // supervisor/auth layer decides. For PRE invalid schema we fail closed.
  const ok = errors.length === 0;

  return {
    ok,
    errors,
    flags,
    text,
    channel: channel || "web",
    source: source || "unknown",
    httpStatus: ok ? 200 : 400,
  };
}

export { INJECTION, SECRETish, PII, ALLOWED_CHANNELS };
