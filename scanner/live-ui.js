// Live tab: scan loop, detection log, the five lists (one keyed table each), killzone clock and the detail drawer.

const LIVE_POLL_MS = 45000;
const barsByCoinTf = {};          // `${coin}|${tf}` -> candles, shared with the backtest tab
const lastResults = new Map();    // coin -> last good scan result. A coin that fails one tick keeps its old result.
let liveTimer = null, liveBusy = false, nextTickAt = 0, lastCheckAt = 0, lastScanSig = "";
let liveView = "live", detailRow = null, chartTf = "15m";
const PAGE = 50;
const viewState = { shown: PAGE, jSearch: "", jOutcome: "", jCoin: "" };
const VIEWS = ["live", "journaled"];
const sortByView = { live: { id: "time", dir: -1 }, journaled: { id: "time", dir: -1 } };
window.__stats = { ticks: 0, keyChanges: 0, firstScanMs: null, lastTickMs: null };

// Set text or html only when it changed, so an unchanged tick touches no DOM.
const setText = (el, t) => { if (el.textContent !== t) el.textContent = t; };
const setHTML = (el, h) => { if (el._h !== h) { el.innerHTML = h; el._h = h; } };

// ---------------------------------------------------------------- detection log
// Every setup the scanner ever detects is kept here, so nothing disappears when Kraken's candle window slides.
const LOG_KEY = "nexusDetections", LOG_CAP = 600;
let detLog = {};
try { detLog = JSON.parse(localStorage.getItem(LOG_KEY) || "{}"); } catch (e) { detLog = {}; }
const SNAP_FIELDS = ["key", "coin", "tf", "execTf", "dir", "grade", "pattern", "styleId", "sess", "time", "entryTime", "entry", "stop", "target", "targetKind", "rewardR", "riskUsd", "positionSize", "riskPct", "outcome", "rMultiple", "dollarResult", "resolvedTime", "zone", "scenario", "confluences", "points"];
function saveLog() {
  const keys = Object.keys(detLog);
  if (keys.length > LOG_CAP) keys.sort((a, b) => detLog[a].firstSeen - detLog[b].firstSeen).slice(0, keys.length - LOG_CAP).forEach((k) => delete detLog[k]);
  try { localStorage.setItem(LOG_KEY, JSON.stringify(detLog)); } catch (e) { /* storage full or blocked, the live view still works */ }
}
function logRows(rows) {
  let changed = false;
  for (const r of rows) {
    const cur = detLog[r.key];
    if (!cur) { const snap = {}; SNAP_FIELDS.forEach((f) => { if (r[f] !== undefined) snap[f] = r[f]; }); detLog[r.key] = { key: r.key, firstSeen: Date.now(), snap }; changed = true; continue; }
    if (cur.snap.entry !== r.entry || cur.snap.stop !== r.stop) window.__stats.keyChanges++;
    if (cur.snap.outcome !== r.outcome || cur.snap.resolvedTime !== r.resolvedTime) { cur.snap.outcome = r.outcome; cur.snap.resolvedTime = r.resolvedTime; cur.snap.rMultiple = r.rMultiple; cur.snap.dollarResult = r.dollarResult; changed = true; }
  }
  if (changed) saveLog();
}
const logToRow = (d) => Object.assign({}, d.snap, { key: d.key, loggedAt: d.firstSeen });

// ---------------------------------------------------------------- rows for each list
const allScanned = () => [...scannedByKey.values()];
const isFresh = (r, now) => r.outcome === "open" && now - confirmedAt(r) <= FRESH_MS;

function berlinMidnight(now) {
  const [d, m, y] = berlinFmt(now, { day: "2-digit", month: "2-digit", year: "numeric" }).split("/").map(Number);
  return berlinInputToMs(`${y}-${String(m).padStart(2, "0")}-${String(d).padStart(2, "0")}T00:00`);
}

// One state per trade, from closed 5m candles (see outcome.js). The table, the panel, the chart and the settling all read it.
const MS5_UI = 300000;
const livePrice = new Map(); // coin -> latest trade price from the socket. It only adds a hint, it never decides a result.
const closedFiveCache = new Map(); // coin -> { stamp, src, bars }, valid for one second and one candle array
function closedFive(coin, now) {
  const src = barsByCoinTf[coin + "|5m"], stamp = Math.floor(now / 1000), hit = closedFiveCache.get(coin);
  if (hit && hit.stamp === stamp && hit.src === src) return hit.bars;
  const bars = withLive(src || [], coin, "5m").filter((b) => b.time + MS5_UI <= now);
  closedFiveCache.set(coin, { stamp, src, bars });
  return bars;
}
function resolveRow(r, now) {
  if (!r || r.backtest || r.pending || ![r.entry, r.stop, r.target].every(Number.isFinite)) return r;
  now = now || Date.now();
  const je = journalById[r.key], saved = !!je && je.status === "closed";
  if (saved && r.resolvedTime != null) return r; // the result and its candle are both saved
  const trade = { dir: r.dir, entry: r.entry, stop: r.stop, target: r.target, entryAt: confirmedAt(r) };
  const lp = livePrice.get(r.coin), st = NexusOutcome.tradeState(trade, closedFive(r.coin, now), now, saved || !lp ? null : { price: lp.price });
  if (saved) { // the saved result stays. Candles only fill in where the marker goes, and only when they agree with it.
    const agree = (st.state === "stop" && r.outcome === "loss") || (st.state === "target" && r.outcome === "win");
    return r.resolvedTime == null && agree ? Object.assign({}, r, { resolvedTime: st.resolvedAt, endAt: st.resolvedAt }) : r;
  }
  if (st.state === "unknown") return r; // no candles back to the entry: keep what the scan or the journal says
  const won = st.outcome === "win" || st.outcome === "loss";
  return Object.assign({}, r, {
    outcome: st.outcome, rMultiple: won ? st.rMultiple : 0, dollarResult: won && Number.isFinite(r.riskUsd) ? st.rMultiple * r.riskUsd : null,
    resolvedTime: st.resolvedAt, endAt: st.resolvedAt, exitPrice: st.exitPrice, touching: st.touching,
  });
}
const rowEnterable = (r, now) => { const x = resolveRow(r, now); return NexusJournal.isEnterable(x, now, confirmedAt(x), FRESH_MS, x.touching); };
function rowsFor(view, now) {
  const entries = Object.values(journalById);
  if (view === "live") {
    // Only what you could take right now, plus the trades you took yourself that are still running.
    const scanned = allScanned().filter((r) => rowEnterable(r, now) && !NexusJournal.leavesLive(journalById[r.key]));
    const have = new Set(scanned.map((r) => r.key));
    const saved = entries.filter((e) => !have.has(e.id) && NexusJournal.staysInLive(e, rowEnterable(journalToRow(e), now))).map(journalToRow);
    return scanned.concat(saved).map((r) => resolveRow(r, now));
  }
  // Journaled: everything that is closed, and auto-saved setups that can no longer be entered but have not reached stop or target yet.
  const inLive = new Set(rowsFor("live", now).map((r) => r.key));
  const q = viewState.jSearch.trim().toLowerCase();
  return entries.filter((e) => !inLive.has(e.id) && (!viewState.jOutcome || e.outcome === viewState.jOutcome) && (!viewState.jCoin || e.coin === viewState.jCoin) &&
    (!q || [e.coin, e.pattern, e.sess, e.entryNote, e.exitNote, e.detectionVerdict].join(" ").toLowerCase().includes(q))).map(journalToRow).map((r) => resolveRow(r, now));
}

