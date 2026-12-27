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

## Quick Start

```bash
npm install
npm test
npm start
```

Open `http://localhost:3000/` to test the live Call Simulator & Dispatch Queue.

## Connect a Real Twilio Number (Free Trial / Promo Credits)

1. Expose your server over HTTPS (e.g., `ngrok http 3000` or deploy to a free Node host).
2. In Twilio Console → Phone Numbers → Voice Configuration, set **A call comes in** webhook to `https://<your-host>/twiml` (`HTTP POST`).
3. Dial the number and watch live tickets appear in the Dispatch Queue.

## License

Apache-2.0 (see `LICENSE`).
