import { mkdirSync, readFileSync, writeFileSync, existsSync, appendFileSync } from "node:fs";
import { join } from "node:path";
import { randomUUID } from "node:crypto";

export function workspacePaths(root) {
  const dir = join(root, ".prompt-refiner");
  return {
    dir,
    config: join(dir, "config.json"),
    events: join(dir, "events.jsonl"),
    meta: join(dir, "meta.json"),
  };
}

export function ensureWorkspace(root) {
  const paths = workspacePaths(root);
  mkdirSync(paths.dir, { recursive: true });
  if (!existsSync(paths.meta)) {
    writeFileSync(
      paths.meta,
      JSON.stringify({ createdAt: new Date().toISOString(), runs: 0 }, null, 2),
    );
  }
  if (!existsSync(paths.events)) writeFileSync(paths.events, "");
  return paths;
}

export function readConfig(root) {
  const { config } = workspacePaths(root);
  if (!existsSync(config)) return null;
  return JSON.parse(readFileSync(config, "utf8"));
}

export function writeConfig(root, cfg) {
  const paths = ensureWorkspace(root);
  writeFileSync(paths.config, JSON.stringify(cfg, null, 2));
  return cfg;
}

export function logEvent(root, event) {
  const paths = ensureWorkspace(root);
  const row = {
    runId: event.runId || randomUUID(),
    at: new Date().toISOString(),
    ...event,
  };
  appendFileSync(paths.events, `${JSON.stringify(row)}\n`);
  const meta = JSON.parse(readFileSync(paths.meta, "utf8"));
  meta.runs = (meta.runs || 0) + 1;
  meta.updatedAt = row.at;
  writeFileSync(paths.meta, JSON.stringify(meta, null, 2));
  return row;
}

export function listEvents(root, limit = 50) {
  const { events } = workspacePaths(root);
  if (!existsSync(events)) return [];
  const lines = readFileSync(events, "utf8").trim().split("\n").filter(Boolean);
  return lines.slice(-limit).map((l) => JSON.parse(l));
}
