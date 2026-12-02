/**
 * WAF / bot-mute helpers.
 * Authenticated callers are never muted on bot signals alone.
 * Unauth bot probes => mute (no useful return body).
 */

const BOT_UA =
  /(?:bot|crawler|spider|curl\/|wget|python-requests|scrapy|httpclient|go-http-client)/i;

/**
 * @param {object} input
 * @param {boolean} input.authenticated
 * @param {Record<string, string>} [input.headers]
 * @param {number} [input.bodyBytes]
 * @param {number} [input.maxBodyBytes]
 */
export function evaluateWaf({
  authenticated,
  headers = {},
  bodyBytes = 0,
  maxBodyBytes = 16_384,
}) {
  const ua = String(headers["user-agent"] || headers["User-Agent"] || "");
  const looksBot = BOT_UA.test(ua);
  const oversized = bodyBytes > maxBodyBytes;

  if (authenticated) {
    return {
      allow: !oversized,
      mute: false,
      reasons: oversized ? ["body_too_large"] : [],
      looksBot,
    };
  }

  if (oversized) {
    return { allow: false, mute: false, reasons: ["body_too_large"], looksBot };
  }

  if (looksBot) {
    return { allow: false, mute: true, reasons: ["bot_probe"], looksBot: true };
  }

  return { allow: true, mute: false, reasons: [], looksBot: false };
}
