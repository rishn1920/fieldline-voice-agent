import { TicketStore } from "./ticket-store.js";

const STATUS_INTENT = /\b(status|check|track|update on|where is|lookup|look up)\b/i;
const CALLBACK_INTENT = /\b(callback|call back|schedule|appointment|reschedule|call me)\b/i;
const GOODBYE_INTENT = /\b(bye|goodbye|that's all|thanks that's it|hang up|no thanks)\b/i;
const HUMAN_INTENT = /\b(human|operator|person|representative|manager|agent)\b/i;

function extractLocation(text) {
  const m = String(text || "").match(/\b(unit|apt|apartment|suite|floor|room|lobby|building)\s+[a-z0-9-]+/i);
  return m ? m[0] : "Unspecified";
}

function extractTimeSlot(text) {
  const m = String(text || "").match(/\b(today|tomorrow|monday|tuesday|wednesday|thursday|friday|saturday|sunday)(?:\s+(?:at\s+)?(\d{1,2}(?::\d{2})?\s*(?:am|pm)?|morning|afternoon|evening))?/i);
  if (m) return m[0].replace(/\s+/g, " ").trim();
  const t = String(text || "").match(/\b\d{1,2}(?::\d{2})?\s*(?:am|pm)\b/i);
  return t ? t[0].trim() : null;
}

/**
 * FieldLine real-time Voice AI Agent.
 * - Executes deterministic triage, ticket creation, status lookup, and callback scheduling.
 * - Optional OpenAI-compatible LLM integration when LLM_API_KEY is configured.
 * - Runs completely offline (Rs 0 spend) when LLM_API_KEY is unset.
 */
export class FieldLineAgent {
  constructor(ticketStore, options = {}) {
    this.store = ticketStore;
    this.llmBaseUrl = options.llmBaseUrl ?? process.env.LLM_BASE_URL ?? "";
    this.llmApiKey = options.llmApiKey ?? process.env.LLM_API_KEY ?? "";
    this.llmModel = options.llmModel ?? process.env.LLM_MODEL ?? "alibaba/qwen3.8-flash";
  }

