// Market blocks shared by the chart, the market map and the studies, checked against the Nexus Pine indicator on TradingView:
//   - the Cockpit's markets (KRAKEN_PAIRS, WATCHLIST), from the one list in engine/markets.js
//   - killzone clock windows in New York time (sessionOf, tagSessions)
//   - swing structure, internal structure (CHoCH and BOS), the EMA channel and the RSI
// Candles come from the server (/api/candles, the Kraken history), never from here.

const MARKETS_LIST = (typeof module !== "undefined" && module.exports ? require("./markets.js") : globalThis.NexusMarkets).MARKETS;
const KRAKEN_PAIRS = Object.fromEntries(MARKETS_LIST.map((m) => [m.coin, m.kraken]));

const WATCHLIST = Object.keys(KRAKEN_PAIRS); // the coins of the Cockpit

// ----------------------------------------------------------------------------
// Sessions / killzones — real US daylight-saving calendar
// ----------------------------------------------------------------------------

// The daylight-saving window of the last year asked: the chart asks for every candle of every session on every drawing, and
// the window changes once a year (a replay step spent 6 ms here).
let dstYear = null; // { from, to, start, end }: the year in ms and its daylight-saving window
function nyOffsetHours(utcMs) {
  if (!dstYear || utcMs < dstYear.from || utcMs >= dstYear.to) {
    const year = new Date(utcMs).getUTCFullYear();
    const marchFirst = new Date(Date.UTC(year, 2, 1)).getUTCDay();
    const secondSundayMarch = 1 + ((7 - marchFirst) % 7) + 7;
    const novFirst = new Date(Date.UTC(year, 10, 1)).getUTCDay();
    const firstSundayNov = 1 + ((7 - novFirst) % 7);
    dstYear = { from: Date.UTC(year, 0, 1), to: Date.UTC(year + 1, 0, 1), start: Date.UTC(year, 2, secondSundayMarch, 7, 0, 0), end: Date.UTC(year, 10, firstSundayNov, 6, 0, 0) };
  }
  return utcMs >= dstYear.start && utcMs < dstYear.end ? 4 : 5;
}

const SESSION_WINDOWS = [["Asia", 20, 24], ["London", 2, 5], ["NYAM", 9.5, 11], ["NYLunch", 12, 13], ["NYPM", 13.5, 16]];

function sessionOf(utcMs) {
  const off = nyOffsetHours(utcMs);
  const d = new Date(utcMs - off * 3600 * 1000);
  const h = d.getUTCHours() + d.getUTCMinutes() / 60;
  for (const [name, a, b] of SESSION_WINDOWS) if (h >= a && h < b) return name;
  return null;
}

function tagSessions(bars) {
  const groups = [];
  let cur = null;
  for (const b of bars) {
    const s = sessionOf(b.time);
    if (!s) { cur = null; continue; }
    const off = nyOffsetHours(b.time);
    const nyDate = new Date(b.time - off * 3600 * 1000).toISOString().slice(0, 10);
    const key = nyDate + "|" + s;
    if (!cur || cur.key !== key) { cur = { key, sess: s, day: nyDate, bars: [] }; groups.push(cur); }
    cur.bars.push(b);
  }
  return groups;
}

// ----------------------------------------------------------------------------
// Swing structure — ported from f_ms_state + f_swing_structure_bias
// piv_len: 8 below 1H, 10 for 1H and up (the project's own pivot-length rule)
// ----------------------------------------------------------------------------

function getHiLabel(price, pivot, ref) {
  if (pivot == null) return "High";
  if (price <= pivot) return "LH";
  if (ref == null) return "High";
  return price > ref ? "HH" : "High";
}
function getLoLabel(price, pivot, ref) {
  if (pivot == null) return "Low";
  if (price >= pivot) return "HL";
  if (ref == null) return "Low";
  return price < ref ? "LL" : "Low";
}
function breakBias(label) {
  if (label === "HH" || label === "High") return 1;
  if (label === "LL" || label === "Low") return -1;
  return 0;
}
function labelBias(label) {
  if (label === "HH" || label === "HL") return 1;
  if (label === "LH" || label === "LL") return -1;
  return 0;
}
function anyLabelBias(label) {
  const d = labelBias(label);
  return d !== 0 ? d : breakBias(label);
}

