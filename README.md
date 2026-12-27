# FieldLine — Twilio ConversationRelay Voice AI Dispatch

**Track 1: The Voice AI Agent** entry for the [Twilio Voice AI Hackathon](https://twilio.devpost.com/) (deadline: Jan 26, 2027, 6:30 AM IST).

## What It Does

FieldLine is a real-time AI phone dispatch hotline built with **Twilio ConversationRelay**:
- **Transparent AI-Disclosure Greeting** on every call (`WELCOME_GREETING`).
- **Real-time Voice Turn-Taking & Barge-In** via WebSocket (`setup`, `prompt`, `dtmf`, `interrupt`, streaming `text` tokens, and `end`).
- **Deterministic Triage & Ticket Management:** classifies priority (`urgent` / `high` / `normal`), detects category (`plumbing`, `electrical`, `hvac`, `access`, `connectivity`), extracts location & callback slot, checks existing ticket status (`FL-XXXX`), and includes emergency safety guidance for gas/smoke/fire/spark reports.
- **Zero-Spend Local Mode + Pluggable LLM:** works offline with deterministic triage when `LLM_API_KEY` is unset, or connects to any OpenAI-compatible LLM endpoint (Otari, OpenRouter, OpenAI, Groq, Ollama) when configured.
- **Live Browser Simulator & Dispatch Console** at `/` speaking the exact `/ws` ConversationRelay protocol.
- **Twilio Signature Verification** (`X-Twilio-Signature` HMAC-SHA1) when `TWILIO_AUTH_TOKEN` is set.

## How It Works

```mermaid
flowchart LR
  subgraph Phone["Telephone network"]
    C[Caller]
  end

  subgraph Twilio["Twilio"]
    N[Phone number<br/>voice webhook]
    R[ConversationRelay<br/>media + WebSocket]
  end

  subgraph App["FieldLine app (Node.js)"]
    S[HTTP server<br/>/twiml · /health · /api/tickets]
    A[FieldLineAgent<br/>triage + ticket logic]
    T[(TicketStore<br/>in-memory)]
    L[Optional LLM<br/>OpenAI-compatible]
  end

  subgraph Browser["Browser console"]
    D[Call simulator +<br/>dispatch queue]
  end

  C -->|call| N
  N -->|POST /twiml (TwiML)| S
  S -->|ConversationRelay<br/>wss://host/ws| R
  R <-->|audio + turn events| C
  S --> A
  A --> T
  A -.->|optional| L
  S -->|GET /api/tickets| D
```

A call arrives at Twilio, which requests `POST /twiml`. The server returns ConversationRelay TwiML with an AI-disclosure greeting and a `wss://` URL. Twilio opens that WebSocket and streams caller audio and turn events; the server runs `FieldLineAgent`, which classifies priority/category, extracts location and callback windows, writes a ticket to `TicketStore`, and returns streamed text. The browser console at `/` uses the same `/ws` protocol for the live simulator and reads `/api/tickets` for the dispatch queue. When `LLM_API_KEY` is set, `FieldLineAgent` can polish its spoken confirmation through any OpenAI-compatible `/chat/completions` endpoint; without it, deterministic triage runs at ₹0 spend.

## Quick Start

```bash
npm install
npm test
npm start
```

Open `http://localhost:3000/` to test the live Call Simulator & Dispatch Queue.

## Deploy to a Free HTTPS + WebSocket Host

FieldLine needs a public HTTPS origin and a persistent WebSocket. Render's free web service supports both; `render.yaml` is included.

1. Push this repo to GitHub (the repo is already public: https://github.com/rishn1920/fieldline-voice-agent).
2. In Render, create a new Web Service and connect the repo (or use `render.yaml` as the blueprint).
3. Settings:
   - Runtime: Node
   - Build command: `npm ci`
   - Start command: `node src/server.js`
   - Health check path: `/health`
   - Plan: Free
4. Environment variables:
   - `TWILIO_AUTH_TOKEN` — secret; set only when using a real Twilio number. Leave it unset for local/simulated mode.
   - Optional `LLM_API_KEY`, `LLM_BASE_URL`, `LLM_MODEL` for natural-language polish. Leave them unset for ₹0 deterministic triage.
   - Do not set `PUBLIC_HOST` behind Render/Railway: the server derives the public host from `X-Forwarded-Proto` and the `Host` header.
5. Deploy, then verify:
   - `curl https://<service>.onrender.com/health` returns `{"ok":true,...}`.
   - `curl -X POST https://<service>.onrender.com/twiml -d 'From=%2B15550001111'` returns ConversationRelay TwiML.
   - The browser console at `/` connects to `wss://<service>/ws`.
6. Free services sleep after inactivity, so the first request may take ~30 seconds. Tickets are in-memory and reset on restart/redeploy; keep the service awake during a demo or judging window if possible. See `docs/LIVE_TESTING.md` for the full call test.

## Connect a Real Twilio Number (Free Trial / Promo Credits)

1. Deploy the server to a free HTTPS + WebSocket host (see the section above), or expose local port 3000 with `ngrok http 3000`.
2. In Twilio Console → Phone Numbers → your number → Voice Configuration, set **A call comes in** to `https://<your-host>/twiml` (`HTTP POST`).
3. Dial the number and follow `docs/LIVE_TESTING.md` for the full test script: AI-disclosure greeting, urgent leak ticket, DTMF, barge-in, status lookup, callback, and goodbye.
4. Watch live tickets appear in the Dispatch Queue at `https://<your-host>/`.

Note: tickets live in memory and reset when the service restarts or redeploys. Seed tickets `FL-1001` and `FL-1002` are created on every boot, so new tickets start at `FL-1003`.

## License

Apache-2.0 (see `LICENSE`).
