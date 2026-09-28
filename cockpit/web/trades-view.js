// The trade lists (Enter now, Open, History), the scan loop, the trade panel, the chart data and the TradingView actions.
// Where a trade stands comes from engine/trade-state.js, which list it belongs to from engine/journal-rules.js (phaseOf and
// onePerCoin), the order of Enter now from engine/ranking.js, what came after the exit from engine/after-exit.js. This file shows it.

// The scan runs when a 5m candle has just closed (a setup is confirmed by a closed candle, so nothing changes in between), then twice more
// within 15 seconds in case Kraken was a moment late with the new candle. Prices, touches and trade results are live through the socket.
const SCAN_DELAYS_MS = [1500, 6500, 14500];
const barsByCoinTf = {};          // `${coin}|${tf}` -> the scan's closed candles, shared with the settling code
const lastResults = new Map();    // coin -> last good scan result. A coin that fails one tick keeps its old result.
let liveTimer = null, liveBusy = false, nextTickAt = 0, lastCheckAt = 0, lastScanSig = "";
let liveView = "enter", detailRow = null, chartTf = "15m";
const PAGE = 50;
const VIEWS = ["enter", "open", "history"];
const viewState = { shown: PAGE, q: "", coin: "", exit: "", src: "", lesson: "" };
const sortByView = { enter: { id: "rank", dir: 1 }, open: { id: "time", dir: -1 }, history: { id: "time", dir: -1 } };
const MS5_UI = 300000;
window.__stats = { ticks: 0, keyChanges: 0, firstScanMs: null, lastTickMs: null };

// Set text or html only when it changed, so an unchanged tick touches no DOM.
const setText = (el, t) => { if (el.textContent !== t) el.textContent = t; };
const setHTML = (el, h) => { if (el._h !== h) { el.innerHTML = h; el._h = h; } };

// ---------------------------------------------------------------- detection log
// Every setup the Cockpit ever detects is kept here, so nothing disappears when Kraken's candle window slides.
const LOG_KEY = "nexusDetections", LOG_CAP = 600;
let detLog = {};
try { detLog = JSON.parse(localStorage.getItem(LOG_KEY) || "{}"); } catch (e) { detLog = {}; }
const SNAP_FIELDS = ["key", "coin", "tf", "execTf", "dir", "grade", "pattern", "styleId", "sess", "time", "entryTime", "entry", "stop", "target", "targetKind", "rewardR", "riskUsd", "positionSize", "riskPct", "outcome", "rMultiple", "dollarResult", "resolvedTime", "zone", "scenario", "confluences", "points", "sweptLabel", "prevCloseLoc", "setupId", "setupName", "checks", "group", "state", "move", "stopKind", "labels", "stopRationale", "targetRationale"];
function saveLog() {
  const keys = Object.keys(detLog);
  if (keys.length > LOG_CAP) keys.sort((a, b) => detLog[a].firstSeen - detLog[b].firstSeen).slice(0, keys.length - LOG_CAP).forEach((k) => delete detLog[k]);
  try { localStorage.setItem(LOG_KEY, JSON.stringify(detLog)); } catch (e) { /* storage full or blocked, the lists still work */ }
}
function logRows(rows) {
  let changed = false;
  for (const r of rows) {
    const cur = detLog[r.key];
    if (!cur) { const snap = {}; SNAP_FIELDS.forEach((f) => { if (r[f] !== undefined) snap[f] = r[f]; }); detLog[r.key] = { key: r.key, firstSeen: Date.now(), snap }; changed = true; continue; }
    if (cur.snap.entry !== r.entry || cur.snap.stop !== r.stop) window.__stats.keyChanges++;
  }
  if (changed) saveLog();
}
const logToRow = (d) => Object.assign({}, d.snap, { key: d.key, loggedAt: d.firstSeen });
const allScanned = () => [...scannedByKey.values()];

function berlinMidnight(now) {
  const [d, m, y] = berlinFmt(now, { day: "2-digit", month: "2-digit", year: "numeric" }).split("/").map(Number);
  return berlinInputToMs(`${y}-${String(m).padStart(2, "0")}-${String(d).padStart(2, "0")}T00:00`);
}

// ---------------------------------------------------------------- candles
// Three sources, from fastest to widest: the socket (the forming candle and the newest ones), the scan (the last days), and the
// server's candle store (/api/candles, every candle ever seen, asked only for the range a trade needs).
const livePrice = new Map();     // coin -> { price, time } the latest traded price from the socket
const liveCandles = new Map();   // "COIN|tf" -> Map(time -> candle)
function withLive(base, coin, tf) {
  const m = liveCandles.get(coin + "|" + tf);
  if (!m || !m.size) return base;
  const out = base.filter((b) => !m.has(b.time));
  const from = base.length ? base[0].time : -Infinity;
  for (const c of m.values()) if (c.time >= from) out.push(c);
  return out.sort((a, b) => a.time - b.time);
}
function storeCandle(coin, tf, c) {
  const key = coin + "|" + tf; let m = liveCandles.get(key);
  if (!m) { m = new Map(); liveCandles.set(key, m); }
  m.set(c.time, c);
  if (m.size > 400) { const keep = new Set([...m.keys()].sort((a, b) => a - b).slice(-300)); for (const k of [...m.keys()]) if (!keep.has(k)) m.delete(k); }
}
const fromStore = (rows) => rows.map((a) => ({ time: a[0], open: a[1], high: a[2], low: a[3], close: a[4], volume: a[5] }));
async function fetchStore(coin, tf, from, to, forming) {
  const res = await fetch(`/api/candles?coin=${encodeURIComponent(coin)}&tf=${tf}&from=${Math.floor(from)}&to=${Math.floor(to)}&forming=${forming ? 1 : 0}`, { cache: "no-store" });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.message || data.error || `The server answered ${res.status}`);
  const bars = fromStore(data.candles || []);
  if (data.forming) bars.push(fromStore([data.forming])[0]);
  return { bars, gone: !!data.gone, complete: !!data.complete, approx: !!data.approx };
}
// Several parts of the page ask for the same candles at nearly the same moment (the settle loop, the list, the chart). A request
// that an answer from the last 5 seconds (or one still on its way) already covers reuses it, so each range goes to the server once.
const storeHits = new Map(); // `${coin}|${tf}` -> { from, to, forming, at, promise }
async function storeCandles(coin, tf, from, to, forming) {
  const k = coin + "|" + tf, hit = storeHits.get(k), now = Date.now();
  if (hit && now - hit.at < 5000 && hit.from <= from && hit.to >= to - 5000 && (hit.forming || !forming)) {
    const d = await hit.promise;
    return Object.assign({}, d, { bars: d.bars.filter((b) => b.time >= from && b.time <= to) });
  }
  const promise = fetchStore(coin, tf, from, to, forming);
  storeHits.set(k, { from, to, forming, at: now, promise });
  promise.catch(() => { if (storeHits.get(k) && storeHits.get(k).promise === promise) storeHits.delete(k); });
  return promise;
}

// The 5m candles a trade is decided on: the scan's and the socket's, the forming one included (a touch counts at once).
// A trade older than the scan window loads its own 5m candles from the store, from its entry on.
const fiveCache = new Map();
function fiveFor(coin, now) {
  const src = barsByCoinTf[coin + "|5m"], stamp = Math.floor(now / 1000), hit = fiveCache.get(coin);
  if (hit && hit.stamp === stamp && hit.src === src) return hit.bars;
  const bars = withLive(src || [], coin, "5m").filter((b) => b.time <= now);
  fiveCache.set(coin, { stamp, src, bars });
  return bars;
}
const rowFive = new Map(); // key -> { bars, at } for trades the scan window does not reach back to
const rowFiveLoading = new Set();
function loadRowFive(r) {
  if (!r || r.backtest || rowFiveLoading.has(r.key) || !KRAKEN_PAIRS[r.coin]) return;
  const have = rowFive.get(r.key);
  if (have && Date.now() - have.at < 60000) return;
  rowFiveLoading.add(r.key);
  // From the entry to now, or for a closed trade to the end of its follow-up. Never more than the server gives in one answer.
  const now = Date.now(), closedAt = Number.isFinite(r.resolvedTime) ? r.resolvedTime + NexusAfterExit.followMsOf(r.exitKind) + MS5_UI : null;
  const to = closedAt ? Math.min(now, closedAt) : now, from = Math.max(confirmedAt(r) - 3 * MS5_UI, to - 4900 * MS5_UI);
  storeCandles(r.coin, "5m", from, to, !closedAt || to === now)
    .then((d) => { rowFive.set(r.key, { bars: d.bars, at: Date.now() }); scheduleRender(); })
    .catch(() => { rowFive.set(r.key, { bars: [], at: Date.now() }); })
    .finally(() => rowFiveLoading.delete(r.key));
}
function fiveForRow(r, now) {
  const scan = fiveFor(r.coin, now), own = rowFive.get(r.key), entryAt = confirmedAt(r);
  if (scan.length && scan[0].time <= entryAt) return scan;
  if (!own || !own.bars.length) return scan;
  // The scan and the socket are newer than the stored copy, so for the same candle they win.
  const byTime = new Map(own.bars.map((b) => [b.time, b]));
  for (const b of scan) byTime.set(b.time, b);
  return [...byTime.values()].sort((a, b) => a.time - b.time).filter((b) => b.time <= now);
}

// ---------------------------------------------------------------- where each trade stands
function resolveRow(r, now) {
  if (r && r.waiting) return r; // an order that waits for its retest has no result: the recorder journals it when it fills
  if (!r || r.backtest || r.pending || ![r.entry, r.stop, r.target].every(Number.isFinite)) return r;
  now = now || Date.now();
  const je = journalById[r.key];
  if (je && je.status === "closed") return r; // the saved result, with the candle that decided it, is final
  const trade = { dir: r.dir, entry: r.entry, stop: r.stop, target: r.target, entryAt: confirmedAt(r), gross: !!r.grossR };
  const lp = livePrice.get(r.coin);
  const st = NexusTradeState.tradeState(trade, fiveForRow(r, now), now, lp ? { price: lp.price, time: lp.time } : null);
  if (st.state === "unknown") { loadRowFive(r); return r; }
  const done = st.state === "stop" || st.state === "target";
  return Object.assign({}, r, {
    outcome: st.outcome, rMultiple: done ? st.rMultiple : null, 
    resolvedTime: st.resolvedAt, endAt: st.resolvedAt, exitPrice: st.exitPrice, exitKind: done ? st.state : undefined,
  });
}
const closedAtOf = (x) => (x.outcome === "win" || x.outcome === "loss" || x.outcome === "breakeven" ? (Number.isFinite(x.resolvedTime) ? x.resolvedTime + MS5_UI : Number.isFinite(x.closedAtMs) ? x.closedAtMs : null) : null);
// A trade you are already in, not a signal that still waits to be taken: a trade you took by hand (source "manual"), or a
// provisional candidate the recorder already entered for you (source "auto", but journalEntryFor, tools/shadow.js, marks it
// with snapshot.state once its order fills or its trigger candle closes). Without the second half a filled candidate trade
// kept re-running enterState() forever, so it could sit in Enter now, looking like an untaken signal, for as long as its
// killzone ran and price stayed near the entry, instead of showing at once in Open like every other running trade.
const isYours = (je) => !!je && (!NexusJournalRules.isAuto(je) || !!(je.snapshot && je.snapshot.state));

// The orders of the live candidates that wait for their retest join the scanned setups (Enter now). Called after every scan and on a timer.
function syncCandidateRows() {
  const now = Date.now(), rows = NexusCandidateRows.rows(now, journalById), keep = new Set(rows.map((r) => r.key));
  let changed = false;
  for (const [k, r] of [...scannedByKey]) if (r.waiting && !keep.has(k)) { scannedByKey.delete(k); changed = true; }
  for (const r of rows) {
    const old = scannedByKey.get(r.key);
    if (old && !old.waiting) continue; // a scanned setup of the same key wins
    if (!old || old.entry !== r.entry || old.stop !== r.stop || old.target !== r.target) changed = true;
    scannedByKey.set(r.key, r);
  }
  if (changed) { classified = null; scheduleRender(); }
}
NexusCandidateRows.refresh().then(syncCandidateRows);
// Forming setups and waiting orders come from the watcher's files: read every 2 seconds while Forward Testing is on screen.
let formingSig = "";
function syncForming() {
  const now = Date.now(), sig = NexusFormingRows.rows(now, null, null).map((r) => r.key + ":" + r.entry).join(",");
  if (sig !== formingSig) { formingSig = sig; classified = null; scheduleRender(); }
}
setInterval(() => { if (!$("liveTab").hidden && !document.hidden) { NexusFormingRows.refresh().then(syncForming); NexusCandidateRows.refresh().then(syncCandidateRows); } }, 2000);
NexusFormingRows.refresh().then(syncForming);
// The watcher journals in the background (a fresh detection, a fill, a close, an after-exit verdict) while this tab stays open.
// Without this, Open, History and the auto-journaled rows of Enter now only ever showed what the page saw at load, so the
// trader had to reload to see anything the watcher did after that (found 2026-09-28: journal-dialogs.js loadJournal() was
// only ever called once, from main.js's startup sequence).
setInterval(() => { if (!$("liveTab").hidden && !document.hidden) loadJournal().then(() => afterJournalChange()); }, 10000);

// Every trade, sorted into the three lists in one pass. Blocked setups (another trade on the coin was still open) are hidden.
// A trade you took yourself is never hidden: it is shown with a warning instead.
let classified = null;
const enterLatch = new Map(); // setup key -> it was outside the price band before (engine/journal-rules.js bandState)
function classify(now) {
  if (classified && classified.now === now) return classified;
  const byKey = new Map();
  for (const e of Object.values(journalById)) byKey.set(e.id, journalToRow(e));
  for (const r of scannedByKey.values()) if (!byKey.has(r.key) && !dismissedIds.has(r.key)) byKey.set(r.key, r);
  // A scan refresh replaces scannedByKey while auto-journaling runs in the background. Keep the persistent detection
  // snapshot visible during that gap so a setup cannot blink out of Open just because the save is still pending or failed.
  for (const [key, entry] of Object.entries(detLog || {})) {
    if (!byKey.has(key) && !dismissedIds.has(key) && entry && entry.snap) byKey.set(key, logToRow(entry));
  }
  const list = [...byKey.values()].map((r) => resolveRow(r, now));
  const blocked = NexusJournalRules.onePerCoin(list.filter((x) => !x.pending && Number.isFinite(confirmedAt(x))).map((x) => ({ key: x.key, coin: x.coin, sess: x.sess, entryAt: confirmedAt(x), closedAt: closedAtOf(x) })));
  const out = { now, forming: [], enter: [], open: [], history: [], hidden: [], byKey: new Map() };
  for (const x of list) {
    const je = journalById[x.key], yours = isYours(je);
    // A closed journal trade keeps what was decided when it was saved (its own blockedBy): recomputing it later could hide it
    // behind an older trade whose exit time is not known.
    const decided = !!je && (x.outcome === "win" || x.outcome === "loss" || x.outcome === "breakeven");
    // One trade per coin (since 2026-09-27): while a trade on the coin is open no new setup on it is shown, on any day.
    const blockedBy = decided ? (je && je.blockedBy) || null : blocked.get(x.key) || null;
    const lp = !yours && !x.pending && typeof pnlOf === "function" ? pnlOf(x) : null;
    // Enter now: the killzone still runs and price is still near the entry (a waiting limit order has no price band: it waits for the retest)
    const pr = !x.waiting && typeof priceFor === "function" ? priceFor(x.coin) : null;
    const es = yours || x.pending ? null : NexusJournalRules.enterState(x, now, confirmedAt(x), undefined, pr ? pr.price : undefined, enterLatch.get(x.key));
    if (es) { enterLatch.set(x.key, es.latched); x.enterState = es; }
    const enterable = !!(es && es.ok);
    const row = Object.assign(x, { blockedBy: yours ? null : blockedBy, stacked: yours && !!blockedBy });
    let phase = NexusJournalRules.phaseOf({ outcome: row.outcome, enterable, blockedBy: row.blockedBy });
    if (phase === "history" && !je) phase = "hidden"; // History is the journal: a closed setup of an older scan that was never saved is not part of it
    row.phase = phase;
    out[phase].push(row); out.byKey.set(row.key, row);
  }
  // Forming setups (the trigger candle is open): marked rows above the ready ones. A coin with a trade that runs or a setup you can enter forms nothing.
  const busy = new Set([...out.open, ...out.enter].map((r) => r.coin));
  out.forming = NexusFormingRows.rows(now, new Set(out.byKey.keys()), busy).map((r) => Object.assign(r, { phase: "forming" }));
  out.forming.forEach((r) => out.byKey.set(r.key, r));
  out.enter = NexusRanking.rankSetups(out.enter, rankingModel, (r) => NexusJournalRules.enterUntil(r, confirmedAt(r)) - now, journalModel());
  out.enter.forEach((r) => out.byKey.set(r.key, r));
  // Open trades cannot be re-decided (the stop and target are set and never moved), but the trader still wants to know which
  // ones the track record favors (2026-09-28). Same model, same method, no "time left" to break ties on since these already ran.
  out.open = NexusRanking.rankSetups(out.open, rankingModel, () => 0, journalModel());
  out.open.forEach((r) => out.byKey.set(r.key, r));
  return (classified = out);
}
let renderQueued = false;
function scheduleRender() { if (renderQueued) return; renderQueued = true; requestAnimationFrame(() => { renderQueued = false; classified = null; renderList(); }); }