const EMPTY = {
  live: "No valid setup right now. You get an alert when one appears.",
  journaled: "Nothing here yet. Setups are saved here once they can no longer be entered.",
};

// ---------------------------------------------------------------- tables
const listGroup = dayGroups(() => liveView, () => renderList());
const tradeTable = makeTable($("mainTable"), tradeColumns(), { caption: "Trades", group: listGroup, onSort: (id) => sortBy(id), onRow: (k) => openKey(k), onAction: (a, k, el) => rowAction(a, k, el) });
function sortBy(id) {
  const s = sortByView[liveView]; if (!s) return;
  sortByView[liveView] = s.id === id ? { id, dir: -s.dir } : { id, dir: id === "coin" ? 1 : -1 };
  renderList(); writeHash("replace");
}
function openKey(key) { const r = findRow(key); if (r) openDetail(r); }
function rowAction(act, key, el) {
  const r = findRow(key);
  if (act === "copytrade" && r) copyText(tradeText(r), "the trade").then((ok) => { if (ok && el) flashDone(el); });
  else if (act === "tv" && r) drawOnTradingView(r, el);
  else if (act === "edit") openEdit(key);
  else if (act === "delete") openDelete(key);
}

let toolsView = "";
function renderTools() {
  if (toolsView === liveView) return;
  toolsView = liveView;
  const t = $("viewTools");
  if (liveView === "live") {
    t.innerHTML = "";
  } else if (liveView === "journaled") {
    t.innerHTML = `<div class="searchbox">${icon("search")}<label class="sr" for="fSearch">Search the journal</label><input type="search" id="fSearch" name="search" autocomplete="off" spellcheck="false" placeholder="Search trades"></div>` +
      `<label class="check-inline"><span class="sr">Outcome</span><select id="fOutcome" name="outcome" autocomplete="off"><option value="">All outcomes</option><option value="win">Win</option><option value="loss">Loss</option><option value="breakeven">Breakeven</option></select></label>` +
      `<label class="check-inline"><span class="sr">Coin</span><select id="fCoin" name="coin" autocomplete="off"><option value="">All coins</option>${WATCHLIST.map((c) => `<option>${c}</option>`).join("")}</select></label>` +
      `<button class="btn" id="dismissedBtn" type="button" hidden>Dismissed trades <span class="count" id="dismissedCount"></span></button>` +
      `<button class="btn" id="addTradeBtn" type="button">${icon("pencil", "sm")}Add missed trade</button>` +
      `<button class="btn" id="exportBtn" type="button">${icon("download", "sm")}Export</button>`;
    $("fSearch").value = viewState.jSearch; $("fOutcome").value = viewState.jOutcome; $("fCoin").value = viewState.jCoin;
  } else t.innerHTML = "";
}

function totalsHtml(rows) {
  if (liveView !== "journaled") return "";
  const closed = rows.map((r) => journalById[r.key]).filter((e) => e && e.status === "closed");
  const wins = closed.filter((e) => e.outcome === "win").length, losses = closed.filter((e) => e.outcome === "loss").length;
  const rs = closed.map((e) => e.rMultiple).filter(Number.isFinite), usd = closed.map((e) => e.dollarResult).filter(Number.isFinite);
  const tone = (n) => (n > 0 ? " pos" : n < 0 ? " neg" : "");
  const chip = (v, k, cls) => `<span class="chip"><b class="${cls || ""}">${v}</b> ${k}</span>`;
  const parts = [chip(rows.length, rows.length === 1 ? "trade" : "trades"), chip(wins, wins === 1 ? "win" : "wins"), chip(losses, losses === 1 ? "loss" : "losses")];
  if (rs.length) { const avg = rs.reduce((a, b) => a + b, 0) / rs.length; parts.push(chip(fmtR(avg), "average", tone(avg))); }
  if (usd.length) { const tot = usd.reduce((a, b) => a + b, 0); parts.push(chip(fmtUsd(tot), "total", tone(tot))); }
  return parts.join(" ");
}

// Several trades on one coin in one day stay clearly apart: each gets its number of the day (#1, #2 ...) next to the coin.
let tradeTags = new Map();
function refreshTradeTags() {
  const rows = Object.values(journalById).map(journalToRow).concat(allScanned().filter((r) => rowEnterable(r, Date.now())));
  tradeTags = NexusJournal.dayNumbers(rows, confirmedAt);
}

let scanning = false;
function renderList() {
  refreshTradeTags();
  const now = Date.now(), rows = rowsFor(liveView, now);
  renderTools();
  const dBtn = $("dismissedBtn");
  if (dBtn) { dBtn.hidden = !dismissedIds.size; setText($("dismissedCount"), String(dismissedIds.size)); }
  setHTML($("viewTotals"), totalsHtml(rows));
  const loading = scanning && lastResults.size === 0 && liveView === "live";
  const empty = !liveTimer && !lastResults.size && liveView === "live" ? "Press Start to scan the 15 coins. Valid setups appear here, with one alert for each." : EMPTY[liveView];
  const sel = detailRow && detailRow.key;
  // Only the first page is drawn: a journal of hundreds of trades would make every tab switch and sort slow. Totals still count them all.
  let shown = rows;
  if (rows.length > viewState.shown) shown = sortRowsFor(rows, sortByView[liveView]).slice(0, viewState.shown);
  // Day headers show when the list is sorted by time. Live has one day most of the time, so it only shows them when two days appear.
  const sortNow = sortByView[liveView], byTime = !sortNow || sortNow.id === "time", days = new Set(rows.map((r) => dayKeyOf(confirmedAt(r))));
  const grouped = byTime && (liveView === "journaled" || days.size > 1);
  const note = $("groupNote"), sortCol = !byTime && tradeColumns().find((c) => c.id === sortNow.id);
  const noteText = sortCol && days.size > 1 ? `Days are not shown while the table is sorted by ${sortCol.label.toLowerCase()}. Sort by time to group the trades by day.` : "";
  if (note.hidden === !!noteText) note.hidden = !noteText;
  setText(note, noteText);
  tradeTable.render(shown, { selectedKey: sel, sort: sortNow, empty, loading, now, grouped, groupStats: grouped ? dayStats(rows, listGroup) : null });
  renderMore(rows.length, shown.length);
  syncWatch();
  const entries = Object.values(journalById);
  const counts = { live: rowsFor("live", now).length, journaled: rowsFor("journaled", now).length };
  document.querySelectorAll("[data-count]").forEach((el) => setText(el, counts[el.dataset.count] ? String(counts[el.dataset.count]) : ""));
}

function sortRowsFor(rows, sort) {
  const c = sort && tradeColumns().find((x) => x.id === sort.id);
  if (!c || !c.sort) return rows;
  return rows.slice().sort((a, b) => { const x = c.sort(a), y = c.sort(b); return sort.dir * (typeof x === "string" ? x.localeCompare(y) : (x > y) - (x < y)); });
}
function renderMore(total, shown) {
  let wrap = $("moreWrap");
  if (!wrap) {
    $("mainTable").parentElement.insertAdjacentHTML("afterend", '<div class="more" id="moreWrap" hidden><span id="moreNote"></span><button class="btn" id="showMoreBtn" type="button">Show more</button></div>');
    wrap = $("moreWrap");
    $("showMoreBtn").addEventListener("click", () => { viewState.shown += PAGE; renderList(); });
  }
  const more = total > shown;
  if (wrap.hidden === more) wrap.hidden = !more;
  if (more) { setText($("moreNote"), `Showing ${shown} of ${total} trades`); setText($("showMoreBtn"), `Show ${Math.min(PAGE, total - shown)} more`); }
}

