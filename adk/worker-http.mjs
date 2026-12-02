/**
 * Allowlisted HTTP worker adapter (SSRF-hardened).
 * Default allowlist: loopback only. Worker must return JSON:
 * { status: "ok"|"needs_repair"|"error", output: string, token_estimate?: number, steps?: [] }
 */

import { runReactStub } from "./react-worker-stub.mjs";

const DEFAULT_ALLOWLIST = new Set(["127.0.0.1", "localhost", "::1"]);
const ALWAYS_BLOCKED_HOSTS = new Set([
  "*",
  "0.0.0.0",
  "::",
  "169.254.169.254",
  "fd00:ec2::254",
  "metadata.google.internal",
  "metadata.goog",
]);

function normalizeHost(host) {
  return String(host || "")
    .trim()
    .replace(/^\[|\]$/g, "")
    .toLowerCase();
}

export function parseAllowlist(value) {
  if (!value) return new Set(DEFAULT_ALLOWLIST);
  const raw =
    value instanceof Set
      ? [...value]
      : Array.isArray(value)
        ? value.map(String)
        : String(value)
            .split(",")
            .map((s) => s.trim())
            .filter(Boolean);
  const cleaned = raw.map(normalizeHost).filter((h) => h && !ALWAYS_BLOCKED_HOSTS.has(h));
  return new Set(cleaned.length ? cleaned : DEFAULT_ALLOWLIST);
}

export function assertWorkerUrlAllowed(urlString, allowlist = DEFAULT_ALLOWLIST) {
  let url;
  try {
    url = new URL(urlString);
  } catch {
    throw new Error("worker_url_invalid");
  }
  if (url.protocol !== "http:" && url.protocol !== "https:") {
    throw new Error("worker_url_protocol");
  }
  // Block obvious SSRF pivots: userinfo, non-default weird hosts
  if (url.username || url.password) {
    throw new Error("worker_url_userinfo_forbidden");
  }
  const host = normalizeHost(url.hostname);
  if (!host || ALWAYS_BLOCKED_HOSTS.has(host)) {
    throw new Error(`worker_url_blocked_host:${host || "empty"}`);
  }
  const normalizedAllow = [...allowlist].map(normalizeHost);
  if (!normalizedAllow.includes(host)) {
    throw new Error(`worker_url_not_allowlisted:${host}`);
  }
  return url;
}

/**
 * @param {object} workerRequest - from buildWorkerRequest
 * @param {object} opts
 * @param {string} [opts.workerUrl] - if omitted, uses local ReAct stub
 * @param {Set<string>|string|string[]} [opts.allowlist]
 * @param {number} [opts.timeoutMs]
 * @param {typeof fetch} [opts.fetchImpl]
 */
export async function invokeWorker(workerRequest, opts = {}) {
  const { workerUrl, allowlist, timeoutMs = 30_000, fetchImpl = fetch } = opts;
  if (!workerUrl) {
    return runReactStub(workerRequest);
  }

  const url = assertWorkerUrlAllowed(workerUrl, parseAllowlist(allowlist));
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    const res = await fetchImpl(url.toString(), {
      method: "POST",
      headers: { "content-type": "application/json", accept: "application/json" },
      body: JSON.stringify(workerRequest),
      redirect: "error",
      signal: ctrl.signal,
    });
    if (!res.ok) {
      return {
        status: "error",
        output: "",
        steps: [{ type: "observe", content: `http_${res.status}` }],
        token_estimate: Math.ceil(JSON.stringify(workerRequest).length / 4),
      };
    }
    const data = await res.json();
    const obj = data && typeof data === "object" ? data : {};
    return {
      status: ["ok", "needs_repair", "error"].includes(obj.status) ? obj.status : "error",
      output: typeof obj.output === "string" ? obj.output : "",
      steps: Array.isArray(obj.steps) ? obj.steps : [],
      token_estimate:
        typeof obj.token_estimate === "number"
          ? obj.token_estimate
          : Math.ceil(JSON.stringify(workerRequest).length / 4),
    };
  } catch (err) {
    return {
      status: "error",
      output: "",
      steps: [{ type: "observe", content: String(err?.message || "worker_error").slice(0, 120) }],
      token_estimate: Math.ceil(JSON.stringify(workerRequest).length / 4),
    };
  } finally {
    clearTimeout(timer);
  }
}