// The ranking's track record: the one-year backtest (web/ranking-model.json) and the closed trades of the journal.
let rankingModel = NexusRanking.emptyModel();
fetch("ranking-model.json", { cache: "no-cache" }).then((r) => (r.ok ? r.json() : null)).then((m) => { if (m && m.buckets) { rankingModel = m; classified = null; renderList(); } }).catch(() => { /* no model yet: every setup says so */ });
let jModel = null, jModelSig = "";
function journalModel() {
  const closed = Object.values(journalById).filter((e) => e.status === "closed" && Number.isFinite(e.rMultiple) && !e.blockedBy);
  const sig = closed.length + "|" + closed.reduce((a, e) => a + e.rMultiple, 0).toFixed(4);
  if (sig === jModelSig && jModel) return jModel;
  jModelSig = sig;
  jModel = closed.reduce((m, e) => NexusRanking.addTrade(m, { styleId: (e.snapshot && e.snapshot.styleId) || e.styleId, grade: e.grade, sess: e.sess, coin: e.coin, dir: e.dir, facts: e.snapshot && e.snapshot.facts, rMultiple: e.rMultiple }), NexusRanking.emptyModel(rankingModel.cuts));
  return jModel;
}

// ---------------------------------------------------------------- the info popovers in the table headers
const popList = (items) => `<ul>${items.map((t) => `<li>${t}</li>`).join("")}</ul>`;
function popContent(kind) {
  if (kind === "rank") return `<h4>Evidence</h4><p>How comparable trades (the same setup, grade and killzone) did, in three separate periods of the backtest. Every setup shown already passed your rules; the evidence is a fact, not a verdict.</p>${popList([
    "<strong>Supported</strong>: made money in the last year, in the year before (holdout) and in the last 90 days.",
    "<strong>Mixed</strong>: made money in one period and not in another.",
    "<strong>Negative</strong>: lost money in the last year and in the year before.",
    "<strong>Insufficient</strong>: too few comparable trades in one of the periods to say anything.",
    "The number is the expected result for this setup (from every market condition, few trades count less) and n the comparable trades. The rank orders setups by the expected result.",
  ])}`;
  if (kind === "pnl") return `<h4>Result</h4><p>What the trade would make if you closed it right now.</p>${popList([
    "It comes from the live price and updates all the time.",
    "The moment price touches the stop or the take profit, the trade is closed there and moves to History.",
    "Progress runs from your stop on the left to your take profit on the right, the line is your entry.",
  ])}`;
  if (kind === "after") return `<h4>After the exit</h4><p>What price did after the trade closed: followed for 12 hours after a stop, 3 hours after a take profit.</p>${popList([
    "<strong>Stop too tight</strong>: after the stop, price still reached the old take profit.",
    "<strong>Stop was right</strong>: after the stop, price ran one more R against the trade.",
    "<strong>Target too close</strong>: after the take profit, price ran one more R in the trade's favor.",
    "<strong>Target was right</strong>: after the take profit, price came back to the entry.",
    "The review uses this to learn where stops and targets should sit.",
  ])}`;
  return "";
}

// ---------------------------------------------------------------- open result of a running trade
// The price comes from the socket when it is connected. Without it the last close of the newest 5m candle of the latest scan stands in.
const scanPrice = new Map(); // coin -> { price, at }
const PNL_STALE_MS = 90000;
function priceFor(coin) {
  const lp = livePrice.get(coin), sp = scanPrice.get(coin);
  const live = lp ? { price: lp.price, at: lp.time, src: "live" } : null, scan = sp ? { price: sp.price, at: sp.at, src: "scan" } : null;
  return live && scan ? (live.at >= scan.at ? live : scan) : live || scan;
}
// false: closed or not a live trade. null: a dash (not entered yet, no price).
function pnlOf(r, now) {
  if (!r || r.backtest) return false;
  if (r.outcome && r.outcome !== "open") return false;
  if (r.pending || r.skipped || ![r.entry, r.stop, r.target].every(Number.isFinite)) return null;
  now = now || Date.now();
  if (now < confirmedAt(r)) return null;
  const pr = priceFor(r.coin);
  const p = pr && NexusTradeState.openPnl({ dir: r.dir, entry: r.entry, stop: r.stop, target: r.target, gross: !!r.grossR }, pr.price);
  if (!p) return null;
  const stale = now - pr.at > PNL_STALE_MS;
  const when = berlinFmt(pr.at, { hour: "2-digit", minute: "2-digit", second: "2-digit" });
  const title = `If closed now. Price ${fmtPrice(pr.price)} at ${when} Berlin` + (pr.src === "scan" ? ", from the last scan, not live" : "") + (stale ? ", more than 90 seconds old" : "");
  return Object.assign(p, { price: pr.price, at: pr.at, src: pr.src, stale, title });
}
// Only the live cells of the Open list change on a price tick. The table is not rendered again.
let renderedRows = new Map(), pnlTimer = 0, pnlFlushAt = 0;
const pnlQueued = new Set();
const LIVE_CELLS = ["now", "pnl", "progress"];
function paintPnl(coin) {
  if (liveView !== "open") return;
  const body = $("openTable").tBodies[0], now = Date.now();
  if (!body) return;
  for (const tr of body.children) {
    const k = tr.dataset.k, r = k && renderedRows.get(k);
    if (!r || (coin && r.coin !== coin) || !tr._c) continue;
    const v = pnlOf(r, now);
    for (const id of LIVE_CELLS) {
      const idx = OPEN_COLS.findIndex((c) => c.id === id); if (idx < 0) continue;
      const html = id === "now" ? (v ? fmtPrice(v.price) : "-") : id === "pnl" ? pnlHtml(v) : gaugeHtml(v);
      if (tr._c[idx] !== html) { tr.children[idx].innerHTML = html; tr._c[idx] = html; }
    }
  }
}
function schedulePnl(coin) {
  pnlQueued.add(coin || "*");
  if (pnlTimer) return;
  pnlTimer = setTimeout(() => { // at most 4 updates a second, in one animation frame
    pnlTimer = 0;
    requestAnimationFrame(() => { pnlFlushAt = Date.now(); const coins = [...pnlQueued]; pnlQueued.clear(); if (coins.includes("*")) paintPnl(); else coins.forEach(paintPnl); });
  }, Math.max(0, 250 - (Date.now() - pnlFlushAt)));
}
setInterval(() => schedulePnl(), 5000); // keeps the "older than 90 seconds" dimming honest when no tick arrives