// The killzone clock: three cards, no trades in them.
function renderStrip() {
  const now = Date.now(), cards = NexusLive.buildBoard(now, [], []);
  const html = cards.map((c) => {
    const s = c.status === "active" ? "Active, " + c.countdownText : c.countdownText[0].toUpperCase() + c.countdownText.slice(1);
    const f = c.status === "active" ? Math.min(1, Math.max(0, (now - c.start) / (c.end - c.start))) : c.status === "finished" ? 1 : 0;
    return `<article class="kz ${c.status}" aria-label="${esc(c.name)}"><h3>${esc(c.name)}</h3><p class="t">${c.startText} to ${c.endText}<span class="tz"> Berlin</span></p><p class="s">${esc(s)}</p><div class="bar" aria-hidden="true"><span style="width:${(f * 100).toFixed(1)}%"></span></div></article>`;
  }).join("");
  setHTML($("kzBoard"), html);
}
const renderAll = () => { renderStrip(); renderList(); };

// ---------------------------------------------------------------- detail drawer
const chart = new CandleChart($("chartWrap"));
// ---------------------------------------------------------------- live candles and live price checks
// The socket adds the forming candle and the newest ones on top of the closed candles of the scan. They are only drawn and watched,
// the scan itself never sees them.
const liveCandles = new Map();   // "COIN|tf" -> Map(time -> candle)
function withLive(base, coin, tf) {
  const m = liveCandles.get(coin + "|" + tf);
  if (!m || !m.size || !base.length) return base;
  const out = base.filter((b) => !m.has(b.time));
  for (const c of m.values()) if (c.time >= base[0].time) out.push(c);
  return out.sort((a, b) => a.time - b.time);
}
function storeCandle(coin, tf, c) {
  const key = coin + "|" + tf; let m = liveCandles.get(key);
  if (!m) { m = new Map(); liveCandles.set(key, m); }
  m.set(c.time, c);
  if (m.size > 400) { const keep = new Set([...m.keys()].sort((a, b) => a - b).slice(-300)); for (const k of [...m.keys()]) if (!keep.has(k)) m.delete(k); }
}
const barsFor = (r, tf) => (r.backtest ? btBars[`${r.coin}|${tf}`] : withLive(barsByCoinTf[`${r.coin}|${tf}`] || [], r.coin, tf)) || [];
const TF_DAYS = { "5m": 1 / 288, "15m": 1 / 96, "1h": 1 / 24, "4h": 1 / 6, "1d": 1 };
async function refillChart(coin, tf, days) {
  try {
    const bars = await fetchSeries("kraken", coin, tf, Math.max(days, 3 * TF_DAYS[tf]));
    bars.forEach((b) => storeCandle(coin, tf, b));
    if (detailRow && !detailRow.backtest && detailRow.coin === coin && chartTf === tf) drawChart();
  } catch (e) { /* the socket or the next poll fills it in */ }
}

// The trades being watched: the ones you took, the fresh live setups and the one open in the panel.
function watchedRows() {
  const rows = [], now = Date.now();
  for (const e of Object.values(journalById)) if (e.status === "open") rows.push(journalToRow(e));
  for (const r of scannedByKey.values()) if (isFresh(r, now) && !journalById[r.key]) rows.push(r);
  if (detailRow && !detailRow.pending && !detailRow.backtest && !rows.some((x) => x.key === detailRow.key)) rows.push(detailRow);
  return rows;
}
// The socket only adds a hint. A price at the stop shows as "at the stop now" until a closed candle decides. Nothing is saved from it.
let touchTimer = 0, touchSig = "";
function scheduleTouchCheck() {
  if (touchTimer) return;
  touchTimer = setTimeout(() => {
    touchTimer = 0;
    const now = Date.now(), rows = watchedRows().map((r) => resolveRow(r, now));
    const sig = rows.map((r) => r.key + ":" + (r.touching || "") + ":" + r.outcome).join(",");
    if (sig === touchSig) return;
    touchSig = sig;
    renderList();
    if (detailRow) { const row = findRow(detailRow.key); if (row) { detailRow = row; drawerContent(row); drawChart(); } }
    for (const r of rows) {
      const je = journalById[r.key];
      if (!je || je.status !== "open" || (r.outcome !== "win" && r.outcome !== "loss")) continue;
      announceResolved({ id: r.key, coin: r.coin, dir: r.dir, target: r.target, stop: r.stop, outcome: r.outcome, source: je.source, taken: je.taken });
      settleSoon();
    }
  }, 400);
}
let settleTimer = 0;
function settleSoon() { if (settleTimer) return; settleTimer = setTimeout(() => { settleTimer = 0; settleOpenTrades(); }, 1500); }
// Called when a trade you took is decided by closed candles. Once per trade and result, whichever of the table or the saving notices first.
const announced = new Set();
function announceResolved(e) {
  if (!e || NexusJournal.isAuto(e) || e.taken === false || (e.outcome !== "win" && e.outcome !== "loss")) return;
  const mark = e.id + "|" + e.outcome;
  if (announced.has(mark)) return;
  announced.add(mark);
  const win = e.outcome === "win", side = e.dir === 1 ? "long" : "short", price = win ? e.target : e.stop;
  toast(`${win ? "Take profit" : "Stop loss"} reached: ${e.coin} ${side} at ${fmtPrice(price)}`, !win);
  notify(`${win ? "TAKE PROFIT" : "STOP LOSS"} reached: ${e.coin} ${side}`, `A closed candle touched ${fmtPrice(price)}.`);
}
const feed = KrakenFeed.create({
  onCandle(coin, tf, c) { storeCandle(coin, tf, c); if (detailRow && !detailRow.backtest && detailRow.coin === coin && chartTf === tf) drawChart(); if (tf === "5m") scheduleTouchCheck(); },
  onPrice(coin, price) { livePrice.set(coin, { price, time: Date.now() }); scheduleTouchCheck(); if (detailRow && detailRow.coin === coin) schedulePaintStatus(); },
  onState() { renderFeedState(); },
  onResume(ch) { if (ch) refillChart(ch.coin, ch.tf, 0); },
  poll(ch) { refillChart(ch.coin, ch.tf, 0.25); },
});
let watchSig = "";
function syncWatch() {
  const coins = [...new Set(watchedRows().map((r) => r.coin))].sort(), sig = coins.join(",");
  if (sig !== watchSig) { watchSig = sig; feed.setWatch(coins); }
}
const FEED_UI = { connecting: ["busy", "Connecting\u2026"], live: ["on", "Live"], reconnecting: ["warn", "Reconnecting\u2026"], polling: ["busy", "Polling every 5 seconds"], paused: ["", "Paused"], off: ["", ""] };
function renderFeedState() {
  const show = !!(detailRow && !detailRow.backtest) && feed.state !== "off";
  $("chartLive").hidden = !show;
  if (!show) return;
  const [cls, txt] = FEED_UI[feed.state] || ["", ""], d = $("chartLiveDot"), c = "dot " + cls + (cls === "busy" ? " pulse" : "");
  if (d.className !== c) d.className = c;
  setText($("chartLiveTxt"), txt); $("chartLive").title = txt;
}

