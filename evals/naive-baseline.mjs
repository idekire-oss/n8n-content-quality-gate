/**
 * Naive multi-turn chat token estimate (what we save against).
 * Inflates context with system dump + history — no sandbox, no compression.
 */

export function estimateNaiveTokens(rawText, { turns = 4 } = {}) {
  const systemDump = `
You are a general assistant with full conversation memory.
Policy dump: ${"x".repeat(800)}
Tool catalog: ${"t".repeat(400)}
`.trim();

  const history = Array.from({ length: turns }, (_, i) => {
    return `User turn ${i + 1}: ${rawText}\nAssistant turn ${i + 1}: ${"y".repeat(120)}`;
  }).join("\n");

  const blob = `${systemDump}\n${history}\nFinal user: ${rawText}`;
  return Math.ceil(blob.length / 4);
}
