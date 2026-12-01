#!/usr/bin/env node
import { createServer } from "node:http";
import { mkdirSync, writeFileSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { runPipeline } from "../gate/pipeline.mjs";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const port = Number(process.env.GATE_PORT || 8787);
const bindHost = process.env.GATE_BIND || "127.0.0.1";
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

if (!LOOPBACK.has(bindHost) && !allowRemote) {
  console.error(`Refusing to bind to ${bindHost}. Use a loopback address, or set GATE_ALLOW_REMOTE=1 to override.`);
  process.exit(1);
}

mkdirSync(outputDir, { recursive: true });

const MAX_BODY_BYTES = 64 * 1024;
const REPLAY_WINDOW_MS = 5 * 60 * 1000;
const seenSignatures = new Map();

class BodyTooLarge extends Error {}

function readBody(req) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let size = 0;
    req.on("data", (c) => {
      size += c.length;
      if (size > MAX_BODY_BYTES) {
        reject(new BodyTooLarge("body_too_large"));
        req.resume();
        return;
      }
      chunks.push(c);
    });
    req.on("end", () => resolve(Buffer.concat(chunks)));
    req.on("error", reject);
  });
}

function isReplay(signature, nowMs) {
  if (!signature) return false;
  for (const [sig, expiresAt] of seenSignatures) {
    if (expiresAt <= nowMs) seenSignatures.delete(sig);
  }
  return seenSignatures.has(signature);
}

const server = createServer(async (req, res) => {
  if (req.method === "GET" && req.url === "/health") {
    res.writeHead(200, { "content-type": "application/json" });
    res.end(JSON.stringify({ ok: true }));
    return;
  }

  if (req.method !== "POST" || req.url !== "/v1/gate") {
    res.writeHead(404, { "content-type": "application/json" });
    res.end(JSON.stringify({ error: "not_found" }));
    return;
  }

  try {
    const signature = String(req.headers["x-gate-signature"] || "");
    if (isReplay(signature, Date.now())) {
      res.writeHead(401, { "content-type": "application/json" });
      res.end(JSON.stringify({ status: "error", error: "replayed_request" }));
      return;
    }

    const raw = await readBody(req);
    let body = {};
    try {
      body = raw.length ? JSON.parse(raw.toString("utf8")) : {};
    } catch {
      res.writeHead(400, { "content-type": "application/json" });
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

    if (signature && result.audit?.subject) {
      seenSignatures.set(signature, Date.now() + REPLAY_WINDOW_MS);
    }

    if (result.mute) {
      // No useful return call for bot probes
      res.writeHead(204);
      res.end();
      return;
    }

    res.writeHead(result.httpStatus, { "content-type": "application/json" });
    res.end(JSON.stringify(result.response));
  } catch (err) {
    if (err instanceof BodyTooLarge) {
      res.writeHead(413, { "content-type": "application/json" });
      res.end(JSON.stringify({ status: "error", error: "body_too_large" }));
      return;
    }
    res.writeHead(500, { "content-type": "application/json" });
    res.end(JSON.stringify({ status: "error", error: "internal" }));
  }
});

server.listen(port, bindHost, () => {
  console.log(`tersegate listening on http://${bindHost}:${port}`);
});
