import test from "node:test";
import assert from "node:assert/strict";
import WebSocket from "ws";
import crypto from "node:crypto";
import { createFieldLineServer } from "../src/server.js";
import { TicketStore } from "../src/ticket-store.js";
import { WELCOME_GREETING, buildConversationRelayTwiml, verifyTwilioSignature } from "../src/twiml.js";

test("buildConversationRelayTwiml includes AI disclosure greeting and ConversationRelay", () => {
  const xml = buildConversationRelayTwiml({ wsUrl: "wss://example.com/ws" });
  assert.match(xml, /<ConversationRelay /);
  assert.match(xml, /wss:\/\/example\.com\/ws/);
  assert.match(xml, /AI voice assistant/i);
  assert.ok(WELCOME_GREETING.toLowerCase().includes("ai voice assistant"));
});

test("verifyTwilioSignature accepts valid HMAC-SHA1 signature and rejects tampered one", () => {
  const authToken = "test-secret-token";
  const url = "https://example.com/twiml";
  const params = { CallSid: "CA123", From: "+15550100" };
  const sigBase = url + "CallSidCA123From+15550100";
  const validSig = crypto.createHmac("sha1", authToken).update(sigBase, "utf8").digest("base64");

  assert.equal(verifyTwilioSignature({ authToken, signature: validSig, url, params }), true);
  assert.equal(verifyTwilioSignature({ authToken, signature: "bad-sig", url, params }), false);
});

test("TicketStore classifies urgent/high/normal priority and schedules callbacks", () => {
  const store = new TicketStore();
  const urgent = store.create({ summary: "Water pipe burst and flooding in Unit 3C" });
  assert.equal(urgent.priority, "urgent");
  assert.equal(urgent.category, "plumbing");

  const updated = store.scheduleCallback(urgent.id, "Tomorrow 9 AM");
  assert.equal(updated.status, "scheduled");
  assert.equal(updated.callbackSlot, "Tomorrow 9 AM");
});

test("HTTP /twiml, /health, and WebSocket ConversationRelay lifecycle work end-to-end", async () => {
  const { server } = createFieldLineServer();
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  const { port } = server.address();
  const baseUrl = `http://127.0.0.1:${port}`;

  try {
    // Health
    const healthRes = await fetch(`${baseUrl}/health`);
    const health = await healthRes.json();
    assert.equal(health.ok, true);
    assert.equal(health.llmMode, "deterministic-local");

    // TwiML
    const twimlRes = await fetch(`${baseUrl}/twiml`, { method: "POST", body: "From=%2B15550123456" });
    const twimlText = await twimlRes.text();
    assert.equal(twimlRes.status, 200);
    assert.match(twimlText, /<ConversationRelay/);

    // WebSocket ConversationRelay session
    const ws = new WebSocket(`ws://127.0.0.1:${port}/ws`);
    const received = [];
    await new Promise((resolve, reject) => {
      ws.once("open", resolve);
      ws.once("error", reject);
    });
    ws.on("message", (buf) => received.push(JSON.parse(buf.toString("utf8"))));

    const waitFor = async (predicate) => {
      const start = Date.now();
      while (Date.now() - start < 3000) {
        if (predicate()) return;
        await new Promise((r) => setTimeout(r, 20));
      }
      throw new Error("Timed out waiting for WebSocket message");
    };

    // setup
    ws.send(JSON.stringify({ type: "setup", callSid: "CA_TEST_1", from: "+15550199999", to: "+15550100000" }));
    await waitFor(() => received.some((m) => m.type === "ack" && m.event === "setup"));

    // prompt: create urgent ticket
    received.length = 0;
    ws.send(JSON.stringify({ type: "prompt", voicePrompt: "There is a water leak in Unit 4A" }));
    await waitFor(() => received.some((m) => m.type === "text" && m.last === true));
    const replyText = received.filter((m) => m.type === "text").map((m) => m.token).join("");
    assert.match(replyText, /FL-1003/);
    assert.match(replyText, /urgent/i);
    assert.match(replyText, /plumbing/i);

    // dtmf
    received.length = 0;
    ws.send(JSON.stringify({ type: "dtmf", digit: "2" }));
    await waitFor(() => received.some((m) => m.type === "text" && m.last === true));
    assert.match(received[0].token, /ticket status/i);

    // interrupt
    received.length = 0;
    ws.send(JSON.stringify({ type: "interrupt", utteranceUntilInterrupt: "Checking" }));
    await waitFor(() => received.some((m) => m.type === "ack" && m.event === "interrupt"));

    // goodbye -> end message
    received.length = 0;
    ws.send(JSON.stringify({ type: "prompt", voicePrompt: "Thanks, goodbye" }));
    await waitFor(() => received.some((m) => m.type === "end"));

    ws.close();

    // Verify ticket persisted in dashboard API
    const ticketsRes = await fetch(`${baseUrl}/api/tickets`);
    const ticketsData = await ticketsRes.json();
    assert.ok(ticketsData.tickets.some((t) => t.id === "FL-1003" && t.priority === "urgent"));
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
});
