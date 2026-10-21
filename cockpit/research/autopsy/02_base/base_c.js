// Stage 2 of the autopsy program (D145), base C: every 5m candle of the 4 years with an internal event (a change of character or
// a break of structure, either side) in any window, entered at its close on the event's side, the stop past the swing leg's
// start (version A) and past the extreme of the last 6 candles (version B), the targets 1.5R and 2R, played by the trading rules
// (edge-lib.play: the first of stop or target on the 5m candles, the 1m candles when one candle reaches both, closed after 36
// hours; no fill in a window's first 30 or last 10 minutes; a stop beyond 3 percent is no trade). Every event is a candidate:
// one trade per coin at a time is each rule's own count in the judge (D147). Every row carries the master dataset's 127 features at the candle, the 15m, 1H and 4H reads, the path
// to the target per stop version and the four outcomes. No decision is made here.
//   node cockpit/research/autopsy/02_base/base_c.js [COIN ...]   -> %LOCALAPPDATA%/nexus-cockpit/research/autopsy/baseC-<coin>.f32 + .json
"use strict";
const fs = require("fs"), path = require("path"), os = require("os");
const B = require("../../edge/00_master_dataset/build.js");
const L = require("../../edge/lib/edge-lib.js");
const R = require("../../edge/lib/runner.js");
const Fe = require("../../../engine/features.js");

const MIN = 60000, M5 = 5 * MIN, YEAR = 365.25 * 864e5, Y4 = process.env.AUTOPSY_END ? Date.parse(process.env.AUTOPSY_END) : Date.UTC(2022, 9, 17) + 4 * YEAR, Y0 = Y4 - 4 * YEAR; // D164: AUTOPSY_END ends the four years on another day (the nightly refresh: today)
const OUT = process.env.AUTOPSY_OUT || path.join(process.env.LOCALAPPDATA || path.join(os.homedir(), ".nexus-cockpit"), "nexus-cockpit", "research", "autopsy");
const WLEN = { 1: 240, 2: 180, 3: 270, 4: 90, 5: 150, 6: 150, 7: 240 };
const LEVELS = ["pdhDist", "pdlDist", "p4hDist", "p4lDist", "pwhDist", "pwlDist", "fvgAbove_own", "fvgBelow_own", "obAbove_own", "obBelow_own", "fvgAbove_1h", "fvgBelow_1h", "obAbove_1h", "obBelow_1h", "fvgAbove_4h", "fvgBelow_4h", "obAbove_4h", "obBelow_4h",
  "srAbove_15m", "srBelow_15m", "srAbove_1h", "srBelow_1h", "srAbove_4h", "srBelow_4h", "liqAbove_15m", "liqBelow_15m", "liqAbove_1h", "liqBelow_1h", "eqhDist_own", "eqlDist_own", "eqhDist_15m", "eqlDist_15m", "eqhDist_1h", "eqlDist_1h",
  "asiaHighDist", "asiaLowDist", "londonHighDist", "londonLowDist", "nyamHighDist", "nyamLowDist", "nypmHighDist", "nypmLowDist"];
const EXTRA = ["coin", "year", "side", "rsi_15m", "relVol_15m", "atrPct_15m", "rsi_1h", "relVol_1h", "atrPct_1h", "rsi_4h", "relVol_4h", "atrPct_4h",
  "stopA", "riskPctA", "stopAtrA", "pathNA", "pathNearestRA", "againstNearestRA", "R_A15", "R_A2", "hoursA15", "hoursA2",
  "stopB", "riskPctB", "stopAtrB", "pathNB", "pathNearestRB", "againstNearestRB", "R_B15", "R_B2", "hoursB15", "hoursB2"];
const COINS = L.coins();

function rowAt(tab, t) {
  const nC = tab.cols.length, tmin = (t - Fe.EPOCH) / MIN;
  let lo = 0, hi = tab.n;
  while (lo < hi) { const m = (lo + hi) >> 1; if (tab.rows[m * nC] <= tmin) lo = m + 1; else hi = m; }
  return lo - 1;
}

