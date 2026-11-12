// The Playbook (docs/cockpit.md D45, D47; LabView in the code): the center of observations. Every trade the trader reviews, the
// rules' setups and the trader's own, in one list (/api/lab/trades, server/lab_store.py); one trade at a time beside the chart,
// which the Playbook borrows from the Chart tab (chart-view.js openTrade), replayed from its entry. The review is the grade (A+, A,
// Skip), quick answers, the trader's lessons (their own positions on the trade) and the conversation with Claude: the trader's
// first message is the why, every message can be edited or deleted, Claude (Opus 5.5, high effort) reads the trade, the entry read
// and the chart as the trader sees it (server/lab_claude.py). Submit closes the review. New trade: pick the coin, the timeframe and
// the moment, draw a long or a short, and the trade is the trader's own. Deleting always asks; a trade goes to the bin.
// Addresses: /review, /review/<trade id>, /review/new (main.js routes them; /playbook, /lab and review.html forward here, D59).
const LabView = (function () {
  const GRADES = ["A+", "A", "Skip"], GRADE_RANK = { "A+": 0, A: 1, Skip: 2 };
  // quick answers both ways (the trader, 2026-10-05: "why the Quick answers are all related to losses?"): each right one mirrors a wrong one
  const KZ_CODE = { London: "London", NYAM: "New York AM", NYPM: "New York PM" }, KILLZONES = ["London", "New York AM", "New York PM"];
  const TFS_NEW = [["1m", "1m"], ["5m", "5m"], ["15m", "15m"], ["1h", "1H"], ["4h", "4H"]];
  const berlin = new Intl.DateTimeFormat("en-GB", { timeZone: "Europe/Berlin", weekday: "short", day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" });
  const clock = new Intl.DateTimeFormat("en-GB", { timeZone: "Europe/Berlin", hour: "2-digit", minute: "2-digit" });
  const esc = (s) => String(window.NexusText ? NexusText.plainText(s) : s == null ? "" : s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]); // D105
  const price = (x) => (Math.abs(x) >= 1000 ? x.toFixed(1) : Math.abs(x) >= 100 ? x.toFixed(2) : Math.abs(x) >= 1 ? x.toFixed(4) : x.toPrecision(4));
  const pct = (a, b) => ((Math.abs(a - b) / b) * 100).toFixed(2) + "%";
  const api = async (method, url, body) => {
    const res = await fetch(url, { method, headers: { "Content-Type": "application/json" }, body: body ? JSON.stringify(body) : undefined, cache: "no-store" });
    const d = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(d.message || d.error || `The server answered ${res.status}`);
    return d;
  };

  // D107 (the trader, 2026-10-11: "i need to be able to stop claude from doing its thing ... in all claude interactions"): every
  // call of Claude is named; Stop ends the page's wait and the process on the server, and nothing of the answer is kept
  const calls = new Map(); // call id -> { kind, ctrl }
  const claude = async (kind, url, body) => {
    const id = `k${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`, ctrl = new AbortController();
    calls.set(id, { kind, ctrl });
    try {
      const res = await fetch(url, { method: "POST", headers: { "Content-Type": "application/json", "X-Claude-Call": id }, body: JSON.stringify(body), cache: "no-store", signal: ctrl.signal });
      const d = await res.json().catch(() => ({}));
      if (!res.ok) { const e = new Error(d.message || d.error || `The server answered ${res.status}`); e.stopped = d.code === "stopped"; throw e; }
      return d;
    } catch (e) {
      if (ctrl.signal.aborted && !e.stopped) { const x = new Error("Stopped. Claude's answer was not kept."); x.stopped = true; throw x; }
      throw e;
    } finally { calls.delete(id); }
  };
  function stopClaude(kinds) {
    for (const [id, c] of calls) if (kinds.includes(c.kind)) {
      c.ctrl.abort();
      fetch("/api/lab/stop", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ call: id }), cache: "no-store" }).catch(() => {});
    }
  }
  const STOP_KINDS = { fill: ["story", "verdict", "script"] };
  // a wait on Claude: what it does, and Stop beside it
  const waitLine = (text, kind) => `<div class="lab-wait-row"><p class="k lab-wait">${text}</p><button type="button" class="btn ghost sm lab-stop" data-stop="${kind}" aria-label="Stop Claude">Stop</button></div>`;

  // picking: the New trade form is open (before the chart); draft: its choice, the chart open at the moment, no position yet
  let trades = null, cur = null, draft = null, picking = null, active = false, pendingRoute = null, pendingFoundRoute = null, thinking = false, editing = null, undoMsg = null, before = null;
  const reads = {}; // trade id -> { trade, lessons, facts } from /api/lab/trades/read, or "reading"
  // The read of each trade (its lessons' lines and results) is remembered on this computer and painted with the first frame;
  // the fresh one replaces it when it comes. A trade with lessons never read before keeps what is below hidden until the read
  // arrives (2.5 s at most): arriving later it would push everything below it (a layout shift, D57).
  const READS_KEY = "nexusLabReads", freshRead = new Set(), shownRest = new Set();
  const cachedReads = (() => { try { return JSON.parse(localStorage.getItem(READS_KEY) || "{}") || {}; } catch (e) { return {}; } })();
  function keepRead(id, got) { cachedReads[id] = got; try { localStorage.setItem(READS_KEY, JSON.stringify(cachedReads)); } catch (e) { /* storage blocked or full: the read is asked again */ } }
  const showRest = () => { const r = $("labRest"); if (r) r.classList.remove("lab-pending"); };
  let ground = []; // what the trader and Claude agreed, kept for every trade; a rule names its setup (/api/lab/ground, D63)
  let naming = null; // the names Claude suggested for the open trade, or "asking"
  let whying = null; // the lines of why Claude suggested for the open trade's grade, or "asking" (D54)
  const filter = { source: "all", state: "", found: "new", kind: "", lock: "open" }; // lock (2026-11-07): under To review, "open" the trades whose position is not locked yet, "locked" the locked ones, "" both // kind (D153): "forward" the detector's trades, "backtest" the found ones, "" both // "all": every trade of the list (the rules setups left the data, D68)
  const phrasing = {}; // box id -> "asking" or { text }
  const compose = {}; // trade id -> the message being written
  const byId = (id) => (trades || []).find((t) => t.id === id) || null;
  const current = () => byId(cur);

  // ---- the facts of a trade
  const kzOf = (t) => (t.rules && KZ_CODE[t.rules.kz]) || (typeof NexusOverlay !== "undefined" ? NexusOverlay.SETTINGS.sessions.filter((x) => KILLZONES.includes(x.name) && NexusOverlay.inSession(t.entryTime, x)).map((x) => x.name)[0] : null) || null;
  // the result: the rules' outcome of a setup, or the trader's own trade once locked (D51)
  // the result: the trade run to its stop or its target (a rules setup's is worked out by the server under the trader's rule,
  // D60; the trader's own once locked, D51), else what the study recorded for the setup
  const ranOf = (t) => (t.result && (t.result.exit === "stop" || t.result.exit === "target") && Number.isFinite(t.result.R) ? t.result : null);
  // the trader, 2026-10-19: "why doesn't Reviews show if the trade is losing or winning": a review taken from Forward or Backtest
  // has no result of its own until it is locked; its system trade's result says it meanwhile
  const sysR = (t) => { const f = typeof systemOf === "function" ? systemOf(t) : null; return f && f.result && Number.isFinite(f.result.R) ? f.result.R : null; };
  const rOf = (t) => (ranOf(t) ? ranOf(t).R : t.rules && t.rules.outcome && Number.isFinite(t.rules.outcome.R) ? t.rules.outcome.R : sysR(t));
  const rewardOf = (t) => Math.abs(t.target - t.entry) / Math.abs(t.entry - t.stop);
  // when the trade ended: the rules' outcome, or the locked trade's result (D52)
  const exitOf = (t) => (ranOf(t) && Number.isFinite(ranOf(t).at) ? ranOf(t).at : t.rules && t.rules.outcome && Number.isFinite(t.rules.outcome.mins) ? t.entryTime + t.rules.outcome.mins * 60000 : null);
  const endOf = (t) => { const mins = ranOf(t) && Number.isFinite(ranOf(t).mins) ? ranOf(t).mins : t.rules && t.rules.outcome ? t.rules.outcome.mins : null; return t.entryTime + (t.rules && mins != null ? Math.min(Math.max(20 * 3600000, (mins + 180) * 60000), Math.max(4 * 3600000, (mins + 180) * 60000)) : 24 * 3600000); };
  const titleOf = (t) => t.name || "Unnamed";
  const rText = (r) => `${r > 0 ? "+" : ""}${r.toFixed(1)}R`;

  // ---- the list
  function filtered(all) {
    const q = $("labSearch").value.trim().toLowerCase(), src = filter.source, st = filter.state, g = $("labGrade").value, kz = $("labKz").value, tf = $("labTf").value, rng = all ? null : whenRange();
    const list = (trades || []).filter((t) => {
      if (src === "bin" ? !t.deletedAt : t.deletedAt) return false;
      if (all) return true;
      if (src === "rules" && t.source !== "rules") return false;
      if (src === "mine" && t.source !== "mine") return false;
      if (g && (g === "none" ? t.grade : t.grade !== g)) return false;
      if (st === "done" ? !t.submitted : st === "todo" ? t.submitted || (filter.lock === "open" ? !!t.locked : filter.lock === "locked" ? !t.locked : false) : false) return false; // To review: not submitted, split by the Lock row (To draw, Ready, Both)
      if (kz && (kz === "none" ? kzOf(t) : kzOf(t) !== kz)) return false;
      if (tf && t.tf !== tf) return false;
      if (rng && !(t.entryTime >= rng[0] && t.entryTime < rng[1])) return false;
      if (q && ![t.coin, t.name, t.tf, kzOf(t), ...(t.tags || []), ...(t.dialog || []).map((m) => m.text)].join(" ").toLowerCase().includes(q)) return false;
      return true;
    });
    const key = { new: (t) => -t.entryTime, old: (t) => t.entryTime, grade: (t) => (t.grade in GRADE_RANK ? GRADE_RANK[t.grade] : 9), r: (t) => -(rOf(t) == null ? -99 : rOf(t)) }[$("labSort").value];
    return list.sort((a, b) => key(a) - key(b) || b.entryTime - a.entryTime);
  }
  // ---- the Found list (D134): positions the finder proposes from the trader's setups (cockpit/tools/find-setups.js), never
  // pressed Go, never talked about; one taken to the review is a new trade of the trader's, waiting for Go like any other
  let showLeft = false; // D172: Forward shows the trades of the setups that left
  let found = null, curFound = null, whyOpen = false;
  const isFound = () => filter.source === "found";
  // D139: the windows outside the killzones too (after London, between New York AM and PM, after New York PM)
  const KZ_NAMES = { London: "London", NYAM: "New York AM", NYPM: "New York PM", Out1: "After London", Out2: "Between New York AM and PM", Out3: "After New York PM", Asia: "Asia" };
  // D182, the trader: "it takes time to switch between pages": a trade opened by its address (a Live row, an alert, a link) shows
  // from its own record at once (/api/lab/findings/one) while the whole list (10 MB, half a second) loads behind it
  const early = new Map();
  const foundById = (id) => (found || []).find((f) => f.id === id) || early.get(id) || null;
  document.addEventListener("nexus-live", (e) => {
    if (!found) return;
    const live = e.detail.list || [], ids = new Set(live.map((f) => f.id));
    // the detector's list replaces the live rows: what it no longer holds has left (a closed one keeps its row in the server's list).
    // D157: the poll is the short list (no facts, no checks): each row keeps what the full record of it said (the trader: "what
    // the system saw is empty"), and a row new to the page gets its full record at once
    const had = new Map(found.filter((f) => f.source === "live").map((f) => [f.id, f]));
    // D172: the archived forward trades are not in the poll (it reads what Live shows): they stay as they were loaded
    found = found.filter((f) => f.source !== "live" || (f.archived && !ids.has(f.id))).concat(live.map((b) => Object.assign({}, had.get(b.id), b)));
    if (isFound()) { paintList(); if (curFound && ids.has(curFound)) paintDetail(); }
    if (live.some((b) => !had.has(b.id))) fillLive();
    // D165, the trader: "the position drawn has to be live drawn and adjusted to what we're waiting for": a forming or near
    // trade on the chart is drawn again when the detector's plan for it moved (every new 5m candle), at the present, so no
    // candle ever stands past it; a forming one that turned into a trade or ended is drawn as it is now
    if (curFound && active && isFound()) {
      const now = foundById(curFound), was = had.get(curFound), st = (x) => x && x.live && x.live.state;
      if (now && was && (st(was) === "forming" || st(was) === "near") && (JSON.stringify(now.plan || null) !== JSON.stringify(was.plan || null) || st(now) !== st(was) || now.entry !== was.entry)) {
        ChartView.openTrade(foundChart(now), foundHandlers);
      }
    }
  });
  // D173: the forming position one candle ahead of the present, moved on at every new candle of the timeframe shown
  setInterval(() => {
    if (!active || !isFound() || !curFound || typeof ChartView === "undefined" || !ChartView.lab || ChartView.lab.t.id !== curFound) return;
    const f = foundById(curFound); if (!f || !f.live || f.live.state !== "forming" || !(f.plan && f.plan.expected)) return;
    const t = foundChart(f); if (ChartView.lab.t.entryTime !== t.entryTime) ChartView.openTrade(t, foundHandlers);
  }, 5000);
  let liveFill = null;
  function fillLive() {
    if (liveFill) return;
    liveFill = api("GET", "/api/lab/findings?live=1").then((j) => {
      const full = new Map((j.findings || []).map((f) => [f.id, f]));
      found = (found || []).map((f) => (f.source === "live" && full.has(f.id) ? Object.assign({}, full.get(f.id), f, { facts: full.get(f.id).facts, checks: full.get(f.id).checks, study: full.get(f.id).study }) : f));
      if (isFound() && curFound && full.has(curFound)) paintDetail();
    }).catch(() => {}).finally(() => { liveFill = null; });
  }
  // one load at a time: every caller shares it (the list was asked for twice when a trade opened from Live)
  let foundLoad = null;
  function loadFound() { return foundLoad || (foundLoad = loadFoundNow().finally(() => { foundLoad = null; })); }
  async function openEarly(id) {
    let g = null;
    try { g = (await api("GET", "/api/lab/findings/one?id=" + encodeURIComponent(id))).finding; } catch (e) { return; }
    if (!g || found || pendingFoundRoute !== id) return;
    early.set(id, g); pageFor = id; curFound = id; whyOpen = false;
    paintList(); paintDetail();
    if (active) ChartView.openTrade(foundChart(g), foundHandlers);
  }
  // the idea a trade belongs to, the first part of its id: "idea-01", "play-wickless" (null for the trader's own and the older
  // lists); its name on the page: "Idea 1", "Wickless playground"
  // the trading style of a trade: its own, else Session (everything before the styles). The choice is the top bar's switch
  // (web/style-switch.js): Backtest and Forward show the chosen style only. Live and the trader's own reviews show every style
  const styleOf = (f) => NexusStyle.styleOf(f);
  const styleName = (k) => NexusStyle.name(k);
  let everyStyle = false; // set while the list is counted without the switch (an empty list says whether another style has trades)
  const styleNow = () => (!everyStyle && isFound() && filter.kind !== "live" ? NexusStyle.get() : "");
  const ideaOf = (f) => { const k = String((f && f.id) || "").split("|")[0]; return /^(idea-\d+|play-[a-z0-9-]+)$/.test(k) ? k : null; };
  const ideaName = (k) => (k.startsWith("idea-") ? `Idea ${Number(k.slice(5))}` : `${k.slice(5).replace(/-/g, " ").replace(/^./, (c) => c.toUpperCase())} playground`);
  // the ideas menu: each idea named with its style (docs/styles/design.md), counted in the style the top bar shows
  function paintIdeas() {
    const sty = NexusStyle.get(), ideaKeys = {}, ideaStyles = {};
    for (const f of found || []) {
      const k = ideaOf(f); if (!k) continue;
      (ideaStyles[k] = ideaStyles[k] || new Set()).add(styleOf(f));
      if (!sty || styleOf(f) === sty) (ideaKeys[k] = ideaKeys[k] || new Set()).add(`${shortSetup(f.setup)}|${f.coin}|${f.side}|${f.orderAt}|${f.entry}`);
    }
    const styles = (k) => NexusStyle.keys().filter((x) => ideaStyles[k].has(x)).map(styleName).join(" and ");
    const keepIdea = $("labIdea").value;
    $("labIdea").innerHTML = '<option value="">Every idea</option>' + Object.keys(ideaKeys).sort().map((k) => `<option value="${esc(k)}">${esc(`${ideaName(k)}, ${styles(k)}`)} (${ideaKeys[k].size})</option>`).join("");
    if (keepIdea && ideaKeys[keepIdea]) $("labIdea").value = keepIdea;
  }
  async function loadFoundNow() {
    // D164: the archived forward trades too, for the reviews (the lists leave them out)
    try { found = (await api("GET", "/api/lab/findings?archived=1&lean=1")).findings || []; } catch (e) { found = []; hint("The found setups could not be loaded: " + e.message); }
    for (const [id, g] of early) { const i = found.findIndex((f) => f.id === id); if (i >= 0) { const full = Object.assign({}, found[i], g); delete full.lean; found[i] = full; } }
    early.clear();
    if (pendingFoundRoute) { // a found trade's page opened by its address (D148); one already shown from its own record keeps its chart
      const id = pendingFoundRoute; pendingFoundRoute = null;
      if (foundById(id)) { if (curFound === id && typeof ChartView !== "undefined" && ChartView.lab && ChartView.lab.t.id === id) { pageFor = id; paintList(); followCur = true; showCur(); } else selectFound(id); }
    }
    // the ideas of the list, by the first part of each trade's id (2026-11-11, the trader: "a new filter with ideas ... so i can
    // filter idea 1, idea 2, this idea"): idea-01 is "Idea 1", play-wickless "Wickless playground"
    // counted as trades, the way the list and Statistics count them: two setups of one family that took the same entry are one
    // trade (the trader: "why in the filter idea 1 shows 1629 and in sidebar shows only 1567 trades?")
    paintIdeas();
    // the setups of the list, the most found first (D137: thousands of trades in a few setups)
    const by = {}; for (const f of found) by[f.setup] = (by[f.setup] || 0) + 1;
    const keep = $("labSetup").value;
    $("labSetup").innerHTML = '<option value="">Any setup</option>' + Object.entries(by).sort((a, z) => z[1] - a[1]).map(([k, n]) => `<option value="${esc(k)}">${esc(k)} (${n})</option>`).join("");
    if (keep && by[keep]) $("labSetup").value = keep;
    // the years and the coins of the list (D137: the trader reviews by year and coin)
    const fill = (id, vals, any) => { const k = $(id).value; $(id).innerHTML = `<option value="">${any}</option>` + vals.map((v) => `<option value="${esc(v)}">${esc(v)}</option>`).join(""); if (vals.includes(k)) $(id).value = k; };
    fill("labYear", [...new Set(found.map((f) => yearOf(f.orderAt)))].sort().reverse(), "Any year");
    fill("labCoin", [...new Set(found.map((f) => f.coin))].sort(), "Any coin");
    if (pendingSetup) { applySetup(); return; }
    if (isFound()) { paintList(); paintDetail(); }
  }
  // D143: the Playbook's "Every trade of this setup in Found" opens /review?setup=<name>: Found, every state, any result, the
  // setup picked (its exact name, else the name before ", target", else the search box holds the words)
  let pendingSetup = null, appliedSetup = null;
  function applySetup() {
    const s = pendingSetup; if (!s || !found) return;
    const opts = [...$("labSetup").options].map((o) => o.value).filter(Boolean), low = s.toLowerCase(), stem = low.replace(/,\s*target.*$/, "");
    // D145: a family name is the start of each of its variants' names; several variants match, so the search box filters them all
    const exact = opts.find((v) => v.toLowerCase() === low), byStem = opts.filter((v) => v.toLowerCase().startsWith(stem));
    const hit = exact || (byStem.length === 1 ? byStem[0] : byStem.length ? null : opts.find((v) => v.toLowerCase().includes(stem)));
    if (hit) { $("labSetup").value = hit; $("labSearch").value = ""; } else { $("labSetup").value = ""; $("labSearch").value = s; }
    pendingSetup = null; paintList(); paintDetail();
  }
  function fromQuery() {
    const s = new URLSearchParams(location.search).get("setup");
    if (!s || s === appliedSetup) return;
    appliedSetup = s; pendingSetup = s; curFound = null;
    filter.source = "found"; filter.found = ""; $("labResult").value = ""; // every state (the All button), any result
    if (!found) loadFound(); else applySetup();
  }
  // the Berlin year and day of a time (the trader's clock)
  const yearFmt = new Intl.DateTimeFormat("en-GB", { timeZone: "Europe/Berlin", year: "numeric" }), dayFmt = new Intl.DateTimeFormat("en-GB", { timeZone: "Europe/Berlin", weekday: "short" });
  const dayFmtLong = new Intl.DateTimeFormat("en-GB", { timeZone: "Europe/Berlin", weekday: "long", day: "numeric", month: "long" }), dayKey = new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Berlin" });
  const dayShort = new Intl.DateTimeFormat("en-GB", { timeZone: "Europe/Berlin", weekday: "short", day: "numeric", month: "short", year: "numeric" });
  // D168: a day of this year without its year, so the day row's counts never cut its name ("Fri, 16 Oct 20...")
  const dayThisYear = new Intl.DateTimeFormat("en-GB", { timeZone: "Europe/Berlin", weekday: "short", day: "numeric", month: "short" });
  const dayName = (t) => { const k = dayKey.format(new Date(t)), today = dayKey.format(new Date()), yest = dayKey.format(new Date(Date.now() - 864e5)); return k === today ? "Today" : k === yest ? "Yesterday" : k.slice(0, 4) === today.slice(0, 4) ? dayThisYear.format(new Date(t)) : dayShort.format(new Date(t)); }; // D156: short, one line
  const yearOf = (t) => yearFmt.format(new Date(t)), weekendOf = (t) => /^(Sat|Sun)/.test(dayFmt.format(new Date(t)));
  // D156: the dates of a list, in Berlin time: quick choices, every month and year that has trades, or a range of days (one day
  // is a range from that day to that day). [from, to) in ms, or null for any date.
  const bDay = new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Berlin" });
  const bOff = (ms) => { const p = Object.fromEntries(new Intl.DateTimeFormat("en-US", { timeZone: "Europe/Berlin", hourCycle: "h23", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", second: "2-digit" }).formatToParts(new Date(ms)).map((x) => [x.type, x.value])); return Date.UTC(+p.year, +p.month - 1, +p.day, +p.hour, +p.minute, +p.second) - Math.floor(ms / 1000) * 1000; };
  const dayStart = (ymd) => { const [y, m, d] = ymd.split("-").map(Number), g = Date.UTC(y, m - 1, d); return g - bOff(g - bOff(g)); }; // Berlin midnight of a day
  const addDays = (ymd, n) => { const [y, m, d] = ymd.split("-").map(Number); return new Date(Date.UTC(y, m - 1, d + n)).toISOString().slice(0, 10); };
  const monthName = new Intl.DateTimeFormat("en-GB", { month: "long", year: "numeric", timeZone: "UTC" });
  function whenRange() {
    const v = $("labWhen").value; if (!v) return null;
    const today = bDay.format(new Date()), [ty, tm] = today.split("-").map(Number), mo = (y, m) => `${y}-${String(m).padStart(2, "0")}-01`;
    const nextMo = (y, m) => (m === 12 ? mo(y + 1, 1) : mo(y, m + 1)), prevMo = (y, m) => (m === 1 ? mo(y - 1, 12) : mo(y, m - 1));
    if (v === "today") return [dayStart(today), dayStart(addDays(today, 1))];
    if (v === "yesterday") return [dayStart(addDays(today, -1)), dayStart(today)];
    if (v === "7d") return [dayStart(addDays(today, -6)), dayStart(addDays(today, 1))];
    if (v === "month") return [dayStart(mo(ty, tm)), dayStart(nextMo(ty, tm))];
    if (v === "lastmonth") return [dayStart(prevMo(ty, tm)), dayStart(mo(ty, tm))];
    if (v === "year") return [dayStart(`${ty}-01-01`), dayStart(`${ty + 1}-01-01`)];
    if (v === "lastyear") return [dayStart(`${ty - 1}-01-01`), dayStart(`${ty}-01-01`)];
    if (v.startsWith("m:")) { const [y, m] = v.slice(2).split("-").map(Number); return [dayStart(mo(y, m)), dayStart(nextMo(y, m))]; }
    if (v.startsWith("y:")) { const y = +v.slice(2); return [dayStart(`${y}-01-01`), dayStart(`${y + 1}-01-01`)]; }
    if (v === "range") { const a = $("labFrom").value, b = $("labTo").value || a; if (!a && !b) return null; const lo = a && b && a > b ? b : a || b, hi = a && b && a > b ? a : b; return [dayStart(lo), dayStart(addDays(hi, 1))]; }
    return null;
  }
  // the menu: the quick choices, then the months and years the list has trades in, then a range of days
  function paintWhen(times) {
    const sel = $("labWhen"), keep = sel.dataset.want != null ? sel.dataset.want : sel.value, months = new Set(), years = new Set();
    delete sel.dataset.want;
    for (const t of times) { if (!Number.isFinite(t)) continue; const d = bDay.format(new Date(t)); months.add(d.slice(0, 7)); years.add(d.slice(0, 4)); }
    const ms = [...months].sort().reverse(), ys = [...years].sort().reverse(), sig = ms.join(",") + "|" + ys.join(",");
    if (sel.dataset.sig !== sig) {
      sel.dataset.sig = sig;
      sel.innerHTML = `<option value="">Any date</option><optgroup label="Quick"><option value="today">Today</option><option value="yesterday">Yesterday</option><option value="7d">Last 7 days</option><option value="month">This month</option><option value="lastmonth">Last month</option><option value="year">This year</option><option value="lastyear">Last year</option></optgroup>`
        + (ms.length ? `<optgroup label="Months">${ms.map((m) => `<option value="m:${m}">${monthName.format(new Date(m + "-01T00:00:00Z"))}</option>`).join("")}</optgroup>` : "")
        + (ys.length ? `<optgroup label="Years">${ys.map((y) => `<option value="y:${y}">${y}</option>`).join("")}</optgroup>` : "")
        + `<option value="range">Days, from and to</option>`;
    }
    sel.value = [...sel.options].some((o) => o.value === keep) ? keep : "";
    $("labRange").hidden = sel.value !== "range";
  }
  // ---- pages (D156): a list shows 100 rows a page, with Previous and Next under it; a trade picked by its address turns to its page
  const PAGE = 100;
  let page = 0, pageFor = null;
  function pageOf(list, idOf) {
    if (pageFor) { const i = list.findIndex((x) => idOf(x) === pageFor); if (i >= 0) page = Math.floor(i / PAGE); pageFor = null; }
    const pages = Math.max(1, Math.ceil(list.length / PAGE)); if (page >= pages) page = pages - 1; if (page < 0) page = 0;
    return { rows: list.slice(page * PAGE, page * PAGE + PAGE), pager: pages > 1 ? `<li class="lab-pager"><button type="button" class="btn sm icon-only" data-page="-1"${page ? "" : " disabled"} aria-label="Previous page" data-tip="Previous page"><svg class="ic sm" aria-hidden="true" focusable="false"><use href="#i-back"/></svg></button><span role="status">Page ${page + 1} of ${pages}</span><button type="button" class="btn sm icon-only" data-page="1"${page < pages - 1 ? "" : " disabled"} aria-label="Next page" data-tip="Next page"><svg class="ic sm flip" aria-hidden="true" focusable="false"><use href="#i-back"/></svg></button></li>` : "" };
  }
  const ICN = (n) => `<svg class="ic sm" aria-hidden="true" focusable="false"><use href="#i-${n}"/></svg>`;
  const shortSetup = (s) => String(s || "").replace(/ \(forming\)$/, "").split(", ")[0]; // the family: "After London: London high or low reversal"
  const resultOf = (f) => (!f.result ? "open" : f.result.R > 0 ? "won" : "lost");
  // D154: the live list shows the setups the program knows, as Live does: a family with a record (/api/edge/families), read once
  let famRecord = null, famAsked = false;
  // D158, the trader: "an indication of how a setup is ranked, easily in the view": each row carries its family's rank (as Live)
  const rankOf = (f) => { if (!famAsked) knownFamily(f); const x = famRecord && famRecord.get(shortSetup(f.setup)); return x && x.rank ? x : null; };
  // D166, the trader: "ranked as one, how?": the rank is the family's, so the chip says the family's record, the rank in its tip
  const recordWords = (x) => `${Math.round(100 * x.backtest.win)}% of ${x.backtest.n}${x.forward && x.forward.n ? `, forward ${x.forward.won} of ${x.forward.n}` : ""}`;
  const recordTip = (x) => `The family's record: ${Math.round(100 * x.backtest.win)} percent won of its ${x.backtest.n} backtest trades${x.forward && x.forward.n ? `, ${x.forward.won} of ${x.forward.n} forward` : ""}. Its rank among the ${famRecord ? famRecord.size : ""} families, the backtest and the forward together: ${x.rank}.`;
  // the list row keeps the short chip it had (the trader: "the name is being pushed because of that percentage thing"): the
  // family's backtest win rate alone, the whole record in its tip
  // D173 (19.4), the trader: "ranking from 1 to 100 ... it has to be obvious": the family's number shown, not only in the tip
  const rankHtml = (f) => { const x = rankOf(f); return x ? `<span class="lab-rank" data-tip="${recordTip(x)}">#${x.rank} · ${Math.round(100 * x.backtest.win)}%</span>` : ""; };
  // the setup's own number among the running setups (/api/edge/families setups), by its key
  let setupRank = null;
  const keyOfTrade = (f) => { const p = String(f.id || "").split("|"); if (p[0] === "live") return p[2] === "autopsy" ? p[3].toLowerCase() : null; if (p[0] === "found") { const t = p[p.length - 1].toLowerCase(); return /^a\d+$/.test(t) ? "c" + t.slice(1) : t; } return null; };
  const placeHtml = (f) => { const x = rankOf(f), s = setupRank && setupRank.get(keyOfTrade(f)); if (!x && !s) return ""; const nf = famRecord ? famRecord.size : 0, ns = setupRank ? setupRank.size : 0; return `<p class="lab-note lab-place">${x ? `Family #${x.rank} of ${nf}` : ""}${x && s ? ", " : ""}${s ? `setup ${esc(s.key)} #${s.rank} of ${ns} (${s.backtest.n} backtest trades, ${Math.round(100 * (s.backtest.win || 0))} percent won${s.forward.n ? `, forward ${s.forward.won} of ${s.forward.n}` : ""})` : ""}</p>`; };
  function knownFamily(f) {
    if (!famAsked) { famAsked = true; fetch("/api/edge/families", { cache: "no-store" }).then((r) => r.json()).then((j) => { famRecord = new Map((j.families || []).map((x) => [x.family, x])); setupRank = new Map((j.setups || []).map((x) => [String(x.key).toLowerCase(), x])); if (isFound()) paintList(); else paintDetail(); }).catch(() => { famRecord = null; }); }
    return !famRecord || !famRecord.size || famRecord.has(shortSetup(f.setup));
  }
  // 2026-11-08, device round 4: an empty Forward, Live or Backtest list says why it is empty and what fills it, centred in
  // its frame on a phone and a tablet, in the trade's place from 1280 (the list keeps the title only)
  let listEmpty = false, lastEmptyKey = "";
  const filtersOn = () => !!($("labSearch").value.trim() || $("labWhen").value || ["labKz", "labTf", "labIdea", "labSetup", "labResult", "labYear", "labCoin", "labSide", "labDays"].some((id) => $(id).value));
  const EMPTY = {
    forward: ["pulse", "No forward trade yet", "Each trade the detector closes live shows here. The detector starts with the play button at the top."],
    live: ["live", "No live trade now", "The trades the detector is forming or holding show here while it runs."],
    backtest: ["backtest", "No backtest trade yet", "An idea's trades come here in one import from its book."],
  };
  function emptyState() {
    const sty = styleNow(); let styled = false;
    if (sty && !filtersOn()) { everyStyle = true; try { styled = filteredFound().length > 0; } finally { everyStyle = false; } }
    const [icon, title, why] = filtersOn() ? ["filter", "No trade matches these filters", "Clear the filters or pick another date."] : styled ? ["filter", `No ${styleName(sty)} trade here`, `The switch at the top shows ${styleName(sty)} trades only.`] : EMPTY[filter.kind] || EMPTY.backtest;
    return `<div class="lab-empty-state"><span class="lab-empty-ic">${ICN(icon)}</span><p class="t">${esc(title)}</p><p class="why">${esc(why)}</p>${filtersOn() ? '<button type="button" class="btn sm" data-lab-clear-all>Clear the filters</button>' : styled ? '<button type="button" class="btn sm" data-lab-all-styles>Show every style</button>' : ""}</div>`;
  }
  function filteredFound(anyResult, anyDate) {
    const q = $("labSearch").value.trim().toLowerCase(), kz = $("labKz").value, tf = $("labTf").value, st = filter.found, su = $("labSetup").value, idea = $("labIdea").value, sty = styleNow();
    const rng = anyDate ? null : whenRange(), res = anyResult ? "" : $("labResult").value, yr = $("labYear").value, coin = $("labCoin").value, side = $("labSide").value, days = $("labDays").value;
    // D165: the live list holds exactly the rows Live's table shows (the same fold: a family's variants once, one reading a take)
    const liveShown = filter.kind === "live" && typeof TodayView !== "undefined" && TodayView.fold
      ? new Set(TodayView.fold((found || []).filter((f) => f.source === "live" && !(f.result && Number.isFinite(f.result.R)) && f.live && f.live.state !== "closed" && f.live.state !== "expired" && knownFamily(f)), (f) => { const r = rankOf(f); return r ? r.rank : 1e9; }).map((f) => f.id))
      : null;
    const list = (found || []).filter((f) => {
      // D153: the rail decides the list: the forward test is the detector's closed trades (won or lost), the backtest the found ones
      // the live list: the detector's trades still open (forming, waiting for entry, in the trade), the Live page's rows
      if (filter.kind === "live" && !(f.source === "live" && !(f.result && Number.isFinite(f.result.R)) && f.live && f.live.state !== "closed" && f.live.state !== "expired" && knownFamily(f))) return false; // D157: an ended setup is no trade
      // D164: a forward trade of a setup the detector no longer runs is history (its review stays in Reviews). D172, the trader:
      // "it's been 2 days now, I didn't see any trade enter ... they're gone": 43 trades of two days left the list with their
      // setups and nothing said so. Forward offers them, each marked, when the trader asks.
      if (f.archived && !(showLeft && filter.kind === "forward")) return false;
      // D176, the trader: "two forward tests with same coin and almost same time": the forward test is one trade per take and
      // one per coin at a time, as the backtest counts; a second reading of a take stays on its own page, out of the list
      if (filter.kind === "forward" && f.folded) return false;
      if (filter.kind === "forward" ? f.source !== "live" || !(f.result && Number.isFinite(f.result.R)) : filter.kind === "backtest" ? f.source !== "autopsy" || !f.entry : false) return false; // the backtest: the program's trades (D145)
      // D143: Live is what the detector sees now (forming, an order standing, a trade running); the other states are the trader's
      if (st === "live") { if (!(f.source === "live" && f.live && f.live.state !== "closed")) return false; }
      else if (st && f.status !== st) return false;
      if (su && f.setup !== su) return false;
      if (idea && ideaOf(f) !== idea) return false;
      if (sty && styleOf(f) !== sty) return false;
      if (res && st !== "live" && resultOf(f) !== res) return false; // a live row has no result yet: the Live view shows them all
      if (yr && yearOf(f.orderAt) !== yr) return false;
      if (rng && !(f.orderAt >= rng[0] && f.orderAt < rng[1])) return false;
      if (coin && f.coin !== coin) return false;
      if (side && f.side !== +side) return false;
      if (days && (days === "weekend") !== weekendOf(f.orderAt)) return false;
      if (filter.kind === "live" && liveShown && !liveShown.has(f.id)) return false; // D165: the rows Live's table shows, no more
      if (kz && (kz === "none" ? !/^Out/.test(f.kz) : KZ_NAMES[f.kz] !== kz)) return false;
      if (tf && f.tf !== tf) return false;
      if (q && ![f.coin, f.setup, KZ_NAMES[f.kz], ...(f.facts || []).map((x) => x.text)].join(" ").toLowerCase().includes(q)) return false;
      return true;
    });
    const so = $("labSort").value, R = (f) => (f.result ? f.result.R : -Infinity);
    // D153: in the system's lists one trade is one row: the variants of a family that saw the same entry fold into the first
    const seen = new Set(), one = !filter.kind ? list : list.filter((f) => { const k = `${shortSetup(f.setup)}|${f.coin}|${f.side}|${f.orderAt}|${f.entry}`; if (seen.has(k)) return false; seen.add(k); return true; });
    return so === "old" ? one.sort((a, b) => a.orderAt - b.orderAt) : so === "r" ? one.sort((a, b) => R(b) - R(a) || b.orderAt - a.orderAt) : one.sort((a, b) => b.orderAt - a.orderAt);
  }
  // the list in pages (D137: 2,500 rows painted at once took two seconds a keystroke)
  const FOUND_STATE = { taken: '<span class="lab-state done">In review</span>' }; // D157: no mine or not mine
  const LIVE_SAY = { forming: "Setting up", entry: "Entry", active: "Running", closed: "Closed" };
  const livePill = (f) => (f.live && f.live.state ? `<span class="lab-state${f.live.state === "entry" ? " done" : ""}" data-live="${esc(f.live.state)}">${LIVE_SAY[f.live.state]}</span>` : "");
  // D166, the trader: "make sure all skeletons apply to what the page layout has": the count line and its record line in grey
  const SKEL_COUNT = '<span class="skel-bar skel-in" style="width:70px"></span>', SKEL_SUM = '<span class="skel-bar skel-in" style="width:180px"></span>';
  function paintFoundList() {
    if (!found) { $("labItems").innerHTML = Array.from({ length: 7 }, () => '<li class="lab-skel" aria-hidden="true"><span class="skel-bar" style="width:55%"></span><span class="skel-bar" style="width:85%"></span><span class="skel-bar" style="width:40%"></span></li>').join(""); $("labCount").innerHTML = SKEL_COUNT; $("labCountSum").innerHTML = SKEL_SUM; $("labCountSum").hidden = !filter.kind; return; } // D154: a skeleton, no words before the data
    const list = filteredFound(), fresh = found.filter((f) => f.status === "new").length;
    // what these filters did with every result counted (the trader filters the losers out to review, the numbers keep them in)
    const done = filteredFound(true).filter((f) => f.result), won = done.filter((f) => f.result.R > 0).length, sum = done.reduce((a, f) => a + f.result.R, 0);
    const sign = (x, d) => `${x >= 0 ? "+" : ""}${x.toFixed(d)}R`;
    const pool = filter.kind ? filteredFound(true).length + 0 : found.length;
    $("labCount").innerHTML = ICN("list") + esc(filter.kind ? (list.length === pool ? `${list.length} trade${list.length === 1 ? "" : "s"}` : `${list.length} of ${pool} trades`) : `${list.length} of ${pool} found, ${fresh} new`) + (filter.kind && done.length ? `<button type="button" class="info-i" data-tip="Every ended trade under these filters counts here, whatever the result filter shows: the share won, the average R a trade and the total R." aria-label="Every ended trade under these filters counts here, whatever the result filter shows: the share won, the average R a trade and the total R."><svg class="ic" aria-hidden="true" focusable="false"><use href="#i-info"/></svg></button>` : "");
    // D153: short, the numbers of every ended trade under these filters (whatever the result filter shows)
    // D156: the numbers of every ended trade under these filters, each with its icon, the R in its colour
    const tone = (x) => (x > 0 ? "pos" : x < 0 ? "neg" : "");
    $("labCountSum").innerHTML = !done.length ? (filter.kind ? "<span>No closed trade yet</span>" : "") : filter.kind ? `<span>${Math.round((100 * won) / done.length)}% won</span><span class="sep"> · </span><span class="${tone(sum)}">${ICN("pulse")}${sign(sum / done.length, 2)} a trade</span><span class="sep"> · </span><span class="${tone(sum)}">${ICN("stats")}${sign(sum, 0)}</span>` : esc(`With these filters: ${done.length} trades ended, ${won} won (${Math.round((100 * won) / done.length)}%), ${sign(sum / done.length, 2)} a trade, ${sign(sum, 0)} in all`);
    // D166: the record line stays where its skeleton stood, and says so when nothing has closed (nothing moves when the data comes)
    $("labCountSum").hidden = !done.length && !filter.kind;
    // D172: the forward trades of the setups that left, counted and one click away
    // D173, the trader: "I don't want to keep stuff that is coming from the past ... It doesn't have to be here": the trades of
    // setups that left stay in the file (Statistics' place), Forward shows the setups that run
    const left = 0;
    $("labLeft").hidden = !left;
    paintStyleBar();
    $("labLeft").innerHTML = left ? `<button type="button" class="lab-link" id="labLeftBtn" aria-pressed="${showLeft}">${showLeft ? `Hide the ${left} trade${left === 1 ? "" : "s"} of setups that left` : `Show the ${left} trade${left === 1 ? "" : "s"} of setups that left`}</button>` : "";
    paintWhen(filteredFound(true, true).map((f) => f.orderAt));
    // D173, the trader: "there's no separation between the forming and the entered": Live's list in two sections, In trade first
    const inTrade = (f) => !!f.live && (f.live.state === "active" || f.live.state === "entry");
    if (filter.kind === "live") list.sort((a, b) => inTrade(b) - inTrade(a));
    // the trader, 2026-10-24: "when did it start? that's how you know where to set it, it doesn't matter if it closed after a
    // week": every list reads a trade by the day it entered
    // the trader, 2026-10-24: "opening a forming trade doesn't select it in the sidebar anymore and scroll to it": a reading
    // folded under its take's best reading (D160, one row a take) has no row of its own; the row it is folded under is the
    // current one, selected and scrolled to
    const curF = curFound ? foundById(curFound) : null, takeOf = (f) => `${f.coin}|${f.touchAt || f.orderAt}|${f.entry > 0 ? "in" : "forming"}`;
    const curRow = !curF || list.some((f) => f.id === curFound) ? curFound : (list.find((f) => takeOf(f) === takeOf(curF)) || {}).id || curFound;
    if (pageFor && pageFor === curFound && curRow !== curFound) pageFor = curRow;
    const pg = pageOf(list, (f) => f.id);
    $("labItems").innerHTML = (filter.kind === "live" ? withStages : withDays)(pg.rows, (f) => f.orderAt, (f) => (f.result && Number.isFinite(f.result.R) ? f.result.R : null), (f) => `<li><button type="button" data-found-id="${esc(f.id)}" aria-current="${f.id === curRow}">` +
      `<span class="row1"><strong>${esc(f.coin)}</strong><span class="side ${f.side === 1 ? "buy" : "sell"}">${f.side === 1 ? "Buy" : "Sell"}</span><span class="tf">${esc(f.tf)}</span>${filter.kind && f.status === "taken" ? `<span class="lab-inrev-dot" data-tip="In review" aria-label="In review">${ICN("review")}</span>` : ""}${f.result ? `<span class="res ${f.result.R > 0 ? "win" : "loss"}">${rText(f.result.R)}</span>` : ""}</span>` +
      `<span class="row2">${rankHtml(f)}<span class="nm"${filter.kind ? ` title="${esc(f.setup)}"` : ""}>${esc(filter.kind ? shortSetup(f.setup) : f.setup)}</span></span>` +
      `<span class="row3"><span>${esc(berlin.format(new Date(f.orderAt)))}</span>${setupTag(f)}${filter.kind ? "" : `${f.adjusted ? '<span class="lab-state" data-tip="A loser as found: shown with the stop that would have held, in hindsight">Adjusted stop</span>' : ""}${livePill(f)}${f.busy ? `<span class="lab-state" data-live="busy" data-tip="Another trade of this coin is open: ${esc(f.busy.setup)}. Your call.">Busy coin</span>` : ""}${FOUND_STATE[f.status] || ""}`}${f.archived ? '<span class="lab-state" data-live="left" data-tip="Its setup left the detector when the backtest was used: kept as history, out of the records">Setup left</span>' : ""}</span></button></li>`) +
      pg.pager ||
      (filter.kind ? `<li class="lab-empty">${emptyState()}</li>` : `<li class="lab-empty">${found.length ? "Nothing found matches these filters." : "Nothing found yet. The finder runs from cockpit/tools/find-setups.js."}</li>`);
    listEmpty = !pg.rows.length;
    // D153: the forward test and the backtest open on their first trade, so the chart beside the list is always one of them
    // an address that waits for its trade (pendingRoute, pendingFoundRoute, or a trade page in the address bar) wins over the first trade
    const waiting = () => pendingRoute || pendingFoundRoute || /^\/(live|forward|backtest)\/trade\/./.test(location.pathname);
    // D165, the trader: "it always opens with a chart open, even though I didn't select a position": no list opens a trade by
    // itself any more (D153 opened the first one); the chart shows once a trade is picked
    if (false && filter.kind && !curFound && active && list.length && !pendingRoute && !pendingFoundRoute && !autoOpen) {
      autoOpen = true;
      setTimeout(() => { autoOpen = false; if (filter.kind && !curFound && active && !waiting() && foundById(list[0].id)) { selectFound(list[0].id); if (typeof writeHash === "function") writeHash("replace"); } }, 0);
    }
  }
  let autoOpen = false;
  // the finding on the chart: its position, fixed (nothing is moved, read or saved)
  // D155: a closed trade (Forward, Backtest) opens at its entry, as every review does; a trade still open (Live: waiting for
  // entry, in the trade) opens at the present, where price is now; a forming one at its take
  // D181, the trader: "the drawing is just floating out there ... drawings has to be accurate on the correct candles no matter the
  // timeframe, seeing from 1m up": a line starts at the moment its price was traded. The detector stamps a level taken, a swing
  // point and a take with the open of the 5m (or 15m) candle that made it; on 1m that open minute often did not trade the price,
  // so the line started beside the wick, in the air. Each start moves to the first 1m minute inside its candle that reached the
  // price, read from the stored 1m candles, kept once read; until it is read the candle's open is used, then the chart redraws.
  const exactMin = new Map(), exactAsk = new Map();
  const exactKey = (coin, t, span, p) => `${coin}|${t}|${span}|${p}`;
  const exactOf = (coin, t, span, p, miss) => {
    if (!Number.isFinite(t) || !(p > 0)) return t;
    const k = exactKey(coin, t, span, p); if (exactMin.has(k)) return exactMin.get(k);
    if (miss) miss.push([coin, t, span, p]);
    return t;
  };
  function exactRead(miss) {
    return Promise.all(miss.map(([coin, t, span, p]) => {
      const k = exactKey(coin, t, span, p); if (exactAsk.has(k)) return exactAsk.get(k);
      const q = CandleClient.get(coin, "1m", t - 60000, t + span, false, true).then(({ bars }) => {
        // the first minute that reached the price, the jump from the minute before counted (BNB, 24 Oct: 724.74 fell between the
        // 15:02 low of 724.95 and the 15:03 high of 724.62, taken at 15:03)
        const tol = Math.abs(p) * 1e-9; let prev = null, m = null;
        for (const b of bars || []) {
          if (b.time >= t && b.time < t + span) { const lo = Math.min(b.low, prev == null ? b.low : prev), hi = Math.max(b.high, prev == null ? b.high : prev); if (lo - tol <= p && p <= hi + tol) { m = b; break; } }
          prev = b.close;
        }
        exactMin.set(k, m ? m.time : t);
      }).catch(() => { exactAsk.delete(k); }); // not read now: the candle's open, asked again on the next drawing
      exactAsk.set(k, q); return q;
    }));
  }
  // the starts read, then the trade's drawings set again in place (the chart is never loaded again for them)
  function exactReady(f) {
    const miss = []; foundChart(f, miss); if (!miss.length) return Promise.resolve();
    return exactRead(miss).then(() => {
      if (typeof ChartView === "undefined" || !ChartView.lab || ChartView.lab.t.id !== f.id || !active) return;
      const now = foundById(f.id) || f, again = []; const t = foundChart(now, again);
      if (!again.length && ChartView.setLabDrawings) ChartView.setLabDrawings(f.id, t.drawings || []);
    });
  }
  const foundChart = (f, miss) => {
    if (!miss) { const m = []; const out = foundChart(f, m); if (m.length) setTimeout(() => exactReady(f), 0); return out; }
    const M5 = 300000, ex = (t, span, p) => exactOf(f.coin, t, span, p, miss);
    const closedAt = f.result && Number.isFinite(f.result.at) ? f.result.at : null, open = !closedAt && f.live && (f.live.state === "active" || f.live.state === "entry");
    const now = Date.now(), end = closedAt ? closedAt + 2 * 3600000 : open ? now : f.orderAt + 6 * 3600000;
    // D157: a forming trade shows where it stands: at the present, the level it took as a line and, for a reversal, the position
    // if the turn closed now (its plan, grey: no order stands yet)
    const pl = f.live && (f.live.state === "forming" || f.live.state === "near") && f.plan ? f.plan : null; // D162: a near row draws its level too
    if (pl) {
      const ms = CandleClient.TF_MS[f.tf] || 300000, at = now - (now % ms), level = Number.isFinite(pl.level) && typeof DrawTools !== "undefined" ? [{ id: "plan-level", tool: "horzray", points: [{ t: ex(f.touchAt || f.orderAt, M5, pl.level), p: pl.level }], style: Object.assign({}, DrawTools.DEFAULTS.horzray, { color: "#787b86", width: 1, dash: 2, text: "Level taken", textColor: "#787b86" }), locked: true }] : [];
      // D166: the closes it waits for, as dashed lines in the accent: a 5m (or 15m) candle that closes past one is the entry
      const w = f.side === 1 ? "above" : "below", need = typeof DrawTools === "undefined" ? [] : [pl.need5 > 0 ? ["need5", "5m"] : ["need15", "15m"]].filter(([k]) => pl[k] > 0).map(([k, tf]) => ({ id: "plan-" + k, tool: "horzray", points: [{ t: ex(pl[k + "At"] || f.touchAt || f.orderAt, k === "need15" && pl[k + "At"] ? 3 * M5 : M5, pl[k]), p: pl[k] }], style: Object.assign({}, DrawTools.DEFAULTS.horzray, { color: "#2962ff", width: 1, dash: 2, text: `Entry: a ${tf} close ${w}`, textColor: "#2962ff" }), locked: true }));
      // D173, the trader: "none of them is showing the position drawn": the expected position drawn as a position (Plan only, no order)
      const exp = pl.expected && pl.entry > 0 && pl.stop > 0 && pl.target > 0;
      // D173, the trader: "the position has to be always 1 candle after the current one". D181, the trader: "drawings has to be
      // accurate on the correct candles no matter the timeframe": it starts at the next close of the trade's own timeframe (the
      // moment it would enter), the same minute on every chart (on 1H inside the hour's candle, on 1m five candles ahead); it was
      // one candle of the chart shown ahead, another minute on each timeframe
      const vtf = typeof ChartView !== "undefined" && ChartView.lab && ChartView.lab.t.id === f.id && ChartView.view ? ChartView.view.tf : f.tf;
      return { id: f.id, coin: f.coin, tf: vtf, side: f.side, entryTime: exp ? now - (now % ms) + ms : at, entry: exp ? pl.entry : undefined, stop: exp ? pl.stop : undefined, target: exp ? pl.target : undefined, rules: true, fixed: true, submitted: false, off: !exp, drawings: level.concat(need), end: now, openAt: now, exitTime: null, plan: true, uses: f.uses };
    }
    // D179, the trader: "clearly know how long did the trade took to form and entered ... in the chart itself": a grey band from
    // the level taken to the entry, between the level and the entry price, labelled with the time it took
    const sms = setupMs(f), lvl = (((f.facts || [])[0] || {}).text || "").match(/\(([\d.]+)\)/), lp = lvl ? +lvl[1] : f.stop;
    // the trader: "the style of the forming is really confusing": no box, a dashed line at the level taken, from its minute to
    // the entry's minute, bounded at both ends (never extended), with the time it took
    const band = sms != null && sms > 0 && typeof DrawTools !== "undefined" && lp > 0 ? [{ id: "setup-span", tool: "path", locked: true, points: [{ t: ex(f.touchAt, M5, lp), p: lp }, { t: f.orderAt, p: lp }], style: Object.assign({}, DrawTools.DEFAULTS.path, { color: "#787b86", width: 1, dash: 2, text: `Level taken ${clockOf(f.touchAt, sms)}, entry ${span(sms)} later`, textColor: "#5b6474", fontSize: 11, bracket: true }) }] : [];
    return { id: f.id, coin: f.coin, tf: f.tf, side: f.side, entryTime: f.orderAt, entry: f.entry, stop: f.stop, target: f.target, rules: true, fixed: true, submitted: false, off: !(f.entry > 0), drawings: band, end, openAt: open ? now : undefined, exitTime: null, uses: f.uses };
  }; // a forming row without a plan has no position yet: the chart opens at its moment without one
  // D160, the trader: "I need forming trades to form way before ... I should have time to review": how long a forward trade
  // could be seen forming before its order (from when its forming row first showed, kept since 2026-10-19), or that it gave none
  // the trader (2026-10-22): "the trades that got entered or already got closed, I need to know how long the forming took": the
  // time from the level taken (touchAt) to the entry (orderAt), the same for the backtest and the forward test, in the list and
  // on the trade's page; a forward trade also says from when Live showed it
  const setupMs = (f) => (f && f.entry > 0 && Number.isFinite(f.touchAt) && Number.isFinite(f.orderAt) && f.orderAt >= f.touchAt ? f.orderAt - f.touchAt : null);
  const span = (ms, long) => {
    const m = Math.round(ms / 60000), h = Math.floor(m / 60), d = Math.floor(h / 24);
    if (long) return m < 1 ? "less than a minute" : m < 60 ? `${m} minute${m === 1 ? "" : "s"}` : d ? `${d} day${d === 1 ? "" : "s"} ${h % 24} hours` : `${h} hour${h === 1 ? "" : "s"} ${m % 60} minutes`;
    return m < 60 ? `${m}m` : d ? `${d}d ${h % 24}h` : `${h}h ${String(m % 60).padStart(2, "0")}m`;
  };
  const clockOf = (t, ms) => (ms >= 20 * 3600000 ? berlin : new Intl.DateTimeFormat("en-GB", { timeZone: "Europe/Berlin", hour: "2-digit", minute: "2-digit" })).format(new Date(t));
  function setupTag(f) {
    const ms = setupMs(f); if (ms == null) return "";
    const tip = `Setting up took ${span(ms, true)}: the level was taken at ${clockOf(f.touchAt, ms)}, the trade entered at ${clockOf(f.orderAt, ms)}`;
    return `<span class="lab-setup-t" data-tip="${esc(tip)}" aria-label="${esc(tip)}">Set up ${span(ms)}</span>`;
  }
  // the trader: "Shown 92 minutes after its entry ... don't know how to deal with that": one calm line that says what happened
  // and what to do with it, the details on hover. A trade still open: take it only near its entry price, as it was planned.
  function lateHtml(f) {
    const m = +f.shownLate, late = m >= 60 ? `${Math.floor(m / 60)}h ${String(m % 60).padStart(2, "0")}m` : `${m} min`, open = !(f.result && Number.isFinite(f.result.R));
    const tip = `The system was off or a check failed at ${berlin.format(new Date(f.orderAt))}, so this trade showed ${late} after its entry. Its numbers are the planned ones, from that moment.`;
    return `<p class="lab-note lab-late" data-tip="${esc(tip)}"><svg class="ic sm" aria-hidden="true" focusable="false"><use href="#i-clock"/></svg><span>Seen ${esc(late)} late${open ? `. Take it only if price is still near its entry, ${esc(String(+(+f.entry).toPrecision(6)))}` : ", the system was off at its entry"}.</span></p>`;
  }
  // narrower than 1280px: Back to the list shows the list again; picking a trade (or a new address) puts its page back
  document.addEventListener("click", (e) => {
    const lab = document.querySelector("#labTab .lab"); if (!lab) return;
    if (e.target.closest && e.target.closest("#labBack")) { lab.classList.add("lab-list-open"); scrollTo(0, 0); return; }
    if (e.target.closest && e.target.closest("#labItems li button")) lab.classList.remove("lab-list-open");
  });
  addEventListener("popstate", () => { const lab = document.querySelector("#labTab .lab"); if (lab) lab.classList.remove("lab-list-open"); });
  function leadHtml(f) {
    if (!(f.entry > 0)) return "";
    const ms = setupMs(f);
    if (ms == null) return String(f.id).startsWith("live|") && !f.touchAt ? `<p class="lab-outcome lab-lead"><span class="k">No setting up time: this setup reads a 5m structure break, it shows at its order</span></p>` : "";
    const seen = String(f.id).startsWith("live|") && Number.isFinite(f.formingSince) && f.formingSince <= f.orderAt ? ` Live showed it from ${esc(hhmm.format(new Date(f.formingSince)))}.` : "";
    // D179: the trade's timeline in three steps, the time between them said: the level taken, set up, entered, in trade, closed
    const at = f.result && Number.isFinite(f.result.at) ? f.result.at : null, held = (at || Date.now()) - f.orderAt, all = Math.max(ms, held);
    const step = (w, t, on) => `<li class="${on ? "on" : ""}"><span class="lab-tl-w">${w}</span><span class="lab-tl-t mono">${t}</span></li>`;
    const gap = (w) => `<li class="lab-tl-gap" aria-hidden="true"><span>${w}</span></li>`;
    return `<ol class="lab-timeline" aria-label="${esc(`Set up in ${span(ms, true)}, ${at ? `in the trade ${span(held, true)}` : `in the trade for ${span(held, true)} so far`}`)}">${step("Level taken", esc(clockOf(f.touchAt, all)), true)}${gap(`Set up ${span(ms)}`)}${step("Entered", esc(clockOf(f.orderAt, all)), true)}${gap(`${at ? "" : "so far "}${span(held)}`)}${step(at ? (f.result.R > 0 ? "Won" : "Lost") : "Running", at ? esc(clockOf(at, all)) : "now", !!at)}</ol>${seen ? `<p class="lab-outcome lab-lead"><span class="k">${seen.trim()}</span></p>` : ""}`;
  }
  // D160: the other setups waiting on the same take (one coin, one level at one moment). Live shows the take once, by the setup
  // with the better record; here they are named. A reversal and a break of one level read opposite sides until the turn closes.
  function sameTakeHtml(f) {
    if (!f.touchAt || !String(f.id).startsWith("live|")) return "";
    const fam = (x) => String(x.setup || "").replace(/ \(forming\)$/, "").split(", ")[0], mine = fam(f);
    const seen = new Set([mine]), others = (found || []).filter((x) => x.id !== f.id && x.coin === f.coin && x.touchAt === f.touchAt && String(x.id).startsWith("live|") && !(x.live && x.live.state === "expired") && !seen.has(fam(x)) && seen.add(fam(x)));
    if (!others.length) return "";
    // D173, the trader: "looks awful ... make sure we no longer have layout bugs like that anywhere in the sidebar": the chip and the
    // side on one line, the family's name under them on its own (it wrapped beside the chip), the chip as the lists show it
    const rank = (x) => { const r = famRecord && famRecord.get ? famRecord.get(fam(x)) : null; return r && r.rank ? `<span class="lab-rank" data-tip="${recordTip(r)}">#${r.rank} · ${Math.round(100 * r.backtest.win)}%</span>` : ""; };
    const li = others.map((x) => `<li><div class="lab-take-head">${rank(x)}<span class="side ${x.side === 1 ? "buy" : "sell"}">${x.side === 1 ? "Long" : "Short"}</span></div><div class="lab-take-name">${esc(fam(x))}</div></li>`).join("");
    return `<section class="lab-sec lab-same-take"><h4 class="lab-sec-h">Other setups on this take</h4><ul>${li}</ul><p class="k">A reversal and a break of the same level read opposite sides until the turn closes. The one whose turn closes is the trade.</p></section>`;
  }
  // D173 (19.6), the trader: "the losing ones that I reviewed has to know if they will harm the winning ones ... the system has to
  // help me here": a forward loss's page reads what Improve from the losses found for it (/api/improve losses): what stood apart
  // from its setup's winners at the entry, and the best changes tried with what each costs the winners, backtest and forward
  let lossRead = null, lossAsked = false;
  function winnersHtml(f) {
    const R = f.result && Number.isFinite(f.result.R) ? f.result.R : null;
    if (!String(f.id).startsWith("live|") || R == null || R >= 0) return "";
    if (!lossAsked) { lossAsked = true; fetch("/api/improve", { cache: "no-store" }).then((r) => r.json()).then((j) => { lossRead = j.losses || { setups: [] }; if (curFound === f.id) paintDetail(); }).catch(() => { lossRead = { setups: [] }; }); }
    const k = String(f.id).split("|")[3] || "", set = lossRead && (lossRead.setups || []).find((x) => String(x.key).toLowerCase() === k.toLowerCase());
    const me = set && (set.autopsy || []).find((x) => x.id === f.id);
    const pc = (x) => (Number.isFinite(x) ? `${Math.round(1000 * x) / 10}%` : "-");
    const head = `<h4 class="lab-sec-h">Against the setup's winners</h4>`;
    if (!lossRead) return `<section class="lab-sec lab-winners">${head}<p class="k">Loading.</p></section>`;
    if (!me) return `<section class="lab-sec lab-winners">${head}<p class="k">Improve from the losses has not read this loss yet. On Improve, press Improve from the losses (about 5 minutes, no Claude): this place then says what stood apart from the winners and what each change would cost them.</p></section>`;
    const facts = me.facts && me.facts.length ? `<ul>${me.facts.slice(0, 4).map((x) => `<li>${esc(x.say)}</li>`).join("")}</ul>` : `<p class="k">Nothing at its entry stands apart from the setup's winners: a loss the setup expects (it loses about one trade in three).</p>`;
    const a = set.asItStands || {}, props = (set.proposals || []).slice().sort((x, y) => (y.usable - x.usable) || (y.ok - x.ok) || (y.win - x.win)).slice(0, 3);
    const cost = (pr) => { const w = pr.forwardRule; const fw = w ? `forward: ${w.winnersKept} of ${w.winnersKept + (w.winnersLost || []).length} winners stay, ${w.losersGone + w.losersWon} of ${w.losersGone + w.losersWon + (w.losersStill || []).length} losses go or win` : "forward: no trade touched"; return `backtest ${pr.n} trades at ${pc(pr.win)} (now ${a.n} at ${pc(a.win)}), ${fw}`; };
    const changes = props.length ? `<p class="k">${set.tried} changes tried, the best:</p><ul>${props.map((pr) => `<li><b>${esc(pr.change)}</b>: ${esc(cost(pr))}. ${pr.usable ? "It can be used on Improve." : !pr.ok ? "It fails your criteria." : !pr.better ? "It is not better." : "It costs forward winners."}</li>`).join("")}</ul>` : `<p class="k">${set.tried || 0} changes tried, none holds your criteria. The setup stays as it is.</p>`;
    return `<section class="lab-sec lab-winners">${head}<p class="k">What stood apart at this loss's entry from the winners of ${esc(k.toUpperCase())}:</p>${facts}${changes}</section>`;
  }
  // D165, the trader: "I want to see what we are waiting for inside the trade": the step the setup is at and the next thing it
  // needs, with its price (a 5m or 15m candle closing past the last swing point the trade's way, tools/detect-live.js need5)
  // D173, the trader: "this is a human reading ... The text in the sidebar has to be minimum ... The chart is the important
  // part": the live trade's ticket is one line (what to wait for) and its numbers. No setup codes, no condition lists.
  // D177: the trader's book on the trade's page: your trade, next, or why not, in one line (the names of Live's panel)
  function bookNote(f) {
    const b = f.book; if (!b || !String(f.id).startsWith("live|")) return "";
    if (b.book === true) return `<p class="lab-note">Your trade: your book took it at ${b.risk}% risk.</p>`;
    if (b.book === "next") return `<p class="lab-note">Next: take it if it enters, at ${b.risk}% risk.</p>`;
    if (b.book === "after") return `<p class="lab-note">Next, after your open trade: take it if it enters once that trade has closed.</p>`;
    const w = b.why || {}, t = (ms) => (Number.isFinite(ms) ? hhmm.format(new Date(ms)) : "earlier");
    const say = w.code === "coin" ? `${esc(f.coin)} already had a trade in your book (since ${t(w.since)})`
      : w.code === "open" ? (w.later ? "stronger setups come first once your open trade closes" : `you had a trade open since ${t(w.since)}: one at a time`)
      : w.code === "budget" ? `your day limit of ${w.budget}% was in use (${w.lost}% lost today, ${w.open}% at risk in open trades)`
      : w.code === "floor" ? `it would take the account to its floor of ${w.floor}%`
      : w.code === "better" ? "a stronger setup's reading of this coin comes first"
      : w.code === "room" ? "a stronger setup comes first"
      : "it does not fit your limits";
    return `<p class="lab-note">Not for you: ${say}. The system still records it for the forward test.</p>`;
  }
  function ticketHtml(f) {
    const st = f.live && f.live.state; if (!["near", "forming", "entry", "active"].includes(st)) return "";
    const up = f.side === 1, pl = f.plan || {}, w = up ? "above" : "below", buy = up ? "Buy" : "Sell", away = up ? "below" : "above";
    const tf = pl.need5 > 0 ? "5m" : "15m", trig = pl.need5 > 0 ? pl.need5 : pl.need15;
    const pos = (e, s, t) => `<div class="lab-nums lab-ticket-nums">${numsHtml({ entry: e, stop: s, target: t })}</div>`;
    const bare = (s) => String(s || "").replace(/^[A-Z]+\d+:\s*/, "").replace(/, no day trade$/, "").replace(/more than 3 percent/, "over 3 percent");
    let head, line = "", nums = "";
    // why, in one sentence: the setup's picture says what it reads (the first sentence of its words)
    if (!setupDefs) loadSetupDefs();
    const fam = shortSetup(f.setup), kk = String(pl.key || "").toLowerCase(), defs = setupDefs ? [...setupDefs.values()] : [];
    const def = (setupDefs && setupDefs.get(String(f.setup || "").replace(/ \(forming\)$/, ""))) || defs.find((x) => kk && String(x.key).toLowerCase() === kk) || defs.find((x) => x.family === fam), o = def && window.NexusDiagrams && NexusDiagrams.fromSetup(def, f.side);
    const why = o ? String(NexusDiagrams.sentence(o)).split(/(?<=\.)\s/)[0] : "";
    // how sure: the record of the setup it trades by (its backtest, its forward test when it has one), else its family's
    const k = String((st === "forming" || st === "near" ? pl.key : keyOfTrade(f)) || "").toLowerCase(), s = setupRank && k && setupRank.get(k), fr = rankOf(f), rec = (s || fr || {}).backtest, fw = (s || fr || {}).forward;
    const sure = rec && rec.n ? `Backtest: ${Math.round(100 * (rec.win || 0))}% of ${rec.n} trades won${fw && fw.n ? `. Forward: ${fw.won} of ${fw.n}` : ""}.` : "";
    if (st === "near") head = `Near ${pl.level > 0 ? esc(price(pl.level)) : "the level"}. Nothing to do yet.`;
    else if (st === "forming") {
      head = trig > 0 ? `${buy} on a ${tf} close ${w} <b>${esc(price(trig))}</b>` : `Waiting for a ${tf} swing point to close past`;
      if (pl.expected && pl.entry > 0) { nums = pos(pl.entry, pl.stop, pl.target); line = pl.wide ? `No trade while its stop is over 3 percent away (drawn on the chart).` : `Off if price goes ${away} ${esc(price(pl.stop))} first.`; }
      else line = pl.noPos ? `No position: ${esc(bare(pl.noPos))}.` : "No position yet.";
    } else if (st === "entry") { head = `Limit ${buy.toLowerCase()} at <b>${esc(price(f.entry))}</b>`; line = "Off if the target or the window comes first."; nums = pos(f.entry, f.stop, f.target); }
    else { head = `In the trade since ${esc(hhmm.format(new Date(f.live.since || f.orderAt)))}`; nums = pos(f.entry, f.stop, f.target); }
    // D181: a trigger that followed a newer swing point says so, with the position that moved with it
    const moved = st === "forming" && pl.triggerFrom > 0 && trig > 0 ? `The swing point it waits for moved from ${esc(price(pl.triggerFrom))} to ${esc(price(trig))}${pl.movedAt ? ` at ${esc(hhmm.format(new Date(pl.movedAt)))}` : ""}. The position moved with it.` : "";
    const small = [why && st !== "active" ? `Why: ${esc(why)}` : "", sure, line, moved].filter(Boolean);
    return `<section class="lab-ticket lab-ticket-${st}" aria-label="What to do"><p class="lab-ticket-h">${head}</p>${nums}${small.map((x) => `<p class="k">${x}</p>`).join("")}</section>`;
  }
  // the setup's conditions at the entry candle's close, open under the ticket (the trader: a fold "made it worse")
  function condsHtml(f) {
    const st = f.live && f.live.state, conds = st === "forming" ? (f.facts || []).map((x) => /^(\w+), on the (5m|15m), needs at its turn: (.+)$/.exec(x.text || "")).filter(Boolean) : [];
    return conds.length ? `<section class="lab-wait" aria-label="The conditions"><p><b>At that close the trade needs every condition of one variant:</b></p><ul class="lab-wait-conds">${conds.map((m) => `<li><b>${esc(m[1])}</b> after the ${esc(m[2])} close: ${esc(m[3])}</li>`).join("")}</ul></section>` : "";
  }
  function waitHtml(f) {
    const st = f.live && f.live.state; if (st !== "near" && st !== "forming" && st !== "entry") return "";
    const up = f.side === 1, pl = f.plan || {}, w = up ? "above" : "below";
    // D166: three steps, the turn's close is the entry; the steps that happened are marked, the last of them strongest
    const steps = ["Near the level", "Level taken", "In trade"], k = st === "near" ? 1 : 2;
    const next = st === "near" ? `Price takes ${pl.level > 0 ? esc(price(pl.level)) : "the level"} (it stands within a quarter percent of it now).`
      : st === "forming" ? (pl.need5 > 0 || pl.need15 > 0 ? `A ${[pl.need5 > 0 ? `5m candle closes ${w} ${esc(price(pl.need5))}` : "", pl.need15 > 0 ? `15m candle closes ${w} ${esc(price(pl.need15))}` : ""].filter(Boolean).join(", or a ")}. At that close the conditions below are read: if they hold, that close is the entry, ${up ? "a long" : "a short"} at its price. If not, there is no trade.` : `A new ${up ? "swing high" : "swing low"} forms, then a candle closes past it. At that close the conditions below are read: if they hold, it is the entry.`)
      : `Price reaches ${esc(price(f.entry))}: a wick is enough, the order fills there.`;
    // D172, the trader: "I see two conditions ... it did [close], but there's another line ... I don't understand how the forming
    // to entry works": the close lets the conditions be read, it is not the entry by itself; each waiting variant's conditions
    // (the detector's facts "KEY, on the 15m, needs at its turn: ...") are listed under the next step
    const conds = st === "forming" ? (f.facts || []).map((x) => /^(\w+), on the (5m|15m), needs at its turn: (.+)$/.exec(x.text || "")).filter(Boolean) : [];
    const expHtml = st === "forming" && pl.expected && pl.entry > 0 ? `<p class="lab-wait-exp"><b>Expected position</b>${pl.key ? ` (${esc(pl.key)}'s rules)` : ""}: entry ${esc(price(pl.entry))} at that close, stop ${esc(price(pl.stop))}, target ${esc(price(pl.target))}. It stays as shown. If price goes past its stop before the turn, this row ends.</p>` : "";
    const condHtml = conds.length ? `<ul class="lab-wait-conds">${conds.map((m) => `<li><b>${esc(m[1])}</b> after the ${esc(m[2])} close: ${esc(m[3])}</li>`).join("")}</ul>` : "";
    return `<section class="lab-wait" aria-label="What the setup waits for"><ol class="lab-wait-steps">${steps.map((x, i) => `<li class="${i < k ? "done" : ""}${i === k - 1 ? " now" : ""}"${i === k - 1 ? ' aria-current="step"' : ""}>${x}</li>`).join("")}</ol><p><b>Next:</b> ${next}</p>${expHtml}${condHtml}</section>`;
  }
  document.addEventListener("click", (e) => { if (e.target.closest && e.target.closest("#labLeftBtn")) { showLeft = !showLeft; page = 0; paintFoundList(); } });
  const foundHandlers = {
    moments: () => { const f = foundById(curFound); return f ? [{ label: "The order", time: f.orderAt, current: true }].concat((f.facts || []).filter((x) => x.t !== f.orderAt).map((x) => ({ label: x.text, time: x.t }))) : []; },
    note(s) { hint(s); },
    state: () => ({ locked: true, submitted: false }),
    drawings() {}, position() {}, positionOff() {}, ready() {}, candles() {},
  };
  // D179: a lean row (a backtest trade listed without its facts and study) is read whole once, when it is opened
  async function wholeFound(id) {
    const f = foundById(id); if (!f || !f.lean) return f;
    try {
      const g = (await api("GET", "/api/lab/findings/one?id=" + encodeURIComponent(id))).finding;
      if (g) { const i = found.indexOf(f); const full = Object.assign({}, f, g); delete full.lean; if (i >= 0) found[i] = full; return full; }
    } catch (e) { /* the row as listed */ }
    return f;
  }
  async function selectFound(id) {
    let f = foundById(id); if (!f) return;
    pageFor = id; // the pick and its address at once; a lean row's whole record follows (its facts, its study)
    curFound = id; whyOpen = false;
    if (f.lean) { paintList(); f = await wholeFound(id); if (!f || curFound !== id) return; }
    paintList(); paintDetail();
    const det = $("labDetail"); if (det) det.scrollTop = 0;
    followCur = true; showCur();
    if (active) ChartView.openTrade(foundChart(f), foundHandlers);
  }
  // D153: how the setup works, drawn for a beginner (edge-diagrams.js), with its conditions; the program's setups read once
  let setupDefs = null, setupDefsAsked = false;
  function loadSetupDefs() {
    if (setupDefsAsked) return; setupDefsAsked = true;
    fetch("/api/backtest/setups", { cache: "no-store" }).then((r) => r.json()).then((j) => { setupDefs = new Map((j.setups || []).map((x) => [x.name, x])); if (isFound() && curFound) paintDetail(); }).catch(() => { setupDefs = new Map(); });
  }
  function setupPicture(f) {
    if (!window.NexusDiagrams) return "";
    if (!setupDefs) { loadSetupDefs(); return ""; }
    const def = setupDefs.get(String(f.setup || "").replace(/ \(forming\)$/, "")), o = def && NexusDiagrams.fromSetup(def, f.side); // drawn for this trade's side (D154)
    if (!o) return "";
    o.condsNote = f.live && (f.live.state === "forming" || f.live.state === "expired") ? "Each one must be true when the turn closes, or there is no trade." : "Each one was true when this trade was entered."; // D157
    const html = NexusDiagrams.chain(o), cut = html.indexOf("</svg>") + 6;
    // the picture small in the panel, a click opens it large; the steps and the conditions stay readable under it
    return `<section class="lab-sec lab-setup-pic" data-part="setup">${sec("setup", "How this setup works", `<p class="dg-say">${esc(NexusDiagrams.sentence(o))}</p><figure class="dg-fig"><button type="button" class="dg-zoom" id="labSetupZoom" aria-label="Show the picture large">${html.slice(0, cut)}</button>${html.slice(cut)}</figure>`)}</section>`;
  }
  function zoomSetup() {
    const f = foundById(curFound), def = f && setupDefs && setupDefs.get(String(f.setup || "").replace(/ \(forming\)$/, "")), o = def && NexusDiagrams.fromSetup(def, f.side);
    if (!o) return;
    let d = document.getElementById("dgDlg");
    if (!d) { d = document.createElement("dialog"); d.id = "dgDlg"; d.className = "lab-dlg dg-dlg"; d.setAttribute("aria-labelledby", "dgDlgTitle"); document.body.appendChild(d); d.addEventListener("click", (e) => { if (e.target === d || e.target.closest("[data-dg-close]")) d.close(); }); }
    d.innerHTML = `<h3 id="dgDlgTitle">${esc(shortSetup(f.setup))}</h3><p class="dg-say">${esc(NexusDiagrams.sentence(o))}</p><figure class="dg-fig">${NexusDiagrams.chain(o)}</figure><div class="lab-dlg-btns"><button type="button" class="btn" data-dg-close>Close</button></div>`;
    d.showModal();
  }
  function foundHtml(f) {
    const pos = { entry: f.entry, stop: f.stop, target: f.target };
    // the shared line list (the redo's), each minute a link that moves the replay there
    // D157: a condition among them reads as the setup picture says it (the detector writes the research's feature names)
    const said = (t) => { if (!window.NexusDiagrams || !NexusDiagrams.plainCond) return t; const a = NexusDiagrams.plainCond(t); if (a !== t) return a; const low = t.charAt(0).toLowerCase() + t.slice(1), b = NexusDiagrams.plainCond(low); return b.toLowerCase() !== low.toLowerCase() ? b : t; };
    // the conditions are listed under the setup's picture: here only the moments (the take, the turn, the entry), unless no picture
    const pictured = !!(setupDefs && setupDefs.get(String(f.setup || "").replace(/ \(forming\)$/, "")));
    const liveNow = !!(f.live && ["near", "forming", "entry", "active"].includes(f.live.state));
    const shortFact = (s) => (liveNow ? String(s).replace(/: \d+ variants? of this setup waits? .*$/, "") : s);
    const facts = (f.facts || []).filter((x) => (!pictured || said(x.text) === x.text) && !/^(The )?[A-Z]+\d+, on the (5m|15m), needs at its turn/.test(x.text || "")).map((x) => ({ ...x, text: shortFact(x.text) })).map((x) => `<li><span class="clock"><button type="button" class="lab-link" data-found-at="${x.t}">${esc(hhmm.format(new Date(x.t)))}</button></span><span>${esc(said(x.text))}</span></li>`).join("");
    // D157, the trader: "a button that says add to review ... it doesn't remove it from the list, it just adds it to review". A
    // forward loss is there by itself. Nothing opens: the trade stays here, a link goes to its review.
    const acts = f.live && f.live.state === "expired" ? "" : f.live && f.live.state === "forming"
      ? ""
      : f.status === "taken" && f.tradeId
        ? `<span class="lab-rev-pair"><button type="button" class="btn sm lab-rev-btn in" id="labFoundOpen" data-tip="${f.autoTaken ? "A loss goes to Reviews by itself. Open its review" : "Open its review"}">${ICN("check")}<span class="lab-inrev-k">In review</span></button><button type="button" class="icon-btn sm" id="labFoundUntake" aria-label="Remove from review" data-tip="Remove from review. The trade stays here">${ICN("x")}</button></span>`
        : `<button type="button" class="btn sm lab-rev-btn" id="labFoundTake" data-tip="A copy goes to Reviews, the trade stays here">${ICN("plus")}Add to review</button>`;
    return `<header class="lab-top lab-top-found"><div class="lab-id"><h3><span class="coin">${esc(f.coin)}</span><span class="side ${f.side === 1 ? "buy" : "sell"}">${f.side === 1 ? "Buy" : "Sell"}</span><span class="tf">${esc(f.tf)}</span></h3>${acts}</div>
        <p class="lab-sub">${esc(berlin.format(new Date(f.orderAt)))}, ${esc(KZ_NAMES[f.kz] || f.kz)}, ${filter.kind === "live" ? "live" : String(f.id).startsWith("live|") ? "forward test" : "backtest"}</p>${f.live && ["near", "forming", "entry", "active"].includes(f.live.state) ? (rankOf(f) ? `<p class="lab-note lab-place">Family #${rankOf(f).rank} of ${famRecord.size}</p>` : "") : placeHtml(f)}${f.folded ? `<p class="lab-note">Not in Take these and not counted in the forward test: ${f.folded.why === "same take" ? "another setup read the same take, and the system takes it once" : "the coin had another trade open, and the system takes one at a time"}. <a class="lab-link" href="/forward/trade/${encodeURIComponent(f.folded.into)}">The trade it counts</a></p>` : ""}${bookNote(f)}${f.shownLate ? lateHtml(f) : ""}</header>
      <p class="lab-story">${esc(filter.kind ? shortSetup(f.setup) : f.setup)}</p>
      ${f.live && f.live.state === "expired" ? `<p class="lab-outcome">${f.live.why ? `<span class="lab-res">No trade</span><span class="k"> ${esc(String(f.live.why).replace(/: no trade$/, ""))}</span>` : (() => { const w = window.NexusKillzones && NexusKillzones.day ? NexusKillzones.day(Date.now()).find((x) => x.sess === f.kz) : null, on = !!w && w.status === "active"; return on ? `<span class="lab-res">No trade</span><span class="k"> the turn closed, but not with the setup's conditions: by its rules there is no trade</span>` : `<span class="lab-res">Window ended${f.live.expiredAt ? ` at ${esc(hhmm.format(new Date(f.live.expiredAt)))}` : ""}</span><span class="k"> the turn did not close inside the window: by the setup's rules there is no trade</span>`; })()}</p>` : ""}
      ${ticketHtml(f)}
      ${f.live && ["near", "forming", "entry", "active"].includes(f.live.state) ? "" : false ? `<p class="lab-outcome"><span class="lab-res">Forming since ${esc(hhmm.format(new Date(f.live.since || f.orderAt)))}</span><span class="k"> ${f.plan && f.plan.entry > 0 ? "planned: the position if the turn closed now" : f.plan && f.plan.level > 0 ? `the level taken: ${esc(price(f.plan.level))}` : "no position yet, the confirmation has not closed"}</span></p>${f.plan && f.plan.entry > 0 ? `<div class="lab-nums lab-planned">${numsHtml({ entry: f.plan.entry, stop: f.plan.stop, target: f.plan.target })}</div>` : ""}` : pos && pos.entry > 0 ? `<div class="lab-nums">${numsHtml(pos)}</div>` : ""}
      ${leadHtml(f)}${sameTakeHtml(f)}${winnersHtml(f)}
      ${f.result ? `<p class="lab-outcome"><span class="lab-res ${resultClass(f.result)}">${resultText(f.result)}</span>${f.result.at ? `<span class="k"> ${esc(berlin.format(new Date(f.result.at)))}</span>` : ""}</p><p class="lab-check" id="labCheck" role="status" aria-live="polite">${checkHtml(checks.get(f.id))}</p>` : ""}
      ${setupPicture(f)}
      ${facts || f.study ? `<section class="lab-sec"><h4 class="lab-sec-h">What happened</h4>${facts ? `<ol class="lab-redo-lines">${facts}</ol>` : ""}${f.study ? `<p class="k">${esc(f.study)}</p>` : ""}</section>` : ""}
      ${f.claude && f.claude.why ? `<section class="lab-sec"><h4 class="lab-sec-h">${f.adjusted ? "Claude's view of the order as found, before the stop was adjusted" : "Claude's view"}</h4><p class="lab-story">${f.claude.verdict === "TAKE" ? "Worth your look" : "Claude would skip it"}: ${esc(f.claude.why)}</p>${f.claude.against && f.claude.against !== "none" ? `<p class="k">Against it: ${esc(f.claude.against)}</p>` : ""}</section>` : ""}
      ${(f.checks || []).length ? `<section class="lab-sec"><h4 class="lab-sec-h">The checklist at the order</h4><p class="k lab-story-note">${f.checks.filter((c) => c.ok === true).length} of ${f.checks.length} with the trading rules, read to the order and no further: click a line and the chart goes there.</p><ol class="lab-entry-list">${f.checks.map((c) => { const [cls, said, icon] = ENTRY_SAY[String(c.ok === true || c.ok === false ? c.ok : null)]; return `<li><button type="button" class="lab-entry-check ${cls}" data-found-at="${Number(c.t) || f.orderAt}"><span class="mk">${IC[icon]}</span><span class="sr">${said}: </span><span class="nm">${esc(c.title || c.key)}</span><span class="what">${esc(c.fact)}</span></button></li>`; }).join("")}</ol></section>` : ""}
`;
  }
  // D157, the trader: "review it, make sure it's accurate": a closed system trade is read again on the 1m candles by the server
  // (/api/lab/findings/check, the setups' own rules: the first minute at the stop or the target, the stop when both, 36 hours at
  // most); the page says whether the record agrees, and what the candles say when it does not
  const checks = new Map();
  const EXIT = { stop: "the stop", target: "the target", time: "36 hours" };
  function checkHtml(c) {
    if (!c) return `<span class="k">${ICN("clock")}Checking on the 1m candles</span>`;
    if (!c.checked) return "";
    const when = c.at ? hhmm.format(new Date(c.at)) : "";
    return c.agrees
      ? `<span class="ok">${ICN("check")}Checked on the 1m candles: ${EXIT[c.exit] || "still open"}${when ? ` at ${esc(when)}` : ""}, as recorded</span>`
      : `<span class="bad">${ICN("x")}The 1m candles say ${EXIT[c.exit] || "still open"}${when ? ` at ${esc(when)}` : ""}${Number.isFinite(c.R) ? ` (${rText(c.R)})` : ""}, the record says ${EXIT[c.recorded && c.recorded.exit] || "open"}</span>`;
  }
  async function paintCheck(f) {
    if (!f || !f.result || checks.has(f.id)) return;
    try { checks.set(f.id, await api("GET", "/api/lab/findings/check?id=" + encodeURIComponent(f.id))); } catch (e) { checks.set(f.id, { checked: false }); }
    const el = $("labCheck"); if (el && curFound === f.id) el.innerHTML = checkHtml(checks.get(f.id));
  }
  async function foundAction(path, body, done) {
    try { const d = await api("POST", path, body); const i = (found || []).findIndex((x) => x.id === d.finding.id); if (i >= 0) found[i] = d.finding; whyOpen = false; paintList(); paintDetail(); if (done) done(d); }
    catch (e) { hint("Not saved: " + e.message); }
  }

  function paintFilters() {
    const bin = filter.source === "bin", gone = (trades || []).filter((t) => t.deletedAt).length;
    $("labBinLink").textContent = bin ? "Back to all trades" : `Deleted trades${gone ? ` (${gone})` : ""}`;
    $("labTab").classList.toggle("lab-in-bin", bin);
    for (const b of document.querySelectorAll("#labTab [data-source]")) b.setAttribute("aria-pressed", String(b.dataset.source === filter.source));
    for (const b of document.querySelectorAll("#labTab [data-state]")) b.setAttribute("aria-pressed", String(b.dataset.state === filter.state));
    for (const b of document.querySelectorAll("#labTab [data-found]")) b.setAttribute("aria-pressed", String(b.dataset.found === filter.found));
    for (const b of document.querySelectorAll("#labTab [data-lock]")) b.setAttribute("aria-pressed", String(b.dataset.lock === filter.lock));
    $("labFoundRow").hidden = !isFound() || !!filter.kind; // D153: Forward and Backtest need no New, Taken or Not mine
    $("labStateRow").hidden = isFound(); $("labNewBtn").hidden = isFound(); $("labLockRow").hidden = isFound() || filter.state !== "todo"; // the Lock row belongs to To review
    $("labGrade").hidden = isFound(); for (const el of document.querySelectorAll("#labTab [data-found-only]")) el.hidden = !isFound(); if (!isFound()) $("labCountSum").hidden = true; for (const o of $("labSort").options) o.hidden = isFound() && o.value === "grade";
    const n = ["labGrade", "labKz", "labTf", "labIdea", "labSetup", "labResult", "labYear", "labCoin", "labSide", "labDays"].filter((id) => $(id).value && !$(id).hidden).length + ($("labSort").value !== "new" ? 1 : 0);
    $("labFiltersOn").textContent = n ? String(n) : "";
  }
  // D157: every list reads by day, the newest first: a day row between the days with the day's won, lost and R (its trades
  // when none has ended). A click on a day row stuck above its place scrolls back to it; in its place a click folds the day's
  // trades or opens them. Each list keeps its folded days while the page is open. The day rows stack under each other.
  const foldedDays = new Map();
  const folded = () => { const k = filter.kind || (isFound() ? "found" : "reviews"); if (!foldedDays.has(k)) foldedDays.set(k, new Set()); return foldedDays.get(k); };
  function withDays(rows, timeOf, resultOf, item) {
    const days = new Map(), f = folded();
    for (const x of rows) { const d = dayName(timeOf(x)), y = days.get(d) || { n: 0, won: 0, lost: 0, R: 0 }, r = resultOf(x); y.n++; if (Number.isFinite(r)) { if (r > 0) y.won++; else y.lost++; y.R += r; } days.set(d, y); }
    let last = "", out = "";
    for (const x of rows) {
      const d = dayName(timeOf(x));
      if (d !== last) {
        last = d; const y = days.get(d), open = !f.has(d);
        const nums = y.won || y.lost ? `<span class="w">${y.won} won</span><span class="l">${y.lost} lost</span><span class="r ${y.R > 0 ? "pos" : y.R < 0 ? "neg" : ""}">${y.R > 0 ? "+" : ""}${+y.R.toFixed(2)}R</span>` : `<span class="w">${y.n} ${y.n === 1 ? "trade" : "trades"}</span>`;
        out += `<li class="lab-day-row"><button type="button" class="lab-day-btn" data-day="${esc(d)}" aria-expanded="${open}" aria-label="${esc(d)}, ${open ? "fold" : "open"} its trades">${ICN("down")}<span class="d">${esc(d)}</span>${nums}</button></li>`;
      }
      if (!f.has(d)) out += item(x);
    }
    return out;
  }
  // Live's sections: In trade (entered, or a limit order standing), then Forming, each with its count
  function withStages(rows, timeOf, resultOf, item) {
    const stage = (x) => (x.live && (x.live.state === "active" || x.live.state === "entry") ? "In trade" : "Setting up");
    const n = new Map(); for (const x of rows) n.set(stage(x), (n.get(stage(x)) || 0) + 1);
    let last = "", out = "";
    for (const x of rows) {
      const s = stage(x);
      if (s !== last) { last = s; out += `<li class="lab-day-row lab-stage-row" data-stage="${s === "In trade" ? "in" : "forming"}"><span class="d">${s}</span><span class="w">${n.get(s)}</span></li>`; }
      out += item(x);
    }
    return out;
  }
  const restackDays = () => { if (typeof stackRows === "function") stackRows(document.querySelectorAll("#labItems .lab-day-row"), 36); };
  addEventListener("resize", () => { if (active) restackDays(); });
  // the trader (2026-10-22): "the sidebar should be automatically have scrolled to where this trade is selected": the list
  // follows the open trade, through every repaint that adds rows above it (the data loading in), until the trader scrolls it
  let followCur = false;
  function showCur() {
    const list = $("labItems"), item = list && list.querySelector('button[aria-current="true"]');
    if (!item || !item.offsetParent) return;
    const l = list.getBoundingClientRect(), r = item.getBoundingClientRect(), head = [...list.querySelectorAll(".lab-day-row")].filter((h) => getComputedStyle(h).position === "sticky" && h.getBoundingClientRect().top < r.top).reduce((m, h) => Math.max(m, h.getBoundingClientRect().bottom), l.top);
    if (r.top < head || r.bottom > l.bottom) list.scrollTop += r.top - (l.top + (l.height - r.height) / 2);
  }
  for (const k of ["wheel", "touchstart", "keydown"]) $("labItems").addEventListener(k, () => { followCur = false; }, { passive: true });
  function paintList() {
    paintFilters();
    paintListBody();
    const box = $("labItems").closest(".lab"); if (box) box.classList.toggle("lab-is-empty", isFound() && !!filter.kind && listEmpty); // the frame as tall as its words
    // the trade's place says why the list is empty: painted again when that changes and no trade is open
    const emptyKey = isFound() && filter.kind && listEmpty ? `${filter.kind}|${filtersOn()}|${styleNow()}` : "";
    if (emptyKey !== lastEmptyKey) { lastEmptyKey = emptyKey; if (isFound() && filter.kind && !curFound && active) paintDetail(); }
    restackDays();
    if (followCur) showCur();
  }
  function paintListBody() {
    if (isFound()) { paintFoundList(); return; }
    if (!found && !foundLoading) foundLoading = loadFound().then(() => { foundLoading = null; if (!isFound()) { paintList(); paintDetail(); } }); // D158: the origins, the setup's section
    if (!trades) { $("labItems").innerHTML = Array.from({ length: 7 }, () => '<li class="lab-skel" aria-hidden="true"><span class="skel-bar" style="width:55%"></span><span class="skel-bar" style="width:85%"></span><span class="skel-bar" style="width:40%"></span></li>').join(""); $("labCount").innerHTML = SKEL_COUNT; return; }
    const live = trades.filter((t) => !t.deletedAt), list = filtered(false);
    paintWhen(live.map((t) => t.entryTime));
    const pg = pageOf(list, (t) => t.id);
    const sub = live.filter((t) => t.submitted).length, top = live.filter((t) => t.grade === "A+" || t.grade === "A").length;
    $("labCount").innerHTML = `<span>${ICN("list")}${list.length === live.length ? `${list.length} trade${list.length === 1 ? "" : "s"}` : `${list.length} of ${live.length} trades`}</span><span class="sep">, </span><span>${ICN("review")}${sub} submitted</span><span class="sep">, </span><span>${ICN("check")}${top} A+ or A</span>`; // D156: the reviews' figures with icons
    $("labItems").innerHTML = withDays(pg.rows, (t) => t.entryTime, (t) => rOf(t), (t) => {
      const r = rOf(t);
      const grade = t.grade ? `<span class="lab-grade g-${t.grade === "A+" ? "ap" : t.grade === "A" ? "a" : "skip"}">${esc(t.grade)}</span>` : "";
      const state = t.submitted ? '<span class="lab-state done">Submitted</span>' : (t.dialog || []).length || t.grade || (t.drawings || []).length ? '<span class="lab-state">Draft</span>' : "";
      return `<li><button type="button" data-trade="${esc(t.id)}" aria-current="${t.id === cur}">` +
        `<span class="row1"><strong>${esc(t.coin)}</strong>${t.side === 1 || t.side === -1 ? `<span class="side ${t.side === 1 ? "buy" : "sell"}">${t.side === 1 ? "Buy" : "Sell"}</span>` : ""}<span class="tf">${esc(t.tf)}</span>${r == null ? "" : `<span class="res ${r > 0 ? "win" : "loss"}">${rText(r)}</span>`}</span>` +
        `<span class="row2"><span class="nm${t.name ? "" : " none"}">${esc(titleOf(t))}</span>${grade}</span>` +
        `<span class="row3"><span>${esc(berlin.format(new Date(t.entryTime)))}</span>${originHtml(t)}${state}</span></button></li>`;
    }) + pg.pager || `<li class="lab-empty">${filter.source === "bin" ? "No deleted trades." : filter.source === "mine" ? "No trades of your own yet. New trade starts one." : "No trade matches these filters."}</li>`;
  }

  // ---- the trade
  function quickVocabulary(t) {
    // the answers Claude proposed for this trade stand in their groups; here: the trader's answers on every trade (one label
    // means one thing everywhere) and this trade's picks that are in no group
    const pr = t.proposal || {}, fixed = new Set((pr.right || []).concat(pr.better || [])), own = new Set();
    // D162, the trader: "the verdict is so awfully long": the twelve labels used most on the other trades stand as chips, every
    // other one is reached through the field (its list offers them all); this trade's own picks always stand
    const count = new Map();
    for (const x of trades || []) if (!x.deletedAt && x.id !== t.id) for (const q of x.tags || []) if (!fixed.has(q)) count.set(q, (count.get(q) || 0) + 1);
    const top = [...count.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).slice(0, 12).map(([q]) => q);
    for (const q of top) own.add(q);
    for (const q of t.tags || []) if (!fixed.has(q)) own.add(q);
    const lastClaude = [...(t.dialog || [])].reverse().find((m) => m.from === "claude" && m.quick);
    return { own: [...own], all: [...count.keys()], suggested: lastClaude ? lastClaude.quick.filter((q) => !fixed.has(q) && !own.has(q)) : [] };
  }
  function message(m, i) {
    const who = m.from === "claude" ? "Claude" : "You";
    if (editing && editing.id === m.id) {
      return `<div class="lab-msg ${m.from} editing"><span class="who">${who}</span><label class="sr" for="labEditBox">Edit the message</label><textarea id="labEditBox">${esc(editing.text)}</textarea>` +
        `<div class="lab-msg-acts"><button type="button" class="btn primary sm" data-msg-save="${esc(m.id)}">Save</button><button type="button" class="btn ghost sm" data-msg-cancel>Cancel</button></div></div>`;
    }
    const body = NexusText.richText(m.text, { question: m.from === "claude" }); // D105: paragraphs, lists, the closing question apart
    const flags = m.from === "claude" && Array.isArray(m.system) && m.system.length ? `<div class="lab-flags"><span class="k">Flagged for the system's fixes</span><ul>${m.system.map((x) => `<li><span class="clock">${esc(String(x.clock || "").slice(-5))}</span> ${esc(x.text)}${flagBadge(flagOf(cur, x.text))}</li>`).join("")}</ul></div>` : "";
    return `<div class="lab-msg ${m.from}"><span class="who">${who}${m.edited ? ' <span class="k">edited</span>' : ""}</span><div class="txt">${body}</div>${flags}${m.from === "claude" ? offersHtml(m, i) : ""}` +
      `<div class="lab-msg-acts">${icon("edit", "Edit", `data-msg-edit="${esc(m.id)}"`)}${icon("del", "Delete", `data-msg-del="${esc(m.id)}"`)}</div></div>`;
  }
  function phraseBox(box) {
    const p = phrasing[box];
    if (p === "asking") return waitLine("Claude is phrasing it. About 20 seconds.", "phrase");
    if (p && p.text) return `<div class="lab-sugg"><p>${esc(p.text).replace(/\n/g, "<br>")}</p><div class="lab-btns"><button type="button" class="btn sm" data-use="${box}">Use this</button><button type="button" class="btn ghost sm" data-drop="${box}">Keep mine</button></div></div>`;
    return `<button type="button" class="lab-link" data-phrase="${box}">Phrase it with Claude</button>`;
  }
  const cell = (k, v) => `<div><span class="k">${k}</span><b>${v}</b></div>`;
  const numsHtml = (t) => cell("Entry", price(t.entry)) + cell(`Stop ${pct(t.stop, t.entry)}`, price(t.stop)) + cell("Target", price(t.target)) + cell("Reward", rewardOf(t).toFixed(1) + "R");
  // what the entry, the stop and the target sit at (server/lab_claude.py entry_read: the chart at the entry and the trader's drawings)
  // (shown for each lesson, the trader's own positions on a trade; the trade itself carries no lines of it in the panel, D61)
  function readLines(rd) {
    if (!rd) return "";
    const lv = (x) => `${esc(x.name)} ${price(x.price)}`;
    const entry = rd.entryIn && rd.entryIn.length ? `in ${rd.entryIn.map(esc).join(", ")}` : "not inside a gap or a channel";
    const beyond = rd.nearestBeyondStop && rd.nearestBeyondStop[0];
    const stop = rd.stopNearLevel && rd.stopNearLevel.length ? `at ${rd.stopNearLevel.map(esc).join(", ")}` : beyond ? `${beyond.pctFromStop}% before ${lv(beyond)}` : "no level near it";
    const way = rd.inTheWayToTarget || [];
    const target = rd.targetAtLevel && rd.targetAtLevel.length ? `at ${rd.targetAtLevel.map(esc).join(", ")}` : rd.targetIn && rd.targetIn.length ? `in ${rd.targetIn.map(esc).join(", ")}` : "at no level";
    return `<dl class="lab-read"><dt>Entry</dt><dd>${entry}</dd><dt>Stop</dt><dd>${stop}</dd><dt>Target</dt><dd>${target}${way.length ? `<span class="k">, ${way.length} level${way.length === 1 ? "" : "s"} in the way, first ${lv(way[0])}</span>` : ""}</dd></dl>`;
  }
  const resultText = (res) => (!res ? "" : res.exit === "target" ? `Target hit, ${rText(res.R)}` : res.exit === "stop" ? `Stop hit, ${rText(res.R)}` : res.exit === "time" ? `Closed after 36 hours, ${rText(res.R)}` : res.exit === "open" ? "Still open" : res.exit === "unknown" ? "Not known, the 1m candles are missing" : "Never reached the entry");
  const resultClass = (res) => (res && res.exit === "target" ? "win" : res && res.exit === "stop" ? "loss" : res && res.exit === "time" ? (res.R > 0 ? "win" : "loss") : "");
  const minsText = (m) => (m == null ? "" : m < 90 ? `after ${m} min` : `after ${(m / 60).toFixed(1)} h`);
  function outcomeHtml(t) {
    if (t.rules && ranOf(t)) { // run to its stop or its target; when the study closed it earlier, that is said once
      const ran = ranOf(t), o = t.rules.outcome, study = o && o.exit === "time" && Number.isFinite(o.R) ? `<span class="k lab-study">The study closed it at the day's end at ${rText(o.R)}. Your rule lets the trade run to its stop or target.</span>` : "";
      return `<p class="lab-outcome"><span class="lab-res ${resultClass(ran)}">${resultText(ran)}</span><span class="k"> ${minsText(ran.mins)}, the rules' trade</span>${study}</p>`;
    }
    if (t.rules && t.rules.outcome) {
      const o = t.rules.outcome, res = { exit: o.exit === "time" ? (o.R > 0 ? "target" : "stop") : o.exit, R: o.R };
      return `<p class="lab-outcome"><span class="lab-res ${resultClass(res)}">${o.exit === "time" ? `Closed at the day's end, ${rText(o.R)}` : resultText(res)}</span><span class="k"> ${minsText(o.mins)}, the rules' trade</span></p>`;
    }
    if (t.locked && t.result) return `<p class="lab-outcome"><span class="lab-res ${resultClass(t.result)}">${resultText(t.result)}</span><span class="k"> ${minsText(t.result.mins)}</span>${typeof systemOf === "function" && systemOf(t) ? "" : '<button type="button" class="lab-link" id="labUnlock">Unlock to move it</button>'}</p>`; // a system trade's position is the system's
    return `<div class="lab-lock"><button type="button" class="btn" id="labLock">Lock the position</button><span class="k">Fixes it and shows how it did.</span></div>`;
  }
  // the name and the why of the grade: two matching rows (label, input, Suggest), Claude's suggestions under each (D54, D55)
  function formHtml(t) {
    const DISMISS = '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M4 4l8 8M12 4l-8 8" stroke="currentColor" stroke-width="1.4" stroke-linecap="round"/></svg>';
    const dismiss = (what) => `<button type="button" class="lab-dismiss" data-dismiss="${what}" aria-label="Dismiss the suggested ${what}" title="Dismiss">${DISMISS}</button>`;
    const proposed = !naming && !(t.name || "").trim() ? ((t.proposal || {}).names || []) : [];
    const nameSugg = naming === "asking" ? waitLine("Claude is thinking of names. About 20 seconds.", "names") : Array.isArray(naming) ? naming.map((n) => `<button type="button" class="lab-chipbtn" data-use-name="${esc(n)}">${esc(n)}</button>`).join("") + dismiss("names")
      : proposed.length ? proposed.map((n) => `<button type="button" class="lab-chipbtn" data-use-name="${esc(n)}" title="Proposed by Claude with the verdict">${esc(n)}</button>`).join("") : "";
    const whySugg = whying === "asking" ? waitLine("Claude is reading what the price did before the entry. About 20 seconds.", "why")
      : Array.isArray(whying) ? whying.map((w) => `<button type="button" data-use-why="${esc(w)}">${esc(w)}</button>`).join("") + dismiss("whys") : "";
    const gone = t.deletedAt ? " disabled" : "";
    // the name and the why are fields that grow with what is written (fit): all of it is visible, one line while it is short.
    // Each has the panel's full width, its label and Suggest on the line above (beside the label and a button a paragraph
    // stood in a narrow column: the trader, 2026-10-05, "don't look that great")
    return `<div class="lab-form">
      <div class="lab-form-row"><div class="lab-field-head"><label for="labName">Name</label><button type="button" class="lab-link" id="labSuggest" aria-label="Suggest names"${gone}>Suggest</button></div>
        <textarea id="labName" class="lab-name" rows="1" placeholder="Name this setup" maxlength="120" autocomplete="off" spellcheck="false"${gone}>${esc(t.name)}</textarea></div>
      <div class="lab-names" id="labNameMatches" hidden></div>
      ${nameSugg ? `<div class="lab-names lab-sugg-row">${nameSugg}</div>` : ""}
      ${t.grade && !t.deletedAt ? `<div class="lab-form-row"><div class="lab-field-head"><label for="labWhy">Why ${esc(t.grade)}</label><button type="button" class="lab-link" id="labSuggestWhy" aria-label="Suggest a why">Suggest</button></div>
        <textarea id="labWhy" rows="1" placeholder="What makes it ${esc(t.grade)}" maxlength="600" autocomplete="off">${esc(t.gradeWhy || "")}</textarea></div>
      ${whySugg ? `<div class="lab-whys lab-sugg-row">${whySugg}</div>` : ""}` : ""}
    </div>`;
  }
  // the names already in use that hold what is being typed: one click uses one (a setup of the same kind keeps one name)
  function paintNameMatches(typed) {
    const el = $("labNameMatches"); if (!el) return;
    const q = (typed || "").trim().toLowerCase(), t = current();
    const hits = q.length < 2 ? [] : [...new Set((trades || []).filter((x) => x !== t && !x.deletedAt).map((x) => x.name).filter(Boolean))].filter((n) => n.toLowerCase().includes(q) && n.toLowerCase() !== q).slice(0, 4);
    el.hidden = !hits.length;
    el.innerHTML = hits.map((n) => `<button type="button" class="lab-chipbtn" data-use-name="${esc(n)}" title="A name already in use">${esc(n)}</button>`).join("");
  }

  // New trade: the coin, the timeframe and the moment, then the chart opens there in replay
  const localOf = (ms) => new Intl.DateTimeFormat("sv-SE", { timeZone: "Europe/Berlin", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit" }).format(new Date(ms)).replace(" ", "T");
  function quickMoments() {
    // the last start of each killzone in New York time (London 02:00, New York AM 09:30, New York PM 13:30), and a day ago
    const out = [], now = Date.now();
    if (typeof NexusOverlay !== "undefined") for (const name of KILLZONES) {
      const s = NexusOverlay.SETTINGS.sessions.find((x) => x.name === name); if (!s) continue;
      for (let t = Math.floor(now / 60000) * 60000, k = 0; k < 3 * 1440; k++, t -= 60000) if (NexusOverlay.inSession(t, s) && !NexusOverlay.inSession(t - 60000, s)) { out.push([`Last ${name}`, t]); break; }
    }
    out.push(["A day ago", now - 86400000]);
    return out;
  }
  // D120: a new trade's position is drawn on its own coin's candles only, never on the chart that was there before
  const draftOnChart = () => { const c = typeof ChartView !== "undefined" && ChartView.chart; /* a const of the page, never a window property */ return !!(draft && c && c.state && ChartView.lab && ChartView.lab.t && ChartView.lab.t.id === "new" && String(c.state.ready || "").startsWith(`${draft.coin}|`) && c.bars.length && c.onChart && c.onChart.coin === draft.coin); }; // the coin, on any timeframe the trader switched to
  function pickHtml() {
    const p = picking;
    return `<div class="lab-new">
      <h3 class="lab-h">New trade</h3>
      <p class="lab-note">Pick where to look. The chart opens there in replay. Step forward to your entry and draw a long or a short.</p>
      <fieldset class="lab-field"><legend>Coin</legend><div class="lab-coins">${WATCHLIST.map((c) => `<button type="button" data-pick-coin="${c}" aria-pressed="${p.coin === c}">${c}</button>`).join("")}</div></fieldset>
      <fieldset class="lab-field"><legend>Timeframe</legend><div class="lab-seg">${TFS_NEW.map(([v, n]) => `<button type="button" data-pick-tf="${v}" aria-pressed="${p.tf === v}">${n}</button>`).join("")}</div></fieldset>
      <fieldset class="lab-field"><legend>Moment, Berlin time</legend>
        <div class="lab-quick">${quickMoments().map(([n, t]) => `<button type="button" class="lab-chipbtn" data-pick-at="${t}">${esc(n)}</button>`).join("")}</div>
        <label class="sr" for="labNewAt">Date and time, Berlin</label><input id="labNewAt" type="datetime-local" step="60" value="${esc(p.at)}"></fieldset>
      <p class="lab-err" id="labNewErr" role="alert" hidden></p>
      <div class="lab-btns"><button type="button" class="btn primary" id="labNewGo">Open the chart</button><button type="button" class="btn ghost" id="labNewCancel">Cancel</button></div></div>`;
  }

  // the small icon buttons of the review: each says what it does to a screen reader and in its tip
  const IC = {
    up: '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M8 12.5v-9M4 7l4-4 4 4" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"/></svg>',
    down: '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M8 3.5v9M4 9l4 4 4-4" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"/></svg>',
    del: '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M3 4.5h10M6.5 4.5v-2h3v2M4.5 4.5l.6 8.5h5.8l.6-8.5M6.8 7v3.8M9.2 7v3.8" fill="none" stroke="currentColor" stroke-width="1.3" stroke-linecap="round" stroke-linejoin="round"/></svg>',
    edit: '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M3 13l.6-2.8L10.9 3a1.3 1.3 0 0 1 1.9 0l.3.3a1.3 1.3 0 0 1 0 1.9L5.8 12.4z" fill="none" stroke="currentColor" stroke-width="1.3" stroke-linejoin="round"/></svg>',
    go: '<svg viewBox="0 0 16 16" aria-hidden="true"><circle cx="8" cy="8" r="5.5" fill="none" stroke="currentColor" stroke-width="1.3"/><path d="M8 5v3.2l2 1.3" fill="none" stroke="currentColor" stroke-width="1.3" stroke-linecap="round"/></svg>',
  };
  IC.chev = '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M4 6l4 4 4-4" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></svg>';
  IC.list = '<svg viewBox="0 0 16 16" aria-hidden="true"><rect x="2" y="3" width="12" height="10" rx="1.5" fill="none" stroke="currentColor" stroke-width="1.3"/><path d="M6 3v10" stroke="currentColor" stroke-width="1.3"/></svg>';
  IC.cross = '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M4.5 4.5l7 7M11.5 4.5l-7 7" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/></svg>';
  IC.dash = '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M4.5 8h7" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/></svg>';
  IC.check = '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M3.5 8.5l3 3 6-7" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg>';
  // ---- the page folds (the trader, 2026-10-06: "make sure collapsible and sidebar closable ... fun and easy to use"): each
  // part of a trade's page closes and opens from its heading and stays so on every trade; the list of trades hides to give
  // the chart its room. Kept in this browser.
  const stored = (key, empty) => { try { const v = JSON.parse(localStorage.getItem(key)); return v == null ? empty : v; } catch (e) { return empty; } };
  const store = (key, v) => { try { localStorage.setItem(key, JSON.stringify(v)); } catch (e) { /* storage is full or off: the page still works */ } };
  const folds = stored("nexusLabFolds", {});
  let listHidden = stored("nexusLabList", true) === false;
  const sec = (part, title, body) => `<h4 class="lab-sec-h"><button type="button" class="lab-fold" data-fold="${part}" aria-expanded="${!folds[part]}">${IC.chev}<span>${title}</span></button></h4><div class="lab-body"${folds[part] ? " hidden" : ""}>${body}</div>`;
  function setFold(part, folded) {
    folds[part] = !!folded; store("nexusLabFolds", folds);
    const el = document.querySelector(`#labDetail [data-part="${part}"]`); if (!el) return;
    const b = el.querySelector(".lab-fold"), body = el.querySelector(".lab-body");
    if (b) b.setAttribute("aria-expanded", String(!folded)); if (body) body.hidden = !!folded;
    if (!folded) el.querySelectorAll("textarea").forEach(fit);
  }
  function goTo(part) { setFold(part, false); const el = document.querySelector(`#labDetail [data-part="${part}"]`); if (el) el.scrollIntoView({ block: "start" }); }
  const applyList = () => { const el = document.querySelector(".lab"); if (el) el.classList.toggle("no-list", listHidden); if (typeof setPanel === "function") setPanel(panelW); };
  // The path: the four parts of a review in their order, each saying where it stands, each one click away.
  function pathHtml(t) {
    const d = t.dialog || [], lastC = [...d].reverse().find((m) => m.from === "claude"), steps = scriptOf(t).steps.length, ms = momentsOf(t).filter((m) => m.part !== "context").length, named = !!(t.name || "").trim();
    const cs = entryChecksOf(t);
    const parts = [
      ["talk", "Talk", talkDone(t), talkDone(t) ? "done" : d.length ? "started" : "not yet"], // the count is in the talk's card
      ["story", "Story", (t.story || []).length > 0 && !storyOld(t), (t.story || []).length ? (storyOld(t) ? "old" : `${t.story.length} lines`) : ms ? "not yet" : "no candles"],
      ["checklist", "Checklist", cs.length > 0, cs.length ? `${entryWith(cs)} of ${cs.length}` : "none"],
      ["verdict", "Verdict", !!(t.grade && named), t.grade ? (named ? t.grade : `${t.grade}, no name`) : "no grade"],
      ["script", "Script", steps > 0, steps ? `${steps} step${steps === 1 ? "" : "s"}` : "empty"],
    ];
    // before the talk is done only the talk can be walked to (D102): the rest says it comes after it and gives nothing away
    const open = afterTalkShown(t);
    return parts.map(([part, name, done, st0], k) => { const shut = !open && part !== "talk", st = shut ? "later" : st0; done = done && !shut; return `<button type="button" data-go="${part}" data-done="${done}"${shut ? ' disabled title="After the talk"' : ""}><span class="n" aria-hidden="true">${done ? IC.check : ""}</span><span class="nm">${name}</span><span class="st">${esc(st)}</span></button>`; }).join("");
  }
  function paintPath(t) { const el = $("labPath"); if (el && t && current() === t) el.innerHTML = pathHtml(t); }
  // what the talk settled (Claude's running list with its last answer, D72), as lines of the script not taken yet
  const kindSay = (x) => (x.kind === "step" ? (x.must ? "Step, must" : "Step, nice to have") : KIND_WORDS[x.kind]);
  function openSettled(t) {
    const m = [...(t.dialog || [])].reverse().find((x) => x.from === "claude" && (x.settled || []).length), named = !!(t.name || "").trim();
    const all = m ? m.settled.map((x) => ({ kind: x.kind === "valid" || x.kind === "invalid" ? x.kind : "step", must: x.kind !== "nice", text: x.text })) : [];
    return all.filter((x) => !(named && ground.some((g) => same(g.setup, t.name) && same(g.text, x.text))));
  }
  // the lines leave once Claude's redo wrote the script (it read the whole talk; its wording differs from the talk's lines, so
  // they would stand as "not taken" forever), or when the trader hides them (2026-10-10: "why this still exist after i did
  // the re-do with claude")
  const redoWroteScript = (t) => (t.versions || []).some((v) => v.why === "before Claude's new review was used") && scriptOf(t).steps.length > 0;
  function settledHtml(t) {
    const lines = openSettled(t), named = !!(t.name || "").trim(); if (!lines.length || t.settledHidden || redoWroteScript(t) || filledIn(t)) return "";
    return `<div class="lab-settled"><h5>From your talk with Claude <button type="button" class="lab-link" id="labSettledHide" aria-label="Hide what the talk settled">Hide</button></h5><p class="k">${named ? "What you two settled. Take the lines that are right into the script." : "What you two settled. Name the setup to take these into its script."}</p>
      <ul>${lines.map((x, k) => `<li><span class="kind">${kindSay(x)}</span><span class="txt">${esc(x.text)}</span>${named ? `<button type="button" class="lab-act" data-settled-add="${k}">Add</button>` : ""}</li>`).join("")}</ul>
      ${named && lines.length > 1 ? '<div class="lab-btns"><button type="button" class="btn sm" id="labSettledAll">Add all</button></div>' : ""}</div>`;
  }
  // ---- the talk's window (D73; the trader, 2026-10-06: "i need the talk to become in a modal conversation instead, i can't have
  // a never ending scrollable sidebar"). The conversation is a window over the list and the trade's page: the chart stays whole
  // beside it and works (Claude's Go to, Show and Draw act on it), the messages scroll inside the window, the box to write in
  // stays at its foot. The trade's page keeps only where the talk stands and Claude's last words.
  let talkOpen = false;
  const FINISH = "Finish the talk now. No more questions: for anything still open, take your best assumption, list everything settled, and say you are done.";
  function talkSummary(t) {
    const d = t.dialog || [], lastC = [...d].reverse().find((m) => m.from === "claude"), waits = d.length && d[d.length - 1].from === "trader" && !thinking;
    const last = lastC && !talkDone(t) ? `<div class="lab-last"><span class="who">Claude, last</span>${NexusText.richText(lastC.text, { question: true })}</div>` : "";
    const count = `${d.length} message${d.length === 1 ? "" : "s"}`, note = thinking ? "Claude is answering." : waits ? `${count}. Your last one has no answer yet.` : d.length ? count : "Tell the story in your words, or let Claude start.";
    const say = thinking ? "Claude is answering." : waits ? "Your last message has no answer yet." : d.length ? "" : "Tell the story in your words, or let Claude start.";
    const after = talkDone(t) ? "" : '<p class="k lab-after">After the talk: what happened, the checklist with what the talk found, your verdict and the script.</p>';
    // where the talk stands, in one line with a dot: not started, waiting for Claude or for you, done
    const stand = !d.length ? ["new", "Not started"] : thinking ? ["busy", "Claude is answering"] : talkDone(t) ? ["done", `Done, ${count}`] : talkReady(t) ? ["open", `${count}, Claude has what it needs`] : waits ? ["busy", `${count}, your last one has no answer yet`] : ["open", `${count}, Claude is waiting for your answer`];
    const asks = !talkOpen && lastC && !lastC.done && !waits && !thinking ? (lastC.text.match(/[^.!?\n]*\?(?=\s*$)/) || [""])[0].trim() : "";
    const head = `<p class="lab-talk-stand ${stand[0]}"><span class="dot" aria-hidden="true"></span>${esc(stand[1])}</p>${asks ? `<p class="lab-talk-asks"><span class="k">Claude asks</span>${esc(asks)}</p>` : ""}`;
    const button = `<div class="lab-talk-in"><button type="button" class="btn${d.length && !talkDone(t) ? " primary" : ""}" id="labTalkOpen" aria-expanded="${talkOpen}">${d.length ? "Open the talk" : "Start the talk"}</button>${!d.length && say ? `<span class="k">${say}</span>` : ""}</div>`;
    return `<div class="lab-talk-card">${head}${talkOpen ? "" : talkState(t)}${button}${after}</div>`;
  }
  // more ways on from the box to write in: ask again when the last message got no answer, and finish the talk (Claude stops
  // asking, takes its best assumption for what is open and says it is done)
  function talkMore(t) {
    const d = t.dialog || [], last = d[d.length - 1], lastC = [...d].reverse().find((m) => m.from === "claude"); if (thinking || !d.length) return "";
    return (last.from === "trader" ? '<button type="button" class="btn ghost" id="labRetry">Ask Claude again</button>' : "") + (lastC && !lastC.done ? '<button type="button" class="btn ghost" id="labFinish">Finish the talk with Claude</button>' : "");
  }
  function paintTalk(t, html) {
    const win = $("labTalk"), body = $("labTalkBody"); if (!win || !body) return;
    const back = $("labTalkBack");
    if (!t || t.deletedAt || !talkOpen) { if (!t || t.deletedAt) talkOpen = false; win.hidden = true; if (back) back.hidden = true; body.innerHTML = ""; return; }
    if (back) back.hidden = false;
    if (win.hidden) { const h = $("labTalkHint"); if (h) h.textContent = ""; }
    const held = document.activeElement && document.activeElement.closest && document.activeElement.closest("#labTalk") ? document.activeElement.id : null; // the window keeps the keys through a repaint
    const old = $("labConv"), was = old ? { top: old.scrollTop, end: old.scrollHeight - old.scrollTop - old.clientHeight < 40, n: old.children.length } : null;
    body.innerHTML = html; win.hidden = false;
    $("labTalkSub").textContent = `${t.coin} ${t.side === 1 ? "buy" : "sell"}, ${titleOf(t)}`;
    const rs = $("labTalkRestart"); if (rs) rs.hidden = !(t.dialog || []).length || thinking;
    // what was agreed on other trades: a small button in the head that opens over the talk (it took a row of the talk's room)
    const ag = $("labTalkAgreed"); if (ag) { const was = ag.querySelector("details"), open = was && was.open; ag.innerHTML = groundHtml(t); const now = ag.querySelector("details"); if (now && open) now.open = true; }
    body.querySelectorAll("textarea").forEach(fit);
    if (held !== null) { const f = (held && $(held)) || $("labAsk"); if (f) f.focus({ preventScroll: true }); }
    const conv = $("labConv"); if (conv) conv.scrollTop = !was || was.end || conv.children.length !== was.n ? conv.scrollHeight : was.top; // the newest in view, unless the trader reads further up
  }
  function openTalk() {
    if (!current()) return;
    talkOpen = true; const sc = $("labDetail").scrollTop; paintDetail(); $("labDetail").scrollTop = sc;
    const box = $("labAsk"); if (box) box.focus();
  }
  function closeTalk() {
    if (!talkOpen) return;
    talkOpen = false; const sc = $("labDetail").scrollTop; paintDetail(); $("labDetail").scrollTop = sc;
    const b = $("labTalkOpen"); if (b) b.focus();
  }
  // where the talk stands: what Claude still calls open, or its word that it has what the script needs
  // inWindow: in the talk's window the open points are one compact row of tags, so the conversation keeps its room (2026-10-11)
  function talkState(t, inWindow) {
    const m = [...(t.dialog || [])].reverse().find((x) => x.from === "claude"); if (!m || thinking) return "";
    // what Claude says the script holds, folded in the window so the talk keeps its room
    const holds = `<details class="lab-holds"><summary>What it holds</summary><p>${esc(m.done)}</p></details>`;
    if (m.done && !talkDone(t)) return `<div class="lab-ready"><p><b>Claude has what the script needs.</b> Talk on, or wrap up.</p>${holds}<button type="button" class="btn sm" id="labWrap">Wrap up the talk</button></div>`;
    if (m.done) {
      const filled = (t.story || []).length > 0 && !storyOld(t);
      const fill = '<button type="button" class="btn sm primary" id="labFill" data-tip="Claude writes what happened, proposes the verdict and drafts the script, for you to check">Fill the review with Claude</button>';
      const act = filling[t.id] ? waitLine("Claude is filling the review from this talk.", "fill")
        : filled ? '<button type="button" class="btn sm" id="labToScript">Go to the script</button>'
        : inWindow ? fill : fill + '<span class="k">Claude writes what happened, proposes the verdict and drafts the script, for you to check.</span>';
      if (inWindow) return `<div class="lab-done lab-ready"><p><b>Talk wrapped up.</b> Write on to open it again.</p>${holds}<div class="lab-btns">${act}</div></div>`;
      return `<div class="lab-done"><p><b>Claude has what the script needs.</b> ${esc(m.done)}</p><div class="lab-btns">${act}</div></div>`;
    }
    if (inWindow && (m.open || []).length) return `<div class="lab-open lab-open-row"><span class="lab-open-h">Still open</span>${m.open.map((x) => `<span class="lab-open-tag">${esc(x.charAt(0).toUpperCase() + x.slice(1))}</span>`).join("")}</div>`;
    return (m.open || []).length ? `<div class="lab-open"><p class="lab-open-h">Still open</p><ul>${m.open.map((x) => `<li>${esc(x.charAt(0).toUpperCase() + x.slice(1))}</li>`).join("")}</ul></div>` : "";
  }
  const icon = (name, label, attrs) => `<button type="button" class="lab-icon" ${attrs} aria-label="${label}" title="${label}">${IC[name]}</button>`;

  // ---- the setup's script (D69): where the story of a trade leads. The trader, 2026-10-05: "the review filling to feel like a
  // story that leads to have a defined system with rules that helps the system reproduce the trade". A script belongs to a
  // setup's name: its steps in the order they happen, each a must or a nice to have, the cases where the setup still counts
  // and the ones where it does not. The trader writes it, Claude drafts and adds to it (the trader takes each line), and
  // every trade with that name is checked against it. Kept with what the two agreed (/api/lab/ground).
  const drafts = {}; // trade id -> "asking", or Claude's draft { steps, valid, invalid, ask }
  let ruleEdit = null; // the id of the line being changed
  const same = (a, b) => (a || "").trim().toLowerCase() === (b || "").trim().toLowerCase();
  const scriptOf = (t) => { const mine = ground.filter((g) => (t.name || "").trim() && same(g.setup, t.name)), k = (g) => (g.kind === "valid" || g.kind === "invalid" ? g.kind : "step"); return { steps: mine.filter((g) => k(g) === "step"), valid: mine.filter((g) => k(g) === "valid"), invalid: mine.filter((g) => k(g) === "invalid") }; };
  const loose = (x) => (x || "").trim().toLowerCase().replace(/[\s.;:!]+$/, ""), sameLine = (a, b) => loose(a) === loose(b); // a step and its check, whatever the last full stop
  const lastChecks = (t) => { const m = [...(t.dialog || [])].reverse().find((x) => x.from === "claude" && (x.checks || []).length); return m ? m.checks : []; };
  const draftLines = (d) => (d && d !== "asking" ? d.steps.map((x) => ({ kind: "step", must: x.must, text: x.text, on: x.on, time: x.time })).concat(d.valid.map((x) => ({ kind: "valid", text: x })), d.invalid.map((x) => ({ kind: "invalid", text: x }))) : []);
  const KIND_WORDS = { valid: "Still counts when", invalid: "Does not count when" };
  function scriptHtml(t) {
    if (!(t.name || "").trim()) return sec("script", "The setup", `<p class="k lab-script-note">Name the setup above. Its script is written here: the steps that make it, so the system can later find trades like this one.</p>${settledHtml(t)}`);
    // the other trades that carry this name: one click opens each (a trade can look like another and not be the same)
    const alike = (trades || []).filter((x) => !x.deletedAt && x.id !== t.id && same(x.name, t.name));
    const others = alike.length ? `<ul class="lab-alike">${alike.slice(0, 8).map((x) => `<li><button type="button" class="lab-link" data-open-trade="${esc(x.id)}">${esc(x.coin)} ${x.side === 1 ? "buy" : "sell"}, ${esc(berlin.format(new Date(x.entryTime)))}</button><span class="k">${rOf(x) != null ? rText(rOf(x)) : "no result yet"}${x.grade ? `, ${esc(x.grade)}` : ""}</span></li>`).join("")}</ul>` : "";
    const sc = scriptOf(t), n = (trades || []).filter((x) => !x.deletedAt && same(x.name, t.name)).length, dr = drafts[t.id], checks = lastChecks(t);
    const word = { yes: "Kept", no: "Broken", unsure: "Unclear" };
    const text = (g) => (ruleEdit === g.id ? `<label class="sr" for="labRuleEdit">Change this line</label><textarea id="labRuleEdit" rows="1" maxlength="400" data-rule="${esc(g.id)}">${esc(g.text)}</textarea>` : `<button type="button" class="lab-rule-text" data-rule-edit="${esc(g.id)}" title="Click to change">${esc(g.text)}</button>`);
    const step = (g, k) => {
      const c = checks.find((x) => sameLine(x.rule, g.text));
      const check = c ? (Number.isFinite(c.time) ? `<button type="button" class="lab-step-check ${esc(c.ok)}" data-moment="${c.time}" title="On this trade. Click to see it on the chart.">${word[c.ok] || "Unclear"} at ${hhmm.format(new Date(c.time))}</button>` : `<span class="lab-step-check ${esc(c.ok)}" title="On this trade">${word[c.ok] || "Unclear"}</span>`) : "";
      return `<li class="lab-step${g.must ? "" : " nice"}"><span class="num">${k + 1}</span><div class="body">${text(g)}
        <div class="meta"><button type="button" class="lab-must" data-rule-must="${esc(g.id)}" aria-pressed="${g.must}" title="${g.must ? "The setup needs this step. Click to make it a nice to have." : "The setup is better with it. Click to make it a must."}">${g.must ? "Must" : "Nice to have"}</button>${g.on ? `<span class="on">${esc(g.on)}</span>` : ""}${check}
        <div class="tools">${icon("up", "Move up", `data-rule-move="${esc(g.id)}:-1"${k === 0 ? " disabled" : ""}`)}${icon("down", "Move down", `data-rule-move="${esc(g.id)}:1"${k === sc.steps.length - 1 ? " disabled" : ""}`)}${icon("del", "Remove", `data-rule-del="${esc(g.id)}"`)}</div></div></div></li>`;
    };
    const line = (g) => `<li>${text(g)}<div class="tools">${icon("del", "Remove", `data-rule-del="${esc(g.id)}"`)}</div></li>`;
    const add = (id, kind, label, hold) => `<div class="lab-rule-add"><label class="sr" for="${id}">${label}</label><input id="${id}" data-add-kind="${kind}" placeholder="${hold}" maxlength="400" autocomplete="off"></div>`;
    const has = (x) => ground.some((g) => same(g.setup, t.name) && same(g.text, x.text));
    const lines = draftLines(dr), open = lines.filter((x) => !has(x));
    const draft = dr === "asking" ? waitLine("Claude is writing the script from this review. About a minute.", "script")
      : lines.length || (dr && dr.ask) ? `<div class="lab-draft"><h5>Claude's draft</h5><p class="k">Take the lines you agree with. Nothing is kept until you do.</p>
        <ul>${lines.map((x, k) => `<li><span class="kind">${x.kind === "step" ? (x.must ? "Step, must" : "Step, nice to have") : KIND_WORDS[x.kind]}</span><span class="txt">${esc(x.text)}</span>${Number.isFinite(x.time) ? icon("go", `Go to ${hhmm.format(new Date(x.time))}`, `data-moment="${x.time}"`) : ""}<button type="button" class="lab-act" data-draft-add="${k}"${has(x) ? " disabled" : ""}>${has(x) ? "Added" : "Add"}</button></li>`).join("")}</ul>
        ${dr.ask ? `<p class="lab-draft-ask"><span>Claude asks: ${esc(dr.ask)}</span><button type="button" class="lab-link" id="labDraftAnswer">Answer it</button></p>` : ""}
        <div class="lab-btns">${open.length > 1 ? '<button type="button" class="btn sm" id="labDraftAll">Add all</button>' : ""}<button type="button" class="btn ghost sm" id="labDraftDrop">Dismiss</button></div></div>` : "";
    return sec("script", `The script of ${esc(t.name.trim())}`, `<p class="k lab-script-note">Its steps, in order. This is what the system will look for.</p>
      ${n > 1 ? `<p class="k lab-script-count">${n} trades have this name</p>` : ""}${others}
      <h5 class="lab-part">Steps</h5>
      ${sc.steps.length ? `<ol class="lab-steps">${sc.steps.map(step).join("")}</ol>` : ""}
      ${add("labStepNew", "step", "A new step", sc.steps.length ? "Add the next step" : "The first step, in your words")}
      <h5 class="lab-part">Still counts when</h5>
      ${sc.valid.length ? `<ul class="lab-rules lab-valid">${sc.valid.map(line).join("")}</ul>` : ""}
      ${add("labValidNew", "valid", "A case where the setup still counts", "Add a case, say: against the 4H")}
      <h5 class="lab-part">Does not count when</h5>
      ${sc.invalid.length ? `<ul class="lab-rules lab-invalid">${sc.invalid.map(line).join("")}</ul>` : ""}
      ${add("labInvalidNew", "invalid", "What makes it not this setup", "Add a case, say: a close beyond")}
      <div class="lab-btns lab-script-acts"><button type="button" class="btn" id="labDraft"${dr === "asking" ? " disabled" : ""}>${sc.steps.length ? "Let Claude add to it" : "Let Claude draft it"}</button>${sc.steps.length ? `<button type="button" class="btn ghost" id="labCheck"${thinking ? " disabled" : ""}>Check this trade with Claude</button>` : ""}</div>
      ${settledHtml(t)}${draft}`);
  }
  function paintScript(t, focus) {
    const el = $("labScript"); if (!el || !t || current() !== t) return;
    el.innerHTML = scriptHtml(t); el.querySelectorAll("textarea").forEach(fit);
    const f = focus && $(focus); if (f) { f.focus(); if (f.select && focus === "labRuleEdit") f.select(); }
  }
  // one call for every change of what is kept: the list comes back whole
  async function groundCall(method, path, body, focus) {
    try { ground = (await api(method, path, body)).ground; } catch (err) { hint(err.message); return false; }
    paintScript(current(), focus); paintPath(current());
    const c = $("labChecks"); if (c && current()) c.innerHTML = checksHtml(current()); // a check that is a step now shows on the step only
    return true;
  }
  const addLine = (t, x, focus) => groundCall("POST", "/api/lab/ground", { text: x.text, setup: t.name.trim(), trade: t.id, kind: x.kind, must: x.must !== false, on: x.on || "" }, focus);
  // a draft with every line taken has done its work (its question stays until dismissed)
  function doneDraft(t) { const d = drafts[t.id]; if (d && d !== "asking" && !d.ask && draftLines(d).every((x) => ground.some((g) => same(g.setup, t.name) && same(g.text, x.text)))) delete drafts[t.id]; if (d && d !== "asking" && d.ask && draftLines(d).every((x) => ground.some((g) => same(g.setup, t.name) && same(g.text, x.text)))) drafts[t.id] = { steps: [], valid: [], invalid: [], ask: d.ask }; paintScript(current()); }
  async function askDraft(t) {
    drafts[t.id] = "asking"; paintScript(t);
    try { drafts[t.id] = (await claude("script", "/api/lab/trades/script", { id: t.id })).draft; }
    catch (err) { delete drafts[t.id]; hint(err.message); }
    paintScript(current());
  }

  // ---- what happened: the trade as a line of moments (the server works them out on the candles, lab_eyes.moments). The
  // trader, 2026-10-05: "the review has to have a story ... story telling review line ... interactive with the chart". A
  // click puts the replay on that moment.
  // D87 (the trader, 2026-10-08: "i'm just playing around the chart i need the system to wait for my confirmation go"): a new
  // trade of the trader's own is read only after Go; a trade from before has no ready and counts as gone
  const isReady = (t) => !t || t.source !== "mine" || t.ready !== false;
  const goHtml = () => '<div class="lab-go"><p>Place the position as you like: nothing is read yet. When it stands where you want it, press Go. The system reads the trade (the checklist and everything it saw), the review starts, and you can lock it.</p><button type="button" class="btn primary" id="labGo">Go</button></div>';
  const goAgainHtml = () => '<div class="lab-go again"><p>The position moved since Go. The system reads the new one when you press Go again. Until then it cannot be locked, and Claude knows the talk before the move was about the old one.</p><button type="button" class="btn primary" id="labGo">Go again</button></div>';
  // ---- Claude redoes the whole review, and a review has versions (D88; the trader, 2026-10-08: "with one click it shall use
  // all its capabilities to make the review so perfect and well aligned and it shall propose the new review fully before i
  // submit it again and we shall have history at older review")
  const redoing = {}; // trade id -> Claude is writing its new review
  const when = (ms) => berlin.format(new Date(ms));
  function redoBarHtml(t) {
    if (redoing[t.id]) return `<div class="lab-redo-bar">${waitLine("Claude is redoing the whole review from the talk, the chart, every indicator and your other trades. About two minutes.", "redo")}</div>`;
    return ""; // the button stands in the title row (9.60): redoBtn
  }
  const redoBtn = (t) => (redoing[t.id] ? "" : `<button type="button" class="btn ghost sm lab-redo-btn" id="labRedo" aria-label="${t.redo ? "Redo it again" : "Redo the review with Claude"}" data-tip="A whole new review from everything there is, for you to compare and take what is right" data-tip-align="left">${t.redo ? "Redo with Claude again" : "Redo with Claude"}</button>`);
  const lineList = (xs) => `<ol class="lab-redo-lines">${xs.map((x) => `<li><span class="clock">${esc(String(x.clock || "").slice(-5))}</span><span>${esc(x.text)}</span></li>`).join("")}</ol>`;
  function verdictView(v, name) {
    const chips = [...(v.right || []).map((x) => ["right", x]), ...(v.better || []).map((x) => ["better", x])];
    return `${v.grade ? `<p class="lab-redo-grade"><b>${esc(v.grade)}</b>${v.why ? ` <span>${esc(v.why)}</span>` : ""}</p>` : ""}`
      + (chips.length ? `<p class="lab-redo-chips">${chips.map(([k, x]) => `<span class="${k}">${esc(x)}</span>`).join("")}</p>` : "")
      + (name ? `<p class="k">Name: ${esc(name)}</p>` : "");
  }
  function scriptView(sc) {
    const steps = sc.steps || [], valid = sc.valid || [], invalid = sc.invalid || [];
    return (steps.length ? `<ol class="lab-redo-steps">${steps.map((x) => `<li><span class="k">${x.must === false ? "nice" : "must"}</span> ${esc(x.text)}</li>`).join("")}</ol>` : "")
      + (valid.length ? `<p class="k">Still counts when</p><ul class="lab-redo-steps">${valid.map((x) => `<li>${esc(x)}</li>`).join("")}</ul>` : "")
      + (invalid.length ? `<p class="k">Does not count when</p><ul class="lab-redo-steps">${invalid.map((x) => `<li>${esc(x)}</li>`).join("")}</ul>` : "");
  }
  function redoHtml(t) {
    const r = t.redo; if (!r || redoing[t.id]) return "";
    const used = r.used || [];
    const part = (key, title, body, use) => body ? `<div class="lab-redo-part"><div class="lab-redo-h"><h5>${title}</h5>${used.includes(key) ? '<span class="k">Used</span>' : use ? `<button type="button" class="lab-link" data-redo-use="${key}">Use this</button>` : ""}</div>${body}</div>` : "";
    const v = r.verdict || {}, name = (t.name || "").trim() || (v.names || [])[0] || "";
    const sys = (r.system || []).length ? `${lineList(r.system)}<p class="k">Kept for the fixes of the system's reading.</p>` : "";
    return `<section class="lab-sec lab-redo-sec" id="labRedoNew" data-part="redo">${sec("redo", "Claude's new review", `<p class="k lab-story-note">Written ${esc(when(r.at))} from everything there is about this trade. Take what is right: your review becomes a version in the history first.</p>`
      + part("story", "What happened", (r.story || []).length ? lineList(r.story) : "", true)
      + part("verdict", "Verdict", verdictView(v, name), true)
      + part("script", `Script of ${esc(name || "the setup")}`, scriptView(r.script || {}), !!name)
      + part("system", "What the system missed", sys, false)
      + '<div class="lab-btns"><button type="button" class="btn primary" data-redo-use="all">Use all</button><button type="button" class="btn ghost" id="labRedoDismiss">Dismiss</button></div>')}</section>`;
  }
  // anything to clean: a talk, a story, a verdict or a name, a lock or the system's read (D104)
  const cleanable = (t) => !!((t.dialog || []).length || (t.story || []).length || t.grade || (t.name || "").trim() || (t.tags || []).length || t.locked || t.proposal || t.redo || (t.ready !== false));
  const WHY_SAY = { submitted: "Kept when you submitted it", "started over": "Kept before you started the review over", "before Claude's new review was used": "Kept before Claude's new review was used", "started the talk over": "Kept before you started the talk over", cleaned: "Kept before you cleaned the review" };
  const stamp = new Intl.DateTimeFormat("en-GB", { timeZone: "Europe/Berlin", weekday: "short", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" }); // "Sat 10 Oct, 19:51"
  const gradeBadge = (g) => (g ? `<span class="lab-grade g-${g === "A+" ? "ap" : g === "A" ? "a" : "skip"}">${esc(g)}</span>` : "");
  function historyHtml(t) {
    const vs = [...(t.versions || [])].reverse();
    // a version as a card: which one and when, the grade as a badge with the setup's name, and why it was kept
    const row = (v) => { const rv = v.review || {}; return `<li class="lab-ver-row"><button type="button" class="lab-ver" data-version="${v.n}" aria-label="Open version ${v.n}"><span class="n">Version ${v.n}</span><span class="t">${esc(stamp.format(new Date(v.at)))}</span><span class="g">${gradeBadge(rv.grade)}${rv.name ? `<span class="nm">${esc(rv.name)}</span>` : rv.grade ? "" : '<span class="nm k">Not graded</span>'}</span><span class="k">${esc(WHY_SAY[v.why] || v.why)}</span></button>${icon("del", `Delete version ${v.n}`, `data-version-del="${v.n}"`)}</li>`; };
    return `<section class="lab-sec lab-hist-sec" data-part="history">${sec("history", "History", (vs.length ? `<ol class="lab-vers">${vs.map(row).join("")}</ol>` : '<p class="k">Each review is kept here when you submit it, start over, or use Claude\'s new review.</p>')
      + (cleanable(t) ? '<p class="lab-told-foot"><span class="k">Keeps the trade and its position. The talk, what happened, the verdict and the lock start empty.</span><button type="button" class="lab-link" id="labRestart">Clean the review</button></p>' : ""))}</section>`;
  }
  function openVersion(t, n) {
    const v = (t.versions || []).find((x) => x.n === n); if (!v) return;
    const rv = v.review || {}, talk = rv.dialog || [];
    $("labVersionTitle").textContent = `Version ${v.n}, ${when(v.at)}. ${WHY_SAY[v.why] || v.why}.`;
    $("labVersionBody").innerHTML = `${(rv.story || []).length ? `<h5>What happened</h5>${lineList(rv.story)}` : ""}`
      + `<h5>Verdict</h5>${verdictView({ right: rv.tags || [], grade: rv.grade, why: rv.gradeWhy }, rv.name) || '<p class="k">Not graded.</p>'}`
      + ((v.script || []).length ? `<h5>Script</h5>${scriptView({ steps: v.script.filter((x) => x.kind === "step"), valid: v.script.filter((x) => x.kind === "valid").map((x) => x.text), invalid: v.script.filter((x) => x.kind === "invalid").map((x) => x.text) })}` : "")
      + `<h5>The talk, ${talk.length} message${talk.length === 1 ? "" : "s"}</h5>${talk.length ? `<div class="lab-ver-talk">${talk.map((m) => `<p><b>${m.from === "claude" ? "Claude" : "You"}</b> ${esc(m.text)}</p>`).join("")}</div>` : '<p class="k">No talk.</p>'}`;
    $("labVersion").showModal(); $("labVersionClose").focus();
  }
  async function askRedo(t) {
    if (redoing[t.id]) return;
    const repaint = () => { if (cur === t.id) { const sc = $("labDetail").scrollTop; paintDetail(); $("labDetail").scrollTop = sc; } };
    redoing[t.id] = true; repaint();
    try { replace((await claude("redo", "/api/lab/trades/redo", { id: t.id })).trade); hint("Claude's new review is below the path. Take what is right."); } catch (err) { hint(err.message); }
    delete redoing[t.id]; repaint(); paintList();
  }
  const momentsOf = (t) => { const rd = reads[t.id] && reads[t.id] !== "reading" ? reads[t.id] : cachedReads[t.id]; return (rd && Array.isArray(rd.moments) && rd.moments) || []; };
  // ---- the entry checklist (D83; the trader, 2026-10-07: "make the system think like a human professional trader where we
  // clearly mark a checklist of what happened to be convinced to enter a trade"): the ten checks of the trading rules, worked
  // out by the system from the market map and the candles, each a fact at its minute. A click puts the replay there. Which
  // checks a setup must pass is its script, not this list.
  const entryChecksOf = (t) => { const rd = reads[t.id] && reads[t.id] !== "reading" ? reads[t.id] : cachedReads[t.id]; return (rd && Array.isArray(rd.checks) && rd.checks) || []; };
  const ENTRY_SAY = { true: ["with", "With the rule", "check"], false: ["against", "Against the rule", "cross"], null: ["unread", "Not read", "dash"] };
  const entryWith = (cs) => cs.filter((c) => c.ok === true).length;
  // what the talk found the system missed (D100): Claude's SYSTEM lines, each at its minute; the list the detection fixes are
  // worked from, kept with the message and in the lab's system notes
  const foundOf = (t) => (t.dialog || []).flatMap((m) => (m.from === "claude" && Array.isArray(m.system) ? m.system : []));
  function entryChecksHtml(t) {
    const cs = entryChecksOf(t), found = foundOf(t); if (!cs.length && !found.length) return "";
    const row = (c) => { const [cls, said, icon] = ENTRY_SAY[String(c.ok)]; return `<li><button type="button" class="lab-entry-check ${cls}" data-moment="${Number(c.t)}"${nowAt[t.id] === Number(c.t) ? ' aria-current="true"' : ""} title="${esc(c.rule || "")}"><span class="mk">${IC[icon]}</span><span class="sr">${said}: </span><span class="nm">${esc(c.title)}</span><span class="what">${esc(c.fact)}</span></button></li>`; };
    const list = cs.length ? `<p class="k lab-story-note">${entryWith(cs)} of ${cs.length} with the trading rules. Worked out by the system from the market map and the candles: click a line and the chart goes there.</p><ol class="lab-entry-list">${cs.map(row).join("")}</ol>` : "";
    const notes = found.length ? `<div class="lab-found"><h5 class="lab-part">What the talk found the system missed (${found.length})</h5><ol class="lab-moments">${found.map((x) => `<li><button type="button" class="lab-moment" data-moment="${Number(x.t)}"${nowAt[t.id] === Number(x.t) ? ' aria-current="true"' : ""}><span class="clock">${esc(String(x.clock || "").slice(-5))}</span><span class="what">${esc(x.text)}</span></button></li>`).join("")}</ol><p class="k">Kept for the fixes of the system's reading.</p></div>` : "";
    return sec("checklist", "Checklist", list + notes);
  }
  function momentsHtml(t) {
    const ms = momentsOf(t); if (!ms.length && !(t.story || []).length) return ""; // the trade is read, or has a story (D88)
    // Told by Claude (D77; the trader, 2026-10-06: "the what happened is really confusing ... it has to be written with
    // claude instead since it'll have better overview"): a few lines, each at its moment. One telling only (D99; the trader,
    // 2026-10-10: "why do we have 2 what happened sections? i just want one"): the system's own line of moments (D70) is what
    // Claude writes from, with the trader's words; it is not shown as a second line under the story.
    const told = t.story || [];
    // D84 (the trader, 2026-10-08: "the what happened section should be filled after i do the talk with claude instead ... in
    // case i don't agree, i will be able to discuss a point"): written when the talk is done, each line with Discuss
    const line = (x, k) => `<li class="lab-told-row"><button type="button" class="lab-moment told" data-moment="${Number(x.t)}"${nowAt[t.id] === Number(x.t) ? ' aria-current="true"' : ""}><span class="clock">${esc(String(x.clock).slice(-5))}</span><span class="what">${esc(x.text)}</span></button><button type="button" class="lab-icon lab-discuss" data-discuss="${k}" aria-label="Discuss the line of ${esc(String(x.clock).slice(-5))} with Claude" data-tip="Discuss this line with Claude"><svg viewBox="0 0 16 16" aria-hidden="true"><path d="M3 3.5h10a1 1 0 0 1 1 1v5.5a1 1 0 0 1-1 1H8l-3 2.5V11H3a1 1 0 0 1-1-1V4.5a1 1 0 0 1 1-1z" fill="none" stroke="currentColor" stroke-width="1.3" stroke-linejoin="round"/></svg></button></li>`;
    const old = storyOld(t), done = talkDone(t);
    const story = storying[t.id] ? waitLine("Claude is writing what happened from your talk and everything the system saw. About a minute.", "story")
      : told.length ? `<ol class="lab-moments lab-told">${told.map(line).join("")}</ol><p class="lab-told-foot"><span class="k">${old ? ((t.storyPos && !sameList(t.storyPos, posOf(t))) ? "Written for the position before it moved." : "The talk changed after Claude wrote this.") : "Told by Claude after your talk. See a line otherwise? Discuss it."}</span><button type="button" class="lab-link" id="labStoryAsk">Write it again with Claude</button></p>`
      : done ? '<div class="lab-propose"><button type="button" class="btn" id="labStoryAsk">Let Claude tell what happened</button></div>'
      : '<p class="lab-told-foot"><span class="k">Claude writes what happened when your talk is done, from your words and everything the system saw.</span><button type="button" class="lab-link" id="labStoryAsk">Write it now</button></p>';
    return sec("story", "What happened", story);
  }
  const storying = {}; // trade id -> Claude is writing
  const lastClaude = (t) => [...(t.dialog || [])].reverse().find((m) => m.from === "claude");
  // D108 (the trader, 2026-10-11: "what if i want to continue? i want to be able to wrap up myself"): Claude's DONE proposes
  // the end, the trader wraps the talk up (Wrap up the talk, or Finish). A talk filled or submitted before was wrapped up.
  const wrappedUp = (t, c) => !!(c && c.done && (c.wrapped || (t.story || []).length > 0 || !!t.submitted));
  const talkDone = (t) => wrappedUp(t, lastClaude(t));
  const talkReady = (t) => { const c = lastClaude(t); return !!(c && c.done) && !talkDone(t); }; // Claude proposes to wrap up
  // D100 (the trader, 2026-10-10: "i need to do the talk first, and within the talk it will lead to having everything filled
  // out ... we cannot have the system right now to fill things by itself"): the checklist, what happened, the verdict and the
  // script show once the talk is done. A trade reviewed before (a story, a grade or a submitted review) keeps them in sight.
  const everDone = (t) => (t.dialog || []).some((m) => m.from === "claude" && m.done && m.wrapped); // wrapped up once; it may go on
  const afterTalkShown = (t) => everDone(t) || !!t.submitted || !!t.grade || (t.story || []).length > 0;
  // a story is out of date when the talk has messages it was not written after (D84; storyTalk: the server keeps the count)
  // out of date (D104): written from other messages (one deleted, one added) or for another position; a story from before the
  // ids were kept falls back to the count
  const talkIds = (t) => (t.dialog || []).map((m) => m.id);
  const posOf = (t) => [t.side, t.entryTime, t.entry, t.stop, t.target];
  const sameList = (a, b) => Array.isArray(a) && Array.isArray(b) && a.length === b.length && a.every((x, k) => x === b[k]);
  const writtenOld = (ids, pos, t) => !sameList(ids, talkIds(t)) || (Array.isArray(pos) && !sameList(pos, posOf(t)));
  const storyOld = (t) => (t.story || []).length > 0 && (Array.isArray(t.storyIds) ? writtenOld(t.storyIds, t.storyPos, t) : (t.dialog || []).length > (Number.isFinite(t.storyTalk) ? t.storyTalk : 0));
  const proposalOld = (t) => !!(t.proposal && Array.isArray(t.proposal.ids) && writtenOld(t.proposal.ids, t.proposal.pos, t));
  async function askStory(t) {
    if (storying[t.id]) return;
    storying[t.id] = true; paintMoments(t);
    try { replace((await claude("story", "/api/lab/trades/story", { id: t.id })).trade); } catch (err) { hint(err.message); }
    delete storying[t.id]; const now = byId(t.id); if (now && cur === now.id) { paintMoments(now); paintList(); }
  }
  // the talk is done (D84; the trader, 2026-10-08: "the verdict and eventually the setup, the story has to align ... so we
  // have all the rest almost prefilled"): Claude writes what happened, then proposes the verdict with the setup's name, and
  // drafts the script once the setup has a name. Each reads the talk and the one before it.
  const filling = {}; // trade id -> Claude is filling the review at the trader's word (D102)
  // D118: a review Claude filled shows only what is in it: the answers picked, the grade, the name, the why, the script; no
  // proposal left to pick from, no suggestions, no question. The trader deletes, edits and adds on what is there.
  const filledIn = (t) => !!(t && t.filledAt) && !filling[t.id];
  const FILL_STEPS = [["story", "What happened"], ["verdict", "The verdict"], ["script", "The script"]];
  async function afterTalk(t) {
    if (!t || filling[t.id]) return;
    const step = (k) => { filling[t.id] = { step: k }; if (cur === t.id) paintDetail(); };
    const save = async (changes) => { try { replace((await api("POST", "/api/lab/trades/update", { id: t.id, changes })).trade); } catch (err) { hint(err.message); } };
    let done = false;
    try {
      step("story"); await askStory(byId(t.id) || t); if (!filling[t.id]) return;
      // the verdict, filled in (D115): the grade, its why, the setup's name and the quick answers, where the trader set none
      step("verdict"); await askVerdict(byId(t.id)); if (!filling[t.id]) return;
      let now = byId(t.id); const pr = (now && now.proposal) || {}, ch = {};
      if (!now.grade && pr.grade) ch.grade = pr.grade;
      if (!(now.gradeWhy || "").trim() && pr.why) ch.gradeWhy = pr.why;
      if (!(now.name || "").trim() && (pr.names || [])[0]) ch.name = pr.names[0];
      if (!(now.tags || []).length && [...(pr.right || []), ...(pr.better || [])].length) ch.tags = [...(pr.right || []), ...(pr.better || [])];
      if (Object.keys(ch).length) await save(ch);
      if (!filling[t.id]) return;
      // the script, written and taken (D115): every line of Claude's draft goes into the script; its question stays to answer
      step("script"); now = byId(t.id);
      if (now && (now.name || "").trim()) {
        // what the talk settled goes in first (2026-10-12: the lines stood as "Take the lines that are right into the script"
        // after the fill); the draft then adds only what is new, it never repeats a line of the script in other words
        for (const x of openSettled(now)) await addLine(now, x);
        if (!filling[t.id]) return;
        await askDraft(byId(t.id)); if (!filling[t.id]) return;
        const d = drafts[t.id];
        if (d && d !== "asking") {
          for (const x of draftLines(d)) if (!ground.some((g) => same(g.setup, now.name) && same(g.text, x.text))) await addLine(now, x);
          delete drafts[t.id]; // D118: nothing left over, Claude's question with it
        }
      }
      await save({ filledAt: Date.now() });
      done = true;
    } finally {
      delete filling[t.id];
      if (cur === t.id) paintDetail(); // first: the bar's repaint rewrites the line the note stands in
      if (done) hint("Claude filled the review from your talk. Check it, and change what is not right.");
    }
  }
  // while Claude fills the review the page waits (D115): which step it is on, Stop, and every part held until it is done
  function fillBarHtml(t) {
    const f = filling[t.id];
    if (f) {
      const at = FILL_STEPS.findIndex(([k]) => k === f.step);
      const steps = FILL_STEPS.map(([k, label], i) => `<li class="${i < at ? "done" : i === at ? "now" : ""}">${label}</li>`).join("");
      return `<div class="lab-fillbar" role="status" aria-live="polite"><div class="lab-fillbar-top"><p><b>Claude is filling the review from your talk.</b> ${esc(FILL_STEPS[at][1])}, step ${at + 1} of 3.</p><button type="button" class="btn ghost sm lab-stop" data-stop="fill" aria-label="Stop Claude">Stop</button></div><ol class="lab-fill-steps">${steps}</ol></div>`;
    }
    return "";
  }
  const nowAt = {}; // trade id -> the moment last clicked
  function paintMoments(t) { const ce = $("labEntry"); if (ce && current() === t) { const hc = entryChecksHtml(t); ce.innerHTML = hc; ce.hidden = !hc || !afterTalkShown(t); } const el = $("labStory"); if (el && current() === t) { const h = momentsHtml(t); el.innerHTML = h; el.hidden = !h || !afterTalkShown(t); paintPath(t); } }
  // The quick answers follow the result ("how can i say what went wrong in a winning trade?"): a win asks what made it work,
  // and what to do better waits folded; a loss asks what went wrong, then what was still right (a loss with the rules
  // followed is a good trade); with no result yet, both as they are.
  const proposing = {}; // trade id -> true while Claude is asked
  async function askVerdict(t) {
    if (!t || proposing[t.id]) return;
    const repaint = () => { if (cur === t.id) { const sc = $("labDetail").scrollTop; paintDetail(); $("labDetail").scrollTop = sc; } };
    proposing[t.id] = true; repaint();
    try { replace((await claude("verdict", "/api/lab/trades/verdict", { id: t.id })).trade); } catch (err) { hint(err.message); }
    delete proposing[t.id]; repaint();
  }
  const quickPicked = (t) => { const pr = t.proposal || {}; return [...(pr.right || []), ...(pr.better || [])].filter((q) => (t.tags || []).includes(q)); };
  function quickHtml(t, chip) {
    const r = rOf(t), pr = t.proposal, picked = (list) => list.some((q) => (t.tags || []).includes(q));
    const group = (title, list, fold) => { if (!list.length) return ""; const body = `<div class="lab-chips">${list.map(chip).join("")}</div>`; return fold && !picked(list) ? `<details class="lab-quick-group"><summary class="lab-quick-h">${title}</summary>${body}</details>` : `<div class="lab-quick-group"><h5 class="lab-quick-h">${title}</h5>${body}</div>`; };
    const ask = proposing[t.id] ? waitLine("Claude is weighing this trade against the whole review and your other trades. About a minute.", "verdict")
      : `<div class="lab-propose"><button type="button" class="${pr ? "lab-link" : "btn"}" id="labPropose">${pr ? "Ask Claude again" : "Let Claude propose the verdict"}</button>${pr ? "" : '<span class="k">Short answers to pick from and a grade, from the whole review and your other trades.</span>'}</div>`;
    if (!pr) return ask;
    const clean = filledIn(t), only = (list) => (clean ? list.filter((q) => (t.tags || []).includes(q)) : list);
    const right = only(pr.right || []), better = only(pr.better || []);
    if (clean) {
      return r != null && r > 0 ? group("What made it work", right) + group("Anything you would still do better", better)
        : r != null && r < 0 ? group("What went wrong", better) + group("What was still right", right)
        : group("What is right", right) + group("What is wrong", better);
    }
    const stale = proposalOld(t) ? '<p class="k lab-stale">Claude proposed these before the talk or the position changed. Ask Claude again for a fresh proposal.</p>' : "";
    const groups = r != null && r > 0 ? group("What made it work", right) + group("Anything you would still do better", better, true)
      : r != null && r < 0 ? group("What went wrong", better) + group("What was still right", right)
      : group("What is right", right) + group("What is wrong", better);
    return stale + groups + ask;
  }
  // D160: why a system trade lost, in Claude's word for it, its evidence, the position it should have been and how that one went
  // on the same minutes; the lesson is drawn on the chart beside the system's position (once, by its id)
  const CAUSE_WORD = { variance: "Rules kept, the market did not follow", detector: "The detector misread the chart", entry: "The entry", stop: "The stop", target: "The target", context: "The context was against it", invalid: "Not a valid setup" };
  const lessonId = () => "lesson-claude"; // D162: one lesson drawing a trade, replaced when the lesson changes (two stood after two rounds)
  const lessonMoves = (l) => !!(l && (l.entry || l.stop || l.target));
  function lessonCardHtml(t) {
    const l = t.proposal && t.proposal.lesson; if (!l || !systemOf(t)) return "";
    const p = (k, word) => (l[k] ? `<span>${word} <b>${price(l[k])}</b> <span class="k">instead of ${price(t[k])}</span></span>` : "");
    const res = l.result, said = !res ? "" : res.exit === "target" ? `would have won +${Number(res.rr || res.R || 0).toFixed(1)}R` : res.exit === "stop" ? "would have lost 1R too, so this change does not explain the loss" : res.exit === "not filled" ? "would not have filled" : "would still be running";
    const tone = res && res.exit === "target" ? "win" : res && res.exit === "stop" ? "loss" : "";
    const drawn = lessonMoves(l) && (t.drawings || []).some((d) => d.id === lessonId(t));
    const by = (t.reviewedBy === "claude" ? `<p class="k">Claude reviewed this trade by itself and submitted it. Change anything and it is yours to submit again.</p>` : "")
      + (t.proposal && t.proposal.samePositionAs ? `<p class="k">The same position as another variant of this setup: one review for both.</p>` : "");
    return `<div class="lab-lesson-card" data-cause="${esc(l.cause)}">${by}<p class="lab-lesson-h"><span class="pill">${esc(CAUSE_WORD[l.cause] || l.cause)}</span><span class="k">Claude, ${esc(l.confidence)} confidence</span></p>
      ${l.evidence ? `<p>${esc(l.evidence)}</p>` : ""}
      ${lessonMoves(l) ? `<p class="lab-lesson-pos">${p("entry", "Entry")}${p("stop", "Stop")}${p("target", "Target")}</p>${l.why ? `<p class="k">${esc(l.why)}</p>` : ""}${said ? `<p class="lab-lesson-res ${tone}">On the same minutes this position ${said}.</p>` : ""}
        <p><button type="button" class="lab-link" data-lesson-draw${drawn ? " disabled" : ""}>${drawn ? "Drawn on the chart" : "Draw it on the chart"}</button></p>` : ""}
      ${l.unsure ? `<p class="k">What would change it: ${esc(l.unsure)}</p>` : ""}</div>`;
  }
  function drawLesson(t) {
    const l = t.proposal && t.proposal.lesson; if (!lessonMoves(l) || typeof ChartView === "undefined" || !ChartView.lab || ChartView.lab.t.id !== t.id) return false;
    const want = { entry: l.entry || t.entry, stop: l.stop || t.stop, target: l.target || t.target };
    for (const d of (t.drawings || []).filter((x) => String(x.id).startsWith("lesson-claude"))) { // an older lesson of Claude's, or one that moved
      const same = d.id === lessonId(t) && d.points && Math.abs(d.points[0].p - want.entry) < 1e-12 && Math.abs(d.points[1].p - want.stop) < 1e-12 && Math.abs(d.points[2].p - want.target) < 1e-12;
      if (!same) ChartView.dropLesson(d.id);
    }
    return ChartView.tryPosition({ id: lessonId(t), lesson: true, entry: l.entry || undefined, stop: l.stop || undefined, target: l.target || undefined });
  }
  // the grade Claude would give, with its reason: said until the trader has a grade and a why of their own
  function gradeSay(t) {
    const pr = t.proposal; if (!pr || !pr.grade || filledIn(t) || (t.grade === pr.grade && (t.gradeWhy || "").trim())) return "";
    return `<p class="lab-grade-say"><span>Claude would grade it ${esc(pr.grade)}${pr.why ? `: ${esc(pr.why)}` : ""}</span><button type="button" class="lab-act" id="labGradeUse">Use it</button></p>`;
  }
  // The trade's page reads as its story, top to bottom (2026-10-05: "we answer why A/A+ and give a name before even doing the
  // review with claude makes no sense"): the trade and its result, what happened, the talk with Claude, and the verdict
  // last: quick answers, the grade, the name and the why.
  // D143, 10.10d: the trades that carry this trade's name, the trader's own and Found's record (`/api/lab/similar`), under the
  // position. Read once per trade and name, again when the name changes.
  const similar = {}; // trade id -> { name, data }
  async function paintSimilar(t) {
    const box = $("labSimilar"); if (!box) return;
    let s = similar[t.id];
    if (!s || s.name !== t.name) {
      try { s = similar[t.id] = { name: t.name, data: await api("GET", `/api/lab/similar?id=${encodeURIComponent(t.id)}`) }; } catch (e) { return; }
      if (cur !== t.id || !$("labSimilar")) return;
    }
    const d = s.data, mine = d.mine || [], done = mine.filter((x) => Number.isFinite(x.R)), won = done.filter((x) => x.R > 0).length, f = d.found;
    const avg = done.length ? done.reduce((a, x) => a + x.R, 0) / done.length : null;
    const yours = mine.length ? `Your other trades of this setup: ${mine.length}${done.length ? `, ${won} of ${done.length} won, ${rText(avg)} a trade` : ""}.` : "No other trade of yours carries this name yet.";
    const inFound = f ? ` In Found: ${f.n} trades, ${Math.round((f.won / f.n) * 100)} percent won, ${rText(f.avgR)} a trade${f.name !== d.name ? ` (${esc(f.name)})` : ""}.` : " Not in Found under this name.";
    $("labSimilar").innerHTML = `<section class="lab-sec lab-similar" aria-label="Similar trades"><h4 class="lab-sec-h">Similar trades</h4><p class="k">${esc(yours)}${inFound}</p>${mine.length ? `<ul class="lab-sim">${mine.slice(0, 8).map((x) => `<li><a class="lab-link" href="/trade/${encodeURIComponent(x.id)}">${esc(x.coin)} ${x.side === 1 ? "buy" : "sell"}, ${esc(berlin.format(new Date(x.entryTime)))}</a>${Number.isFinite(x.R) ? ` <span class="res ${x.R > 0 ? "win" : "loss"}">${rText(x.R)}</span>` : ""}${x.grade ? ` <span class="k">${esc(x.grade)}</span>` : ""}</li>`).join("")}</ul>` : ""}<p class="k"><a class="lab-link" href="/backtest/found?setup=${encodeURIComponent(d.name)}">Every trade of this setup in Found</a>, <a class="lab-link" href="/backtest">the Playbook</a></p></section>`;
  }
  // D157, the trader: "review it, make sure it's accurate, see how to improve it if it's losing ... and remove the losing from
  // detection": a review of a system trade ends with the setup's fate. Keep (a normal loss, the record holds), Improve (what to
  // change, in the trader's words: a changed rule is a new setup, tested on years and coins it was not built from before it can
  // go live) or Retire (the family leaves the live detection, its record stays).
  let foundLoading = null;
  // D158, the trader: "in review we need to know where the trade comes from, my own or from the forward or the backtest"
  const originOf = (t) => { const f = systemOf(t); return f ? (f.source === "live" ? ["Forward", "pulse", "From the forward test"] : ["Backtest", "backtest", "From the backtest"]) : ["Yours", "pencil", "Your own trade"]; };
  const originHtml = (t) => { const [w, i, tip] = originOf(t), by = t.reviewedBy === "claude"; return `<span class="lab-origin${by ? " by-claude" : ""}" data-tip="${tip}${by ? ", reviewed by Claude" : ""}">${ICN(i)}${w}</span>`; }; // D160, D162: one chip, no mark (the trader: a check mark next to the text looked like a bug)
  const systemOf = (t) => (found || []).find((f) => f.tradeId === t.id) || null;
  const famOf = (setup) => String(setup || "").replace(/ \((forming|near)\)$/, "").split(", ")[0];
  // the trader, 2026-10-19: "the setup after this trade, I don't know what that is, its design is awful": three choice cards, each
  // its icon, its name and what it does, under the setup's name with its rank and record, at the end of the review
  function setupOutcomeHtml(t) {
    if (!found && !foundLoading) { foundLoading = loadFound().then(() => { foundLoading = null; if (systemOf(t)) paintDetail(); }); return ""; } // the system's trades, once
    const f = systemOf(t); if (!f || t.deletedAt) return "";
    const o = t.outcome || {}, fam = famOf(f.setup), retired = ((window.NexusAlerts && NexusAlerts.settings && NexusAlerts.settings.retired) || []).includes(fam);
    if (!famAsked) knownFamily(f); // the setups' records (rank, backtest, forward), once
    const fx = famRecord && famRecord.get ? famRecord.get(fam) : null, rec = (x) => (x && x.n ? `${x.n} · ${Math.round(100 * x.win)}%` : "none yet");
    const meta = fx ? `<span class="lab-rank" data-tip="${recordTip(fx)}">${recordWords(fx)}</span><span>${ICN("backtest")}Backtest ${rec(fx.backtest)}</span><span>${ICN("pulse")}Forward ${rec(fx.forward)}</span>` : "";
    const card = (k, word, icon, said) => `<button type="button" class="lab-fate-card" role="radio" aria-checked="${o.choice === k}" data-outcome="${k}"><span class="ic-dot">${ICN(icon)}</span><span class="w">${word}</span><span class="k">${said}</span></button>`;
    const note = { improve: "A changed rule is a new setup: it is tested on years and coins it was not built from before it can go live.", retire: retired ? "Retired: it raises no new trade and never alerts. Its record stays." : "", keep: "" }[o.choice] || "";
    return `<section class="lab-sec lab-fate" data-part="fate"><h4 class="lab-sec-h">What happens to this setup</h4>
      <p class="lab-fate-fam">${esc(fam)}</p>${meta ? `<p class="lab-fate-meta">${meta}</p>` : ""}
      <div class="lab-fate-cards" role="radiogroup" aria-label="What happens to this setup">${card("keep", "Keep", "check", "The record holds. It stays live.")}${card("improve", "Improve", "pencil", "Change its rule, then test it.")}${card("retire", "Retire", "stop", "Stop detecting it. Its record stays.")}</div>
      ${o.choice === "improve" ? `<label class="lab-fate-l" for="labImprove">What to change</label><textarea id="labImprove" rows="3" maxlength="600" placeholder="In your words, the rule to change">${esc(o.why || "")}</textarea>${versionHtml(f)}` : ""}
      ${note ? `<p class="k lab-fate-say">${note}</p>` : ""}</section>`;
  }
  async function setOutcome(t, choice, why) {
    const f = systemOf(t); if (!f) return;
    try {
      const d = await api("POST", "/api/lab/trades/update", { id: t.id, changes: { outcome: { choice, why: why || "" } } });
      const i = (trades || []).findIndex((x) => x.id === t.id); if (i >= 0 && d && d.trade) trades[i] = d.trade;
      if (choice === "retire") {
        const fam = famOf(f.setup), now = (NexusAlerts.settings && NexusAlerts.settings.retired) || [];
        if (!now.includes(fam)) {
          const r = await fetch("/api/settings", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ retired: now.concat([fam]) }) }), j = await r.json();
          if (r.ok) { document.dispatchEvent(new CustomEvent("nexus-settings", { detail: { settings: j.settings } })); if (typeof toast === "function") toast(`${fam} retired. It raises no new trade.`, false); }
        }
      }
      paintDetail();
      const b = document.querySelector(`#labDetail [data-outcome="${choice}"]`); if (b) b.focus();
    } catch (e) { hint("Not saved: " + e.message); }
  }
  function paintDetail() {
    const el = $("labDetail"), t = current();
    const had = document.activeElement && el.contains(document.activeElement) ? document.activeElement.id : ""; // a repaint never takes the focus away (D100)
    try { paintDetailNow(el, t); } finally { const f = had && $(had); if (f && document.activeElement !== f) f.focus({ preventScroll: true }); }
    // D165, the trader: "I cannot have an empty chart, just don't show it": no trade picked, no chart column
    // while the list of a trade's address is still loading, its chart column stays: hiding it and bringing it back a moment
    // later made the page jump on a trade page's first load (2026-11-06, the layout shift test)
    const p = location.pathname, loading = (trades === null && /^\/(trade|review)\/./.test(p)) || (found === null && /^\/(backtest|forward|live)\/trade\/./.test(p));
    const box = el.closest(".lab"); if (box) box.classList.toggle("lab-nochart", !(t || (isFound() && curFound && foundById(curFound)) || draft || picking || loading));
    if (active && typeof paintTitle === "function") paintTitle(); // the open trade names the browser's title
  }
  function paintDetailNow(el, t) {
    if (isFound()) { paintTalk(null); const f = foundById(curFound); if (f) setTimeout(() => paintCheck(f), 0); el.innerHTML = f ? foundHtml(f) : filter.kind && listEmpty ? `<div class="lab-empty lab-empty-big">${emptyState()}</div>` : `<p class="lab-empty">${filter.kind ? "Pick a trade on the left." : "Pick a found setup on the left. Each is only a position: you judge it, nothing is read before."}</p>`; paintBar(); return; }
    if (picking || !t) paintTalk(null);
    if (picking) { el.innerHTML = pickHtml(); paintBar(); return; }
    if (draft && !t) {
      el.innerHTML = `<div class="lab-new"><h3 class="lab-h">Draw your position</h3>
        <p class="lab-sub">${esc(draft.coin)}, ${esc(draft.tf)}, from ${esc(berlin.format(new Date(draft.entryTime)))} Berlin</p>
        <p class="lab-note">Step the replay forward to where you would enter, then draw. The position becomes your trade, with its own review.</p>
        <div class="lab-btns"><button type="button" class="btn" data-tool="long"${draftOnChart() ? "" : " disabled"}>Draw a long</button><button type="button" class="btn" data-tool="short"${draftOnChart() ? "" : " disabled"}>Draw a short</button><button type="button" class="btn ghost" id="labNewCancel">Cancel</button></div>${draftOnChart() ? "" : '<p class="k">The chart is loading the candles of this coin. The position is drawn on them only.</p>'}</div>`;
      paintBar(); return;
    }
    if (!t) { el.innerHTML = '<p class="lab-empty">Pick a trade on the left, or start a new one.</p>'; paintBar(); return; }
    const chip = (q) => `<button type="button" data-tag="${esc(q)}" aria-pressed="${(t.tags || []).includes(q)}">${esc(q)}</button>`;
    if (!reads[t.id] && cachedReads[t.id]) reads[t.id] = cachedReads[t.id];
    const kz = kzOf(t), d = t.dialog || [], voc = quickVocabulary(t), rd = reads[t.id] && reads[t.id] !== "reading" ? reads[t.id] : null;
    const wait = !rd && !t.deletedAt && !shownRest.has(t.id) && lessonsOfTrade(t).length > 0; // only a lesson's read arrives later
    if (wait) setTimeout(() => { shownRest.add(t.id); if (cur === t.id) showRest(); }, 2500);
    const story = t.rules ? `<p class="lab-story">${t.rules.set === "break" ? "Break and continue" : "Sweep then change of character"} at ${esc(t.rules.level || "a level")}, the rules' target at ${esc(t.rules.targetName || "a level")}.</p>` : "";
    const talkHtml = `<div id="labChecks">${checksHtml(t)}</div>
        <div class="lab-conv" id="labConv" aria-live="polite">${d.map(message).join("")}${thinking ? '<div class="lab-msg claude thinking"><span class="who">Claude</span><div class="txt">Reading the trade, the chart at the entry and your words. Up to a minute at high effort.</div><button type="button" class="btn ghost sm lab-stop" data-stop="talk" id="labStop" aria-label="Stop Claude">Stop</button></div>' : ""}</div>
        ${talkState(t, true)}<label class="sr" for="labAsk">${d.length ? "Your message to Claude" : "The story in your words"}</label>
        <textarea id="labAsk" placeholder="${d.length ? "Answer Claude or ask it. It sees the chart as you see it now." : "Tell the story in your words: what did you see before the entry? Or let Claude start."}">${esc(compose[t.id] || "")}</textarea>
        <div class="lab-compose"><div class="lab-phrase" data-for="labAsk">${phraseBox("labAsk")}</div>${d.length || thinking ? "" : '<button type="button" class="btn ghost" id="labStart">Let Claude start</button>'}${talkMore(t)}<button type="button" class="btn" id="labSend" ${thinking || filling[t.id] ? "disabled" : ""}${filling[t.id] ? ' title="Claude is filling the review from this talk"' : ""}>Send to Claude</button></div>`;
    const verdictHtml = `${quickHtml(t, chip)}
        <div class="lab-chips lab-own">${filledIn(t) ? (t.tags || []).filter((q) => !quickPicked(t).includes(q)).map(chip).join("") : voc.own.map(chip).join("") + voc.suggested.map((q) => `<button type="button" class="sugg" data-tag="${esc(q)}" aria-pressed="false" title="Suggested by Claude">${esc(q)}</button>`).join("")}
          <span class="lab-addtag"><label class="sr" for="labTagNew">Your own quick answer</label><input id="labTagNew" placeholder="Add your own" maxlength="80" autocomplete="off" list="labTagList"><datalist id="labTagList">${[...new Set([...(voc.all || []), ...voc.own, ...voc.suggested, ...((t.proposal || {}).right || []), ...((t.proposal || {}).better || [])])].filter((q) => !(t.tags || []).includes(q)).map((q) => `<option value="${esc(q)}"></option>`).join("")}</datalist></span></div>
        <div class="lab-grade-row"><span class="lab-grade-k" id="labGradeK">Grade</span><div class="lab-verdict" role="group" aria-labelledby="labGradeK">${GRADES.map((g) => `<button type="button" data-grade="${g}" aria-pressed="${t.grade === g}">${g}</button>`).join("")}</div></div>
        ${gradeSay(t)}${lessonCardHtml(t)}
        ${formHtml(t)}`;
    const waiting = !t.deletedAt && !isReady(t);
    if (t.source === "mine" && t.name && !t.deletedAt) setTimeout(() => paintSimilar(t), 0); // after the markup below stands
    if (systemOf(t)) setTimeout(() => autoGo(t), 0);
    if (systemOf(t) && t.proposal && lessonMoves(t.proposal.lesson)) setTimeout(() => { if (current() && current().id === t.id && drawLesson(t)) paintLessons(t); }, 400); // D160: the lesson on the chart
    el.innerHTML = `
      <header class="lab-top">
        <div class="lab-id"><h3><span class="coin">${esc(t.coin)}</span>${t.side === 1 || t.side === -1 ? `<span class="side ${t.side === 1 ? "buy" : "sell"}">${t.side === 1 ? "Buy" : "Sell"}</span>` : ""}<span class="tf">${esc(t.tf)}</span></h3>
</div>
        <div class="lab-top-acts"${filling[t.id] ? " inert" : ""}>${t.deletedAt || !isReady(t) ? "" : redoBtn(t)}${!t.deletedAt && t.source === "mine" && cleanable(t) ? '<button type="button" class="btn ghost sm lab-clean-btn" id="labClean" aria-label="Clean the review" data-tip="Clean the review: keep the trade and its position, clear the talk, what happened, the verdict and the lock" data-tip-align="left"><svg viewBox="0 0 16 16" aria-hidden="true"><path d="M3.5 8a4.5 4.5 0 1 0 1.4-3.25M3.5 2.5v2.75h2.75" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"/></svg></button>' : ""}</div>
        <p class="lab-sub">${esc(berlin.format(new Date(t.entryTime)))}${kz ? `, ${esc(kz)}` : ""}${t.source === "mine" ? `, ${systemOf(t) ? originOf(t)[2].toLowerCase() : "your trade"}` : ""}</p>
      </header>
      ${t.deletedAt || waiting ? "" : redoBarHtml(t)}
      ${t.deletedAt || waiting ? "" : `<nav class="lab-path${filling[t.id] ? " lab-held" : ""}" id="labPath" aria-label="The review, part by part"${filling[t.id] ? " inert" : ""}>${pathHtml(t)}</nav>`}
      ${story}
      ${t.positionOff ? `<div class="lab-nopos"><p>This trade has no position. Draw one on the chart: it becomes the trade's position and a fresh review starts.</p><div class="lab-btns"><button type="button" class="btn" data-tool="long">Draw a long</button><button type="button" class="btn" data-tool="short">Draw a short</button></div></div>` : `<div class="lab-nums">${numsHtml(t)}</div>`}
      ${""/* D153: the journal is the forward test now, a review links to no ledger */}
      <div id="labSimilar"></div>
      ${t.deletedAt || waiting ? "" : fillBarHtml(t)}
      <div id="labRest"${wait ? ' class="lab-pending"' : ""}>
      ${waiting ? (t.positionOff ? "" : (t.positionLog || []).length ? goAgainHtml() : goHtml()) : t.positionOff ? "" : outcomeHtml(t)}
      ${t.deletedAt ? `${formHtml(t)}<div class="lab-btns"><button type="button" class="btn primary" id="labRestore">Restore this trade</button><button type="button" class="btn ghost danger-text" id="labPurge">Delete forever</button></div>` : waiting ? `${(t.versions || []).length ? historyHtml(t) : ""}<p class="lab-foot">${systemOf(t) ? '<button type="button" class="lab-link danger-text" id="labUntake">Remove from review</button>' : '<button type="button" class="lab-link danger-text" id="labDelete">Delete this trade</button>'}</p>` : `
      ${redoHtml(t)}
      <section class="lab-sec lab-conv-sec" data-part="talk">${sec("talk", "Talk it through", talkSummary(t))}</section>
      <div class="lab-parts${filling[t.id] ? " lab-held" : ""}" id="labParts"${filling[t.id] ? ' inert aria-busy="true"' : ""}>
      ${t.rules || lessonsOfTrade(t).length ? `<section class="lab-sec" id="labLessons">${lessonsHtml(t)}</section>` : ""}
      <section class="lab-sec lab-story-sec" id="labStory" data-part="story"${afterTalkShown(t) && (momentsOf(t).length || (t.story || []).length) ? "" : " hidden"}>${momentsHtml(t)}</section>
      <section class="lab-sec lab-entry-sec" id="labEntry" data-part="checklist"${afterTalkShown(t) && entryChecksHtml(t) ? "" : " hidden"}>${entryChecksHtml(t)}</section>
      <section class="lab-sec lab-verdict-sec" data-part="verdict"${afterTalkShown(t) ? "" : " hidden"}>${sec("verdict", "Your verdict", verdictHtml)}</section>
      <section class="lab-sec lab-script-sec" id="labScript" data-part="script"${afterTalkShown(t) ? "" : " hidden"}>${scriptHtml(t)}</section>
      ${historyHtml(t)}
      ${setupOutcomeHtml(t)}
      <p class="lab-foot">${systemOf(t) ? '<button type="button" class="lab-link danger-text" id="labUntake">Remove from review</button>' : '<button type="button" class="lab-link danger-text" id="labDelete">Delete this trade</button>'}</p>
      </div>`}</div>`;
    paintTalk(t, talkHtml);
    paintBar(); fitAll();
  }
  // the trader's own positions on this trade: lessons, kept with it (never a new trade)
  const lessonsOfTrade = (t) => (t.drawings || []).filter((d) => (d.tool === "long" || d.tool === "short") && !d.free); // a free one is a drawing (D122)
  function lessonsHtml(t) {
    const ls = lessonsOfTrade(t), rd = reads[t.id] && reads[t.id] !== "reading" ? reads[t.id].lessons || [] : [];
    const head = `<h4>Your lessons${ls.length ? ` <span class="k">${ls.length}</span>` : ""}</h4>`;
    if (!ls.length) return head + `<p class="k">${t.source === "rules" ? "Drag the faded position or draw a long or a short: your version of this trade is kept here." : "Another long or short drawn on this trade is kept here as a lesson."}</p>`;
    return head + '<ul class="lab-lessons">' + ls.map((d, k) => {
      const e = d.points[0].p, st = d.points[1].p, tg = d.points[2].p, rr = Math.abs(tg - e) / Math.abs(e - st), x = rd[k];
      return `<li><div class="lab-lesson-top"><span><b>${d.tool === "long" ? "Long" : "Short"}</b> at ${price(e)}, stop ${price(st)}, target ${price(tg)}, ${rr.toFixed(1)}R</span>${x ? `<span class="lab-res ${resultClass(x.result)}">${resultText(x.result)}</span>` : ""}<button type="button" class="lab-link" data-lesson-del="${esc(d.id)}">Delete</button></div>${x ? readLines(x) : ""}</li>`;
    }).join("") + "</ul>";
  }
  function paintLessons(t) { const el = $("labLessons"); if (el && current() === t) el.innerHTML = lessonsHtml(t); }
  function paintBar() {
    const t = isFound() ? null : current();
    const submit = t && !t.deletedAt ? `<button type="button" class="btn primary" id="labSubmit" ${t.submitted || !t.grade || t.positionOff ? "disabled" : ""}>${t.submitted ? "Submitted" : "Submit review"}</button>` : "";
    const note = t && !t.deletedAt ? (t.submitted ? `Submitted ${clock.format(new Date(t.submittedAt))}. A change makes it a draft again.` : t.positionOff ? "Draw the trade's position to submit." : t.grade ? "" : "Grade it A+, A or Skip to submit.") : "";
    const list = icon("list", listHidden ? "Show the list of trades" : "Hide the list of trades", `id="labListToggle" aria-expanded="${!listHidden}"`);
    $("labBar").innerHTML = list + (t ? `<button type="button" class="btn ghost" id="labPrev">Previous</button><button type="button" class="btn ghost" id="labNext">Next</button><span class="sp"></span>${submit}` : "") + `<span class="lab-hint" id="labHint" role="status">${esc(note)}</span>`;
  }
  const hintBox = () => (talkOpen && $("labTalkHint")) || $("labHint"); // where the trader is looking: the talk's window while it is open
  const hint = (s) => { const h = hintBox(); if (h) h.textContent = s; };

  // a text box grows with its text, up to 60 % of the window, then scrolls inside
  function fit(el) {
    if (!el || el.tagName !== "TEXTAREA") return;
    el.style.height = "auto";
    const max = Math.round(window.innerHeight * 0.6), h = el.scrollHeight + (el.offsetHeight - el.clientHeight);
    el.style.height = Math.min(h, max) + "px"; el.style.overflowY = h > max ? "auto" : "hidden";
  }
  // a box measured before the page settled (after a reload the panel's width and the font arrive later) was one line high with
  // its words cut off until it was typed in: each box is measured again when its width changes
  const refit = typeof ResizeObserver === "undefined" ? null : new ResizeObserver((es) => { for (const e of es) { const w = Math.round(e.contentRect.width); if (w && w !== e.target._fitW) { e.target._fitW = w; fit(e.target); } } });
  const fitAll = () => document.querySelectorAll("#labDetail textarea").forEach((el) => { fit(el); if (refit && !el._fitWatched) { el._fitWatched = true; el._fitW = Math.round(el.clientWidth); refit.observe(el); } });
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(fitAll);

  // ---- the read: what the entry, the stop and the target sit at, and how each position did (server/lab_claude.py, lab_result.py)
  let readTimer = 0;
  function readSoon(t, ms) { clearTimeout(readTimer); readTimer = setTimeout(() => readTrade(t), ms == null ? 300 : ms); }
  async function readTrade(t) {
    if (!t || !t.entryChart) return;
    const ls = lessonsOfTrade(t).map((d) => ({ side: d.tool === "long" ? 1 : -1, entryTime: d.points[0].t, entry: d.points[0].p, stop: d.points[1].p, target: d.points[2].p }));
    const notes = (t.drawings || []).filter((d) => d.tool !== "long" && d.tool !== "short").map((d) => ({ tool: d.tool, points: d.points.map((q) => ({ price: q.p })), text: d.style && d.style.text, template: d.template || undefined, levels: d.tool === "fib" && d.style && d.style.levels ? d.style.levels.map((L) => L.coeff) : undefined }));
    try {
      const got = await api("POST", "/api/lab/trades/read", { id: t.id, positions: ls, drawings: notes });
      reads[t.id] = got; freshRead.add(t.id); shownRest.add(t.id); keepRead(t.id, got);
      if (cur === t.id) { paintLessons(t); paintMoments(t); showRest(); }
    } catch (e) { /* the read is a help: without it the review still works */ }
  }

  // ---- saving: every change at once (the store logs each one)
  // the trade as the server answered it; an answer older than the one already here never replaces it (2026-10-13: a grade's
  // answer that came back after the name's took the name off the page, the server had both)
  function replace(t) { const i = trades.findIndex((x) => x.id === t.id); if (i >= 0) { const old = trades[i]; if (Number.isFinite(old.updatedAt) && Number.isFinite(t.updatedAt) && t.updatedAt < old.updatedAt) return; trades[i] = t; } else trades.push(t); }
  async function change(changes, quiet) {
    const t = current(); if (!t) return null;
    try {
      const d = await api("POST", "/api/lab/trades/update", { id: t.id, changes });
      replace(d.trade); paintList();
      if (!quiet && cur === d.trade.id) { const sc = $("labDetail").scrollTop; paintDetail(); $("labDetail").scrollTop = sc; }
      return d.trade;
    } catch (e) { hint("Not saved: " + e.message); return null; }
  }
  const later = {};
  function changeSoon(key, changes, ms) { clearTimeout(later[key]); later[key] = setTimeout(() => change(changes, true), ms || 500); }

  // ---- the chart: the trade on it, and what happens there
  // the trader, 2026-10-19: "the trades that come from the forward test come by themselves: I should not press Go, the position
  // is locked ... any new position I add is a lesson": a review of a system trade is the system's position, fixed, like a setup's
  // D87: the replay to the entry, the snapshot there, ready, then the read (Go's button, and a system trade's review by itself)
  async function goTrade(t, quiet) {
    ChartView.gotoMoment(orderOf(t)); await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))); // D130: at the order
    const snap = await ChartView.contextAt(); // before the save draws the page again, with the table of the entry's minute (D125)
    // the position as it stands goes with Go, and a save still waiting is dropped (D104: a late save after Go moved the
    // position again on the server and undid Go)
    clearTimeout(later.pos);
    const pos = t.source === "mine" ? { side: t.side, entryTime: t.entryTime, entry: t.entry, stop: t.stop, target: t.target } : {};
    const now = await change(Object.assign({ ready: true }, pos, snap ? { entryChart: snap } : {}));
    if (!now) return null;
    delete reads[now.id]; delete cachedReads[now.id]; freshRead.delete(now.id);
    await readTrade(now);
    if (!quiet) hint("The system read the trade for Claude. Start the talk. The checklist shows when the talk is done.");
    return now;
  }
  // a system trade's review starts by itself: read at its order and locked (its result is the system's), once its chart is in
  const autoGoing = new Set();
  function autoGo(t) {
    if (!t || autoGoing.has(t.id) || t.deletedAt || !(typeof systemOf === "function" && systemOf(t)) || (isReady(t) && t.locked)) return;
    autoGoing.add(t.id);
    const until = Date.now() + 20000;
    const tick = async () => {
      if (current() !== t && (!current() || current().id !== t.id)) { autoGoing.delete(t.id); return; }
      const on = typeof ChartView !== "undefined" && ChartView.lab && ChartView.lab.t.id === t.id && ChartView.chart && ChartView.chart.state.ready && ChartView.chart.replay.on;
      if (!on) { if (Date.now() < until) setTimeout(tick, 150); else autoGoing.delete(t.id); return; }
      try {
        let now = byId(t.id) || t;
        if (!isReady(now)) now = (await goTrade(now, true)) || now;
        if (!now.locked) { const got = await api("POST", "/api/lab/trades/lock", { id: now.id, locked: true }); replace(got.trade); paintList(); paintDetail(); if (active) ChartView.openTrade(chartTrade(got.trade), handlers); }
      } catch (e) { hint("The review could not start by itself: " + e.message); }
    };
    tick();
  }
  function chartTrade(t) { const sys = !!(typeof systemOf === "function" && systemOf(t)); return { id: t.id, coin: t.coin, tf: t.tf, side: t.side, entryTime: t.entryTime, entry: t.entry, stop: t.stop, target: t.target, rules: t.source === "rules" || sys, fixed: !!t.locked || sys, submitted: !!t.submitted, off: !!t.positionOff, drawings: t.drawings || [], end: endOf(t), exitTime: exitOf(t), orderAt: Number.isFinite(t.orderAt) ? t.orderAt : undefined }; } // the position reaches to where it hit its stop or target
  // D130: when the order was set (the trader's, or the position's start), what the system reads the trade to
  const orderOf = (t) => (Number.isFinite(t.orderAt) ? t.orderAt : t.entryTime);
  async function setOrder(ms) {
    const t = current(); if (!t || t.source !== "mine" || t.deletedAt) return;
    const at = ms == null ? null : ms - (ms % 60000);
    if (at != null && at === orderOf(t) && Number.isFinite(t.orderAt)) { hint("The order is set at that minute already."); return; }
    let snap = null;
    if (isReady(t)) { ChartView.gotoMoment(at == null ? t.entryTime : at); await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))); snap = await ChartView.contextAt(); } // the chart at the entry of that minute (D125)
    const now = await change(Object.assign({ orderAt: at }, snap ? { entryChart: snap } : {}));
    if (!now) return;
    ChartView.labTrade(now);
    delete reads[now.id]; delete cachedReads[now.id]; freshRead.delete(now.id);
    if (isReady(now)) readSoon(now, 0);
    hint(at == null ? "The order is at the position's start again. The system reads the trade to there." : `The order is set at ${hhmm.format(new Date(at))}. The system reads the trade to that minute.`);
  }
  function tradeMoments() {
    const t = current(); if (!t) return [];
    const rd = reads[t.id] && reads[t.id] !== "reading" ? reads[t.id] : cachedReads[t.id], checks = (rd && rd.checks) || [], c = (k) => checks.find((x) => x.key === k);
    const out = [{ label: Number.isFinite(t.orderAt) ? "Order set, by you" : t.source === "mine" ? "Order set, at the start" : "The entry", time: orderOf(t), current: true }];
    if (Number.isFinite(t.orderAt) && t.orderAt !== t.entryTime) out.push({ label: "The position's start", time: t.entryTime });
    if (rd && Number.isFinite(rd.fill)) out.push({ label: "Filled", time: rd.fill });
    const tr = c("trigger"); if (tr && tr.ok !== null && !/^No /.test(tr.fact) && Number.isFinite(tr.t)) out.push({ label: "Trigger closed", time: tr.t });
    const sw = c("sweep"); if (sw && sw.ok !== null && !/^No /.test(sw.fact) && Number.isFinite(sw.t)) out.push({ label: "Sweep", time: sw.t });
    return out.sort((a, b) => a.time - b.time);
  }
  const handlers = {
    moments: tradeMoments,
    setOrder: (ms) => setOrder(ms),
    // the chart at the entry, stored once with the trade: what Claude reads (the replay is at the entry when the trade opens)
    candles() { if (draft && !current()) paintDetail(); }, // the new trade's candles are in: the position can be drawn (D120)
    ready() {
      if (draft && !current()) { paintDetail(); return; }
      const t = current(); if (!t || t.entryChart || t.deletedAt || !isReady(t)) return; // a new trade: its snapshot is taken at Go (D87)
      ChartView.contextAt().then((snap) => { const now = current(); if (snap && now && now.id === t.id && !now.entryChart) change({ entryChart: snap }, true).then((x) => { if (x) readSoon(x, 0); }); });
    },
    async position(p, created) {
      if (created && draft && !current()) { // New trade: the first position drawn makes the trade
        try {
          const d = await api("POST", "/api/lab/trades", Object.assign({ coin: draft.coin, tf: draft.tf }, p));
          trades.push(d.trade); draft = null; cur = d.trade.id; ChartView.labTradeId(d.trade.id); paintList(); paintDetail(); writeHash("replace");
          hint("Your trade is saved. Move the position as you like, then press Go."); // nothing is read before Go (D87)
        } catch (e) { hint("Not saved: " + e.message); }
        return;
      }
      const t = current(); if (!t || t.source !== "mine") return;
      if (t.positionOff) { // a position drawn on a trade that had lost its own (D79): the trade has one again
        clearTimeout(later.pos); Object.assign(t, p, { positionOff: false });
        const now = await change(Object.assign({ positionOff: false }, p));
        if (now) { hint("That is the trade's position now."); ChartView.labTrade(chartTrade(now)); const sc = $("labDetail").scrollTop; paintDetail(); $("labDetail").scrollTop = sc; }
        return;
      }
      changeSoon("pos", p, 400);
      Object.assign(t, p); const n = document.querySelector("#labDetail .lab-nums"); if (n) n.innerHTML = numsHtml(t);
      // the system reads only when the trader says so (D87): after Go, a moved position offers Go again; the server says the same
      // with the save (D104: ready false, the read gone, the move logged), the page shows it at once
      if (isReady(t) && t.source === "mine") { t.ready = false; t.positionLog = (t.positionLog || []).concat([{ at: Date.now() }]); const sc = $("labDetail").scrollTop; paintDetail(); $("labDetail").scrollTop = sc; }
    },
    // the trader took the position off their own open trade: the trade stays, the review goes with the position (2026-11-07)
    async positionOff() {
      const t = current(); if (!t || t.source !== "mine") return;
      clearTimeout(later.pos); t.positionOff = true;
      const now = await change({ positionOff: true });
      if (now) { ChartView.labTrade(chartTrade(now)); hint("The position is removed with its review. Draw a long or a short to start a fresh one."); }
    },
    removeLesson(p) { return confirmDelete("Delete this lesson?", `The position you drew: ${lessonText(p)}.`, "Delete lesson"); },
    note(s) { hint(s); },
    state() { const t = current(); return t ? { locked: !!t.locked, submitted: !!t.submitted } : null; },
    drawings(list) { const t = current(); if (t) { t.drawings = list; paintLessons(t); paintList(); if (t.source !== "mine") readSoon(t, 700); } changeSoon("drawings", { drawings: list }, 400); }, // the trader's own trade is read at Go (D87)
  };

  function select(id, how) {
    const t = byId(id); if (!t) return;
    pageFor = id;
    cur = id; draft = null; picking = null; editing = null; thinking = false; naming = null; whying = null;
    for (const k of Object.keys(phrasing)) delete phrasing[k];
    paintList(); paintDetail();
    const det = $("labDetail"); if (det) det.scrollTop = 0;
    followCur = true; showCur();
    if (active) ChartView.openTrade(chartTrade(t), handlers);
    if (how !== "none") writeHash(how === "replace" ? "replace" : "push");
    if (!freshRead.has(id) && isReady(t)) readSoon(t, 0);
  }
  function step(dir) {
    if (isFound()) { const fl = filteredFound(), k = fl.findIndex((f) => f.id === curFound), nf = fl[k < 0 ? 0 : k + dir]; if (nf) selectFound(nf.id); else hint(dir > 0 ? "That was the last one in this list." : "This is the first one."); return; }
    const list = filtered(false), i = list.findIndex((t) => t.id === cur);
    const n = list[i < 0 ? 0 : i + dir];
    if (n) select(n.id); else hint(dir > 0 ? "That was the last one in this list." : "This is the first one.");
  }

  // ---- deleting, always with the trader's yes: a trade goes to the bin, a lesson is gone (the trade's log keeps it)
  let confirmed = null;
  // D110: one dialog asks before anything is deleted, redone or dismissed, on every page (NexusConfirm for the chart's drawings)
  function confirmDelete(title, text, yes, no) {
    $("labConfirmTitle").textContent = title; $("labConfirmText").textContent = text; $("labConfirmYes").textContent = yes; $("labConfirmNo").textContent = no || "Keep it";
    const dlg = $("labConfirm"); dlg.showModal(); $("labConfirmNo").focus();
    return new Promise((resolve) => { confirmed = resolve; });
  }
  window.NexusConfirm = (title, text, yes, no) => confirmDelete(title, text, yes, no);
  function answer(yes) { $("labConfirm").close(); const f = confirmed; confirmed = null; if (f) f(yes); }
  $("labConfirmNo").addEventListener("click", () => answer(false));
  $("labVersionClose").addEventListener("click", () => $("labVersion").close()); // a version of the review, read only (D88)
  $("labConfirmYes").addEventListener("click", () => answer(true));
  $("labConfirm").addEventListener("cancel", (e) => { e.preventDefault(); answer(false); }); // Escape is Keep it
  async function askDelete() {
    const t = current(); if (!t) return;
    const yes = await confirmDelete("Delete this trade?", `${t.coin} ${t.side === 1 ? "buy" : "sell"}, ${berlin.format(new Date(t.entryTime))}, ${titleOf(t)}. Its review, its lessons and its conversation go with it into the bin. You can restore it from there.`, "Delete trade");
    if (!yes || current() !== t) return;
    try {
      const list = filtered(false), i = list.findIndex((x) => x.id === t.id), next = list[i + 1] || list[i - 1];
      const d = await api("DELETE", `/api/lab/trades?id=${encodeURIComponent(t.id)}`);
      replace(d.trade);
      if (next) select(next.id); else { cur = null; paintList(); paintDetail(); ChartView.closeTrade(); writeHash("push"); }
      hint("Deleted. It is in the bin.");
    } catch (e) { hint("Not deleted: " + e.message); }
  }
  const lessonText = (p) => `your ${p.side === 1 ? "long" : "short"} at ${price(p.entry)}, stop ${price(p.stop)}, target ${price(p.target)}`;

  // ---- Claude
  // What Claude offers with an answer (D63): replies to its question in one click (the newest answer only), and things to do
  // on the chart or in the review. Nothing happens until the trader clicks.
  const hhmm = new Intl.DateTimeFormat("en-GB", { timeZone: "Europe/Berlin", hour: "2-digit", minute: "2-digit" });
  const agreed = (text, setup) => ground.some((g) => g.text.toLowerCase() === text.toLowerCase() && (g.setup || "").toLowerCase() === (setup || "").toLowerCase());
  const SCRIPT_ACTS = { rule: "Add to the script as a must", nice: "Add as a nice to have", valid: "Add: still counts when", invalid: "Add: does not count when" };
  function offersHtml(m, i) {
    const t = current(), last = t && i === (t.dialog || []).length - 1;
    const replies = last && !thinking && !m.done && (m.replies || []).length ? `<div class="lab-offer-grp"><p class="lab-offer-h">Answer in one click</p><div class="lab-replies" role="group" aria-label="Answer in one click">${m.replies.map((r, k) => `<button type="button" data-reply="${esc(m.id)}:${k}">${esc(r)}</button>`).join("")}</div></div>` : "";
    // a chart action: its verb, then what it is about (D105: "Go to 09:09" and "The sweep's high", never run together)
    const chartAct = (at, verb, label) => `<li><button type="button" class="lab-act lab-chart-act" ${at} aria-label="${esc(label ? `${verb}, ${label}` : verb)}"><span class="lab-act-v">${verb}</span>${label ? `<span class="lab-act-l">${esc(label)}</span>` : ""}</button></li>`;
    // the rest is something to keep from this answer: a line for the why, the name, every trade, or the script
    const keepRow = (a, at) => {
      if (a.do === "why") { const done = (t.gradeWhy || "").trim() === a.text.trim(); return `<li><span class="lab-act-text">${esc(a.text)}</span><button type="button" class="lab-act" ${at}${done ? " disabled" : ""}>${done ? "Used as the why" : "Use as the why"}</button></li>`; }
      if (a.do === "name") { const done = same(t.name, a.text); return `<li><span class="lab-act-text">${esc(a.text)}</span><button type="button" class="lab-act" ${at}${done ? " disabled" : ""}>${done ? "Named" : "Use as the name"}</button></li>`; }
      if (a.do === "remember") { const done = agreed(a.text, ""); return `<li><span class="lab-act-text">${esc(a.text)}</span><button type="button" class="lab-act" ${at}${done ? " disabled" : ""}>${done ? "Remembered" : "Remember this"}</button></li>`; }
      if (SCRIPT_ACTS[a.do]) { const done = t && agreed(a.text, t.name); return `<li><span class="lab-act-text">${esc(a.text)}</span><button type="button" class="lab-act" ${at}${done ? " disabled" : ""}>${done ? "In the script" : SCRIPT_ACTS[a.do]}</button></li>`; }
      return "";
    };
    const onChart = [], acts = [];
    (m.actions || []).forEach((a, k) => {
      const at = `data-act="${esc(m.id)}:${k}"`, clock = a.time ? hhmm.format(new Date(a.time)) : "";
      if (a.do === "show") onChart.push(chartAct(at, Number.isFinite(a.price) ? "Show the level" : "Show", a.label));
      else if (a.do === "goto") onChart.push(chartAct(at, `Go to ${clock}`, a.label && a.label !== clock ? a.label : ""));
      else if (a.do === "try") onChart.push(chartAct(at, "Try this position", a.label));
      else if (a.do === "box") onChart.push(chartAct(at, "Draw the zone", a.label));
      else if (a.do === "leg") onChart.push(chartAct(at, "Draw the leg", a.label));
      else if (a.do === "fib") onChart.push(chartAct(at, "Draw the fib", a.label)); // D116: the trader's own Fib tool
      else if (a.do === "order" && t && t.source === "mine") onChart.push(chartAct(at, orderOf(t) === a.time && Number.isFinite(t.orderAt) ? `The order is at ${clock}` : `Set the order at ${clock}`, a.label)); // D130
      else acts.push(keepRow(a, at));
    });
    const grp = (title, items, cls) => (items.length ? `<div class="lab-offer-grp"><p class="lab-offer-h">${title}</p><ul class="lab-acts ${cls}">${items.join("")}</ul></div>` : "");
    return replies + grp("On the chart", onChart, "lab-chart-acts") + grp("Keep from this answer", acts.filter(Boolean), "");
  }
  // the setup's rules against this trade, as Claude last checked them
  function checksHtml(t) {
    const m = [...(t.dialog || [])].reverse().find((x) => x.from === "claude" && (x.checks || []).length);
    if (!m) return "";
    const word = { yes: "Kept", no: "Broken", unsure: "Unclear" }, steps = scriptOf(t).steps, rest = m.checks.filter((c) => !steps.some((g) => sameLine(g.text, c.rule)));
    if (!rest.length) return "";
    return `<ul class="lab-checks" aria-label="What Claude checked on this trade">${rest.map((c) => `<li class="${esc(c.ok)}"><b>${word[c.ok] || "Unclear"}</b><span>${esc(c.rule)}</span></li>`).join("")}</ul>`;
  }
  function groundHtml(t) {
    const mine = ground.filter((g) => !g.setup); // a setup's own lines are its script, below the verdict
    if (!mine.length || !t) return "";
    // each line says the trade it was kept on (D102), grouped: one heading per trade, its lines under it
    const when = new Intl.DateTimeFormat("en-GB", { timeZone: "Europe/Berlin", weekday: "short", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });
    const head = (id) => {
      if (id === t.id) return { k: "this", text: "Kept in this talk" };
      const o = byId(id);
      if (!o) return { k: id || "none", text: id ? "From a trade you deleted" : "Kept before trades were named" };
      return { k: id, text: `From your ${o.coin} ${o.side === 1 ? "buy" : "sell"} of ${when.format(new Date(o.entryTime)).replace(",", "")}`, name: (o.name || "").trim() };
    };
    const groups = [];
    for (const g of mine) { const h = head(g.trade); let grp = groups.find((x) => x.h.k === h.k); if (!grp) groups.push((grp = { h, lines: [] })); grp.lines.push(g); }
    const elsewhere = mine.some((g) => g.trade !== t.id);
    const body = groups.map(({ h, lines }) => `<div class="lab-ground-grp"><p class="lab-ground-src">${esc(h.text)}${h.name ? `<span class="nm">${esc(h.name)}</span>` : ""}</p><ul>${lines.map((g) => `<li><span class="txt">${esc(g.text)}</span>${icon("del", "Remove", `data-ground-del="${esc(g.id)}"`)}</li>`).join("")}</ul></div>`).join("");
    return `<details class="lab-ground"><summary aria-label="${elsewhere ? "Agreed on your other trades" : "Agreed in this talk"}, ${mine.length}"><span class="t">Agreed</span><span class="n">${mine.length}</span><span class="chev">${IC.chev}</span></summary><div class="lab-ground-body"><p class="lab-ground-title">${elsewhere ? "Agreed on your other trades" : "Agreed in this talk"}</p><p class="lab-ground-note">Kept with Remember this. Claude reads them as rules for every trade: remove one that holds only for its setup.</p>${body}</div></details>`;
  }
  async function doAct(t, a, b) {
    if (a.do === "show") { if (ChartView.mark(a)) hint(Number.isFinite(a.price) ? `${a.label} is marked on the chart.` : "The replay is at that moment."); }
    else if (a.do === "goto") { if (ChartView.gotoMoment(a.time)) hint(`The replay is at ${hhmm.format(new Date(a.time))}.`); }
    else if (a.do === "order") await setOrder(a.time); // D130: Claude offered when the order was set, the trader's click sets it
    else if (a.do === "box" || a.do === "leg" || a.do === "fib") { if (ChartView.mark(a)) hint(`${a.label} is on the chart. Move it where it belongs: Claude sees where it stands.`); else hint("That could not be drawn here."); }
    else if (a.do === "try") { if (ChartView.tryPosition(a)) hint("That position is beside yours, under Your lessons, with how it did."); else hint("That stop is on the wrong side of the entry."); }
    else if (a.do === "why") { t.gradeWhy = a.text; if (await change({ gradeWhy: a.text })) hint("That is the why of your grade now. It shows in Your verdict."); }
    else if (a.do === "name") { t.name = a.text; if (await change({ name: a.text })) hint(`The setup is named "${a.text}". Its script is kept under that name.`); }
    else if (a.do === "remember" || SCRIPT_ACTS[a.do]) {
      const line = !!SCRIPT_ACTS[a.do];
      if (line && !(t.name || "").trim()) { hint("Name the setup first: its script belongs to its name."); return; }
      b.disabled = true;
      try { ground = (await api("POST", "/api/lab/ground", { text: a.text, setup: line ? t.name.trim() : "", trade: t.id, kind: a.do === "valid" || a.do === "invalid" ? a.do : "step", must: a.do !== "nice" })).ground; const sc = $("labDetail").scrollTop; paintDetail(); $("labDetail").scrollTop = sc; }
      catch (err) { b.disabled = false; hint(err.message); }
    }
  }
  async function send(text, quiet) { // quiet: the answer shows elsewhere (the script's checks): the talk's window stays as it is
    const t = current(), box = $("labAsk"); if (!t || thinking) return;
    const msg = (typeof text === "string" ? text : (box && box.value) || "").trim(), again = text === null && (t.dialog || []).length && t.dialog[t.dialog.length - 1].from === "trader";
    if (!msg && !again) { hint((t.dialog || []).length ? "Write your message first." : "Write what you see first."); if (box) box.focus(); return; }
    thinking = true; if (!quiet) talkOpen = true;
    if (msg) { t.dialog = (t.dialog || []).concat([{ id: "pending", from: "trader", text: msg, at: Date.now() }]); compose[t.id] = ""; }
    paintDetail(); const c0 = $("labConv"); if (c0) c0.lastElementChild.scrollIntoView({ block: "nearest" });
    try {
      const d = await claude("talk", "/api/lab/trades/ask", { id: t.id, message: msg || undefined, chart: await ChartView.contextAt(), picture: ChartView.picture() || undefined }); // the chart goes along, as data and as a picture
      replace(d.trade);
    } catch (e) {
      t.dialog = t.dialog.filter((m) => m.id !== "pending");
      if (e.stopped) { // D107: the message stays as sent, unanswered; Ask again is one click
        thinking = false;
        try { const all = (await api("GET", "/api/lab/trades")).trades || [], now = all.find((x) => x.id === t.id); if (now) replace(now); } catch { compose[t.id] = msg; }
        if (cur === t.id) paintDetail(); hint("Stopped. Your message is kept, Claude did not answer it. Ask again or write on."); return;
      }
      compose[t.id] = msg;
      thinking = false; paintDetail(); hint(e.message); return;
    }
    thinking = false;
    if (cur === t.id) { paintDetail(); const c = $("labAsk"); if (c) c.scrollIntoView({ block: "nearest" }); }
    paintList();
    { const now = byId(t.id), c = now && lastClaude(now); if (c && c.done && c.wrapped && !talkDone(t)) { closeTalk(); afterTalk(now); } } // Finish wrapped it up: the fill starts (D115)
    // D102: nothing is asked of Claude by itself; the talk done offers "Fill the review from the talk" (talkState)
  }
  // start over (D104): the talk alone, or the whole review; asked first, the review so far kept in the history
  async function startOver(t, kind) {
    const n = ((t.versions || []).slice(-1)[0] || { n: 0 }).n + 1;
    const say = kind === "talk"
      ? ["Start the talk over?", `The talk and what Claude wrote from it (what happened, its verdict proposal) are kept in the history as version ${n} and start empty. Your grade, name and position stay.`, "Start the talk over"]
      : ["Clean this review?", `Everything of the review is kept in the history as version ${n}: the talk, what happened, the verdict, the name and the lock start empty, as if you just opened the trade. The position stays. Press Go to read it again.`, "Clean the review"];
    if (!(await confirmDelete(...say))) return;
    try { replace((await api("POST", "/api/lab/trades/restart", { id: t.id, kind })).trade); hint(kind === "talk" ? `The talk starts over. Version ${n} is in the history.` : `The review is clean. Version ${n} is in the history.`); } catch (err) { hint(err.message); return; }
    compose[t.id] = ""; editing = null; naming = null; whying = null; if (kind === "review") talkOpen = false;
    const sc = $("labDetail").scrollTop; paintDetail(); paintList(); $("labDetail").scrollTop = sc;
  }
  async function askPhrase(box) {
    const t = current(), text = ($(box).value || "").trim(); if (!t) return;
    if (!text) { hint("Write a few words first, Claude phrases them."); $(box).focus(); return; }
    phrasing[box] = "asking"; paintPhrase(box);
    try {
      const d = await claude("phrase", "/api/lab/phrase", { id: t.id, text });
      if (cur === t.id) { phrasing[box] = { text: d.text }; paintPhrase(box); }
    } catch (e) { delete phrasing[box]; paintPhrase(box); hint(e.message); }
  }
  const paintPhrase = (box) => { const el = document.querySelector(`.lab-phrase[data-for="${box}"]`); if (el) el.innerHTML = phraseBox(box); };
  async function saveDialog(dialog, note) { const t = await change({ dialog }); if (t && note) hint(note); }

  // ---- New trade
  // a Berlin wall-clock time (the input) as a moment
  function berlinToMs(s) {
    const m = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})$/.exec(s || ""); if (!m) return null;
    const guess = Date.UTC(+m[1], +m[2] - 1, +m[3], +m[4], +m[5]);
    const parts = Object.fromEntries(new Intl.DateTimeFormat("en-GB", { timeZone: "Europe/Berlin", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).formatToParts(new Date(guess)).map((p) => [p.type, p.value]));
    return guess - (Date.UTC(+parts.year, +parts.month - 1, +parts.day, +parts.hour, +parts.minute) - guess);
  }
  function openNew() {
    const t = current();
    before = cur; picking = { coin: t ? t.coin : ChartView.view.coin, tf: t && TFS_NEW.some(([v]) => v === t.tf) ? t.tf : "15m", at: localOf(t ? t.entryTime : Date.now() - 86400000) };
    cur = null; draft = null;
    paintList(); paintDetail(); writeHash("push");
    const go = $("labNewGo"); if (go) go.focus();
  }
  function cancelNew() {
    picking = null; draft = null;
    const back = byId(before) || filtered(false)[0];
    if (back) select(back.id); else { paintDetail(); ChartView.closeTrade(); writeHash("push"); }
  }
  function startNew(d) {
    draft = d; picking = null; cur = null; editing = null;
    paintList(); paintDetail();
    if (active) ChartView.openTrade({ id: "new", coin: d.coin, tf: d.tf, entryTime: d.entryTime, drawings: [], end: d.entryTime + 24 * 3600000 }, handlers);
    writeHash("replace");
  }

  // D165, the trader: "I can adjust it in a way that creates a fresh backtesting, and if it scores great, it becomes a fresh start
  // for that setup": each change tested on the four years by the program's own judge (POST /api/setups/test), the numbers
  // beside the setup's own; one that passes and does better can be used (POST /api/setups/apply): a new version, its own
  // backtest, its forward test from zero. No Claude.
  const CHANGES = [["stop", "Another stop"], ["target", "Another target"], ["entry", "Another confirmation"], ["detector", "One condition less"], ["align", "Daily, 4H and 1H with the trade"]];
  const versionTests = {}; // setup key -> "testing" | { result } | { error }
  const keyOfFinding = (f) => { const p = String(f.id || "").split("|"); return p[2] === "autopsy" ? p[3] : p[0] === "found" ? (/^a\d+$/i.test(p[4]) ? "C" + p[4].slice(1) : p[4].charAt(0).toUpperCase() + p[4].slice(1)) : null; };
  // D168: what a change does to the setup's forward trades: every winner must stay, every loser must go or win
  const fwdCell = (x) => { if (!x) return "<td></td>"; const w = x.winnersKept + x.winnersLost.length, l = x.losersGone + x.losersWon + x.losersStill.length; return `<td>${w ? `${x.winnersKept} of ${w} winners stay` : "no winner"}, ${l ? `${x.losersGone + x.losersWon} of ${l} losers go or win` : "no loser"}${x.newer ? `, <b>${x.newer} newer than the research data: run the backtest first</b>` : ""}${x.outside ? `<span class="k">, ${x.outside} the research skips (one trade per setup and coin at a time)</span>` : ""}</td>`; };
  function versionHtml(f) {
    const key = keyOfFinding(f); if (!key) return "";
    const st = versionTests[key], pc = (x) => `${Math.round(100 * x)}%`;
    const btns = `<div class="lab-ver-test" role="group" aria-label="Test a change on the four years">${CHANGES.map(([k, w]) => `<button type="button" class="btn sm" data-vtest="${k}"${st === "testing" ? " disabled" : ""}>${w}</button>`).join("")}</div>`;
    if (!st) return `<p class="k lab-fate-say">Test a change on the four years and on this setup's forward trades. No Claude. The setup changes only when a change passes your criteria, does better, keeps every forward winner and loses no forward loser it could have avoided.</p>${btns}`;
    if (st === "testing") return btns + `<p class="k lab-fate-say">Testing on the four years and the forward trades, about 5 minutes.</p>`;
    if (st.error) return btns + `<p class="k lab-fate-say">${esc(st.error)}</p>`;
    const r = st.result, a = r.asItStands || {};
    const row = (c) => `<tr><th scope="row">${esc(c.change)}</th><td class="num">${c.n}</td><td class="num">${pc(c.win)}</td><td class="num">${(c.years || []).map(([, w]) => pc(w)).join(" ")}</td><td>${fwdCell(c.forward)}<td>${c.usable ? `<button type="button" class="btn sm primary" data-vapply="${esc(c.change)}">Use it</button>` : `<span class="k">${!c.ok ? "fails the criteria" : !c.better ? "not better" : c.forward && c.forward.newer ? "run the backtest first" : "loses forward trades"}</span>`}</td></tr>`;
    return btns + `<table class="rp-table lab-ver-table"><thead><tr><th scope="col">Version</th><th scope="col" class="num">Trades</th><th scope="col" class="num">Won</th><th scope="col" class="num">Each year</th><th scope="col">Forward</th><th scope="col"><span class="sr">Use</span></th></tr></thead><tbody><tr><th scope="row">As it stands</th><td class="num">${a.n}</td><td class="num">${pc(a.win || 0)}</td><td class="num">${(a.years || []).map(([, w]) => pc(w)).join(" ")}</td><td class="k">${r.forward ? `${r.forward.trades} closed` : ""}</td><td></td></tr>${(r.changes || []).map(row).join("")}</tbody></table><p class="k lab-fate-say">${esc(r.say || "")}</p>`;
  }
  $("labDetail").addEventListener("click", async (e) => {
    const tb = e.target.closest("[data-vtest]"), ab = e.target.closest("[data-vapply]"); if (!tb && !ab) return;
    const t = current(), f = t && systemOf(t); if (!f) return; const key = keyOfFinding(f); if (!key) return;
    if (tb) {
      versionTests[key] = "testing"; paintDetail();
      try { versionTests[key] = { result: await api("POST", "/api/setups/test", { key, change: tb.dataset.vtest }) }; } catch (err) { versionTests[key] = { error: err.message }; }
      paintDetail(); return;
    }
    if (!(await confirmDelete("Use this version?", `${ab.dataset.vapply}. The setup's new version gets its own backtest and starts its forward test from zero. The old version's forward trades leave the lists, their reviews stay.`, "Use it"))) return;
    versionTests[key] = "testing"; paintDetail();
    try { const got = await api("POST", "/api/setups/apply", { key, change: ab.dataset.vapply }); delete versionTests[key]; hint(`${got.key} runs now: ${got.n} trades on the four years, ${Math.round(100 * got.win)}% won.`); found = null; } catch (err) { versionTests[key] = { error: err.message }; }
    paintDetail();
  });
  // ---- events
  $("labDetail").addEventListener("click", (e) => {
    const b = e.target.closest("[data-outcome]"); if (!b) return;
    const t = current(); if (t) setOutcome(t, b.dataset.outcome, b.dataset.outcome === "improve" ? (t.outcome && t.outcome.why) || "" : "");
  });
  $("labDetail").addEventListener("change", (e) => {
    if (e.target.id !== "labImprove") return;
    const t = current(); if (t) setOutcome(t, "improve", e.target.value.trim());
  });
  $("labItems").addEventListener("click", (e) => {
    const day = e.target.closest("[data-day]");
    if (day) {
      const d = day.dataset.day, f = folded();
      if (!f.has(d) && typeof stickyJump === "function" && stickyJump(day.parentElement)) return; // stuck: back to it first
      if (f.has(d)) f.delete(d); else f.add(d);
      paintList(); const nb = [...$("labItems").querySelectorAll("[data-day]")].find((x) => x.dataset.day === d); if (nb) nb.focus();
      return;
    }
  });
  $("labItems").addEventListener("click", (e) => { const pb = e.target.closest("[data-page]"); if (pb) { page += +pb.dataset.page; paintList(); $("labItems").scrollTop = 0; const nb = $("labItems").querySelector(`[data-page="${pb.dataset.page}"]`); if (nb && !nb.disabled) nb.focus(); return; } const f = e.target.closest("button[data-found-id]"); if (f) { selectFound(f.dataset.foundId); if (typeof writeHash === "function") writeHash("push"); return; } /* its own address (D153) */ const b = e.target.closest("button[data-trade]"); if (b) select(b.dataset.trade); });
  // the list shown: your trades, Found or what is forming now (the buttons of the page, and the views of the top bar since D146)
  function applyFilter(changes) {
    const was = isFound();
    Object.assign(filter, changes);
    if (isFound() && !was) { if (!found) loadFound(); paintDetail(); const f = curFound && foundById(curFound); if (f && active) ChartView.openTrade(foundChart(f), foundHandlers); else if (active) ChartView.closeTrade(); }
    if (!isFound() && was) { paintDetail(); const t = current(); if (t && active) ChartView.openTrade(chartTrade(t), handlers); else if (active) ChartView.closeTrade(); }
    page = 0;
    paintList();
  }
  $("labTab").addEventListener("click", (e) => {
    const b = e.target.closest("button[data-source], button[data-state], button[data-found], button[data-lock]"); if (!b) return;
    applyFilter(b.dataset.source !== undefined ? { source: b.dataset.source } : b.dataset.found !== undefined ? { found: b.dataset.found } : b.dataset.lock !== undefined ? { lock: b.dataset.lock } : { state: b.dataset.state });
  });
  const source = () => ({ source: filter.source, found: filter.found, kind: filter.kind });
  // D153: each list keeps its own filters (the forward test, the backtest, the reviews); a list opens with any result, all trades
  const FILTER_IDS = ["labGrade", "labKz", "labTf", "labSort", "labIdea", "labSetup", "labResult", "labYear", "labCoin", "labSide", "labDays", "labWhen", "labFrom", "labTo"];
  const listFilters = {};
  function swapFilters(from, to) {
    listFilters[from || "reviews"] = Object.fromEntries(FILTER_IDS.map((id) => [id, $(id).value]));
    const v = listFilters[to || "reviews"];
    for (const id of FILTER_IDS) $(id).value = v ? v[id] : id === "labSort" ? "new" : id === "labResult" && !to ? $(id).value : "";
    $("labWhen").dataset.want = v ? v.labWhen : ""; // the menu is rebuilt for the list's months: its choice waits for it
    page = 0;
  }
  function setSource(changes) { if (changes.source !== filter.source || (changes.found && changes.found !== filter.found) || (changes.kind !== undefined && changes.kind !== filter.kind)) { if (changes.kind !== undefined && changes.kind !== filter.kind) { curFound = null; swapFilters(filter.kind, changes.kind); } applyFilter(changes); } }
  // the Found list's buttons (D134)
  $("labDetail").addEventListener("click", (e) => {
    if (!isFound()) return;
    const f = foundById(curFound); if (!f) return;
    const at = e.target.closest("[data-found-at]");
    if (at) { ChartView.gotoMoment(+at.dataset.foundAt); return; }
    const id = e.target.closest("button") && e.target.closest("button").id;
    if (id === "labSetupZoom") { zoomSetup(); return; }
    // D153: the review opens at once, on the Reviews page, at the trade's own address
    const openReview = (tid) => { if (typeof readHash === "function") { history.pushState({ nx: 1 }, "", "/trade/" + encodeURIComponent(tid)); readHash(); } else { filter.source = "all"; paintList(); select(tid); } };
    if (id === "labFoundTake") foundAction("/api/lab/findings/take", { id: f.id }, (d) => { trades = (trades || []).concat([d.trade]); if (typeof toast === "function") toast("Added to Reviews", false); const o = $("labFoundOpen"); if (o) o.focus(); });
    else if (id === "labFoundNot") { whyOpen = true; paintDetail(); const w = $("labFoundWhy"); if (w) w.focus(); }
    else if (id === "labFoundCancel") { whyOpen = false; paintDetail(); }
    else if (id === "labFoundSave") { const why = ($("labFoundWhy").value || "").trim(); if (!why) { hint("Say why it is not your setup: that is what the finder learns from."); return; } foundAction("/api/lab/findings/dismiss", { id: f.id, why }, () => hint("Kept with your reason. The finder learns from it.")); }
    else if (id === "labFoundReopen") foundAction("/api/lab/findings/reopen", { id: f.id });
    else if (id === "labFoundOpen" && f.tradeId) openReview(f.tradeId);
    else if (id === "labFoundUntake") foundAction("/api/lab/findings/untake", { id: f.id }, () => { if (f.tradeId) trades = (trades || []).map((t) => (t.id === f.tradeId ? Object.assign({}, t, { deletedAt: Date.now() }) : t)); if (typeof toast === "function") toast("Removed from review. The trade stays here.", false); const b = $("labFoundTake"); if (b) b.focus(); }); // D158
  });
  const refilter = () => { page = 0; paintList(); };
  // the bar of the chosen style at the top of its list (docs/the-bar.md section 6), from the style's profile
  function paintStyleBar() {
    const el = $("labStyleBar"); if (!el) return;
    const k = styleNow(), p = k && NexusStyle.profile ? NexusStyle.profile(k) : null;
    el.hidden = !p; if (!p) { el.textContent = ""; return; }
    const mins = (m) => (m >= 1440 ? `${Math.round(m / 1440)} day` : m >= 120 ? `${Math.round(m / 60)} hours` : `${m} minutes`);
    const s = `The ${p.name} bar: ${p.forming_min > 0 ? `seen forming ${mins(p.forming_min)} or more before the order` : "no forming time"}, at most ${Math.round(100 * p.fast_close.max_share)} percent of trades closed within ${mins(p.fast_close.within_min)}, ${p.trades_a_year} trades a year or more.`;
    el.textContent = typeof plainText === "function" ? plainText(s) : s;
  }
  window.addEventListener(NexusStyle.EVENT + "-profiles", paintStyleBar);
  window.addEventListener(NexusStyle.EVENT, () => { paintIdeas(); if (active && isFound()) refilter(); paintStyleBar(); });
  document.addEventListener("click", (e) => { if (e.target.closest && e.target.closest("[data-lab-all-styles]")) NexusStyle.set(""); });
  document.addEventListener("click", (e) => { // the empty list's Clear the filters: the search, the date and every filter
    if (!(e.target.closest && e.target.closest("[data-lab-clear-all]"))) return;
    $("labSearch").value = ""; $("labWhen").value = ""; $("labRange").hidden = true; $("labClear").click();
  });
  $("labClear").addEventListener("click", () => { for (const id of ["labGrade", "labKz", "labTf", "labIdea", "labSetup", "labResult", "labYear", "labCoin", "labSide", "labDays"]) $(id).value = ""; $("labSort").value = "new"; refilter(); });
  document.addEventListener("click", (e) => { const d = document.querySelector("#labTab .lab-more"); if (d && d.open && !d.contains(e.target)) d.open = false; });
  document.addEventListener("keydown", (e) => { const d = document.querySelector("#labTab .lab-more"); if (e.key === "Escape" && d && d.open) { d.open = false; d.querySelector("summary").focus(); } });
  // the date menu and its range (D156)
  $("labWhen").addEventListener("change", () => { $("labRange").hidden = $("labWhen").value !== "range"; if ($("labWhen").value === "range" && !$("labFrom").value) { const d = bDay.format(new Date()); $("labFrom").value = d; $("labTo").value = d; } refilter(); });
  for (const id of ["labFrom", "labTo"]) $(id).addEventListener("change", refilter);
  for (const id of ["labGrade", "labKz", "labTf", "labSort", "labIdea", "labSetup", "labResult", "labYear", "labCoin", "labSide", "labDays"]) $(id).addEventListener("change", refilter);
  $("labSearch").addEventListener("input", refilter);
  $("labNewBtn").addEventListener("click", openNew);
  $("labBinLink").addEventListener("click", () => { filter.source = filter.source === "bin" ? "all" : "bin"; paintList(); const first = filtered(false)[0]; if (first) select(first.id); });
  // the review by keyboard (D57): never while typing, with a modifier, or with a dialog open
  document.addEventListener("keydown", (e) => {
    if (!active || e.defaultPrevented || e.ctrlKey || e.metaKey || e.altKey) return;
    const el = e.target, typing = el && el.closest && el.closest("input, textarea, select, [contenteditable='true']");
    if (typing) { if (e.key === "Escape" && el.closest("#labTab")) { e.preventDefault(); el.blur(); } return; }
    if (document.querySelector("dialog[open]")) return;
    const t = current(), k = e.key.toLowerCase(), press = (sel) => { const b = document.querySelector(sel); if (b && !b.disabled && !b.hidden) b.click(); };
    const focus = (id) => { const f = $(id); if (f) { f.focus(); if (f.select) f.select(); f.scrollIntoView({ block: "nearest" }); } };
    if (k === "j") step(1);
    else if (k === "k") step(-1);
    else if (k === "/") focus("labSearch");
    else if (!t || t.deletedAt) return;
    else if (k === "1" || k === "2" || k === "3") press(`#labDetail [data-grade="${GRADES[+k - 1]}"]`);
    else if (e.key === " " && !(el && el.closest && el.closest("button, a, summary"))) press("#rpPlay");
    else if (k === "e") press("#rpEntry");
    else if (k === "n") focus("labName");
    else if (k === "w") focus("labWhy");
    else if (k === "m") openTalk();
    else return;
    e.preventDefault();
  });
  // the names in use show while the name is being written, and go a moment after the field is left (a click on one still lands)
  // the trade's page and the talk's window (D73) answer the same clicks, keys and typing
  function onPanel(type, fn) { for (const id of ["labDetail", "labTalk"]) $(id).addEventListener(type, fn); }
  onPanel("focusin", (e) => { if (e.target.id === "labName") paintNameMatches(e.target.value); });
  onPanel("focusout", (e) => { if (e.target.id === "labName") setTimeout(() => { if (document.activeElement && document.activeElement.id === "labName") return; const el = $("labNameMatches"); if (el) el.hidden = true; }, 200); });
  onPanel("input", (e) => {
    const t = current();
    if (e.target.id === "labAsk" && t) compose[t.id] = e.target.value;
    if (e.target.id === "labEditBox" && editing) editing.text = e.target.value;
    if ((e.target.id === "labName" || e.target.id === "labWhy") && /[\r\n]/.test(e.target.value)) e.target.value = e.target.value.replace(/\s*[\r\n]+\s*/g, " "); // pasted lines: one line of words
    if (e.target.id === "labName" && t) { t.name = e.target.value; changeSoon("name", { name: e.target.value.trim() }, 700); paintNameMatches(e.target.value); paintScript(t); paintPath(t); }
    if (e.target.id === "labWhy" && t) { t.gradeWhy = e.target.value; changeSoon("why", { gradeWhy: e.target.value.trim() }, 700); }
    if (e.target.id === "labNewAt" && picking) picking.at = e.target.value;
    fit(e.target);
  });
  // Escape closes the talk's window, from inside it or when nothing else has the keys (a repaint took the focused button away)
  document.addEventListener("keydown", (e) => {
    if (e.key !== "Escape" || !talkOpen || !active || editing) return;
    const at = document.activeElement, inside = at && at.closest && at.closest("#labTalk");
    if (inside || !at || at === document.body) { e.preventDefault(); e.stopPropagation(); closeTalk(); }
  }, true);
  onPanel("keydown", (e) => {
    if ((e.target.id === "labName" || e.target.id === "labWhy") && e.key === "Enter") { e.preventDefault(); e.target.blur(); return; } // a name and a why are one line of words: Enter leaves the field
    if (e.target.id === "labAsk" && e.key === "Enter" && (e.ctrlKey || e.metaKey)) { e.preventDefault(); send(); }
    // the script: Enter adds the line typed, or saves the one being changed; Escape leaves it as it was
    if (e.target.dataset.addKind && e.key === "Enter") {
      e.preventDefault(); const t = current(), text = e.target.value.trim();
      if (t && text) addLine(t, { kind: e.target.dataset.addKind, text }, e.target.id);
      return;
    }
    if (e.target.id === "labRuleEdit" && (e.key === "Enter" || e.key === "Escape")) {
      e.preventDefault(); const id = e.target.dataset.rule, text = e.target.value.trim(), was = ground.find((g) => g.id === id);
      ruleEdit = null;
      if (e.key === "Enter" && text && was && text !== was.text) groundCall("POST", "/api/lab/ground/update", { id, changes: { text } }); else paintScript(current());
      return;
    }
    if (e.target.id === "labTagNew" && e.key === "Enter") {
      e.preventDefault(); const t = current(), v = e.target.value.trim(); if (!t || !v) return;
      if (!(t.tags || []).includes(v)) change({ tags: (t.tags || []).concat([v]) });
    }
  });
  onPanel("click", async (e) => {
    const b = e.target.closest("button"); if (!b || b.disabled) return;
    // New trade
    if (b.dataset.pickCoin) { picking.coin = b.dataset.pickCoin; return paintDetail(); }
    if (b.dataset.pickTf) { picking.tf = b.dataset.pickTf; return paintDetail(); }
    if (b.dataset.pickAt) { picking.at = localOf(+b.dataset.pickAt); return paintDetail(); }
    if (b.id === "labNewCancel") return cancelNew();
    if (b.id === "labNewGo") {
      const at = berlinToMs($("labNewAt").value), ms = CandleClient.TF_MS[picking.tf];
      if (!Number.isFinite(at) || at > Date.now()) { const err = $("labNewErr"); err.textContent = "Pick a moment in the past."; err.hidden = false; return; }
      return startNew({ coin: picking.coin, tf: picking.tf, entryTime: Math.floor(at / ms) * ms });
    }
    if (b.dataset.tool) { ChartView.tools.select(b.dataset.tool); hint(`Click on the chart where you enter: the ${b.dataset.tool} is drawn there.`); return; }
    if (b.dataset.stop) { const k = b.dataset.stop; if (k === "fill" && current()) { delete filling[current().id]; paintDetail(); } stopClaude(STOP_KINDS[k] || [k]); return; }
    const t = current(); if (!t) return;
    if (b.id === "labSuggest") {
      naming = "asking"; paintDetail();
      try { const got = await claude("names", "/api/lab/trades/names", { id: t.id }); if (cur === t.id) { naming = got.names; paintDetail(); } }
      catch (err) { naming = null; paintDetail(); hint(err.message); }
      return;
    }
    if (b.id === "labSuggestWhy") {
      whying = "asking"; paintDetail();
      try { const got = await claude("why", "/api/lab/trades/why", { id: t.id }); if (cur === t.id) { whying = got.whys; paintDetail(); } }
      catch (err) { whying = null; paintDetail(); hint(err.message); }
      return;
    }
    if (b.dataset.reply) { const [mid, k] = b.dataset.reply.split(":"), m = (t.dialog || []).find((x) => x.id === mid); if (m && m.replies && m.replies[+k]) send(m.replies[+k]); return; }
    if (b.dataset.act) { const [mid, k] = b.dataset.act.split(":"), m = (t.dialog || []).find((x) => x.id === mid); if (m && m.actions && m.actions[+k]) await doAct(t, m.actions[+k], b); return; }
    if (b.dataset.groundDel) { const gl = ground.find((x) => x.id === b.dataset.groundDel); if (!(await confirmDelete("Delete this agreed line?", gl ? `"${gl.text}"` : "The line leaves what was agreed.", "Delete line"))) return; try { ground = (await api("DELETE", `/api/lab/ground?id=${encodeURIComponent(b.dataset.groundDel)}`)).ground; } catch (err) { hint(err.message); } const sc = $("labDetail").scrollTop; paintDetail(); $("labDetail").scrollTop = sc; const g = document.querySelector(".lab-ground"); if (g) g.open = true; return; }
    if (b.dataset.dismiss) { if (!(await confirmDelete(b.dataset.dismiss === "names" ? "Dismiss Claude's names?" : "Dismiss Claude's lines of why?", "They are gone. Claude can suggest again.", "Dismiss", "Keep them"))) return; if (b.dataset.dismiss === "names") naming = null; else whying = null; const sc = $("labDetail").scrollTop; paintDetail(); $("labDetail").scrollTop = sc; return; }
    if (b.dataset.useWhy) { whying = null; t.gradeWhy = b.dataset.useWhy; return change({ gradeWhy: b.dataset.useWhy }); }
    if (b.dataset.useName) {
      naming = null; t.name = b.dataset.useName; const got = await change({ name: b.dataset.useName });
      return got;
    }
    if (b.id === "labLock" || b.id === "labUnlock") {
      const locked = b.id === "labLock"; b.disabled = true; if (locked) b.textContent = "Working out the result";
      try { const got = await api("POST", "/api/lab/trades/lock", { id: t.id, locked }); replace(got.trade); paintList(); paintDetail(); if (active) ChartView.openTrade(chartTrade(got.trade), handlers); }
      catch (err) { b.disabled = false; hint(err.message); }
      return;
    }
    if (b.id === "labPurge") {
      if (!(await confirmDelete("Delete this trade forever?", `${t.coin} ${t.side === 1 ? "buy" : "sell"}, ${berlin.format(new Date(t.entryTime))}. It leaves the Playbook for good. Only the change log keeps a record.`, "Delete forever"))) return;
      try { await api("POST", "/api/lab/trades/purge", { id: t.id }); trades = trades.filter((x) => x.id !== t.id); cur = null; paintList(); const first = filtered(false)[0]; if (first) select(first.id); else { paintDetail(); ChartView.closeTrade(); writeHash("push"); } hint("Deleted for good."); }
      catch (err) { hint(err.message); }
      return;
    }
    if (b.id === "labRestore") { try { const d = await api("POST", "/api/lab/trades/restore", { id: t.id }); replace(d.trade); paintList(); paintDetail(); hint("Restored."); } catch (err) { hint(err.message); } return; }
    if (b.id === "labToJournal") { // D143: one trade, two records linked: the ledger's trade from this position, this review on it
      b.disabled = true;
      try {
        const id = "trade-" + Date.now();
        const body = { id, coin: t.coin, tf: t.tf, time: t.entryTime, sess: (typeof NexusMarket !== "undefined" && NexusMarket.sessionOf(t.entryTime)) || "", dir: t.side, entry: t.entry, stop: t.stop, target: t.target, rewardR: rewardOf(t), source: "manual", status: "open", setup: t.name || "", reviewId: t.id, entryNote: "" };
        const r = await fetch("/api/journal", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
        const j = await r.json(); if (!r.ok) throw new Error(j.error || r.statusText);
        const d = await api("POST", "/api/lab/trades/update", { id: t.id, changes: { journalId: j.entry.id } });
        replace(d.trade); paintDetail(); hint("Logged in the Journal.");
      } catch (err) { b.disabled = false; hint("Not logged: " + err.message); }
      return;
    }
    if (b.id === "labDelete") return askDelete();
    if (b.id === "labUntake") { // D158: out of Reviews, the system's trade stays in Forward or Backtest
      const f = systemOf(t); if (!f) return;
      api("POST", "/api/lab/findings/untake", { id: f.id }).then((d) => {
        const i = (found || []).findIndex((x) => x.id === f.id); if (i >= 0) found[i] = d.finding;
        trades = (trades || []).map((x) => (x.id === t.id ? Object.assign({}, x, { deletedAt: Date.now() }) : x));
        cur = null; paintList(); paintDetail(); // D165: nothing opens by itself
        hint("Removed from review. The trade stays in " + (f.source === "live" ? "Forward." : "Backtest."));
      }).catch((e) => hint("Not removed: " + e.message));
      return;
    }
    if (b.dataset.grade) return change({ grade: t.grade === b.dataset.grade ? null : b.dataset.grade }); // the chosen grade clicked again clears it
    if (b.dataset.tag) { const q = b.dataset.tag, has = (t.tags || []).includes(q); return change({ tags: has ? t.tags.filter((x) => x !== q) : (t.tags || []).concat([q]) }); }
    if (b.id === "labSend") return send();
    if (b.dataset.fold) return setFold(b.dataset.fold, !folds[b.dataset.fold]);
    if (b.id === "labStoryAsk") { if ((t.story || []).length && (!(await confirmDelete("Write what happened again?", "Claude writes it again from the talk and everything the system saw. The lines there now are replaced.", "Write it again", "Cancel")))) return; return askStory(t); }
    if (b.id === "labFill") return afterTalk(t);
    if (b.id === "labPropose") { if (t.proposal && (!(await confirmDelete("Ask Claude again?", "Claude proposes the verdict again. Its proposal there now is replaced. Your own answers stay.", "Ask again", "Cancel")))) return; return askVerdict(t); }
    if (b.id === "labRedo") { if (!(await confirmDelete("Redo the review with Claude?", "Claude writes a whole new review from the talk, the chart, every indicator and your other trades. About two minutes. Yours stays as it is until you take parts of it.", "Redo with Claude", "Cancel"))) return; return askRedo(t); }
    if (b.id === "labRedoDismiss") { if (!(await confirmDelete("Dismiss Claude's new review?", "It is gone for good. Your review stays as it is.", "Dismiss"))) return; try { replace((await api("POST", "/api/lab/trades/redo/dismiss", { id: t.id })).trade); } catch (err) { hint(err.message); } const sc = $("labDetail").scrollTop; paintDetail(); $("labDetail").scrollTop = sc; return; }
    if (b.dataset.redoUse) {
      const parts = b.dataset.redoUse === "all" ? ["story", "verdict", "script"] : [b.dataset.redoUse];
      const WORD = { story: "what happened", verdict: "the verdict", script: "the script" };
      if (!(await confirmDelete("Use Claude's new review?", `It replaces ${parts.map((x) => WORD[x] || x).join(", ")} of your review. Yours is kept in the history first.`, "Use it", "Cancel"))) return;
      try { const got = (await api("POST", "/api/lab/trades/redo/use", { id: t.id, parts })).trade; replace(got); ground = (await api("GET", "/api/lab/ground")).ground; hint("Claude's review is in. The one before is kept in the history."); } catch (err) { hint(err.message); }
      const sc = $("labDetail").scrollTop; paintDetail(); paintList(); $("labDetail").scrollTop = sc; return;
    }
    if (b.dataset.versionDel) { // D109: a version leaves the history, asked first
      const n = Number(b.dataset.versionDel);
      if (!(await confirmDelete(`Delete version ${n}?`, "It leaves the history for good. The review as it stands now is not touched.", "Delete version"))) return;
      try { replace((await api("POST", "/api/lab/trades/version/delete", { id: t.id, n })).trade); hint(`Version ${n} is deleted.`); } catch (err) { hint(err.message); return; }
      const sc = $("labDetail").scrollTop; paintDetail(); $("labDetail").scrollTop = sc; return;
    }
    if (b.dataset.version) return openVersion(t, Number(b.dataset.version));
    if (b.id === "labRestart" || b.id === "labClean") return startOver(t, "review");
    if (b.id === "labGo") { b.disabled = true; b.textContent = "Reading the trade"; await goTrade(t); return; }
    if (b.dataset.discuss) { // a line of what happened the trader sees otherwise: the talk opens with it quoted (D84)
      const x = (t.story || [])[Number(b.dataset.discuss)]; if (!x) return;
      openTalk(); const box = $("labAsk"); if (!box) return;
      box.value = `About ${String(x.clock).slice(-5)} ("${x.text}"): `; compose[t.id] = box.value; fit(box); box.focus(); box.setSelectionRange(box.value.length, box.value.length);
      return;
    }
    if (b.hasAttribute("data-lesson-draw")) { if (drawLesson(t)) { b.disabled = true; b.textContent = "Drawn on the chart"; } else hint("The chart is not ready yet. Try again in a moment."); return; }
    if (b.id === "labGradeUse") { const pr = t.proposal || {}; return change({ grade: pr.grade, gradeWhy: (t.gradeWhy || "").trim() || pr.why || "" }); }
    if (b.id === "labTalkOpen" || b.dataset.go === "talk") return openTalk();
    if (b.id === "labTalkClose") return closeTalk();
    if (b.id === "labTalkRestart") { const t2 = current(); if (t2) return startOver(t2, "talk"); }
    if (b.id === "labRetry") return send(null);
    if (b.id === "labFinish") return send(FINISH);
    if (b.id === "labWrap") { // D108: the trader's word ends the talk
      const c = lastClaude(t); if (!c) return;
      if (await change({ dialog: (t.dialog || []).map((m) => (m === c ? { ...m, wrapped: true } : m)) })) { closeTalk(); afterTalk(byId(t.id)); } // D115: the fill starts at once
      return;
    }
    if (b.dataset.go) return goTo(b.dataset.go);
    if (b.id === "labToScript") { closeTalk(); return goTo("script"); }
    if (b.dataset.openTrade) return select(b.dataset.openTrade);
    if (b.dataset.settledAdd) { const x = openSettled(t)[Number(b.dataset.settledAdd)]; if (x) await addLine(t, x); return; }
    if (b.id === "labSettledAll") { for (const x of openSettled(t)) await addLine(current(), x); return; }
    if (b.id === "labSettledHide") return change({ settledHidden: true });
    // the setup's script
    if (b.dataset.ruleEdit) { ruleEdit = b.dataset.ruleEdit; return paintScript(t, "labRuleEdit"); }
    if (b.dataset.ruleMust) { const g = ground.find((x) => x.id === b.dataset.ruleMust); if (g) groundCall("POST", "/api/lab/ground/update", { id: g.id, changes: { must: !g.must } }); return; }
    if (b.dataset.ruleMove) { const [id, dir] = b.dataset.ruleMove.split(":"); groundCall("POST", "/api/lab/ground/update", { id, changes: { move: Number(dir) } }); return; }
    if (b.dataset.ruleDel) { const g = ground.find((x) => x.id === b.dataset.ruleDel); if (!(await confirmDelete("Remove this line from the script?", g ? `"${g.text}"` : "The line leaves the script.", "Remove line"))) return; groundCall("DELETE", `/api/lab/ground?id=${encodeURIComponent(b.dataset.ruleDel)}`); return; }
    if (b.id === "labDraft") return askDraft(t);
    if (b.id === "labDraftDrop") { if (!(await confirmDelete("Dismiss Claude's draft?", "The lines you did not take are gone. The script stays as it is.", "Dismiss draft"))) return; delete drafts[t.id]; return paintScript(t); }
    if (b.dataset.draftAdd) { const x = draftLines(drafts[t.id])[Number(b.dataset.draftAdd)]; if (x) await addLine(t, x); return doneDraft(t); }
    if (b.id === "labDraftAll") { for (const x of draftLines(drafts[t.id])) if (!ground.some((g) => same(g.setup, t.name) && same(g.text, x.text))) await addLine(t, x); return doneDraft(t); }
    if (b.id === "labDraftAnswer") { openTalk(); const box = $("labAsk"), d = drafts[t.id]; if (box && d && d.ask) { box.value = `You asked: ${d.ask}\n`; compose[t.id] = box.value; fit(box); box.scrollIntoView({ block: "center" }); box.focus(); } return; }
    if (b.id === "labCheck") { hint("Claude is checking this trade against the script. About a minute."); await send("Check this trade against the script, step by step, with the time of each step. Then say which step is weakest on this trade.", true); if (current() === byId(t.id)) hint("Checked: each step says how it held on this trade."); return; }
    if (b.id === "labStart") return send("Tell me the story of this trade as you see it on the chart, then ask me what you need to know.");
    if (b.dataset.moment) { // a moment of the story: the replay goes there
      const at = Number(b.dataset.moment);
      if (ChartView.gotoMoment(at)) { nowAt[t.id] = at; paintMoments(t); hint(`The replay is at ${hhmm.format(new Date(at))}.`); }
      return;
    }
    if (b.dataset.lessonDel) {
      const d = lessonsOfTrade(t).find((x) => x.id === b.dataset.lessonDel); if (!d) return;
      const p = { side: d.tool === "long" ? 1 : -1, entry: d.points[0].p, stop: d.points[1].p, target: d.points[2].p };
      if (await confirmDelete("Delete this lesson?", `The position you drew: ${lessonText(p)}.`, "Delete lesson")) ChartView.dropLesson(d.id);
      return;
    }
    if (b.dataset.phrase) return askPhrase(b.dataset.phrase);
    if (b.dataset.drop) { delete phrasing[b.dataset.drop]; return paintPhrase(b.dataset.drop); }
    if (b.dataset.use) { const box = b.dataset.use, p = phrasing[box]; if (!p || !p.text) return; $(box).value = p.text; compose[t.id] = p.text; delete phrasing[box]; paintPhrase(box); fit($(box)); return; }
    if (b.dataset.msgEdit) { const m = t.dialog.find((x) => x.id === b.dataset.msgEdit); editing = { id: m.id, text: m.text }; paintDetail(); const box = $("labEditBox"); if (box) { box.focus(); fit(box); } return; }
    if (b.dataset.msgCancel !== undefined) { editing = null; return paintDetail(); }
    if (b.dataset.msgSave) {
      const text = (editing && editing.text || "").trim(); if (!text) { hint("A message cannot be empty; delete it instead."); return; }
      const dialog = t.dialog.map((m) => (m.id === b.dataset.msgSave ? Object.assign({}, m, { text, edited: true }) : m)); editing = null;
      return saveDialog(dialog, "Saved. Claude reads the conversation as it is now.");
    }
    if (b.dataset.msgDel) {
      const i = t.dialog.findIndex((m) => m.id === b.dataset.msgDel); if (i < 0) return;
      if (!(await confirmDelete("Delete this message?", `${t.dialog[i].from === "claude" ? "Claude's" : "Your"} message leaves the talk. Claude reads the talk without it from now on.`, "Delete message"))) return;
      undoMsg = { trade: t.id, at: i, m: t.dialog[i] };
      await saveDialog(t.dialog.filter((_, k) => k !== i));
      const h = hintBox(); if (h) h.innerHTML = 'Message deleted. <button type="button" class="lab-link" id="labUndoMsg">Undo</button>';
    }
  });
  function undoDelete() {
    const t = undoMsg && byId(undoMsg.trade); if (!t || cur !== t.id) return;
    const dialog = t.dialog.slice(); dialog.splice(undoMsg.at, 0, undoMsg.m); undoMsg = null;
    saveDialog(dialog, "Brought back.");
  }
  $("labTalk").addEventListener("click", (e) => { if (e.target.closest("#labUndoMsg")) undoDelete(); });
  $("labTalkBack").addEventListener("click", () => closeTalk());
  // ---- the width of the trade's page (the trader, 2026-10-06: "sidebar shall be adjustable in width where i can drag but chart
  // should have a min width"): a grip on the line between the page and the chart, by the mouse or the arrow keys, kept in
  // this browser. The chart always keeps PANEL.chart; a double click puts the width back.
  const PANEL = { min: 340, std: 400, chart: 720, list: 280 }; // chart: the room the chart keeps (its replay bar and the Nexus table fit in it)
  let panelW = Number(stored("nexusLabPanel", PANEL.std)) || PANEL.std;
  function setPanel(w, keep) {
    const lab = document.querySelector(".lab"), grip = $("labResize"); if (!lab) return;
    const room = lab.clientWidth - (listHidden ? 0 : PANEL.list) - PANEL.chart, most = Math.max(PANEL.min, room);
    const shown = Math.round(Math.min(most, Math.max(PANEL.min, w)));
    lab.style.setProperty("--lab-panel", `${shown}px`);
    if (grip) { grip.setAttribute("aria-valuenow", String(shown)); grip.setAttribute("aria-valuemax", String(most)); }
    if (keep) { panelW = shown; store("nexusLabPanel", shown); }
  }
  (function () {
    const grip = $("labResize"); if (!grip) return;
    let from = null;
    grip.addEventListener("pointerdown", (e) => { if (e.button !== 0) return; e.preventDefault(); from = { x: e.clientX, w: $("labDetail").parentElement.getBoundingClientRect().width }; grip.setPointerCapture(e.pointerId); grip.classList.add("on"); document.body.classList.add("lab-resizing"); });
    grip.addEventListener("pointermove", (e) => { if (from) setPanel(from.w + e.clientX - from.x, true); });
    const end = () => { if (!from) return; from = null; grip.classList.remove("on"); document.body.classList.remove("lab-resizing"); };
    grip.addEventListener("pointerup", end); grip.addEventListener("pointercancel", end);
    grip.addEventListener("dblclick", () => setPanel(PANEL.std, true));
    grip.addEventListener("keydown", (e) => { const d = e.key === "ArrowRight" ? 16 : e.key === "ArrowLeft" ? -16 : 0; if (!d) return; e.preventDefault(); setPanel($("labDetail").parentElement.getBoundingClientRect().width + d, true); });
    window.addEventListener("resize", () => setPanel(panelW)); // a smaller window: the page gives way, the trader's width is kept for when there is room again
  })();
  applyList();
  $("labBar").addEventListener("click", (e) => {
    if (!e.target.closest("#labListToggle")) return;
    listHidden = !listHidden; store("nexusLabList", !listHidden); applyList(); paintBar();
    const b = $("labListToggle"); if (b) b.focus();
  });
  $("labBar").addEventListener("click", async (e) => {
    const b = e.target.closest("button"); if (!b || b.disabled) return;
    if (b.id === "labPrev") step(-1);
    else if (b.id === "labNext") step(1);
    else if (b.id === "labSubmit") change({ submitted: true });
    else if (b.id === "labUndoMsg") undoDelete();
  });
  window.addEventListener("resize", fitAll);

  // ---- D123: the flags of Claude's as a loop: by check, fixed with proof, checked again by Claude, their status in the talk
  let flagList = [];
  const FLAG_SAY = { open: "open", fixed: "fixed, not checked yet", confirmed: "fixed, Claude confirmed", "still there": "still there", "not a bug": "not a bug", withdrawn: "withdrawn" };
  const FLAG_PILL = { open: "warn", fixed: "run", confirmed: "win", "still there": "loss", "not a bug": "", withdrawn: "" };
  const flagOf = (tradeId, text) => flagList.find((f) => f.trade === tradeId && f.text === text);
  // what each state means, on hover (the trader, 2026-10-13: "what's fixed, Claude agrees vs fixed, to check?")
  const FLAG_WHY = { open: "Nobody has fixed it yet.", fixed: "The code was changed and a test proves the change. Claude has not read this trade again yet: press Check again.", confirmed: "Claude read this trade again with the new code and the flag is gone.", "still there": "Claude read this trade again with the new code and the flag still holds. It is fed to Claude again as a known miss.", "not a bug": "You said the system read it right.", withdrawn: "The message that raised it was deleted." };
  const flagBadge = (f) => f ? ` <span class="pill sm ${FLAG_PILL[f.status] || ""}" data-flag-status="${esc(f.status)}" data-tip="${esc(FLAG_WHY[f.status] || "")}">${esc(FLAG_SAY[f.status] || f.status)}</span>` : "";
  function loadFlags() {
    return api("GET", "/api/lab/flags").then((d) => { flagList = d.flags || []; paintFlagsLink(); if (current()) { const sc = $("labDetail").scrollTop; paintDetail(); $("labDetail").scrollTop = sc; } }, () => { /* an older server: no flags yet */ });
  }
  function paintFlagsLink() {
    const open = flagList.filter((f) => f.status === "open" || f.status === "still there").length; // a fixed one waits for its check, it is not open
    $("labFlagsLink").textContent = `System fixes${open ? ` (${open} open)` : ""}`;
  }
  // D129: the dialog's own state: the filters and the page, kept while the page is open
  const flagView = { state: "open", group: "", coin: "", q: "", page: 0 };
  const FLAG_PAGE = 8;
  const FLAG_ORDER = { open: 0, "still there": 1, fixed: 2, confirmed: 3, "not a bug": 4 };
  const FLAG_IN = { open: ["open", "still there"], fixed: ["fixed"], done: ["confirmed", "not a bug"] };
  const groupSay = (g) => (g === "fvg" ? "FVG" : g[0].toUpperCase() + g.slice(1));
  function shownFlags() {
    const q = flagView.q.trim().toLowerCase();
    return flagList
      .filter((f) => f.status !== "withdrawn")
      .filter((f) => !flagView.state || FLAG_IN[flagView.state].includes(f.status))
      .filter((f) => !flagView.group || f.group === flagView.group)
      .filter((f) => !flagView.coin || f.coin === flagView.coin)
      .filter((f) => !q || [f.text, f.fix, f.checked, f.reason, f.coin].some((x) => x && String(x).toLowerCase().includes(q)))
      .sort((a, b) => (FLAG_ORDER[a.status] ?? 9) - (FLAG_ORDER[b.status] ?? 9) || String(b.at).localeCompare(String(a.at)));
  }
  function flagItem(f) {
    const trade = f.gone ? `<span class="k">a deleted trade</span>` : `<button type="button" class="lab-link" data-flag-trade="${esc(f.trade)}">${esc(f.coin || "")} ${f.side === 1 ? "buy" : "sell"}, ${f.entryTime ? berlin.format(new Date(f.entryTime)) : ""}</button>`;
    const said = f.checked ? `<p class="k">Claude: ${esc(f.checked)}</p>` : f.reason ? `<p class="k">Why not a bug: ${esc(f.reason)}</p>` : f.fix ? `<p class="k">Fix: ${esc(f.fix)}</p>` : "";
    const acts = f.gone ? "" : f.status === "not a bug" || f.status === "confirmed" ? `<button type="button" class="btn ghost sm" data-flag-reopen="${esc(f.id)}">Open again</button>`
      : `<button type="button" class="btn ghost sm" data-flag-check="${esc(f.id)}">Check again</button><button type="button" class="btn ghost sm" data-flag-nobug="${esc(f.id)}">Not a bug</button>`;
    return `<li data-flag="${esc(f.id)}"><div class="lab-flag-head"><span class="lab-flag-group">${esc(groupSay(f.group))}</span>${trade} <span class="clock">${esc(String(f.clock || "").slice(-5))}</span>${flagBadge(f)}</div><p>${esc(f.text)}</p>${said}<div class="lab-flag-acts">${acts}</div></li>`;
  }
  function paintFlags() {
    const live = flagList.filter((f) => f.status !== "withdrawn");
    const n = (k) => live.filter((f) => FLAG_IN[k].includes(f.status)).length;
    $("labFlagsSum").textContent = `${n("open")} open, ${n("fixed")} to check, ${n("done")} done`;
    for (const b of $("labFlagsState").querySelectorAll("button")) {
      const k = b.dataset.fstate;
      b.setAttribute("aria-pressed", String(k === flagView.state));
      b.textContent = `${{ open: "Open", fixed: "To check", done: "Done", "": "All" }[k]} ${k ? n(k) : live.length}`;
    }
    const opts = (el, all, values, say) => { const now = el.value; el.innerHTML = `<option value="">${all}</option>` + values.map((v) => `<option value="${esc(v)}">${esc(say(v))}</option>`).join(""); el.value = values.includes(now) ? now : ""; };
    opts($("labFlagsGroup"), "Every check", [...new Set(live.map((f) => f.group))].sort(), groupSay);
    opts($("labFlagsCoin"), "Every coin", [...new Set(live.map((f) => f.coin).filter(Boolean))].sort(), (v) => v);
    flagView.group = $("labFlagsGroup").value; flagView.coin = $("labFlagsCoin").value;
    const list = shownFlags(), pages = Math.max(1, Math.ceil(list.length / FLAG_PAGE));
    flagView.page = Math.min(flagView.page, pages - 1);
    const from = flagView.page * FLAG_PAGE, page = list.slice(from, from + FLAG_PAGE);
    $("labFlagsBody").innerHTML = page.length ? `<ul class="lab-flaglist">${page.map(flagItem).join("")}</ul>`
      : `<p class="k lab-flags-none">${live.length ? "No flag matches these filters." : "No flags. Claude has not found the system reading a trade wrong."}</p>`;
    $("labFlagsShown").textContent = list.length ? `${from + 1} to ${from + page.length} of ${list.length}` : "";
    $("labFlagsPages").innerHTML = pages < 2 ? "" : `<button type="button" class="btn" data-fpage="${flagView.page - 1}" ${flagView.page ? "" : "disabled"} aria-label="Previous page">Previous</button>`
      + Array.from({ length: pages }, (_, k) => `<button type="button" class="btn" data-fpage="${k}" ${k === flagView.page ? 'aria-current="page"' : ""} aria-label="Page ${k + 1}">${k + 1}</button>`).join("")
      + `<button type="button" class="btn" data-fpage="${flagView.page + 1}" ${flagView.page < pages - 1 ? "" : "disabled"} aria-label="Next page">Next</button>`;
  }
  $("labFlagsState").addEventListener("click", (e) => { const b = e.target.closest("[data-fstate]"); if (!b) return; flagView.state = b.dataset.fstate; flagView.page = 0; paintFlags(); });
  $("labFlagsGroup").addEventListener("change", () => { flagView.group = $("labFlagsGroup").value; flagView.page = 0; paintFlags(); });
  $("labFlagsCoin").addEventListener("change", () => { flagView.coin = $("labFlagsCoin").value; flagView.page = 0; paintFlags(); });
  $("labFlagsSearch").addEventListener("input", () => { flagView.q = $("labFlagsSearch").value; flagView.page = 0; paintFlags(); });
  $("labFlagsPages").addEventListener("click", (e) => { const b = e.target.closest("[data-fpage]"); if (!b || b.disabled) return; flagView.page = Number(b.dataset.fpage); paintFlags(); $("labFlagsBody").scrollTop = 0; });
  async function flagAction(path, body, busy) {
    if (busy) { busy.disabled = true; busy.textContent = path.endsWith("check") ? "Claude is reading the trade" : "Saving"; }
    try { await api("POST", path, body); } catch (e) { hint(e.message); }
    await loadFlags(); paintFlags();
  }
  $("labFlagsLink").addEventListener("click", async () => { await loadFlags(); paintFlags(); if (!flagList.some((f) => FLAG_IN.open.includes(f.status)) && flagView.state === "open") { flagView.state = ""; paintFlags(); } // nothing open: all of them
    $("labFlags").showModal(); $("labFlagsClose").focus({ preventScroll: true }); $("labFlagsBody").scrollTop = 0; });
  $("labFlagsClose").addEventListener("click", () => $("labFlags").close());
  $("labFlagsBody").addEventListener("click", async (e) => {
    const b = e.target.closest("button"); if (!b) return;
    if (b.dataset.flagTrade) { $("labFlags").close(); select(b.dataset.flagTrade); }
    else if (b.dataset.flagCheck) flagAction("/api/lab/flags/check", { id: b.dataset.flagCheck }, b);
    else if (b.dataset.flagReopen) flagAction("/api/lab/flags/open", { ids: [b.dataset.flagReopen] }, b);
    else if (b.dataset.flagNobug) {
      const li = b.closest("li"); if (li.querySelector(".lab-flag-why")) return;
      li.querySelector(".lab-flag-acts").insertAdjacentHTML("afterend", `<div class="lab-flag-why"><label for="labFlagWhy">Why is it not a bug?</label><input id="labFlagWhy" type="text" maxlength="300"><button type="button" class="btn sm danger" data-flag-nobug-yes="${esc(b.dataset.flagNobug)}">Not a bug</button><button type="button" class="btn ghost sm" data-flag-nobug-no>Keep it open</button></div>`);
      $("labFlagWhy").focus();
    } else if (b.dataset.flagNobugYes) {
      const why = $("labFlagWhy").value.trim(); if (!why) { $("labFlagWhy").focus(); hint("Say why it is not a bug."); return; }
      flagAction("/api/lab/flags/not-a-bug", { ids: [b.dataset.flagNobugYes], reason: why }, b);
    } else if (b.hasAttribute("data-flag-nobug-no")) b.closest(".lab-flag-why").remove();
  });

  // ---- data, showing and hiding, the address
  async function loadTrades() {
    loadFlags();
    api("GET", "/api/lab/ground").then((d) => { ground = d.ground || []; if (current()) { const sc = $("labDetail").scrollTop; paintDetail(); $("labDetail").scrollTop = sc; } }, () => { /* an older server: nothing agreed yet */ });
    try { trades = (await api("GET", "/api/lab/trades")).trades; }
    catch (e) { trades = []; $("labCount").textContent = "The trades could not be loaded: " + e.message; }
    paintList();
    const want = pendingRoute; pendingRoute = null;
    if (want) route(want);
    else if (!isFound() && !cur && !draft && !picking) paintDetail(); // D165: nothing opens by itself, the trader picks
  }
  function show() {
    fromQuery();
    if (active) return;
    active = true;
    document.documentElement.classList.add("lab-on");
    setPanel(panelW);
    ChartView.mount($("labChart"));
    // D153: a system list (live, forward, backtest) shows its own trade on the chart, never the last review's
    if (isFound()) { const f = curFound && foundById(curFound); if (f) ChartView.openTrade(foundChart(f), foundHandlers); else ChartView.closeTrade(); if (trades === null) loadTrades(); return; }
    if (trades === null) { paintList(); loadTrades(); return; }
    const t = current();
    if (t) ChartView.openTrade(chartTrade(t), handlers);
    else if (draft) startNew(draft);
  }
  function hide() {
    document.documentElement.classList.remove("lab-on"); // the boot script sets it for a page it does not know, before the Lab ever showed
    if (!active) return;
    active = false;
    ChartView.unmount(); ChartView.closeTrade(); // the chart is back in its place first: its cover is sized for it
  }
  // the trade page's address (D148): a taken trade at /trade/<id>, a found trade at /backtest/trade/<id>, the lists at their view's address
  function path() {
    // D153: each list its own address: the live trades /live/trade, the forward test /forward/trade, the backtest /backtest/trade
    const base = { live: "/live/trade/", forward: "/forward/trade/", backtest: "/backtest/trade/" }[filter.kind] || (String(curFound).startsWith("live|") ? "/forward/trade/" : "/backtest/trade/");
    if (isFound()) return curFound ? base + encodeURIComponent(curFound) : filter.kind === "live" ? "/" : filter.kind === "forward" ? "/forward" : "/backtest";
    return cur ? "/trade/" + encodeURIComponent(cur) : draft || picking ? "/trade/new" : "/review";
  }
  function route(pathname) {
    if (trades === null) { pendingRoute = pathname; return; }
    const m = /^\/(?:review|trade|backtest\/trade|forward\/trade|live\/trade)\/?(.*)$/.exec(pathname), rest = decodeURIComponent(m ? m[1] : "");
    if (pathname.startsWith("/backtest/trade/") || pathname.startsWith("/forward/trade/") || pathname.startsWith("/live/trade/")) { if (rest && foundById(rest)) { if (rest !== curFound) selectFound(rest); } else if (!found) { pendingFoundRoute = rest; loadFound(); if (rest && /^\/(live|forward)\/trade\//.test(pathname)) openEarly(rest); } return; }
    if (rest === "new") { if (!draft && !picking) openNew(); return; }
    if (rest && byId(rest)) { if (rest !== cur) select(rest, location.pathname.startsWith("/trade/") ? "none" : "replace"); return; } // an old address (/review/<id>) is written as the trade page's own
    if (!rest && !cur && !draft && !picking) paintDetail(); // D165: nothing opens by itself
  }
  // the open trade in the browser's title: "BTC buy, 3 Nov" (main.js paintTitle puts the page after it)
  const titleDay = new Intl.DateTimeFormat("en-GB", { timeZone: "Europe/Berlin", day: "numeric", month: "short" });
  function titlePart() {
    const one = (coin, side, at) => `${coin} ${side === 1 ? "buy" : "sell"}${Number.isFinite(at) ? ", " + titleDay.format(new Date(at)) : ""}`;
    if (isFound()) { const f = curFound && foundById(curFound); return f ? one(f.coin, f.side, f.orderAt || f.touchAt) : ""; }
    if (draft || picking) return "New trade";
    const t = current(); return t ? one(t.coin, t.side, t.entryTime) : "";
  }
  paintFilters();
  return { show, hide, path, route, source, setSource, titlePart };
})();
