# Devpost Submission Draft — Twilio Voice AI Hackathon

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

## Video Script (< 3 minutes)
1. **0:00–0:20:** Start a live call immediately — show/hear the AI-disclosure greeting.
2. **0:20–1:10:** Report an urgent water leak in Unit 4A → show instant ticket creation (`FL-1003`, `urgent`, `plumbing`) in the Dispatch Queue.
3. **1:10–1:45:** Check status of `FL-1003`, demonstrate DTMF keypad navigation and barge-in (`interrupt`).
4. **1:45–2:20:** Schedule a callback for tomorrow at 2 PM, say goodbye, and show the clean `end` handoff payload.
5. **2:20–2:45:** Briefly walk through `/twiml`, `/ws`, HMAC-SHA1 signature verification, and pluggable LLM config.