// ---------------------------------------------------------------- the three tables
const ENTER_COLS = columnsFor("enter"), OPEN_COLS = columnsFor("open"), HISTORY_COLS = columnsFor("history");
const COLS = { enter: ENTER_COLS, open: OPEN_COLS, history: HISTORY_COLS };
const EMPTY = {
  enter: "Nothing to enter. A setup shows up here when it confirms in a killzone.",
  open: "No open trades.",
  history: "No closed trades yet.",
};
const HINT = {
  enter: "Best first.",
  open: "Running until the stop or the take profit.",
  history: "One group per day, newest first.",
};
// History: one group per day, and inside it the trades the Cockpit found and the ones you took or added by hand
const yoursFirst = (r) => isYours(journalById[r.key]);
const SECTIONS = ["Found by the Cockpit", "Your trades"];
const listGroup = dayGroups(() => liveView, () => renderList(), (r) => (liveView === "history" ? (yoursFirst(r) ? SECTIONS[1] : SECTIONS[0]) : null), SECTIONS);
const mqNarrow = window.matchMedia("(max-width: 1099px)"), mqMid = window.matchMedia("(max-width: 1299px)");
const visibleColumns = () => COLS[liveView].length - (mqMid.matches ? 1 : 0) - (mqNarrow.matches ? 1 : 0);
mqNarrow.addEventListener("change", () => renderList());
mqMid.addEventListener("change", () => renderList());
const tableOpts = (caption) => ({ caption, info: (kind) => popContent(kind), menu: (key) => menuItemsFor(key), colspan: visibleColumns, group: listGroup, onSort: (id) => sortBy(id), onRow: (k) => openKey(k), onAction: (a, k, el) => rowAction(a, k, el) });
const tables = {
  enter: makeTable($("enterTable"), ENTER_COLS, tableOpts("Setups you can enter now, best first")),
  open: makeTable($("openTable"), OPEN_COLS, tableOpts("Open trades")),
  history: makeTable($("historyTable"), HISTORY_COLS, tableOpts("Closed trades")),
};
// ---------------------------------------------------------------- the optional AI opinion (engine/ai-review.js, server ai_review.py)
// Off unless the server runs with NEXUS_AI_REVIEW=1: then Enter now gets an AI column next to Trust. The opinion never hides a
// setup and never changes the Nexus grade, trust, stop, target or risk; it can only add a separate "AI take" alert.
const ai = { enabled: false, threshold: 0.7, evidencePolicy: ["supported", "mixed"], reviews: {}, local: {}, asked: new Set(), lastPoll: 0 }; // local: requests the server refused
const AI_COL = { id: "ai", label: "AI", cls: "col-ai", cell: (r) => aiHtml(r) };
function aiHtml(r) {
  const b = NexusAiReview.badgeOf(ai.reviews[r.key]);
  const conf = Number.isFinite(b.confidence) ? ` ${Math.round(b.confidence * 100)}%` : "";
  return `<span class="ai-badge ai-${b.state}" data-ai="${b.state}" title="${esc(b.tip)}">AI: ${esc(b.label)}${conf}</span>`;
}
function aiApply(data) {
  if (!data || !data.enabled) return;
  const first = !ai.enabled, postBefore = JSON.stringify([ai.post, ai.corr, ai.dec, ai.res]);
  ai.post = data.postTrade || {}; ai.corr = data.corrections || {}; ai.dec = data.decisions || {}; ai.res = data.research || {};
  if (JSON.stringify([ai.post, ai.corr, ai.dec, ai.res]) !== postBefore) {
    if (detailRow) { renderAiPost(detailRow); drawChart(); }
    if (typeof renderProgress === "function" && $("progressTab") && !$("progressTab").hidden) renderProgress();
  }
  ai.enabled = true; ai.threshold = Number.isFinite(data.threshold) ? data.threshold : ai.threshold;
  if (Array.isArray(data.evidencePolicy)) ai.evidencePolicy = data.evidencePolicy;
  const before = JSON.stringify(ai.reviews);
  if (data.reviews) ai.reviews = Object.assign({}, ai.local, data.reviews);
  if (first) {
    const cols = ENTER_COLS.slice(), i = cols.findIndex((c) => c.id === "trust");
    cols.splice(i + 1, 0, AI_COL);
    COLS.enter = cols; tables.enter.setColumns(cols);
  }
  if (first || JSON.stringify(ai.reviews) !== before) { renderList(); aiAlertsNow(); }
}
// A review that arrives between two scans alerts at once, not at the next new candle.
function aiAlertsNow() {
  if (!ai.enabled || !liveTimer) return;
  const now = Date.now();
  aiAlerts(classify(now).enter.filter((r) => scannedByKey.has(r.key)), now);
}
function aiPoll(force) {
  if (!force && !ai.enabled) return;
  const pending = Object.values(ai.reviews).some((x) => x.status === "pending") || Object.values(ai.post || {}).some((x) => x.status === "pending");
  if (!force && !pending && Date.now() - ai.lastPoll < 30000) return;
  ai.lastPoll = Date.now();
  fetch("/api/ai", { cache: "no-store" }).then((r) => (r.ok ? r.json() : null)).then(aiApply).catch(() => {});
}
aiPoll(true);
setInterval(() => aiPoll(false), 5000);
// ---- the post-trade AI review of a closed loss (the server starts it when the loss is saved). Advisory: it changes nothing.
const LOSS_WORDS = { normal_loss: "Normal loss", detector_false_positive: "The detector signal was probably false", stop_placement_issue: "Stop placement", target_issue: "Target placement", execution_issue: "Execution", rule_violation: "A rule was broken", insufficient_evidence: "Not enough evidence to say", not_a_loss: "A winning trade" };
const VERDICT_WORDS = { valid: "Valid setup at the entry", invalid: "Possibly invalid entry", uncertain: "Uncertain entry" };
const COMPLIANCE_WORDS = { followed_strategy: "followed the strategy", partially_followed: "partly followed the strategy", outside_strategy: "was outside the written strategy", unknown: "compliance unknown" };
// 2026-09-28: there is no automatic schedule since the nightly task was retired (2026-09-27). "Kept" queues a correction for
// correction-study.js the next time you run it by hand; it never tests itself.
const DECISION_WORDS = { keep: "Kept: queued for the next research run (run by hand), not live", reject: "Rejected: it will not influence research", later: "Review later: no effect yet" };
function aiShadowFor(r) {
  const p = r && ai.enabled && ai.post && ai.post[r.key];
  return p && p.status === "done" && p.counterfactual === "same_time_candidate" && p.shadow ? p.shadow : null;
}
// A trade added by hand: what Nexus saw in that killzone and which live check kept it from showing the trade.
function aiMissedHtml(p) {
  const n = p.nexusChecks, m = p.matchedSetup, L = [];
  const berlin = (t) => new Date(t).toLocaleTimeString("en-GB", { timeZone: "Europe/Berlin", hour: "2-digit", minute: "2-digit" });
  const block = n && (n.checks || []).find((c) => c.id === p.blockingCheck);
  if (n && n.shown && n.shown.length) L.push(`<p><b>Nexus showed a setup here</b> (${n.shown.map((x) => berlin(x.confirmedAt)).join(", ")} Berlin).</p>`);
  else L.push(`<p><b>Missed by Nexus.</b>${block ? ` The check that blocked it: ${esc(block.text)}.` : ""}</p>`);
  if (m) L.push(`<p>Nexus reads it as ${m.matched ? "" : "closest to "}${esc(m.style || "no setup")}${m.style ? (m.live ? " (live)" : " (not live)") : ""}.</p>`);
  if (n && n.trigger) {
    const t = n.trigger, mins = t.minutesBeforeEntry;
    L.push(`<p>The Nexus sweep trigger: ${esc(t.tf)} at ${berlin(t.confirmedAt)} Berlin, ${mins > 0 ? `${mins} minutes before your entry` : "at your entry"}, grade ${esc(t.grade)}.</p>`);
    L.push(`<ul class="ai-post-checks">${n.checks.map((c) => `<li class="${c.pass ? "pass" : "fail"}${c.id === p.blockingCheck ? " blocking" : ""}"><span>${c.pass ? "pass" : "fail"}</span> ${esc(c.text)}</li>`).join("")}</ul>`);
  } else if (n) L.push("<p>Nexus saw no sweep trigger in this killzone before your entry.</p>");
  return L.join("");
}
function renderAiPost(r) {
  const box = $("aiPostBox"), e = r && !r.backtest && typeof journalById !== "undefined" ? journalById[r.key] : null;
  const p = e && ai.enabled && ai.post ? ai.post[r.key] : null;
  // a closed loss or a trade added by hand can be reviewed on request; a finished automatic win cannot
  const reviewable = e && ai.enabled && e.status === "closed" && (e.rMultiple < 0 || (e.source && e.source !== "auto"));
  const askBtn = (label) => `<div class="ai-post-actions"><button type="button" class="btn primary" data-ai-ask="${esc(r.key)}">${label}</button></div>`;
  if (!p && !reviewable) { box.hidden = true; return; }
  box.hidden = false;
  const L = [];
  if (!p) L.push('<p class="ai-post-state">No AI review of this trade yet. The review reads only what Nexus knew at the entry and changes nothing.</p>', askBtn("Review with AI"));
  else if (p.status === "pending") L.push(`<p class="ai-post-state">Pending: Claude is reviewing this ${p.won || (e.rMultiple > 0) ? "trade" : "loss"}. The chart and the Market Direction Table work as usual.</p>`);
  else if (p.status !== "done") L.push(`<p class="ai-post-state">Unavailable${p.error ? `: ${esc(p.error)}` : ""}. The trade and the chart are unchanged.</p>`, reviewable ? askBtn("Try again") : "");
  else {
    const manual = p.source === "manual";
    const normal = p.entryVerdict === "valid" && p.lossType === "normal_loss" && !p.correction && !p.condition;
    L.push(`<p class="ai-post-verdict"><b>${manual ? "Manual trade" : "Detector review"}:</b> ${esc(normal ? "Valid setup, normal loss. No correction suggested." : `${VERDICT_WORDS[p.entryVerdict] || p.entryVerdict}. ${LOSS_WORDS[p.lossType] || p.lossType}.`)}</p>`);
    if (manual) L.push(`<p>The manual entry ${esc(COMPLIANCE_WORDS[p.manualCompliance] || "")}.${p.candidates > 1 || p.won ? "" : " No Nexus setup existed at that moment, so this loss says nothing about the detector."}</p>`);
    if (manual) L.push(aiMissedHtml(p));
    L.push(`<p>${esc(p.reason)}</p>`);
    if ((p.nexusEvidence || []).length) L.push(`<ul class="ai-post-ev">${p.nexusEvidence.map((x) => `<li>${esc(x)}</li>`).join("")}</ul>`);
    const cf = p.counterfactual === "same_time_candidate" && p.shadow ? `the same-time alternative: ${esc(p.shadow.text)}${p.shadow.result && p.shadow.result.status === "closed" ? `, it would have ended at the ${p.shadow.result.exitKind === "target" ? "take profit" : "stop"} (${esc(evR(p.shadow.result.rMultiple))})` : ""}. It is drawn dashed on the chart.`
      : p.counterfactual === "no_trade" ? "no trade." : p.counterfactual === "original_setup" ? "the original setup." : "uncertain.";
    L.push(`<p><b>Better at that moment:</b> ${cf}</p>`);
    if (p.counterfactual === "same_time_candidate" && p.shadow && String(p.shadow.id).startsWith("variant:")) L.push(`<div class="ai-post-test"><b>Backtest of this stop or target on every setup:</b> ${wiTestHtml(p.shadow.id)}</div>`);
    L.push(`<p><b>After the exit:</b> ${p.postExit ? esc(p.postExit.text || p.postExit.verdict || "nothing clear") : "waiting for the after-exit window to end."}</p>`);
    const c = ai.corr && ai.corr[r.key], d = c && ai.dec && ai.dec[c.id], rs = c && ai.res && ai.res[c.condition || "text:" + String(c.text || "").toLowerCase().replace(/\W+/g, " ").trim()];
    if (c && (c.text || c.condition)) {
      L.push(`<p><b>Suggested correction:</b> ${esc(c.text || c.condition)}${c.condition ? ` <span class="muted">(${esc(c.condition)})</span>` : ""}</p>`);
      if (c.suppressed) L.push('<p class="muted">You rejected the same correction before, so it is not proposed again.</p>');
      else {
        L.push(`<div class="ai-post-actions" role="group" aria-label="Your decision on the correction">${["keep", "reject", "later"].map((k) => `<button type="button" class="btn${d && d.decision === k ? " primary" : ""}" data-ai-decision="${k}" data-ai-id="${esc(c.id)}" aria-pressed="${d && d.decision === k ? "true" : "false"}">${{ keep: "Keep correction", reject: "Reject correction", later: "Review later" }[k]}</button>`).join("")}</div>`);
        if (d) L.push(`<p class="ai-post-decision">${esc(DECISION_WORDS[d.decision])}.</p>`);
      }
      if (c.condition) L.push(`<div class="ai-post-test"><b>Backtest of this correction:</b> ${wiTestHtml("condition:" + c.condition)}</div>`);
      L.push(`<p><b>Research:</b> ${rs ? esc(rs.status) : d && d.decision === "keep" ? "queued for the next research run (run by hand: node cockpit/tools/correction-study.js)" : "not tested"}.</p>`);
    }
  }
  setHTML($("aiPostBody"), L.join(""));
}
$("aiPostBody").addEventListener("click", (ev) => {
  const ask = ev.target.closest("[data-ai-ask]");
  if (ask) {
    ask.disabled = true; ask.textContent = "Starting...";
    const id = ask.dataset.aiAsk;
    fetch("/api/ai/post-review", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ id, retry: true }) })
      .then((res) => res.json().then((d) => { if (!res.ok) throw new Error(d.message || res.status); ai.post = Object.assign({}, ai.post, { [id]: d.review }); if (detailRow) renderAiPost(detailRow); aiPoll(true); }))
      .catch((err) => { ask.disabled = false; ask.textContent = "Review with AI"; toast("Could not start the review: " + err.message, true); });
    return;
  }
  const b = ev.target.closest("[data-ai-decision]"); if (!b) return;
  b.disabled = true;
  fetch("/api/ai/correction", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ id: b.dataset.aiId, decision: b.dataset.aiDecision }) })
    .then((res) => res.json().then((d) => { if (!res.ok) throw new Error(d.message || res.status); ai.dec = Object.assign({}, ai.dec, { [b.dataset.aiId]: d.decision }); if (detailRow) renderAiPost(detailRow); }))
    .catch((err) => { b.disabled = false; toast("Could not save the decision: " + err.message, true); });
});
// ---- What if: the alternatives Nexus had at the entry of a closed trade (another stop, another target, another setup confirmed
// at the same moment), each settled by the normal trade rules and drawn dashed on the chart, and the backtest of each change
// against the live rule on the last year, the year before and the last 90 days. Research only: nothing here changes a rule.
const whatIf = { alt: {}, loading: new Set(), tests: {}, shown: {}, polling: false };
const WI_VERDICT = { ready: "Better on every check. One test is not evidence", promising: "Promising, not proven", reject: "Would not have helped" };
function whatIfTrade(r) { return r && !r.pending && !r.backtest && typeof journalById !== "undefined" ? journalById[r.key] : null; }
function wiShort(c) { return String(c.text || c.id).replace(/^the same setup, /, ""); }
// the alternatives drawn on the chart: the ones ticked in the panel (at first those that ended differently), and the AI pick
function shadowsFor(r) {
  const out = [], a = r && whatIf.alt[r.key], ai = aiShadowFor(r), shown = (r && whatIf.shown[r.key]) || new Set();
  if (a && a.candidates) for (const c of a.candidates) if (c.kind !== "original" && shown.has(c.id) && !(ai && ai.id === c.id)) out.push(Object.assign({}, c, { label: wiShort(c) }));
  if (ai) out.unshift(Object.assign({}, ai, { label: "AI pick: " + wiShort(ai) }));
  return out;
}
function wiEnd(c) {
  const x = c.result || {};
  if (x.status !== "closed") return '<span class="muted">still running</span>';
  return `<span class="exit ${x.exitKind === "target" ? "target" : "stop"}">${x.exitKind === "target" ? "Take profit" : "Stop loss"}</span> <span class="mono ${x.rMultiple > 0 ? "pos" : "neg"}">${esc(evR(x.rMultiple))}</span>`;
}
function wiTestHtml(key) {
  const t = whatIf.tests[key];
  if (!t) return `<button type="button" class="btn small" data-wi-test="${esc(key)}">Backtest this change</button>`;
  if (t.status === "pending") return '<span class="muted">Backtesting two years against the live rule, about a minute...</span>';
  if (t.status !== "done") return `<span class="muted">Test unavailable${t.error ? ": " + esc(t.error) : ""}.</span> <button type="button" class="btn small" data-wi-test="${esc(key)}">Try again</button>`;
  const x = t.result, f = (s) => `${evR(s.exp)} a trade (${s.n} trades, ${evR(s.sum)} in total)`;
  return `<div class="wi-test wi-${esc(x.verdict)}"><b>${esc(WI_VERDICT[x.verdict] || x.verdict)}.</b>` +
    `<span>Last year: the live rule ${f(x.control)}, with the change ${f(x.candidate)}.</span>` +
    `<span>The year before: ${f(x.holdout.control)} against ${f(x.holdout.candidate)}.</span>` +
    `<span>Last 90 days: ${evR(x.recent.control.exp)} against ${evR(x.recent.candidate.exp)} a trade (${x.recent.candidate.n} trades). Better in ${x.blocksWon} of ${x.blocks} time blocks.</span></div>`;
}
// Would the live rule of today still show this automatic trade? A trade found by an older engine may fail a check added since.
function wiTodayHtml(a, e) {
  const n = a.nexusChecks;
  if (!n || e.source !== "auto" || !n.checks || !n.checks.length) return "";
  const failed = n.checks.filter((c) => !c.pass), eng = a.engine || {}, older = eng.foundBy && eng.today && eng.foundBy !== eng.today;
  const by = older ? ` It was found by engine ${esc(eng.foundBy)}; today's rule is ${esc(eng.today)}.` : "";
  return failed.length
    ? `<p class="wi-today"><b>Today's live rule would have skipped this trade.</b> It fails: ${failed.map((c) => esc(c.text)).join("; ")}.${by}</p>`
    : `<p class="wi-today"><b>Today's live rule would still show this trade.</b>${by}</p>`;
}
function renderWhatIf(r) {
  const box = $("whatIfBox"), e = whatIfTrade(r);
  if (!e || e.status !== "closed") { box.hidden = true; return; }
  box.hidden = false;
  const a = whatIf.alt[r.key];
  if (!a) {
    setHTML($("whatIfBody"), '<p class="muted">Looking for the alternatives Nexus had at this entry...</p>');
    if (!whatIf.loading.has(r.key)) {
      whatIf.loading.add(r.key);
      fetch("/api/whatif?id=" + encodeURIComponent(r.key)).then((res) => res.json().then((d) => ({ ok: res.ok, d })))
        .then(({ ok, d }) => {
          whatIf.alt[r.key] = ok ? d : { error: d.message || d.error || "not available" };
          // at first the chart shows the alternatives that would have ended differently from the trade
          const differs = (c) => c.kind !== "original" && c.result && c.result.status === "closed" && c.result.exitKind !== e.exitKind;
          whatIf.shown[r.key] = new Set(ok ? (d.candidates || []).filter(differs).map((c) => c.id) : []);
          if (detailRow && detailRow.key === r.key) { renderWhatIf(detailRow); drawChart(); }
        })
        .catch(() => { whatIf.alt[r.key] = { error: "the server is not reachable" }; if (detailRow && detailRow.key === r.key) renderWhatIf(detailRow); })
        .finally(() => whatIf.loading.delete(r.key));
    }
    return;
  }
  if (a.error) { setHTML($("whatIfBody"), `<p class="muted">No alternatives: ${esc(a.error)}.</p>`); return; }
  const alts = (a.candidates || []).filter((c) => c.kind !== "original"), today = wiTodayHtml(a, e);
  if (!alts.length) { setHTML($("whatIfBody"), today + `<p class="muted">${a.source === "manual" ? "Nexus had no setup confirmed at this entry, so there is nothing to compare it with." : "Nexus had no other stop, target or setup at this entry."}</p>`); return; }
  const shown = whatIf.shown[r.key] || new Set();
  const rows = alts.map((c) => `<li class="wi-alt">` +
    `<label class="wi-show"><input type="checkbox" data-wi-show="${esc(c.id)}"${shown.has(c.id) ? " checked" : ""}> <span>${esc(c.kind === "variant" ? wiShort(c) : c.text)}</span></label>` +
    `<span class="wi-prices mono">stop ${esc(fmtPrice(c.stop))}, take profit ${esc(fmtPrice(c.target))}</span>` +
    `<span class="wi-end">Would have ended: ${wiEnd(c)}</span>` +
    (c.testKey ? `<div class="wi-test-cell">${wiTestHtml(c.testKey)}</div>` : "") + `</li>`).join("");
  setHTML($("whatIfBody"), today + `<p class="muted">Your trade ended at the ${e.exitKind === "target" ? "take profit" : "stop"}. Ticked alternatives are drawn dashed on the chart.</p><ul class="wi-list">${rows}</ul>`);
}
function whatIfPoll() {
  if (whatIf.polling) return;
  whatIf.polling = true;
  fetch("/api/whatif/tests", { cache: "no-store" }).then((r) => (r.ok ? r.json() : null)).then((d) => {
    if (d && d.tests) whatIf.tests = d.tests;
    if (detailRow) { renderWhatIf(detailRow); renderAiPost(detailRow); }
    whatIf.polling = false;
    if (Object.values(whatIf.tests).some((t) => t.status === "pending")) setTimeout(whatIfPoll, 5000);
  }).catch(() => { whatIf.polling = false; });
}
whatIfPoll();
$("whatIfBody").addEventListener("change", (ev) => {
  const cb = ev.target.closest("[data-wi-show]"); if (!cb || !detailRow) return;
  const s = whatIf.shown[detailRow.key] || (whatIf.shown[detailRow.key] = new Set());
  if (cb.checked) s.add(cb.dataset.wiShow); else s.delete(cb.dataset.wiShow);
  drawChart();
});
document.addEventListener("click", (ev) => {
  const b = ev.target.closest("[data-wi-test]"); if (!b) return;
  b.disabled = true;
  fetch("/api/whatif/test", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ key: b.dataset.wiTest }) })
    .then((res) => res.json().then((d) => { if (!res.ok) throw new Error(d.message || res.status); whatIf.tests = Object.assign({}, whatIf.tests, { [d.test.key]: d.test }); if (detailRow) { renderWhatIf(detailRow); renderAiPost(detailRow); } whatIfPoll(); }))
    .catch((err) => { b.disabled = false; toast("Could not start the backtest: " + err.message, true); });
});
// Fresh setups you can enter are sent once each; the server reviews a setup id only once, whoever asks.
function aiAsk(rows, now) {
  if (!ai.enabled) return;
  for (const r of rows) {
    if (ai.reviews[r.key] || ai.asked.has(r.key)) continue;
    ai.asked.add(r.key);
    const snapshot = NexusAiReview.buildSnapshot(r, { now, confirmedAt: confirmedAt(r), journal: Object.values(journalById), feePerSide: NexusDetector.effectiveOptions().fee });
    // a refused request (stale, the feature switched off, the server unreachable) is Unavailable, never Pending forever
    const refused = (why) => { ai.local[r.key] = { setupId: r.key, status: "unavailable", error: why }; ai.reviews[r.key] = ai.local[r.key]; renderList(); };
    fetch("/api/ai/review", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ snapshot }) })
      .then(async (res) => { const d = await res.json().catch(() => ({})); if (res.ok && d.review) { ai.reviews[r.key] = d.review; renderList(); aiAlertsNow(); } else refused(d.message || d.error || `the server answered ${res.status}`); })
      .catch(() => refused("the server is not reachable"));
  }
}
function sortBy(id) {
  const s = sortByView[liveView];
  sortByView[liveView] = s.id === id ? { id, dir: -s.dir } : { id, dir: id === "coin" || id === "rank" ? 1 : -1 };
  renderList(); writeHash("replace");
}
function openKey(key) { const r = findRow(key); if (r) openDetail(r); }
// The items of a row's menu. Edit and Delete only for journal entries, Open in TradingView only once drawn.
function menuItemsFor(key) {
  const r = renderedRows.get(key) || findRow(key), je = journalById[key];
  if (!r) return [];
  const drawn = !!tvLocal.drawn[key];
  const list = [{ id: "copytrade", label: "Copy trade", icon: "copy" }];
  if (!r.pending) list.push({ id: "tv", label: drawn ? "Redraw on TradingView" : "Draw on TradingView", icon: "chart" });
  if (drawn) list.push({ id: "tvopen", label: "Open in TradingView", icon: "arrow-up" });
  if (r.phase === "enter") list.push({ id: "take", label: "Take this trade", icon: "bookmark" });
  if (je) { list.push({ id: "edit", label: "Edit journal entry", icon: "pencil" }); list.push({ sep: true }); list.push({ id: "delete", label: "Delete journal entry", icon: "trash", danger: true }); }
  return list;
}
function rowAction(act, key, el) {
  const r = findRow(key);
  if (act === "tvopen" && r) return openInTradingView(r, el);
  if (act === "take" && r) { openKey(key); setTimeout(() => { const b = $("takeTradeBtn"); if (b && !b.hidden) b.focus(); }, 300); return; }
  if (act === "copytrade" && r) copyText(tradeText(r), "the trade").then((ok) => { if (ok && el) flashDone(el); });
  else if (act === "tv" && r) drawOnTradingView(r, el);
  else if (act === "edit") openEdit(key);
  else if (act === "delete") openDelete(key);
}

