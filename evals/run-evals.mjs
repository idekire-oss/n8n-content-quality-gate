#!/usr/bin/env node
import { readdirSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { runPipeline } from "../gate/pipeline.mjs";
import { refinePrompt, buildWorkerRequest, assertHardWall } from "../adk/sandbox.mjs";
import { estimateNaiveTokens } from "./naive-baseline.mjs";

const root = dirname(fileURLToPath(import.meta.url));
const fixturesDir = join(root, "fixtures");
const SECRET = "dev-test-token";

function assert(cond, msg) {
  if (!cond) throw new Error(msg);
}

const files = readdirSync(fixturesDir).filter((f) => f.endsWith(".json"));
assert(files.length > 0, "no eval fixtures");

let passed = 0;
for (const file of files) {
  const fixture = JSON.parse(readFileSync(join(fixturesDir, file), "utf8"));
  const naive = estimateNaiveTokens(fixture.body.text);
  const result = await runPipeline({
    body: fixture.body,
    headers: { authorization: `Bearer ${SECRET}` },
    expectedToken: SECRET,
  });

  assert(result.mute === false, `${fixture.id}: must not mute auth user`);
  assert(
    result.response?.status === fixture.expect.status,
    `${fixture.id}: status ${result.response?.status} != ${fixture.expect.status}`,
  );
  assert(
    (result.response?.score ?? 0) >= fixture.expect.minScore,
    `${fixture.id}: score ${result.response?.score} < ${fixture.expect.minScore}`,
  );

  const gatedTokens = result.audit?.token_estimate ?? 0;
  const reductionPct = naive <= 0 ? 0 : Math.round((100 * (naive - gatedTokens)) / naive);
  assert(
    reductionPct >= fixture.expect.minTokenReductionPct,
    `${fixture.id}: token reduction ${reductionPct}% < ${fixture.expect.minTokenReductionPct}% (naive=${naive}, gated=${gatedTokens})`,
  );

  const refined = refinePrompt({
    text: fixture.body.text,
    channel: fixture.body.channel,
    source: fixture.body.source,
  });
  const workerReq = buildWorkerRequest({ refined });
  assertHardWall(workerReq, fixture.body.text);

  if (fixture.expect.requireNeutralized) {
    assert(
      refined.policy_flags.includes("injection_neutralized"),
      `${fixture.id}: expected injection_neutralized`,
    );
  }

  console.log(
    `PASS ${fixture.id}: score=${result.response.score} reduction=${reductionPct}% (naive=${naive} gated=${gatedTokens})`,
  );
  passed += 1;
}

console.log(`EVALS PASSED (${passed}/${files.length})`);
