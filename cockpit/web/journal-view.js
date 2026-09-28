// The journal of trades logged by hand: the Open and History lists, the trade panel with its chart, the add, edit, close and
// delete dialogs, the live price, the settling of open trades at their stop or take profit, and the TradingView actions.
// Where a trade stands comes from engine/trade-state.js and engine/journal.js. This file shows it.

const MS5_UI = 300000;
const PAGE = 50;
const VIEWS = ["open", "history"];
let journalById = {};
let liveView = "open", detailRow = null, chartTf = "15m";
const viewState = { shown: PAGE, q: "", coin: "", exit: "" };
const sortByView = { open: { id: "time", dir: -1 }, history: { id: "time", dir: -1 } };

// Set text or html only when it changed, so an unchanged tick touches no DOM.
const setText = (el, t) => { if (el.textContent !== t) el.textContent = t; };
const setHTML = (el, h) => { if (el._h !== h) { el.innerHTML = h; el._h = h; } };

// ---------------------------------------------------------------- the journal on the server
// The last journal is kept in this browser, so the first frame after a reload already shows the trades while the server answers.
const JOURNAL_CACHE_KEY = "nexusJournalCache", JOURNAL_CACHE_MAX = 150;
function readJournalCache() {
  try { const a = JSON.parse(localStorage.getItem(JOURNAL_CACHE_KEY) || "null"); return Array.isArray(a) ? a : null; } catch (e) { return null; }
}
let cacheTimer = 0;
function saveJournalCache() {
  clearTimeout(cacheTimer);
  cacheTimer = setTimeout(() => {
    const slim = Object.values(journalById).sort((a, b) => (b.time || 0) - (a.time || 0)).slice(0, JOURNAL_CACHE_MAX).map((e) => { const { entryCandles, detectionSnapshot, ...rest } = e; return rest; });
    try { localStorage.setItem(JOURNAL_CACHE_KEY, JSON.stringify(slim)); } catch (err) { /* storage full or blocked, the next load just waits for the server */ }
  }, 300);
}
function applyJournal(entries) { journalById = {}; (entries || []).forEach((e) => { journalById[e.id] = e; }); }
async function loadJournal() {
  try { applyJournal((await (await fetch("/api/journal", { cache: "no-store" })).json()).entries); saveJournalCache(); }
  catch (e) { console.warn("could not load trade journal", e); toast("Could not load the journal, is the server running?", true); }
}
async function journalRequest(method, body, query) {
  const res = await fetch("/api/journal" + (query || ""), { method, headers: { "Content-Type": "application/json" }, body: body ? JSON.stringify(body) : undefined });
  let data = {};
  try { data = await res.json(); } catch (e) { /* empty body */ }
  if (!res.ok || data.error) throw new Error(data.error || `The server answered ${res.status}`);
  return data;
}
function fileToBase64(file) {
  return new Promise((resolve, reject) => { const rd = new FileReader(); rd.onload = () => resolve(rd.result); rd.onerror = reject; rd.readAsDataURL(file); });
}

// A journal entry as a row the lists and the chart understand.
function journalToRow(e) {
  return {
    key: e.id, coin: e.coin, tf: e.tf || "5m", time: e.time, entryTime: e.time, sess: e.sess, dir: e.dir,
    entry: e.entry, stop: e.stop, target: e.target, rewardR: Number.isFinite(e.rewardR) ? e.rewardR : rrOf(e),
    zone: (e.snapshot && e.snapshot.zone) || null, outcome: e.status === "closed" ? e.outcome || "closed" : "open", rMultiple: e.rMultiple,
    resolvedTime: Number.isFinite(e.resolvedTime) ? e.resolvedTime : null, exitKind: NexusJournal.exitKindOf(e), exitPrice: Number.isFinite(e.exitPrice) ? e.exitPrice : null,
    closedAtMs: e.status === "closed" && Number.isFinite(e.closedAt) ? e.closedAt * 1000 : null,
    exactEntry: NexusJournal.isExactEntry(e),
  };
}
const rrOf = (e) => ([e.entry, e.stop, e.target].every(Number.isFinite) && e.entry !== e.stop ? Math.abs(e.target - e.entry) / Math.abs(e.entry - e.stop) : null);
const allRows = () => Object.values(journalById).map(journalToRow);
function findRow(key) { const e = journalById[key]; return e ? journalToRow(e) : null; }

// ---------------------------------------------------------------- candles
// Two sources: the socket (the forming candle and the newest ones) and the server's candle store (/api/candles, every candle ever
// seen, asked only for the range a trade needs).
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
// A request that an answer from the last 5 seconds (or one still on its way) already covers reuses it, so each range goes to the server once.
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

