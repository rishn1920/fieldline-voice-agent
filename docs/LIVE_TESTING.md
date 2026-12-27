# FieldLine — Live Twilio Test Script

Use this checklist when the agent is deployed behind HTTPS and connected to a real Twilio number. Tickets are in-memory: a restart or redeploy resets the queue and reseeds `FL-1001` / `FL-1002`, so do not redeploy between test steps.

## Prerequisites

- Deployed FieldLine URL, e.g. `https://fieldline-voice-agent.onrender.com`.
- A Twilio trial or paid account with a voice-capable number.
- `TWILIO_AUTH_TOKEN` set on the host (never in chat, logs, or the repo).
- A phone you can call from (a second handset or VoIP app is fine).
- The browser console open at `https://<your-host>/`.

## 1. Configure the Twilio number

1. Twilio Console → **Phone Numbers** → **Manage** → **Buy a number** or **Configure** your existing number.
2. Choose **Voice** as the capability.
3. Under **Voice Configuration**, set **A call comes in** to:
   - URL: `https://<your-host>/twiml`
   - Method: **HTTP POST**
4. Save. If your host uses a custom domain, use that exact HTTPS origin; the signature check includes the full URL.
5. Confirm the number is not routed to a previous webhook or messaging number.

## 2. Verify the endpoints before calling

From a terminal:

```bash
curl -sS https://<your-host>/health
```

Expected: HTTP 200 with `ok: true`, `service: fieldline-voice-agent`, and `llmMode` either `deterministic-local` or `openai-compatible`.

```bash
curl -sS -X POST https://<your-host>/twiml \
  -d 'From=%2B15550001111'
```

Expected: HTTP 200 and XML containing `<ConversationRelay` and the AI-disclosure greeting. If `TWILIO_AUTH_TOKEN` is set, this unauthenticated curl will return `403 Invalid Twilio signature`; that is expected. Use the Twilio trial/test call in the next step instead, or temporarily unset the token only on a private staging URL.

Open `https://<your-host>/` in the browser. The header should show `Live WS Call` after you click **Start Call**, and the dispatch queue should show `FL-1001` and `FL-1002`.

## 3. Live call test script

Dial the number. Start recording the call (phone call recording or a second device) and the browser console if you are making a demo video.

| # | Say / do | Expected agent behavior | Where to verify |
|---|---|---|---|
| 1 | Answer the call | AI-disclosure greeting: “Hi, you've reached FieldLine Dispatch. I'm an AI voice assistant…” | Audio; browser transcript |
| 2 | “There is a water leak under the sink in Unit 4A” | Creates `FL-1003` as `urgent` / `plumbing`, location `Unit 4A`, status `open` | Dispatch queue; `GET /api/tickets` |
| 3 | “Check status of FL-1001” | Reads back `FL-1001` as `scheduled` / `normal` / `plumbing`, with its callback slot | Audio; dispatch queue |
| 4 | Press `2`, then say “FL-1003” | DTMF acknowledgement, then status for `FL-1003` | Audio; event log shows `dtmf` |
| 5 | Interrupt the agent while it is speaking (say “Stop” or press a key) | Agent stops/acks the interrupt; the call does not get stuck | Audio; event log shows `interrupt` |
| 6 | “Schedule a callback tomorrow at 2 pm for FL-1003” | Confirms the callback for `FL-1003`; ticket status becomes `scheduled` | Dispatch queue; `/api/tickets` |
| 7 | “Goodbye” | Agent closes the call with an `end` handoff; browser shows “Call ended by agent.” | Audio; console closes the WS |
| 8 | Check the dashboard | Tickets sorted newest first; priorities, categories, locations, callbacks visible | Browser; `GET /api/tickets` |

Optional safety check: say “I smell gas in Unit 5B”. The agent should include emergency guidance to leave the area and call local emergency services, while still logging the ticket. Do not test this with a real gas leak.

## 4. Signature verification check

With `TWILIO_AUTH_TOKEN` set, Twilio calls `/twiml` with `X-Twilio-Signature`. The server recomputes HMAC-SHA1 over the full URL plus sorted POST parameters and compares with a timing-safe check. A tampered signature must return `403 Invalid Twilio signature`. The automated test covers both the valid and tampered cases.

If a real call returns 403:

- Confirm `TWILIO_AUTH_TOKEN` is the exact Auth Token for the account that owns the number.
- Confirm the webhook URL matches the public URL exactly (including `https`, host, and path; no trailing slash differences).
- Confirm the request method is POST and the body parameters are what Twilio sent.
- If the host is behind a proxy, ensure `X-Forwarded-Proto: https` is preserved so the server builds the correct signed URL.

## 5. WebSocket / ConversationRelay checks

- The browser console should connect to `wss://<your-host>/ws` (not `ws://` on an HTTPS page).
- The `/twiml` response must contain a `wss://` ConversationRelay URL that reaches the same host.
- If the WebSocket fails, check that the host supports persistent WebSockets and that any proxy does not buffer or terminate the upgrade.
- If the call answers but no audio flows, check the ConversationRelay URL, voice/language settings, and that the number is voice-capable.

## 6. Demo recording notes

- Start the live call within the first 10–15 seconds of the video.
- Show the ticket appearing in the browser while the call is still live; cut away to the dashboard only briefly.
- Use the exact phrases above so the ticket IDs and priorities match the script.
- Keep the call audio and screen recording in sync; do not add copyrighted music.
- If the live call fails, stop and fix it. Do not submit the browser simulator as the required live-call demo; use the simulator only as a fallback or rehearsal, clearly labelled.

## 7. Known limitations

- Tickets are stored in memory and reset on restart/redeploy.
- There is no database, authentication, or multi-instance coordination; run one instance for the demo.
- The LLM polish step is optional and has a 4.5-second timeout; deterministic triage always works offline.
- The simulator uses text turn events, not real phone audio. A real call uses Twilio ConversationRelay audio.