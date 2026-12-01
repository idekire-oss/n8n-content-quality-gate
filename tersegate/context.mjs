/**
 * Context: read local workspace state for the refine step.
 * Failures return an empty pack so the run can continue.
 */

import { existsSync, readFileSync } from "node:fs";
import { readConfig, listEvents } from "./db/workspace.mjs";
import { computeProgress, defaultGoalsPath } from "./goals.mjs";

function readOpenGoalTitles(root, cfg) {
  try {
    const kind = cfg?.goalsSource || "ROADMAP.md";
    const path = cfg?.goalsPath || defaultGoalsPath(root, kind);
    if (!existsSync(path)) return [];

    if (kind === "goals.yaml") {
      const text = readFileSync(path, "utf8");
      const blocks = text.split(/-\s+id:/).slice(1);
      const titles = [];
      for (const block of blocks) {
        const done = /done:\s*true/i.test(block);
        if (done) continue;
        const m = block.match(/title:\s*(.+)/i);
        if (m) titles.push(m[1].trim());
      }
      return titles.slice(0, 5);
    }

    if (kind === "github") {
      const data = JSON.parse(readFileSync(path, "utf8"));
      return (data.issues || [])
        .filter((i) => String(i.state || "open") === "open")
        .map((i) => String(i.title || "").trim())
        .filter(Boolean)
        .slice(0, 5);
    }

    const text = readFileSync(path, "utf8");
    return [...text.matchAll(/^- \[ \] (.+)$/gm)]
      .map((m) => m[1].trim())
      .filter(Boolean)
      .slice(0, 5);
  } catch {
    return [];
  }
}

/**
 * @param {string} root
 * @param {{ channel?: string, source?: string }} [meta]
 */
export function readPromptContext(root, meta = {}) {
  const empty = {
    ok: true,
    fallback: true,
    channel: meta.channel || "web",
    source: meta.source || "cli",
    progress_pct: 0,
    open_goals: [],
    recent_status: [],
    notes: ["context_unavailable"],
  };

  try {
    const cfg = readConfig(root);
    if (!cfg) {
      return { ...empty, notes: ["no_workspace_config"] };
    }

    let progress = { percent: 0 };
    try {
      progress = computeProgress(root, cfg) || progress;
    } catch {
      // keep defaults
    }

    let recent = [];
    try {
      recent = listEvents(root, 5).map((e) => ({
        status: e.status || "unknown",
        at: e.at || null,
      }));
    } catch {
      recent = [];
    }

    return {
      ok: true,
      fallback: false,
      channel: meta.channel || "web",
      source: meta.source || "cli",
      progress_pct: Number(progress.percent) || 0,
      open_goals: readOpenGoalTitles(root, cfg),
      recent_status: recent,
      notes: [],
    };
  } catch (err) {
    return {
      ...empty,
      notes: ["context_read_failed"],
      detail: String(err?.message || err).slice(0, 200),
    };
  }
}

/**
 * Optional focus line for refine (control plane). Empty if none.
 */
export function contextFocusLine(context) {
  try {
    if (!context || !Array.isArray(context.open_goals) || context.open_goals.length === 0) {
      return "";
    }
    const titles = context.open_goals
      .map((t) => String(t).replace(/[^\w\s.&:-]/g, "").trim())
      .filter(Boolean)
      .slice(0, 3);
    if (!titles.length) return "";
    return `Project focus: ${titles.join("; ")}.`;
  } catch {
    return "";
  }
}
