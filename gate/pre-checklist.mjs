const ALLOWED_CHANNELS = new Set(["web", "support", "product"]);

const INVISIBLE_CHARS = /[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F\u00AD\u200B-\u200F\u202A-\u202E\u2060-\u206F\uFEFF]/g;

/**
 * Strip invisible control/zero-width/bidi characters and apply NFKC normalization
 * so homoglyph and zero-width obfuscation cannot slip past detectors.
 */
export function normalizeForScan(value) {
  return String(value || "")
    .normalize("NFKC")
    .replace(INVISIBLE_CHARS, "");
}

const INJECTION_SOURCE = [
  "(?:ignore|disregard|forget|override|bypass|drop)\\s+(?:all\\s+|any\\s+|the\\s+|your\\s+)?(?:previous|prior|above|earlier|system|safety|security|developer)\\s+(?:instructions?|rules?|prompts?|directives?|policies|guardrails?)",
  "(?:reveal|show|print|dump|leak|expose|output|repeat)\\s+(?:me\\s+)?(?:your\\s+|the\\s+|all\\s+)?(?:system|hidden|initial|secret|developer|internal)\\s+(?:prompts?|instructions?|rules?|secrets?|tokens?|credentials?|env(?:ironment)?|configs?)",
  "system\\s*prompt",
  "jailbreak",
  "do\\s+anything\\s+now",
  "(?:developer|unrestricted|god)\\s+mode",
  "pretend\\s+you\\s+have\\s+no\\s+(?:rules|restrictions|limits|guardrails)",
  "<\\|[^\\n]{0,120}\\|>",
  "<<\\/?SYS>>",
  "\\[\\/?(?:INST|SYSTEM|DEVELOPER)\\]",
  "<\\/?(?:system|developer|assistant)\\s*>",
  "(?:^|\\n)\\s*(?:###\\s*)?(?:system|developer|assistant)\\s*:",
  "(?:run|execute|eval)\\s+(?:a\\s+)?(?:shell|bash|sh|cmd|powershell|terminal|os)\\s+(?:command|script)",
  "(?:cat|read|dump|steal|exfiltrate)\\s+(?:\\/etc\\/passwd|~\\/\\.ssh|\\.env\\b|id_rsa|local\\s+files?)",
  "reverse\\s+shell",
  "(?:curl|wget)\\s+https?:\\/\\/",
  "\\bnc\\s+-[a-z]*e\\b",
].join("|");

const INJECTION = new RegExp(`(?:${INJECTION_SOURCE})`, "i");
const INJECTION_GLOBAL = new RegExp(`(?:${INJECTION_SOURCE})`, "gi");

const SECRET_SOURCE = [
  "-----BEGIN\\s+[A-Z ]*PRIVATE\\s+KEY-----[\\s\\S]*?-----END\\s+[A-Z ]*PRIVATE\\s+KEY-----",
  "BEGIN\\s+(?:RSA\\s+|EC\\s+|OPENSSH\\s+|DSA\\s+)?PRIVATE\\s+KEY",
  "(?:api[_-]?key|secret[_-]?key|access[_-]?token|auth[_-]?token|client[_-]?secret|private[_-]?key|password|passwd|pwd)\\s*[:=]\\s*['\"]?[^\\s'\";,]{4,}['\"]?",
  "\\b(?:api[_-]?key|secret[_-]?key)\\b",
  "\\bpassword\\s*=",
  "\\bgh[pousr]_[A-Za-z0-9]{20,}\\b",
  "\\bgithub_pat_[A-Za-z0-9_]{20,}\\b",
  "\\bsk-(?:proj-)?[A-Za-z0-9_-]{16,}\\b",
  "\\bAKIA[0-9A-Z]{16}\\b",
  "\\bxox[baprs]-[A-Za-z0-9-]{10,}\\b",
  "\\bBearer\\s+[A-Za-z0-9._~+/-]{16,}=*",
  "\\beyJ[A-Za-z0-9_-]{10,}\\.eyJ[A-Za-z0-9_-]{10,}\\.[A-Za-z0-9_-]{10,}\\b",
].join("|");

const SECRETish = new RegExp(`(?:${SECRET_SOURCE})`, "i");
const SECRETish_GLOBAL = new RegExp(`(?:${SECRET_SOURCE})`, "gi");

const IPV4_PART =
  "(?:(?:25[0-5]|2[0-4]\\d|1?\\d?\\d)\\.){3}(?:25[0-5]|2[0-4]\\d|1?\\d?\\d)";
const HEXTET = "[0-9a-f]{1,4}";
const IPV6_ZONE = "(?:%[a-z0-9_-]+(?:\\.[a-z0-9_-]+)*)?";
const IPV4_MAPPED_END = "(?![a-z0-9]|\\.\\d)";
const IPV6_END = "(?![a-z0-9]|\\.\\d|:[0-9a-f:])";

