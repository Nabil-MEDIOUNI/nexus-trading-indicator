// Liquidity backtest: which definition of a liquidity level carries information beyond a random price level?
//
// DECISION RULES, written before the first run (do not edit after seeing results):
//  R1  A level set "behaves like liquidity" on a timeframe when, against distance-matched random levels, it is
//      reached LESS often (it holds) or rejects MORE often after a touch, by at least 2 points, with the same sign
//      in all 4 yearly windows. Otherwise it is only a description of the chart, not a proven level.
//  R2  Nexus swings (N) are the liquidity definition unless LuxAlgo pivots (L) beat N by at least 2 points on the
//      same metric in all 4 yearly windows (ties go to Nexus, decision D7).
//  R3  Internal fractals (F) and equal highs/lows (E) are added as liquidity only if they pass R1 themselves.
//  R4  The "swept" state (wick beyond, close back inside) is kept as its own state only if, on levels that pass R1,
//      P(reversal | sweep) minus P(reversal | take) is larger than the same gap on matched random levels by at
//      least 3 points in all 4 windows. Otherwise sweep is still recorded as a fact but not called meaningful.
//
// Data: Binance 5m candles, about 4 years, 15 coins (JTO and JUP from their listing). Higher timeframes are built
// from the 5m candles (UTC boundaries). Every level is watched on 5m from the close of the candle that confirms it.
// Reach: price trades through the level within 50 candles of its own timeframe. Reaction after the first touch:
// which comes first on 5m, 0.5 ATR(14) of the level's timeframe back away from the level (rejection) or beyond it.
// Random baseline: for every tested level, a random candle extreme of the same timeframe and side, with the same
// confirmation delay, not exceeded until its known time, and in the same distance bucket from price (in ATR).
const fs = require("fs"), path = require("path");
const root = process.argv[2] || path.join(__dirname, "..", "..", "..", "..");
// Re-run on the Kraken history (plan phase 6): the same rules, word for word; candles from cockpit/research/lib/harness.js
// (5m from the Kraken history, the fixed period 2022-07-01 to 2026-07-01, windows from its start). Registered in the ledger.
const H = require(path.join(root, "cockpit/research/lib/harness.js"));
H.register("liquidity-levels", __filename, { source: "kraken", period: "2022-07-01..2026-07-01" });
const M = require(path.join(root, "cockpit/engine/market.js"));
const COINS = ["BTC", "ETH", "SOL", "XRP", "DOGE", "LTC", "ADA", "ALGO", "BNB", "DOT", "JUP", "ATOM", "CRV", "LINK", "JTO"];
const TFS = [["5m", 5], ["15m", 15], ["1H", 60], ["4H", 240], ["D", 1440]];
const MIN = 60e3, HORIZON = 50, UNIT = 0.5, BUCKETS = [0.5, 1, 2, 4, Infinity];
let seed = 2026; const rnd = () => ((seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648);

function load(coin) { const b = H.load5m(coin); return b.length ? b : null; }
function aggregate(b5, mins) {
  if (mins === 5) return b5.map((x) => ({ ...x }));
  const ms = mins * MIN, out = []; let cur = null;
  for (const x of b5) {
    const t = Math.floor(x.time / ms) * ms;
    if (!cur || cur.time !== t) { cur = { time: t, open: x.open, high: x.high, low: x.low, close: x.close }; out.push(cur); }
    else { if (x.high > cur.high) cur.high = x.high; if (x.low < cur.low) cur.low = x.low; cur.close = x.close; }
  }
  return out;
}
function atrSeries(b, len = 14) { const out = new Array(b.length).fill(null); let a = null; for (let i = 1; i < b.length; i++) { const tr = Math.max(b[i].high - b[i].low, Math.abs(b[i].high - b[i - 1].close), Math.abs(b[i].low - b[i - 1].close)); a = a === null ? tr : (a * (len - 1) + tr) / len; if (i >= len) out[i] = a; } return out; }
function pivots(b, len) { // ta.pivothigh / ta.pivotlow(len, len): strictly higher than the left bars, not exceeded by the right bars
  const out = [];
  for (let i = len; i < b.length - len; i++) {
    let hi = true, lo = true;
    for (let k = i - len; k <= i + len && (hi || lo); k++) { if (k === i) continue; if (k < i ? b[k].high > b[i].high : b[k].high >= b[i].high) hi = false; if (k < i ? b[k].low < b[i].low : b[k].low <= b[i].low) lo = false; }
    if (hi) out.push({ idx: i, price: b[i].high, isHigh: true, conf: i + len });
    if (lo) out.push({ idx: i, price: b[i].low, isHigh: false, conf: i + len });
  }
  return out;
}
function nexusSwings(b) { return M.swingStructureSeries(b, 10).labels.map((L) => ({ idx: L.idx, price: L.price, isHigh: ["HH", "LH", "High"].includes(L.text), conf: L.confirmedAt })); }
function equalHL(b) { // the Nexus equal highs / lows rule (nexus-overlay.js equal()): 3-bar legs, within 0.1 ATR(200) of the previous one
  const size = 3, atr = atrSeries(b, 200), out = []; let leg = 0, prevLeg = 0; const hi = { level: null }, lo = { level: null };
  for (let i = size; i < b.length; i++) {
    let hh = -Infinity, ll = Infinity; for (let k = i - size + 1; k <= i; k++) { hh = Math.max(hh, b[k].high); ll = Math.min(ll, b[k].low); }
    if (b[i - size].high > hh) leg = 0; else if (b[i - size].low < ll) leg = 1;
    if (leg !== prevLeg) {
      const p = b[i - size], isLow = leg === 1 && prevLeg === 0, piv = isLow ? lo : hi, level = isLow ? p.low : p.high;
      if (piv.level !== null && atr[i] !== null && Math.abs(piv.level - level) < 0.1 * atr[i]) out.push({ idx: i - size, price: isLow ? Math.min(piv.level, level) : Math.max(piv.level, level), isHigh: !isLow, conf: i });
      piv.level = level;
    }
    prevLeg = leg;
  }
  return out;
}
const bucketOf = (d) => BUCKETS.findIndex((x) => d < x);
function lowerBound(b5, t) { let lo = 0, hi = b5.length; while (lo < hi) { const m = (lo + hi) >> 1; if (b5[m].time < t) lo = m + 1; else hi = m; } return lo; }

// Watch one level on 5m. Returns null when it cannot be judged (no candles), else { reached, kind, rev }.
function watch(b5, level, isHigh, from, horizonMs, unit) {
  const end = b5[from] ? b5[from].time + horizonMs : 0;
  for (let j = from; j < b5.length && b5[j].time < end; j++) {
    if (!(isHigh ? b5[j].high > level : b5[j].low < level)) continue;
    const kind = (isHigh ? b5[j].close > level : b5[j].close < level) ? "take" : "sweep";
    let rev = null;
    for (let k = j + 1; k < b5.length; k++) {
      if ((isHigh ? b5[k].high - level : level - b5[k].low) >= unit) { rev = false; break; }
      if ((isHigh ? level - b5[k].low : b5[k].high - level) >= unit) { rev = true; break; }
    }
    return { reached: true, kind, rev };
  }
  return b5[from] ? { reached: false } : null;
}

const T0 = H.PERIOD.from, YEAR = 365.25 * 24 * 3600e3;
const S = {}; // key tf|set|window -> counters for the set and for its matched random
const cell = (k) => (S[k] ||= { n: 0, reach: 0, touch: 0, rev: 0, sw: 0, swRev: 0, tk: 0, tkRev: 0, rn: 0, rReach: 0, rTouch: 0, rRev: 0, rSw: 0, rSwRev: 0, rTk: 0, rTkRev: 0 });
function tally(c, r, pre) {
  const P = (x) => (pre ? "r" + x[0].toUpperCase() + x.slice(1) : x);
  c[pre ? "rn" : "n"]++; if (!r.reached) return; c[P("reach")]++;
  if (r.rev === null) return; c[P("touch")]++; if (r.rev) c[P("rev")]++;
  if (r.kind === "sweep") { c[pre ? "rSw" : "sw"]++; if (r.rev) c[pre ? "rSwRev" : "swRev"]++; } else { c[pre ? "rTk" : "tk"]++; if (r.rev) c[pre ? "rTkRev" : "tkRev"]++; }
}

for (const coin of COINS) {
  const b5 = load(coin); if (!b5) { console.error("no data", coin); continue; }
  for (const [tf, mins] of TFS) {
    const b = aggregate(b5, mins), atr = atrSeries(b), ms = mins * MIN, horizonMs = HORIZON * ms;
    const knownIdx = (conf) => lowerBound(b5, b[conf].time + ms); // first 5m candle after the confirming candle closed
    const sets = { N: nexusSwings(b), L: pivots(b, 14), F: pivots(b, 1), E: equalHL(b) };
    for (const [name, levels] of Object.entries(sets)) {
      for (const L of levels) {
        if (L.conf >= b.length || !atr[L.conf]) continue;
        const from = knownIdx(L.conf); if (from >= b5.length) continue;
        const px = b5[from].open, dist = (L.isHigh ? L.price - px : px - L.price) / atr[L.conf];
        if (dist <= 0) continue; // already beyond the level when it became known: not resting liquidity
        const r = watch(b5, L.price, L.isHigh, from, horizonMs, UNIT * atr[L.conf]); if (!r) continue;
        // matched random level
        const delay = L.conf - L.idx, bk = bucketOf(dist); let rr = null;
        for (let t = 0; t < 400 && !rr; t++) {
          const i = 20 + Math.floor(rnd() * (b.length - 40 - delay)), c = i + delay; if (c >= b.length || !atr[c]) continue;
          const lv = L.isHigh ? b[i].high : b[i].low; let ok = true;
          for (let k = i + 1; k <= c; k++) if (L.isHigh ? b[k].high > lv : b[k].low < lv) { ok = false; break; }
          if (!ok) continue;
          const f2 = knownIdx(c); if (f2 >= b5.length) continue;
          const d2 = (L.isHigh ? lv - b5[f2].open : b5[f2].open - lv) / atr[c]; if (d2 <= 0 || bucketOf(d2) !== bk) continue;
          rr = watch(b5, lv, L.isHigh, f2, horizonMs, UNIT * atr[c]);
        }
        if (!rr) continue; // no match found: leave the pair out so both sides stay comparable
        const w = Math.min(3, Math.max(0, Math.floor((b[L.conf].time - T0) / YEAR)));
        for (const key of [`${tf}|${name}|${w}`, `${tf}|${name}|all`]) { const c = cell(key); tally(c, r, false); tally(c, rr, true); }
      }
    }
  }
  process.stderr.write(coin + " ");
}
process.stderr.write("\n");
fs.writeFileSync(path.join(__dirname, "liq-backtest.json"), JSON.stringify(S));

const pct = (a, n) => (n ? (100 * a) / n : NaN), f1 = (x) => (Number.isNaN(x) ? "  -  " : (x >= 0 ? "+" : "") + x.toFixed(1));
console.log("Differences against matched random levels, in points. hold = random reach minus level reach (positive: the level holds more).");
console.log("rej = level rejection rate after a touch minus random (positive: rejects more). sweepGap = (rev|sweep - rev|take) minus the same for random.");
for (const [tf] of TFS) for (const name of ["N", "L", "F", "E"]) {
  const row = [0, 1, 2, 3, "all"].map((w) => S[`${tf}|${name}|${w}`]);
  if (!row[4]) continue;
  const hold = row.map((c) => (c ? pct(c.rReach, c.rn) - pct(c.reach, c.n) : NaN));
  const rej = row.map((c) => (c ? pct(c.rev, c.touch) - pct(c.rRev, c.rTouch) : NaN));
  const gap = row.map((c) => (c ? (pct(c.swRev, c.sw) - pct(c.tkRev, c.tk)) - (pct(c.rSwRev, c.rSw) - pct(c.rTkRev, c.rTk)) : NaN));
  const a = row[4];
  console.log(`${tf.padEnd(4)} ${name}  n ${String(a.n).padStart(6)}  reach ${pct(a.reach, a.n).toFixed(0)}% vs ${pct(a.rReach, a.rn).toFixed(0)}%  rej ${pct(a.rev, a.touch).toFixed(0)}% vs ${pct(a.rRev, a.rTouch).toFixed(0)}%` +
    `  | hold y1-4 ${hold.slice(0, 4).map(f1).join(" ")} all ${f1(hold[4])}  | rej y1-4 ${rej.slice(0, 4).map(f1).join(" ")} all ${f1(rej[4])}  | sweepGap y1-4 ${gap.slice(0, 4).map(f1).join(" ")}`);
}

H.record("liquidity-levels", { json: "liq-backtest.json", output: "liq-backtest.output.txt" });