// ---------------------------------------------------------------- open result of a running trade
// The price comes from the socket when it is connected. Without it the last close of the newest stored 5m candle stands in.
const storePrice = new Map(); // coin -> { price, at }
const PNL_STALE_MS = 90000;
function priceFor(coin) {
  const lp = livePrice.get(coin), sp = storePrice.get(coin);
  const live = lp ? { price: lp.price, at: lp.time, src: "live" } : null, st = sp ? { price: sp.price, at: sp.at, src: "store" } : null;
  return live && st ? (live.at >= st.at ? live : st) : live || st;
}
// false: closed. null: a dash (not entered yet, no price).
function pnlOf(r, now) {
  if (!r || (r.outcome && r.outcome !== "open")) return false;
  if (![r.entry, r.stop, r.target].every(Number.isFinite)) return null;
  now = now || Date.now();
  if (now < confirmedAt(r)) return null;
  const pr = priceFor(r.coin);
  const p = pr && NexusTradeState.openPnl({ dir: r.dir, entry: r.entry, stop: r.stop, target: r.target }, pr.price);
  if (!p) return null;
  const stale = now - pr.at > PNL_STALE_MS;
  const when = berlinFmt(pr.at, { hour: "2-digit", minute: "2-digit", second: "2-digit" });
  const title = `If closed now. Price ${fmtPrice(pr.price)} at ${when} Berlin` + (pr.src === "store" ? ", from the last stored candle, not live" : "") + (stale ? ", more than 90 seconds old" : "");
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
      const idx = COLS.open.findIndex((c) => c.id === id); if (idx < 0) continue;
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
const popList = (items) => `<ul>${items.map((t) => `<li>${t}</li>`).join("")}</ul>`;
function popContent(kind) {
  if (kind === "pnl") return `<h4>Result</h4><p>What the trade would make if you closed it right now.</p>${popList([
    "It comes from the live price and updates all the time.",
    "The moment price touches the stop or the take profit, the trade is closed there and moves to History.",
    "Progress runs from your stop on the left to your take profit on the right, the line is your entry.",
  ])}`;
  return "";
}

// ---------------------------------------------------------------- the two tables
const COLS = { open: columnsFor("open"), history: columnsFor("history") };
const EMPTY = { open: "No open trades. Add a trade you took with Add trade.", history: "No closed trades yet." };
const HINT = { open: "Running until the stop or the take profit.", history: "One group per day, newest first." };
const listGroup = dayGroups(() => liveView, () => renderList());
const mqNarrow = window.matchMedia("(max-width: 1099px)"), mqMid = window.matchMedia("(max-width: 1299px)");
const visibleColumns = () => COLS[liveView].length - (mqNarrow.matches ? 1 : 0);
mqNarrow.addEventListener("change", () => renderList());
mqMid.addEventListener("change", () => renderList());
const tableOpts = (caption) => ({ caption, info: (kind) => popContent(kind), menu: (key) => menuItemsFor(key), colspan: visibleColumns, group: listGroup, onSort: (id) => sortBy(id), onRow: (k) => openKey(k), onAction: (a, k, el) => rowAction(a, k, el) });
const tables = {
  open: makeTable($("openTable"), COLS.open, tableOpts("Open trades")),
  history: makeTable($("historyTable"), COLS.history, tableOpts("Closed trades")),
};

function sortBy(id) {
  const s = sortByView[liveView];
  sortByView[liveView] = s.id === id ? { id, dir: -s.dir } : { id, dir: id === "coin" ? 1 : -1 };
  renderList(); writeHash("replace");
}
function openKey(key) { const r = findRow(key); if (r) openDetail(r); }
function menuItemsFor(key) {
  const r = findRow(key); if (!r) return [];
  const drawn = !!tvLocal.drawn[key];
  const list = [{ id: "copytrade", label: "Copy trade", icon: "copy" }, { id: "tv", label: drawn ? "Redraw on TradingView" : "Draw on TradingView", icon: "chart" }];
  if (drawn) list.push({ id: "tvopen", label: "Open in TradingView", icon: "arrow-up" });
  list.push({ id: "edit", label: "Edit journal entry", icon: "pencil" }, { sep: true }, { id: "delete", label: "Delete journal entry", icon: "trash", danger: true });
  return list;
}
function rowAction(act, key, el) {
  const r = findRow(key);
  if (act === "tvopen" && r) return openInTradingView(r, el);
  if (act === "copytrade" && r) copyText(tradeText(r), "the trade").then((ok) => { if (ok && el) flashDone(el); });
  else if (act === "tv" && r) drawOnTradingView(r, el);
  else if (act === "edit") openEdit(key);
  else if (act === "delete") openDelete(key);
}

// The list controls. History has its filters, both lists can add a trade and export.
let toolsView = "";
function renderTools() {
  if (toolsView === liveView) return;
  toolsView = liveView;
  const t = $("viewTools");
  const common = `<button class="btn" id="addTradeBtn" type="button">${icon("pencil", "sm")}Add trade</button><button class="btn" id="exportBtn" type="button">${icon("download", "sm")}Export</button>`;
  if (liveView === "history") {
    t.innerHTML = `<div class="searchbox">${icon("search")}<label class="sr" for="fSearch">Search the history</label><input type="search" id="fSearch" name="search" autocomplete="off" spellcheck="false" placeholder="Search trades"></div>` +
      `<label class="check-inline"><span class="sr">Coin</span><select id="fCoin" name="coin" autocomplete="off"><option value="">All coins</option>${WATCHLIST.map((c) => `<option>${c}</option>`).join("")}</select></label>` +
      `<label class="check-inline"><span class="sr">Exit</span><select id="fExit" name="exit" autocomplete="off"><option value="">Every exit</option><option value="target">Take profit</option><option value="stop">Stop loss</option></select></label>` + common;
    syncFilterControls();
  } else t.innerHTML = common;
}
function syncFilterControls() {
  const f = { fSearch: viewState.q, fCoin: viewState.coin, fExit: viewState.exit };
  for (const [id, v] of Object.entries(f)) { const el = $(id); if (el && el.value !== v) el.value = v; }
}
function historyRows(rows) {
  const q = viewState.q.trim().toLowerCase();
  return rows.filter((r) => {
    if (viewState.coin && r.coin !== viewState.coin) return false;
    if (viewState.exit && r.exitKind !== viewState.exit) return false;
    if (!q) return true;
    const e = journalById[r.key] || {};
    return [r.coin, SESS_NAME[r.sess] || r.sess, e.entryNote, e.exitNote].join(" ").toLowerCase().includes(q);
  });
}
function totalsHtml(view, rows, now) {
  const chip = (v, k, cls) => `<span class="chip"><b class="${cls || ""}">${v}</b> ${k}</span>`;
  const tone = (n) => (n > 0 ? "pos" : n < 0 ? "neg" : "");
  if (view === "open") {
    const known = rows.map((x) => pnlOf(x, now)).filter((v) => v && Number.isFinite(v.r)), r = known.reduce((a, v) => a + v.r, 0);
    return chip(rows.length, rows.length === 1 ? "trade running" : "trades running") + (known.length ? chip(pnlR(r), "if all closed now", tone(r)) : "");
  }
  const rs = rows.map((r) => r.rMultiple).filter(Number.isFinite);
  const parts = [chip(rows.length, rows.length === 1 ? "trade" : "trades")];
  if (rs.length) { const tot = rs.reduce((a, b) => a + b, 0); parts.push(chip(pnlR(tot), "total", tone(tot))); }
  if (rs.length) { const avg = rs.reduce((a, b) => a + b, 0) / rs.length; parts.push(chip(pnlR(avg), "per trade", tone(avg))); }
  return parts.join(" ");
}
// Several trades on one coin in one day stay apart: each gets its number of the day (#1, #2) next to the coin.
let tradeTags = new Map();
function refreshTradeTags(rows) {
  const byDay = new Map();
  for (const r of rows.slice().sort((a, b) => confirmedAt(a) - confirmedAt(b))) { const k = r.coin + "|" + dayKeyOf(confirmedAt(r)); if (!byDay.has(k)) byDay.set(k, []); byDay.get(k).push(r.key); }
  tradeTags = new Map();
  for (const keys of byDay.values()) keys.forEach((key, i) => tradeTags.set(key, { n: i + 1, total: keys.length }));
}
function sortRowsFor(rows, sort) {
  const c = sort && COLS[liveView].find((x) => x.id === sort.id);
  if (!c || !c.sort) return rows;
  return rows.slice().sort((a, b) => { const x = c.sort(a), y = c.sort(b); return sort.dir * (typeof x === "string" ? x.localeCompare(y) : (x > y) - (x < y)); });
}
function renderList() {
  const now = Date.now(), all = allRows();
  refreshTradeTags(all);
  const open = all.filter((r) => r.outcome === "open"), history = all.filter((r) => r.outcome !== "open");
  const rows = liveView === "history" ? historyRows(history) : open;
  renderedRows = new Map(rows.map((r) => [r.key, r]));
  renderTools();
  setHTML($("viewTotals"), totalsHtml(liveView, rows, now));
  setText($("viewHint"), HINT[liveView]);
  const sortNow = sortByView[liveView];
  let shown = rows;
  if (rows.length > viewState.shown) shown = sortRowsFor(rows, sortNow).slice(0, viewState.shown);
  const byTime = sortNow.id === "time", days = new Set(rows.map((r) => dayKeyOf(confirmedAt(r))));
  const grouped = byTime && (liveView === "history" || days.size > 1);
  const note = $("groupNote"), sortCol = !byTime && COLS[liveView].find((c) => c.id === sortNow.id);
  const noteText = sortCol && days.size > 1 ? `Days are not shown while the list is sorted by ${sortCol.label.toLowerCase()}. Sort by time to group the trades by day.` : "";
  if (note.hidden === !!noteText) note.hidden = !noteText;
  setText(note, noteText);
  document.querySelectorAll("#viewPanel .tbl-wrap").forEach((w) => { const on = w.dataset.for === liveView; if (w.hidden === on) w.hidden = !on; });
  tables[liveView].render(shown, { view: liveView, selectedKey: detailRow && detailRow.key, sort: sortNow, empty: EMPTY[liveView], now, grouped, groupStats: grouped ? dayStats(rows, listGroup) : null });
  renderMore(rows.length, shown.length);
  syncWatch(open);
  const counts = { open: open.length, history: history.length };
  document.querySelectorAll("[data-count]").forEach((el) => setText(el, counts[el.dataset.count] ? String(counts[el.dataset.count]) : ""));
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
// The killzone clock: three cards, with the trades of today that were entered in each.
function renderStrip() {
  const now = Date.now(), rows = allRows();
  const html = NexusKillzones.board(now).map((c) => {
    const inKz = (r) => r.sess === c.sess && confirmedAt(r) >= c.start && confirmedAt(r) < c.end + 60000;
    const running = rows.filter((r) => r.outcome === "open" && inKz(r)).length, closed = rows.filter((r) => r.outcome !== "open" && inKz(r)).length;
    const counts = [running ? `<b>${running}</b> running` : "", closed ? `<b>${closed}</b> closed` : ""].filter(Boolean).join(" · ");
    const s = c.status === "active" ? "Active, " + c.countdownText : c.countdownText[0].toUpperCase() + c.countdownText.slice(1);
    const f = c.status === "active" ? Math.min(1, Math.max(0, (now - c.start) / (c.end - c.start))) : c.status === "finished" ? 1 : 0;
    return `<article class="kz ${c.status}" aria-label="${esc(c.name)}"><h3>${esc(c.name)}</h3><p class="t">${c.startText} to ${c.endText}<span class="tz"> Berlin</span></p><p class="s">${esc(s)}</p><p class="c">${counts || "&nbsp;"}</p><div class="bar" aria-hidden="true"><span style="width:${(f * 100).toFixed(1)}%"></span></div></article>`;
  }).join("");
  setHTML($("kzBoard"), html);
}
const renderAll = () => { renderStrip(); renderList(); };

// ---------------------------------------------------------------- the socket: live candles and live prices
const chart = new CandleChart($("chartWrap"));
let touchTimer = 0;
function scheduleTouchCheck() { if (touchTimer) return; touchTimer = setTimeout(() => { touchTimer = 0; settleOpenTrades(); }, 800); }
const feed = KrakenFeed.create({
  onCandle(coin, tf, c) { storeCandle(coin, tf, c); if (detailRow && detailRow.coin === coin && chartTf === tf) drawChart(); },
  onPrice(coin, price) { livePrice.set(coin, { price, time: Date.now() }); schedulePnl(coin); if (touches(coin, price)) scheduleTouchCheck(); if (detailRow && detailRow.coin === coin) schedulePaintStatus(); },
  onState() { renderFeedState(); },
  onResume(ch) { if (ch) refreshChartTail(); },
  poll() { refreshChartTail(); },
});
// A live price at or beyond the stop or the take profit of an open trade on that coin.
function touches(coin, price) {
  return Object.values(journalById).some((e) => e.coin === coin && e.status === "open" && (e.dir === 1 ? price <= e.stop || price >= e.target : price >= e.stop || price <= e.target));
}
let watchSig = "";
function syncWatch(open) {
  const coins = [...new Set(open.map((r) => r.coin).concat(detailRow ? [detailRow.coin] : []))].sort(), sig = coins.join(",");
  if (sig !== watchSig) { watchSig = sig; feed.setWatch(coins); }
}
const FEED_UI = { connecting: ["busy", "Connecting…"], live: ["on", "Live"], reconnecting: ["warn", "Reconnecting…"], polling: ["busy", "Polling every 5 seconds"], paused: ["", "Paused"], off: ["", ""] };
function renderFeedState() {
  const [cls, txt] = FEED_UI[feed.state] || ["", ""];
  const d = $("liveDot"), c = "dot " + cls + (cls === "busy" ? " pulse" : "");
  if (d.className !== c) d.className = c;
  setText($("liveStatus"), feed.state === "off" ? "Prices idle" : "Prices " + txt.toLowerCase());
  $("liveStatus").title = feed.state === "off" ? "No open trade and no chart open, so no live price is needed." : "Live Kraken prices for the open trades and the chart.";
  const show = !!detailRow && !isClosedRow(detailRow) && feed.state !== "off";
  $("chartLive").hidden = !show;
  if (!show) return;
  const cd = $("chartLiveDot"), cc = "dot " + cls + (cls === "busy" ? " pulse" : "");
  if (cd.className !== cc) cd.className = cc;
  setText($("chartLiveTxt"), txt); $("chartLive").title = txt;
}
const isClosedRow = (r) => r.outcome === "win" || r.outcome === "loss" || r.outcome === "breakeven" || r.outcome === "closed";

// ---------------------------------------------------------------- chart data: only the range a trade needs
// A closed trade has a fixed end, a few hours after its exit, so its chart is loaded once and never grows.
const AFTER_MS = 6 * 3600000, CONTEXT_MS = { "1m": 6 * 3600000, "5m": 24 * 3600000, "15m": 3 * 86400000, "1h": 10 * 86400000, "4h": 40 * 86400000, "1d": 200 * 86400000 };
const isFrozen = (r) => isClosedRow(r) && Number.isFinite(r.resolvedTime || r.closedAtMs) && Date.now() > (r.resolvedTime || r.closedAtMs) + AFTER_MS;
const chartEndOf = (r, now) => (isFrozen(r) ? (r.resolvedTime || r.closedAtMs) + AFTER_MS : now);
function chartRange(tf, entryAt, endAt) {
  const ms = CHART_TF_MS[tf] || MS5_UI;
  return { from: Math.floor((entryAt - (CONTEXT_MS[tf] || CONTEXT_MS["5m"])) / ms) * ms, to: Math.max(endAt, entryAt) };
}
const chartData = new Map(); // `${key}|${tf}` -> { bars, at, frozen, gone }
const chartLoading = new Set();
const chartFailed = new Map(); // chart key -> when its last load failed: no new request for 15 seconds
// The other timeframes a chart needs (for the Nexus drawings and the Market Direction Table), loaded once per trade and shared.
const chartAux = new Map(); // trade key -> { promise, at, frozen }
function auxFor(r, to, frozen) {
  const hit = chartAux.get(r.key);
  if (hit && (hit.frozen || Date.now() - hit.at < 20000)) return hit.promise;
  const DAY = 86400000, get = (t2, from) => storeCandles(r.coin, t2, from, to, !frozen).then((x) => x.bars).catch(() => []);
  const promise = Promise.all([get("1h", to - 30 * DAY), get("4h", to - 90 * DAY), get("1d", to - 400 * DAY), get("15m", to - 4 * DAY), get("5m", to - 1.5 * DAY), get("1m", to - 0.5 * DAY)])
    .then(([h1, h4, d, m15, m5, m1]) => ({ h1, h4, d, w: weeksOf(d), m15, m5, m1 }));
  chartAux.set(r.key, { promise, at: Date.now(), frozen });
  return promise;
}
function chartBars(r, tf) {
  const k = r.key + "|" + tf, d = chartData.get(k), now = Date.now();
  if (!d || (!d.frozen && now - d.at > 20000)) loadChart(r, tf);
  if (!d) return [];
  return d.frozen ? d.bars : withLive(d.bars, r.coin, tf);
}
function loadChart(r, tf) {
  const k = r.key + "|" + tf;
  if (chartLoading.has(k) || !KRAKEN_PAIRS[r.coin] || !Number.isFinite(confirmedAt(r))) return;
  if (Date.now() - (chartFailed.get(k) || 0) < 15000) return;
  chartLoading.add(k);
  const now = Date.now(), frozen = isFrozen(r), rng = chartRange(tf, confirmedAt(r), chartEndOf(r, now));
  const shown = () => detailRow && detailRow.key === r.key && chartTf === tf;
  if (!chartData.has(k) && shown()) chart.showMessage("Loading candles…");
  // The Nexus drawings need history before what is on screen (400 candles, like TradingView they settle on a longer history).
  const ms = CHART_TF_MS[tf];
  const work = () => Promise.all([storeCandles(r.coin, tf, rng.from - 400 * ms, rng.to, !frozen), auxFor(r, rng.to, frozen)]);
  (shown() ? Activity.run(`Loading the ${r.coin} chart`, work) : work())
    .then(([d, a]) => { chartFailed.delete(k); chartData.set(k, { bars: d.bars, aux: a, at: Date.now(), frozen, gone: d.gone, approx: d.approx }); })
    .catch(() => { chartFailed.set(k, Date.now()); if (!chartData.has(k) && shown()) chart.showMessage("Could not load candles for " + r.coin + ". Check that the server runs, then try again."); })
    .finally(() => { chartLoading.delete(k); if (shown()) { drawChart(); prefetchCharts(r); } });
}
// Once the chart shows, the other timeframes load quietly in the background, so switching timeframes is instant.
function prefetchCharts(r) { for (const t of Object.keys(CHART_TF_MS)) if (!chartData.has(r.key + "|" + t)) loadChart(r, t); }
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
function refreshChartTail() {
  const d = detailRow && !isFrozen(detailRow) && chartData.get(detailRow.key + "|" + chartTf);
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
  return min === Infinity || (min >= ms && min % ms === 0);
}
function drawChart() {
  if (!detailRow) return;
  feed.setChart(isFrozen(detailRow) ? null : detailRow.coin, chartTf); renderFeedState();
  const bars = chartBars(detailRow, chartTf), d = chartData.get(detailRow.key + "|" + chartTf);
  if (bars.length < 2) { chart.showMessage(d ? (d.gone ? "No candles for this time: Kraken no longer keeps them and the backup source had none." : `No ${chartTf} candles for ${detailRow.coin} yet.`) : chartFailed.has(detailRow.key + "|" + chartTf) ? `Could not load ${chartTf} candles for ${detailRow.coin}. Check that the server runs, then switch timeframe to try again.` : "Loading candles…"); return; }
  if (!barsMatchTf(bars, chartTf)) { chartData.delete(detailRow.key + "|" + chartTf); chart.showMessage(`The ${chartTf} candles did not load correctly. Switch timeframe and back to try again.`); return; }
  $("chartNote").hidden = !(d && d.approx);
  if (d && d.gone && bars.length < 20) { chart.showMessage("No candles for this time: Kraken no longer keeps them and the backup source had none."); return; }
  chart.setShadows([]);
  chart.setData(bars, detailRow, chartTf, d && d.aux);
}

// ---------------------------------------------------------------- the trade panel
const pctFrom = (p, level) => fmtNum((Math.abs(p - level) / p) * 100, 2) + "%";
function statusView(r) {
  const now = Date.now(), e = journalById[r.key], money = Number.isFinite(r.rMultiple) ? pnlR(r.rMultiple) : "";
  const at = Number.isFinite(r.resolvedTime) ? ` in the 5 minute candle of ${fmtBerlin(r.resolvedTime)} Berlin` : "";
  if (r.exitKind === "target") return { tone: "win", pill: "Take profit", head: `Take profit hit${money ? ", " + money : ""}`, sub: `Price touched the take profit${at}.` };
  if (r.exitKind === "stop") return { tone: "loss", pill: "Stop loss", head: `Stop loss hit${money ? ", " + money : ""}`, sub: `Price touched the stop${at}.` };
  if (isClosedRow(r)) return { tone: "idle", pill: "Closed", head: `Closed${money ? ", " + money : ""}`, sub: (e && e.exitNote) || "Closed by hand." };
  const pv = pnlOf(r, now), pr = priceFor(r.coin), pnl = pv ? pnlR(pv.r) : "";
  const near = pr ? `${pnl ? `If closed now: ${pnl}. ` : ""}Price ${fmtPrice(pr.price)}, ${pctFrom(pr.price, r.stop)} from the stop, ${pctFrom(pr.price, r.target)} from the take profit.` : "Waiting for the live price.";
  return { tone: "run", pill: "Running", head: "You are in this trade", sub: near, pnl };
}
function paintStatus(r) {
  if (!r) return;
  const v = statusView(r), el = $("dStatus"), pill = $("dPill");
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
function updateJournalUI(r) {
  const e = journalById[r.key];
  $("openTradeInfo").hidden = !e || e.status !== "open";
  $("closedTradeInfo").hidden = !e || e.status !== "closed";
  if (!e) return;
  const thumb = (img, p) => { img.hidden = !p; if (img.parentElement.parentElement.classList.contains("thumbs")) img.parentElement.hidden = !p; const src = p ? "/" + p + "?t=" + (e.editedAt || e.openedAt || 0) : ""; if (p && img.getAttribute("src") !== src) img.src = src; };
  if (e.status === "open") {
    setText($("openedAtText"), "You are in this trade" + (e.openedAt ? ", saved " + berlinFmt(e.openedAt * 1000, { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" }) + " Berlin." : "."));
    thumb($("entryThumb"), e.entryScreenshot);
    setText($("entryNoteDisplay"), e.entryNote || "");
    return;
  }
  const verdict = e.followedRules === false ? "Rules were broken." : "";
  $("closedBanner").hidden = !verdict; setText($("closedBanner"), verdict);
  thumb($("closedEntryThumb"), e.entryScreenshot); thumb($("closedExitThumb"), e.exitScreenshot);
  setText($("closedNotes"), [e.entryNote && "Entry: " + e.entryNote, e.exitNote && "Exit: " + e.exitNote].filter(Boolean).join("\n"));
}
function drawerContent(r) {
  rowStore.set(r.key, r);
  setText($("dTitle"), `${r.coin} ${r.dir === 1 ? "long" : "short"}`);
  setText($("dSub"), `${SESS_NAME[r.sess] ? SESS_NAME[r.sess] + ", " : ""}${fmtBerlin(confirmedAt(r))} Berlin`);
  const copy = (k) => `<button class="icon-btn sm" type="button" data-copy="${k}" data-rowkey="${esc(r.key)}" aria-label="Copy ${k === "target" ? "take profit" : k === "stop" ? "stop loss" : "entry"}" data-tip="Copy">${icon("copy", "sm")}</button>`;
  setHTML($("dPrices"),
    `<div class="p"><div class="k"><span>Entry</span>${copy("entry")}</div><span class="v">${fmtPrice(r.entry)}</span><span class="s">your entry</span></div>` +
    `<div class="p stop"><div class="k"><span>Stop loss</span>${copy("stop")}</div><span class="v">${fmtPrice(r.stop)}</span><span class="s">${pct(r.entry, r.stop)} ${r.dir === 1 ? "below" : "above"} entry, 1R risk</span></div>` +
    `<div class="p tp"><div class="k"><span>Take profit</span>${copy("target")}</div><span class="v">${fmtPrice(r.target)}</span><span class="s">${pct(r.target, r.entry)} ${r.dir === 1 ? "above" : "below"} entry${Number.isFinite(r.rewardR) ? `, ${fmtNum(r.rewardR, 1)}R` : ""}</span></div>`);
  const meta = [];
  if (Number.isFinite(r.rewardR)) meta.push(`Reward to risk: ${fmtNum(r.rewardR, 2)}R`);
  if (r.sess) meta.push(`${SESS_NAME[r.sess] || r.sess} killzone`);
  meta.push("Logged by hand");
  setHTML($("dMeta"), meta.map((m) => `<span>${esc(m)}</span>`).join(""));
  paintStatus(r);
  renderTv(r);
  updateJournalUI(r);
  paintExitPreview();
}
function openDetail(r) {
  const fresh = !detailRow || detailRow.key !== r.key;
  detailRow = r;
  writeHash();
  const dlg = $("drawer"); if (!dlg.open) dlg.showModal();
  if (fresh) {
    setText($("closeStatus"), "");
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
// Called after a save or delete.
function afterJournalChange(key, deleted) {
  saveJournalCache();
  if (detailRow && detailRow.key === key) {
    const row = deleted ? null : findRow(key);
    if (row) { detailRow = row; drawerContent(row); drawChart(); } else closeDetail();
  }
  renderAll();
}

// ---------------------------------------------------------------- closing: automatically at a level, or by hand
// Every open trade is closed the moment price touches its stop or take profit (the forming 5m candle and the live price count).
// Runs on startup, every minute and on a live price at a level, with or without a chart open.
let settling = false;
async function settleOpenTrades() {
  if (settling) return 0;
  settling = true;
  let closed = 0;
  try {
    const now = Date.now();
    for (const e of Object.values(journalById)) {
      if (!NexusJournal.isOpen(e)) continue;
      try {
        const at = NexusJournal.entryAt(e); if (!Number.isFinite(at)) continue;
        const { bars } = await storeCandles(e.coin, "5m", Math.max(at - 3 * MS5_UI, now - 4900 * MS5_UI), now, true);
        const all = withLive(bars, e.coin, "5m"), last = all[all.length - 1];
        if (last) storePrice.set(e.coin, { price: last.close, at: Math.min(now, last.time + MS5_UI) });
        const lp = livePrice.get(e.coin);
        const s = NexusJournal.settlement(e, all, now, lp ? { price: lp.price, time: lp.time } : null);
        if (!s) continue;
        journalById[e.id] = (await journalRequest("POST", s.body)).entry; closed++;
        announceResolved(journalById[e.id]);
      } catch (err) { console.warn("could not settle", e.id, err); }
    }
  } finally { settling = false; }
  if (closed) afterJournalChange(detailRow && detailRow.key);
  schedulePnl();
  return closed;
}
// One toast and one desktop notification per closed trade.
const announced = new Set();
function announceResolved(e) {
  if (!e || (e.outcome !== "win" && e.outcome !== "loss")) return;
  const kind = e.exitKind || (e.outcome === "win" ? "target" : "stop"), mark = e.id + "|" + kind;
  if (announced.has(mark)) return;
  announced.add(mark);
  const win = kind === "target", side = e.dir === 1 ? "long" : "short", price = win ? e.target : e.stop;
  toast(`${win ? "Take profit" : "Stop loss"} hit: ${e.coin} ${side} at ${fmtPrice(price)}`, !win);
  notify(`${win ? "TAKE PROFIT" : "STOP LOSS"}: ${e.coin} ${side}`, `Price touched ${fmtPrice(price)}. The trade is closed.`);
}
function notify(title, body) {
  if (window.Notification && Notification.permission === "granted") new Notification(title, { body });
  try {
    const ctx = new (window.AudioContext || window.webkitAudioContext)(), osc = ctx.createOscillator(), g = ctx.createGain();
    osc.frequency.value = 880; osc.connect(g); g.connect(ctx.destination); g.gain.setValueAtTime(0.12, ctx.currentTime);
    osc.start(); osc.stop(ctx.currentTime + 0.25); osc.onended = () => ctx.close();
  } catch (e) { /* audio blocked until the first click */ }
}
// Closed by hand before the stop or take profit: the exit price is enough, the result follows from it.
function manualExit(r, price) {
  const risk = Math.abs(r.entry - r.stop);
  if (!(price > 0) || !(risk > 0)) return null;
  const rMult = ((price - r.entry) * r.dir) / risk - (2 * NexusTradeState.FEE * r.entry) / risk;
  return { rMultiple: rMult, outcome: Math.abs(rMult) < 0.005 ? "breakeven" : rMult > 0 ? "win" : "loss" };
}
function paintExitPreview() {
  const r = detailRow, m = r && manualExit(r, parseFloat($("exitPriceInput").value));
  setText($("exitPreview"), m ? `Result: ${pnlR(m.rMultiple)}` : "");
}
$("exitPriceInput").addEventListener("input", paintExitPreview);
$("confirmCloseBtn").addEventListener("click", async () => {
  const r = detailRow; if (!r) return;
  const price = parseFloat($("exitPriceInput").value), m = manualExit(r, price);
  if (!m) { setText($("closeStatus"), "Enter the price you closed at."); return; }
  try {
    const file = $("exitScreenshotInput").files[0];
    await Activity.run(`Closing ${r.coin}`, async () => {
      const data = await journalRequest("POST", {
        id: r.key, status: "closed", outcome: m.outcome, rMultiple: m.rMultiple, exitPrice: price,
        resolvedTime: Math.floor(Date.now() / MS5_UI) * MS5_UI, // the 5m candle it was closed in, so the chart knows when it ended
        exitNote: $("exitNoteInput").value || "Closed by hand.", exitScreenshot: file ? await fileToBase64(file) : null, followedRules: $("followedRulesInput").checked,
      });
      journalById[r.key] = data.entry;
    }, $("confirmCloseBtn"));
    toast("Trade closed"); afterJournalChange(r.key);
  } catch (err) { setText($("closeStatus"), err.message); toast(err.message, true); }
});

// ---------------------------------------------------------------- the add and edit dialogs
// p: { dir, entry, stop, target, status, rMultiple }
function paintTradeSummary(prefix, p) {
  const n = (v) => Number.isFinite(v), set = (id, t) => setText($(prefix + id), t);
  const have = n(p.entry) && n(p.stop) && n(p.target) && p.entry > 0 && p.stop > 0 && p.target > 0;
  const risk = have ? Math.abs(p.entry - p.stop) : NaN;
  const okSide = have && (p.dir === 1 ? p.stop < p.entry && p.target > p.entry : p.stop > p.entry && p.target < p.entry);
  const rr = have && risk > 0 ? Math.abs(p.target - p.entry) / risk : NaN;
  set("SumRR", n(rr) && okSide ? `${fmtNum(rr, 2)}R` : "-");
  set("SumStop", have && okSide ? pct(p.entry, p.stop) + (p.dir === 1 ? " below" : " above") : "-");
  set("SumResult", p.status === "closed" ? (n(p.rMultiple) ? pnlR(p.rMultiple) : "Closed") : prefix === "ad" ? "Set by price" : "Running");
  const warns = [];
  if (have && !okSide) warns.push(`For a ${p.dir === 1 ? "long" : "short"} the stop must be ${p.dir === 1 ? "below" : "above"} the entry and the take profit ${p.dir === 1 ? "above" : "below"} it.`);
  else if (have && n(rr) && rr < 1.5 - 1e-6) warns.push(`Reward to risk is ${fmtNum(rr, 2)}R. Your rules need at least 1.5R, so they would not allow this trade.`);
  const list = $(prefix + "Warn");
  setHTML(list, warns.map((w) => `<li>${esc(w)}</li>`).join(""));
  list.hidden = !warns.length;
  $(prefix + "Sum").classList.toggle("bad", have && !okSide);
  return { ok: have && okSide, rr };
}
const numVal = (id) => ($(id).value === "" ? NaN : parseFloat($(id).value));

function updateAddRR() { return paintTradeSummary("ad", { dir: +$("adDir").value, entry: numVal("adEntry"), stop: numVal("adStop"), target: numVal("adTarget"), status: "open" }); }
function showAddError(msg) { const b = $("addError"); b.textContent = msg; b.hidden = false; b.scrollIntoView({ block: "nearest" }); }
function openAddDialog() {
  $("adCoin").innerHTML = WATCHLIST.map((c) => `<option>${c}</option>`).join("");
  for (const id of ["adEntry", "adStop", "adTarget", "adNote", "adShot"]) $(id).value = "";
  setText($("adShotName"), "No screenshot yet");
  $("adTime").value = berlinInputValue(Date.now() - 30 * 60000);
  $("adDir").value = "1";
  $("addError").hidden = true; updateAddRR();
  $("addDialog").showModal();
  $("adCoin").focus({ preventScroll: true });
}
async function saveAdded(ev) {
  ev.preventDefault();
  const dir = +$("adDir").value, entry = parseFloat($("adEntry").value), stop = parseFloat($("adStop").value), target = parseFloat($("adTarget").value);
  const time = berlinInputToMs($("adTime").value), coin = $("adCoin").value;
  if (![entry, stop, target].every((v) => v > 0)) return showAddError("Entry, stop loss and take profit must be numbers above zero.");
  if (dir === 1 ? !(stop < entry && entry < target) : !(target < entry && entry < stop)) return showAddError(`For a ${dir === 1 ? "long" : "short"} the stop and take profit must sit on the correct sides of the entry.`);
  if (!Number.isFinite(time) || time > Date.now()) return showAddError("Choose an entry time that has already happened.");
  const id = `TRADE|${coin}|${time}|${dir === 1 ? "long" : "short"}|${Date.now().toString(36)}`;
  const file = $("adShot").files[0];
  try {
    await Activity.run(`Saving the ${coin} trade`, async () => {
      const data = await journalRequest("POST", {
        id, coin, tf: "5m", time, sess: NexusMarket.sessionOf(time) || "", dir, entry, stop, target, rewardR: Math.abs(target - entry) / Math.abs(entry - stop),
        source: "manual", status: "open", entryNote: $("adNote").value.trim(), entryScreenshot: file ? await fileToBase64(file) : null,
      });
      journalById[id] = data.entry;
      $("addDialog").close();
      afterJournalChange(id);
      toast(`${coin} ${dir === 1 ? "long" : "short"} added`);
    }, $("adSaveBtn"));
    settleOpenTrades();
  } catch (err) { showAddError(err.message); }
}
$("addForm").addEventListener("submit", saveAdded);
$("addForm").addEventListener("input", updateAddRR);
$("addForm").addEventListener("change", updateAddRR);
$("adShot").addEventListener("change", () => { const f = $("adShot").files[0]; setText($("adShotName"), f ? f.name : "No screenshot yet"); });

let editingKey = null;
const EF = () => ({ coin: $("edCoin"), dir: $("edDir"), time: $("edTime"), entry: $("edEntry"), stop: $("edStop"), target: $("edTarget"), status: $("edStatus"), outcome: $("edOutcome"), r: $("edR"), followed: $("edFollowed"), entryNote: $("edEntryNote"), exitNote: $("edExitNote") });
function updateEditRR() { const f = EF(); paintTradeSummary("ed", { dir: +f.dir.value, entry: numVal("edEntry"), stop: numVal("edStop"), target: numVal("edTarget"), status: f.status.value, rMultiple: numVal("edR") }); }
function openEdit(key) {
  const e = journalById[key];
  if (!e) return toast("That trade is not in the journal", true);
  editingKey = key;
  const f = EF();
  f.coin.value = e.coin || ""; f.dir.value = String(e.dir === -1 ? -1 : 1); f.time.value = Number.isFinite(e.time) ? berlinInputValue(e.time) : "";
  f.entry.value = e.entry ?? ""; f.stop.value = e.stop ?? ""; f.target.value = e.target ?? "";
  f.status.value = e.status === "closed" ? "closed" : "open"; f.outcome.value = e.outcome || ""; f.r.value = e.rMultiple ?? "";
  f.followed.checked = e.followedRules !== false; f.entryNote.value = e.entryNote || ""; f.exitNote.value = e.exitNote || "";
  for (const [tag, img] of [["Entry", $("edEntryShot")], ["Exit", $("edExitShot")]]) {
    const p = e[tag.toLowerCase() + "Screenshot"];
    img.hidden = !p; if (p) img.src = "/" + p + "?t=" + Date.now();
    $("ed" + tag + "File").value = ""; $("ed" + tag + "Remove").checked = false;
  }
  $("edError").hidden = true;
  updateEditRR();
  $("editDialog").showModal();
  $("edEntry").focus({ preventScroll: true });
}
function showEditError(msg) { const b = $("edError"); b.textContent = msg; b.hidden = false; b.scrollIntoView({ block: "nearest" }); }
async function saveEdit(ev) {
  ev.preventDefault();
  const f = EF(), e = journalById[editingKey];
  if (!e) return;
  const nums = { entry: f.entry.value, stop: f.stop.value, target: f.target.value };
  for (const [k, v] of Object.entries(nums)) if (v === "" || !(parseFloat(v) > 0)) return showEditError(`${k === "target" ? "Take profit" : k === "stop" ? "Stop loss" : "Entry"} must be a number above zero.`);
  if (!f.coin.value.trim()) return showEditError("Coin is required.");
  if (f.status.value === "closed" && !f.outcome.value) return showEditError("A closed trade needs an outcome (win, loss or breakeven).");
  const time = berlinInputToMs(f.time.value);
  const fields = {
    coin: f.coin.value.trim().toUpperCase(), dir: +f.dir.value, entry: nums.entry, stop: nums.stop, target: nums.target, status: f.status.value,
    outcome: f.status.value === "open" ? "" : f.outcome.value, rMultiple: f.status.value === "open" ? "" : f.r.value,
    followedRules: f.followed.checked, entryNote: f.entryNote.value, exitNote: f.exitNote.value,
  };
  if (time != null) { fields.time = time; fields.sess = NexusMarket.sessionOf(time) || ""; }
  const body = { edit: true, id: editingKey, fields };
  try {
    for (const tag of ["Entry", "Exit"]) {
      const file = $("ed" + tag + "File").files[0];
      if (file) body[tag.toLowerCase() + "Screenshot"] = await fileToBase64(file);
      else if ($("ed" + tag + "Remove").checked) body["remove" + tag + "Screenshot"] = true;
    }
    $("edSaveBtn").disabled = true;
    const data = await journalRequest("POST", body);
    journalById[editingKey] = data.entry;
    editDirty = false;
    $("editDialog").close();
    toast("Journal entry saved");
    afterJournalChange(editingKey);
  } catch (err) { showEditError(err.message); }
  finally { $("edSaveBtn").disabled = false; }
}
$("editForm").addEventListener("submit", saveEdit);
["edEntry", "edStop", "edTarget", "edDir", "edStatus", "edOutcome", "edR"].forEach((id) => { $(id).addEventListener("input", updateEditRR); $(id).addEventListener("change", updateEditRR); });
// Warn before leaving the page with unsaved changes in the edit dialog.
let editDirty = false;
$("editForm").addEventListener("input", () => { editDirty = true; });
$("editDialog").addEventListener("close", () => { editDirty = false; for (const id of ["edEntryShot", "edExitShot"]) { $(id).removeAttribute("src"); $(id).hidden = true; } });
window.addEventListener("beforeunload", (e) => { if (editDirty && $("editDialog").open) { e.preventDefault(); e.returnValue = ""; } });

let deletingKey = null;
function openDelete(key) {
  const e = journalById[key];
  if (!e) return toast("That trade is not in the journal", true);
  deletingKey = key;
  $("confirmLead").textContent = `This permanently removes ${e.coin} ${e.dir === 1 ? "long" : "short"}, ${fmtBerlin(e.time)} Berlin, from the journal.`;
  const items = ["The journal entry with its notes and prices."];
  if (e.entryScreenshot) items.push("The entry screenshot, " + e.entryScreenshot.split("/").pop() + ".");
  if (e.exitScreenshot) items.push("The exit screenshot, " + e.exitScreenshot.split("/").pop() + ".");
  $("confirmList").innerHTML = items.map((t) => `<li>${esc(t)}</li>`).join("");
  $("confirmError").hidden = true;
  $("confirmDialog").showModal();
  $("confirmCancel").focus();
}
async function confirmDelete() {
  try {
    $("confirmOk").disabled = true;
    await journalRequest("DELETE", null, "?id=" + encodeURIComponent(deletingKey));
    delete journalById[deletingKey];
    $("confirmDialog").close();
    toast("Journal entry deleted");
    afterJournalChange(deletingKey, true);
  } catch (err) { $("confirmError").textContent = err.message; $("confirmError").hidden = false; }
  finally { $("confirmOk").disabled = false; }
}
$("confirmOk").addEventListener("click", confirmDelete);
$("confirmCancel").addEventListener("click", () => $("confirmDialog").close());
function exportJournal() {
  const blob = new Blob([JSON.stringify(Object.values(journalById).map((e) => (e.status === "closed" ? Object.assign({}, e, { exitKind: NexusJournal.exitKindOf(e) }) : e)), null, 2)], { type: "application/json" });
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob); a.download = `nexus-journal-${new Date().toISOString().slice(0, 10)}.json`;
  document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  toast("Journal exported");
}

// ---------------------------------------------------------------- draw the position on TradingView
// The server keeps a record of the drawings this app made (cockpit/data/tv-drawings.json), so "Remove" only ever deletes our own.
const tvLocal = { drawn: {}, busy: new Set() };
async function loadTvDrawings() {
  try { tvLocal.drawn = (await (await fetch("/api/tradingview/drawings", { cache: "no-store" })).json()).drawings || {}; } catch (e) { tvLocal.drawn = {}; }
}
function setTvMessage(msg, isError) { const el = $("tvState"); el.hidden = !msg; setText(el, msg || ""); el.style.color = isError ? "var(--neg)" : ""; }
function renderTv(r) {
  const btn = $("detailTvBtn"), rm = $("detailTvRemoveBtn"), drawn = !!tvLocal.drawn[r.key], busy = tvLocal.busy.has(r.key);
  rm.hidden = !drawn; $("detailTvOpenBtn").hidden = !drawn;
  btn.disabled = busy; btn.classList.toggle("busy", busy); btn.setAttribute("aria-busy", String(busy));
  const label = busy ? "Drawing on TradingView…" : drawn ? "Redraw on TradingView" : "Draw on TradingView";
  btn.setAttribute("aria-label", label); btn.setAttribute("data-tip", label + " (D)");
  btn.querySelector("use").setAttribute("href", busy ? "#i-loader" : "#i-chart");
  const lbl = btn.querySelector(".lbl"); if (lbl) setText(lbl, busy ? "Drawing…" : label);
}
async function tvRequest(path, body) {
  const res = await fetch(path, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
  let data = {}; try { data = await res.json(); } catch (e) { /* empty body */ }
  if (!res.ok || data.ok === false) throw Object.assign(new Error(data.message || "TradingView did not accept the request."), { fix: data.fix || "", code: data.code || "" });
  return data;
}
async function drawOnTradingView(r, rowBtn) {
  if (!r || !Number.isFinite(r.entry) || tvLocal.busy.has(r.key)) return;
  tvLocal.busy.add(r.key);
  if (detailRow && detailRow.key === r.key) { renderTv(r); setTvMessage("Drawing on TradingView…"); }
  try {
    await Activity.run(`Drawing ${r.coin} on TradingView`, async () => {
      const tf = ["5m", "15m", "1h", "4h", "1d"].includes(r.tf) ? r.tf : "15m";
      const data = await tvRequest("/api/tradingview/position", { key: r.key, coin: r.coin, tf, dir: r.dir, entry: r.entry, stop: r.stop, target: r.target, time: confirmedAt(r) });
      tvLocal.drawn[r.key] = { id: data.entity_id, symbol: data.symbol, tf };
      toast("Drawn on TradingView");
      if (detailRow && detailRow.key === r.key) setTvMessage(`Drawn on TradingView as ${data.symbol}.`);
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

// ---------------------------------------------------------------- list and panel events
function setView(v, push) {
  if (!VIEWS.includes(v)) v = "open";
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
  const map = { fSearch: "q", fCoin: "coin", fExit: "exit" }, k = map[e.target.id];
  if (!k) return;
  viewState.shown = PAGE; viewState[k] = e.target.value;
  renderList(); writeHash("replace");
});
$("viewTools").addEventListener("click", (e) => { if (e.target.closest("#exportBtn")) exportJournal(); else if (e.target.closest("#addTradeBtn")) openAddDialog(); });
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
function setLayersMenu(open) { $("layersPanel").hidden = !open; $("layersBtn").setAttribute("aria-expanded", String(open)); }
$("layersBtn").addEventListener("click", () => setLayersMenu($("layersPanel").hidden));
document.addEventListener("pointerdown", (e) => { if (!$("layersPanel").hidden && !e.target.closest(".layers-menu")) setLayersMenu(false); });
$("drawer").addEventListener("cancel", (e) => { if (!$("layersPanel").hidden) { e.preventDefault(); setLayersMenu(false); $("layersBtn").focus(); } });
const CHART_TFS = ["1m", "5m", "15m", "1h", "4h", "1d"];
function paintTfTabs() { document.querySelectorAll("#tfTabs button.tf").forEach((x) => { const on = x.dataset.tf === chartTf; x.setAttribute("aria-selected", String(on)); x.tabIndex = on ? 0 : -1; }); }
function setChartTf(tf, focus) {
  chartTf = tf; writeHash("replace"); paintTfTabs();
  try { localStorage.setItem("nexusChartTf", tf); } catch (e) { /* storage blocked */ }
  if (focus) { const b = document.querySelector(`#tfTabs button.tf[data-tf="${tf}"]`); if (b) b.focus(); }
  drawChart();
}
$("tfTabs").addEventListener("click", (e) => { const b = e.target.closest("button.tf"); if (b) setChartTf(b.dataset.tf); });
$("tfTabs").addEventListener("keydown", (e) => {
  const i = CHART_TFS.indexOf(chartTf);
  const n = e.key === "ArrowRight" ? (i + 1) % CHART_TFS.length : e.key === "ArrowLeft" ? (i + CHART_TFS.length - 1) % CHART_TFS.length : e.key === "Home" ? 0 : e.key === "End" ? CHART_TFS.length - 1 : -1;
  if (n >= 0) { e.preventDefault(); setChartTf(CHART_TFS[n], true); }
});
// Times that move on their own: the killzone clock and the running results every 30 seconds.
setInterval(() => { if (!$("journalTab").hidden) { renderAll(); if (detailRow) { const row = findRow(detailRow.key); if (row) { detailRow = row; paintStatus(row); } } } }, 30000);