function renderChecklist(r) {
  const box = $("checklistBox");
  box.hidden = !!r.pending || !!r.backtest || !!journalById[r.key] || !r.zone;
  if (box.hidden) return;
  const now = Date.now(), left = Math.max(0, readLiveInputs().accountSize * 0.01 - riskUsedToday());
  const fresh = isFresh(r, now), items = [];
  const add = (ok, t) => items.push(`<li class="${ok ? "" : "warn"}">${t}</li>`);
  add(fresh, fresh ? "The confirmation is fresh and the trade has not hit its stop or take profit." : "This setup is not fresh. Do not chase it, wait for the next one.");
  add(true, "The gate passed at the confirmation.");
  add(r.rewardR >= 1.5, `Reward to risk is ${fmtNum(r.rewardR, 2)}R (minimum 1.5R).`);
  add(left > 0, `Risk left today: $${fmtNum(left, 0, true)}.`);
  add(true, `Set the stop at ${fmtPrice(r.stop)} and the take profit at ${fmtPrice(r.target)} before you enter, then leave both alone.`);
  setHTML($("takeChecklist"), items.join(""));
}

function updateJournalUI(r) {
  const e = r.backtest || r.pending ? null : journalById[r.key];
  const autoOpen = !!e && NexusJournal.isAuto(e) && NexusJournal.isOpen(e); // saved by the app, not taken by you yet
  const show = { notTakenBox: !r.pending && !r.backtest && (!e || autoOpen), openTradeInfo: !!e && e.status === "open" && !autoOpen, closedTradeInfo: !!e && e.status === "closed", detailEditBtn: !!e && !autoOpen, detailDeleteBtn: !!e && !autoOpen, detailSep: !!e && !autoOpen };
  for (const [id, v] of Object.entries(show)) $(id).hidden = !v;
  renderChecklist(r);
  if (!e) return;
  const thumb = (img, p) => { img.hidden = !p; if (img.parentElement.parentElement.classList.contains("thumbs")) img.parentElement.hidden = !p; const src = p ? "/" + p + "?t=" + (e.editedAt || e.openedAt || 0) : ""; if (p && img.getAttribute("src") !== src) img.src = src; };
  if (e.status === "open") {
    setText($("openedAtText"), "This trade is open" + (e.openedAt ? ", saved " + berlinFmt(e.openedAt * 1000, { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" }) + " Berlin." : "."));
    thumb($("entryThumb"), e.entryScreenshot);
    setText($("entryNoteDisplay"), e.entryNote || "");
    return;
  }
  const o = e.outcome;
  const verdict = [e.detectionVerdict ? e.detectionVerdict + "." : "", e.followedRules === false ? "Rules were broken." : ""].filter(Boolean).join(" ");
  $("closedBanner").className = "banner";
  $("closedBanner").hidden = !verdict;
  setText($("closedBanner"), verdict);
  thumb($("closedEntryThumb"), e.entryScreenshot); thumb($("closedExitThumb"), e.exitScreenshot);
  setText($("closedNotes"), [e.entryNote && "Entry: " + e.entryNote, e.exitNote && "Exit: " + e.exitNote].filter(Boolean).join("\n"));
}

// ---------------------------------------------------------------- the status banner and the rule checks in the trade panel
const pctFrom = (p, level) => fmtNum((Math.abs(p - level) / p) * 100, 2) + "%";
function statusView(r, journal) {
  const now = Date.now(), lp = livePrice.get(r.coin);
  const closedJ = journal && journal.status === "closed" ? journal : null;
  const outcome = closedJ ? closedJ.outcome : r.outcome;
  const tookIt = !!journal && !(NexusJournal.isAuto(journal) && journal.status === "open");
  const rM = closedJ ? closedJ.rMultiple : r.rMultiple, usd = closedJ ? closedJ.dollarResult : r.dollarResult;
  const money = (Number.isFinite(rM) ? fmtR(rM) : "") + (Number.isFinite(usd) ? ` (${fmtUsd(usd)})` : "");
  const at = Number.isFinite(r.resolvedTime) ? ` at ${fmtBerlin(r.resolvedTime)} Berlin` : "";
  if (r.pending) return { tone: "wait", pill: "Forming", head: "Forming, nothing to enter yet", sub: "The confirmation candle has not closed. The entry, stop and take profit appear when it does." };
  if (outcome === "win") return { tone: "win", pill: "Target reached", head: "Take profit reached", sub: (money ? money + ". " : "") + (r.backtest ? "Backtest result, fees included." : `A closed 5 minute candle reached the target${at}.`) };
  if (outcome === "loss") return { tone: "loss", pill: "Stopped out", head: "Stop loss reached", sub: (money ? money + ". " : "") + (r.backtest ? "Backtest result, fees included." : `A closed 5 minute candle reached the stop${at}.`) };
  if (outcome && outcome !== "open") return { tone: "idle", pill: "Closed", head: "Closed", sub: money || "The trade is closed." };
  if (r.backtest) return { tone: "run", pill: "Still open", head: "Still open at the end of the test", sub: "No stop or take profit was reached in the data." };
  if (r.touching) return { tone: "warn", pill: "At the " + r.touching, head: `Price is at your ${r.touching === "stop" ? "stop loss" : "take profit"} right now`, sub: "Only a closed 5 minute candle decides the result, so price can still turn back." };
  const near = lp ? `Price ${fmtPrice(lp.price)}. ${pctFrom(lp.price, r.stop)} from your stop, ${pctFrom(lp.price, r.target)} from your take profit.` : "Waiting for the live price.";
  if (tookIt) return { tone: "run", pill: "Running", head: "You took this trade and it is running", sub: near };
  const left = FRESH_MS - (now - confirmedAt(r));
  if (left > 0) return { tone: "run", pill: "Valid now", head: "Valid now, you could still take it", sub: `Fresh for ${Math.ceil(left / 60000)} more minutes. ${lp ? near : ""}`.trim() };
  return { tone: "idle", pill: "Expired", head: "Expired, do not chase it", sub: "The 60 minute window has passed. Wait for the next setup." };
}
function paintStatus(r) {
  if (!r) return;
  const v = statusView(r, r.backtest ? null : journalById[r.key]), el = $("dStatus"), pill = $("dPill");
  const cls = "d-status " + v.tone;
  if (el.className !== cls) el.className = cls;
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
// The rules a setup passed, in the order the scanner checks them.
function ruleChecksFor(r) {
  if (r.pending || !r.zone) return [];
  const c = r.confluences || [], has = (t) => c.includes(t), z = r.zone, retest = z.kind === "level";
  const tf = r.execTf === "m15" ? "15m" : "5m", sess = SESS_NAME[r.sess] || r.sess || "the";
  const out = [];
  out.push([true, `The setup formed inside the ${sess} killzone.`]);
  out.push([true, retest ? `Price broke and held the ${zoneText(z, r.dir)}, then came back to it.` : `Price swept the ${zoneText(z, r.dir)}.`]);
  out.push([true, `A ${tf} ${z.chochType || "CHoCH"} closed ${retest ? "in the break direction" : "back inside the previous range"}${Number.isFinite(confirmedAt(r)) ? ` at ${fmtBerlin(confirmedAt(r))} Berlin` : ""}.`]);
  out.push([true, retest ? "The 15m EMA at the start of the killzone and the 1H swing agree with the trade." : (has("1H swing agrees") || !c.length ? "The 1H swing agrees, and neither the 15m nor the 5m EMA is against the trade." : "The 1H swing and the EMAs allowed the trade.")]);
  const gradeWhy = !c.length ? `Graded ${r.grade || "A"}.` : retest ? (r.grade === "A+" ? "Graded A+ because the Daily, 4H and 1H swings all agree." : "Graded A because not all of the Daily, 4H and 1H swings agree.")
    : (r.grade === "A+" ? "Graded A+ because the 4H swing is not with the trade." : "Graded A because the 4H swing agrees with the trade.");
  out.push([true, gradeWhy]);
  out.push([!Number.isFinite(r.rewardR) || r.rewardR >= 1.5 - 1e-6, `Reward to risk is ${fmtNum(r.rewardR, 2)}R, the minimum is 1.5R.`]);
  return out;
}
function renderRuleChecks(r) {
  const items = ruleChecksFor(r);
  setHTML($("ruleChecks"), items.map(([ok, t]) => `<li class="${ok ? "pass" : "fail"}"><span class="mark" aria-hidden="true"></span><span>${esc(t)}</span><span class="sr">${ok ? "Passed" : "Not met"}</span></li>`).join(""));
}

function drawerContent(r) {
  rowStore.set(r.key, r);
  const journal = r.backtest ? null : journalById[r.key], st = statusOf(r, journal, Date.now());
  setText($("dTitle"), `${r.coin} ${r.dir === 1 ? "long" : "short"}${r.grade && r.grade !== "-" ? ", " + r.grade : ""}${r.pending ? ", forming" : ""}`);
  setText($("dSub"), r.pending ? `${r.pattern}, ${SESS_NAME[r.sess] || r.sess}, now` : `${r.pattern || "-"}, ${SESS_NAME[r.sess] || r.sess || "-"}, ${fmtBerlin(confirmedAt(r))} Berlin`);
  const copy = (k) => (r.pending ? "" : `<button class="icon-btn sm" type="button" data-copy="${k}" data-rowkey="${esc(r.key)}" aria-label="Copy ${k === "target" ? "take profit" : k === "stop" ? "stop loss" : "entry"}" data-tip="Copy">${icon("copy", "sm")}</button>`);
  const stopSub = r.pending ? `beyond the ${r.zone.kind === "level" ? "retest wick" : "sweep"}` : `${pct(r.entry, r.stop)} ${r.dir === 1 ? "below" : "above"} entry, 1R risk`;
  const tpSub = r.pending ? "1.5R from the entry" : `${pct(r.target, r.entry)} ${r.dir === 1 ? "above" : "below"} entry` + (Number.isFinite(r.rewardR) ? `, ${fmtNum(r.rewardR, 1)}R` : "");
  setHTML($("dPrices"),
    `<div class="p"><div class="k"><span>Entry</span>${copy("entry")}</div><span class="v">${r.pending ? "-" : fmtPrice(r.entry)}</span><span class="s">${r.pending ? "when it confirms" : "at the candle close"}</span></div>` +
    `<div class="p stop"><div class="k"><span>Stop loss</span>${copy("stop")}</div><span class="v">${r.pending ? "-" : fmtPrice(r.stop)}</span><span class="s">${stopSub}</span></div>` +
    `<div class="p tp"><div class="k"><span>Take profit</span>${copy("target")}</div><span class="v">${r.pending ? "-" : fmtPrice(r.target)}</span><span class="s">${tpSub}</span></div>`);
  const meta = [];
  if (!r.pending) {
    meta.push(Number.isFinite(r.riskUsd) ? `Risk $${fmtNum(r.riskUsd, 0, true)}` + (Number.isFinite(r.positionSize) ? `, size ${fmtSize(r.positionSize)}` : "") : "Risk not recorded");
    if (Number.isFinite(r.rewardR)) meta.push(`Reward to risk ${fmtNum(r.rewardR, 1)}R`);
  }
  if (r.sess) meta.push(`${SESS_NAME[r.sess] || r.sess} killzone`);
  setHTML($("dMeta"), meta.map((m) => `<span>${esc(m)}</span>`).join(""));
  paintStatus(r);
  renderRuleChecks(r);
  const words = describe(r), hasChecks = ruleChecksFor(r).length > 0;
  setText($("dText"), (hasChecks ? words.split("\n").slice(1).join("\n") : words) + (r.backtest && r.outcome !== "open" ? `\nResult: ${r.outcome} at ${fmtR(r.rMultiple)} = ${fmtUsd(r.dollarResult)}, fee included.` : ""));
  $("detailCopyBtn").hidden = !!r.pending;
  renderTv(r);
  updateJournalUI(r);
  renderAutopsy(r);
}

// ---------------------------------------------------------------- draw the position on TradingView
// The server keeps a record of the drawings this app made (trade-journal/tv-drawings.json), so "Remove" only ever deletes our own.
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
  const label = busy ? "Drawing on TradingView\u2026" : drawn ? "Redraw on TradingView" : "Draw on TradingView";
  btn.setAttribute("aria-label", label); btn.setAttribute("data-tip", label + " (D)");
  btn.querySelector("use").setAttribute("href", busy ? "#i-loader" : "#i-chart");
  const lbl = btn.querySelector(".lbl"); if (lbl) setText(lbl, busy ? "Drawing\u2026" : drawn ? "Redraw on TradingView" : "Draw on TradingView");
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
  if (rowBtn) { rowBtn.classList.add("busy"); rowBtn.setAttribute("aria-busy", "true"); }
  if (detailRow && detailRow.key === r.key) { renderTv(r); setTvMessage("Drawing on TradingView\u2026"); }
  try {
    const data = await tvRequest("/api/tradingview/position", { key: r.key, coin: r.coin, tf: r.tf || "15m", dir: r.dir, entry: r.entry, stop: r.stop, target: r.target, time: confirmedAt(r) });
    tvLocal.drawn[r.key] = { id: data.entity_id, symbol: data.symbol, tf: r.tf };
    toast("Drawn on TradingView");
    if (detailRow && detailRow.key === r.key) setTvMessage(`Drawn on TradingView as ${data.symbol}, ${fmtNum(data.risk_reward, 2)}R.`);
    if (rowBtn) flashDone(rowBtn);
  } catch (err) {
    const msg = err.message + (err.fix ? " " + err.fix : "");
    toast(err.message, true);
    if (detailRow && detailRow.key === r.key) setTvMessage(msg, true);
  } finally {
    tvLocal.busy.delete(r.key);
    if (rowBtn) { rowBtn.classList.remove("busy"); rowBtn.removeAttribute("aria-busy"); }
    if (detailRow && detailRow.key === r.key) renderTv(r);
  }
}
async function removeFromTradingView(r) {
  if (!r || !tvLocal.drawn[r.key]) return;
  try {
    await tvRequest("/api/tradingview/remove", { key: r.key });
    delete tvLocal.drawn[r.key];
    toast("Removed from TradingView"); setTvMessage("");
  } catch (err) { toast(err.message, true); setTvMessage(err.message + (err.fix ? " " + err.fix : ""), true); }
  if (detailRow && detailRow.key === r.key) renderTv(r);
}
async function openInTradingView(r) {
  if (!r || !tvLocal.drawn[r.key]) return;
  try { await tvRequest("/api/tradingview/open", { key: r.key, time: confirmedAt(r) }); toast("Opened in TradingView"); }
  catch (err) { toast(err.message, true); setTvMessage(err.message + (err.fix ? " " + err.fix : ""), true); }
}
$("detailTvOpenBtn").addEventListener("click", () => detailRow && openInTradingView(detailRow));
$("detailTvBtn").addEventListener("click", () => detailRow && drawOnTradingView(detailRow));
$("detailTvRemoveBtn").addEventListener("click", () => detailRow && removeFromTradingView(detailRow));

// A trade opened from the address bar or the journal before the live scan has candles for its coin loads them itself.
const candleLoads = new Set();
const CANDLE_MS_LOAD = { "5m": 300000, "15m": 900000, "1h": 3600000, "4h": 14400000, "1d": 86400000 };
const CANDLE_DAYS_LOAD = { "5m": 2.3, "15m": 7, "1h": 28, "4h": 110, "1d": 250 };
function loadMissingCandles(r, tf, quiet) {
  const key = `${r.coin}|${tf}`;
  if (r.backtest || candleLoads.has(key) || !KRAKEN_PAIRS[r.coin]) return;
  candleLoads.add(key);
  if (!quiet) chart.showMessage("Loading candles…");
  fetchSeries("kraken", r.coin, tf, CANDLE_DAYS_LOAD[tf])
    .then((bars) => { barsByCoinTf[key] = bars.filter((b) => b.time + CANDLE_MS_LOAD[tf] <= Date.now()); })
    .catch(() => { if (!quiet) chart.showMessage("Could not load candles for " + r.coin + ". Check the connection and try again."); })
    .finally(() => {
      candleLoads.delete(key);
      if (detailRow && detailRow.coin === r.coin && chartTf === tf && (barsByCoinTf[key] || []).length > 1) drawChart();
      if (detailRow && detailRow.coin === r.coin && tf === "5m") renderAutopsy(detailRow);
    });
}
// What happened after the entry, from the 5m candles the app already has. Observations only. Loads the 5m candles once per coin when missing.
const autopsyTried = new Set();
function renderAutopsy(r) {
  const box = $("autopsyBox");
  if (!r || r.pending || r.backtest) { box.hidden = true; return; }
  box.hidden = false;
  const bars = barsFor(r, "5m"), key = `${r.coin}|5m`;
  const say = (t) => { setHTML($("autopsyList"), `<li>${esc(t)}</li>`); setHTML($("autopsyStats"), ""); };
  if (bars.length < 2) {
    if (!autopsyTried.has(key)) { autopsyTried.add(key); loadMissingCandles(r, "5m", true); }
    return say(candleLoads.has(key) ? "Loading candles…" : "Not enough candles");
  }
  const a = NexusAutopsy.analyzeTrade({ dir: r.dir, entry: r.entry, stop: r.stop, target: r.target, entryAt: confirmedAt(r) }, bars, Date.now());
  if (!a.enough) return say(a.reason);
  const item = (k, v) => `<div><dt>${k}</dt><dd>${esc(v)}</dd></div>`;
  const result = a.exit === "stop" ? `Stop after ${a.minutesToResolution} min` : a.exit === "target" ? `Target after ${a.minutesToResolution} min` : a.exit === "day end" ? "Day end" : `Running ${a.minutesToResolution} min`;
  setHTML($("autopsyList"), a.findings.map((f) => `<li>${esc(f)}</li>`).join(""));
  setHTML($("autopsyStats"), item("Best move", `${fmtNum(a.mfeR, 2)}R`) + item("Worst move", `${fmtNum(a.maeR, 2)}R`) +
    item("Stop width", a.stopDistanceInAtr !== null ? `${fmtNum(a.stopDistanceInAtr, 1)} ATR` : `${fmtNum(a.stopDistancePct, 2)}%`) + item("Result", result));
}

function drawChart() {
  if (!detailRow) return;
  feed.setChart(detailRow.backtest ? null : detailRow.coin, chartTf); renderFeedState();
  const bars = barsFor(detailRow, chartTf);
  if (bars.length < 2) { loadMissingCandles(detailRow, chartTf); return; }
  chart.setData(bars, resolveRow(detailRow), chartTf);
}

function openDetail(r) {
  const fresh = !detailRow || detailRow.key !== r.key;
  detailRow = r;
  writeHash();
  const dlg = $("drawer"); if (!dlg.open) dlg.showModal();
  if (fresh) {
    $("tradeRiskPct").value = ((r.grade === "A+" ? readLiveInputs().riskPctAPlus : readLiveInputs().riskPctA) * 100).toFixed(2).replace(/\.?0+$/, "");
    setText($("takeStatus"), ""); setText($("closeStatus"), "");
    ["outcomeSelect", "rMultipleInput", "dollarResultInput", "exitScreenshotInput", "exitNoteInput"].forEach((id) => { $(id).value = ""; });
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
  const raw = journalById[key] ? journalToRow(journalById[key]) : scannedByKey.get(key) || (detLog[key] && logToRow(detLog[key])) || null;
  return raw ? resolveRow(raw) : null;
}

// Called by the journal code after a save or delete.
function afterJournalChange(key, deleted) {
  updateRiskBudget();
  saveJournalCache();
  if (detailRow && detailRow.key === key) {
    const row = deleted && !scannedByKey.has(key) && !detLog[key] ? null : findRow(key);
    if (row) { detailRow = row; drawerContent(row); drawChart(); } else closeDetail();
  }
  renderList();
}

// ---------------------------------------------------------------- events
function setView(v, push) {
  if (!VIEWS.includes(v)) v = "live";
  if (v !== liveView) viewState.shown = PAGE;
  liveView = v;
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
  const id = e.target.id;
  viewState.shown = PAGE;
  if (id === "fSearch") viewState.jSearch = e.target.value; else if (id === "fOutcome") viewState.jOutcome = e.target.value; else if (id === "fCoin") viewState.jCoin = e.target.value;
  renderList(); writeHash("replace");
});
$("viewTools").addEventListener("click", (e) => { if (e.target.closest("#exportBtn")) exportJournal(); else if (e.target.closest("#addTradeBtn")) openAddDialog(); else if (e.target.closest("#dismissedBtn")) openDismissed(); });
$("detailCloseBtn").addEventListener("click", closeDetail);
$("detailCopyBtn").addEventListener("click", () => detailRow && copyText(tradeText(detailRow), "the trade").then((ok) => { if (ok) flashDone($("detailCopyBtn")); }));
$("detailEditBtn").addEventListener("click", () => detailRow && openEdit(detailRow.key));
$("detailDeleteBtn").addEventListener("click", () => detailRow && openDelete(detailRow.key));
$("chartReset").addEventListener("click", () => chart.reset());
$("chartFit").addEventListener("click", () => chart.fitPrice());
function setChartTf(tf, focus) {
  chartTf = tf; writeHash("replace"); paintTfTabs();
  if (focus) { const b = document.querySelector(`#tfTabs button.tf[data-tf="${tf}"]`); if (b) b.focus(); }
  drawChart();
}
$("tfTabs").addEventListener("click", (e) => { const b = e.target.closest("button.tf"); if (b) setChartTf(b.dataset.tf); });
$("tfTabs").addEventListener("keydown", (e) => {
  const order = ["5m", "15m", "1h", "4h", "1d"], i = order.indexOf(chartTf);
  const n = e.key === "ArrowRight" ? (i + 1) % order.length : e.key === "ArrowLeft" ? (i + order.length - 1) % order.length : e.key === "Home" ? 0 : e.key === "End" ? order.length - 1 : -1;
  if (n >= 0) { e.preventDefault(); setChartTf(order[n], true); }
});
// The three settings are always visible and remembered on this computer.
const SETTINGS_KEY = "nexusSettings";
try { const saved = JSON.parse(localStorage.getItem(SETTINGS_KEY) || "{}"); for (const id of ["accountSize", "riskPctA", "riskPctAPlus"]) if (saved[id] != null) $(id).value = saved[id]; } catch (e) { /* storage blocked */ }
["accountSize", "riskPctA", "riskPctAPlus"].forEach((id) => $(id).addEventListener("input", () => {
  try { localStorage.setItem(SETTINGS_KEY, JSON.stringify(Object.fromEntries(["accountSize", "riskPctA", "riskPctAPlus"].map((k) => [k, $(k).value])))); } catch (e) { /* storage blocked */ }
  updateRiskBudget(); if (detailRow) refreshDetail();
}));

// Why a setup can no longer be taken, or "" when it can. A setup that already hit its stop or target, or whose price is at one now, is over.
function takeBlocker(r, now) {
  const je = journalById[r.key], x = resolveRow(r, now);
  if (je && je.status === "closed") return "This trade is already closed. It can no longer be taken.";
  if (x.outcome === "win") return "This setup already reached its take profit. It can no longer be taken.";
  if (x.outcome === "loss") return "This setup already reached its stop loss. It can no longer be taken.";
  if (x.touching) return `Price is at the ${x.touching === "stop" ? "stop loss" : "take profit"} right now. Wait for the next setup.`;
  return "";
}
$("takeTradeBtn").addEventListener("click", async () => {
  const r = detailRow; if (!r || r.pending || r.backtest) return;
  const blocked = takeBlocker(r, Date.now());
  if (blocked) { setText($("takeStatus"), blocked); toast(blocked, true); return; }
  if (Date.now() - confirmedAt(r) > FRESH_MS && !window.confirm("This setup is older than 60 minutes and price may have moved far from the entry. Take it anyway?")) return;
  const account = readLiveInputs().accountSize, chosen = Math.min(1, Math.max(0.05, +$("tradeRiskPct").value || 0.5));
  const remaining = account * 0.01 - riskUsedToday();
  if (remaining <= 0 && !window.confirm("Today's 1% risk budget is already used. Save this trade anyway?")) return;
  const riskUsd = Math.max(0, Math.min(account * chosen / 100, remaining > 0 ? remaining : Infinity));
  if (riskUsd < account * chosen / 100) toast(`Risk reduced to $${fmtNum(riskUsd, 0, true)} to stay inside the 1% daily budget`);
  try {
    await openJournalTrade(Object.assign({}, r, { riskUsd, positionSize: riskUsd / Math.abs(r.entry - r.stop) }), "", null);
    toast("Saved as running"); afterJournalChange(r.key);
  } catch (err) { setText($("takeStatus"), err.message); toast(err.message, true); }
});
$("confirmCloseBtn").addEventListener("click", async () => {
  const r = detailRow; if (!r) return;
  const outcome = $("outcomeSelect").value;
  if (!outcome) { setText($("closeStatus"), "Choose an outcome first."); return; }
  try {
    const file = $("exitScreenshotInput").files[0];
    await closeJournalTrade(r.key, { outcome, rMultiple: $("rMultipleInput").value, dollarResult: $("dollarResultInput").value, note: $("exitNoteInput").value,
      screenshot: file ? await fileToBase64(file) : null, followedRules: $("followedRulesInput").checked,
      detectionVerdict: outcome === "win" ? "The setup was right" : outcome === "loss" ? "The setup was wrong" : "Not judged" });
    toast("Trade closed"); afterJournalChange(r.key);
  } catch (err) { setText($("closeStatus"), err.message); toast(err.message, true); }
});

// ---------------------------------------------------------------- scan loop
const scanBar = $("scanBar"), scanFill = scanBar.firstElementChild;
const setProgress = (f) => { scanFill.style.transform = `scaleX(${f})`; };
const setLive = (state, text) => { const d = $("liveDot"), c = "dot " + state + (state === "busy" ? " pulse" : ""); if (d.className !== c) d.className = c; setText($("liveStatus"), text); };
const yieldFrame = () => new Promise((r) => setTimeout(r, 0));
// One button: Start when idle, a spinner while starting, Stop while running.
function setStartState(state) {
  const b = $("liveToggleBtn"), lbl = b.querySelector(".lbl");
  b.classList.toggle("loading", state === "starting"); b.disabled = state === "starting";
  b.classList.toggle("primary", state !== "running");
  b.querySelector("use").setAttribute("href", state === "running" ? "#i-stop" : "#i-play");
  lbl.textContent = state === "starting" ? "Starting\u2026" : state === "running" ? "Stop" : "Start";
  b.setAttribute("aria-busy", String(state === "starting"));
  b.setAttribute("aria-label", state === "running" ? "Stop the scan" : state === "starting" ? "Starting the scan" : "Start the scan");
}

async function liveTick() {
  if (liveBusy) return;
  liveBusy = true; scanning = true;
  const t0 = performance.now();
  const inputs = readLiveInputs(), opts = { fee: 0.0005, accountSize: inputs.accountSize, riskPctA: inputs.riskPctA, riskPctAPlus: inputs.riskPctAPlus };
  const failed = [];
  let done = 0, next = 0;
  const slow = () => performance.now() - t0 > 350; // a tick that only reads cached candles shows no progress at all
  async function scanOne(coin) {
    try {
      const r = await NexusLive.runCoin(coin, opts);
      lastResults.set(coin, r);
      for (const [tf, key] of [["m5", "5m"], ["m15", "15m"], ["h1", "1h"], ["h4", "4h"], ["d", "1d"]]) barsByCoinTf[`${coin}|${key}`] = r.data[tf];
    } catch (e) { console.warn("live scan failed for", coin, e); failed.push(coin); }
    done++;
    if (slow()) { scanBar.classList.add("on"); setProgress(Math.max(0.03, done / WATCHLIST.length)); setLive("busy", `Scanning ${done} of ${WATCHLIST.length} coins\u2026`); }
    await yieldFrame();
  }
  const worker = async () => { while (next < WATCHLIST.length) await scanOne(WATCHLIST[next++]); };
  try {
    await Promise.all([worker(), worker(), worker()]);
    const fresh = [], scanned = new Map();
    for (const [coin, r] of lastResults) for (const s of r.setups) { const row = NexusLive.toUi(s, coin, opts); scanned.set(row.key, row); fresh.push(row); }
    const sig = fresh.map((r) => [r.key, r.outcome, r.resolvedTime, r.entry, r.stop, r.target].join(",")).join(";") + "|" + [...lastResults].map(([c, r]) => c + ":" + r.pending.map((p) => p.zoneKey + p.gateOk).join(",")).join(";") + "|" + [...lastResults.values()].map((r) => r.data.m5[r.data.m5.length - 1].time).join(",");
    const changed = sig !== lastScanSig;
    if (changed) {
      lastScanSig = sig;
      scannedByKey.clear(); scanned.forEach((v, k) => scannedByKey.set(k, v));
      logRows(fresh.map((r) => resolveRow(r)));
      alertValidSetups(fresh);
      if (!watcher.alive) batchAutoJournal(null, { quiet: true }).then(() => { settleOpenTrades(); }).catch(() => {}); // the watcher journals and settles while it runs
    }
    lastCheckAt = Date.now(); nextTickAt = Date.now() + LIVE_POLL_MS;
    window.__stats.ticks++; window.__stats.lastTickMs = Math.round(performance.now() - t0); if (window.__stats.firstScanMs == null) window.__stats.firstScanMs = window.__stats.lastTickMs;
    scanning = false;
    if (changed) { updateRiskBudget(); renderAll(); refreshDetail(); restoreTradeFromHash(); }
    if (hashTrade && lastResults.size) dropStaleTrade(); // the first scan is in and the trade in the address is not there
    else renderStrip();
    if (liveTimer) { setStartState("running"); $("nextCheck").hidden = false; }
    setLive(failed.length ? "warn" : "on", `Live, checked ${berlinFmt(lastCheckAt, { hour: "2-digit", minute: "2-digit", second: "2-digit" })}, ${WATCHLIST.length - failed.length} of ${WATCHLIST.length} coins` + (failed.length ? ` (${failed.join(", ")} kept old data)` : ""));
  } finally {
    liveBusy = false; scanning = false;
    if (scanBar.classList.contains("on")) { setProgress(1); setTimeout(() => { if (!liveBusy) { scanBar.classList.remove("on"); setProgress(0); } }, 450); }
  }
}
// One alert per valid setup, ever: the ledger survives a reload. Only a setup you could take right now alerts, never a wait for confirmation.
const alertLedger = NexusJournal.createAlertLedger(localStorage, "nexusAlerted", 3 * 86400000);
// The background watcher (npm run watch) alerts when the browser is closed. While it runs, the page leaves the alert to it for the
// setups it has already alerted, and tells the server about the ones it alerted itself so the watcher stays quiet about them.
const watcher = { alive: false, keys: new Set() };
function refreshWatcher() {
  fetch("/api/watcher", { cache: "no-store" }).then((r) => (r.ok ? r.json() : null)).then((w) => { if (w) { watcher.alive = !!w.alive; watcher.keys = new Set(w.keys || []); } }).catch(() => { watcher.alive = false; });
}
refreshWatcher();
function ackAlert(key) { fetch("/api/watcher/ack", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ keys: [key] }) }).catch(() => {}); }
function alertValidSetups(rows) {
  const now = Date.now(), valid = rows.filter((r) => rowEnterable(r, now));
  refreshWatcher();
  if (alertLedger.isFirstRun()) { valid.forEach((r) => alertLedger.add(r.key, now)); if (!valid.length) alertLedger.add("_init", now); return; }
  for (const row of valid) {
    if (alertLedger.has(row.key)) continue;
    alertLedger.add(row.key, now);
    if (watcher.alive && watcher.keys.has(row.key)) continue; // the watcher already alerted this one
    ackAlert(row.key);
    notify(`ENTRY NOW: ${row.grade} ${row.pattern} ${row.dir === 1 ? "Long" : "Short"} ${row.coin}`, `Entry ${fmtPrice(row.entry)}, stop ${fmtPrice(row.stop)}, take profit ${fmtPrice(row.target)} (${fmtNum(row.rewardR, 1)}R)`);
  }
}

// ---------------------------------------------------------------- page state (see app-state.js)
// The address bar is the single source of truth: tab, list, filters, sort, open trade and chart timeframe. Changes that Back should
// return to (tab, list, a trade opened) push a history entry, filter typing and sorting replace it. Back and Forward re-apply it.
const SORT_IDS = tradeColumns().filter((c) => c.sort).map((c) => c.id);
const TF_KEY = "nexusChartTf";
let lastState = null, applying = false, hashTrade = null;
function stateNow() {
  return {
    tab: $("backtestTab").hidden ? "live" : "backtest", view: liveView, q: viewState.jSearch, outcome: viewState.jOutcome, coin: viewState.jCoin,
    trade: detailRow && !detailRow.backtest ? detailRow.key : "", tf: chartTf, sl: NexusState.formatSort(sortByView.live), sj: NexusState.formatSort(sortByView.journaled),
  };
}
function writeHash(kind) {
  if (applying) return;
  const st = stateNow(), h = NexusState.serialize(st), k = kind || NexusState.navKind(lastState, st);
  lastState = st;
  try { localStorage.setItem(TF_KEY, chartTf); } catch (e) { /* storage blocked */ }
  if (location.hash === h || (!location.hash && !h)) return;
  const url = location.pathname + location.search + h;
  if (k === "push") history.pushState({ nx: 1, trade: !!st.trade }, "", url); else history.replaceState(history.state, "", url);
}
function paintTfTabs() {
  document.querySelectorAll("#tfTabs button.tf").forEach((x) => { const on = x.dataset.tf === chartTf; x.setAttribute("aria-selected", String(on)); x.tabIndex = on ? 0 : -1; });
}
// Make the filter controls show the state (they are only in the page while the Journaled list is open).
function syncFilterControls() {
  const f = { fSearch: viewState.jSearch, fOutcome: viewState.jOutcome, fCoin: viewState.jCoin };
  for (const [id, v] of Object.entries(f)) { const el = $(id); if (el && el.value !== v) el.value = v; }
}
// Put the page in the state of the address bar. Used at start and for Back and Forward. Nothing is written back while it runs.
function readHash() {
  const st = NexusState.parseHash(location.hash, { coins: WATCHLIST, sortIds: SORT_IDS });
  applying = true;
  try {
    viewState.jSearch = st.q; viewState.jOutcome = st.outcome; viewState.jCoin = st.coin;
    sortByView.live = NexusState.parseSort(st.sl); sortByView.journaled = NexusState.parseSort(st.sj);
    let saved = null; try { saved = localStorage.getItem(TF_KEY); } catch (e) { /* storage blocked */ }
    const hasTf = new URLSearchParams(location.hash.slice(1)).has("tf");
    chartTf = hasTf ? st.tf : NexusState.TFS.includes(saved) ? saved : st.tf;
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
    osc.frequency.value = title.includes("ENTRY") ? 1200 : 880; osc.connect(g); g.connect(ctx.destination); g.gain.setValueAtTime(0.12, ctx.currentTime);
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
  liveTimer = setInterval(liveTick, LIVE_POLL_MS);
  scanning = true; setLive("busy", "Starting\u2026"); renderList();
  liveTick();
}
function stopLive() {
  clearInterval(liveTimer); liveTimer = null;
  setStartState("idle"); $("nextCheck").hidden = true;
  setLive("", "Stopped");
  try { localStorage.removeItem("nexusLiveRunning"); } catch (e) { /* ignore */ }
  renderList();
}
const toggleLive = () => (liveTimer ? stopLive() : startLive());
$("liveToggleBtn").addEventListener("click", toggleLive);
// Times that move on their own: the countdown each second, the "min left" texts and the clock once a minute.
setInterval(() => { if (liveTimer && nextTickAt) setText($("nextCheckIn"), liveBusy ? "scanning" : Math.max(0, Math.round((nextTickAt - Date.now()) / 1000)) + "\u00a0s"); }, 1000);
setInterval(() => { if (!$("liveTab").hidden) { renderAll(); if (detailRow) refreshDetail(); } }, 30000);