function swingStructureSeries(bars, pivLen) {
  const n = bars.length;
  const out = new Array(n);
  let trend = 1;
  let runHigh = null, runLow = null;
  let hiPivot = null, loPivot = null, hiRef = null, loRef = null;
  let lastHiLabel = "", lastLoLabel = "";
  let bias = 0;
  let runHighIdx = 0, runLowIdx = 0, hiPivotIdx = -1, loPivotIdx = -1;
  const labels = [];
  for (let i = 0; i < n; i++) {
    const start = Math.max(0, i - pivLen + 1);
    let hh = -Infinity, ll = Infinity;
    for (let k = start; k <= i; k++) {
      if (bars[k].high > hh) hh = bars[k].high;
      if (bars[k].low < ll) ll = bars[k].low;
    }
    // like ta.highest / ta.lowest in Pine: nothing until the window is full, so the first bars never flip the trend
    const full = i >= pivLen - 1;
    const toUp = full && bars[i].high >= hh;
    const toDown = full && bars[i].low <= ll;
    const prevTrend = trend;
    trend = trend === 1 && toDown ? -1 : trend === -1 && toUp ? 1 : trend;
    const trendChanged = trend !== prevTrend;

    if (trend === 1) { if (trendChanged || runHigh === null || bars[i].high > runHigh) { runHigh = bars[i].high; runHighIdx = i; } }
    if (trend === -1) { if (trendChanged || runLow === null || bars[i].low < runLow) { runLow = bars[i].low; runLowIdx = i; } }

    let liveLabel = "";
    if (trendChanged) {
      if (trend === -1) {
        const label = getHiLabel(runHigh, hiPivot, hiRef);
        if (label === "High") { hiRef = runHigh; loRef = null; }
        else if (label === "HH") { hiRef = runHigh; }
        lastHiLabel = label; hiPivot = runHigh; hiPivotIdx = runHighIdx; labels.push({ idx: runHighIdx, text: label, price: runHigh, confirmedAt: i });
      } else {
        const label = getLoLabel(runLow, loPivot, loRef);
        if (label === "Low") { loRef = runLow; hiRef = null; }
        else if (label === "LL") { loRef = runLow; }
        lastLoLabel = label; loPivot = runLow; loPivotIdx = runLowIdx; labels.push({ idx: runLowIdx, text: label, price: runLow, confirmedAt: i });
      }
    }
    // a leg is named only once it runs from a swing that stands, as nexus.pine has it (not na(hiTime)): the first candles of a history name nothing (24 Dec 2026)
    if (trend === -1 && runLow !== null && hiPivotIdx >= 0) liveLabel = getLoLabel(runLow, loPivot, loRef);
    else if (trend === 1 && runHigh !== null && loPivotIdx >= 0) liveLabel = getHiLabel(runHigh, hiPivot, hiRef);

    const shownHi = trend === 1 && liveLabel ? liveLabel : lastHiLabel;
    const shownLo = trend === -1 && liveLabel ? liveLabel : lastLoLabel;
    const liveBreak = breakBias(liveLabel);
    const hiBias = anyLabelBias(shownHi);
    const loBias = anyLabelBias(shownLo);
    if (liveBreak !== 0) bias = liveBreak;
    else if (hiBias !== 0 && hiBias === loBias) bias = hiBias;

    out[i] = { trend, bias };
  }
  out.labels = labels;
  // The leg still forming at the last bar, as the indicator draws it: from the last confirmed pivot to the running extreme.
  out.live = trend === -1 && hiPivotIdx >= 0 && runLow !== null ? { trend, fromIdx: hiPivotIdx, fromPrice: hiPivot, idx: runLowIdx, price: runLow, text: getLoLabel(runLow, loPivot, loRef) }
    : trend === 1 && loPivotIdx >= 0 && runHigh !== null ? { trend, fromIdx: loPivotIdx, fromPrice: loPivot, idx: runHighIdx, price: runHigh, text: getHiLabel(runHigh, hiPivot, hiRef) } : null;
  return out;
}

// ----------------------------------------------------------------------------
// Internal structure (ChoCH / BOS) — ported from f_market_structure_dir
// ----------------------------------------------------------------------------

// Like TradingView's ta.pivothigh / ta.pivotlow: an equal value on the left side still makes a pivot, on the right side it
// does not (checked against the indicator on BTC 5m, 2026-09-24: two equal lows, the later one is the pivot).
function pivotHighAt(bars, i, len) { if (i - len < 0 || i + len >= bars.length) return null; const h = bars[i].high; for (let k = i - len; k < i; k++) if (bars[k].high > h) return null; for (let k = i + 1; k <= i + len; k++) if (bars[k].high >= h) return null; return h; }
function pivotLowAt(bars, i, len) { if (i - len < 0 || i + len >= bars.length) return null; const l = bars[i].low; for (let k = i - len; k < i; k++) if (bars[k].low < l) return null; for (let k = i + 1; k <= i + len; k++) if (bars[k].low <= l) return null; return l; }

// The pivots the internal structure breaks, each known `len` candles after it (confirmedAt, an index): [{ idx, side, price,
// confirmedAt }] in the order they became known, the high before the low when one candle is both.
function pivotPoints(bars, len) {
  const out = [];
  for (let i = len; i < bars.length; i++) {
    const c = i - len, ph = pivotHighAt(bars, c, len), pl = pivotLowAt(bars, c, len);
    if (ph !== null) out.push({ idx: c, side: "high", price: ph, confirmedAt: i });
    if (pl !== null) out.push({ idx: c, side: "low", price: pl, confirmedAt: i });
  }
  return out;
}

