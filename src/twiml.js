import crypto from "node:crypto";

export const WELCOME_GREETING =
  "Hi, you've reached FieldLine Dispatch. I'm an AI voice assistant, and I can log a service issue, check an existing ticket status, or schedule a callback. How can I help you today?";

function escapeXml(value) {
  return String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}

/**
 * Build valid TwiML for Twilio ConversationRelay.
 * Always includes a transparent AI-disclosure welcome greeting.
 */
export function buildConversationRelayTwiml({
  wsUrl,
  welcomeGreeting = WELCOME_GREETING,
  voice = process.env.RELAY_VOICE || "en-US-Journey-F",
  language = process.env.RELAY_LANGUAGE || "en-US",
  dtmfDetection = true,
  interruptible = "any",
  parameters = {},
}) {
  const paramXml = Object.entries(parameters)
    .map(([name, value]) => `      <Parameter name="${escapeXml(name)}" value="${escapeXml(value)}" />`)
    .join("\n");

  const inner = paramXml ? `\n${paramXml}\n    ` : "";

  return `<?xml version="1.0" encoding="UTF-8"?>
<Response>
  <Connect>
    <ConversationRelay url="${escapeXml(wsUrl)}" welcomeGreeting="${escapeXml(welcomeGreeting)}" voice="${escapeXml(voice)}" language="${escapeXml(language)}" dtmfDetection="${dtmfDetection ? "true" : "false"}" interruptible="${escapeXml(interruptible)}">${inner}</ConversationRelay>
  </Connect>
</Response>`;
}

/**
 * Verify Twilio X-Twilio-Signature header using HMAC-SHA1 per Twilio spec.
 */
export function verifyTwilioSignature({ authToken, signature, url, params = {} }) {
  if (!authToken || !signature || !url) return false;
  const sortedKeys = Object.keys(params).sort();
  let data = url;
  for (const key of sortedKeys) {
    data += key + params[key];
  }
  const expected = crypto.createHmac("sha1", authToken).update(data, "utf8").digest("base64");
  const sigBuf = Buffer.from(signature, "utf8");
  const expBuf = Buffer.from(expected, "utf8");
  if (sigBuf.length !== expBuf.length) return false;
  return crypto.timingSafeEqual(sigBuf, expBuf);
}
