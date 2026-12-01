#!/usr/bin/env node
import { resolve } from "node:path";
import { createInterface } from "node:readline/promises";
import { stdin as input, stdout as output } from "node:process";
import { ensureWorkspace, readConfig, writeConfig } from "./db/workspace.mjs";
import { ensureGoalsFile, computeProgress, formatStatusLine } from "./goals.mjs";
import { runTersegatePrompt } from "./pipeline.mjs";

function usage() {
  console.log(`Tersegate — checks your AI prompts before they are sent

Commands:
  tersegate init [--goals ROADMAP.md|goals.yaml|github]
      One-time setup. Creates your local folder and progress list.

  tersegate status
      Shows your project progress as a percentage.

  tersegate prompt "<text>" [--channel web|support|product] [--no-model]
      Shortens, checks, and guards your prompt.
      Add --no-model to practice without calling an AI.

  tersegate help
      Shows this message.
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
  console.log("You're set up.");
  console.log(`Progress list: ${goalsPath}`);
  console.log(formatStatusLine(progress));
}

function cmdStatus(root) {
  const cfg = readConfig(root);
  if (!cfg) {
    console.error("Not set up yet. Run: tersegate init");
    process.exitCode = 1;
    return;
  }
  console.log(formatStatusLine(computeProgress(root, cfg)));
}

async function cmdPrompt(root, args) {
  const cfg = readConfig(root);
  if (!cfg) {
    console.error("Not set up yet. Run: tersegate init");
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
      console.log(`\nThis needs your decision (clarity score ${score.score}).\nShortened prompt:\n`);
      console.log(prompt);
      const rl = createInterface({ input, output });
      const edited = await rl.question(
        "\nPress Enter to keep it, type a new version, or type 'abort': ",
      );
      rl.close();
      if (edited.trim().toLowerCase() === "abort") return prompt;
      return edited.trim() || prompt;
    },
  });

  console.log(result.statusLine);
  const saved = result.score.reduction_pct;
  console.log(
    `Result: ${result.status} · clarity ${result.score.score}/100 · size ${result.score.tokens_before}→${result.score.tokens_after} (${saved}% smaller)`,
  );
  if (result.refined) console.log(`Ready text: ${result.refined}`);
  if (result.message) console.log(result.message);
  if (result.errors) console.log(`Blocked: ${result.errors.join("; ")}`);
  if (result.worker?.output) console.log(`AI reply: ${result.worker.output}`);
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
