import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";

/**
 * Goals sources: ROADMAP.md checklist, goals.yaml-ish lines, or stub GitHub issues file.
 */

export function defaultGoalsPath(root, kind = "ROADMAP.md") {
  if (kind === "goals.yaml") return join(root, "goals.yaml");
  if (kind === "github") return join(root, ".tersegate", "github-issues.cache.json");
  return join(root, "ROADMAP.md");
}

export function ensureGoalsFile(root, kind = "ROADMAP.md") {
  const path = defaultGoalsPath(root, kind);
  if (existsSync(path)) return path;
  if (kind === "goals.yaml") {
    writeFileSync(
      path,
      `goals:\n  - id: setup\n    title: Initialize Tersegate\n    done: true\n  - id: cli-mvp\n    title: Ship CLI refine/score/gate/guard\n    done: false\n  - id: prove-savings\n    title: Publish measured token savings\n    done: false\n`,
    );
  } else if (kind === "github") {
    writeFileSync(
      path,
      JSON.stringify(
        {
          source: "github-issues-stub",
          issues: [
            { number: 1, title: "CLI MVP", state: "open" },
            { number: 2, title: "Prove savings", state: "open" },
          ],
        },
        null,
        2,
      ),
    );
  } else {
    writeFileSync(
      path,
      `# Roadmap\n\n- [x] Install and init Tersegate\n- [ ] CLI refine → score → gate → guard\n- [ ] Prove 50–60% savings with published evals\n- [ ] Status panel in browser\n`,
    );
  }
  return path;
}

export function computeProgress(root, cfg) {
  const kind = cfg?.goalsSource || "ROADMAP.md";
  const path = cfg?.goalsPath || defaultGoalsPath(root, kind);
  if (!existsSync(path)) return { percent: 0, done: 0, total: 0, source: kind, path };

  if (kind === "goals.yaml") {
    const text = readFileSync(path, "utf8");
    const items = [...text.matchAll(/done:\s*(true|false)/gi)];
    const total = items.length || 1;
    const done = items.filter((m) => m[1].toLowerCase() === "true").length;
    return { percent: Math.round((100 * done) / total), done, total, source: kind, path };
  }

  if (kind === "github") {
    const data = JSON.parse(readFileSync(path, "utf8"));
    const issues = data.issues || [];
    const total = issues.length || 1;
    const done = issues.filter((i) => i.state === "closed").length;
    return { percent: Math.round((100 * done) / total), done, total, source: kind, path };
  }

  // ROADMAP.md checkboxes
  const text = readFileSync(path, "utf8");
  const boxes = [...text.matchAll(/^- \[( |x|X)\]/gm)];
  const total = boxes.length || 1;
  const done = boxes.filter((m) => m[1].toLowerCase() === "x").length;
  return { percent: Math.round((100 * done) / total), done, total, source: kind, path };
}

export function formatStatusLine(progress) {
  return `tersegate  ${progress.percent}%  (${progress.done}/${progress.total} · ${progress.source})`;
}
