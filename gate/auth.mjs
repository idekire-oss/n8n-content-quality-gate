/**
 * Binary auth verification. Auth wins over bot heuristics.
 * Supports shared Bearer and HMAC-SHA256 request signatures.
 */

import { createHmac, timingSafeEqual } from "node:crypto";

export function extractBearer(headers = {}, bodyAuth) {
  const h = headers.authorization || headers.Authorization || "";
  const m = String(h).match(/^Bearer\s+(.+)$/i);
  if (m) return m[1].trim();
  if (bodyAuth && typeof bodyAuth.token === "string") return bodyAuth.token.trim();
  return "";
}

export function extractHmacHeaders(headers = {}) {
  return {
    timestamp: String(headers["x-gate-timestamp"] || headers["X-Gate-Timestamp"] || "").trim(),
    signature: String(headers["x-gate-signature"] || headers["X-Gate-Signature"] || "").trim(),
  };
}

function safeEqualHex(a, b) {
  try {
    const ba = Buffer.from(String(a), "hex");
    const bb = Buffer.from(String(b), "hex");
    if (ba.length === 0 || ba.length !== bb.length) return false;
    return timingSafeEqual(ba, bb);
  } catch {
    return false;
  }
}

function safeEqualString(a, b) {
  const ba = Buffer.from(String(a));
  const bb = Buffer.from(String(b));
  if (ba.length === 0 || ba.length !== bb.length) return false;
  return timingSafeEqual(ba, bb);
}

/**
 * Canonical HMAC payload: `${timestamp}.${rawBody}`
 */
export function signRequest({ secret, timestamp, rawBody }) {
  const ts = String(timestamp);
  const body = typeof rawBody === "string" ? rawBody : Buffer.from(rawBody || "").toString("utf8");
  return createHmac("sha256", String(secret))
    .update(`${ts}.${body}`)
    .digest("hex");
}

/**
 * @param {object} opts
 * @param {string} opts.token - presented bearer token
 * @param {string} opts.expectedToken - configured shared secret
 * @returns {{ authenticated: boolean, subject: string | null, reason: string | null, method?: string }}
 */
export function verifyAuth({ token, expectedToken }) {
  const expected = String(expectedToken || "");
  if (!expected) {
    return { authenticated: false, subject: null, reason: "auth_not_configured" };
  }
  const presented = String(token || "");
  if (!presented) {
    return { authenticated: false, subject: null, reason: "missing_credentials" };
  }
  if (!safeEqualString(presented, expected)) {
    return { authenticated: false, subject: null, reason: "invalid_credentials" };
  }
  return { authenticated: true, subject: "bearer-user", reason: null, method: "bearer" };
}

export function verifyHmac({
  secret,
  timestamp,
  signature,
  rawBody,
  maxSkewSec = 300,
  nowMs = Date.now(),
}) {
  const expected = String(secret || "");
  if (!expected) {
    return { authenticated: false, subject: null, reason: "auth_not_configured" };
  }
  if (!timestamp || !signature) {
    return { authenticated: false, subject: null, reason: "missing_hmac" };
  }
  if (!/^\d{10,13}$/.test(String(timestamp))) {
    return { authenticated: false, subject: null, reason: "invalid_hmac_timestamp" };
  }
  const tsMs = String(timestamp).length <= 10 ? Number(timestamp) * 1000 : Number(timestamp);
  if (!Number.isFinite(tsMs) || Math.abs(nowMs - tsMs) > maxSkewSec * 1000) {
    return { authenticated: false, subject: null, reason: "hmac_timestamp_skew" };
  }
  const expectedSig = signRequest({ secret: expected, timestamp, rawBody });
  if (!safeEqualHex(signature, expectedSig)) {
    return { authenticated: false, subject: null, reason: "invalid_hmac_signature" };
  }
  return { authenticated: true, subject: "hmac-client", reason: null, method: "hmac" };
}

/**
 * Authenticate a request.
 * @param {"bearer"|"hmac"|"either"} [opts.authMode] default "either"
 */
export function authenticateRequest({
  headers = {},
  body = {},
  rawBody = "",
  expectedToken,
  authMode = "either",
  maxSkewSec = 300,
  nowMs = Date.now(),
}) {
  const mode = authMode || "either";
  const bearer = extractBearer(headers, body.auth);
  const { timestamp, signature } = extractHmacHeaders(headers);
  const hasHmac = Boolean(timestamp || signature);

  if (mode === "hmac" || (mode === "either" && hasHmac)) {
    return verifyHmac({
      secret: expectedToken,
      timestamp,
      signature,
      rawBody,
      maxSkewSec,
      nowMs,
    });
  }

  if (mode === "bearer" || mode === "either") {
    return verifyAuth({ token: bearer, expectedToken });
  }

  return { authenticated: false, subject: null, reason: "auth_mode_unsupported" };
}
