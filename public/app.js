const connBadge = document.querySelector("#conn-badge");
const modeBadge = document.querySelector("#mode-badge");
const transcript = document.querySelector("#transcript");
const promptForm = document.querySelector("#prompt-form");
const promptInput = document.querySelector("#prompt-input");
const btnStart = document.querySelector("#btn-start-call");
const btnInterrupt = document.querySelector("#btn-interrupt");
const btnEnd = document.querySelector("#btn-end-call");
const btnSend = document.querySelector("#btn-send");
const btnRefresh = document.querySelector("#btn-refresh");

let ws = null;
let streamingBubble = null;
let streamingText = "";

function escapeHtml(s) {
  return String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
}

function appendMsg(kind, label, text) {
  transcript.querySelector(".empty-msg")?.remove();
  const el = document.createElement("div");
  el.className = `msg msg-${kind}`;
  el.innerHTML = label ? `<span class="msg-label">${escapeHtml(label)}</span>${escapeHtml(text)}` : escapeHtml(text);
  transcript.appendChild(el);
  transcript.scrollTop = transcript.scrollHeight;
  return el;
}

function setConnected(live) {
  connBadge.textContent = live ? "Live WS Call" : "Disconnected";
  connBadge.className = `badge ${live ? "badge-live" : "badge-idle"}`;
  btnStart.disabled = live;
  btnInterrupt.disabled = !live;
  btnEnd.disabled = !live;
  promptInput.disabled = !live;
  btnSend.disabled = !live;
}

async function refreshDashboard() {
  const [healthRes, ticketsRes] = await Promise.all([fetch("/health"), fetch("/api/tickets")]);
  const health = await healthRes.json();
  const data = await ticketsRes.json();

  modeBadge.textContent = health.llmMode === "openai-compatible" ? "LLM: Live API" : "LLM: Local Triage (₹0)";
  document.querySelector("#stat-total").textContent = String(data.stats.total);
  document.querySelector("#stat-urgent").textContent = String(data.stats.urgent);
  document.querySelector("#stat-scheduled").textContent = String(data.stats.scheduled);
  document.querySelector("#stat-calls").textContent = String(data.activeCalls);

  document.querySelector("#ticket-list").innerHTML = data.tickets
    .map(
      (t) => `
      <div class="ticket">
        <div class="ticket-top">
          <strong>${escapeHtml(t.id)} · ${escapeHtml(t.category)}</strong>
          <span class="prio prio-${escapeHtml(t.priority)}">${escapeHtml(t.priority)}</span>
        </div>
        <p>${escapeHtml(t.summary)}</p>
        <div class="ticket-meta">
          Status: <strong>${escapeHtml(t.status)}</strong> · Loc: ${escapeHtml(t.location)}
          ${t.callbackSlot ? ` · Callback: ${escapeHtml(t.callbackSlot)}` : ""}
        </div>
      </div>`
    )
    .join("");

  document.querySelector("#event-list").innerHTML = data.events
    .map((e) => `<li><strong>${escapeHtml(e.type)}</strong> ${e.ticketId ? `(${escapeHtml(e.ticketId)})` : ""} ${e.text ? `— "${escapeHtml(e.text)}"` : ""}</li>`)
    .join("");

  return data.welcomeGreeting;
}

function startCall() {
  const proto = location.protocol === "https:" ? "wss" : "ws";
  ws = new WebSocket(`${proto}://${location.host}/ws`);
  const callSid = `SIM-${Date.now()}`;

  ws.addEventListener("open", async () => {
    setConnected(true);
    appendMsg("sys", "", `Connected (${callSid})`);
    ws.send(JSON.stringify({ type: "setup", callSid, from: "+15550199999", to: "+15550100000" }));
    const greeting = await refreshDashboard();
    if (greeting) appendMsg("agent", "FieldLine AI", greeting);
  });

  ws.addEventListener("message", (event) => {
    const msg = JSON.parse(event.data);
    if (msg.type === "text") {
      if (!streamingBubble) {
        streamingText = "";
        streamingBubble = appendMsg("agent", "FieldLine AI", "");
      }
      streamingText += msg.token || "";
      streamingBubble.innerHTML = `<span class="msg-label">FieldLine AI</span>${escapeHtml(streamingText)}`;
      transcript.scrollTop = transcript.scrollHeight;
      if (msg.last) {
        streamingBubble = null;
        refreshDashboard();
      }
    } else if (msg.type === "end") {
      appendMsg("sys", "", "Call ended by agent.");
      ws?.close();
    } else if (msg.type === "ack" && msg.event === "interrupt") {
      appendMsg("sys", "", "Caller interrupted agent response.");
    }
  });

  ws.addEventListener("close", () => {
    setConnected(false);
    streamingBubble = null;
    ws = null;
    refreshDashboard();
  });
}

btnStart.addEventListener("click", startCall);
btnEnd.addEventListener("click", () => ws?.close());
btnInterrupt.addEventListener("click", () => {
  ws?.send(JSON.stringify({ type: "interrupt", utteranceUntilInterrupt: streamingText }));
  streamingBubble = null;
});
btnRefresh.addEventListener("click", refreshDashboard);

promptForm.addEventListener("submit", (e) => {
  e.preventDefault();
  const text = promptInput.value.trim();
  if (!text || !ws) return;
  appendMsg("caller", "Caller", text);
  ws.send(JSON.stringify({ type: "prompt", voicePrompt: text }));
  promptInput.value = "";
});

document.querySelectorAll("[data-say]").forEach((btn) => {
  btn.addEventListener("click", () => {
    if (!ws) return;
    const text = btn.dataset.say;
    appendMsg("caller", "Caller", text);
    ws.send(JSON.stringify({ type: "prompt", voicePrompt: text }));
  });
});

document.querySelectorAll("[data-dtmf]").forEach((btn) => {
  btn.addEventListener("click", () => {
    if (!ws) return;
    const digit = btn.dataset.dtmf;
    appendMsg("caller", "Caller Keypad", `Pressed ${digit}`);
    ws.send(JSON.stringify({ type: "dtmf", digit }));
  });
});

refreshDashboard();
