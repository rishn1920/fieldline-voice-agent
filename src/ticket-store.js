// In-memory ticket & dispatch store with deterministic priority triage.
// Zero database dependency required for hackathon demo / free-tier deployment.

const URGENT_KEYWORDS = /\b(leak|flood|burst|gas|smoke|fire|spark|power out|outage|locked out|emergency|urgent|broken pipe|no heat|no water)\b/i;
const HIGH_KEYWORDS = /\b(ac|air conditioning|fridge|refrigerator|heater|water heater|internet|wifi|server down|elevator|security|alarm)\b/i;
const TICKET_ID_RE = /\b(FL-\d{4})\b/i;

export class TicketStore {
  constructor() {
    this.tickets = new Map();
    this.nextSeq = 1001;
    this.seed();
  }

  seed() {
    this.create({
      caller: "+15550101204",
      category: "plumbing",
      summary: "Slow kitchen sink drain in Unit 2B",
      location: "Unit 2B",
      callbackSlot: "Tomorrow 10:00 AM",
      status: "scheduled",
    });
    this.create({
      caller: "+15550108841",
      category: "electrical",
      summary: "Lobby motion light flickering after sunset",
      location: "Main Lobby",
      callbackSlot: "Today 5:30 PM",
      status: "dispatched",
    });
  }

  static classifyPriority(text) {
    if (URGENT_KEYWORDS.test(text)) return "urgent";
    if (HIGH_KEYWORDS.test(text)) return "high";
    return "normal";
  }

  static detectCategory(text) {
    const t = String(text || "").toLowerCase();
    if (/water|pipe|leak|flood|sink|drain|toilet|plumb/.test(t)) return "plumbing";
    if (/power|light|outlet|breaker|spark|electric|wire/.test(t)) return "electrical";
    if (/heat|ac|hvac|thermostat|air condition|furnace/.test(t)) return "hvac";
    if (/lock|key|door|gate|alarm|security/.test(t)) return "access";
    if (/wifi|internet|network|router|server/.test(t)) return "connectivity";
    return "general";
  }

  static extractTicketId(text) {
    const m = String(text || "").match(TICKET_ID_RE);
    return m ? m[1].toUpperCase() : null;
  }

  create({ caller = "unknown", category, summary, location = "Unspecified", callbackSlot = null, status = "open" }) {
    const id = `FL-${this.nextSeq++}`;
    const resolvedCategory = category || TicketStore.detectCategory(summary);
    const priority = TicketStore.classifyPriority(summary);
    const ticket = {
      id,
      caller,
      category: resolvedCategory,
      priority,
      summary: String(summary || "").trim().slice(0, 280),
      location: String(location || "Unspecified").trim().slice(0, 120),
      callbackSlot: callbackSlot ? String(callbackSlot).trim().slice(0, 80) : null,
      status,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };
    this.tickets.set(id, ticket);
    return { ...ticket };
  }

  get(id) {
    const key = String(id || "").trim().toUpperCase();
    const ticket = this.tickets.get(key);
    return ticket ? { ...ticket } : null;
  }

  list() {
    return [...this.tickets.values()]
      .sort((a, b) => (a.createdAt < b.createdAt ? 1 : -1))
      .map((t) => ({ ...t }));
  }

  scheduleCallback(id, slot) {
    const key = String(id || "").trim().toUpperCase();
    const ticket = this.tickets.get(key);
    if (!ticket) return null;
    ticket.callbackSlot = String(slot || "").trim().slice(0, 80);
    ticket.status = "scheduled";
    ticket.updatedAt = new Date().toISOString();
    return { ...ticket };
  }

  stats() {
    const all = this.list();
    return {
      total: all.length,
      urgent: all.filter((t) => t.priority === "urgent").length,
      high: all.filter((t) => t.priority === "high").length,
      open: all.filter((t) => t.status === "open").length,
      scheduled: all.filter((t) => t.status === "scheduled").length,
      dispatched: all.filter((t) => t.status === "dispatched").length,
    };
  }
}
