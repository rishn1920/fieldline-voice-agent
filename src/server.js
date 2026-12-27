import http from "node:http";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { WebSocketServer } from "ws";
import { TicketStore } from "./ticket-store.js";
import { FieldLineAgent } from "./agent.js";
import { WELCOME_GREETING, buildConversationRelayTwiml, verifyTwilioSignature } from "./twiml.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PUBLIC_DIR = path.resolve(__dirname, "..", "public");

const MIME = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".svg": "image/svg+xml",
};

function sendJson(res, status, data) {
  res.writeHead(status, { "Content-Type": "application/json; charset=utf-8" });
  res.end(JSON.stringify(data));
}

async function readBody(req) {
  return new Promise((resolve) => {
    const chunks = [];
    req.on("data", (c) => chunks.push(c));
    req.on("end", () => resolve(Buffer.concat(chunks).toString("utf8")));
  });
}

function splitForStreaming(text, chunkWords = 4) {
  const words = String(text || "").split(/\s+/).filter(Boolean);
  if (words.length === 0) return [];
  const out = [];
  for (let i = 0; i < words.length; i += chunkWords) {
    out.push(words.slice(i, i + chunkWords).join(" ") + (i + chunkWords < words.length ? " " : ""));
  }
  return out;
}

export function createFieldLineServer(options = {}) {
  const store = options.store || new TicketStore();
  const agent = options.agent || new FieldLineAgent(store, options.agentOptions);
  const authToken = options.authToken ?? process.env.TWILIO_AUTH_TOKEN ?? "";
  const activeSessions = new Map();
  const eventLog = [];

  const recordEvent = (entry) => {
    eventLog.unshift({ at: new Date().toISOString(), ...entry });
    if (eventLog.length > 50) eventLog.pop();
  };

  const server = http.createServer(async (req, res) => {
    const reqUrl = new URL(req.url || "/", `http://${req.headers.host || "localhost"}`);
    const pathname = reqUrl.pathname;

    // 1. Health endpoint
    if (pathname === "/health" && req.method === "GET") {
      return sendJson(res, 200, {
        ok: true,
        service: "fieldline-voice-agent",
        llmMode: agent.llmApiKey ? "openai-compatible" : "deterministic-local",
        activeCalls: activeSessions.size,
        stats: store.stats(),
      });
    }

    // 2. Twilio ConversationRelay TwiML webhook
    if (pathname === "/twiml" && (req.method === "POST" || req.method === "GET")) {
      const rawBody = req.method === "POST" ? await readBody(req) : "";
      const params = Object.fromEntries(new URLSearchParams(rawBody));

      if (authToken) {
        const signature = req.headers["x-twilio-signature"] || "";
        // Behind a proxy Twilio sends X-Forwarded-Proto; when the server is reached
        // directly over HTTP, use the socket scheme so local signed requests also verify.
        const proto = req.headers["x-forwarded-proto"] || (req.socket.encrypted ? "https" : "http");
        const fullUrl = `${proto}://${req.headers.host}${req.url}`;
        if (!verifyTwilioSignature({ authToken, signature, url: fullUrl, params })) {
          res.writeHead(403, { "Content-Type": "text/plain" });
          return res.end("Invalid Twilio signature");
        }
      }

      const host = process.env.PUBLIC_HOST || req.headers.host || "localhost:3000";
      const isLocal = /^(localhost|127\.0\.0\.1|\[\::1\])(:|$)/.test(host);
      const wsProto = req.headers["x-forwarded-proto"] === "https" || !isLocal ? "wss" : "ws";
      const wsUrl = `${wsProto}://${host}/ws`;

      const xml = buildConversationRelayTwiml({
        wsUrl,
        welcomeGreeting: WELCOME_GREETING,
        parameters: { source: "twilio-voice-ai-hackathon" },
      });

      recordEvent({ type: "twiml_served", wsUrl, from: params.From || "unknown" });
      res.writeHead(200, { "Content-Type": "text/xml; charset=utf-8" });
      return res.end(xml);
    }

    // 3. Tickets & live dispatch dashboard API
    if (pathname === "/api/tickets" && req.method === "GET") {
      return sendJson(res, 200, {
        stats: store.stats(),
        tickets: store.list(),
        activeCalls: activeSessions.size,
        events: eventLog.slice(0, 20),
        welcomeGreeting: WELCOME_GREETING,
      });
    }

    // 4. Static assets from public/
    const safeRel = path.normalize(pathname === "/" ? "index.html" : pathname.replace(/^\/+/, ""));
    const filePath = path.join(PUBLIC_DIR, safeRel);
    if (filePath.startsWith(PUBLIC_DIR) && fs.existsSync(filePath) && fs.statSync(filePath).isFile()) {
      const ext = path.extname(filePath).toLowerCase();
      res.writeHead(200, { "Content-Type": MIME[ext] || "application/octet-stream" });
      return fs.createReadStream(filePath).pipe(res);
    }

    return sendJson(res, 404, { error: "Not found" });
  });

  const wss = new WebSocketServer({ server, path: "/ws" });

  wss.on("connection", (ws) => {
    const session = {
      callSid: `LOCAL-${Date.now()}`,
      from: "unknown",
      to: "unknown",
      history: [],
      lastTicketId: null,
      interrupted: false,
    };

    ws.on("message", async (raw) => {
      let data;
      try {
        data = JSON.parse(raw.toString("utf8"));
      } catch {
        return;
      }

      if (data.type === "setup") {
        session.callSid = data.callSid || session.callSid;
        session.from = data.from || "unknown";
        session.to = data.to || "unknown";
        activeSessions.set(session.callSid, session);
        recordEvent({ type: "setup", callSid: session.callSid, from: session.from });
        ws.send(JSON.stringify({ type: "ack", event: "setup", callSid: session.callSid }));
        return;
      }

      if (data.type === "interrupt") {
        session.interrupted = true;
        recordEvent({
          type: "interrupt",
          callSid: session.callSid,
          utteranceUntilInterrupt: data.utteranceUntilInterrupt || "",
        });
        ws.send(JSON.stringify({ type: "ack", event: "interrupt" }));
        return;
      }

      if (data.type === "dtmf") {
        session.interrupted = false;
        const result = agent.handleDtmf(session, String(data.digit || ""));
        recordEvent({ type: "dtmf", callSid: session.callSid, digit: data.digit });
        ws.send(JSON.stringify({ type: "text", token: result.reply, last: true }));
        return;
      }

      if (data.type === "prompt") {
        session.interrupted = false;
        const userText = data.voicePrompt || data.prompt || "";
        recordEvent({ type: "prompt", callSid: session.callSid, text: userText.slice(0, 140) });
        const result = await agent.handleTurn(session, userText);

        const chunks = splitForStreaming(result.reply);
        for (let i = 0; i < chunks.length; i++) {
          if (session.interrupted) break;
          ws.send(
            JSON.stringify({
              type: "text",
              token: chunks[i],
              last: i === chunks.length - 1,
            })
          );
        }

        if (result.action) {
          recordEvent({ type: result.action.type, callSid: session.callSid, ticketId: result.action.ticket?.id || null });
        }

        if (result.endCall) {
          ws.send(JSON.stringify({ type: "end", handoffData: JSON.stringify({ callSid: session.callSid, lastTicketId: session.lastTicketId }) }));
        }
        return;
      }

      if (data.type === "error") {
        recordEvent({ type: "relay_error", callSid: session.callSid, description: data.description || "" });
      }
    });

    ws.on("close", () => {
      activeSessions.delete(session.callSid);
      recordEvent({ type: "close", callSid: session.callSid });
    });
  });

  return { server, wss, store, agent };
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const port = Number(process.env.PORT || 3000);
  const { server } = createFieldLineServer();
  server.listen(port, () => {
    console.log(`FieldLine ConversationRelay server listening on http://localhost:${port}`);
    console.log(`  TwiML webhook: http://localhost:${port}/twiml`);
    console.log(`  WebSocket URL: ws://localhost:${port}/ws`);
    console.log(`  Live simulator & dispatch console: http://localhost:${port}/`);
  });
}
