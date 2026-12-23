// Reviews, the lists of Backtest, Forward and Live: the trades the system found, their list, their chart and their page.
// One part of Reviews (reviews-view.js names every part). The parts share the object ReviewsParts (RV here): the page's
// state lives on it, and each part puts on it what the other parts use.
(function (RV) {
  const { berlin, esc, price, api, filter, rText } = RV;
  // ---- the Backtest list: positions the finder proposes from the trader's setups (cockpit/tools/find-setups.js), never
  // pressed Go, never talked about; one taken to the review is a new trade of the trader's, waiting for Go like any other
  let showLeft = false; // Forward shows the trades of the setups that left
  RV.backtestTrades = null; RV.curBacktestTrade = null;
  const isBacktest = () => filter.source === "backtest";
  // the windows outside the killzones too (after London, between New York AM and PM, after New York PM)
  const KZ_NAMES = { London: "London", NYAM: "New York AM", NYPM: "New York PM", Out1: "After London", Out2: "Between New York AM and PM", Out3: "After New York PM", Asia: "Asia" };
  // the trader: "it takes time to switch between pages": a trade opened by its address (a Live row, an alert, a link) shows
  // from its own record at once (/api/backtest/trades/one) while the whole list (10 MB, half a second) loads behind it
  const early = new Map();
  const backtestTradeById = (id) => (RV.backtestTrades || []).find((f) => f.id === id) || early.get(id) || null;
  document.addEventListener("nexus-live", (e) => {
    if (!RV.backtestTrades) return;
    const live = e.detail.list || [], ids = new Set(live.map((f) => f.id));
    // the detector's list replaces the live rows: what it no longer holds has left (a closed one keeps its row in the server's list).
    // the poll is the short list (no facts): each row keeps what the full record of it said (the trader: "what
    // the system saw is empty"), and a row new to the page gets its full record at once
    const had = new Map(RV.backtestTrades.filter((f) => f.source === "live").map((f) => [f.id, f]));
    // the archived forward trades are not in the poll (it reads what Live shows): they stay as they were loaded
    RV.backtestTrades = RV.backtestTrades.filter((f) => f.source !== "live" || (f.archived && !ids.has(f.id))).concat(live.map((b) => Object.assign({}, had.get(b.id), b)));
    if (isBacktest()) { RV.paintList(); if (RV.curBacktestTrade && ids.has(RV.curBacktestTrade)) RV.paintDetail(); }
    if (live.some((b) => !had.has(b.id))) fillLive();
    // the trader: "the position drawn has to be live drawn and adjusted to what we're waiting for": a forming or near
    // trade on the chart is drawn again when the detector's plan for it moved (every new 5m candle), at the present, so no
    // candle ever stands past it; a forming one that turned into a trade or ended is drawn as it is now
    if (RV.curBacktestTrade && RV.active && isBacktest()) {
      const now = backtestTradeById(RV.curBacktestTrade), was = had.get(RV.curBacktestTrade), st = (x) => x && x.live && x.live.state;
      if (now && was && (st(was) === "forming" || st(was) === "near") && (JSON.stringify(now.plan || null) !== JSON.stringify(was.plan || null) || st(now) !== st(was) || now.entry !== was.entry)) {
        ChartView.openTrade(backtestChart(now), backtestHandlers);
      }
    }
  });
  // the forming position one candle ahead of the present, moved on at every new candle of the timeframe shown
  setInterval(() => {
    if (!RV.active || !isBacktest() || !RV.curBacktestTrade || typeof ChartView === "undefined" || !ChartView.review || ChartView.review.t.id !== RV.curBacktestTrade) return;
    const f = backtestTradeById(RV.curBacktestTrade); if (!f || !f.live || f.live.state !== "forming" || !(f.plan && f.plan.expected)) return;
    const t = backtestChart(f); if (ChartView.review.t.entryTime !== t.entryTime) ChartView.openTrade(t, backtestHandlers);
  }, 5000);
  let liveFill = null;
  function fillLive() {
    if (liveFill) return;
    liveFill = api("GET", "/api/backtest/trades?live=1").then((j) => {
      const full = new Map((j.trades || []).map((f) => [f.id, f]));
      RV.backtestTrades = (RV.backtestTrades || []).map((f) => (f.source === "live" && full.has(f.id) ? Object.assign({}, full.get(f.id), f, { facts: full.get(f.id).facts, study: full.get(f.id).study }) : f));
      if (isBacktest() && RV.curBacktestTrade && full.has(RV.curBacktestTrade)) RV.paintDetail();
    }).catch(() => {}).finally(() => { liveFill = null; });
  }
  // one load at a time: every caller shares it (the list was asked for twice when a trade opened from Live)
  let backtestLoad = null;
  function loadBacktestTrades() { return backtestLoad || (backtestLoad = loadBacktestTradesNow().finally(() => { backtestLoad = null; })); }
  async function openEarly(id) {
    let g = null;
    try { g = (await api("GET", "/api/backtest/trades/one?id=" + encodeURIComponent(id))).trade; } catch (e) { return; }
    if (!g || RV.backtestTrades || RV.pendingBacktestRoute !== id) return;
    early.set(id, g); RV.pageFor = id; RV.curBacktestTrade = id;
    RV.paintList(); RV.paintDetail();
    if (RV.active) ChartView.openTrade(backtestChart(g), backtestHandlers);
  }
  async function loadBacktestTradesNow() {
    // the archived forward trades too, for the reviews (the lists leave them out)
    try { RV.backtestTrades = (await api("GET", "/api/backtest/trades?archived=1&lean=1")).trades || []; RV.failedBacktest = false; } catch (e) { RV.backtestTrades = []; RV.failedBacktest = true; RV.hint("The found setups could not be loaded: " + e.message); }
    for (const [id, g] of early) { const i = RV.backtestTrades.findIndex((f) => f.id === id); if (i >= 0) { const full = Object.assign({}, RV.backtestTrades[i], g); delete full.lean; RV.backtestTrades[i] = full; } }
    early.clear();
    if (RV.pendingBacktestRoute) { // a found trade's page opened by its address; one already shown from its own record keeps its chart
      const id = RV.pendingBacktestRoute; RV.pendingBacktestRoute = null;
      if (backtestTradeById(id)) { if (RV.curBacktestTrade === id && typeof ChartView !== "undefined" && ChartView.review && ChartView.review.t.id === id) { RV.pageFor = id; RV.paintList(); RV.followCur = true; RV.showCur(); } else selectBacktestTrade(id); }
    }
    // the setups of the list, the most found first (thousands of trades in a few setups)
    const by = {}; for (const f of RV.backtestTrades) by[f.setup] = (by[f.setup] || 0) + 1;
    const keep = $("reviewSetup").value;
    $("reviewSetup").innerHTML = '<option value="">Any setup</option>' + Object.entries(by).sort((a, z) => z[1] - a[1]).map(([k, n]) => `<option value="${esc(k)}">${esc(k)} (${n})</option>`).join("");
    if (keep && by[keep]) $("reviewSetup").value = keep;
    // the years and the coins of the list (the trader reviews by year and coin)
    const fill = (id, vals, any) => { const k = $(id).value; $(id).innerHTML = `<option value="">${any}</option>` + vals.map((v) => `<option value="${esc(v)}">${esc(v)}</option>`).join(""); if (vals.includes(k)) $(id).value = k; };
    fill("reviewYear", [...new Set(RV.backtestTrades.map((f) => yearOf(f.orderAt)))].sort().reverse(), "Any year");
    fill("reviewCoin", [...new Set(RV.backtestTrades.map((f) => f.coin))].sort(), "Any coin");
    if (pendingSetup) { applySetup(); return; }
    if (isBacktest()) { RV.paintList(); RV.paintDetail(); }
  }
  // Reviews' "Every trade of this setup in Backtest" opens /backtest?setup=<name>: Backtest, every state, any result, the
  // setup picked (its exact name, else the name before ", target", else the search box holds the words)
  let pendingSetup = null, appliedSetup = null;
  function applySetup() {
    const s = pendingSetup; if (!s || !RV.backtestTrades) return;
    const opts = [...$("reviewSetup").options].map((o) => o.value).filter(Boolean), low = s.toLowerCase(), stem = low.replace(/,\s*target.*$/, "");
    // a family name is the start of each of its variants' names; several variants match, so the search box filters them all
    const exact = opts.find((v) => v.toLowerCase() === low), byStem = opts.filter((v) => v.toLowerCase().startsWith(stem));
    const hit = exact || (byStem.length === 1 ? byStem[0] : byStem.length ? null : opts.find((v) => v.toLowerCase().includes(stem)));
    if (hit) { $("reviewSetup").value = hit; $("reviewSearch").value = ""; } else { $("reviewSetup").value = ""; $("reviewSearch").value = s; }
    pendingSetup = null; RV.paintList(); RV.paintDetail();
  }
  function fromQuery() {
    const s = new URLSearchParams(location.search).get("setup");
    if (!s || s === appliedSetup) return;
    appliedSetup = s; pendingSetup = s; RV.curBacktestTrade = null;
    filter.source = "backtest"; filter.backtest = ""; $("reviewResult").value = ""; // every state (the All button), any result
    if (!RV.backtestTrades) loadBacktestTrades(); else applySetup();
  }
  // the Berlin year and day of a time (the trader's clock)
  const yearFmt = new Intl.DateTimeFormat("en-GB", { timeZone: "Europe/Berlin", year: "numeric" }), dayFmt = new Intl.DateTimeFormat("en-GB", { timeZone: "Europe/Berlin", weekday: "short" });
  const dayFmtLong = new Intl.DateTimeFormat("en-GB", { timeZone: "Europe/Berlin", weekday: "long", day: "numeric", month: "long" }), dayKey = new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Berlin" });
  const dayShort = new Intl.DateTimeFormat("en-GB", { timeZone: "Europe/Berlin", weekday: "short", day: "numeric", month: "short", year: "numeric" });
  // a day of this year without its year, so the day row's counts never cut its name ("Fri, 16 Oct 20...")
  const dayThisYear = new Intl.DateTimeFormat("en-GB", { timeZone: "Europe/Berlin", weekday: "short", day: "numeric", month: "short" });
  const dayName = (t) => { const k = dayKey.format(new Date(t)), today = dayKey.format(new Date()), yest = dayKey.format(new Date(Date.now() - 864e5)); return k === today ? "Today" : k === yest ? "Yesterday" : k.slice(0, 4) === today.slice(0, 4) ? dayThisYear.format(new Date(t)) : dayShort.format(new Date(t)); }; // short, one line
  const yearOf = (t) => yearFmt.format(new Date(t)), weekendOf = (t) => /^(Sat|Sun)/.test(dayFmt.format(new Date(t)));
  // the dates of a list, in Berlin time: quick choices, every month and year that has trades, or a range of days (one day
  // is a range from that day to that day). [from, to) in ms, or null for any date.
  const bDay = new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Berlin" });
  const bOff = (ms) => { const p = Object.fromEntries(new Intl.DateTimeFormat("en-US", { timeZone: "Europe/Berlin", hourCycle: "h23", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", second: "2-digit" }).formatToParts(new Date(ms)).map((x) => [x.type, x.value])); return Date.UTC(+p.year, +p.month - 1, +p.day, +p.hour, +p.minute, +p.second) - Math.floor(ms / 1000) * 1000; };
  const dayStart = (ymd) => { const [y, m, d] = ymd.split("-").map(Number), g = Date.UTC(y, m - 1, d); return g - bOff(g - bOff(g)); }; // Berlin midnight of a day
  const addDays = (ymd, n) => { const [y, m, d] = ymd.split("-").map(Number); return new Date(Date.UTC(y, m - 1, d + n)).toISOString().slice(0, 10); };
  const monthName = new Intl.DateTimeFormat("en-GB", { month: "long", year: "numeric", timeZone: "UTC" });
  function whenRange() {
    const v = $("reviewWhen").value; if (!v) return null;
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
    if (v === "range") { const a = $("reviewFrom").value, b = $("reviewTo").value || a; if (!a && !b) return null; const lo = a && b && a > b ? b : a || b, hi = a && b && a > b ? a : b; return [dayStart(lo), dayStart(addDays(hi, 1))]; }
    return null;
  }
  // the menu: the quick choices, then the months and years the list has trades in, then a range of days
  function paintWhen(times) {
    const sel = $("reviewWhen"), keep = sel.dataset.want != null ? sel.dataset.want : sel.value, months = new Set(), years = new Set();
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
    $("reviewRange").hidden = sel.value !== "range";
  }
  // ---- pages: a list shows 100 rows a page, with Previous and Next under it; a trade picked by its address turns to its page
  const PAGE = 100;
  RV.page = 0; RV.pageFor = null;
  function pageOf(list, idOf) {
    if (RV.pageFor) { const i = list.findIndex((x) => idOf(x) === RV.pageFor); if (i >= 0) RV.page = Math.floor(i / PAGE); RV.pageFor = null; }
    const pages = Math.max(1, Math.ceil(list.length / PAGE)); if (RV.page >= pages) RV.page = pages - 1; if (RV.page < 0) RV.page = 0;
    return { rows: list.slice(RV.page * PAGE, RV.page * PAGE + PAGE), pager: pages > 1 ? `<li class="review-pager"><button type="button" class="btn sm icon-only" data-page="-1"${RV.page ? "" : " disabled"} aria-label="Previous page" data-tip="Previous page"><svg class="ic sm" aria-hidden="true" focusable="false"><use href="#i-back"/></svg></button><span role="status">Page ${RV.page + 1} of ${pages}</span><button type="button" class="btn sm icon-only" data-page="1"${RV.page < pages - 1 ? "" : " disabled"} aria-label="Next page" data-tip="Next page"><svg class="ic sm flip" aria-hidden="true" focusable="false"><use href="#i-back"/></svg></button></li>` : "" };
  }
  const ICN = (n) => `<svg class="ic sm" aria-hidden="true" focusable="false"><use href="#i-${n}"/></svg>`;
  const shortSetup = (s) => String(s || "").replace(/ \(forming\)$/, "").split(", ")[0]; // the family: "After London: London high or low reversal"
  const resultOf = (f) => (!f.result ? "open" : f.result.R > 0 ? "won" : "lost");
  // the live list shows the setups the program knows, as Live does: a family with a record (/api/setups/records), read once
  RV.famRecord = null; RV.famAsked = false;
  // the trader: "an indication of how a setup is ranked, easily in the view": each row carries its family's rank (as Live)
  const rankOf = (f) => { if (!RV.famAsked) knownFamily(f); const x = RV.famRecord && RV.famRecord.get(shortSetup(f.setup)); return x && x.rank ? x : null; };
  // the trader: "ranked as one, how?": the rank is the family's, so the chip says the family's record, the rank in its tip
  const recordWords = (x) => `${Math.round(100 * x.backtest.win)}% of ${x.backtest.n}${x.forward && x.forward.n ? `, forward ${x.forward.won} of ${x.forward.n}` : ""}`;
  const recordTip = (x) => `The family's record: ${Math.round(100 * x.backtest.win)} percent won of its ${x.backtest.n} backtest trades${x.forward && x.forward.n ? `, ${x.forward.won} of ${x.forward.n} forward` : ""}. Its rank among the ${RV.famRecord ? RV.famRecord.size : ""} families, the backtest and the forward together: ${x.rank}.`;
  // the list row keeps the short chip it had (the trader: "the name is being pushed because of that percentage thing"): the
  // family's backtest win rate alone, the whole record in its tip
  // the trader: "ranking from 1 to 100 ... it has to be obvious": the family's number shown, not only in the tip
  const rankHtml = (f) => { const x = rankOf(f); return x ? `<span class="review-rank" data-tip="${recordTip(x)}">#${x.rank} · ${Math.round(100 * x.backtest.win)}%</span>` : ""; };
  // the setup's own number among the running setups (/api/setups/records setups), by its key
  let setupRank = null;
  const keyOfTrade = (f) => { const p = String(f.id || "").split("|"); if (p[0] === "live") return p.length > 3 ? p[2].toLowerCase() : null; if (p[0] === "found") return p[p.length - 1].toLowerCase(); return null; };
  const placeHtml = (f) => { const x = rankOf(f), s = setupRank && setupRank.get(keyOfTrade(f)); if (!x && !s) return ""; const nf = RV.famRecord ? RV.famRecord.size : 0, ns = setupRank ? setupRank.size : 0; return `<p class="review-note review-place">${x ? `Family #${x.rank} of ${nf}` : ""}${x && s ? ", " : ""}${s ? `setup ${esc(s.key)} #${s.rank} of ${ns} (${s.backtest.n} backtest trades, ${Math.round(100 * (s.backtest.win || 0))} percent won${s.forward.n ? `, forward ${s.forward.won} of ${s.forward.n}` : ""})` : ""}</p>`; };
  function knownFamily(f) {
    if (!RV.famAsked) { RV.famAsked = true; fetch("/api/setups/records", { cache: "no-store" }).then((r) => r.json()).then((j) => { RV.famRecord = new Map((j.families || []).map((x) => [x.family, x])); setupRank = new Map((j.setups || []).map((x) => [String(x.key).toLowerCase(), x])); if (isBacktest()) RV.paintList(); else RV.paintDetail(); }).catch(() => { RV.famRecord = null; }); }
    return !RV.famRecord || !RV.famRecord.size || RV.famRecord.has(shortSetup(f.setup));
  }
  // 2026-11-08, device round 4: an empty Forward, Live or Backtest list says why it is empty and what fills it, centred in
  // its frame on a phone and a tablet, in the trade's place from 1280 (the list keeps the title only)
  RV.listEmpty = false; RV.lastEmptyKey = "";
  const filtersOn = () => !!($("reviewSearch").value.trim() || $("reviewWhen").value || ["reviewKz", "reviewTf", "reviewSetup", "reviewResult", "reviewYear", "reviewCoin", "reviewSide", "reviewDays", "reviewStyle"].some((id) => $(id).value));
  // every empty state of Reviews, Backtest, Forward and Live, written once (ui-kit.js emptyState draws it). The screen shows
  // one: in the trade's place while no trade is open (the list then holds none), in the list while a trade is open
  const EMPTY = {
    failed: { icon: "alert", title: "The trades did not load", text: "The server gave no answer. Nothing is lost, the trades are kept on this computer.", action: { label: "Try again", attr: "data-review-reload" } },
    forward: { icon: "pulse", title: "No forward trade yet", text: "Each trade the detector closes live shows here. The detector starts with the play button at the top." },
    live: { icon: "live", title: "No live trade now", text: "The trades the detector is forming or holding show here while it runs." },
    backtest: { icon: "backtest", title: "No backtest trade yet", text: "The backtest's trades come here in one import." },
    found: { icon: "backtest", title: "No found position yet", text: "The positions the system finds from your setups show here." },
    reviews: { icon: "review", title: "No trade of yours yet", text: "A trade you start with New shows here with its review." },
    bin: { icon: "trash", title: "No deleted trade", text: "A trade you delete shows here." },
    filtered: { icon: "filter", title: "No trade matches these filters", text: "Clearing the filters shows every trade of the list.", action: { label: "Clear the filters", attr: "data-review-clear-all" } },
    matched: { icon: "filter", title: "No trade matches this view", text: "All, at the top of the list, shows every trade." },
    closed: { icon: "list", title: "No trade open", text: "A trade picked in the list opens here with its chart." },
    closedReviews: { icon: "list", title: "No trade open", text: "A trade picked in the list opens here with its chart. New starts a trade of your own." },
    flags: { icon: "check", title: "No flags", text: "A flag shows here when Claude finds the system reading a trade wrong." },
    flagsFiltered: { icon: "filter", title: "No flag matches these filters", text: "All, Every check and Every coin show every flag." },
  };
  // which empty state the list stands in now: "" while it has rows or its trades are still loading
  function emptyKey() {
    if (!RV.listEmpty) return "";
    if (isBacktest() ? RV.failedBacktest : RV.failedReviews) return "failed"; // never "no trade yet" of a list that was not read
    if (isBacktest()) return !RV.backtestTrades ? "" : filtersOn() ? "filtered" : filter.kind || "found";
    if (!RV.trades) return "";
    if (filter.source === "bin") return "bin";
    if (!RV.trades.some((t) => !t.deletedAt)) return "reviews";
    const own = !!($("reviewSearch").value.trim() || $("reviewWhen").value || $("reviewKz").value || $("reviewTf").value); // the filters the Reviews list reads
    return own ? "filtered" : "matched";
  }
  const emptyHere = (key) => emptyState(EMPTY[key]);
  // the style label of a trade with a result, from how long it was held (engine/holding-style.js). A filter of Backtest and
  // Forward, and a word beside the result
  const styleOf = (f) => (f && f.result && Number.isFinite(f.result.R) ? NexusHoldingStyle.of(f.orderAt, f.result.at) : null);
  function filteredBacktestTrades(anyResult, anyDate) {
    const q = $("reviewSearch").value.trim().toLowerCase(), kz = $("reviewKz").value, tf = $("reviewTf").value, st = filter.backtest, su = $("reviewSetup").value;
    const rng = anyDate ? null : whenRange(), res = anyResult ? "" : $("reviewResult").value, yr = $("reviewYear").value, coin = $("reviewCoin").value, side = $("reviewSide").value, days = $("reviewDays").value, sty = filter.kind === "live" ? "" : $("reviewStyle").value;
    // the live list holds exactly the rows Live's table shows (the same fold: a family's variants once, one reading a take)
    const liveShown = filter.kind === "live" && typeof LiveView !== "undefined" && LiveView.fold
      ? new Set(LiveView.fold((RV.backtestTrades || []).filter((f) => f.source === "live" && !(f.result && Number.isFinite(f.result.R)) && f.live && f.live.state !== "closed" && f.live.state !== "expired" && knownFamily(f)), (f) => { const r = rankOf(f); return r ? r.rank : 1e9; }).map((f) => f.id))
      : null;
    const sysNow = window.SystemPath ? SystemPath.system() : null; // the system on screen: its own trades, never another's
    const list = (RV.backtestTrades || []).filter((f) => {
      if (sysNow && f.system && f.system !== sysNow) return false;
      // the rail decides the list: the forward test is the detector's closed trades (won or lost), the backtest the found ones
      // the live list: the detector's trades still open (forming, waiting for entry, in the trade), the Live page's rows
      if (filter.kind === "live" && !(f.source === "live" && !(f.result && Number.isFinite(f.result.R)) && f.live && f.live.state !== "closed" && f.live.state !== "expired" && knownFamily(f))) return false; // an ended setup is no trade
      // a forward trade of a setup the detector no longer runs is history (its review stays in Reviews)., the trader:
      // "it's been 2 days now, I didn't see any trade enter ... they're gone": 43 trades of two days left the list with their
      // setups and nothing said so. Forward offers them, each marked, when the trader asks.
      if (f.archived && !(showLeft && filter.kind === "forward")) return false;
      if (filter.kind === "forward" ? f.source !== "live" || !(f.result && Number.isFinite(f.result.R)) : filter.kind === "backtest" ? f.source !== "backtest" || !f.entry : false) return false; // the backtest: the program's trades
      // Live is what the detector sees now (forming, an order standing, a trade running); the other states are the trader's
      if (st === "live") { if (!(f.source === "live" && f.live && f.live.state !== "closed")) return false; }
      else if (st && f.status !== st) return false;
      if (su && f.setup !== su) return false;
      if (res && st !== "live" && resultOf(f) !== res) return false; // a live row has no result yet: the Live view shows them all
      if (yr && yearOf(f.orderAt) !== yr) return false;
      if (rng && !(f.orderAt >= rng[0] && f.orderAt < rng[1])) return false;
      if (coin && f.coin !== coin) return false;
      if (side && f.side !== +side) return false;
      if (days && (days === "weekend") !== weekendOf(f.orderAt)) return false;
      if (sty && styleOf(f) !== sty) return false;
      if (filter.kind === "live" && liveShown && !liveShown.has(f.id)) return false; // the rows Live's table shows, no more
      if (kz && (kz === "none" ? !/^Out/.test(f.kz) : KZ_NAMES[f.kz] !== kz)) return false;
      if (tf && f.tf !== tf) return false;
      if (q && ![f.coin, f.setup, KZ_NAMES[f.kz], ...(f.facts || []).map((x) => x.text)].join(" ").toLowerCase().includes(q)) return false;
      return true;
    });
    const so = $("reviewSort").value, R = (f) => (f.result ? f.result.R : -Infinity);
    // in the system's lists one trade is one row: the variants of a family that saw the same entry fold into the first
    const seen = new Set(), one = !filter.kind ? list : list.filter((f) => { const k = `${shortSetup(f.setup)}|${f.coin}|${f.side}|${f.orderAt}|${f.entry}`; if (seen.has(k)) return false; seen.add(k); return true; });
    return so === "old" ? one.sort((a, b) => a.orderAt - b.orderAt) : so === "r" ? one.sort((a, b) => R(b) - R(a) || b.orderAt - a.orderAt) : one.sort((a, b) => b.orderAt - a.orderAt);
  }
  // the list in pages (2,500 rows painted at once took two seconds a keystroke)
  const FOUND_STATE = { taken: '<span class="review-state done">In review</span>' }; // no mine or not mine
  const LIVE_SAY = { forming: "Setting up", entry: "Entry", active: "Running", closed: "Closed" };
  const livePill = (f) => (f.live && f.live.state ? `<span class="review-state${f.live.state === "entry" ? " done" : ""}" data-live="${esc(f.live.state)}">${LIVE_SAY[f.live.state]}</span>` : "");
  // the trader: "make sure all skeletons apply to what the page layout has": the count line and its record line in grey
  const SKEL_COUNT = '<span class="skel-bar skel-in" style="width:70px"></span>', SKEL_SUM = '<span class="skel-bar skel-in" style="width:180px"></span>';
  function paintBacktestList() {
    if (!RV.backtestTrades) { $("reviewItems").innerHTML = Array.from({ length: 7 }, () => '<li class="review-skel" aria-hidden="true"><span class="skel-bar" style="width:55%"></span><span class="skel-bar" style="width:85%"></span><span class="skel-bar" style="width:40%"></span></li>').join(""); $("reviewCount").innerHTML = SKEL_COUNT; $("reviewCountSum").innerHTML = SKEL_SUM; $("reviewCountSum").hidden = !filter.kind; return; } // a skeleton, no words before the data
    const list = filteredBacktestTrades(), fresh = RV.backtestTrades.filter((f) => f.status === "new").length;
    // what these filters did with every result counted (the trader filters the losers out to review, the numbers keep them in)
    const done = filteredBacktestTrades(true).filter((f) => f.result), won = done.filter((f) => f.result.R > 0).length, sum = done.reduce((a, f) => a + f.result.R, 0);
    const sign = (x, d) => `${x >= 0 ? "+" : ""}${x.toFixed(d)}R`;
    const pool = filter.kind ? filteredBacktestTrades(true).length + 0 : RV.backtestTrades.length;
    $("reviewCount").innerHTML = ICN("list") + esc(filter.kind ? (list.length === pool ? `${list.length} trade${list.length === 1 ? "" : "s"}` : `${list.length} of ${pool} trades`) : `${list.length} of ${pool} found, ${fresh} new`) + (filter.kind && done.length ? `<button type="button" class="info-i" data-tip="Every ended trade under these filters counts here, whatever the result filter shows: the share won, the average R a trade and the total R." aria-label="Every ended trade under these filters counts here, whatever the result filter shows: the share won, the average R a trade and the total R."><svg class="ic" aria-hidden="true" focusable="false"><use href="#i-info"/></svg></button>` : "");
    // short, the numbers of every ended trade under these filters (whatever the result filter shows)
    // the numbers of every ended trade under these filters, each with its icon, the R in its colour
    const tone = (x) => (x > 0 ? "pos" : x < 0 ? "neg" : "");
    $("reviewCountSum").innerHTML = !done.length ? (filter.kind ? "<span>0 closed</span>" : "") : filter.kind ? `<span>${Math.round((100 * won) / done.length)}% won</span><span class="sep"> · </span><span class="${tone(sum)}">${ICN("pulse")}${sign(sum / done.length, 2)} a trade</span><span class="sep"> · </span><span class="${tone(sum)}">${ICN("stats")}${sign(sum, 0)}</span>` : esc(`With these filters: ${done.length} trades ended, ${won} won (${Math.round((100 * won) / done.length)}%), ${sign(sum / done.length, 2)} a trade, ${sign(sum, 0)} in all`);
    // the record line stays where its skeleton stood, and says so when nothing has closed (nothing moves when the data comes)
    $("reviewCountSum").hidden = !done.length && !filter.kind;
    // the forward trades of the setups that left, counted and one click away
    // the trader: "I don't want to keep stuff that is coming from the past ... It doesn't have to be here": the trades of
    // setups that left stay in the file (Statistics' place), Forward shows the setups that run
    const left = 0;
    $("reviewLeft").hidden = !left;
    $("reviewLeft").innerHTML = left ? `<button type="button" class="review-link" id="reviewLeftBtn" aria-pressed="${showLeft}">${showLeft ? `Hide the ${left} trade${left === 1 ? "" : "s"} of setups that left` : `Show the ${left} trade${left === 1 ? "" : "s"} of setups that left`}</button>` : "";
    paintWhen(filteredBacktestTrades(true, true).map((f) => f.orderAt));
    // the trader: "there's no separation between the forming and the entered": Live's list in two sections, In trade first
    const inTrade = (f) => !!f.live && (f.live.state === "active" || f.live.state === "entry");
    if (filter.kind === "live") list.sort((a, b) => inTrade(b) - inTrade(a));
    // the trader, 2026-10-24: "when did it start? that's how you know where to set it, it doesn't matter if it closed after a
    // week": every list reads a trade by the day it entered
    // the trader, 2026-10-24: "opening a forming trade doesn't select it in the sidebar anymore and scroll to it": a reading
    // folded under its take's best reading (one row a take) has no row of its own; the row it is folded under is the
    // current one, selected and scrolled to
    const curF = RV.curBacktestTrade ? backtestTradeById(RV.curBacktestTrade) : null, takeOf = (f) => `${f.coin}|${f.touchAt || f.orderAt}|${f.entry > 0 ? "in" : "forming"}`;
    const curRow = !curF || list.some((f) => f.id === RV.curBacktestTrade) ? RV.curBacktestTrade : (list.find((f) => takeOf(f) === takeOf(curF)) || {}).id || RV.curBacktestTrade;
    if (RV.pageFor && RV.pageFor === RV.curBacktestTrade && curRow !== RV.curBacktestTrade) RV.pageFor = curRow;
    const pg = pageOf(list, (f) => f.id);
    $("reviewItems").innerHTML = (filter.kind === "live" ? RV.withStages : RV.withDays)(pg.rows, (f) => f.orderAt, (f) => (f.result && Number.isFinite(f.result.R) ? f.result.R : null), (f) => `<li><button type="button" data-backtest-id="${esc(f.id)}" aria-current="${f.id === curRow}">` +
      `<span class="row1"><strong>${esc(f.coin)}</strong><span class="side ${f.side === 1 ? "buy" : "sell"}">${f.side === 1 ? "Buy" : "Sell"}</span><span class="tf">${esc(f.tf)}</span>${filter.kind && f.status === "taken" ? `<span class="review-inrev-dot" data-tip="In review" aria-label="In review">${ICN("review")}</span>` : ""}${f.result ? `<span class="res ${f.result.R > 0 ? "win" : "loss"}">${rText(f.result.R)}</span>` : ""}</span>` +
      `<span class="row2">${rankHtml(f)}<span class="nm"${filter.kind ? ` title="${esc(f.setup)}"` : ""}>${esc(filter.kind ? shortSetup(f.setup) : f.setup)}</span></span>` +
      `<span class="row3"><span>${esc(berlin.format(new Date(f.orderAt)))}</span>${setupTag(f)}${filter.kind ? "" : `${f.adjusted ? '<span class="review-state" data-tip="A loser as found: shown with the stop that would have held, in hindsight">Adjusted stop</span>' : ""}${livePill(f)}${f.busy ? `<span class="review-state" data-live="busy" data-tip="Another trade of this coin is open: ${esc(f.busy.setup)}. Your call.">Busy coin</span>` : ""}${FOUND_STATE[f.status] || ""}`}${f.archived ? '<span class="review-state" data-live="left" data-tip="Its setup left the detector when the backtest was used: kept as history, out of the records">Setup left</span>' : ""}</span></button></li>`) +
      pg.pager;
    RV.listEmpty = !pg.rows.length;
    if (RV.listEmpty) $("reviewItems").innerHTML = `<li class="review-list-empty">${emptyHere(emptyKey())}</li>`;
    if (emptyKey() === "failed") { $("reviewCount").textContent = "Not loaded"; $("reviewCountSum").hidden = true; } // never "0 trades" of a list that was not read
    // the forward test and the backtest open on their first trade, so the chart beside the list is always one of them
    // an address that waits for its trade (pendingRoute, pendingBacktestRoute, or a trade page in the address bar) wins over the first trade
    const waiting = () => RV.pendingRoute || RV.pendingBacktestRoute || /^\/(live|forward|backtest)\/trade\/./.test(SystemPath.path());
    // the trader: "it always opens with a chart open, even though I didn't select a position": no list opens a trade by
    // itself any more; the chart shows once a trade is picked
    if (false && filter.kind && !RV.curBacktestTrade && RV.active && list.length && !RV.pendingRoute && !RV.pendingBacktestRoute && !autoOpen) {
      autoOpen = true;
      setTimeout(() => { autoOpen = false; if (filter.kind && !RV.curBacktestTrade && RV.active && !waiting() && backtestTradeById(list[0].id)) { selectBacktestTrade(list[0].id); if (typeof writeHash === "function") writeHash("replace"); } }, 0);
    }
  }
  let autoOpen = false;
  // the backtest trade on the chart: its position, fixed (nothing is moved, read or saved)
  // a closed trade (Forward, Backtest) opens at its entry, as every review does; a trade still open (Live: waiting for
  // entry, in the trade) opens at the present, where price is now; a forming one at its take
  // the trader: "the drawing is just floating out there ... drawings has to be accurate on the correct candles no matter the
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
    const miss = []; backtestChart(f, miss); if (!miss.length) return Promise.resolve();
    return exactRead(miss).then(() => {
      if (typeof ChartView === "undefined" || !ChartView.review || ChartView.review.t.id !== f.id || !RV.active) return;
      const now = backtestTradeById(f.id) || f, again = []; const t = backtestChart(now, again);
      if (!again.length && ChartView.setReviewDrawings) ChartView.setReviewDrawings(f.id, t.drawings || []);
    });
  }
  const backtestChart = (f, miss) => {
    if (!miss) { const m = []; const out = backtestChart(f, m); if (m.length) setTimeout(() => exactReady(f), 0); return out; }
    const M5 = 300000, ex = (t, span, p) => exactOf(f.coin, t, span, p, miss);
    const closedAt = f.result && Number.isFinite(f.result.at) ? f.result.at : null, open = !closedAt && f.live && (f.live.state === "active" || f.live.state === "entry");
    const now = Date.now(), end = closedAt ? closedAt + 2 * 3600000 : open ? now : f.orderAt + 6 * 3600000;
    // a forming trade shows where it stands: at the present, the level it took as a line and, for a reversal, the position
    // if the turn closed now (its plan, grey: no order stands yet)
    const pl = f.live && (f.live.state === "forming" || f.live.state === "near") && f.plan ? f.plan : null; // a near row draws its level too
    if (pl) {
      const ms = CandleClient.TF_MS[f.tf] || 300000, at = now - (now % ms), level = Number.isFinite(pl.level) && typeof DrawTools !== "undefined" ? [{ id: "plan-level", tool: "horzray", points: [{ t: ex(f.touchAt || f.orderAt, M5, pl.level), p: pl.level }], style: Object.assign({}, DrawTools.DEFAULTS.horzray, { color: "#787b86", width: 1, dash: 2, text: "Level taken", textColor: "#787b86" }), locked: true }] : [];
      // the closes it waits for, as dashed lines in the accent: a 5m (or 15m) candle that closes past one is the entry
      const w = f.side === 1 ? "above" : "below", need = typeof DrawTools === "undefined" ? [] : [pl.need5 > 0 ? ["need5", "5m"] : ["need15", "15m"]].filter(([k]) => pl[k] > 0).map(([k, tf]) => ({ id: "plan-" + k, tool: "horzray", points: [{ t: ex(pl[k + "At"] || f.touchAt || f.orderAt, k === "need15" && pl[k + "At"] ? 3 * M5 : M5, pl[k]), p: pl[k] }], style: Object.assign({}, DrawTools.DEFAULTS.horzray, { color: "#2962ff", width: 1, dash: 2, text: `Entry: a ${tf} close ${w}`, textColor: "#2962ff" }), locked: true }));
      // the trader: "none of them is showing the position drawn": the expected position drawn as a position (Plan only, no order)
      const exp = pl.expected && pl.entry > 0 && pl.stop > 0 && pl.target > 0;
      // the trader: "the position has to be always 1 candle after the current one"., the trader: "drawings has to be
      // accurate on the correct candles no matter the timeframe": it starts at the next close of the trade's own timeframe (the
      // moment it would enter), the same minute on every chart (on 1H inside the hour's candle, on 1m five candles ahead); it was
      // one candle of the chart shown ahead, another minute on each timeframe
      const vtf = typeof ChartView !== "undefined" && ChartView.review && ChartView.review.t.id === f.id && ChartView.view ? ChartView.view.tf : f.tf;
      return { id: f.id, coin: f.coin, tf: vtf, side: f.side, entryTime: exp ? now - (now % ms) + ms : at, entry: exp ? pl.entry : undefined, stop: exp ? pl.stop : undefined, target: exp ? pl.target : undefined, rules: true, fixed: true, submitted: false, off: !exp, drawings: level.concat(need), end: now, openAt: now, exitTime: null, plan: true, uses: f.uses };
    }
    // the trader: "clearly know how long did the trade took to form and entered ... in the chart itself": a grey band from
    // the level taken to the entry, between the level and the entry price, labelled with the time it took
    const sms = setupMs(f), lvl = (((f.facts || [])[0] || {}).text || "").match(/\(([\d.]+)\)/), lp = lvl ? +lvl[1] : f.stop;
    // the trader: "the style of the forming is really confusing": no box, a dashed line at the level taken, from its minute to
    // the entry's minute, bounded at both ends (never extended), with the time it took
    const band = sms != null && sms > 0 && typeof DrawTools !== "undefined" && lp > 0 ? [{ id: "setup-span", tool: "path", locked: true, points: [{ t: ex(f.touchAt, M5, lp), p: lp }, { t: f.orderAt, p: lp }], style: Object.assign({}, DrawTools.DEFAULTS.path, { color: "#787b86", width: 1, dash: 2, text: `Level taken ${clockOf(f.touchAt, sms)}, entry ${span(sms)} later`, textColor: "#5b6474", fontSize: 11, bracket: true }) }] : [];
    return { id: f.id, coin: f.coin, tf: f.tf, side: f.side, entryTime: f.orderAt, entry: f.entry, stop: f.stop, target: f.target, rules: true, fixed: true, submitted: false, off: !(f.entry > 0), drawings: band, end, openAt: open ? now : undefined, exitTime: null, uses: f.uses };
  }; // a forming row without a plan has no position yet: the chart opens at its moment without one
  // the trader: "I need forming trades to form way before ... I should have time to review": how long a forward trade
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
    return `<span class="review-setup-t" data-tip="${esc(tip)}" aria-label="${esc(tip)}">Set up ${span(ms)}</span>`;
  }
  // the trader: "Shown 92 minutes after its entry ... don't know how to deal with that": one calm line that says what happened
  // with its entry price, the details on hover.
  function lateHtml(f) {
    const m = +f.shownLate, late = m >= 60 ? `${Math.floor(m / 60)}h ${String(m % 60).padStart(2, "0")}m` : `${m} min`, open = !(f.result && Number.isFinite(f.result.R));
    const tip = `The system was off or a check failed at ${berlin.format(new Date(f.orderAt))}, so this trade showed ${late} after its entry. Its numbers are the planned ones, from that moment.`;
    return `<p class="review-note review-late" data-tip="${esc(tip)}"><svg class="ic sm" aria-hidden="true" focusable="false"><use href="#i-clock"/></svg><span>Seen ${esc(late)} late${open ? `. Its entry was ${esc(String(+(+f.entry).toPrecision(6)))}` : ", the system was off at its entry"}.</span></p>`;
  }
  // narrower than 1280px: Back to the list shows the list again; picking a trade (or a new address) puts its page back
  document.addEventListener("click", (e) => {
    const review = document.querySelector("#reviewsTab .review"); if (!review) return;
    if (e.target.closest && e.target.closest("#reviewBack")) { review.classList.add("review-list-open"); scrollTo(0, 0); return; }
    if (e.target.closest && e.target.closest("#reviewItems li button")) review.classList.remove("review-list-open");
  });
  addEventListener("popstate", () => { const review = document.querySelector("#reviewsTab .review"); if (review) review.classList.remove("review-list-open"); });
  function leadHtml(f) {
    if (!(f.entry > 0)) return "";
    const ms = setupMs(f);
    if (ms == null) return String(f.id).startsWith("live|") && !f.touchAt ? `<p class="review-outcome review-lead"><span class="k">No setting up time: this setup reads a 5m structure break, it shows at its order</span></p>` : "";
    const seen = String(f.id).startsWith("live|") && Number.isFinite(f.formingSince) && f.formingSince <= f.orderAt ? ` Live showed it from ${esc(RV.hhmm.format(new Date(f.formingSince)))}.` : "";
    // the trade's timeline in three steps, the time between them said: the level taken, set up, entered, in trade, closed
    const at = f.result && Number.isFinite(f.result.at) ? f.result.at : null, held = (at || Date.now()) - f.orderAt, all = Math.max(ms, held);
    const step = (w, t, on) => `<li class="${on ? "on" : ""}"><span class="review-tl-w">${w}</span><span class="review-tl-t mono">${t}</span></li>`;
    const gap = (w) => `<li class="review-tl-gap" aria-hidden="true"><span>${w}</span></li>`;
    return `<ol class="review-timeline" aria-label="${esc(`Set up in ${span(ms, true)}, ${at ? `in the trade ${span(held, true)}` : `in the trade for ${span(held, true)} so far`}`)}">${step("Level taken", esc(clockOf(f.touchAt, all)), true)}${gap(`Set up ${span(ms)}`)}${step("Entered", esc(clockOf(f.orderAt, all)), true)}${gap(`${at ? "" : "so far "}${span(held)}`)}${step(at ? (f.result.R > 0 ? "Won" : "Lost") : "Running", at ? esc(clockOf(at, all)) : "now", !!at)}</ol>${seen ? `<p class="review-outcome review-lead"><span class="k">${seen.trim()}</span></p>` : ""}`;
  }
  // the other setups waiting on the same take (one coin, one level at one moment). Live shows the take once, by the setup
  // with the better record; here they are named. A reversal and a break of one level read opposite sides until the turn closes.
  function sameTakeHtml(f) {
    if (!f.touchAt || !String(f.id).startsWith("live|")) return "";
    const fam = (x) => String(x.setup || "").replace(/ \(forming\)$/, "").split(", ")[0], mine = fam(f);
    const seen = new Set([mine]), others = (RV.backtestTrades || []).filter((x) => x.id !== f.id && x.coin === f.coin && x.touchAt === f.touchAt && String(x.id).startsWith("live|") && !(x.live && x.live.state === "expired") && !seen.has(fam(x)) && seen.add(fam(x)));
    if (!others.length) return "";
    // the trader: "looks awful ... make sure we no longer have layout bugs like that anywhere in the sidebar": the chip and the
    // side on one line, the family's name under them on its own (it wrapped beside the chip), the chip as the lists show it
    const rank = (x) => { const r = RV.famRecord && RV.famRecord.get ? RV.famRecord.get(fam(x)) : null; return r && r.rank ? `<span class="review-rank" data-tip="${recordTip(r)}">#${r.rank} · ${Math.round(100 * r.backtest.win)}%</span>` : ""; };
    const li = others.map((x) => `<li><div class="review-take-head">${rank(x)}<span class="side ${x.side === 1 ? "buy" : "sell"}">${x.side === 1 ? "Long" : "Short"}</span></div><div class="review-take-name">${esc(fam(x))}</div></li>`).join("");
    return `<section class="review-sec review-same-take"><h4 class="review-sec-h">Other setups on this take</h4><ul>${li}</ul><p class="k">A reversal and a break of the same level read opposite sides until the turn closes. The one whose turn closes is the trade.</p></section>`;
  }
  // the trader: "I want to see what we are waiting for inside the trade": the step the setup is at and the next thing it
  // needs, with its price (a 5m or 15m candle closing past the last swing point the trade's way, tools/detect-live.js need5)
  // the trader: "this is a human reading ... The text in the sidebar has to be minimum ... The chart is the important
  // part": the live trade's ticket is one line (what to wait for) and its numbers. No setup codes, no condition lists.
  // the account on the trade's page: in it, or next, in one line (the names of Live's panel)
  function bookNote(f) {
    const b = f.book; if (!b || !String(f.id).startsWith("live|")) return "";
    if (b.book === true) return `<p class="review-note">In the account at ${b.risk}% risk.</p>`;
    if (b.book === "next") return `<p class="review-note">Next: in the account once it enters, at ${b.risk}% risk.</p>`;
    return "";
  }
  function ticketHtml(f) {
    const st = f.live && f.live.state; if (!["near", "forming", "entry", "active"].includes(st)) return "";
    const up = f.side === 1, pl = f.plan || {}, w = up ? "above" : "below", buy = up ? "Buy" : "Sell", away = up ? "below" : "above";
    const tf = pl.need5 > 0 ? "5m" : "15m", trig = pl.need5 > 0 ? pl.need5 : pl.need15;
    const pos = (e, s, t) => `<div class="review-nums review-ticket-nums">${RV.numsHtml({ entry: e, stop: s, target: t })}</div>`;
    const bare = (s) => String(s || "").replace(/^[A-Z]+\d+:\s*/, "").replace(/, no day trade$/, "").replace(/more than 3 percent/, "over 3 percent");
    let head, line = "", nums = "";
    // why, in one sentence: the setup's picture says what it reads (the first sentence of its words)
    if (!setupDefs) loadSetupDefs();
    const fam = shortSetup(f.setup), kk = String(pl.key || "").toLowerCase(), defs = setupDefs ? [...setupDefs.values()] : [];
    const def = (setupDefs && setupDefs.get(String(f.setup || "").replace(/ \(forming\)$/, ""))) || defs.find((x) => kk && String(x.key).toLowerCase() === kk) || defs.find((x) => x.family === fam);
    const why = def && def.what ? String(def.what).split(/(?<=\.)\s/)[0] : "";
    // how sure: the record of the setup it trades by (its backtest, its forward test when it has one), else its family's
    const k = String((st === "forming" || st === "near" ? pl.key : keyOfTrade(f)) || "").toLowerCase(), s = setupRank && k && setupRank.get(k), fr = rankOf(f), rec = (s || fr || {}).backtest, fw = (s || fr || {}).forward;
    const sure = rec && rec.n ? `Backtest: ${Math.round(100 * (rec.win || 0))}% of ${rec.n} trades won${fw && fw.n ? `. Forward: ${fw.won} of ${fw.n}` : ""}.` : "";
    if (st === "near") head = `Near ${pl.level > 0 ? esc(price(pl.level)) : "the level"}. Nothing to do yet.`;
    else if (st === "forming") {
      head = trig > 0 ? `${buy} on a ${tf} close ${w} <b>${esc(price(trig))}</b>` : `Waiting for a ${tf} swing point to close past`;
      if (pl.expected && pl.entry > 0) { nums = pos(pl.entry, pl.stop, pl.target); line = pl.wide ? `No trade while its stop is over 3 percent away (drawn on the chart).` : `Off if price goes ${away} ${esc(price(pl.stop))} first.`; }
      else line = pl.noPos ? `No position: ${esc(bare(pl.noPos))}.` : "No position yet.";
    } else if (st === "entry") { head = `Limit ${buy.toLowerCase()} at <b>${esc(price(f.entry))}</b>`; line = "Off if the target or the window comes first."; nums = pos(f.entry, f.stop, f.target); }
    else { head = `In the trade since ${esc(RV.hhmm.format(new Date(f.live.since || f.orderAt)))}`; nums = pos(f.entry, f.stop, f.target); }
    // a trigger that followed a newer swing point says so, with the position that moved with it
    const moved = st === "forming" && pl.triggerFrom > 0 && trig > 0 ? `The swing point it waits for moved from ${esc(price(pl.triggerFrom))} to ${esc(price(trig))}${pl.movedAt ? ` at ${esc(RV.hhmm.format(new Date(pl.movedAt)))}` : ""}. The position moved with it.` : "";
    const small = [why && st !== "active" ? `Why: ${esc(why)}` : "", sure, line, moved].filter(Boolean);
    return `<section class="review-ticket review-ticket-${st}" aria-label="What to do"><p class="review-ticket-h">${head}</p>${nums}${small.map((x) => `<p class="k">${x}</p>`).join("")}</section>`;
  }
  document.addEventListener("click", (e) => { if (e.target.closest && e.target.closest("#reviewLeftBtn")) { showLeft = !showLeft; RV.page = 0; paintBacktestList(); } });
  const backtestHandlers = {
    moments: () => { const f = backtestTradeById(RV.curBacktestTrade); return f ? [{ label: "The order", time: f.orderAt, current: true }].concat((f.facts || []).filter((x) => x.t !== f.orderAt).map((x) => ({ label: x.text, time: x.t }))) : []; },
    note(s) { RV.hint(s); },
    state: () => ({ locked: true, submitted: false }),
    drawings() {}, position() {}, positionOff() {}, ready() {}, candles() {},
    keeps: false, // what he draws here is not kept, so it has no link (chart-view.js)
  };
  // a lean row (a backtest trade listed without its facts and study) is read whole once, when it is opened
  async function wholeBacktestTrade(id) {
    const f = backtestTradeById(id); if (!f || !f.lean) return f;
    try {
      const g = (await api("GET", "/api/backtest/trades/one?id=" + encodeURIComponent(id))).trade;
      if (g) { const i = RV.backtestTrades.indexOf(f); const full = Object.assign({}, f, g); delete full.lean; if (i >= 0) RV.backtestTrades[i] = full; return full; }
    } catch (e) { /* the row as listed */ }
    return f;
  }
  async function selectBacktestTrade(id) {
    let f = backtestTradeById(id); if (!f) return;
    RV.pageFor = id; // the pick and its address at once; a lean row's whole record follows (its facts, its study)
    RV.curBacktestTrade = id;
    if (f.lean) { RV.paintList(); f = await wholeBacktestTrade(id); if (!f || RV.curBacktestTrade !== id) return; }
    RV.paintList(); RV.paintDetail();
    const det = $("reviewDetail"); if (det) det.scrollTop = 0;
    RV.followCur = true; RV.showCur();
    if (RV.active) ChartView.openTrade(backtestChart(f), backtestHandlers);
  }
  // the setups the detector runs (setups.json), read once: a setup's own words for its trades
  let setupDefs = null, setupDefsAsked = false;
  function loadSetupDefs() {
    if (setupDefsAsked) return; setupDefsAsked = true;
    fetch("/api/backtest/setups", { cache: "no-store" }).then((r) => r.json()).then((j) => { setupDefs = new Map((j.setups || []).map((x) => [x.name, x])); if (isBacktest() && RV.curBacktestTrade) RV.paintDetail(); }).catch(() => { setupDefs = new Map(); });
  }
  function backtestHtml(f) {
    const pos = { entry: f.entry, stop: f.stop, target: f.target };
    // the shared line list (the redo's), each minute a link that moves the replay there
    const liveNow = !!(f.live && ["near", "forming", "entry", "active"].includes(f.live.state));
    const shortFact = (s) => (liveNow ? String(s).replace(/: \d+ variants? of this setup waits? .*$/, "") : s);
    const facts = (f.facts || []).filter((x) => !!x.text).map((x) => ({ ...x, text: shortFact(x.text) })).map((x) => `<li><span class="clock"><button type="button" class="review-link" data-backtest-at="${x.t}">${esc(RV.hhmm.format(new Date(x.t)))}</button></span><span>${esc(x.text)}</span></li>`).join("");
    // the trader: "a button that says add to review ... it doesn't remove it from the list, it just adds it to review". A
    // forward loss is there by itself. Nothing opens: the trade stays here, a link goes to its review.
    const acts = f.live && f.live.state === "expired" ? "" : f.live && f.live.state === "forming"
      ? ""
      : f.status === "taken" && f.tradeId
        ? `<span class="review-rev-pair"><button type="button" class="btn sm review-rev-btn in" id="reviewBacktestOpen" data-tip="Open its review">${ICN("check")}<span class="review-inrev-k">In review</span></button><button type="button" class="icon-btn sm" id="reviewBacktestUntake" aria-label="Remove from review" data-tip="Remove from review. The trade stays here">${ICN("x")}</button></span>`
        : `<button type="button" class="btn sm review-rev-btn" id="reviewBacktestTake" data-tip="A copy goes to Reviews, the trade stays here">${ICN("plus")}Add to review</button>`;
    return `<header class="review-top review-top-backtest"><div class="review-id"><h3><span class="coin">${esc(f.coin)}</span><span class="side ${f.side === 1 ? "buy" : "sell"}">${f.side === 1 ? "Buy" : "Sell"}</span><span class="tf">${esc(f.tf)}</span></h3>${acts}</div>
        <p class="review-sub">${esc(berlin.format(new Date(f.orderAt)))}, ${esc(KZ_NAMES[f.kz] || f.kz)}, ${filter.kind === "live" ? "live" : String(f.id).startsWith("live|") ? "forward test" : "backtest"}</p>${f.live && ["near", "forming", "entry", "active"].includes(f.live.state) ? (rankOf(f) ? `<p class="review-note review-place">Family #${rankOf(f).rank} of ${RV.famRecord.size}</p>` : "") : placeHtml(f)}${bookNote(f)}${f.shownLate ? lateHtml(f) : ""}</header>
      <p class="review-story">${esc(filter.kind ? shortSetup(f.setup) : f.setup)}</p>
      ${f.live && f.live.state === "expired" ? `<p class="review-outcome">${f.live.why ? `<span class="review-res">No trade</span><span class="k"> ${esc(String(f.live.why).replace(/: no trade$/, ""))}</span>` : (() => { const w = window.NexusKillzones && NexusKillzones.day ? NexusKillzones.day(Date.now()).find((x) => x.sess === f.kz) : null, on = !!w && w.status === "active"; return on ? `<span class="review-res">No trade</span><span class="k"> the turn closed, but not with the setup's conditions: by its rules there is no trade</span>` : `<span class="review-res">Window ended${f.live.expiredAt ? ` at ${esc(RV.hhmm.format(new Date(f.live.expiredAt)))}` : ""}</span><span class="k"> the turn did not close inside the window: by the setup's rules there is no trade</span>`; })()}</p>` : ""}
      ${ticketHtml(f)}
      ${f.live && ["near", "forming", "entry", "active"].includes(f.live.state) ? "" : false ? `<p class="review-outcome"><span class="review-res">Forming since ${esc(RV.hhmm.format(new Date(f.live.since || f.orderAt)))}</span><span class="k"> ${f.plan && f.plan.entry > 0 ? "planned: the position if the turn closed now" : f.plan && f.plan.level > 0 ? `the level taken: ${esc(price(f.plan.level))}` : "no position yet, the confirmation has not closed"}</span></p>${f.plan && f.plan.entry > 0 ? `<div class="review-nums review-planned">${RV.numsHtml({ entry: f.plan.entry, stop: f.plan.stop, target: f.plan.target })}</div>` : ""}` : pos && pos.entry > 0 ? `<div class="review-nums">${RV.numsHtml(pos)}</div>` : ""}
      ${leadHtml(f)}${sameTakeHtml(f)}
      ${f.result ? `<p class="review-outcome"><span class="review-res ${RV.resultClass(f.result)}">${RV.resultText(f.result)}</span>${f.result.at ? `<span class="k"> ${esc(berlin.format(new Date(f.result.at)))}</span>` : ""}${styleOf(f) ? `<span class="k" id="reviewStyleOf" data-style="${styleOf(f)}">${esc(NexusHoldingStyle.name(styleOf(f)))}</span>` : ""}</p><p class="review-check" id="reviewCheck" role="status" aria-live="polite">${checkHtml(checks.get(f.id))}</p>` : ""}
      ${facts || f.study ? `<section class="review-sec"><h4 class="review-sec-h">What happened</h4>${facts ? `<ol class="review-redo-lines">${facts}</ol>` : ""}${f.study ? `<p class="k">${esc(f.study)}</p>` : ""}</section>` : ""}
      ${f.claude && f.claude.why ? `<section class="review-sec"><h4 class="review-sec-h">${f.adjusted ? "Claude's view of the order as found, before the stop was adjusted" : "Claude's view"}</h4><p class="review-story">${esc(f.claude.why)}</p>${f.claude.against && f.claude.against !== "none" ? `<p class="k">Against it: ${esc(f.claude.against)}</p>` : ""}</section>` : ""}
`;
  }
  // the trader: "review it, make sure it's accurate": a closed system trade is read again on the 1m candles by the server
  // (/api/backtest/trades/check, the setups' own rules: the first minute at the stop or the target, the stop when both, 36 hours at
  // most); the page says whether the record agrees, and what the candles say when it does not
  const checks = new Map();
  const EXIT = { stop: "the stop", target: "the target", time: "36 hours" };
  function checkHtml(c) {
    if (!c) return `<span class="k">${ICN("clock")}Checking on the 1m candles</span>`;
    if (!c.checked) return "";
    const when = c.at ? RV.hhmm.format(new Date(c.at)) : "";
    return c.agrees
      ? `<span class="ok">${ICN("check")}Checked on the 1m candles: ${EXIT[c.exit] || "still open"}${when ? ` at ${esc(when)}` : ""}, as recorded</span>`
      : `<span class="bad">${ICN("x")}The 1m candles say ${EXIT[c.exit] || "still open"}${when ? ` at ${esc(when)}` : ""}${Number.isFinite(c.R) ? ` (${rText(c.R)})` : ""}, the record says ${EXIT[c.recorded && c.recorded.exit] || "open"}</span>`;
  }
  async function paintCheck(f) {
    if (!f || !f.result || checks.has(f.id)) return;
    try { checks.set(f.id, await api("GET", "/api/backtest/trades/check?id=" + encodeURIComponent(f.id))); } catch (e) { checks.set(f.id, { checked: false }); }
    const el = $("reviewCheck"); if (el && RV.curBacktestTrade === f.id) el.innerHTML = checkHtml(checks.get(f.id));
  }
  async function backtestAction(path, body, done) {
    try { const d = await api("POST", path, body); const i = (RV.backtestTrades || []).findIndex((x) => x.id === d.trade.id); if (i >= 0) RV.backtestTrades[i] = d.trade; RV.paintList(); RV.paintDetail(); if (done) done(d); }
    catch (e) { RV.hint("Not saved: " + e.message); }
  }
  Object.assign(RV, {
    isBacktest, backtestTradeById, loadBacktestTrades, openEarly, fromQuery, dayName, bDay, whenRange, paintWhen, pageOf, ICN, recordWords,
    recordTip, knownFamily, filtersOn, emptyKey, emptyHere, filteredBacktestTrades, SKEL_COUNT, paintBacktestList, backtestChart, backtestHandlers,
    selectBacktestTrade, backtestHtml, paintCheck, backtestAction
  });
})(ReviewsParts);
