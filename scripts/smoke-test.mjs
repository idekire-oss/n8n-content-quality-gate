import { readFileSync, mkdirSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const ollamaUrl = process.env.OLLAMA_URL || "http://127.0.0.1:11434";
const model = process.env.OLLAMA_MODEL || "llama3.2";

const validateSystem = readFileSync(join(root, "prompts", "validate-system.txt"), "utf8");
const correctSystem = readFileSync(join(root, "prompts", "correct-system.txt"), "utf8");

function fill(template, map) {
  return template.replace(/\{\{([A-Z_]+)\}\}/g, (_, key) => map[key] ?? "");
}

async function chat(systemPrompt, userPrompt) {
  const res = await fetch(`${ollamaUrl}/api/chat`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      model,
      stream: false,
      format: "json",
      messages: [
        { role: "system", content: systemPrompt },
        { role: "user", content: userPrompt },
      ],
    }),
  });
  if (!res.ok) {
    throw new Error(`Ollama HTTP ${res.status}: ${await res.text()}`);
  }
  const data = await res.json();
  const raw = data.message?.content ?? "";
  const match = String(raw).match(/\{[\s\S]*\}/);
  if (!match) throw new Error(`Model did not return JSON: ${raw}`);
  return JSON.parse(match[0]);
}

function assert(cond, message) {
  if (!cond) throw new Error(message);
}

const validateUserTpl = readFileSync(join(root, "prompts", "validate-user.txt"), "utf8");
const correctUserTpl = readFileSync(join(root, "prompts", "correct-user.txt"), "utf8");

const messy = JSON.parse(readFileSync(join(root, "samples", "needs-correction.json"), "utf8"));
const clean = JSON.parse(readFileSync(join(root, "samples", "valid.json"), "utf8"));
const bad = JSON.parse(readFileSync(join(root, "samples", "invalid-payload.json"), "utf8"));

assert(!bad.text, "invalid-payload sample must omit text");

console.log(`Using ${model} at ${ollamaUrl}`);

const messyValidation = await chat(
  validateSystem,
  fill(validateUserTpl, { CHANNEL: messy.channel, SOURCE: messy.source, TEXT: messy.text }),
);
console.log("needs-correction validation:", messyValidation);
assert(messyValidation.needs_correction === true, "messy sample should need correction");
assert(messyValidation.severity !== "high", "typos must not be classified as high severity");

const messyCorrection = await chat(
  correctSystem,
  fill(correctUserTpl, {
    SEVERITY: messyValidation.severity,
    ISSUES: (messyValidation.issues || []).join("; "),
    TEXT: messy.text,
  }),
);
console.log("needs-correction output:", messyCorrection);
assert(
  typeof messyCorrection.corrected_text === "string" && messyCorrection.corrected_text.length > 8,
  "correction should return usable text",
);

const cleanValidation = await chat(
  validateSystem,
  fill(validateUserTpl, { CHANNEL: clean.channel, SOURCE: clean.source, TEXT: clean.text }),
);
console.log("valid validation:", cleanValidation);
assert(cleanValidation.severity !== "high", "clean sample should not be high severity");

const outDir = join(root, "data", "processed");
mkdirSync(outDir, { recursive: true });
const audit = {
  runId: `smoke-${Date.now()}`,
  model,
  messy: { input: messy, validation: messyValidation, correction: messyCorrection },
  valid: { input: clean, validation: cleanValidation },
};
const outFile = join(outDir, `${audit.runId}.json`);
writeFileSync(outFile, JSON.stringify(audit, null, 2));
console.log("Wrote", outFile);
console.log("SMOKE TEST PASSED");
