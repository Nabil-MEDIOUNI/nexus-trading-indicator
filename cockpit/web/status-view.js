// The desk's one status (PLATFORM-READY.md block H): the footer line of every page, the status panel behind it, the
// welcome-back strip after a break, the note of how far a chart's candles reach, and the tab's title. The server chooses the
// level and the headline (GET /api/status, server/status_api.py), so the page and the icon beside the clock never disagree.
// The page asks every 30 seconds, and at once when it comes back (visibilitychange, pageshow, online). When the server does
// not answer, what is on screen stays, marked with the minute of the last answer.
window.DeskStatus = (function () {
  const EVERY_MS = 30000;
  const NO_ANSWER = "The server does not answer. This page asks again every 30 seconds. Start it from the icon beside the clock.";
  const SHAPE = { current: "n", working: "clock", paused: "pause", stopped: "alert" }; // each level its own shape and word
  const ROW_SHAPE = { ...SHAPE, current: "check" }; // a row of the panel: the Nexus mark is the footer's, a row says it is fine
  const TITLE_WORD = { working: "Working", stopped: "Stopped" }; // the title carries the state when it needs a look
  const B = "Europe/Berlin";
  const hmFmt = new Intl.DateTimeFormat("en-GB", { timeZone: B, hour: "2-digit", minute: "2-digit" });
  const dayFmt = new Intl.DateTimeFormat("en-GB", { timeZone: B, year: "numeric", month: "2-digit", day: "2-digit" });
  const wdFmt = new Intl.DateTimeFormat("en-GB", { timeZone: B, weekday: "short" });
  const dmFmt = new Intl.DateTimeFormat("en-GB", { timeZone: B, day: "numeric", month: "short" });
  let last = null, down = false, timer = 0, unseen = 0, asking = null, lastNow = 0;
  const hm = (ms) => hmFmt.format(new Date(ms));
  // a Berlin time as the server writes it: 14:05 today, Fri 18:02 in the last week, 3 Dec 18:02 before
  function when(ms, now) {
    const t = new Date(ms), n = new Date(now);
    if (dayFmt.format(t) === dayFmt.format(n)) return hm(ms);
    if (Math.abs(n - t) < 7 * 86400000) return `${wdFmt.format(t)} ${hm(ms)}`;
    return `${dmFmt.format(t)} ${hm(ms)}`;
  }
  const say = (el, text) => { if (el && el.textContent !== text) el.textContent = text; };
  // a button's icon and words, written only when they change
  const label = (btn, text, ic) => { const html = `${icon(ic, "sm")}<span>${esc(text)}</span>`; if (btn && btn.innerHTML !== html) btn.innerHTML = html; };

  // ---- the footer line
  function paintLine() {
    const btn = $("deskStatusBtn"); if (!btn) return;
    const level = down ? "stopped" : last ? last.level : "";
    btn.dataset.level = level;
    if (down) btn.dataset.down = "1"; else delete btn.dataset.down;
    const use = btn.querySelector("use"); if (use) use.setAttribute("href", `#i-${SHAPE[level] || "clock"}`);
    say($("deskStatusWord"), down ? "No answer" : last ? last.word : "");
    say($("deskStatusText"), plainText(down ? NO_ANSWER : last ? last.headline : ""));
    const at = $("deskStatusAt");
    if (at) { const ms = last ? last.at : 0; say(at, ms ? (down ? `Last answer ${hm(ms)}` : hm(ms)) : ""); if (ms) at.dateTime = new Date(ms).toISOString(); }
  }

  // ---- the welcome-back strip: one strip at the top, never a window. It closes by itself when every market is current
  function paintStrip() {
    const strip = $("deskStrip"); if (!strip) return;
    const text = down ? `${NO_ANSWER}${last ? ` What you see is from ${hm(last.at)}.` : ""}` : last && last.lastBreak && last.lastBreak.strip ? last.lastBreak.strip : "";
    say($("deskStripText"), plainText(text));
    strip.dataset.kind = down ? "down" : "break";
    strip.hidden = !text;
  }

  // ---- the tab's title: the state when it is not current, and the unseen alerts
  function paintTitle() {
    if (typeof setTitleLead !== "function") return;
    const word = down ? "No answer" : last ? TITLE_WORD[last.level] : "";
    setTitleLead((unseen ? `(${unseen}) ` : "") + (word ? `${word} | ` : ""));
  }

  // ---- a chart of a market that is behind says how far its candles reach
  function paintChart() {
    const note = $("cvReach"); if (!note) return;
    const v = typeof ChartView !== "undefined" && ChartView.view, coin = v && v.coin;
    const ends = (last && last.history && last.history.ends) || {};
    const end = coin && Object.prototype.hasOwnProperty.call(ends, coin) ? ends[coin] : undefined;
    // the stored history, never the chart's candles: the chart shows Kraken's latest while the history loads (2026-12-09,
    // the walk of a fresh clone: "No candles of this market yet" stood over a chart full of candles)
    const text = end === undefined || down ? "" : end ? `History to ${when(end, last.at)}. The rest is loading.` : "No history yet. It is loading.";
    say(note, plainText(text));
    note.hidden = !text;
  }

  // ---- the status panel: every row with its sentence and its time, the last break, a test alert and the log
  const ROW_NAME = { server: "Server", power: "Power", line: "Line to Kraken", history: "History", map: "Market map", detector: "Detector", alerts: "Alerts", tools: "Tools", break: "Last break" };
  function rowName(k) { return ROW_NAME[k] || (k.startsWith("job:") ? (k === "job:first-load" ? "First load" : `Job ${k.slice(4)}`) : k); }
  function paintPanel() {
    const d = $("statusPanel"); if (!d || !d.open) return;
    const list = $("statusRows"), head = $("statusHeadline");
    if (!last) { list.innerHTML = emptyState({ icon: "clock", title: "No status yet", text: down ? NO_ANSWER : "The server has not answered yet." }); return; }
    say(head, plainText(down ? `${NO_ANSWER} The rows are from ${hm(last.at)}.` : `${last.headline} Read at ${hm(last.at)}.`));
    head.dataset.level = down ? "stopped" : last.level;
    // a row its level's shape in its level's colour (a check when current), its name and its words. The time each row was
    // read is its tooltip: the same minute on every row said nothing. The first load's row only when it says something the
    // history's and the map's rows do not (paused or stopped), its button stays (2026-12-09, the trader: "totally horrible")
    const shown = last.rows.filter((r) => !(r.key === "job:first-load" && r.level === "working"));
    list.innerHTML = shown.map((r) => `<li class="status-row" data-key="${escRaw(r.key)}" data-level="${escRaw(r.level)}"${r.at ? ` title="Read at ${escRaw(when(r.at, last.at))}"` : ""}>${icon(ROW_SHAPE[r.level] || "clock", "sm")}<span class="status-row-name">${esc(rowName(r.key))}</span><span class="status-row-text">${esc(plainText(r.text))}</span></li>`).join("");
    paintLoadBtn();
    const b = last.lastBreak, more = $("statusBreak");
    more.hidden = !b;
    if (b) more.textContent = plainText([b.readBack, b.notRead].filter(Boolean).join(" "));
  }
  function build() {
    const d = $("statusPanel"); if (!d || d.dataset.built) return;
    d.dataset.built = "1";
    // the title and its close icon on one line, the facts, then each action as a button with its icon and its own words
    // (2026-12-09, the trader: "buttons that have a specific, obvious role ... more modern in using icon buttons")
    d.innerHTML = `<div class="status-top"><h3 id="statusPanelTitle" tabindex="-1" autofocus>Status of the desk</h3><button type="button" class="icon-btn sm" id="statusClose" aria-label="Close" data-tip="Close (Esc)" data-tip-align="left">${icon("x", "sm")}</button></div>
      <p class="status-head" id="statusHeadline"></p>
      <ul class="status-rows" id="statusRows"></ul>
      <p class="status-break" id="statusBreak" hidden></p>
      <p class="status-test" id="statusTest" role="status" hidden></p>
      <pre class="status-log" id="statusLog" tabindex="0" aria-label="The server's log, its last lines" hidden></pre>
      <div class="review-dlg-btns status-btns"><button type="button" class="btn" id="statusLoadBtn" hidden></button><button type="button" class="btn" id="statusLogBtn">${icon("list", "sm")}<span>Open the log</span></button><button type="button" class="btn" id="statusTestBtn">${icon("bell", "sm")}<span>Send a test alert</span></button></div>`;
    $("statusClose").addEventListener("click", () => d.close());
    $("statusTestBtn").addEventListener("click", testAlert);
    $("statusLogBtn").addEventListener("click", openLog);
    $("statusLoadBtn").addEventListener("click", pauseLoad);
  }
  // ---- the first load's one button (PLATFORM-READY.md block D): pause it, or let it go on
  function loadRow() { return last && !down ? last.rows.find((r) => r.key === "job:first-load") : null; }
  function paintLoadBtn() {
    const btn = $("statusLoadBtn"); if (!btn) return;
    const row = loadRow(), can = row && (row.level === "working" || row.level === "paused");
    btn.hidden = !can;
    if (!can || btn.dataset.busy) return;
    btn.dataset.pause = row.level === "working" ? "1" : "0";
    label(btn, row.level === "working" ? "Pause the first load" : "Resume the first load", row.level === "working" ? "pause" : "play");
  }
  async function pauseLoad() {
    const btn = $("statusLoadBtn"), pause = btn.dataset.pause === "1";
    btn.disabled = true; btn.dataset.busy = "1";
    label(btn, pause ? "Pausing the first load" : "Resuming the first load", pause ? "pause" : "play");
    const from = pause ? "working" : "paused";
    try {
      const r = await fetch("/api/history/first-load", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ pause }) });
      if (!r.ok) throw new Error(String(r.status));
      // the job ends at its next call to Kraken: the button waits for the status to say so, 30 seconds at most
      for (let i = 0; i < 20; i++) {
        await ask();
        const row = loadRow();
        if (!row || row.level !== from) break;
        await new Promise((ok) => setTimeout(ok, 1500));
      }
    } catch (e) { /* the next answer of the status says where it stands */ }
    delete btn.dataset.busy; btn.disabled = false;
    await ask();
  }
  function open() {
    build();
    const d = $("statusPanel"); if (!d) return;
    if (!d.open) { d.showModal(); $("statusPanelTitle").focus(); } // the title, never a focus ring around the close icon
    paintPanel(); ask();
  }
  const WAY = { toast: "This computer", computer: "This computer", phone: "The phone" };
  async function testAlert() {
    const btn = $("statusTestBtn"), out = $("statusTest");
    btn.disabled = true; out.hidden = false; out.textContent = "Sending a test alert.";
    try {
      const r = await fetch("/api/alerts/test", { method: "POST", headers: { "Content-Type": "application/json" }, body: "{}" });
      const got = r.ok ? await r.json() : null;
      if (!got) throw new Error(String(r.status));
      out.textContent = plainText(Object.entries(got.ways || {}).map(([w, v]) => `${WAY[w] || w}: ${v.state === "sent" ? "sent" : v.state === "off" ? "off" : "failed"}${v.why ? `. ${String(v.why).replace(/\.$/, "")}` : ""}.`).join(" ") || "Sent.");
    } catch (e) {
      out.textContent = plainText(NO_ANSWER);
    } finally { btn.disabled = false; }
  }
  async function openLog() {
    const pre = $("statusLog");
    try {
      const r = await fetch("/api/status/log", { cache: "no-store" });
      const got = r.ok ? await r.json() : null;
      if (!got) throw new Error(String(r.status));
      pre.textContent = got.lines.length ? got.lines.join("\n") : `The log is empty. Its file: ${got.path}`;
    } catch (e) { pre.textContent = plainText(NO_ANSWER); }
    pre.hidden = false; pre.scrollTop = pre.scrollHeight;
  }

  function paint() { paintLine(); paintStrip(); paintTitle(); paintChart(); paintPanel(); }

  // ---- asking: every 30 seconds, and at once when the page comes back
  async function ask() {
    if (asking) return asking;
    asking = (async () => {
      try {
        const r = await fetch("/api/status", { cache: "no-store" });
        if (!r.ok) throw new Error(String(r.status));
        last = await r.json(); down = false;
      } catch (e) { down = true; } // what is on screen stays: the line says since when
      lastNow = performance.now(); // the time that passed, never the time of day: a clock set back still asks
      paint();
      clearTimeout(timer); timer = setTimeout(ask, EVERY_MS);
    })();
    try { await asking; } finally { asking = null; }
  }
  function back() {
    if (document.hidden) return;
    ask();
    // every view that listens for the page coming back asks too: one event for the three ways back
    document.dispatchEvent(new Event("visibilitychange"));
  }
  document.addEventListener("visibilitychange", () => { if (!document.hidden && performance.now() - lastNow > 1000) ask(); });
  window.addEventListener("pageshow", (e) => { if (e.persisted) back(); });
  window.addEventListener("online", back);
  build();
  const sym = $("cvSymText"); if (sym) new MutationObserver(paintChart).observe(sym, { childList: true, characterData: true, subtree: true }); // another coin on the chart
  const btn = $("deskStatusBtn"); if (btn) btn.addEventListener("click", open);
  const badge = document.querySelector("#alertsBtn .badge"); unseen = badge ? Number(badge.textContent) || 0 : 0;
  // the first answer, before the page shows (main.js waits on it a moment), so the strip never pushes the page down
  const first = ask();
  return {
    first, ask, open,
    get last() { return last; }, get down() { return down; },
    unseen(n) { unseen = n || 0; paintTitle(); },
    chartMoved: paintChart,
  };
})();
