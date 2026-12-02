import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = dirname(fileURLToPath(import.meta.url));

function node(partial) {
  return {
    id: partial.id,
    name: partial.name,
    type: partial.type,
    typeVersion: partial.typeVersion,
    position: partial.position,
    ...("webhookId" in partial ? { webhookId: partial.webhookId } : {}),
    ...("onError" in partial ? { onError: partial.onError } : {}),
    parameters: partial.parameters,
  };
}

const workflow = {
  name: "ADK Prompt Refiner",
  nodes: [
    node({
      id: "sticky-start",
      name: "Sticky Note",
      type: "n8n-nodes-base.stickyNote",
      typeVersion: 1,
      position: [-240, 40],
      parameters: {
        content:
          "## ADK Prompt Refiner\nChecks text before it is sent.\n\nPOST `/webhook/secure-prompt-gate`\nNeeds a sign-in header.\nLocal server: `http://<GATE_HOST>:<GATE_PORT>/v1/gate`\nUI listens on loopback only.\nSet `GATE_AUTH_TOKEN` in the environment.",
        height: 280,
        width: 320,
        color: 5,
      },
    }),
    node({
      id: "webhook-in",
      name: "Webhook",
      type: "n8n-nodes-base.webhook",
      typeVersion: 2,
      position: [40, 280],
      webhookId: "secure-prompt-gate",
      parameters: {
        httpMethod: "POST",
        path: "secure-prompt-gate",
        responseMode: "responseNode",
        options: {
          rawBody: true,
        },
      },
    }),
    node({
      id: "require-auth",
      name: "Require Sign-In",
      type: "n8n-nodes-base.code",
      typeVersion: 2,
      position: [240, 280],
      parameters: {
        jsCode: `function deny() {
  return [{ json: { mute: true, httpStatus: 204, response: null, allow: false } }];
}

try {
  let crypto;
  try {
    crypto = require('crypto');
  } catch {
    return deny();
  }

  const item = $input.first().json;
  const headers = item.headers || {};
  const authHeader = String(headers.authorization || headers.Authorization || '');
  const gateTimestamp = String(headers['x-gate-timestamp'] || headers['X-Gate-Timestamp'] || '');
  const gateSignature = String(headers['x-gate-signature'] || headers['X-Gate-Signature'] || '');

  let expected = '';
  try {
    expected = String($env.GATE_AUTH_TOKEN || '');
  } catch {
    return deny();
  }
  if (!expected) return deny();

  function timingSafeEqualString(a, b) {
    const ab = Buffer.from(String(a));
    const bb = Buffer.from(String(b));
    if (ab.length !== bb.length) return false;
    return crypto.timingSafeEqual(ab, bb);
  }

  function timingSafeEqualHex(a, b) {
    try {
      const ab = Buffer.from(String(a), 'hex');
      const bb = Buffer.from(String(b), 'hex');
      if (ab.length === 0 || ab.length !== bb.length) return false;
      return crypto.timingSafeEqual(ab, bb);
    } catch {
      return false;
    }
  }

  function rawBodyFrom(item) {
    if (typeof item.rawBody === 'string') return item.rawBody;
    if (item.rawBody && Buffer.isBuffer(item.rawBody)) return item.rawBody.toString('utf8');
    if (typeof item.body === 'string') return item.body;
    if (item.body && typeof item.body === 'object') return JSON.stringify(item.body);
    return '';
  }

  const rawBody = rawBodyFrom(item);
  if (Buffer.byteLength(rawBody, 'utf8') > 65536) return deny();

  let allowed = false;
  const hasHmac = Boolean(gateTimestamp || gateSignature);
  if (hasHmac) {
    if (gateTimestamp && gateSignature && /^\\d{10,13}$/.test(gateTimestamp)) {
      const tsMs = gateTimestamp.length <= 10 ? Number(gateTimestamp) * 1000 : Number(gateTimestamp);
      if (Number.isFinite(tsMs) && Math.abs(Date.now() - tsMs) <= 300000) {
        const expectedSig = crypto
          .createHmac('sha256', expected)
          .update(gateTimestamp + '.' + rawBody)
          .digest('hex');
        if (timingSafeEqualHex(gateSignature, expectedSig)) {
          try {
            const store = $getWorkflowStaticData('global');
            const seen = store.seenSignatures || (store.seenSignatures = {});
            const now = Date.now();
            for (const k of Object.keys(seen)) {
              if (seen[k] <= now) delete seen[k];
            }
            if (seen[gateSignature]) return deny();
            const keys = Object.keys(seen);
            if (keys.length >= 2000) delete seen[keys[0]];
            seen[gateSignature] = now + 300000;
          } catch {
            // Static data unavailable; downstream gate server still checks replays.
          }
          allowed = true;
        }
      }
    }
  } else if (/^Bearer\\s+/i.test(authHeader)) {
    const presented = authHeader.replace(/^Bearer\\s+/i, '').trim();
    allowed = timingSafeEqualString(presented, expected);
  }

  if (!allowed) return deny();
  return [{ json: { ...item, allow: true } }];
} catch {
  return deny();
}`,
      },
    }),
    node({
      id: "if-signed-in",
      name: "Signed In?",
      type: "n8n-nodes-base.if",
      typeVersion: 2.2,
      position: [440, 280],
      parameters: {
        conditions: {
          options: { caseSensitive: true, leftValue: "", typeValidation: "strict", version: 2 },
          conditions: [
            {
              id: "cond-allow",
              leftValue: "={{ $json.allow }}",
              rightValue: true,
              operator: { type: "boolean", operation: "true", singleValue: true },
            },
          ],
          combinator: "and",
        },
        options: {},
      },
    }),
    node({
      id: "config",
      name: "Config",
      type: "n8n-nodes-base.set",
      typeVersion: 3.4,
      position: [640, 400],
      parameters: {
        assignments: {
          assignments: [
            {
              id: "cfg-gate",
              name: "gateUrl",
              value:
                "={{ 'http://' + ((($env.GATE_HOST || 'localhost').includes(':') && !($env.GATE_HOST || '').startsWith('[')) ? '[' + $env.GATE_HOST + ']' : ($env.GATE_HOST || 'localhost')) + ':' + ($env.GATE_PORT || '8787') + '/v1/gate' }}",
              type: "string",
            },
            {
              id: "cfg-out",
              name: "outputDir",
              value: "./data/processed",
              type: "string",
            },
          ],
        },
        includeOtherFields: true,
        options: {},
      },
    }),
    node({
      id: "prepare",
      name: "Prepare Gate Call",
      type: "n8n-nodes-base.code",
      typeVersion: 2,
      position: [840, 400],
      parameters: {
        jsCode: `const item = $input.first().json;
const body = item.body && typeof item.body === 'object' ? item.body : item;
const headers = item.headers || {};
const authHeader = headers.authorization || headers.Authorization || '';
// Forward inbound UA so WAF/bot-mute can see the real client (never overwrite with n8n UA).
const userAgent = headers['user-agent'] || headers['User-Agent'] || '';
const gateTimestamp = headers['x-gate-timestamp'] || headers['X-Gate-Timestamp'] || '';
const gateSignature = headers['x-gate-signature'] || headers['X-Gate-Signature'] || '';
// Prefer exact inbound raw bytes for HMAC; fall back only when rawBody unavailable.
let rawBody = '';
if (typeof item.rawBody === 'string') rawBody = item.rawBody;
else if (item.rawBody && Buffer.isBuffer(item.rawBody)) rawBody = item.rawBody.toString('utf8');
else if (typeof item.body === 'string') rawBody = item.body;
else rawBody = JSON.stringify(body);
return [{
  json: {
    rawBody,
    authHeader,
    userAgent,
    gateTimestamp,
    gateSignature,
    gateUrl: $('Config').first().json.gateUrl,
  },
}];`,
      },
    }),
    node({
      id: "call-gate",
      name: "Call Secure Gate",
      type: "n8n-nodes-base.httpRequest",
      typeVersion: 4.2,
      position: [1040, 400],
      onError: "continueErrorOutput",
      parameters: {
        method: "POST",
        url: "={{ $json.gateUrl }}",
        sendHeaders: true,
        headerParameters: {
          parameters: [
            { name: "Authorization", value: "={{ $json.authHeader }}" },
            { name: "Content-Type", value: "application/json" },
            { name: "User-Agent", value: "={{ $json.userAgent }}" },
            { name: "X-Gate-Timestamp", value: "={{ $json.gateTimestamp }}" },
            { name: "X-Gate-Signature", value: "={{ $json.gateSignature }}" },
          ],
        },
        sendBody: true,
        contentType: "raw",
        rawContentType: "application/json",
        body: "={{ $json.rawBody }}",
        options: {
          timeout: 60000,
          response: { response: { fullResponse: true, neverError: true } },
        },
      },
    }),
    node({
      id: "normalize",
      name: "Normalize Gate Response",
      type: "n8n-nodes-base.code",
      typeVersion: 2,
      position: [1240, 400],
      parameters: {
        jsCode: `const item = $input.first().json;
const statusCode = Number(item.statusCode || item.status || 500);
let body = item.body;
if (typeof body === 'string') {
  try { body = JSON.parse(body); } catch { body = { status: 'error', error: 'invalid_upstream' }; }
}
if (statusCode === 204 || body === undefined || body === null || body === '') {
  return [{ json: { mute: true, httpStatus: 204, response: null } }];
}
return [{ json: { mute: false, httpStatus: statusCode, response: body } }];`,
      },
    }),
    node({
      id: "if-mute",
      name: "Bot Mute?",
      type: "n8n-nodes-base.if",
      typeVersion: 2.2,
      position: [1440, 400],
      parameters: {
        conditions: {
          options: { caseSensitive: true, leftValue: "", typeValidation: "strict", version: 2 },
          conditions: [
            {
              id: "cond-mute",
              leftValue: "={{ $json.mute }}",
              rightValue: true,
              operator: { type: "boolean", operation: "true", singleValue: true },
            },
          ],
          combinator: "and",
        },
        options: {},
      },
    }),
    node({
      id: "respond-mute",
      name: "Respond Mute",
      type: "n8n-nodes-base.respondToWebhook",
      typeVersion: 1.1,
      position: [640, 120],
      parameters: {
        respondWith: "text",
        responseBody: "",
        options: { responseCode: 204 },
      },
    }),
    node({
      id: "respond-out",
      name: "Respond Gate Result",
      type: "n8n-nodes-base.respondToWebhook",
      typeVersion: 1.1,
      position: [1680, 520],
      parameters: {
        respondWith: "json",
        responseBody: "={{ $json.response === null ? '{}' : JSON.stringify($json.response) }}",
        options: {
          responseCode: "={{ $json.httpStatus }}",
        },
      },
    }),
    node({
      id: "gate-error",
      name: "Handle Gate Transport Error",
      type: "n8n-nodes-base.code",
      typeVersion: 2,
      position: [1240, 560],
      parameters: {
        jsCode: `return [{
  json: {
    mute: false,
    httpStatus: 502,
    response: { status: 'error', error: 'gate_unavailable' },
  },
}];`,
      },
    }),
  ],
  connections: {
    Webhook: { main: [[{ node: "Require Sign-In", type: "main", index: 0 }]] },
    "Require Sign-In": { main: [[{ node: "Signed In?", type: "main", index: 0 }]] },
    "Signed In?": {
      main: [
        [{ node: "Config", type: "main", index: 0 }],
        [{ node: "Respond Mute", type: "main", index: 0 }],
      ],
    },
    Config: { main: [[{ node: "Prepare Gate Call", type: "main", index: 0 }]] },
    "Prepare Gate Call": { main: [[{ node: "Call Secure Gate", type: "main", index: 0 }]] },
    "Call Secure Gate": {
      main: [
        [{ node: "Normalize Gate Response", type: "main", index: 0 }],
        [{ node: "Handle Gate Transport Error", type: "main", index: 0 }],
      ],
    },
    "Normalize Gate Response": { main: [[{ node: "Bot Mute?", type: "main", index: 0 }]] },
    "Handle Gate Transport Error": {
      main: [[{ node: "Respond Gate Result", type: "main", index: 0 }]],
    },
    "Bot Mute?": {
      main: [
        [{ node: "Respond Mute", type: "main", index: 0 }],
        [{ node: "Respond Gate Result", type: "main", index: 0 }],
      ],
    },
  },
  pinData: {},
  active: false,
  settings: {
    executionOrder: "v1",
  },
  meta: {
    templateCredsSetupCompleted: true,
  },
  tags: [],
};

const outDir = join(root, "..", "workflow");
mkdirSync(outDir, { recursive: true });
const out = join(outDir, "secure-prompt-gate.json");
writeFileSync(out, JSON.stringify(workflow, null, 2));
console.log("Wrote", out);
