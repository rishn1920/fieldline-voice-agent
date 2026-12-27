# FieldLine — Demo Video Script (< 3 minutes)

Target runtime: **2:30**. The video must show a **live Twilio call working within the first 10–15 seconds**. The voice explaining the project must be yours (the entrant), not AI-generated narration. Record the call audio and screen at 1080p; avoid copyrighted music.

## Before you record

- Use the deployed HTTPS URL, not localhost.
- Have the browser console open at `https://<your-host>/` with the dispatch queue visible.
- Dial the Twilio number from a phone that can be recorded (or use a second recording device).
- Know the seeded tickets: `FL-1001` (plumbing, scheduled) and `FL-1002` (electrical, dispatched). A new leak will create `FL-1003`.
- Do not redeploy during the recording; tickets are in-memory.
- If the live call drops, stop the recording, fix the issue, and start again. Do not patch in a simulator clip and present it as a live call.

## Shot list

### 0:00–0:12 — Live call answers
- **Show/do:** Dial the number. Let the AI-disclosure greeting play. Hold the phone near the recorder or use the call audio.
- **Say (your voice):** “This is FieldLine, a real-time AI dispatch hotline built on Twilio ConversationRelay. I'm going to call it now and show a live triage.”
- **On screen:** The call connecting/answering, and the browser console ready behind you (do not show setup screens).

### 0:12–0:45 — Urgent leak creates a ticket
- **Say (caller):** “There is a water leak under the sink in Unit 4A.”
- **Say (your voice, over the call or in a cutaway):** “The agent detects an urgent plumbing issue, extracts Unit 4A, and creates a ticket.”
- **Show:** The agent's reply with `FL-1003`, `urgent`, `plumbing`, `Unit 4A`. Cut to the browser's Live Dispatch Queue; `FL-1003` should be first with `URGENT`.
- **Keep it live:** Leave the call open while you switch to the browser; do not pause the call.

### 0:45–1:15 — Status lookup and DTMF
- **Say (caller):** “Check status of FL-1001.”
- **Show:** The agent reads back `FL-1001` as scheduled/normal/plumbing with its callback slot.
- **Say (caller):** Press `2` on the keypad, then say “FL-1003”.
- **Show:** The DTMF acknowledgement and the `FL-1003` status. If the call audio makes keypad input unclear, show the browser's DTMF button as a supplement, but the live call should be the primary evidence.
- **Optional:** Interrupt the agent mid-sentence with “Stop” and show it recovers.

### 1:15–1:45 — Callback scheduling
- **Say (caller):** “Schedule a callback tomorrow at 2 pm for FL-1003.”
- **Show:** The agent confirms the callback; the ticket status changes to `scheduled` and the callback slot appears in the queue.
- **Say (your voice):** “The agent keeps the ticket state consistent and tells the caller exactly what changed.”

### 1:45–2:05 — Goodbye and clean handoff
- **Say (caller):** “Thanks, goodbye.”
- **Show:** The agent closes the call; the browser shows the call ended and the handoff payload.
- **Say (your voice):** “The call ends cleanly, and the ticket remains in the dispatch queue.”

### 2:05–2:30 — Architecture and trust (quick cutaway)
- **Show:** The browser console's “Connect Your Real Twilio Number” panel, or a simple diagram of Caller → Twilio → `POST /twiml` → ConversationRelay `wss://.../ws` → `FieldLineAgent` → `TicketStore` / optional LLM.
- **Say (your voice):** “Twilio handles voice and turn-taking. The server verifies the Twilio signature, runs deterministic triage at zero spend, and can optionally polish with any OpenAI-compatible LLM. The public browser console uses the same WebSocket protocol.”
- **Do not** show API keys, `.env` contents, or Twilio Account SID/Auth Token.

## Expected outputs

| Step | Expected |
|---|---|
| Greeting | “Hi, you've reached FieldLine Dispatch. I'm an AI voice assistant…” |
| Leak | `FL-1003` · `urgent` · `plumbing` · `Unit 4A` · status `open` |
| Status FL-1001 | `FL-1001` · `scheduled` · `normal` · `plumbing` · “Slow kitchen sink drain in Unit 2B” · “Tomorrow 10:00 AM” |
| Callback | `FL-1003` status `scheduled` · callback “Tomorrow 2 PM” (or the exact slot the agent parsed) |
| Goodbye | `end` event with handoff data; call closed |

Ticket IDs depend on how many tickets were created since the last boot. The server seeds `FL-1001` and `FL-1002` on every start, so the first new ticket is `FL-1003`. If you restarted the deployment, the IDs reset; use whatever the current run produces and update the table.

## Fallback only

If the live Twilio number is unavailable, the browser simulator at `/` can demonstrate the same `/ws` protocol and ticket flow. Label it clearly as a simulator. For the official submission, the live call is required; use the simulator only for troubleshooting or as a supplementary clip.