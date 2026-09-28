// Market blocks shared by the live app, the setup engine and the tests.
// They are checked against the Nexus Pine indicator on TradingView (see test/parity.test.js):
//   - the coin lists for Kraken (live) and Binance (backtests), and candle loading for both
//   - killzone clock windows in New York time (sessionOf, tagSessions)
//   - swing structure, internal structure (CHoCH and BOS) and the EMA channel
// Setups are built from these blocks in detector.js.

const KRAKEN_PAIRS = { BTC: "XBTUSD", ETH: "ETHUSD", SOL: "SOLUSD", XRP: "XRPUSD", DOGE: "DOGEUSD", LTC: "LTCUSD", ADA: "ADAUSD", ALGO: "ALGOUSD", BNB: "BNBUSD", DOT: "DOTUSD", JUP: "JUPUSD", ATOM: "ATOMUSD", CRV: "CRVUSD", LINK: "LINKUSD", JTO: "JTOUSD" };
const BINANCE_PAIRS = { BTC: "BTCUSDT", ETH: "ETHUSDT", SOL: "SOLUSDT", XRP: "XRPUSDT", DOGE: "DOGEUSDT", LTC: "LTCUSDT", ADA: "ADAUSDT", ALGO: "ALGOUSDT", BNB: "BNBUSDT", DOT: "DOTUSDT", JUP: "JUPUSDT", ATOM: "ATOMUSDT", CRV: "CRVUSDT", LINK: "LINKUSDT", JTO: "JTOUSDT" };

const WATCHLIST = Object.keys(KRAKEN_PAIRS); // live scan covers every coin here

// ----------------------------------------------------------------------------
// Data sources
// ----------------------------------------------------------------------------

// Kraken, via the local proxy in server.py. Real Kraken Pro prices, but the
// public OHLC endpoint only keeps a short window per interval (about 2.5
// days on 5m, 7.5 days on 15m, 30+ days on 1H, 100+ days on 4H/1D). Good
// for a live/rolling scanner, not a long backtest.
// One request with a timeout and a single retry on a network error or a 5xx answer, so a stalled connection never hangs a scan or a backtest.
async function fetchWithTimeout(url, timeoutMs = 20000, retries = 1) {
  for (let attempt = 0; ; attempt++) {
    const ctl = new AbortController(), timer = setTimeout(() => ctl.abort(), timeoutMs);
    try {
      const res = await fetch(url, { signal: ctl.signal });
      if (res.status >= 500 && attempt < retries) { await new Promise((r) => setTimeout(r, 400 * (attempt + 1))); continue; }
      return res;
    } catch (e) {
      if (attempt >= retries) throw new Error(e && e.name === "AbortError" ? `Request timed out after ${timeoutMs / 1000} s: ${url.split("?")[0]}` : `Network error: ${(e && e.message) || e}`);
      await new Promise((r) => setTimeout(r, 400 * (attempt + 1)));
    } finally { clearTimeout(timer); }
  }
}

async function fetchKraken(pairCode, intervalMin, sinceSec) {
  const bars = [];
  let cursor = sinceSec;
  const seen = new Set();
  for (let page = 0; page < 40; page++) {
    const url = `/api/kraken?endpoint=OHLC&pair=${pairCode}&interval=${intervalMin}&since=${cursor}`;
    const res = await fetchWithTimeout(url);
    const data = await res.json();
    if (data.error && data.error.length) throw new Error("Kraken: " + data.error.join(", "));
    const key = Object.keys(data.result).find((k) => k !== "last");
    const rows = data.result[key];
    if (!rows || !rows.length) break;
    for (const r of rows) {
      const t = r[0] * 1000;
      if (seen.has(t)) continue;
      seen.add(t);
      bars.push({ time: t, open: +r[1], high: +r[2], low: +r[3], close: +r[4], volume: +r[6] });
    }
    const nextCursor = data.result.last;
    if (nextCursor === cursor) break;
    cursor = nextCursor;
    if (rows.length < 700) break; // fewer than a full page: we've caught up to "now"
    await new Promise((r) => setTimeout(r, 150));
  }
  bars.sort((a, b) => a.time - b.time);
  return bars;
}