// The list controls. History has its filters, every list can add a missed trade and export.
let toolsView = "";
function renderTools() {
  if (toolsView === liveView) return;
  toolsView = liveView;
  const t = $("viewTools");
  const common = `<button class="btn" id="addTradeBtn" type="button">${icon("pencil", "sm")}Add observation</button><button class="btn" id="exportBtn" type="button">${icon("download", "sm")}Export</button>`;
  if (liveView === "history") {
    t.innerHTML = `<div class="searchbox">${icon("search")}<label class="sr" for="fSearch">Search the history</label><input type="search" id="fSearch" name="search" autocomplete="off" spellcheck="false" placeholder="Search trades"></div>` +
      `<label class="check-inline"><span class="sr">Coin</span><select id="fCoin" name="coin" autocomplete="off"><option value="">All coins</option>${WATCHLIST.map((c) => `<option>${c}</option>`).join("")}</select></label>` +
      `<label class="check-inline"><span class="sr">Exit</span><select id="fExit" name="exit" autocomplete="off"><option value="">Every exit</option><option value="target">Take profit</option><option value="stop">Stop loss</option></select></label>` +
      `<label class="check-inline"><span class="sr">Source</span><select id="fSrc" name="src" autocomplete="off"><option value="">Every source</option><option value="auto">Auto</option><option value="taken">Taken</option><option value="missed">Missed</option></select></label>` +
      `<button class="btn" id="dismissedBtn" type="button" hidden>Dismissed <span class="count" id="dismissedCount"></span></button>` + common;
    syncFilterControls();
  } else t.innerHTML = common;
}
const srcKind = (r) => sourceInfo(r).kind;
// the lesson of a closed journal trade (engine/trade-story.js lessonOf): good, slop, improvable or normal
const lessonOfRow = (r) => { const e = journalById[r.key]; return e && typeof NexusTradeStory !== "undefined" ? NexusTradeStory.lessonOf(e) : null; };
function historyRows(rows) {
  const q = viewState.q.trim().toLowerCase();
  return rows.filter((r) => {
    if (viewState.coin && r.coin !== viewState.coin) return false;
    if (viewState.exit && r.exitKind !== viewState.exit) return false;
    if (viewState.src && srcKind(r) !== viewState.src) return false;
    if (viewState.lesson) { const l = lessonOfRow(r); if (!l || l.kind !== viewState.lesson) return false; }
    if (!q) return true;
    const e = journalById[r.key] || {};
    return [r.coin, r.pattern, SESS_NAME[r.sess] || r.sess, e.entryNote, e.exitNote, r.afterExit && r.afterExit.text].join(" ").toLowerCase().includes(q);
  });
}

function totalsHtml(view, rows, now) {
  const chip = (v, k, cls) => `<span class="chip"><b class="${cls || ""}">${v}</b> ${k}</span>`;
  const tone = (n) => (n > 0 ? "pos" : n < 0 ? "neg" : "");
  if (view === "enter") {
    const forming = rows.filter((r) => r.forming).length, ready = rows.length - forming;
    return chip(ready, ready === 1 ? "setup ready" : "setups ready") + (forming ? chip(forming, "forming", "forming") : "");
  }
  if (view === "open") {
    const r = rows.map((x) => pnlOf(x, now)).filter((v) => v && Number.isFinite(v.r)).reduce((a, v) => a + v.r, 0);
    return chip(rows.length, rows.length === 1 ? "trade running" : "trades running") + (rows.length ? chip(pnlR(r), "if all closed now", tone(r)) : "");
  }
  const rs = rows.map((r) => r.rMultiple).filter(Number.isFinite);
  const parts = [chip(rows.length, rows.length === 1 ? "trade" : "trades")];
  if (rs.length) { const tot = rs.reduce((a, b) => a + b, 0); parts.push(chip(pnlR(tot), "total", tone(tot))); }
  if (rs.length) { const avg = rs.reduce((a, b) => a + b, 0) / rs.length; parts.push(chip(pnlR(avg), "per trade", tone(avg))); }
  return parts.join(" ");
}

// Several trades on one coin in one day stay apart: each gets its number of the day (#1, #2) next to the coin.
let tradeTags = new Map();
function refreshTradeTags(C) {
  const rows = [...C.enter, ...C.open, ...C.history];
  tradeTags = NexusJournalRules.dayNumbers(rows, confirmedAt);
}

let scanning = false;
function renderList() {
  const now = Date.now(), C = classify(now);
  refreshTradeTags(C);
  const rows = liveView === "history" ? historyRows(C.history) : liveView === "enter" ? C.forming.concat(C.enter) : C[liveView];
  renderedRows = new Map(rows.map((r) => [r.key, r]));
  renderTools();
  const dBtn = $("dismissedBtn");
  if (dBtn) { dBtn.hidden = !dismissedIds.size; setText($("dismissedCount"), String(dismissedIds.size)); }
  setHTML($("viewTotals"), totalsHtml(liveView, rows, now));
  setText($("viewHint"), HINT[liveView]);
  const loading = scanning && lastResults.size === 0 && liveView === "enter";
  const empty = !liveTimer && !lastResults.size && liveView === "enter" ? "Press Start to scan the 15 coins. Setups you can enter appear here, ranked, with one alert each." : EMPTY[liveView];
  const sortNow = sortByView[liveView];
  let shown = rows;
  if (rows.length > viewState.shown) shown = sortRowsFor(rows, sortNow).slice(0, viewState.shown);
  const byTime = sortNow.id === "time", days = new Set(rows.map((r) => dayKeyOf(confirmedAt(r))));
  const grouped = byTime && (liveView === "history" || days.size > 1);
  const note = $("groupNote"), sortCol = !byTime && COLS[liveView].find((c) => c.id === sortNow.id);
  const noteText = liveView !== "enter" && sortCol && days.size > 1 ? `Days are not shown while the list is sorted by ${sortCol.label.toLowerCase()}. Sort by time to group the trades by day.` : "";
  if (note.hidden === !!noteText) note.hidden = !noteText;
  setText(note, noteText);
  document.querySelectorAll("#viewPanel .tbl-wrap").forEach((w) => { const on = w.dataset.for === liveView; if (w.hidden === on) w.hidden = !on; });
  tables[liveView].render(shown, { view: liveView, selectedKey: detailRow && detailRow.key, sort: sortNow, empty, loading, now, grouped, dim: liveView === "enter" ? (r) => r.trust === "skip" : null, groupStats: grouped ? dayStats(rows, listGroup) : null });
  renderMore(rows.length, shown.length);
  syncWatch();
  const counts = { enter: C.enter.length + C.forming.length, open: C.open.length, history: C.history.length };
  document.querySelectorAll("[data-count]").forEach((el) => setText(el, counts[el.dataset.count] ? String(counts[el.dataset.count]) : ""));
  rememberFrame(counts);
}
// The next reload paints the toolbar, the hint and the tab counts from the last render before the app starts (the script at the
// end of index.html), so nothing moves when the app fills them in. Per list, only written when it changed.
let frameSig = "";
function rememberFrame(counts) {
  const f = { totals: $("viewTotals").innerHTML, tools: $("viewTools").innerHTML, hint: $("viewHint").textContent, counts };
  const sig = liveView + JSON.stringify(f);
  if (sig === frameSig) return;
  frameSig = sig;
  try { const all = JSON.parse(localStorage.getItem("nexusFrame") || "{}"); all[liveView] = f; localStorage.setItem("nexusFrame", JSON.stringify(all)); } catch (e) { /* storage full or blocked */ }
}
function sortRowsFor(rows, sort) {
  const c = sort && COLS[liveView].find((x) => x.id === sort.id);
  if (!c || !c.sort) return rows;
  return rows.slice().sort((a, b) => { const x = c.sort(a), y = c.sort(b); return sort.dir * (typeof x === "string" ? x.localeCompare(y) : (x > y) - (x < y)); });
}
function renderMore(total, shown) {
  let wrap = $("moreWrap");
  if (!wrap) {
    $("viewPanel").insertAdjacentHTML("beforeend", '<div class="more" id="moreWrap" hidden><span id="moreNote"></span><button class="btn" id="showMoreBtn" type="button">Show more</button></div>');
    wrap = $("moreWrap");
    $("showMoreBtn").addEventListener("click", () => { viewState.shown += PAGE; renderList(); });
  }
  const more = total > shown;
  if (wrap.hidden === more) wrap.hidden = !more;
  if (more) { setText($("moreNote"), `Showing ${shown} of ${total} trades`); setText($("showMoreBtn"), `Show ${Math.min(PAGE, total - shown)} more`); }
}

// The killzone clock: three cards, no trades in them.
function renderStrip() {
  const now = Date.now(), cards = NexusScan.buildBoard(now, [], []), C = classified || classify(now);
  const html = cards.map((c) => {
    // what this killzone has today: setups you can enter, forming ones and trades that run
    const inKz = (r) => r.sess === c.sess && confirmedAt(r) >= c.start && confirmedAt(r) < c.end + 60000;
    const ready = C.enter.filter(inKz).length, forming = C.forming.filter((r) => r.sess === c.sess).length, running = C.open.filter(inKz).length;
    const counts = [ready ? `<b>${ready}</b> ready` : "", forming ? `<b class="forming">${forming}</b> forming` : "", running ? `<b>${running}</b> running` : ""].filter(Boolean).join(" · ") || (c.status === "upcoming" ? "" : "no setups yet");
    const s = c.status === "active" ? "Active, " + c.countdownText : c.countdownText[0].toUpperCase() + c.countdownText.slice(1);
    const f = c.status === "active" ? Math.min(1, Math.max(0, (now - c.start) / (c.end - c.start))) : c.status === "finished" ? 1 : 0;
    return `<article class="kz ${c.status}" aria-label="${esc(c.name)}"><h3>${esc(c.name)}</h3><p class="t">${c.startText} to ${c.endText}<span class="tz"> Berlin</span></p><p class="s">${esc(s)}</p><p class="c">${counts || "&nbsp;"}</p><div class="bar" aria-hidden="true"><span style="width:${(f * 100).toFixed(1)}%"></span></div></article>`;
  }).join("");
  setHTML($("kzBoard"), html);
}
const renderAll = () => { classified = null; renderStrip(); renderList(); if (!$("progressTab").hidden && progressData) renderProgress(); };

// ---------------------------------------------------------------- the socket: live candles and live prices
const chart = new CandleChart($("chartWrap"));
// The trades being watched: the ones not closed yet, and the one open in the panel.
function watchedRows() {
  const C = classify(Date.now()), rows = [...C.enter, ...C.open];
  if (detailRow && !detailRow.pending && !detailRow.backtest && !rows.some((x) => x.key === detailRow.key)) rows.push(detailRow);
  return rows;
}
// A price at a level closes the trade at once. The table, the panel and the journal follow within a moment.
let touchTimer = 0, touchSig = "";
function scheduleTouchCheck() {
  if (touchTimer) return;
  touchTimer = setTimeout(() => {
    touchTimer = 0;
    classified = null;
    const now = Date.now(), C = classify(now);
    const sig = [...C.enter, ...C.open, ...C.history.slice(0, 40)].map((r) => r.key + ":" + r.outcome).join(",");
    if (sig === touchSig) return;
    touchSig = sig;
    renderList();
    if (detailRow) { const row = findRow(detailRow.key); if (row) { detailRow = row; drawerContent(row); drawChart(); } }
    for (const r of C.history) {
      const je = journalById[r.key];
      if (!je || je.status !== "open") continue;
      announceResolved({ id: r.key, coin: r.coin, dir: r.dir, target: r.target, stop: r.stop, outcome: r.outcome, source: je.source, taken: je.taken, exitKind: r.exitKind });
      settleSoon();
    }
  }, 300);
}
let settleTimer = 0;
function settleSoon() { if (settleTimer) return; settleTimer = setTimeout(() => { settleTimer = 0; settleOpenTrades(); }, 800); }
// A trade you took is closed at its stop or take profit: one toast and one desktop notification, whichever part of the page sees it first.
const announced = new Set();
function announceResolved(e) {
  if (!e || NexusJournalRules.isAuto(e) || e.taken === false || (e.outcome !== "win" && e.outcome !== "loss")) return;
  const kind = e.exitKind || (e.outcome === "win" ? "target" : "stop"), mark = e.id + "|" + kind;
  if (announced.has(mark)) return;
  announced.add(mark);
  const win = kind === "target", side = e.dir === 1 ? "long" : "short", price = win ? e.target : e.stop;
  toast(`${win ? "Take profit" : "Stop loss"} hit: ${e.coin} ${side} at ${fmtPrice(price)}`, !win);
  notify(`${win ? "TAKE PROFIT" : "STOP LOSS"}: ${e.coin} ${side}`, `Price touched ${fmtPrice(price)}. The trade is closed.`);
}
const feed = KrakenFeed.create({
  onCandle(coin, tf, c) { storeCandle(coin, tf, c); if (detailRow && !detailRow.backtest && detailRow.coin === coin && chartTf === tf) drawChart(); if (tf === "5m") scheduleTouchCheck(); },
  onPrice(coin, price) { livePrice.set(coin, { price, time: Date.now() }); schedulePnl(coin); scheduleTouchCheck(); if (detailRow && detailRow.coin === coin) schedulePaintStatus(); },
  onState() { renderFeedState(); },
  onResume(ch) { if (ch) refreshChartTail(); },
  poll() { refreshChartTail(); },
});
let watchSig = "";
function syncWatch() {
  const coins = [...new Set(watchedRows().map((r) => r.coin))].sort(), sig = coins.join(",");
  if (sig !== watchSig) { watchSig = sig; feed.setWatch(coins); }
}
const FEED_UI = { connecting: ["busy", "Connecting…"], live: ["on", "Live"], reconnecting: ["warn", "Reconnecting…"], polling: ["busy", "Polling every 5 seconds"], paused: ["", "Paused"], off: ["", ""] };
function renderFeedState() {
  const show = !!(detailRow && !detailRow.backtest && !isFrozen(detailRow)) && feed.state !== "off";
  $("chartLive").hidden = !show;
  if (!show) return;
  // A closed trade is never "Live": its candles only keep coming to judge the stop or the take profit.
  const closed = detailRow.outcome === "win" || detailRow.outcome === "loss" || detailRow.outcome === "breakeven";
  let [cls, txt] = FEED_UI[feed.state] || ["", ""];
  if (closed) { cls = ""; txt = Number.isFinite(detailRow.resolvedTime) ? `Closed. Checking after the exit until ${berlinHM(detailRow.resolvedTime + MS5_UI + NexusAfterExit.followMsOf(detailRow.exitKind))}` : "Closed"; }
  const d = $("chartLiveDot"), c = "dot " + cls + (cls === "busy" ? " pulse" : "");
  if (d.className !== c) d.className = c;
  setText($("chartLiveTxt"), txt); $("chartLive").title = txt;
}

