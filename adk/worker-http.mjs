/**
 * Allowlisted HTTP worker adapter (SSRF-hardened).
 * Default allowlist: loopback only. Worker must return JSON:
 * { status: "ok"|"needs_repair"|"error", output: string, token_estimate?: number, steps?: [] }
 */

import { runReactStub } from "./react-worker-stub.mjs";

const DEFAULT_ALLOWLIST = new Set(["127.0.0.1", "localhost", "::1"]);

export function parseAllowlist(value) {
  if (!value) return new Set(DEFAULT_ALLOWLIST);
  if (value instanceof Set) return value;
  if (Array.isArray(value)) return new Set(value.map(String));
  return new Set(
    String(value)
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean),
  );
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
  const host = url.hostname.toLowerCase();
  if (![...allowlist].some((h) => h.toLowerCase() === host)) {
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
    return {
      status: ["ok", "needs_repair", "error"].includes(data.status) ? data.status : "error",
      output: typeof data.output === "string" ? data.output : "",
      steps: Array.isArray(data.steps) ? data.steps : [],
      token_estimate:
        typeof data.token_estimate === "number"
          ? data.token_estimate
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
