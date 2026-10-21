// The shell's helpers (D93): one tooltip layer above the page and the killzone now in the top bar.
(function () {
  const $ = (id) => document.getElementById(id);

  // ---- one tooltip layer: a [data-tip] element's words, placed inside the window (below its element, above when there is no
  // room, to the right for the drawing toolbar), never cut by a panel that hides its overflow (the CSS tooltips were)
  const layer = $("tipLayer");
  let cur = null, timer = 0, leave = 0;
  function hide() { clearTimeout(timer); if (layer) layer.hidden = true; }
  function place(el) {
    const text = el && el.isConnected && el.getAttribute("data-tip");
    if (!layer || !text) { hide(); return; }
    layer.textContent = text; layer.hidden = false; layer.style.left = "0px"; layer.style.top = "0px";
    layer.classList.toggle("held", el.classList.contains("info-i")); // an info tip can be hovered and read
    const r = el.getBoundingClientRect(), t = layer.getBoundingClientRect(), m = 8, vw = window.innerWidth, vh = window.innerHeight;
    let x, y;
    if (el.getAttribute("data-tip-align") === "right") {
      x = r.right + 8; y = r.top + r.height / 2 - t.height / 2;
      if (x + t.width > vw - m) x = r.left - 8 - t.width;
    } else {
      x = r.left + r.width / 2 - t.width / 2; y = r.bottom + 6;
      if (el.classList.contains("tip-up") || y + t.height > vh - m) y = r.top - 6 - t.height;
      if (y < m) y = r.bottom + 6;
    }
    layer.style.left = `${Math.round(Math.max(m, Math.min(vw - m - t.width, x)))}px`;
    layer.style.top = `${Math.round(Math.max(m, Math.min(vh - m - t.height, y)))}px`;
  }
  document.addEventListener("pointerover", (e) => {
    if (layer && layer.contains(e.target)) { clearTimeout(leave); return; } // D156: on the tip itself it stays
    const el = e.target.closest ? e.target.closest("[data-tip]") : null;
    if (el === cur) { clearTimeout(leave); return; } // back on its element: it stays
    if (!el) return; // off the element: the leave timer decides (a second for an info tip), so the pointer can reach the tip
    clearTimeout(leave); cur = el; hide();
    timer = setTimeout(() => place(el), 300);
  });
  // D156: a tooltip stays long enough to read: it waits 250 ms before it goes, and an info tip (.info-i) stays while the pointer
  // is on the tip itself, so a longer text can be read in peace
  document.addEventListener("pointerout", (e) => {
    if (!cur || (e.relatedTarget && (cur.contains(e.relatedTarget) || (layer && layer.contains(e.relatedTarget))))) return;
    const was = cur; clearTimeout(leave);
    leave = setTimeout(() => { if (cur === was && !(layer && layer.matches(":hover"))) { cur = null; hide(); } }, was.classList.contains("info-i") ? 1000 : 250); // an info tip stays a second
  });
  if (layer) layer.addEventListener("pointerleave", () => { cur = null; hide(); });
  document.addEventListener("focusin", (e) => { const el = e.target.closest ? e.target.closest("[data-tip]") : null; if (el && el.matches(":focus-visible")) { cur = el; place(el); } });
  document.addEventListener("focusout", () => { cur = null; hide(); });
  document.addEventListener("pointerdown", hide, true);
  window.addEventListener("scroll", hide, true);
  document.addEventListener("keydown", (e) => { if (e.key === "Escape") hide(); });
  window.NexusTip = { place, hide };

  // ---- the killzone now: the one running and its time left, or the next one and when it starts (the trader trades by session)
  const pill = $("kzPill");
  function tick() {
    if (!pill || !window.NexusKillzones) return;
    const now = Date.now(), b = NexusKillzones.board(now), a = b.find((w) => w.status === "active"), n = b.find((w) => w.status === "upcoming");
    const t = a || n;
    pill.textContent = t ? `${t.name} ${t.countdownText}` : `London tomorrow ${NexusKillzones.board(now + 86400000)[0].startText}`;
    pill.classList.toggle("on", !!a);
    pill.setAttribute("aria-label", a ? `Killzone ${a.name} now, it ${a.countdownText}` : `No killzone now. ${pill.textContent}`);
  }
  tick(); setInterval(tick, 20000);
})();

// D154: the top bar's real height (it wraps to two lines on a phone) for every layout that sits under it: the rail, Live's card
(function () {
  const bar = document.querySelector(".topbar"); if (!bar) return;
  const set = () => document.documentElement.style.setProperty("--topbar-h", Math.round(bar.getBoundingClientRect().height) + "px");
  set();
  if (window.ResizeObserver) new ResizeObserver(set).observe(bar); else window.addEventListener("resize", set);
})();

