/**
 * Bounded ReAct worker stub (v1) — no external LLM.
 * Enough to exercise gate POST + supervision without model spend.
 */

/**
 * @param {object} req - from buildWorkerRequest (refined_prompt only)
 */
export function runReactStub(req) {
  const prompt = String(req?.refined_prompt || "");
  const maxSteps = Number(req?.react?.max_steps || 3);
  const steps = [];

  // Thought
  steps.push({
    type: "thought",
    content: "Plan a concise fulfillment of the refined task.",
  });

  // Act
  const output = prompt
    ? `Acknowledged. Deliverable based on refined task: ${summarize(prompt)}`
    : "";
  steps.push({ type: "act", content: "compose_output", output });

  // Observe
  steps.push({
    type: "observe",
    content: output.length >= 8 ? "output_usable" : "output_empty",
  });

  const status = output.length >= 8 ? "ok" : "error";

  return {
    status,
    output,
    steps: steps.slice(0, maxSteps),
    token_estimate: Math.ceil(prompt.length / 4) + Math.ceil(output.length / 4),
  };
}

function summarize(prompt) {
  // Prefer the user-request segment if present; never invent secrets.
  const m = prompt.match(/User request:\s*(.+)$/i);
  const body = (m ? m[1] : prompt).replace(/\s+/g, " ").trim();
  return body.slice(0, 280);
}
