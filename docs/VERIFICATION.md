# FieldLine — Verification Evidence

Recorded: 2026-12-27 (IST)
Environment: Node.js v26.15.1 locally; `node:22-alpine` in the production Docker image; local repo `/home/rishabh/Code/Projects/twilio-voice-agent`.

## 1. Install

```bash
npm install
```

Result: 1 package (`ws`), 0 vulnerabilities.

## 2. Unit/integration tests

```bash
npm test
```

Result: **6/6 pass** (exit 0). Tests cover:

1. ConversationRelay TwiML includes the AI-disclosure greeting and `<ConversationRelay>`.
2. HMAC-SHA1 `X-Twilio-Signature` verification accepts a valid signature and rejects a tampered one.
3. `TicketStore` classifies urgent/high/normal priorities and schedules callbacks.
4. HTTP `/twiml` verifies a valid signature when called directly over HTTP and returns 403 on tampering.
5. Proxy requests verify the public HTTPS URL signature and build `wss://example.com/ws`.
6. Full WebSocket ConversationRelay lifecycle (`setup`, prompt → ticket creation, DTMF, interrupt, goodbye → `end`) plus `/health` and `/api/tickets`.

## 3. Production image

```bash
docker build -t fieldline-voice-agent:test .
docker run --rm fieldline-voice-agent:test npm test
```

Result: image builds successfully; **6/6 tests pass inside the production image** (production dependencies only, Node 22 Alpine). A container smoke test also returned `{"ok":true,...}` from `/health`.

## 4. Local end-to-end simulator run

Started `node src/server.js` on a local port, drove the browser console through the real `/ws` protocol:

- Opened a call and received the AI-disclosure greeting.
- Sent “There is a water leak under the sink in Unit 4A” → created `FL-1003` as `urgent` / `plumbing` / `Unit 4A`, status `open`.
- Sent “Check status of FL-1001” → read back `FL-1001` as `scheduled` / `normal` / `plumbing` with callback “Tomorrow 10:00 AM”.
- Sent “Schedule a callback tomorrow at 2 pm for FL-1001” → status changed to `scheduled` with the new slot.
- Sent “Thanks, goodbye” → agent returned the `end` handoff and closed the socket.

Screenshots: `docs/screenshots/01-dashboard.png` through `06-twilio-connect.png`. These are local simulator runs, not a live Twilio call.

## 5. Signature edge cases covered

- Direct HTTP with a valid signature → 200; tampered signature → 403.
- Proxy-style request with `X-Forwarded-Proto: https` and a public `Host` → 200 and a `wss://` relay URL.
- The server no longer assumes HTTPS when no proxy header is present; it uses the request socket scheme for direct HTTP and honors `X-Forwarded-Proto` behind a proxy.

## 6. What this does and does not prove

- Proves: the TwiML/signature/ticket/WebSocket logic is correct under test, the production image runs the tests, and the browser console can drive a full simulated call.
- Does not prove: a real Twilio phone call, public HTTPS/WebSocket deployment, or latency/interruption behavior on a live carrier path. Those require the manual Twilio setup and live test in `docs/LIVE_TESTING.md`.
- Does not prove: Devpost submission acceptance. That is a manual account/form step.

## 7. Known limitations

- Tickets are in-memory and reset on restart/redeploy; seed tickets `FL-1001`/`FL-1002` are recreated on boot, so new tickets start at `FL-1003`.
- No database, authentication, or multi-instance coordination; run one instance for a demo.
- The LLM polish step is optional and timeouts after 4.5 seconds; deterministic triage works offline.
- The browser simulator uses text turn events, not real phone audio.