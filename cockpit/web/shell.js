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
    if (det && det.paused) return ["off", "Paused", "You paused the system: nothing new is detected until you resume. Open trades still close by themselves."];
    if (det && det.detector === false) return ["warn", "Detection off", "The server runs without the detector: no setup is found."];
    if (det && det.lastError) return ["warn", "Detection error", `The last check failed: ${det.lastError}. ${said}`];
    if (det && det.catchingUp) return ["busy", "Catching up", `The system is getting the candles it missed${det.coveredUntil ? ` (they reach ${hhmm.format(new Date(det.coveredUntil))} Berlin)` : ""}, then checks them for trades. Live keeps working meanwhile. ${said}`];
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
    // D179: Pause beside it, and the account in the top bar (the book's state, /api/live/status)
    const pb = document.getElementById("pauseBtn");
    if (pb) {
      const on = !!(det && det.paused);
      pb.setAttribute("aria-pressed", String(on));
      pb.setAttribute("aria-label", on ? "Resume the system" : "Pause the system");
      pb.dataset.tip = on ? "Resume: the detector looks for new setups again from now" : "Pause the system: nothing new is detected until you resume";
      pb.innerHTML = `<svg class="ic" aria-hidden="true" focusable="false"><use href="#${on ? "i-play" : "i-pause"}"/></svg>`;
    }
    const a = det && det.account, ta = document.getElementById("topAcct");
    if (ta) {
      ta.hidden = !a;
      if (a) {
        const pc = (x) => `${x > 0 ? "+" : ""}${(+x).toFixed(2)}%`, tone = (x) => (x > 0 ? "up" : x < 0 ? "down" : "");
        const eq = document.getElementById("topAcctEq"), dy = document.getElementById("topAcctDay");
        eq.textContent = pc(a.equityPct); eq.className = tone(a.equityPct);
        dy.textContent = a.stopped ? "stopped" : pc(a.todayPct); dy.className = a.stopped ? "down" : tone(a.todayPct);
        ta.dataset.tip = `Account ${a.n}: ${pc(a.equityPct)}, ${+(a.targetPct - a.equityPct).toFixed(2)}% to the target, ${+(a.equityPct - a.floorPct).toFixed(2)}% above the floor. Today ${pc(a.todayPct)}${a.stopped ? ", stopped by your day limit" : `, ${+(+a.lostPct).toFixed(2)}% lost of your ${a.budgetPct}% limit`}. Open your accounts`;
      }
    }
  }
  document.addEventListener("click", async (e) => {
    const pb = e.target.closest && e.target.closest("#pauseBtn"); if (!pb) return;
    const on = !(det && det.paused);
    pb.disabled = true;
    try {
      const r = await fetch("/api/settings", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ paused: on }) });
      if (!r.ok) throw new Error(String(r.status));
      const j = await r.json();
      det = Object.assign({}, det, { paused: !!(j.settings && j.settings.paused) });
      document.dispatchEvent(new CustomEvent("nexus-settings", { detail: { settings: j.settings } }));
      if (typeof toast === "function") toast(on ? "Paused: nothing new is detected until you resume" : "Resumed: the detector looks again from now", false);
    } catch (err) { if (typeof toast === "function") toast("Not changed: the server does not answer", true); }
    pb.disabled = false;
    paint();
  });
  document.addEventListener("nexus-settings", (e) => { const s = e.detail && e.detail.settings; if (s && det && det.paused !== !!s.paused) { det = Object.assign({}, det, { paused: !!s.paused }); paint(); } });
  document.addEventListener("nexus-fresh", () => ask());
  async function ask() {
    try { const r = await fetch("/api/live/status", { cache: "no-store" }); if (!r.ok) throw new Error(r.status); det = await r.json(); unreachable = false; }
    catch (e) { unreachable = true; }
    paint();
    requestAnimationFrame(() => document.documentElement.classList.remove("top-wait")); // shown with its first real state (index.html)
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
      Activity.set("catch-up", null); // D182: the status chip is the catch up's one indication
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


// 2026-11-08: the rail shows its icons only (html.rail-icons, first set in index.html before the first paint): from 768 to 1279px
// wide, when the trader folds it with the button at its foot, and on a page that needs the width (Chart, Reviews, Backtest, Forward,
// Statistics) below 1680px, unless the trader asked for the names. The choice is remembered in this browser ("mini" or "full"). With the
// icons only, each area's name shows as a tip beside its icon.
// On a phone the rail is a bar at the bottom, and More opens a sheet with the other areas: a pick, a tap outside or Escape closes it.
(function () {
  const rail = document.getElementById("rail"), fold = document.getElementById("railFold"), more = document.getElementById("railMore"), d = document.documentElement;
  if (!rail) return;
  const phone = window.matchMedia("(max-width: 767px)");
  const pref = () => { try { return localStorage.getItem("nexusRail") || ""; } catch (e) { return ""; } };
  function wanted() {
    const w = window.innerWidth, p = pref(), bigChart = d.classList.contains("lab-on") || d.dataset.tab === "chart" || d.dataset.tab === "reports";
    return w >= 768 && (w < 1280 || p === "mini" || (p !== "full" && bigChart && w < 1680));
  }
  function paint() {
    const icons = wanted();
    if (d.classList.contains("rail-icons") !== icons) { d.classList.toggle("rail-icons", icons); window.dispatchEvent(new Event("resize")); } // the chart and the tables measure their room again
    for (const b of rail.querySelectorAll(".rail-btn")) {
      if (b === fold || b === more) continue;
      const word = (b.querySelector(".rail-long") || b.querySelector("span") || {}).textContent;
      if (icons && word) { b.setAttribute("data-tip", word); b.setAttribute("data-tip-align", "right"); } else { b.removeAttribute("data-tip"); b.removeAttribute("data-tip-align"); }
    }
    if (fold) {
      const say = icons ? "Show the names" : "Show icons only";
      fold.setAttribute("aria-pressed", String(icons)); fold.setAttribute("aria-label", say);
      fold.querySelector("span").textContent = say;
      if (icons) { fold.setAttribute("data-tip", say); fold.setAttribute("data-tip-align", "right"); } else { fold.removeAttribute("data-tip"); fold.removeAttribute("data-tip-align"); }
    }
  }
  if (fold) fold.addEventListener("click", () => {
    try { localStorage.setItem("nexusRail", d.classList.contains("rail-icons") ? "full" : "mini"); } catch (e) { /* storage blocked: the default stays */ }
    if (window.NexusTip) NexusTip.hide();
    paint();
  });
  let frame = 0;
  window.addEventListener("resize", () => { cancelAnimationFrame(frame); frame = requestAnimationFrame(paint); });
  // a page with a big chart opens or closes: data-tab, or the class lab-on (only its change counts, not the rail's own class)
  new MutationObserver((list) => { if (list.some((x) => x.attributeName === "data-tab" || String(x.oldValue || "").split(" ").includes("lab-on") !== d.classList.contains("lab-on"))) paint(); })
    .observe(d, { attributes: true, attributeFilter: ["class", "data-tab"], attributeOldValue: true });
  function sheet(open) { rail.classList.toggle("more-open", open); if (more) more.setAttribute("aria-expanded", String(open)); }
  if (more) more.addEventListener("click", () => sheet(!rail.classList.contains("more-open")));
  rail.addEventListener("click", (e) => { const b = e.target.closest && e.target.closest(".rail-btn"); if (b && b !== more) sheet(false); });
  document.addEventListener("click", (e) => { if (!rail.contains(e.target)) sheet(false); });
  document.addEventListener("keydown", (e) => { if (e.key === "Escape" && rail.classList.contains("more-open")) { sheet(false); if (more) more.focus(); } });
  if (phone.addEventListener) phone.addEventListener("change", () => sheet(false));
  paint();
})();