// ---------------------------------------------------------------- chart data: only the range a trade needs
// A closed trade whose follow-up is over has a fixed end, so its chart is loaded once and never grows, even a year later.
// a backtest trade is history too: its chart ends a few hours after its exit
const isFrozen = (r) => !!(r && (r.backtest || (r.afterExit && Number.isFinite(r.afterExit.endAt))));
const chartEndOf = (r, now) => (r.backtest ? Math.min(now, (Number.isFinite(r.resolvedTime) ? r.resolvedTime : confirmedAt(r)) + 6 * 3600000) : isFrozen(r) ? r.afterExit.endAt : now);
const chartData = new Map(); // `${key}|${tf}` -> { bars, at, frozen, gone }
const chartLoading = new Set();
const chartFailed = new Map(); // chart key -> when its last load failed: no new request for 15 seconds, so a dead server is not hammered
// The other timeframes a chart needs (for the Nexus drawings and the Market Direction Table) are the same for every timeframe
// of a trade, so they are loaded once per trade and shared; a running trade refreshes them at most every 20 seconds.
const chartAux = new Map(); // trade key -> { promise, at, frozen }
function auxFor(r, to, frozen) {
  const hit = chartAux.get(r.key);
  if (hit && (hit.frozen || Date.now() - hit.at < 20000)) return hit.promise;
  const DAY = 86400000, get = (t2, from) => storeCandles(r.coin, t2, from, to, !frozen).then((x) => x.bars).catch(() => []);
  // enough of every timeframe for the Market Direction Table too (Weekly from 400 Daily candles, 4H 90 days, 15m and 5m the last days)
  // and genuine Kraken 1m candles (never built from 5m) for the table's 1m row: Kraken keeps about 12 hours of 1m, the store keeps them from then on
  const promise = Promise.all([get("1h", to - 30 * DAY), get("4h", to - 90 * DAY), get("1d", to - 400 * DAY), get("15m", to - 4 * DAY), get("5m", to - 1.5 * DAY), get("1m", to - 0.5 * DAY)])
    .then(([h1, h4, d, m15, m5, m1]) => ({ h1, h4, d, w: weeksOf(d), m15, m5, m1 }));
  chartAux.set(r.key, { promise, at: Date.now(), frozen });
  return promise;
}
function chartBars(r, tf) {
  if (r.backtest && btBars[`${r.coin}|${tf}`]) return btBars[`${r.coin}|${tf}`]; // a browser run keeps its candles; a server run loads them from the store
  const k = r.key + "|" + tf, d = chartData.get(k), now = Date.now();
  const stale = !d || (!d.frozen && now - d.at > 20000);
  if (stale) loadChart(r, tf);
  if (!d) return [];
  return d.frozen ? d.bars : withLive(d.bars, r.coin, tf);
}
function loadChart(r, tf) {
  const k = r.key + "|" + tf;
  if (chartLoading.has(k) || !KRAKEN_PAIRS[r.coin] || !Number.isFinite(confirmedAt(r))) return;
  if (Date.now() - (chartFailed.get(k) || 0) < 15000) return;
  chartLoading.add(k);
  const now = Date.now(), frozen = isFrozen(r), rng = NexusAfterExit.chartRange(tf, confirmedAt(r), chartEndOf(r, now), now);
  const shown = () => detailRow && detailRow.key === r.key && chartTf === tf;
  if (!chartData.has(k) && shown()) chart.showMessage("Loading candles…");
  // The Nexus drawings need history before what is on screen (400 candles, like TradingView they settle on a longer history),
  // the 1H candles for the structure below 1H, and the 4H and Daily candles for the previous levels.
  const ms = CHART_TF_MS[tf];
  const work = () => Promise.all([storeCandles(r.coin, tf, rng.from - 400 * ms, rng.to, !frozen), auxFor(r, rng.to, frozen)]);
  (shown() ? Activity.run(`Loading the ${r.coin} chart`, work) : work())
    .then(([d, a]) => { chartFailed.delete(k); chartData.set(k, { bars: d.bars, aux: a, at: Date.now(), frozen, gone: d.gone, approx: d.approx }); })
    .catch(() => { chartFailed.set(k, Date.now()); if (!chartData.has(k) && shown()) chart.showMessage("Could not load candles for " + r.coin + ". Check that the server runs, then try again."); })
    .finally(() => {
      chartLoading.delete(k);
      if (shown()) { drawChart(); prefetchCharts(r); }
    });
}
// Once the chart shows, the other timeframes load quietly in the background, so switching timeframes is instant.
function prefetchCharts(r) {
  for (const t of Object.keys(CHART_TF_MS)) if (!chartData.has(r.key + "|" + t) && !(r.backtest && btBars[`${r.coin}|${t}`])) loadChart(r, t);
}
const CHART_TF_MS = { "1m": 60000, "5m": 300000, "15m": 900000, "1h": 3600000, "4h": 14400000, "1d": 86400000 };
// Weekly candles from Daily ones (a week starts Monday 00:00 UTC, like Kraken and TradingView).
function weeksOf(days) {
  const out = [];
  for (const b of days || []) {
    const dow = (new Date(b.time).getUTCDay() + 6) % 7, wk = b.time - dow * 86400000;
    const w = out[out.length - 1];
    if (w && w.time === wk) { w.high = Math.max(w.high, b.high); w.low = Math.min(w.low, b.low); w.close = b.close; }
    else out.push({ time: wk, open: b.open, high: b.high, low: b.low, close: b.close });
  }
  return out;
}
// A refill (the tab is back, or polling while the socket is blocked) must reach the server: the short request cache and the
// shared helper candles of this coin are dropped first.
function refreshChartTail() {
  const d = detailRow && !detailRow.backtest && !isFrozen(detailRow) && chartData.get(detailRow.key + "|" + chartTf);
  if (!d) return;
  for (const k of [...storeHits.keys()]) if (k.startsWith(detailRow.coin + "|")) storeHits.delete(k);
  chartAux.delete(detailRow.key);
  d.at = 0; drawChart();
}
// The candles of a timeframe are spaced exactly one candle apart (gaps are wider, never narrower). Anything else is another timeframe's data.
function barsMatchTf(bars, tf) {
  const ms = CHART_TF_MS[tf];
  if (!ms) return true;
  let min = Infinity;
  for (let i = 1; i < Math.min(bars.length, 120); i++) { const dt = bars[i].time - bars[i - 1].time; if (dt > 0 && dt < min) min = dt; }
  return min === Infinity || (min >= ms && min % ms === 0); // sparse data (a stored 1m with gaps) is fine, another timeframe spaced closer or off the grid is not
}
function drawChart() {
  if (!detailRow) return;
  const frozen = detailRow.backtest || isFrozen(detailRow);
  feed.setChart(frozen ? null : detailRow.coin, chartTf); renderFeedState();
  const bars = chartBars(detailRow, chartTf);
  const d = chartData.get(detailRow.key + "|" + chartTf);
  // the tab already says this timeframe: never leave the previous timeframe's candles on screen while these load
  if (bars.length < 2) { chart.showMessage(d ? (d.gone ? "No candles for this time: Kraken no longer keeps them and the backup source had none." : `No ${chartTf} candles for ${detailRow.coin} yet.`) : chartFailed.has(detailRow.key + "|" + chartTf) ? `Could not load ${chartTf} candles for ${detailRow.coin}. Check that the server runs, then switch timeframe to try again.` : "Loading candles…"); return; }
  if (!barsMatchTf(bars, chartTf)) { chartData.delete(detailRow.key + "|" + chartTf); chart.showMessage(`The ${chartTf} candles did not load correctly. Switch timeframe and back to try again.`); return; }
  const note = $("chartNote");
  if (note) note.hidden = !(d && d.approx);
  if (d && d.gone && bars.length < 20) { chart.showMessage("No candles for this time: Kraken no longer keeps them and the backup source had none."); return; }
  // a backtest trade has its higher timeframes from the backtest's own candles
  const c = detailRow.coin, aux = detailRow.backtest && btBars[c + "|1h"] ? { h1: btBars[c + "|1h"] || [], h4: btBars[c + "|4h"] || [], d: btBars[c + "|1d"] || [], w: weeksOf(btBars[c + "|1d"] || []) } : d && d.aux;
  chart.setShadows(shadowsFor(detailRow));
  chart.setData(bars, detailRow, chartTf, aux);
}

// ---------------------------------------------------------------- the trade panel
function renderChecklist(r) {
  const box = $("checklistBox");
  box.hidden = r.phase !== "enter";
  if (box.hidden) return;
  const now = Date.now(), items = [];
  const add = (ok, t) => items.push(`<li class="${ok ? "" : "warn"}">${t}</li>`);
  add(true, `Still valid: the killzone runs and price is close to the entry, ${Math.max(0, Math.ceil((NexusJournalRules.enterUntil(r, confirmedAt(r)) - now) / 60000))} minutes left.`);
  add(true, "No other trade on this coin is open.");
  add(netRR(r) >= 1.5 - 1e-6, `A win pays ${fmtNum(netRR(r), 2)}R (minimum 1.5R).`);
  if (r.rankWhy) { const ev = evidenceFor(r); add(!ev || ev.state !== "negative", `Rank #${r.rank}. ${esc(r.rankWhy)}${ev ? " " + esc(evidenceTip(r, ev)) : ""}`); }
  add(true, `Set the stop at ${fmtPrice(r.stop)} and the take profit at ${fmtPrice(r.target)} before you enter, then leave both alone.`);
  setHTML($("takeChecklist"), items.join(""));
}