function internalStructureSeries(bars, cbLength) {
  const n = bars.length;
  const out = new Array(n).fill(0);
  let upperIdx = -1, lowerIdx = -1;
  let upperVal = null, lowerVal = null, upperCrossed = false, lowerCrossed = false, os = 0, prevOs = 0, prevClose = null;

  for (let i = 0; i < n; i++) {
    const confirmIdx = i - cbLength;
    if (confirmIdx >= 0) {
      const ph = pivotHighAt(bars, confirmIdx, cbLength), pl = pivotLowAt(bars, confirmIdx, cbLength);
      if (ph !== null) { upperVal = ph; upperIdx = confirmIdx; upperCrossed = false; }
      if (pl !== null) { lowerVal = pl; lowerIdx = confirmIdx; lowerCrossed = false; }
    }
    const close = bars[i].close;
    const crossOver = prevClose !== null && upperVal !== null && prevClose <= upperVal && close > upperVal;
    const crossUnder = prevClose !== null && lowerVal !== null && prevClose >= lowerVal && close < lowerVal;
    const bullEvent = crossOver && !upperCrossed;
    const bearEvent = crossUnder && !lowerCrossed;
    if (bullEvent) { prevOs = os; upperCrossed = true; os = 1; }
    if (bearEvent) { prevOs = os; lowerCrossed = true; os = -1; }
    out[i] = { state: os, event: bullEvent || bearEvent, isChoch: (bullEvent && prevOs === -1) || (bearEvent && prevOs === 1), dir: bullEvent ? 1 : bearEvent ? -1 : 0, level: bullEvent ? upperVal : bearEvent ? lowerVal : null, pivotIdx: bullEvent ? upperIdx : bearEvent ? lowerIdx : null };
    prevClose = close;
  }
  // the price the next break needs, as of the last candle: a close above `up` breaks up, below `down` breaks down (null:
  // that side's last swing point was already broken, a new one must form first). The forming rows say it in plain words.
  // and the candle each was made on (the trigger line of a setting up row starts there, on every timeframe)
  out.pending = { up: upperCrossed ? null : upperVal, down: lowerCrossed ? null : lowerVal, upAt: upperCrossed || upperIdx < 0 ? null : bars[upperIdx].time, downAt: lowerCrossed || lowerIdx < 0 ? null : bars[lowerIdx].time };
  return out;
}

// ----------------------------------------------------------------------------
// EMA channel — ported from f_ema_channel (slow 14, fast 8)
// ----------------------------------------------------------------------------

function ema(values, len) {
  const k = 2 / (len + 1);
  const out = new Array(values.length);
  let prev = values[0];
  for (let i = 0; i < values.length; i++) { prev = i === 0 ? values[i] : values[i] * k + prev * (1 - k); out[i] = prev; }
  return out;
}
function emaChannelSeries(bars, slowLen = 14, fastLen = 8) {
  const closes = bars.map((b) => b.close);
  const slow = ema(closes, slowLen), fast = ema(closes, fastLen);
  return bars.map((b, i) => {
    const bullStack = fast[i] > slow[i], bearStack = fast[i] < slow[i];
    const state = bullStack && b.close > fast[i] && b.close > slow[i] ? 1 : bearStack && b.close < fast[i] && b.close < slow[i] ? -1 : 0;
    return { state, slow: slow[i], fast: fast[i] };
  });
}

// ----------------------------------------------------------------------------
// RSI, ported from indicator/rsi.pine (TradingView's built-in): change of the close, Wilder's RMA seeded with the
// simple average of the first `len` values, 100 when nothing fell, 0 when nothing rose. null until `len` changes exist.
// ----------------------------------------------------------------------------
function rsiSeries(bars, len = 14) {
  const out = new Array(bars.length).fill(null);
  let up = 0, down = 0;
  for (let i = 1; i < bars.length; i++) {
    const ch = bars[i].close - bars[i - 1].close, u = Math.max(ch, 0), d = Math.max(-ch, 0);
    if (i <= len) { up += u / len; down += d / len; if (i < len) continue; } else { up = (up * (len - 1) + u) / len; down = (down * (len - 1) + d) / len; }
    out[i] = down === 0 ? 100 : up === 0 ? 0 : 100 - 100 / (1 + up / down);
  }
  return out;
}

if (typeof window !== "undefined") window.NexusMarket = { rsiSeries, swingStructureSeries, internalStructureSeries, pivotPoints, emaChannelSeries, sessionOf, tagSessions, nyOffsetHours, KRAKEN_PAIRS, WATCHLIST };
if (typeof module !== "undefined") {
  module.exports = { rsiSeries, swingStructureSeries, internalStructureSeries, pivotPoints, emaChannelSeries, KRAKEN_PAIRS, WATCHLIST, sessionOf, tagSessions, nyOffsetHours };
}
