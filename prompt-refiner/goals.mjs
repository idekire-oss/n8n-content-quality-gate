import { existsSync, readFileSync, writeFileSync, realpathSync } from "node:fs";
import { join, resolve, relative, sep } from "node:path";

/**
 * Goals sources: ROADMAP.md checklist, goals.yaml-ish lines, or stub GitHub issues file.
 */

export function defaultGoalsPath(root, kind = "ROADMAP.md") {
  if (kind === "goals.yaml") return join(root, "goals.yaml");
  if (kind === "github") return join(root, ".prompt-refiner", "github-issues.cache.json");
  return join(root, "ROADMAP.md");
}

/**
 * Resolve a goals path strictly inside root; rejects traversal or symlinks escaping root.
 */
export function resolveGoalsPathSafe(root, cfg) {
  const kind = cfg?.goalsSource || "ROADMAP.md";
  const fallback = defaultGoalsPath(root, kind);
  const candidate = cfg?.goalsPath ? resolve(root, cfg.goalsPath) : fallback;
  const resolvedRoot = resolve(root);

  if (candidate !== resolvedRoot && !candidate.startsWith(resolvedRoot + sep)) {
    return fallback;
  }
  if (existsSync(candidate)) {
    try {
      const realRoot = realpathSync(resolvedRoot);
      const realTarget = realpathSync(candidate);
      if (realTarget !== realRoot && !realTarget.startsWith(realRoot + sep)) {
        return fallback;
      }
    } catch {
      return fallback;
    }
  }
  return candidate;
}

export function relativeGoalsPath(root, fullPath) {
  return relative(resolve(root), resolve(fullPath)) || "ROADMAP.md";
}

export function ensureGoalsFile(root, kind = "ROADMAP.md") {
  const path = defaultGoalsPath(root, kind);
  if (existsSync(path)) return path;
  if (kind === "goals.yaml") {
    writeFileSync(
      path,
      `goals:\n  - id: setup\n    title: First setup\n    done: true\n  - id: daily-check\n    title: Everyday check before send\n    done: false\n  - id: prove-savings\n    title: Publish measured savings tests\n    done: false\n`,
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
      `# Roadmap\n\n- [x] First setup\n- [ ] Everyday check before send\n- [ ] Publish measured savings tests\n- [ ] Simple progress page in a browser\n`,
    );
  }
  return path;
}

export function computeProgress(root, cfg) {
  const kind = cfg?.goalsSource || "ROADMAP.md";
  const path = resolveGoalsPathSafe(root, cfg);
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
  return `prompt-refiner  ${progress.percent}%  (${progress.done}/${progress.total} · ${progress.source})`;
}
