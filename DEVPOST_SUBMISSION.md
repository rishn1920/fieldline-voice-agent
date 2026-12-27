# Devpost Submission — Twilio Voice AI Hackathon

## Track
Track 1: The Voice AI Agent

## Project Title
FieldLine — Real-Time AI Dispatch & Service Hotline

## Tagline
A transparent, interruptible AI phone dispatcher built on Twilio ConversationRelay that triages urgent issues, logs tickets, and schedules callbacks in real time.

## What It Does
FieldLine answers incoming phone calls through Twilio ConversationRelay (`POST /twiml` + `WS /ws`):
- Opens every call with a clear **AI-disclosure greeting**.
- Streams responses over WebSocket with full **barge-in (`interrupt`)** and **DTMF keypad** support.
- Deterministically classifies issue priority (`urgent`, `high`, `normal`), detects category (`plumbing`, `electrical`, `hvac`, `access`, `connectivity`), extracts unit/location and callback windows, logs tickets (`FL-XXXX`), and looks up ticket status.
- Gives immediate safety guidance when callers report gas, smoke, fire, or sparks.
- Verifies `X-Twilio-Signature` (HMAC-SHA1) when `TWILIO_AUTH_TOKEN` is configured.
- Works out of the box with zero external LLM spend in deterministic mode, and supports any OpenAI-compatible LLM endpoint (Otari, OpenRouter, OpenAI, Groq, Ollama) via `.env`.
- Includes a live browser **ConversationRelay Call Simulator & Dispatch Queue** at `/`.

## Built With
Node.js, Twilio ConversationRelay, TwiML, WebSockets (`ws`), HTML/CSS/JS.

## How It Works
A call arrives at Twilio, which requests `POST /twiml`. The server returns ConversationRelay TwiML with an AI-disclosure greeting and a `wss://` URL. Twilio opens that WebSocket and streams caller audio and turn events; the server runs `FieldLineAgent`, which classifies priority/category, extracts location and callback windows, writes a ticket to `TicketStore`, and returns streamed text. The browser console at `/` uses the same `/ws` protocol for the simulator and reads `/api/tickets` for the dispatch queue. When `LLM_API_KEY` is set, the agent can polish its spoken confirmation through any OpenAI-compatible `/chat/completions` endpoint; without it, deterministic triage runs at ₹0 spend.

The README includes a Mermaid architecture diagram (Caller → Twilio → `POST /twiml` → ConversationRelay `wss://.../ws` → `FieldLineAgent` → `TicketStore` / optional LLM). See `README.md` and `docs/LIVE_TESTING.md`.

## Verification (recorded 2026-12-27, ₹0 spend)
- `npm install`: 1 package (`ws`), 0 vulnerabilities.
- `npm test`: **6/6 passed**, including:
  - TwiML + AI-disclosure greeting;
  - HMAC-SHA1 signature verification (valid accepted, tampered rejected);
  - HTTP `/twiml` direct signature verification and 403 on tampering;
  - Proxy signature verification and `wss://` URL construction;
  - TicketStore priority/callback logic;
  - Full WebSocket `setup` / `prompt` / `dtmf` / `interrupt` / `end` lifecycle plus `/health` and `/api/tickets`.
- Docker image build passes; `docker run --rm <image> npm test` passes **6/6** inside the production image.
- Local end-to-end simulator run: water leak in Unit 4A created `FL-1003` as `urgent` / `plumbing` / `Unit 4A`; `FL-1001` status lookup returned its scheduled callback; a callback was scheduled; goodbye produced the `end` handoff. See `docs/screenshots/`.
- Not yet done: public HTTPS + WebSocket deployment, a real Twilio number/webhook, and the live-call demo video. Those are the remaining manual/human-approved steps.

## Demo Video (< 3 minutes, public YouTube)
- YouTube link: **[TO BE ADDED after recording]**
- Script: `docs/DEMO_SCRIPT.md` (target 2:30).
- Required: a **live Twilio call working within the first 10–15 seconds**; show the urgent leak ticket, status lookup, DTMF, barge-in/interrupt, callback scheduling, and goodbye.
- The voice explaining the project must be yours (the entrant), not AI-generated. Do not use copyrighted music.
- The browser simulator at `/` is a fallback/rehearsal only; the official video must show the live call.

## Testing Access & Phone Number
- Twilio phone number for judges to dial: **[TO BE ADDED after trial/number provisioning]**
- Hosted simulator/trigger: `https://<your-host>/` (browser console; not a substitute for the live call in the official video).
- Test instructions: `docs/LIVE_TESTING.md` (Twilio console webhook setup, endpoint checks, live call script, signature troubleshooting, known limitations).
- Note: tickets are in-memory and reset on restart/redeploy; seed tickets `FL-1001` / `FL-1002` are recreated on boot and new tickets start at `FL-1003`.

## Repository
https://github.com/rishn1920/fieldline-voice-agent
License: Apache-2.0 (see `LICENSE` at the repo root).

## Submission Checklist
- [ ] Twilio free trial or $25 promo credit claimed; voice-capable number provisioned.
- [ ] FieldLine deployed to a free HTTPS + WebSocket host (Render free tier or equivalent) with approval.
- [ ] `TWILIO_AUTH_TOKEN` set as a host secret (not in chat/logs/repo).
- [ ] Twilio number’s “A call comes in” webhook set to `https://<host>/twiml` (HTTP POST).
- [ ] Live test call completed per `docs/LIVE_TESTING.md`; greeting, ticket, DTMF, interrupt, status, callback, and goodbye verified.
- [ ] Demo video recorded (< 3 min, live call in first 10–15 s, entrant’s own voice) and uploaded public to YouTube.
- [ ] Devpost submission completed on Track 1 with title, description, GitHub URL, phone number/testing instructions, and YouTube link.
- [ ] Submission confirmation verified; outcome and final ₹0 spend recorded in Axiom OS.

## Video Script (short form)
1. **0:00–0:12:** Live call answers with the AI-disclosure greeting.
2. **0:12–0:45:** Report an urgent water leak in Unit 4A → show `FL-1003`, `urgent`, `plumbing` in the Live Dispatch Queue.
3. **0:45–1:15:** Check `FL-1001` status; press `2` and say `FL-1003`; demonstrate barge-in.
4. **1:15–1:45:** Schedule a callback for `FL-1003` tomorrow at 2 PM → show status `scheduled`.
5. **1:45–2:05:** Say goodbye → show the clean `end` handoff and the ticket remaining in the queue.
6. **2:05–2:30:** Quick architecture/trust walkthrough: `/twiml`, `/ws`, HMAC-SHA1 signature verification, optional LLM, ₹0 deterministic mode.