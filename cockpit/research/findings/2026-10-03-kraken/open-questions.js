// Two open design questions answered on 4 years of 5m candles (15 coins), higher timeframes built from 5m (UTC).
//
// Q1  Which FVG definition?  T = the trader's (middle candle body >= 1.3x the 20-candle average body, gap >= 0.1% of price),
//     X = LuxAlgo (third low above first high, middle close above first high, middle candle % move above the auto threshold,
//     a cumulative average of all candle % moves since the first bar, times 2), P = plain (any three-candle gap).
//     Known at the close of the third candle. Measured on 5m from then:
//       cont  first to happen: price moves 1 ATR(14, the FVG's timeframe) in the gap's direction, or 1 ATR against it
//       rej   on the first return into the gap (within 50 candles of its timeframe): price moves 0.5 ATR away from the gap in
//             its direction before it trades 0.5 ATR beyond the gap's far edge
//     Baselines: cont against random candles of the same timeframe and direction; rej against a random zone of the same width,
//     same side and same distance bucket from price (in ATR), known at the close of a random candle.
// Q2  Pivot lengths. Internal structure (CHoCH / BOS) pivot length 1 (the trader's setting) against 2, 3, 5; swing structure
//     pivot length 10 (the trader's chart) against 8 and 14. Event: a confirmed break (close through the level) for internal
//     structure, a change of the swing bias for swing structure. Measured: cont as above, against random candles of the same
//     timeframe and direction.
//
// DECISION RULES, written before the first run (do not edit after seeing results):
//  F1  An FVG definition carries information when cont or rej beats its baseline by at least 2 points in all 4 yearly windows.
//  F2  The trader's definition T is kept unless X or P beats T by at least 2 points on rej (pooled 1H, 4H, D, where the CHoCH
//      retracement concept uses FVGs) in all 4 windows AND in both coin groups. Ties go to T.
//  P1  Internal pivot length 1 is kept unless another length beats it by at least 2 points on cont (pooled over 5m to 4H)
//      in all 4 windows and both coin groups. Ties go to 1.
//  P2  Swing pivot length 10 is kept unless 8 or 14 beats it by at least 2 points on cont (pooled over 5m to D) in all 4
//      windows and both coin groups. Ties go to 10.
const fs = require("fs"), path = require("path");
const root = process.argv[2] || path.join(__dirname, "..", "..", "..", "..");
// Re-run on the Kraken history (plan phase 6): the same rules, word for word; candles from cockpit/research/lib/harness.js
// (5m from the Kraken history, the fixed period 2022-07-01 to 2026-07-01, windows from its start). Registered in the ledger.
const H = require(path.join(root, "cockpit/research/lib/harness.js"));
H.register("fvg-definition-and-pivot-lengths", __filename, { source: "kraken", period: "2022-07-01..2026-07-01" });
const M = require(path.join(root, "cockpit/engine/market.js"));
const OB = require(path.join(root, "cockpit/engine/order-blocks.js"));
const COINS = ["BTC", "ETH", "SOL", "XRP", "DOGE", "LTC", "ADA", "ALGO", "BNB", "DOT", "JUP", "ATOM", "CRV", "LINK", "JTO"];
const GROUP_A = new Set(["BTC", "ETH", "SOL", "XRP", "DOGE", "LTC", "ADA", "ALGO"]);
const TFS = [["5m", 5], ["15m", 15], ["1H", 60], ["4H", 240], ["D", 1440]];
const MIN = 60e3, T0 = H.PERIOD.from, YEAR = 365.25 * 24 * 3600e3, BUCKETS = [0.5, 1, 2, 4, Infinity];
let seed = 99; const rnd = () => ((seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648);

function load(coin) { const b = H.load5m(coin); return b.length ? b : null; }
function aggregate(b5, mins) {
  if (mins === 5) return b5;
  const ms = mins * MIN, out = []; let cur = null;
  for (const x of b5) { const t = Math.floor(x.time / ms) * ms; if (!cur || cur.time !== t) { cur = { time: t, open: x.open, high: x.high, low: x.low, close: x.close }; out.push(cur); } else { if (x.high > cur.high) cur.high = x.high; if (x.low < cur.low) cur.low = x.low; cur.close = x.close; } }
  return out;
}
function atrSeries(b, len = 14) { const out = new Array(b.length).fill(null); let a = null; for (let i = 1; i < b.length; i++) { const tr = Math.max(b[i].high - b[i].low, Math.abs(b[i].high - b[i - 1].close), Math.abs(b[i].low - b[i - 1].close)); a = a === null ? tr : (a * (len - 1) + tr) / len; if (i >= len) out[i] = a; } return out; }
const lowerBound = (b5, t) => { let lo = 0, hi = b5.length; while (lo < hi) { const m = (lo + hi) >> 1; if (b5[m].time < t) lo = m + 1; else hi = m; } return lo; };
const bucketOf = (d) => BUCKETS.findIndex((x) => d < x);
const win = (t) => Math.min(3, Math.max(0, Math.floor((t - T0) / YEAR)));

// first to happen from 5m index j: +unit in dir (true) or -unit (false); null if data ends
function cont(b5, j, dir, unit) {
  if (j >= b5.length) return null; const ref = b5[j].open;
  for (let k = j; k < b5.length; k++) {
    const up = dir > 0 ? b5[k].high - ref : ref - b5[k].low, dn = dir > 0 ? ref - b5[k].low : b5[k].high - ref;
    if (dn >= unit) return false; if (up >= unit) return true; // same candle both: count against (conservative)
  }
  return null;
}
// zone [lo, hi] in direction dir (1 = bullish zone below price); watch from 5m index j for horizonMs
function rej(b5, j, lo, hi, dir, unit, horizonMs) {
  if (j >= b5.length) return null; const end = b5[j].time + horizonMs;
  for (let k = j; k < b5.length && b5[k].time < end; k++) {
    const touched = dir > 0 ? b5[k].low <= hi : b5[k].high >= lo; if (!touched) continue;
    const near = dir > 0 ? hi : lo, far = dir > 0 ? lo : hi;
    for (let m = k; m < b5.length; m++) {
      const beyond = dir > 0 ? far - b5[m].low : b5[m].high - far, away = dir > 0 ? b5[m].high - near : near - b5[m].low;
      if (beyond >= unit) return { touched: true, ok: false }; if (m > k && away >= unit) return { touched: true, ok: true };
    }
    return null;
  }
  return { touched: false };
}
function luxFvgs(b, tfMs) {
  const out = []; let cum = 0;
  for (let i = 2; i < b.length; i++) {
    const a = b[i - 2], m = b[i - 1], c = b[i], delta = (m.close - m.open) / (m.open * 100);
    cum += Math.abs(delta); const thr = (cum / i) * 2; // ta.cum(|delta|) / bar_index * 2 (chart timeframe, new bar every bar)
    if (c.low > a.high && m.close > a.high && delta > thr) out.push({ dir: 1, lo: a.high, hi: c.low, formedIdx: i });
    if (c.high < a.low && m.close < a.low && -delta > thr) out.push({ dir: -1, lo: c.high, hi: a.low, formedIdx: i });
  }
  return out;
}
function plainFvgs(b) { const out = []; for (let i = 2; i < b.length; i++) { const a = b[i - 2], c = b[i]; if (c.low > a.high) out.push({ dir: 1, lo: a.high, hi: c.low, formedIdx: i }); if (c.high < a.low) out.push({ dir: -1, lo: c.high, hi: a.low, formedIdx: i }); } return out; }

const S = {};
const cell = (k) => (S[k] ||= { cN: 0, cOk: 0, rcN: 0, rcOk: 0, tN: 0, touch: 0, rN: 0, rOk: 0, rrN: 0, rrOk: 0 });
function put(keys, f) { for (const k of keys) f(cell(k)); }

for (const coin of COINS) {
  const b5 = load(coin); if (!b5) continue; const grp = GROUP_A.has(coin) ? "A" : "B";
  for (const [tf, mins] of TFS) {
    const b = aggregate(b5, mins), atr = atrSeries(b), ms = mins * MIN, known = (i) => lowerBound(b5, b[i].time + ms);
    const randomCont = (dir) => { for (let t = 0; t < 50; t++) { const i = 20 + Math.floor(rnd() * (b.length - 40)); if (!atr[i]) continue; const r = cont(b5, known(i), dir, atr[i]); if (r !== null) return r; } return null; };
    const keysFor = (q, name, i) => { const w = win(b[i].time); return [`${q}|${name}|${tf}|${w}|${grp}`, `${q}|${name}|${tf}|${w}|*`, `${q}|${name}|${tf}|all|*`]; };

    // Q1: FVG definitions
    const defs = { T: OB.findFVGs(b, ms).map((z) => ({ dir: z.dir, lo: z.lo, hi: z.hi, formedIdx: z.formedIdx })), X: luxFvgs(b, ms), P: plainFvgs(b) };
    for (const [name, list] of Object.entries(defs)) {
      for (const z of list) {
        const i = z.formedIdx, a = atr[i]; if (!a) continue; const j = known(i); if (j >= b5.length) continue;
        const c1 = cont(b5, j, z.dir, a), c0 = randomCont(z.dir);
        const r1 = rej(b5, j, z.lo, z.hi, z.dir, 0.5 * a, 50 * ms);
        // matched random zone: same width, same side, same distance bucket
        const width = z.hi - z.lo, dist = (z.dir > 0 ? b5[j].open - z.hi : z.lo - b5[j].open) / a; let r0 = null;
        for (let t = 0; t < 200 && !r0; t++) {
          const k = 20 + Math.floor(rnd() * (b.length - 40)); if (!atr[k]) continue; const jk = known(k); if (jk >= b5.length) continue;
          const px = b5[jk].open, d = dist * atr[k] / a; // keep the distance in ATR units of the random candle
          const hi2 = z.dir > 0 ? px - dist * atr[k] : px + dist * atr[k] + width * atr[k] / a, lo2 = hi2 - width * atr[k] / a;
          if (bucketOf(Math.abs(d)) < 0) continue;
          r0 = rej(b5, jk, lo2, hi2, z.dir, 0.5 * atr[k], 50 * ms);
        }
        put(keysFor("fvg", name, i), (s) => {
          if (c1 !== null && c0 !== null) { s.cN++; s.cOk += c1; s.rcN++; s.rcOk += c0; }
          if (r1 && r0) { s.tN++; if (r1.touched) s.touch++; if (r1.touched && r0.touched) { s.rN++; s.rOk += r1.ok; s.rrN++; s.rrOk += r0.ok; } }
        });
      }
    }
    // Q2a: internal structure pivot lengths (5m to 4H)
    if (tf !== "D") for (const len of [1, 2, 3, 5]) {
      const ev = M.internalStructureSeries(b, len);
      for (let i = 0; i < b.length; i++) {
        const e = ev[i]; if (!e || !e.event || !atr[i]) continue;
        const c1 = cont(b5, known(i), e.dir, atr[i]), c0 = randomCont(e.dir); if (c1 === null || c0 === null) continue;
        put(keysFor("int", len + (e.isChoch ? "C" : "B"), i).concat(keysFor("int", String(len), i)), (s) => { s.cN++; s.cOk += c1; s.rcN++; s.rcOk += c0; });
      }
    }
    // Q2b: swing structure pivot lengths (5m to D): a change of the swing bias
    for (const len of [8, 10, 14]) {
      const sw = M.swingStructureSeries(b, len);
      for (let i = 1; i < b.length; i++) {
        if (!sw[i] || !sw[i - 1] || sw[i].bias === sw[i - 1].bias || sw[i].bias === 0 || !atr[i]) continue;
        const c1 = cont(b5, known(i), sw[i].bias, atr[i]), c0 = randomCont(sw[i].bias); if (c1 === null || c0 === null) continue;
        put(keysFor("swing", String(len), i), (s) => { s.cN++; s.cOk += c1; s.rcN++; s.rcOk += c0; });
      }
    }
  }
  process.stderr.write(coin + " ");
}
process.stderr.write("\n");
fs.writeFileSync(path.join(__dirname, "open-questions.json"), JSON.stringify(S));

const p = (a, n) => (n ? (100 * a) / n : NaN), f = (x) => (Number.isNaN(x) ? "  -  " : (x >= 0 ? "+" : "") + x.toFixed(1));
// pooled cell over a set of timeframes for one window / group
function pool(q, name, tfs, w, g) { const o = { cN: 0, cOk: 0, rcN: 0, rcOk: 0, rN: 0, rOk: 0, rrN: 0, rrOk: 0, tN: 0, touch: 0 }; for (const tf of tfs) { const s = S[`${q}|${name}|${tf}|${w}|${g}`]; if (s) for (const k in o) o[k] += s[k]; } return o; }
const contD = (s) => p(s.cOk, s.cN) - p(s.rcOk, s.rcN), rejD = (s) => p(s.rOk, s.rN) - p(s.rrOk, s.rrN);
const byWin = (q, name, tfs, fn, g = "*") => [0, 1, 2, 3].map((w) => fn(pool(q, name, tfs, w, g)));

console.log("Q1 FVG definitions. cont / rej = definition minus baseline, points. Per timeframe, all years:");
for (const [tf] of TFS) for (const n of ["T", "X", "P"]) { const s = S[`fvg|${n}|${tf}|all|*`]; if (!s) continue; console.log(`  ${tf.padEnd(4)} ${n}  n ${String(s.cN).padStart(7)}  cont ${p(s.cOk, s.cN).toFixed(1)}% vs ${p(s.rcOk, s.rcN).toFixed(1)}% (${f(contD(s))})  touched ${p(s.touch, s.tN).toFixed(0)}%  rej ${p(s.rOk, s.rN).toFixed(1)}% vs ${p(s.rrOk, s.rrN).toFixed(1)}% (${f(rejD(s))})`); }
const HTF = ["1H", "4H", "D"], ALL = TFS.map((x) => x[0]), LTF = ["5m", "15m", "1H", "4H"];
console.log("\nQ1 per year (y1..y4), pooled:");
for (const n of ["T", "X", "P"]) console.log(`  ${n}  cont all TFs ${byWin("fvg", n, ALL, contD).map(f).join(" ")}  | rej all TFs ${byWin("fvg", n, ALL, rejD).map(f).join(" ")}  | rej 1H+ ${byWin("fvg", n, HTF, rejD).map(f).join(" ")}`);
for (const n of ["X", "P"]) for (const g of ["A", "B"]) {
  const d = [0, 1, 2, 3].map((w) => rejD(pool("fvg", n, HTF, w, g)) - rejD(pool("fvg", "T", HTF, w, g)));
  console.log(`  F2 ${n} minus T, rej 1H+, group ${g}: ${d.map(f).join(" ")}`);
}
console.log("\nQ2a internal pivot length, cont minus random (pooled 5m-4H), per year:");
for (const n of ["1", "2", "3", "5"]) console.log(`  len ${n}  all ${byWin("int", n, LTF, contD).map(f).join(" ")}  | CHoCH ${byWin("int", n + "C", LTF, contD).map(f).join(" ")}  | BOS ${byWin("int", n + "B", LTF, contD).map(f).join(" ")}  | n ${pool("int", n, LTF, 0, "*").cN + pool("int", n, LTF, 1, "*").cN + pool("int", n, LTF, 2, "*").cN + pool("int", n, LTF, 3, "*").cN}`);
for (const n of ["2", "3", "5"]) for (const g of ["A", "B"]) console.log(`  P1 len ${n} minus len 1, group ${g}: ${[0, 1, 2, 3].map((w) => contD(pool("int", n, LTF, w, g)) - contD(pool("int", "1", LTF, w, g))).map(f).join(" ")}`);
console.log("\nQ2b swing pivot length, cont minus random at a bias change (pooled 5m-D), per year:");
for (const n of ["8", "10", "14"]) console.log(`  len ${n}  ${byWin("swing", n, ALL, contD).map(f).join(" ")}  per TF all years: ${ALL.map((tf) => tf + " " + f(contD(S[`swing|${n}|${tf}|all|*`] || {}))).join("  ")}`);
for (const n of ["8", "14"]) for (const g of ["A", "B"]) console.log(`  P2 len ${n} minus len 10, group ${g}: ${[0, 1, 2, 3].map((w) => contD(pool("swing", n, ALL, w, g)) - contD(pool("swing", "10", ALL, w, g))).map(f).join(" ")}`);

H.record("fvg-definition-and-pivot-lengths", { json: "open-questions.json", output: "open-questions.output.txt" });
