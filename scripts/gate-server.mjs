#!/usr/bin/env node
import { createServer } from "node:http";
import { lookup } from "node:dns/promises";
import { mkdirSync, writeFileSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { runPipeline } from "../gate/pipeline.mjs";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const port = Number(process.env.GATE_PORT || 8787);
const bindHost = process.env.GATE_BIND || "localhost";
const normalizedBindHost = bindHost.trim().replace(/^\[|\]$/g, "").toLowerCase();
const allowRemote = process.env.GATE_ALLOW_REMOTE === "1";
const LOOPBACK = new Set(["127.0.0.1", "localhost", "::1"]);
const expectedToken = process.env.GATE_AUTH_TOKEN || "";
const authMode = process.env.GATE_AUTH_MODE || "either";
const outputDir = process.env.GATE_OUTPUT_DIR || join(root, "data", "processed");
const scoreThreshold = Number(process.env.GATE_SCORE_THRESHOLD || 85);
const maxAttempts = Number(process.env.GATE_MAX_ATTEMPTS || 2);

if (!expectedToken.trim()) {
  console.error("Set GATE_AUTH_TOKEN before starting the local server.");
  process.exit(1);
}

if (!LOOPBACK.has(normalizedBindHost) && !allowRemote) {
  console.error(`Refusing to bind to ${bindHost}. Use a loopback address, or set GATE_ALLOW_REMOTE=1 to override.`);
  process.exit(1);
}

mkdirSync(outputDir, { recursive: true });

const MAX_BODY_BYTES = 64 * 1024;
const REPLAY_WINDOW_MS = 5 * 60 * 1000;
const MAX_SEEN_SIGNATURES = 10_000;
const seenSignatures = new Map();

const SECURITY_HEADERS = {
  "content-type": "application/json",
  "x-content-type-options": "nosniff",
  "cache-control": "no-store",
  "referrer-policy": "no-referrer",
};

class BodyTooLarge extends Error {}

function readBody(req) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let size = 0;
    let settled = false;
    req.on("data", (c) => {
      if (settled) return;
      size += c.length;
      if (size > MAX_BODY_BYTES) {
        settled = true;
        reject(new BodyTooLarge("body_too_large"));
        req.pause();
        return;
      }
      chunks.push(c);
    });
    req.on("end", () => {
      if (settled) return;
      settled = true;
      resolve(Buffer.concat(chunks));
    });
    req.on("error", (err) => {
      if (settled) return;
      settled = true;
      reject(err);
    });
  });
}

function pruneReplays(nowMs) {
  for (const [sig, expiresAt] of seenSignatures) {
    if (expiresAt <= nowMs) seenSignatures.delete(sig);
  }
}

function isReplay(signature, nowMs) {
  if (!signature) return false;
  pruneReplays(nowMs);
  return seenSignatures.has(signature);
}

function recordSignature(signature, nowMs) {
  if (!signature) return;
  pruneReplays(nowMs);
  while (seenSignatures.size >= MAX_SEEN_SIGNATURES) {
    const oldest = seenSignatures.keys().next().value;
    if (oldest === undefined) break;
    seenSignatures.delete(oldest);
  }
  seenSignatures.set(signature, nowMs + REPLAY_WINDOW_MS);
}

async function handleRequest(req, res) {
  if (req.method === "GET" && req.url === "/health") {
    res.writeHead(200, SECURITY_HEADERS);
    res.end(JSON.stringify({ ok: true }));
    return;
  }

  if (req.method !== "POST" || req.url !== "/v1/gate") {
    res.writeHead(404, SECURITY_HEADERS);
    res.end(JSON.stringify({ error: "not_found" }));
    return;
  }

  try {
    const signature = String(req.headers["x-gate-signature"] || "");
    if (isReplay(signature, Date.now())) {
      res.writeHead(401, SECURITY_HEADERS);
      res.end(JSON.stringify({ status: "error", error: "replayed_request" }));
      return;
    }

    const raw = await readBody(req);
    let body = {};
    try {
      body = raw.length ? JSON.parse(raw.toString("utf8")) : {};
    } catch {
      res.writeHead(400, SECURITY_HEADERS);
      res.end(JSON.stringify({ status: "error", error: "invalid_json" }));
      return;
    }

    const result = await runPipeline({
      body,
      headers: req.headers,
      expectedToken,
      authMode,
      rawBody: raw.toString("utf8"),
      maxAttempts,
      scoreThreshold,
      bodyBytes: raw.length,
      workerUrl: process.env.GATE_WORKER_URL || undefined,
      workerAllowlist: process.env.GATE_WORKER_ALLOWLIST || undefined,
    });

    try {
      writeFileSync(
        join(outputDir, `${result.runId}.json`),
        JSON.stringify(result.audit, null, 2),
      );
    } catch {
      // continue — client still gets a response
    }

    const authenticatedSubject = result.audit?.subject || result.audit?.auth?.subject;
    if (signature && authenticatedSubject) {
      recordSignature(signature, Date.now());
    }

    if (result.mute) {
      // No useful return call for bot probes
      res.writeHead(204, { "cache-control": "no-store" });
      res.end();
      return;
    }

    res.writeHead(result.httpStatus, SECURITY_HEADERS);
    res.end(JSON.stringify(result.response));
  } catch (err) {
    if (err instanceof BodyTooLarge) {
      res.writeHead(413, SECURITY_HEADERS);
      res.end(JSON.stringify({ status: "error", error: "body_too_large" }));
      return;
    }
    res.writeHead(500, SECURITY_HEADERS);
    res.end(JSON.stringify({ status: "error", error: "internal" }));
  }
}

function listenOn(host) {
  return new Promise((resolve, reject) => {
    const srv = createServer(handleRequest);
    srv.headersTimeout = 10_000;
    srv.requestTimeout = 30_000;
    srv.once("error", reject);
    srv.listen(port, host, () => {
      srv.removeListener("error", reject);
      resolve(srv);
    });
  });
}

async function resolveBindTargets() {
  if (normalizedBindHost !== "localhost") {
    return [normalizedBindHost];
  }
  try {
    const entries = await lookup("localhost", { all: true });
    const addrs = [...new Set(entries.map((e) => e.address).filter((a) => LOOPBACK.has(a)))];
    if (addrs.length) return addrs;
  } catch {
    // fall back to localhost
  }
  return ["localhost"];
}

const targets = await resolveBindTargets();
const bound = [];
let firstErr = null;
for (const target of targets) {
  try {
    await listenOn(target);
    bound.push(target);
  } catch (err) {
    if (!firstErr) firstErr = err;
  }
}

if (!bound.length) {
  console.error("Failed to start ADK Prompt Refiner server:", firstErr?.message || firstErr);
  process.exit(1);
}

const displayHost = normalizedBindHost.includes(":") ? `[${normalizedBindHost}]` : normalizedBindHost;
console.log(`ADK Prompt Refiner listening on http://${displayHost}:${port}`);
