/**
 * Binary auth verification. Auth wins over bot heuristics.
 * Missing/invalid credentials => unauthenticated (fail closed at edge).
 */

export function extractBearer(headers = {}, bodyAuth) {
  const h = headers.authorization || headers.Authorization || "";
  const m = String(h).match(/^Bearer\s+(.+)$/i);
  if (m) return m[1].trim();
  if (bodyAuth && typeof bodyAuth.token === "string") return bodyAuth.token.trim();
  return "";
}

/**
 * @param {object} opts
 * @param {string} opts.token - presented token
 * @param {string} opts.expectedToken - configured shared secret
 * @returns {{ authenticated: boolean, subject: string | null, reason: string | null }}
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
  if (presented !== expected) {
    return { authenticated: false, subject: null, reason: "invalid_credentials" };
  }
  return { authenticated: true, subject: "bearer-user", reason: null };
}
