#!/usr/bin/env node
import { resolve } from "node:path";
import { createInterface } from "node:readline/promises";
import { stdin as input, stdout as output } from "node:process";
import { ensureWorkspace, readConfig, writeConfig } from "./db/workspace.mjs";
import { ensureGoalsFile, computeProgress, formatStatusLine } from "./goals.mjs";
import { runTersegatePrompt } from "./pipeline.mjs";

function usage() {
  console.log(`Tersegate — check prompts before they hit the model

Usage:
  tersegate init [--goals ROADMAP.md|goals.yaml|github]
  tersegate status
  tersegate prompt "<text>" [--channel web|support|product] [--no-model]
  tersegate help
`);
}

async function cmdInit(root, args) {
  ensureWorkspace(root);
  let goalsSource = "ROADMAP.md";
  const idx = args.indexOf("--goals");
  if (idx >= 0 && args[idx + 1]) {
    const v = args[idx + 1];
    if (v === "goals.yaml" || v === "github" || v === "ROADMAP.md") goalsSource = v;
  }
  const goalsPath = ensureGoalsFile(root, goalsSource);
  const cfg = writeConfig(root, {
    version: 1,
    goalsSource,
    goalsPath,
    createdAt: new Date().toISOString(),
  });
  const progress = computeProgress(root, cfg);
  console.log("Harness ready.");
  console.log(`Goals: ${goalsPath}`);
  console.log(formatStatusLine(progress));
}

function cmdStatus(root) {
  const cfg = readConfig(root);
  if (!cfg) {
    console.error("Not initialized. Run: tersegate init");
    process.exitCode = 1;
    return;
  }
  console.log(formatStatusLine(computeProgress(root, cfg)));
}

async function cmdPrompt(root, args) {
  const cfg = readConfig(root);
  if (!cfg) {
    console.error("Not initialized. Run: tersegate init");
    process.exitCode = 1;
    return;
  }
  const noModel = args.includes("--no-model");
  let channel = "web";
  const cidx = args.indexOf("--channel");
  if (cidx >= 0 && args[cidx + 1]) channel = args[cidx + 1];

  const textArgs = args.filter(
    (a, i) =>
      !a.startsWith("--") &&
      args[i - 1] !== "--channel" &&
      args[i - 1] !== "--goals",
  );
  let text = textArgs.join(" ").trim();
  if (!text) {
    const rl = createInterface({ input, output });
    text = (await rl.question("Prompt> ")).trim();
    rl.close();
  }
  if (!text) {
    console.error("Empty prompt.");
    process.exitCode = 1;
    return;
  }

  const result = await runTersegatePrompt({
    root,
    text,
    channel,
    source: "cli",
    surface: "cli",
    sendToModel: !noModel,
    interactive: Boolean(process.stdin.isTTY),
    onNeedsJudgment: async ({ prompt, score }) => {
      console.log(`\nNeeds judgment (score ${score.score}). Current refined prompt:\n`);
      console.log(prompt);
      const rl = createInterface({ input, output });
      const edited = await rl.question("\nEdit (or Enter to keep / type 'abort'): ");
      rl.close();
      if (edited.trim().toLowerCase() === "abort") return prompt;
      return edited.trim() || prompt;
    },
  });

  console.log(result.statusLine);
  console.log(`status=${result.status} runId=${result.runId} clarity=${result.score.score} tokens ${result.score.tokens_before}→${result.score.tokens_after} (−${result.score.reduction_pct}%)`);
  if (result.refined) console.log(`refined: ${result.refined}`);
  if (result.message) console.log(result.message);
  if (result.errors) console.log(`guard: ${result.errors.join("; ")}`);
  if (result.worker?.output) console.log(`model: ${result.worker.output}`);
}

async function main(argv) {
  const root = resolve(process.cwd());
  const [cmd, ...args] = argv;
  if (!cmd || cmd === "help" || cmd === "--help" || cmd === "-h") {
    usage();
    return;
  }
  if (cmd === "init") return cmdInit(root, args);
  if (cmd === "status") return cmdStatus(root);
  if (cmd === "prompt") return cmdPrompt(root, args);
  console.error(`Unknown command: ${cmd}`);
  usage();
  process.exitCode = 1;
}

main(process.argv.slice(2));