  async handleTurn(session, userText) {
    const clean = String(userText || "").trim();
    if (!clean) {
      return {
        reply: "Sorry, I didn't catch that. You can describe an issue, give a ticket number like FL-1001, or ask for a callback.",
        action: null,
        endCall: false,
      };
    }

    session.history.push({ role: "user", content: clean });

    // 1. Deterministic goodbye
    if (GOODBYE_INTENT.test(clean)) {
      const reply = "Thanks for calling FieldLine Dispatch. Your details are saved, and a technician will follow up if needed. Goodbye!";
      session.history.push({ role: "assistant", content: reply });
      return { reply, action: { type: "end_call" }, endCall: true };
    }

    // 2. Human handoff request
    if (HUMAN_INTENT.test(clean)) {
      const reply = "I understand you'd like to speak with a human dispatcher. For urgent safety issues, please hang up and dial local emergency services. Otherwise, I can log a priority callback ticket for our on-call coordinator—just share a brief description and best time to reach you.";
      session.history.push({ role: "assistant", content: reply });
      return { reply, action: { type: "human_handoff_offer" }, endCall: false };
    }

    // 3. Ticket status lookup
    const ticketId = TicketStore.extractTicketId(clean) || (CALLBACK_INTENT.test(clean) ? session.lastTicketId : null);
    if (ticketId && STATUS_INTENT.test(clean)) {
      const found = this.store.get(ticketId);
      if (!found) {
        const reply = `I couldn't find ticket ${ticketId}. Please double-check the four digits after F-L, or describe a new issue to log a ticket.`;
        session.history.push({ role: "assistant", content: reply });
        return { reply, action: { type: "lookup_miss", ticketId }, endCall: false };
      }
      session.lastTicketId = found.id;
      const slotPart = found.callbackSlot ? ` Scheduled callback: ${found.callbackSlot}.` : "";
      const reply = `Ticket ${found.id} is currently ${found.status} with ${found.priority} priority for ${found.category}: "${found.summary}".${slotPart} Anything else I can help with?`;
      session.history.push({ role: "assistant", content: reply });
      return { reply, action: { type: "ticket_lookup", ticket: found }, endCall: false };
    }

    // 4. Schedule callback on existing/last ticket
    if (CALLBACK_INTENT.test(clean) && ticketId) {
      const slot = extractTimeSlot(clean) || "Tomorrow morning";
      const updated = this.store.scheduleCallback(ticketId, slot);
      if (updated) {
        session.lastTicketId = updated.id;
        const reply = `Done—I scheduled a callback for ticket ${updated.id} for ${updated.callbackSlot}. Is there anything else I can assist with?`;
        session.history.push({ role: "assistant", content: reply });
        return { reply, action: { type: "callback_scheduled", ticket: updated }, endCall: false };
      }
    }

    // 5. Log a new dispatch ticket from any issue description
    const priority = TicketStore.classifyPriority(clean);
    const category = TicketStore.detectCategory(clean);
    const location = extractLocation(clean);
    const callbackSlot = extractTimeSlot(clean);
    const looksLikeIssue =
      clean.split(/\s+/).length >= 3 ||
      priority === "urgent" ||
      priority === "high" ||
      category !== "general";

    if (looksLikeIssue) {
      const created = this.store.create({
        caller: session.from || "unknown",
        category,
        summary: clean,
        location,
        callbackSlot,
        status: callbackSlot ? "scheduled" : "open",
      });
      session.lastTicketId = created.id;

      let safetyPrefix = "";
      if (/\bgas\b|\bsmoke\b|\bfire\b|\bspark\b/i.test(clean)) {
        safetyPrefix = "If you are in immediate danger, please leave the area and call local emergency services right away. ";
      }

      const defaultReply = `${safetyPrefix}I've logged ticket ${created.id} as ${created.priority} priority under ${created.category}${created.location !== "Unspecified" ? ` for ${created.location}` : ""}.${created.callbackSlot ? ` I also noted a callback for ${created.callbackSlot}.` : " Would you like to schedule a callback time?"} You can ask for ${created.id} anytime to check its status.`;

      const llmReply = await this.maybePolishWithLlm(session, defaultReply);
      const reply = llmReply || defaultReply;
      session.history.push({ role: "assistant", content: reply });
      return { reply, action: { type: "ticket_created", ticket: created }, endCall: false };
    }

    const fallback = "I can log a maintenance or service ticket, check a ticket status like FL-1001, or schedule a callback. Tell me what's going on.";
    session.history.push({ role: "assistant", content: fallback });
    return { reply: fallback, action: { type: "clarify" }, endCall: false };
  }

  handleDtmf(session, digit) {
    if (digit === "1") {
      const reply = "You pressed 1 for urgent dispatch. Please describe the urgent issue and your unit or location.";
      session.history.push({ role: "assistant", content: reply });
      return { reply, action: { type: "dtmf", digit: "1" }, endCall: false };
    }
    if (digit === "2") {
      const reply = "You pressed 2 to check ticket status. Please say your ticket number, for example F-L 1001.";
      session.history.push({ role: "assistant", content: reply });
      return { reply, action: { type: "dtmf", digit: "2" }, endCall: false };
    }
    if (digit === "0") {
      const reply = "You pressed 0 for callback assistance. Tell me your ticket number and preferred callback window.";
      session.history.push({ role: "assistant", content: reply });
      return { reply, action: { type: "dtmf", digit: "0" }, endCall: false };
    }
    return { reply: `I received keypad digit ${digit}. You can press 1 for urgent dispatch, 2 for ticket status, or just speak.`, action: { type: "dtmf", digit }, endCall: false };
  }

  async maybePolishWithLlm(session, toolSummary) {
    if (!this.llmApiKey || !this.llmBaseUrl) return null;
    try {
      const url = `${this.llmBaseUrl.replace(/\/+$/, "")}/chat/completions`;
      const res = await fetch(url, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${this.llmApiKey}`,
        },
        body: JSON.stringify({
          model: this.llmModel,
          temperature: 0.2,
          max_tokens: 110,
          messages: [
            {
              role: "system",
              content:
                "You are FieldLine Dispatch, a concise, calm AI phone assistant. Rewrite the dispatch confirmation below in 1-2 short spoken sentences. Keep every ticket ID, priority, category, and callback time verbatim. No markdown.",
            },
            { role: "user", content: toolSummary },
          ],
        }),
        signal: AbortSignal.timeout(4500),
      });
      if (!res.ok) return null;
      const data = await res.json();
      const text = data?.choices?.[0]?.message?.content?.trim();
      return text || null;
    } catch {
      return null;
    }
  }
}