// D166, the trader: "a feature ... in the top bar at the right ... an indication that the live detection is actually working: if
// there's a warning or an error, I would know thanks to the badge colour and the text". The chip is always there and says the
// whole system's state: the detector first (its last check, a catch up, an error), then the prices (D157: in plain words).
// Green: all is working. Blue: catching up or connecting. Red: something is wrong, the words say what.
(function () {
  const FEED = { polling: ["warn", "Prices every 5 s", "Kraken's live feed is down: prices are asked every 5 seconds"], reconnecting: ["warn", "Prices reconnecting", "The live feed from Kraken dropped: reconnecting"], connecting: ["busy", "Connecting", "Connecting to Kraken's live prices"] };
  const LATE = 15 * 60000, DUE = 7 * 60000;
  let det = null, feed = "off", unreachable = false;
  const hhmm = new Intl.DateTimeFormat("en-GB", { timeZone: "Europe/Berlin", hour: "2-digit", minute: "2-digit" });
  function state() {
    const now = Date.now(), last = det && det.lastRunAt, said = last ? `The last check was at ${hhmm.format(new Date(last))} Berlin.` : "No check yet.";
    if (unreachable) return ["warn", "Server not reachable", "The Cockpit's server does not answer: nothing is detected or settled until it is back."];
    if (det && det.detector === false) return ["warn", "Detection off", "The server runs without the detector: no setup is found."];
    if (det && det.lastError) return ["warn", "Detection error", `The last check failed: ${det.lastError}. ${said}`];
    if (det && det.catchingUp) return ["busy", "Catching up", `The system is getting the candles it missed, then checks them. ${said}`];
    if (det && (det.behind || (last && now - last > LATE))) return ["warn", "Detection late", `The detector should check every five minutes. ${said}`];

    if (FEED[feed]) return FEED[feed];
    if (!det) return ["busy", "Connecting", "Asking the server for the detector's state."];
    return ["on", "Live", `The detector checks the closed 5m candles every five minutes${last && now - last <= DUE ? "" : ", the next one is due"}. ${said}${feed === "live" ? " Prices come live from Kraken." : ""}`];
  }
  function paint() {
    const chip = document.getElementById("liveChip"); if (!chip) return;
    const s = state();
    chip.hidden = false;
    document.getElementById("liveDot").className = "dot " + s[0] + (s[0] === "busy" ? " pulse" : "");
    document.getElementById("liveStatus").textContent = s[1];
    chip.dataset.tip = s[2];
    chip.dataset.state = s[0];
  }
  async function ask() {
    try { const r = await fetch("/api/live/status", { cache: "no-store" }); if (!r.ok) throw new Error(r.status); det = await r.json(); unreachable = false; }
    catch (e) { unreachable = true; }
    paint();
  }
  // D169, the trader: "a loader spinner in the top bar so I can know that it's still happening. And refreshing the page
  // should not affect it ... the server and the front end is just seeing where it is": the activity line says the server's
  // jobs, asked every 10 seconds while one runs, every 30 seconds else
  const STEP = { tables: "rebuilding the market tables", rebuild: "rebuilding the four years", judge: "judging the setups", candidates: "picking the candidates", build: "building their trades", gate: "keeping the system", compare: "comparing", apply: "switching the detector", import: "loading the Backtest list", losses: "reading the losses", search: "searching the fixes", judgeFixes: "judging the fixes" };
  const JOB = { backtest: "Backtest", use: "Using the backtest", check: "Checking the system", losses: "Improving from the losses" };
  let jobTimer = 0;
  async function askJobs() {
    clearTimeout(jobTimer);
    let running = null;
    try {
      const j = await (await fetch("/api/improve", { cache: "no-store" })).json();
      running = j && j.running;
      const mins = running && j.startedAt ? Math.max(0, Math.round((Date.now() - j.startedAt) / 60000)) : 0;
      if (typeof Activity !== "undefined") Activity.set("server-job", running ? `${JOB[running] || running}: ${STEP[j.step] || j.step || "running"}, ${mins} min` : null);
    } catch (e) { /* the server does not answer: the chip says so */ }
    if (typeof Activity !== "undefined") {
      const cu = det && det.catchingUp, to = det && det.coveredUntil;
      Activity.set("catch-up", cu ? `Catching up the missed time${to ? `: candles to ${hhmm.format(new Date(to))}` : ""}` : null);
    }
    jobTimer = setTimeout(askJobs, running || (det && det.catchingUp) ? 10000 : 30000);
  }
  document.addEventListener("click", (e) => {
    const a = e.target.closest && e.target.closest("#activity");
    if (a && typeof Activity !== "undefined" && Activity.has("server-job") && location.pathname !== "/improve") location.assign("/improve");
  });
  window.addEventListener("nexus:feeds", (e) => { feed = (e.detail && e.detail.state) || "off"; paint(); });
  const first = () => { feed = typeof KrakenFeed !== "undefined" ? KrakenFeed.state : "off"; paint(); ask().then(askJobs); };
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", first); else first();
  setInterval(() => { if (!document.hidden) ask(); }, 30000);
  document.addEventListener("visibilitychange", () => { if (!document.hidden) ask(); });
})();