// Binance, fetched directly (Binance's public API allows browser CORS).
// Approximate price (BTCUSDT, not BTCUSD) but much deeper history — used
// only for statistically checking the system, not for real price levels.
async function fetchBinance(symbol, interval, startMs, endMs) {
  const bars = [];
  let cursor = startMs;
  while (cursor < endMs) {
    const url = `https://api.binance.com/api/v3/klines?symbol=${symbol}&interval=${interval}&startTime=${cursor}&endTime=${endMs}&limit=1000`;
    const res = await fetchWithTimeout(url);
    if (!res.ok) throw new Error(`Binance error ${res.status}`);
    const rows = await res.json();
    if (!rows.length) break;
    for (const r of rows) bars.push({ time: r[0], open: +r[1], high: +r[2], low: +r[3], close: +r[4], volume: +r[5] });
    cursor = rows[rows.length - 1][6] + 1;
    if (rows.length < 1000) break;
    await new Promise((r) => setTimeout(r, 120));
  }
  return bars;
}

const KRAKEN_INTERVAL = { "5m": 5, "15m": 15, "1h": 60, "4h": 240, "1d": 1440 };
const BINANCE_INTERVAL = { "5m": "5m", "15m": "15m", "1h": "1h", "4h": "4h", "1d": "1d" };

async function fetchSeries(source, symbolKey, tfLabel, days) {
  const now = Date.now();
  if (source === "kraken") {
    const sinceSec = Math.floor((now - days * 86400000) / 1000);
    return await fetchKraken(KRAKEN_PAIRS[symbolKey], KRAKEN_INTERVAL[tfLabel], sinceSec);
  }
  return await fetchBinance(BINANCE_PAIRS[symbolKey], BINANCE_INTERVAL[tfLabel], now - days * 86400000, now);
}

// ----------------------------------------------------------------------------
// Sessions / killzones — real US daylight-saving calendar
// ----------------------------------------------------------------------------

function nyOffsetHours(utcMs) {
  const d = new Date(utcMs);
  const year = d.getUTCFullYear();
  const marchFirst = new Date(Date.UTC(year, 2, 1)).getUTCDay();
  const secondSundayMarch = 1 + ((7 - marchFirst) % 7) + 7;
  const dstStart = Date.UTC(year, 2, secondSundayMarch, 7, 0, 0);
  const novFirst = new Date(Date.UTC(year, 10, 1)).getUTCDay();
  const firstSundayNov = 1 + ((7 - novFirst) % 7);
  const dstEnd = Date.UTC(year, 10, firstSundayNov, 6, 0, 0);
  return utcMs >= dstStart && utcMs < dstEnd ? 4 : 5;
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
    if (trend === -1 && runLow !== null) liveLabel = getLoLabel(runLow, loPivot, loRef);
    else if (trend === 1 && runHigh !== null) liveLabel = getHiLabel(runHigh, hiPivot, hiRef);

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

function internalStructureSeries(bars, cbLength) {
  const n = bars.length;
  const out = new Array(n).fill(0);
  let upperIdx = -1, lowerIdx = -1;
  let upperVal = null, lowerVal = null, upperCrossed = false, lowerCrossed = false, os = 0, prevOs = 0, prevClose = null;

  // Like TradingView's ta.pivothigh / ta.pivotlow: an equal value on the left side still makes a pivot, on the right side it
  // does not (checked against the indicator on BTC 5m, 2026-09-24: two equal lows, the later one is the pivot).
  function pivotHighAt(i) { if (i - cbLength < 0 || i + cbLength >= n) return null; const h = bars[i].high; for (let k = i - cbLength; k < i; k++) if (bars[k].high > h) return null; for (let k = i + 1; k <= i + cbLength; k++) if (bars[k].high >= h) return null; return h; }
  function pivotLowAt(i) { if (i - cbLength < 0 || i + cbLength >= n) return null; const l = bars[i].low; for (let k = i - cbLength; k < i; k++) if (bars[k].low < l) return null; for (let k = i + 1; k <= i + cbLength; k++) if (bars[k].low <= l) return null; return l; }

  for (let i = 0; i < n; i++) {
    const confirmIdx = i - cbLength;
    if (confirmIdx >= 0) {
      const ph = pivotHighAt(confirmIdx), pl = pivotLowAt(confirmIdx);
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

if (typeof window !== "undefined") window.NexusMarket = { rsiSeries, swingStructureSeries, internalStructureSeries, emaChannelSeries, sessionOf, tagSessions, nyOffsetHours, KRAKEN_PAIRS, BINANCE_PAIRS, WATCHLIST };
if (typeof module !== "undefined") {
  module.exports = { rsiSeries, swingStructureSeries, internalStructureSeries, emaChannelSeries, BINANCE_PAIRS, KRAKEN_PAIRS, WATCHLIST, fetchBinance, fetchKraken, fetchSeries, fetchWithTimeout, sessionOf, tagSessions, nyOffsetHours };
}