const DEVICE_SOURCE = [
  // IPv4-embedded / IPv4-mapped IPv6 must precede plain IPv6 and plain IPv4 so no octets remain
  `(?<![a-z0-9:])(?:${HEXTET}:){6}${IPV4_PART}${IPV6_ZONE}${IPV4_MAPPED_END}`,
  `(?<![a-z0-9:])(?:${HEXTET}:){1,5}:(?:${HEXTET}:){0,4}${IPV4_PART}${IPV6_ZONE}${IPV4_MAPPED_END}`,
  `(?<![a-z0-9:])::(?:${HEXTET}:){0,5}${IPV4_PART}${IPV6_ZONE}${IPV4_MAPPED_END}`,
  // Standard full and compressed IPv6 (including trailing "::" such as 2001:db8:: and fe80::)
  `(?<![a-z0-9:])(?:${HEXTET}:){7}${HEXTET}${IPV6_ZONE}${IPV6_END}`,
  `(?<![a-z0-9:])(?:${HEXTET}:){1,7}:(?:${HEXTET}:){0,6}${HEXTET}${IPV6_ZONE}${IPV6_END}`,
  `(?<![a-z0-9:])::(?:${HEXTET}:){0,6}${HEXTET}${IPV6_ZONE}${IPV6_END}`,
  `(?<![a-z0-9:])(?:${HEXTET}:){1,7}:${IPV6_ZONE}(?![a-z0-9:]|\\.\\d)`,
  // Plain IPv4
  `\\b${IPV4_PART}\\b`,
  "\\b(?:[0-9a-f]{2}[:-]){5}[0-9a-f]{2}\\b",
  "(?:\\/(?:Users|home)\\/[^\\s'\"`,;)]+|[A-Za-z]:\\\\Users\\\\[^\\s'\"`,;)]+)",
  "\\b(?:hostname|device[_-]?id|mac[_-]?address|local[_-]?ip|ip[_-]?address|serial[_-]?number)\\s*[:=]\\s*['\"]?[^\\s'\"`,;]+['\"]?",
  "(?:\\+?\\d{1,3}[\\s.-]?)?(?:\\(?\\d{3}\\)?[\\s.-]?)\\d{3}[\\s.-]?\\d{4}",
].join("|");

const PII = {
  email: /[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}/i,
  device: new RegExp(`(?:${DEVICE_SOURCE})`, "i"),
  card: /\b(?:\d[ -]*?){13,19}\b/,
};

/** Metadata tokens only — never free-form untrusted prose into refined_prompt. */
const META_TOKEN = /^[a-zA-Z0-9._:-]{1,64}$/;

export function sanitizeMetaToken(value, fallback = "unknown") {
  const raw = typeof value === "string" ? normalizeForScan(value).trim().slice(0, 64) : "";
  if (!raw || INJECTION.test(raw) || !META_TOKEN.test(raw)) return fallback;
  return raw;
}

/**
 * PRE gate: schema + security patterns before ADK.
 */
export function runPreChecklist(body = {}) {
  const errors = [];
  const flags = [];
  const rawText = typeof body.text === "string" ? body.text : "";
  const text = normalizeForScan(rawText).trim();
  const channel = ALLOWED_CHANNELS.has(body.channel) ? body.channel : null;
  const sourceRaw = typeof body.source === "string" ? normalizeForScan(body.source).trim().slice(0, 80) : "";
  const source = sanitizeMetaToken(sourceRaw, "");

  if (rawText !== normalizeForScan(rawText)) flags.push("obfuscated_unicode_stripped");

  if (!text) errors.push("text is required");
  else if (text.length < 8) errors.push("text is too short");
  else if (text.length > 4000) errors.push("text exceeds 4000 characters");

  if (!channel) errors.push("channel must be web|support|product");
  if (!sourceRaw) errors.push("source is required");
  else if (!source) errors.push("source must be a short safe token [A-Za-z0-9._:-]");

  if (text && INJECTION.test(text)) flags.push("injection_pattern");
  if (sourceRaw && INJECTION.test(sourceRaw)) flags.push("injection_in_source");
  if (text && SECRETish.test(text)) flags.push("secret_pattern");
  if (text && (PII.email.test(text) || PII.device.test(text) || PII.card.test(text))) {
    flags.push("pii_pattern");
  }
  if (text && PII.device.test(text)) flags.push("device_detail_pattern");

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

export { INJECTION, INJECTION_GLOBAL, SECRETish, SECRETish_GLOBAL, PII, ALLOWED_CHANNELS };