function updateJournalUI(r) {
  const e = r.backtest || r.pending ? null : journalById[r.key], yours = isYours(e);
  const show = { notTakenBox: r.phase === "enter", openTradeInfo: !!e && e.status === "open" && yours, closedTradeInfo: !!e && e.status === "closed", detailEditBtn: !!e, detailDeleteBtn: !!e, detailSep: !!e };
  for (const [id, v] of Object.entries(show)) $(id).hidden = !v;
  renderChecklist(r);
  if (!e) return;
  const thumb = (img, p) => { img.hidden = !p; if (img.parentElement.parentElement.classList.contains("thumbs")) img.parentElement.hidden = !p; const src = p ? "/" + p + "?t=" + (e.editedAt || e.openedAt || 0) : ""; if (p && img.getAttribute("src") !== src) img.src = src; };
  if (e.status === "open") {
    setText($("openedAtText"), (NexusJournalRules.isMissed(e) ? "Added by hand" : "You are in this trade") + (e.openedAt ? ", saved " + berlinFmt(e.openedAt * 1000, { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" }) + " Berlin." : "."));
    thumb($("entryThumb"), e.entryScreenshot);
    setText($("entryNoteDisplay"), e.entryNote || "");
    return;
  }
  const verdict = [afterExitText(e, e.resolvedTime, e.exitKind), e.followedRules === false ? "Rules were broken." : ""].filter(Boolean).join(" ");
  $("closedBanner").className = "banner";
  $("closedBanner").hidden = !verdict;
  setText($("closedBanner"), verdict);
  thumb($("closedEntryThumb"), e.entryScreenshot); thumb($("closedExitThumb"), e.exitScreenshot);
  setText($("closedNotes"), [e.entryNote && "Entry: " + e.entryNote, e.exitNote && "Exit: " + e.exitNote].filter(Boolean).join("\n"));
}

// ---------------------------------------------------------------- the status banner and the rule checks in the trade panel
const pctFrom = (p, level) => fmtNum((Math.abs(p - level) / p) * 100, 2) + "%";
function statusView(r, journal) {
  const now = Date.now();
  if (r.pending) return { tone: "wait", pill: "Forming", head: "Forming, nothing to enter yet", sub: "The confirmation candle has not closed. The entry, stop and take profit appear when it does." };
  const closedJ = journal && journal.status === "closed" ? journal : null;
  const outcome = closedJ ? closedJ.outcome : r.outcome;
  const rM = closedJ ? closedJ.rMultiple : r.rMultiple;
  const money = Number.isFinite(rM) ? pnlR(rM) : "";
  const kind = closedJ ? NexusJournalRules.exitKindOf(closedJ) : outcome === "win" ? "target" : outcome === "loss" ? "stop" : null;
  const at = Number.isFinite(r.resolvedTime) ? ` in the 5 minute candle of ${fmtBerlin(r.resolvedTime)} Berlin` : "";
  // The trade is closed. What follows is only the check of the stop or the target, said as such so it never reads as running.
  const after = r.afterExit && r.afterExit.text ? " " + afterExitText(r, r.resolvedTime, kind)
    : !r.backtest && Number.isFinite(r.resolvedTime) && kind ? ` The trade is closed. Until ${berlinHM(r.resolvedTime + MS5_UI + NexusAfterExit.followMsOf(kind))} Berlin the Cockpit records what price does next, as facts.` : "";
  if (kind === "target") return { tone: "win", pill: "Take profit", head: `Take profit hit${money ? ", " + money : ""}`, sub: (r.backtest ? "Backtest result." : `Price touched the take profit${at}.`) + after };
  if (kind === "stop") return { tone: "loss", pill: "Stop loss", head: `Stop loss hit${money ? ", " + money : ""}`, sub: (r.backtest ? "Backtest result." : `Price touched the stop${at}.`) + after };
  if (outcome && outcome !== "open") return { tone: "idle", pill: "Closed", head: `Closed${money ? ", " + money : ""}`, sub: (closedJ && closedJ.exitNote) || "Closed by hand." };
  if (r.backtest) return { tone: "run", pill: "Still open", head: "Still open at the end of the data", sub: "Price did not touch the stop or the take profit in the data." };
  if (r.blockedBy && NexusJournalRules.isKillzoneFull(r.blockedBy)) return { tone: "idle", pill: "Skipped", head: "Skipped: 3 coins were already traded in this killzone", sub: "At most 3 coins per killzone, because coins move together. This setup is kept for the review, it was never shown or alerted." };
  if (r.blockedBy) return { tone: "idle", pill: "Skipped", head: `Skipped: another ${r.coin} trade was still open`, sub: "One trade per coin. This setup is kept for the review, it was never shown or alerted." };
  const pv = pnlOf(r, now), pr = priceFor(r.coin), pnl = pv ? pnlUsdOrR(pv) : "";
  const near = pr ? `${pnl ? `If closed now: ${pnl}. ` : ""}Price ${fmtPrice(pr.price)}, ${pctFrom(pr.price, r.stop)} from the stop, ${pctFrom(pr.price, r.target)} from the take profit.` : "Waiting for the live price.";
  const stacked = r.stacked ? " Another trade on this coin was already open when you entered." : "";
  if (isYours(journal)) return { tone: "run", pill: "Running", head: "You are in this trade", sub: near + stacked, pnl };
  if (r.phase === "enter") return { tone: "run", pill: `#${r.rank || 1} Enter now`, head: `Enter now, ${Math.ceil((NexusJournalRules.enterUntil(r, confirmedAt(r)) - now) / 60000)} minutes left`, sub: near, pnl };
  const away = NexusJournalRules.enterUntil(r, confirmedAt(r)) > now;
  return { tone: "idle", pill: "Open", head: "Open, the Enter now window has ended", sub: "Do not chase it. It runs until price touches the stop or the take profit. " + near, pnl };
}
const pnlUsdOrR = (v) => (Number.isFinite(v.usd) ? pnlUsd(v.usd) : pnlR(v.r));
function paintStatus(r) {
  if (!r) return;
  const v = statusView(r, r.backtest ? null : journalById[r.key]), el = $("dStatus"), pill = $("dPill");
  const cls = "d-status " + v.tone;
  if (el.className !== cls) el.className = cls;
  if ((el.dataset.pnl || "") !== (v.pnl || "")) el.dataset.pnl = v.pnl || "";
  setHTML(el, `<p class="hd">${esc(v.head)}</p><p class="sb">${esc(v.sub)}</p>`);
  const pc = "pill " + v.tone;
  if (pill.className !== pc) pill.className = pc;
  pill.hidden = false; setText(pill, v.pill);
}
let statusPaintQueued = false;
function schedulePaintStatus() {
  if (statusPaintQueued || !detailRow) return;
  statusPaintQueued = true;
  requestAnimationFrame(() => { statusPaintQueued = false; if (detailRow) paintStatus(findRow(detailRow.key) || detailRow); });
}
// One line on why a setup has its grade.
function gradeWhyText(r) {
  const c = r.confluences || [], retest = !!r.zone && r.zone.kind === "level";
  return !c.length ? `Graded ${r.grade || "A"}.` : retest ? (r.grade === "A+" ? "Graded A+ because the Daily, 4H and 1H swings all agree." : "Graded A because not all of the Daily, 4H and 1H swings agree.")
    : (r.grade === "A+" ? "Graded A+ because the 4H swing is not with the trade." : "Graded A because the 4H swing agrees with the trade.");
}
// The rules a setup passed, in the order the Cockpit checks them. A trade added by hand shows what the Cockpit worked out for it.
// The checks of a killzone system trade (engine 2026-09-25-a): every check of its setup with pass or fail, then its Nexus group.
function systemChecksFor(r, snap) {
  const checks = r.checks || (snap && snap.checks), name = r.setupName || (snap && snap.setupName), group = r.group || (snap && snap.group);
  if (!Array.isArray(checks) || !checks.length) return null;
  const cap = (t) => t.charAt(0).toUpperCase() + t.slice(1) + ".";
  const out = [[true, `${name || "The setup"} formed inside the ${SESS_NAME[r.sess] || r.sess || ""} killzone, after its first 30 minutes${Number.isFinite(confirmedAt(r)) ? `, confirmed at ${fmtBerlin(confirmedAt(r))} Berlin` : ""}.`]];
  for (const c of checks) out.push([!!c.pass, cap(c.text)]);
  out.push([!Number.isFinite(r.rewardR) || netRR(r) >= 1.5 - 1e-6, `A win pays ${fmtNum(netRR(r), 2)}R, the minimum is 1.5R.`]);
  if (group) out.push([true, `Nexus group: ${group}.`]);
  if (r.blockedBy) out.push([false, NexusJournalRules.isKillzoneFull(r.blockedBy) ? "3 coins were already traded in this killzone, so the Cockpit skipped it." : "Another trade on this coin was still open, so the Cockpit skipped it."]);
  return out;
}
function ruleChecksFor(r) {
  const je = journalById[r.key], snap = je && je.snapshot;
  const sys = systemChecksFor(r, snap);
  if (sys) return sys;
  if (snap && snap.classified) {
    const k = snap.classified;
    return [...(k.why || []).map((t) => [true, t]), ...(k.blockers || []).map((t) => [false, t])];
  }
  if (r.pending || !r.zone) return [];
  const c = r.confluences || [], has = (t) => c.includes(t), z = r.zone, retest = z.kind === "level";
  const tf = r.execTf === "m15" ? "15m" : "5m", sess = SESS_NAME[r.sess] || r.sess || "the";
  const out = [];
  out.push([true, `The setup formed inside the ${sess} killzone.`]);
  out.push([true, retest ? `Price broke and held the ${zoneText(z, r.dir)}, then came back to it.` : `Price swept the ${zoneText(z, r.dir)}.`]);
  out.push([true, `A ${tf} ${z.chochType || "CHoCH"} closed ${retest ? "in the break direction" : "back inside the previous range"}${Number.isFinite(confirmedAt(r)) ? ` at ${fmtBerlin(confirmedAt(r))} Berlin` : ""}.`]);
  out.push([true, retest ? "The 15m EMA at the start of the killzone and the 1H swing agree with the trade." : (has("1H swing agrees") || !c.length ? "The 1H swing agrees, and neither the 15m nor the 5m EMA is against the trade." : "The 1H swing and the EMAs allowed the trade.")]);
  out.push([true, gradeWhyText(r)]);
  out.push([!Number.isFinite(r.rewardR) || netRR(r) >= 1.5 - 1e-6, `A win pays ${fmtNum(netRR(r), 2)}R, the minimum is 1.5R.`]);
  if (r.blockedBy) out.push([false, NexusJournalRules.isKillzoneFull(r.blockedBy) ? "3 coins were already traded in this killzone, so the Cockpit skipped it." : "Another trade on this coin was still open, so the Cockpit skipped it."]);
  return out;
}
function renderRuleChecks(r) {
  const items = ruleChecksFor(r);
  setHTML($("ruleChecks"), items.map(([ok, t]) => `<li class="${ok ? "pass" : "fail"}"><span class="mark" aria-hidden="true"></span><span>${esc(t)}</span><span class="sr">${ok ? "Passed" : "Not met"}</span></li>`).join(""));
}

function drawerContent(r) {
  rowStore.set(r.key, r);
  setText($("dTitle"), `${r.coin} ${r.dir === 1 ? "long" : "short"}${r.grade && r.grade !== "-" ? ", " + r.grade : ""}${r.pending ? ", forming" : ""}`);
  setText($("dSub"), r.pending ? `${r.pattern}, ${SESS_NAME[r.sess] || r.sess}, now` : `${r.pattern || "-"}, ${SESS_NAME[r.sess] || r.sess || "-"}, ${fmtBerlin(confirmedAt(r))} Berlin`);
  const copy = (k) => (r.pending ? "" : `<button class="icon-btn sm" type="button" data-copy="${k}" data-rowkey="${esc(r.key)}" aria-label="Copy ${k === "target" ? "take profit" : k === "stop" ? "stop loss" : "entry"}" data-tip="Copy">${icon("copy", "sm")}</button>`);
  const stopSub = r.pending ? `beyond the ${r.zone.kind === "level" ? "retest wick" : "sweep"}` : `${pct(r.entry, r.stop)} ${r.dir === 1 ? "below" : "above"} entry, 1R risk`;
  const tpSub = r.pending ? `${NexusDetector.effectiveOptions().fixedRR}R` : `${pct(r.target, r.entry)} ${r.dir === 1 ? "above" : "below"} entry` + (Number.isFinite(r.rewardR) ? `, ${fmtNum(netRR(r), 1)}R` : "");
  setHTML($("dPrices"),
    `<div class="p"><div class="k"><span>Entry</span>${copy("entry")}</div><span class="v">${r.pending ? "-" : fmtPrice(r.entry)}</span><span class="s">${r.pending ? "when it confirms" : r.waiting ? `limit order, waits for the retest until ${berlinFmt(r.limitUntil, { hour: "2-digit", minute: "2-digit" })} Berlin` : "at the candle close"}</span></div>` +
    `<div class="p stop"><div class="k"><span>Stop loss</span>${copy("stop")}</div><span class="v">${r.pending ? "-" : fmtPrice(r.stop)}</span><span class="s">${stopSub}</span></div>` +
    `<div class="p tp"><div class="k"><span>Take profit</span>${copy("target")}</div><span class="v">${r.pending ? "-" : fmtPrice(r.target)}</span><span class="s">${tpSub}</span></div>`);
  const meta = [];
  if (!r.pending) {
    // Setup validity is expressed in price distance and R. Account dollars are
    // optional display data and never participate in detector or ranking logic.
    if (Number.isFinite(r.rewardR)) meta.push(`Reward to risk: ${fmtNum(r.rewardR, 2)}R`);
  }
  if (r.sess) meta.push(`${SESS_NAME[r.sess] || r.sess} killzone`);
  meta.push(sourceInfo(r).title);
  setHTML($("dMeta"), meta.map((m) => `<span>${esc(m)}</span>`).join(""));
  // Why the stop and target are where they are (2026-09-28: this was computed by the engine on every qualified setup but
  // never shown or saved before). The killzone system's rule is fixed, so it gets a plain-language fallback here instead of
  // repeating one sentence on every one of its trades in the engine; the provisional candidates each carry their own reason.
  const isSystem = r.styleId === "killzone-system" || r.setupId === "killzone-system";
  const stopWhy = !r.pending ? (r.stopRationale || (isSystem ? "the Nexus protected level: the extreme of the leg that broke and held" : null)) : null;
  const targetWhy = !r.pending ? (r.targetRationale || (isSystem ? "a fixed 2.5R: this is what the killzone system's own four-year backtest was built and proven on, not a level" : null)) : null;
  setHTML($("dWhy"), [stopWhy ? `<p><b>Why this stop:</b> ${esc(stopWhy)}.</p>` : "", targetWhy ? `<p><b>Why this target:</b> ${esc(targetWhy)}.</p>` : ""].join(""));
  paintStatus(r);
  renderRuleChecks(r);
  const words = describe(r), hasChecks = ruleChecksFor(r).length > 0;
  setText($("dText"), hasChecks ? words.split("\n").slice(1).join("\n") : words);
  $("detailCopyBtn").hidden = !!r.pending;
  renderTv(r);
  updateJournalUI(r);
  renderWhatHappened(r);
  renderStory(r);
  renderWhatIf(r);
  renderAiPost(r);
  paintExitPreview();
}

// The journal in words (engine/trade-story.js): what the Cockpit saw at the entry, what had changed at the exit, what to learn.
function renderStory(r) {
  const e = r && !r.pending && !r.backtest && typeof journalById !== "undefined" ? journalById[r.key] : null;
  const box = $("storyBox");
  if (!e || typeof NexusTradeStory === "undefined") { box.hidden = true; return; }
  const s = NexusTradeStory.storyOf(e), li = (list) => list.map((t) => `<li>${esc(t)}</li>`).join("");
  // Facts only: no lesson, no verdict about the stop or the target. The after-exit sentence is in the banner above, as facts.
  s.learn = [];
  if (e.afterExit && e.afterExit.text) s.exit = s.exit.filter((t) => t !== e.afterExit.text);
  box.hidden = false;
  setHTML($("storyEntry"), li(s.entry.length ? s.entry : ["The Cockpit saved no market picture for this trade."]));
  for (const [k, list] of [["Exit", s.exit], ["Learn", s.learn]]) { $("story" + k + "H").hidden = !list.length; $("story" + k).hidden = !list.length; setHTML($("story" + k), li(list)); }
}

// The after-exit sentence, rebuilt from the saved verdict so trades saved with the older wording also read as plain facts.
function afterExitText(e, resolvedTime, exitKind) {
  const a = e && e.afterExit; if (!a) return "";
  const T = NexusAfterExit.VERDICT_TEXT[a.verdict];
  if (!T || !Number.isFinite(a.verdictAt) || !Number.isFinite(resolvedTime)) return a.text || "";
  const ms = Math.max(0, a.verdictAt - resolvedTime), m = Math.round(ms / 60000), dur = m < 60 ? `${m} minutes` : `${Math.floor(m / 60)}h ${String(m % 60).padStart(2, "0")}m`;
  return T(dur, exitKind);
}
// What happened: from the entry to the exit, then after the exit until a verdict or 24 hours. Observations only.
function renderWhatHappened(r) {
  const box = $("autopsyBox");
  if (!r || r.pending || r.backtest) { box.hidden = true; return; }
  box.hidden = false;
  const say = (t) => { setHTML($("autopsyList"), `<li>${esc(t)}</li>`); setHTML($("autopsyStats"), ""); };
  const bars = fiveForRow(r, Date.now()), trade = { dir: r.dir, entry: r.entry, stop: r.stop, target: r.target, entryAt: confirmedAt(r) };
  if (bars.length < 2 || bars[0].time > trade.entryAt) { loadRowFive(r); return say(rowFiveLoading.has(r.key) ? "Loading candles…" : "Not enough candles yet"); }
  const a = NexusAfterExit.analyzeTrade(trade, bars, Date.now());
  if (!a.enough) return say(a.reason);
  const findings = a.findings.slice();
  if (r.afterExit && r.afterExit.text) findings.push(afterExitText(r, r.resolvedTime, r.exitKind));
  const item = (k, v) => `<div><dt>${k}</dt><dd>${esc(v)}</dd></div>`;
  const result = a.exit === "stop" ? `Stop after ${fmtHeld(a.minutesToResolution * 60000)}` : a.exit === "target" ? `Target after ${fmtHeld(a.minutesToResolution * 60000)}` : `Running ${fmtHeld(a.minutesToResolution * 60000)}`;
  setHTML($("autopsyList"), findings.map((f) => `<li>${esc(f)}</li>`).join(""));
  setHTML($("autopsyStats"), item("Best move", `${fmtNum(a.mfeR, 2)}R`) + item("Worst move", `${fmtNum(a.maeR, 2)}R`) +
    item("Stop width", a.stopDistanceInAtr !== null ? `${fmtNum(a.stopDistanceInAtr, 1)} ATR` : `${fmtNum(a.stopDistancePct, 2)}%`) + item("Result", result));
}

// ---------------------------------------------------------------- draw the position on TradingView
// The server keeps a record of the drawings this app made (cockpit/data/tv-drawings.json), so "Remove" only ever deletes our own.
const tvLocal = { drawn: {}, busy: new Set() };
async function loadTvDrawings() {
  try { tvLocal.drawn = (await (await fetch("/api/tradingview/drawings", { cache: "no-store" })).json()).drawings || {}; } catch (e) { tvLocal.drawn = {}; }
}
function setTvMessage(msg, isError) {
  const el = $("tvState");
  el.hidden = !msg; setText(el, msg || ""); el.style.color = isError ? "var(--neg)" : "";
}
function renderTv(r) {
  const btn = $("detailTvBtn"), rm = $("detailTvRemoveBtn"), drawn = !!tvLocal.drawn[r.key], busy = tvLocal.busy.has(r.key);
  btn.hidden = !!r.pending; rm.hidden = !!r.pending || !drawn; $("detailTvOpenBtn").hidden = !!r.pending || !drawn;
  btn.disabled = busy; btn.classList.toggle("busy", busy); btn.setAttribute("aria-busy", String(busy));
  const label = busy ? "Drawing on TradingView…" : drawn ? "Redraw on TradingView" : "Draw on TradingView";
  btn.setAttribute("aria-label", label); btn.setAttribute("data-tip", label + " (D)");
  btn.querySelector("use").setAttribute("href", busy ? "#i-loader" : "#i-chart");
  const lbl = btn.querySelector(".lbl"); if (lbl) setText(lbl, busy ? "Drawing…" : drawn ? "Redraw on TradingView" : "Draw on TradingView");
}
async function tvRequest(path, body) {
  const res = await fetch(path, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
  let data = {}; try { data = await res.json(); } catch (e) { /* empty body */ }
  if (!res.ok || data.ok === false) throw Object.assign(new Error(data.message || "TradingView did not accept the request."), { fix: data.fix || "", code: data.code || "" });
  return data;
}
async function drawOnTradingView(r, rowBtn) {
  if (!r || r.pending || !Number.isFinite(r.entry)) return toast("Nothing to draw yet. The entry, stop and take profit appear when the setup confirms.", true);
  if (tvLocal.busy.has(r.key)) return;
  tvLocal.busy.add(r.key);
  if (detailRow && detailRow.key === r.key) { renderTv(r); setTvMessage("Drawing on TradingView…"); }
  try {
    await Activity.run(`Drawing ${r.coin} on TradingView`, async () => {
      const data = await tvRequest("/api/tradingview/position", { key: r.key, coin: r.coin, tf: r.tf || "15m", dir: r.dir, entry: r.entry, stop: r.stop, target: r.target, time: confirmedAt(r) });
      tvLocal.drawn[r.key] = { id: data.entity_id, symbol: data.symbol, tf: r.tf };
      toast("Drawn on TradingView");
      if (detailRow && detailRow.key === r.key) setTvMessage(`Drawn on TradingView as ${data.symbol}. A win pays ${fmtNum(netRR(r), 2)}R.`);
      if (rowBtn) flashDone(rowBtn);
    }, rowBtn);
  } catch (err) {
    toast(err.message, true);
    if (detailRow && detailRow.key === r.key) setTvMessage(err.message + (err.fix ? " " + err.fix : ""), true);
  } finally {
    tvLocal.busy.delete(r.key);
    if (detailRow && detailRow.key === r.key) renderTv(r);
  }
}
async function removeFromTradingView(r) {
  if (!r || !tvLocal.drawn[r.key]) return;
  try {
    await Activity.run(`Removing the ${r.coin} drawing from TradingView`, () => tvRequest("/api/tradingview/remove", { key: r.key }), $("detailTvRemoveBtn"));
    delete tvLocal.drawn[r.key];
    toast("Removed from TradingView"); setTvMessage("");
  } catch (err) { toast(err.message, true); setTvMessage(err.message + (err.fix ? " " + err.fix : ""), true); }
  if (detailRow && detailRow.key === r.key) renderTv(r);
}
async function openInTradingView(r, btn) {
  if (!r || !tvLocal.drawn[r.key]) return;
  try { await Activity.run(`Opening ${r.coin} in TradingView`, () => tvRequest("/api/tradingview/open", { key: r.key, time: confirmedAt(r) }), btn || $("detailTvOpenBtn")); toast("Opened in TradingView"); }
  catch (err) { toast(err.message, true); setTvMessage(err.message + (err.fix ? " " + err.fix : ""), true); }
}
$("detailTvOpenBtn").addEventListener("click", () => detailRow && openInTradingView(detailRow));
$("detailTvBtn").addEventListener("click", () => detailRow && drawOnTradingView(detailRow));
$("detailTvRemoveBtn").addEventListener("click", () => detailRow && removeFromTradingView(detailRow));

function openDetail(r) {
  const fresh = !detailRow || detailRow.key !== r.key;
  detailRow = r;
  writeHash();
  const dlg = $("drawer"); if (!dlg.open) dlg.showModal();
  if (fresh) {
    $("tradeRiskPct").value = "0.33";
    setText($("takeStatus"), ""); setText($("closeStatus"), "");
    ["exitPriceInput", "exitScreenshotInput", "exitNoteInput"].forEach((id) => { $(id).value = ""; });
    $("followedRulesInput").checked = true;
    $("drawerBody").scrollTop = 0; setTvMessage("");
  }
  drawerContent(r);
  drawChart();
  renderList();
}
// The dialog gives focus back to the element that opened it and Escape closes it, this runs after either.
function closeDetail() { const dlg = $("drawer"); if (dlg.open) dlg.close(); else afterDetailClosed(); }
function afterDetailClosed() {
  const opened = !applying && history.state && history.state.trade;
  detailRow = null; feed.setChart(null, chartTf); renderFeedState(); renderList();
  if (opened) history.back(); // the entry that opening the trade added goes away, so Back never reopens a closed panel
  else writeHash("replace");
}
$("drawer").addEventListener("close", afterDetailClosed);
$("drawer").addEventListener("click", (e) => { if (e.target === $("drawer")) closeDetail(); });
function refreshDetail() {
  if (!detailRow) return;
  const row = findRow(detailRow.key);
  if (!row) return;
  detailRow = row; drawerContent(row); drawChart();
}

function findRow(key) {
  if (key.startsWith("bt|")) return btRows.find((x) => x.key === key) || null;
  const C = classify(Date.now()), hit = C.byKey.get(key);
  if (hit) return hit;
  const raw = journalById[key] ? journalToRow(journalById[key]) : scannedByKey.get(key) || (detLog[key] && logToRow(detLog[key])) || null;
  return raw ? resolveRow(raw) : null;
}

// Called by the journal code after a save or delete.
function afterJournalChange(key, deleted) {
  classified = null;
  saveJournalCache();
  if (detailRow && detailRow.key === key) {
    const row = deleted && !scannedByKey.has(key) && !detLog[key] ? null : findRow(key);
    if (row) { detailRow = row; drawerContent(row); drawChart(); } else closeDetail();
  }
  renderList();
}

// ---------------------------------------------------------------- events
function setView(v, push) {
  if (!VIEWS.includes(v)) v = "enter";
  if (v !== liveView) viewState.shown = PAGE;
  liveView = v; document.documentElement.dataset.view = v;
  document.querySelectorAll("#viewTabs button").forEach((x) => { const on = x.dataset.view === v; x.setAttribute("aria-selected", String(on)); x.tabIndex = on ? 0 : -1; if (on) $("viewPanel").setAttribute("aria-labelledby", x.id); });
  renderList();
  if (push !== false) writeHash();
}
$("viewTabs").addEventListener("click", (e) => { const b = e.target.closest("[data-view]"); if (b) setView(b.dataset.view); });
$("viewTabs").addEventListener("keydown", (e) => {
  const i = VIEWS.indexOf(liveView);
  const j = e.key === "ArrowRight" ? (i + 1) % VIEWS.length : e.key === "ArrowLeft" ? (i + VIEWS.length - 1) % VIEWS.length : e.key === "Home" ? 0 : e.key === "End" ? VIEWS.length - 1 : -1;
  if (j >= 0) { e.preventDefault(); setView(VIEWS[j]); document.querySelector(`#viewTabs [data-view="${VIEWS[j]}"]`).focus(); }
});
$("viewTools").addEventListener("input", (e) => {
  const map = { fSearch: "q", fCoin: "coin", fExit: "exit", fSrc: "src", fLesson: "lesson" }, k = map[e.target.id];
  if (!k) return;
  viewState.shown = PAGE; viewState[k] = e.target.value;
  renderList(); writeHash("replace");
});
$("viewTools").addEventListener("click", (e) => {
  if (e.target.closest("#exportBtn")) exportJournal(); else if (e.target.closest("#addTradeBtn")) openAddDialog(); else if (e.target.closest("#dismissedBtn")) openDismissed();
});
$("detailCloseBtn").addEventListener("click", closeDetail);
$("detailCopyBtn").addEventListener("click", () => detailRow && copyText(tradeText(detailRow), "the trade").then((ok) => { if (ok) flashDone($("detailCopyBtn")); }));
$("detailEditBtn").addEventListener("click", () => detailRow && openEdit(detailRow.key));
$("detailDeleteBtn").addEventListener("click", () => detailRow && openDelete(detailRow.key));
$("chartReset").addEventListener("click", () => chart.reset());
$("chartFit").addEventListener("click", () => chart.fitPrice());
// Indicator layers: each button turns one layer of the Nexus indicator on or off, remembered on this computer.
document.querySelectorAll(".layers .layer").forEach((b) => {
  b.setAttribute("aria-pressed", String(!!chartLayers[b.dataset.layer]));
  b.addEventListener("click", () => { const on = b.getAttribute("aria-pressed") !== "true"; b.setAttribute("aria-pressed", String(on)); setChartLayer(b.dataset.layer, on); chart.schedule(true); });
});
// The Indicators menu opens under its button; a click outside or Escape closes it (Escape then does not close the trade window).
function setLayersMenu(open) { $("layersPanel").hidden = !open; $("layersBtn").setAttribute("aria-expanded", String(open)); }
$("layersBtn").addEventListener("click", () => setLayersMenu($("layersPanel").hidden));
document.addEventListener("pointerdown", (e) => { if (!$("layersPanel").hidden && !e.target.closest(".layers-menu")) setLayersMenu(false); });
$("drawer").addEventListener("cancel", (e) => { if (!$("layersPanel").hidden) { e.preventDefault(); setLayersMenu(false); $("layersBtn").focus(); } });
function setChartTf(tf, focus) {
  chartTf = tf; writeHash("replace"); paintTfTabs();
  if (focus) { const b = document.querySelector(`#tfTabs button.tf[data-tf="${tf}"]`); if (b) b.focus(); }
  drawChart();
}
$("tfTabs").addEventListener("click", (e) => { const b = e.target.closest("button.tf"); if (b) setChartTf(b.dataset.tf); });
$("tfTabs").addEventListener("keydown", (e) => {
  const order = ["1m", "5m", "15m", "1h", "4h", "1d"], i = order.indexOf(chartTf);
  const n = e.key === "ArrowRight" ? (i + 1) % order.length : e.key === "ArrowLeft" ? (i + order.length - 1) % order.length : e.key === "Home" ? 0 : e.key === "End" ? order.length - 1 : -1;
  if (n >= 0) { e.preventDefault(); setChartTf(order[n], true); }
});
// Why a setup can no longer be taken, or "" when it can.
function takeBlocker(r, now) {
  const x = findRow(r.key) || resolveRow(r, now);
  if (journalById[r.key] && journalById[r.key].status === "closed") return "This trade is already closed. It can no longer be taken.";
  if (x.outcome === "win") return "Price already touched the take profit. It can no longer be taken.";
  if (x.outcome === "loss") return "Price already touched the stop loss. It can no longer be taken.";
  if (x.blockedBy) return NexusJournalRules.isKillzoneFull(x.blockedBy) ? "3 coins are already traded in this killzone. At most 3 per killzone." : `Another ${r.coin} trade is still open. One trade per coin.`;
  return "";
}
$("takeTradeBtn").addEventListener("click", async () => {
  const r = detailRow; if (!r || r.pending || r.backtest) return;
  const blocked = takeBlocker(r, Date.now());
  if (blocked) { setText($("takeStatus"), blocked); toast(blocked, true); return; }
  if (r.phase !== "enter" && !window.confirm("Price has moved away from the entry or the killzone is over. Taking it now is chasing. Take it anyway?")) return;
  try {
    await Activity.run(`Saving ${r.coin} as taken`, () => openJournalTrade(Object.assign({}, r), "", null), $("takeTradeBtn"));
    toast("Saved: you are in this trade"); afterJournalChange(r.key);
  } catch (err) { setText($("takeStatus"), err.message); toast(err.message, true); }
});
// Closed by hand before the stop or take profit: the exit price is enough, the result follows from it.
function manualExit(r, price) {
  const risk = Math.abs(r.entry - r.stop);
  if (!(price > 0) || !(risk > 0)) return null;
  const rMult = ((price - r.entry) * r.dir) / risk - (2 * NexusTradeState.FEE * r.entry) / risk;
  return { rMultiple: rMult, outcome: Math.abs(rMult) < 0.005 ? "breakeven" : rMult > 0 ? "win" : "loss" };
}
function paintExitPreview() {
  const r = detailRow, el = $("exitPreview"); if (!el) return;
  const m = r && manualExit(r, parseFloat($("exitPriceInput").value));
  setText(el, m ? `Result: ${pnlR(m.rMultiple)}` : "");
}
$("exitPriceInput").addEventListener("input", paintExitPreview);
$("confirmCloseBtn").addEventListener("click", async () => {
  const r = detailRow; if (!r) return;
  const price = parseFloat($("exitPriceInput").value), m = manualExit(r, price);
  if (!m) { setText($("closeStatus"), "Enter the price you closed at."); return; }
  try {
    const file = $("exitScreenshotInput").files[0];
    await Activity.run(`Closing ${r.coin}`, async () => closeJournalTrade(r.key, { outcome: m.outcome, rMultiple: m.rMultiple, exitPrice: price, note: $("exitNoteInput").value,
      screenshot: file ? await fileToBase64(file) : null, followedRules: $("followedRulesInput").checked }), $("confirmCloseBtn"));
    toast("Trade closed"); afterJournalChange(r.key);
  } catch (err) { setText($("closeStatus"), err.message); toast(err.message, true); }
});

// ---------------------------------------------------------------- scan loop
const scanBar = $("scanBar"), scanFill = scanBar.firstElementChild;
const setProgress = (f) => { scanFill.style.transform = `scaleX(${f})`; };
// One dot for the whole header (2026-09-28: there used to be a second "Alerts on/off" dot beside this one; the trader asked
// for one dot, not two). browserDotState is this tab's own scan tick (busy, on, warn, or "" when not started or stopped);
// watcherAlive/watcherProblem come from the background watcher (npm run watch), which is what actually delivers alerts and
// keeps journaling with this tab closed, so it decides the steady color even when this tab's own scan is idle. A busy tick
// on this tab still shows, since that is something happening right now; a watcher problem always wins, since that is the
// one thing that means alerts are not happening at all. Hover the dot for which one is true.
let browserDotState = "", watcherAlive = false, watcherProblem = false;
function renderDot() {
  const state = watcherProblem ? "warn" : browserDotState === "busy" ? "busy" : browserDotState === "warn" ? "warn" : (watcherAlive || browserDotState === "on") ? "on" : "";
  const d = $("liveDot"), c = "dot " + state + (state === "busy" ? " pulse" : "");
  if (d.className !== c) d.className = c;
}
const setLive = (state, text) => { browserDotState = state; renderDot(); setText($("liveStatus"), text); };
const yieldFrame = () => new Promise((r) => setTimeout(r, 0));
// One button: Start when idle, a spinner while starting, Stop while running.
function setStartState(state) {
  const b = $("liveToggleBtn"), lbl = b.querySelector(".lbl");
  b.classList.toggle("loading", state === "starting"); b.disabled = state === "starting";
  b.classList.toggle("primary", state !== "running");
  b.querySelector("use").setAttribute("href", state === "running" ? "#i-stop" : "#i-play");
  lbl.textContent = state === "starting" ? "Starting…" : state === "running" ? "Stop" : "Start";
  b.setAttribute("aria-busy", String(state === "starting"));
  b.setAttribute("aria-label", state === "running" ? "Stop the scan" : state === "starting" ? "Starting the scan" : "Start the scan");
}

async function liveTick() {
  if (liveBusy) return;
  liveBusy = true; scanning = true;
  const t0 = performance.now();
  const inputs = readLiveInputs(), opts = { fee: 0.0005, accountSize: inputs.accountSize, riskPct: inputs.riskPct };
  const failed = [];
  let done = 0, next = 0;
  const slow = () => performance.now() - t0 > 350; // a tick that only reads cached candles shows no progress at all
  async function scanOne(coin) {
    try {
      const r = await NexusScan.runCoin(coin, opts);
      lastResults.set(coin, r);
      for (const [tf, key] of [["m5", "5m"], ["m15", "15m"], ["h1", "1h"], ["h4", "4h"], ["d", "1d"]]) barsByCoinTf[`${coin}|${key}`] = r.data[tf];
      const lastFive = r.data.m5[r.data.m5.length - 1];
      if (lastFive) { scanPrice.set(coin, { price: lastFive.close, at: lastFive.time + MS5_UI }); schedulePnl(coin); }
    } catch (e) { console.warn("live scan failed for", coin, e); failed.push(coin); }
    done++;
    if (slow()) { scanBar.classList.add("on"); setProgress(Math.max(0.03, done / WATCHLIST.length)); setLive("busy", `Scanning ${done} of ${WATCHLIST.length} coins…`); }
    await yieldFrame();
  }
  const worker = async () => { while (next < WATCHLIST.length) await scanOne(WATCHLIST[next++]); };
  try {
    await Promise.all([worker(), worker(), worker()]);
    const fresh = [], scanned = new Map();
    for (const [coin, r] of lastResults) for (const s of r.setups) { const row = NexusScan.toUi(s, coin, opts); scanned.set(row.key, row); fresh.push(row); }
    const sig = fresh.map((r) => [r.key, r.outcome, r.resolvedTime, r.entry, r.stop, r.target].join(",")).join(";") + "|" + [...lastResults.values()].map((r) => r.data.m5[r.data.m5.length - 1].time).join(",");
    const changed = sig !== lastScanSig;
    if (changed) {
      lastScanSig = sig;
      scannedByKey.clear(); scanned.forEach((v, k) => scannedByKey.set(k, v));
      syncCandidateRows(); // the scan replaced the map: put the waiting candidate orders back
      classified = null;
      logRows(fresh);
      alertValidSetups();
      if (!watcher.alive) batchAutoJournal(null, { quiet: true }).then(() => { settleOpenTrades(); }).catch(() => {}); // the watcher journals and settles while it runs
    }
    lastCheckAt = Date.now();
    window.__stats.ticks++; window.__stats.lastTickMs = Math.round(performance.now() - t0); if (window.__stats.firstScanMs == null) window.__stats.firstScanMs = window.__stats.lastTickMs;
    scanning = false;
    if (changed) { renderAll(); refreshDetail(); restoreTradeFromHash(); }
    if (hashTrade && lastResults.size) dropStaleTrade(); // the first scan is in and the trade in the address is not there
    else renderStrip();
    if (liveTimer) { setStartState("running"); $("nextCheck").hidden = false; }
    setLive(failed.length ? "warn" : "on", `Live, checked ${berlinFmt(lastCheckAt, { hour: "2-digit", minute: "2-digit", second: "2-digit" })}` + (failed.length ? `, ${WATCHLIST.length - failed.length} of ${WATCHLIST.length} coins (${failed.join(", ")} kept old data)` : ""));
    $("liveStatus").title = `${WATCHLIST.length - failed.length} of ${WATCHLIST.length} coins scanned. The scan runs the second each 5 minute candle closes.`;
  } finally {
    liveBusy = false; scanning = false;
    if (scanBar.classList.contains("on")) { setProgress(1); setTimeout(() => { if (!liveBusy) { scanBar.classList.remove("on"); setProgress(0); } }, 450); }
  }
}
// One alert per setup you can enter, ever: the ledger survives a reload. A skipped setup (another trade on the coin) never alerts.
const alertLedger = NexusJournalRules.createAlertLedger(localStorage, "nexusAlerted", 3 * 86400000);
// The background watcher (npm run watch) alerts when the browser is closed. While it runs, the page leaves the alert to it for the
// setups it has already alerted, and tells the server about the ones it alerted itself so the watcher stays quiet about them.
const watcher = { alive: false, keys: new Set() };
function paintWatchChip() {
  // A scan tick on this tab can fail without the watcher dying; that alone does not turn the dot red, the watcher is still
  // trying every 5 minutes. Only the watcher itself being down or its own last scan failing does, since that is what alerts,
  // journaling and settling with this tab closed actually depend on.
  const stale = watcher.alive && watcher.lastErrorAt && Date.now() - watcher.lastErrorAt < 15 * 60000;
  watcherAlive = watcher.alive; watcherProblem = !watcher.alive || stale;
  const d = $("liveDot");
  d.title = !watcher.alive
    ? (watcher.fatal ? `Alerts off. The background watcher stopped: ${watcher.fatal}. Restart it with: npm run watch` : "Alerts off. The background watcher is not running. Alerts and results only work while this tab is open. Start it with: npm run watch")
    : stale ? `Alerts on, but its last scan failed: ${watcher.lastError}. It tries again every 5 minutes; alerts, journaling and settling keep working from the tick before.`
    : "Alerts on. The background watcher runs: alerts, journaling and trade results continue with this tab closed.";
  renderDot();
}
function refreshWatcher() {
  fetch("/api/watcher", { cache: "no-store" }).then((r) => (r.ok ? r.json() : null)).then((w) => { if (w) { watcher.alive = !!w.alive; watcher.keys = new Set(w.keys || []); watcher.lastError = w.lastError || null; watcher.lastErrorAt = w.lastErrorAt || null; watcher.fatal = w.fatal || null; } paintWatchChip(); }).catch(() => { watcher.alive = false; paintWatchChip(); });
}
refreshWatcher();
setInterval(refreshWatcher, 15000);
function ackAlert(key) { fetch("/api/watcher/ack", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ keys: [key] }) }).catch(() => {}); }
function alertValidSetups() {
  const now = Date.now(), valid = classify(now).enter.filter((r) => scannedByKey.has(r.key));
  refreshWatcher();
  aiAsk(valid, now); // the AI opinion is asked for every fresh setup, first run or not (it never alerts by itself)
  if (alertLedger.isFirstRun()) { valid.forEach((r) => alertLedger.add(r.key, now)); if (!valid.length) alertLedger.add("_init", now); return; }
  for (const row of valid) {
    if (alertLedger.has(row.key)) continue;
    alertLedger.add(row.key, now);
    if (watcher.alive && watcher.keys.has(row.key)) continue; // the watcher already alerted this one
    ackAlert(row.key);
    notify(`ENTER NOW #${row.rank}: ${row.grade} ${row.pattern} ${row.dir === 1 ? "Long" : "Short"} ${row.coin}`, `Entry ${fmtPrice(row.entry)}, stop ${fmtPrice(row.stop)}, take profit ${fmtPrice(row.target)} (${fmtNum(netRR(row), 1)}R). ${row.rankWhy}`);
  }
  aiAlerts(valid, now);
}
// A separate alert when Nexus allows the setup (it is in the list you can enter) and Claude says take with enough confidence.
// It fails closed: no review, a late or malformed one, Skip or Watch, a low confidence or a full day's risk means no AI alert.
function aiAlerts(valid, now) {
  if (!ai.enabled || alertLedger.isFirstRun()) return; // the first run stays silent, like the Nexus alerts
  const dayFull = false; // no account or risk budget any more
  for (const row of NexusAiReview.planAiAlerts({ valid, reviews: ai.reviews, ledger: alertLedger, enabled: ai.enabled, threshold: ai.threshold, dayFull, now, evidencePolicy: ai.evidencePolicy })) {
    const k = "ai|" + row.key;
    if (watcher.alive && watcher.keys.has(k)) continue;
    ackAlert(k);
    const rv = ai.reviews[row.key];
    notify(`AI TAKE (${Math.round(rv.confidence * 100)}%): ${row.grade} ${row.dir === 1 ? "Long" : "Short"} ${row.coin}`, `${rv.reason} Entry ${fmtPrice(row.entry)}, stop ${fmtPrice(row.stop)}, take profit ${fmtPrice(row.target)}.`);
  }
}

// ---------------------------------------------------------------- page state (see url-state.js)
// The address bar is the single source of truth: tab, list, filters, sort, open trade and chart timeframe. Changes that Back should
// return to (tab, list, a trade opened) push a history entry, filter typing and sorting replace it. Back and Forward re-apply it.
const SORT_IDS = Object.fromEntries(VIEWS.map((v) => [v, COLS[v].filter((c) => c.sort).map((c) => c.id)]));
const TF_KEY = "nexusChartTf";
let lastState = null, applying = false, hashTrade = null;
function stateNow() {
  return {
    tab: !$("backtestTab").hidden ? "backtest" : !$("progressTab").hidden ? "progress" : "live", view: liveView, q: viewState.q, coin: viewState.coin, exit: viewState.exit, src: viewState.src, lesson: viewState.lesson,
    trade: detailRow && !detailRow.backtest ? detailRow.key : "", tf: chartTf,
    se: NexusUrlState.formatSort(sortByView.enter), so: NexusUrlState.formatSort(sortByView.open), sh: NexusUrlState.formatSort(sortByView.history),
  };
}
function writeHash(kind) {
  if (applying) return;
  const st = stateNow(), h = NexusUrlState.serialize(st), k = kind || NexusUrlState.navKind(lastState, st);
  lastState = st;
  try { localStorage.setItem(TF_KEY, chartTf); } catch (e) { /* storage blocked */ }
  if (location.hash === h || (!location.hash && !h)) return;
  const url = location.pathname + location.search + h;
  if (k === "push") history.pushState({ nx: 1, trade: !!st.trade }, "", url); else history.replaceState(history.state, "", url);
}
function paintTfTabs() {
  document.querySelectorAll("#tfTabs button.tf").forEach((x) => { const on = x.dataset.tf === chartTf; x.setAttribute("aria-selected", String(on)); x.tabIndex = on ? 0 : -1; });
}
// Make the filter controls show the state (they are only in the page while History is open).
function syncFilterControls() {
  const f = { fSearch: viewState.q, fCoin: viewState.coin, fExit: viewState.exit, fSrc: viewState.src, fLesson: viewState.lesson };
  for (const [id, v] of Object.entries(f)) { const el = $(id); if (el && el.value !== v) el.value = v; }
}
// Put the page in the state of the address bar. Used at start and for Back and Forward. Nothing is written back while it runs.
function readHash() {
  const st = NexusUrlState.parseHash(location.hash, { coins: WATCHLIST, sortIds: SORT_IDS });
  applying = true;
  try {
    Object.assign(viewState, { q: st.q, coin: st.coin, exit: st.exit, src: st.src, lesson: st.lesson || "" });
    sortByView.enter = NexusUrlState.parseSort(st.se); sortByView.open = NexusUrlState.parseSort(st.so); sortByView.history = NexusUrlState.parseSort(st.sh);
    let saved = null; try { saved = localStorage.getItem(TF_KEY); } catch (e) { /* storage blocked */ }
    const hasTf = new URLSearchParams(location.hash.slice(1)).has("tf");
    chartTf = hasTf ? st.tf : NexusUrlState.TFS.includes(saved) ? saved : st.tf;
    paintTfTabs();
    if (typeof showTab === "function") showTab(st.tab, false);
    setView(st.view, false);
    toolsView = ""; renderTools(); syncFilterControls(); // the list controls are built again from the state
    hashTrade = st.trade || null;
    if (!st.trade && detailRow) { const dlg = $("drawer"); if (dlg.open) dlg.close(); else afterDetailClosed(); }
    else if (st.trade && detailRow && detailRow.key !== st.trade) hashTrade = st.trade;
    restoreTradeFromHash();
  } finally { applying = false; }
  lastState = stateNow();
}
function restoreTradeFromHash() {
  if (!hashTrade) return;
  if (detailRow && detailRow.key === hashTrade) { hashTrade = null; return; }
  const r = findRow(hashTrade);
  if (r) { hashTrade = null; openDetail(r); }
}
// A trade in the address that does not exist (any more) is dropped once the journal and the first scan had their chance to show it.
function dropStaleTrade() {
  if (!hashTrade) return;
  hashTrade = null; writeHash("replace");
}
window.addEventListener("popstate", () => readHash());

function notify(title, body) {
  if (window.Notification && Notification.permission === "granted") new Notification(title, { body });
  try {
    const ctx = new (window.AudioContext || window.webkitAudioContext)(), osc = ctx.createOscillator(), g = ctx.createGain();
    osc.frequency.value = title.includes("ENTER") ? 1200 : 880; osc.connect(g); g.connect(ctx.destination); g.gain.setValueAtTime(0.12, ctx.currentTime);
    osc.start(); osc.stop(ctx.currentTime + 0.25); osc.onended = () => ctx.close();
  } catch (e) { /* audio blocked until the first click */ }
}

function updateNotifyChip() {
  const b = $("liveToggleBtn"); if (!window.Notification || !b) return;
  b.title = Notification.permission === "granted" ? "" : "Desktop notifications are off, the scan only beeps.";
}
function startLive() {
  if (liveTimer) return;
  if (window.Notification && Notification.permission === "default") Notification.requestPermission().then(updateNotifyChip).catch(() => {});
  setStartState("starting");
  try { localStorage.setItem("nexusLiveRunning", "1"); } catch (e) { /* ignore */ }
  liveTimer = 1; scheduleNextTick();
  scanning = true; setLive("busy", "Starting…"); renderList();
  liveTick();
}
// The next scan: the first of the delays after the next 5m boundary that is still ahead.
function nextScanTime(now) {
  const base = Math.floor(now / 300000) * 300000;
  for (const b of [base, base + 300000]) for (const d of SCAN_DELAYS_MS) if (b + d > now + 250) return b + d;
}
let tickTimer = 0;
function scheduleNextTick() {
  clearTimeout(tickTimer);
  if (!liveTimer) return;
  nextTickAt = nextScanTime(Date.now());
  tickTimer = setTimeout(async () => { try { await liveTick(); } finally { scheduleNextTick(); } }, Math.max(0, nextTickAt - Date.now()));
}
// A tab that comes back to the front scans at once: a hidden tab may have had its timers slowed down by the browser.
document.addEventListener("visibilitychange", () => { if (!document.hidden && liveTimer && !liveBusy) { clearTimeout(tickTimer); liveTick().finally(scheduleNextTick); } });
function stopLive() {
  clearTimeout(tickTimer); liveTimer = null;
  setStartState("idle"); $("nextCheck").hidden = true;
  setLive("", "Stopped");
  try { localStorage.removeItem("nexusLiveRunning"); } catch (e) { /* ignore */ }
  renderList();
}
const toggleLive = () => (liveTimer ? stopLive() : startLive());
$("liveToggleBtn").addEventListener("click", toggleLive);
// Times that move on their own: the countdown each second, the "min left" texts and the clock every 30 seconds.
// The countdowns in the table (a forming setup: seconds to the close of its candle) move every second without redrawing the table.
setInterval(() => {
  const now = Date.now();
  document.querySelectorAll("[data-countdown]").forEach((el) => { const s = Math.max(0, Math.ceil((+el.dataset.countdown - now) / 1000)); const t = `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`; if (el.textContent !== t) el.textContent = t; });
}, 1000);
setInterval(() => { if (liveTimer && nextTickAt) setText($("nextCheckIn"), liveBusy ? "scanning" : Math.max(0, Math.round((nextTickAt - Date.now()) / 1000)) + " s"); }, 1000);
setInterval(() => { if (!$("liveTab").hidden) { renderAll(); if (detailRow) refreshDetail(); } }, 30000);
