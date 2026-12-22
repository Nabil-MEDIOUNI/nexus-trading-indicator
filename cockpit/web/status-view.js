// The desk's one status (PLATFORM-READY.md block H): the loader in the top bar of every page, the status panel behind it, the
// welcome-back strip after a break, the note of how far a chart's candles reach, and the tab's title. The server chooses the
// level and the headline (GET /api/status, server/status_api.py), so the page and the icon beside the clock never disagree.
// The page asks every 30 seconds, and at once when it comes back (visibilitychange, pageshow, online). When the server does
// not answer, what is on screen stays, marked with the minute of the last answer.
window.DeskStatus = (function () {
  const EVERY_MS = 30000;
  const NO_ANSWER = "The server does not answer. This page asks again every 30 seconds. Start it from the icon beside the clock.";
  const SHAPE = { current: "n", working: "clock", paused: "pause", stopped: "alert" }; // each level its own shape and word
  const ROW_SHAPE = { ...SHAPE, current: "check" }; // a row of the panel says it is fine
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

  // ---- the top bar's loader (2026-12-09, the trader: one place, no second clock, a loader in the top bar that opens the
  // panel). While the first load runs: its step and the share of that step done, each market weighed by its history, and a
  // thin line under the top bar as long as that share. Anything else that needs a look: its shape and word. All current:
  // the check alone, still a way to the panel. The headline is its tip and its words for a screen reader.
  const STEP = { archives: "Archives", trades: "Trades", higher: "Higher candles", repair: "Check", map: "Market map" };
  const STEPS = ["archives", "trades", "higher", "repair", "map"];
  function loading() {
    const j = last && !down && (last.jobs || []).find((x) => x.job === "first-load" && (x.state === "running" || x.state === "paused"));
    if (!j || !STEP[j.step]) return null;
    const share = typeof j.share === "number" ? j.share : j.total ? j.done / j.total : 0;
    return { step: j.step, no: STEPS.indexOf(j.step) + 1, pct: Math.max(0, Math.min(99, Math.floor(share * 100))), paused: j.state === "paused" };
  }
  function paintLine() {
    const btn = $("deskStatusBtn"); if (!btn) return;
    const level = down ? "stopped" : last ? last.level : "";
    btn.dataset.level = level;
    if (down) btn.dataset.down = "1"; else delete btn.dataset.down;
    const load = loading();
    // Inside a system the chip beside the clock says the detector's state and opens this panel (shell.js). So the pill is
    // gone while all is well or only the detector is paused, and otherwise names the part that needs a look. It was a second
    // Paused that looked like the pause button, then a bare check nobody could read (the trader, 22 Dec 2026)
    const inSystem = document.documentElement.classList.contains("in-system"), pausedOnly = inSystem && level === "paused" && !load && !!last;
    const RANK = { stopped: 0, paused: 1, working: 2 };
    const other = pausedOnly ? last.rows.filter((r) => r.level in RANK && r.key !== "detector").sort((a, b) => RANK[a.level] - RANK[b.level])[0] : null;
    const box = $("deskStatus"); if (box) box.hidden = inSystem && !load && !!last && (level === "current" || (pausedOnly && !other));
    const shape = level === "current" ? "check" : SHAPE[other ? other.level : level] || "clock";
    const use = btn.querySelector("use"); if (use) use.setAttribute("href", `#i-${shape}`);
    btn.classList.toggle("quiet", level === "current" && !load);
    say($("deskStatusWord"), down ? "No answer" : other ? rowName(other.key) : last ? last.word : "");
    const pct = $("deskStatusPct"), html = load ? `<span class="desk-status-step">${STEP[load.step]} </span>${load.pct}%` : "";
    if (pct && pct.innerHTML !== html) pct.innerHTML = html;
    const head = plainText(down ? NO_ANSWER : other ? other.text : last ? last.headline : "");
    say($("deskStatusText"), head);
    if (btn.dataset.tip !== head) btn.dataset.tip = head;
    const bar = $("topLoad");
    if (bar) {
      bar.hidden = !load;
      if (load) { bar.firstElementChild.style.width = `${load.pct}%`; bar.dataset.paused = load.paused ? "1" : ""; }
    }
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

  // ---- the status panel: every row with its sentence and its time, the last break, a test alert and the log
  const ROW_NAME = { server: "Server", power: "Power", line: "Line to Kraken", history: "History", map: "Market map", detector: "Detector", alerts: "Alerts", backup: "Backup", tools: "Tools", break: "Last break" };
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
    // the rows are facts only, one table. The actions are one bar at the foot (2026-12-09, the trader: buttons inside the rows
    // squeezed their words into a narrow column, "terrible decision")
    const html = shown.map((r) => `<li class="status-row" data-key="${escRaw(r.key)}" data-level="${escRaw(r.level)}"${r.at ? ` title="Read at ${escRaw(when(r.at, last.at))}"` : ""}>${icon(ROW_SHAPE[r.level] || "clock", "sm")}<span class="status-row-name">${esc(rowName(r.key))}</span><span class="status-row-text">${esc(plainText(r.text))}</span></li>`).join("");
    if (list.dataset.html !== html || !list.firstElementChild) { list.innerHTML = html; list.dataset.html = html; }
    paintLoadBtn(); paintBackupBtn();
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
      <div class="review-dlg-btns status-btns"><button type="button" class="btn" id="statusLoadBtn" hidden></button><button type="button" class="btn" id="statusBackupBtn" hidden>${icon("download", "sm")}<span>Make a backup now</span></button><button type="button" class="btn" id="statusTestBtn">${icon("bell", "sm")}<span>Send a test alert</span></button><button type="button" class="btn" id="statusLogBtn">${icon("list", "sm")}<span>Open the log</span></button></div>`;
    $("statusClose").addEventListener("click", () => d.close());
    $("statusLoadBtn").addEventListener("click", pauseLoad);
    $("statusBackupBtn").addEventListener("click", makeBackup);
    $("statusTestBtn").addEventListener("click", testAlert);
    $("statusLogBtn").addEventListener("click", openLog);
  }
  // ---- the first load's one button (PLATFORM-READY.md block D): pause it, or let it go on
  function loadRow() { return last && !down ? last.rows.find((r) => r.key === "job:first-load") : null; }
  // Make a backup now: only when the desk is ready and none is being made, its tip says why not
  function paintBackupBtn() {
    const btn = $("statusBackupBtn"); if (!btn || !last) return;
    const row = (last.rows || []).find((r) => r.key === "backup");
    const busy = !!(row && /^Making a backup now/.test(row.text));
    // shown only when it can act: the Backup row says when the first comes, and that one is under way
    btn.hidden = down || !last.ready || busy || !row || /^None here/.test(row.text);
    btn.disabled = false;
    if (btn.dataset.tip !== "The history and the market map, copied and checked") btn.dataset.tip = "The history and the market map, copied and checked";
  }
  async function makeBackup() {
    const btn = $("statusBackupBtn"), out = $("statusTest");
    btn.disabled = true; out.hidden = false; out.textContent = "Starting a backup.";
    try {
      const r = await fetch("/api/status/backup", { method: "POST", headers: { "Content-Type": "application/json" }, body: "{}" });
      const got = await r.json().catch(() => null);
      out.textContent = plainText(r.ok ? "The backup starts. Its row says when it is made." : (got && typeof got.error === "string" && got.error) || `The server answered ${r.status}.`);
    } catch (e) { out.textContent = plainText(NO_ANSWER); }
    ask();
  }
  let loadBusy = null; // [words, icon] while a pause or a resume is under way: kept when the row is written again
  function paintLoadBtn() {
    const btn = $("statusLoadBtn"); if (!btn) return;
    if (loadBusy) { btn.disabled = true; label(btn, loadBusy[0], loadBusy[1]); return; }
    btn.disabled = false;
    const row = loadRow(), can = row && (row.level === "working" || row.level === "paused");
    btn.hidden = !can;
    if (!can) return;
    btn.dataset.pause = row.level === "working" ? "1" : "0";
    label(btn, row.level === "working" ? "Pause the first load" : "Resume the first load", row.level === "working" ? "pause" : "play");
  }
  async function pauseLoad() {
    const pause = $("statusLoadBtn").dataset.pause === "1";
    loadBusy = [pause ? "Pausing the first load" : "Resuming the first load", pause ? "pause" : "play"];
    paintLoadBtn();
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
    loadBusy = null;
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

  // ---- the gate (2026-12-09, the trader: "the platform is only usable when all markets are ready"). Until the server says
  // ready (GET /api/status "ready": every market loaded, checked and mapped), every page but Help and Settings shows this
  // one screen in its place: the five steps of the first load, each done, under way with its own words and time left, or
  // next. The address asked stays in the address bar, and its page opens by itself the moment the desk is ready.
  const GATE_STEPS = [["archives", "Kraken's archives"], ["trades", "The last weeks of trades"], ["higher", "The higher candles"], ["repair", "The check against Kraken's own candles"], ["map", "The market map"]];
  const gateFns = [];
  let gateWas = null;
  const isReady = () => !last || last.ready !== false; // no answer yet, or the server down: what was shown stays
  function gateStep(i, at, job) {
    const [key, name] = GATE_STEPS[i];
    const row = (k) => ((last.rows || []).find((r) => r.key === k) || {}).text || "";
    let state = i < at ? "done" : i > at ? "next" : "working", text = i < at ? "Done." : i > at ? "Next." : "";
    if (state === "working") {
      if (job && job.state === "paused") { state = "paused"; text = "Paused by you. Resume it in the status of the desk."; }
      else if (job && job.state === "stopped") { state = "stopped"; text = `Stopped: ${job.reason || "the job ended before its end"}.`; }
      else text = key === "map" ? row("map") : row("history");
    }
    const ic = { done: "check", working: "clock", paused: "pause", stopped: "alert", next: "circle" }[state];
    return `<li class="gate-step" data-state="${state}"><svg class="ic sm" aria-hidden="true" focusable="false"><use href="#i-${ic}"/></svg><span class="gate-step-name">${esc(name)}</span><span class="gate-step-text">${esc(plainText(text))}</span></li>`;
  }
  // after the first load (a break caught up, Kraken silent, a stop): the parts of the status that are not current, in the
  // panel's own words
  function gateRows() {
    const rows = (last.rows || []).filter((r) => r.level !== "current" && !r.key.startsWith("job:") && r.key !== "detector");
    if (!rows.length) return "";
    return `<ul class="gate-steps">${rows.map((r) => `<li class="gate-step" data-state="${r.level === "stopped" ? "stopped" : "working"}"><svg class="ic sm" aria-hidden="true" focusable="false"><use href="#i-${r.level === "stopped" ? "alert" : "clock"}"/></svg><span class="gate-step-name">${esc(rowName(r.key))}</span><span class="gate-step-text">${esc(plainText(r.text))}</span></li>`).join("")}</ul>`;
  }
  function paintGate() {
    const el = $("gateTab"); if (!el || !last) return;
    const job = (last.jobs || []).find((x) => x.job === "first-load");
    const at = job && job.state !== "done" ? GATE_STEPS.findIndex(([k]) => k === job.step) : -1;
    const ends = last.history && last.history.ends ? Object.keys(last.history.ends).length : 0;
    const n = (job && job.total) || ends; // the markets of the list, read from the job or the history, never a guess
    const html = `<div class="gate-head"><span class="empty-state-ic"><svg class="ic" aria-hidden="true" focusable="false"><use href="#i-clock"/></svg></span>
      <h2 class="gate-title" id="gateTitle" tabindex="-1">The desk is getting ready</h2>
      <p class="gate-text">${esc(plainText(`Every page opens when ${n ? `all ${n}` : "all the"} markets are loaded, checked against Kraken, mapped and current.`))}</p></div>
      ${at >= 0 ? `<ol class="gate-steps">${GATE_STEPS.map((_, i) => gateStep(i, at, job)).join("")}</ol>` : gateRows()}
      <div class="gate-btns"><button type="button" class="btn" data-gate-status>${icon("list", "sm")}<span>Open the status</span></button><a class="btn plain" href="/help">${icon("help", "sm")}<span>How it works</span></a></div>`;
    if (el.dataset.html !== html) { el.innerHTML = html; el.dataset.html = html; }
  }
  function paintReady() {
    const ok = isReady();
    document.documentElement.classList.toggle("gated", !ok);
    paintGate();
    // only from the server's answers (no answer yet says nothing), and only on a change: fn(ready, first). A page that opened
    // is never opened again by an answer that only says the same (2026-12-09: a replay opened twice broke)
    if (last && ok !== gateWas) { const first = gateWas === null; gateWas = ok; for (const fn of gateFns) fn(ok, first); }
  }
  document.addEventListener("click", (e) => { if (e.target.closest && e.target.closest("[data-gate-status]")) open(); });

  function paint() { paintLine(); paintStrip(); paintTitle(); paintPanel(); paintReady(); }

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
  document.addEventListener("nexus-context", () => paintLine()); // in or out of a system
  // paused or resumed by his click: the desk's words follow at once, not at the next look. An answer already on its way may
  // be from before the click, so it is let in first
  document.addEventListener("nexus-settings", async () => { if (asking) await asking; ask(); });
  build();
  const btn = $("deskStatusBtn"); if (btn) btn.addEventListener("click", open);
  const badge = document.querySelector("#alertsBtn .badge"); unseen = badge ? Number(badge.textContent) || 0 : 0;
  // the first answer, before the page shows (main.js waits on it a moment), so the strip never pushes the page down
  const first = ask();
  return {
    first, ask, open,
    get ready() { return isReady(); },
    onReady(fn) { gateFns.push(fn); }, // fn(ready, first): the first answer, then each time the desk becomes ready or stops being ready
    get last() { return last; }, get down() { return down; },
    unseen(n) { unseen = n || 0; paintTitle(); },
  };
})();