function runCoin(coin) {
  const tab = B.read(coin, "5m"), nC = tab.cols.length, CI = tab.CI;
  const htf = {}; for (const h of ["15m", "1h", "4h"]) { try { htf[h] = B.read(coin, h); } catch (e) { htf[h] = null; } }
  const ctx = { coin, table: tab, n: tab.n, get: (r, c) => tab.rows[r * nC + CI[c]], time: (r) => tab.time(r) };
  const cols = tab.cols.concat(EXTRA), nOut = cols.length, out = [];
  const r0 = Math.max(1, rowAt(tab, Y0) + 1), r1 = rowAt(tab, Y4);
  const LV = LEVELS.map((c) => CI[c]);
  let events = 0;
  for (let r = r0; r <= r1; r++) {
    const ev = ctx.get(r, "inEvent");
    if (!ev) continue;
    events++;
    const w = ctx.get(r, "window"), into = ctx.get(r, "minIntoWindow"), wlen = WLEN[w] || 240;
    if (into < 30 || into > wlen - 10) continue;
    const side = ev, time = ctx.time(r), close = ctx.get(r, "close"), from = time + M5, atr = ctx.get(r, "atr");
    const stops = { A: R.STOPS.swingLeg(ctx, r, side), B: R.STOPS.extreme(6)(ctx, r, side) };
    const row = new Float32Array(nOut);
    for (let c = 0; c < nC; c++) row[c] = tab.rows[r * nC + c];
    let k = nC;
    row[k++] = COINS.indexOf(coin); row[k++] = 1 + Math.floor((time - Y0) / YEAR); row[k++] = side;
    for (const h of ["15m", "1h", "4h"]) { const ht = htf[h], q = ht ? rowAt(ht, time + M5 - Fe.TF_MS[h]) : -1; for (const c of ["rsi", "relVol", "atrPct"]) row[k++] = q >= 0 ? ht.rows[q * ht.cols.length + ht.CI[c]] : NaN; }
    let any = false;
    for (const v of ["A", "B"]) {
      const stop = stops[v], risk = stop == null ? NaN : side * (close - stop), riskPct = (100 * risk) / close;
      const ok = risk > 0 && riskPct <= 3;
      let pathN = NaN, nearest = NaN, against = NaN;
      if (ok) {
        pathN = 0;
        for (const ci of LV) { const d = tab.rows[r * nC + ci]; if (Number.isNaN(d)) continue; const inR = Math.abs(d) / riskPct; if (side * d > 0) { if (inR < 1.5) pathN++; if (!(nearest <= inR)) nearest = inR; } else if (side * d < 0 && !(against <= inR)) against = inR; }
      }
      // D147: every event is a candidate; one trade per coin at a time is applied per rule in the judge, not here
      const res = {};
      for (const tg of ["15", "2"]) {
        if (!ok) { res[tg] = null; continue; }
        const o = L.play(coin, side, from, close, stop, close + side * (tg === "15" ? 1.5 : 2) * risk);
        res[tg] = o; if (o) any = true;
      }
      row[k++] = ok ? stop : NaN; row[k++] = ok ? riskPct : NaN; row[k++] = ok && atr ? risk / atr : NaN; row[k++] = pathN; row[k++] = nearest; row[k++] = against;
      row[k++] = res["15"] ? res["15"].R : NaN; row[k++] = res["2"] ? res["2"].R : NaN; row[k++] = res["15"] ? res["15"].hours : NaN; row[k++] = res["2"] ? res["2"].hours : NaN;
    }
    if (any) out.push(row);
  }
  const rows = new Float32Array(out.length * nOut);
  out.forEach((x, i) => rows.set(x, i * nOut));
  fs.mkdirSync(OUT, { recursive: true });
  fs.writeFileSync(path.join(OUT, `baseC-${coin}.f32`), Buffer.from(rows.buffer, rows.byteOffset, rows.byteLength));
  fs.writeFileSync(path.join(OUT, `baseC-${coin}.json`), JSON.stringify({ coin, n: out.length, cols, events, from: Y0, to: Y4, coins: COINS, builtAt: new Date().toISOString() }));
  return { events, trades: out.length };
}

const want = process.argv.slice(2).length ? process.argv.slice(2) : COINS;
for (const coin of want) { const t0 = Date.now(); const r = runCoin(coin); console.log(coin, JSON.stringify(r), Math.round((Date.now() - t0) / 1000) + " s"); }
