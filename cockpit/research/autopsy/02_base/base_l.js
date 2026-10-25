// Stage 2 of the autopsy program (D145), base L: every level take with a turn in every window over the 4 years, from the second
// round's label rows (engine/session-edge2.js: each window of each day read against its reference session's high and low, the
// first side taken, the reversal and the continuation each with its 5m and 15m confirmation, the 35 features per confirmation
// and the trade's result per key at the close entry: the stop past the sweep, the zone or the 15m swing, the target 1.5R, 2R
// or the next level). Each (window, kind, confirmation) is one row here, joined with the master dataset's 5m row at the
// confirmation's close, the 15m, 1H and 4H reads and the path to the target with the sweep stop. No decision is made here.
//   node cockpit/research/autopsy/02_base/base_l.js [COIN ...]   -> %LOCALAPPDATA%/nexus-cockpit/research/autopsy/baseL-<coin>.f32 + .json
"use strict";
const fs = require("fs"), path = require("path"), os = require("os");
const B = require("../../edge/00_master_dataset/build.js");
const L = require("../../edge/lib/edge-lib.js");
const Fe = require("../../../engine/features.js");

const MIN = 60000, YEAR = 365.25 * 864e5, BUF = 0.0001, Y4 = process.env.AUTOPSY_END ? Date.parse(process.env.AUTOPSY_END) : Date.UTC(2022, 9, 17) + 4 * YEAR, Y0 = Y4 - 4 * YEAR, FROM = process.env.AUTOPSY_START ? Date.parse(process.env.AUTOPSY_START) : Y0; // 2026-10-25: AUTOPSY_START cuts the exam base out of the same years // D164: AUTOPSY_END ends the four years on another day (the nightly refresh: today)
const OUT = process.env.AUTOPSY_OUT || path.join(process.env.LOCALAPPDATA || path.join(os.homedir(), ".nexus-cockpit"), "nexus-cockpit", "research", "autopsy");
const ROWS2 = process.env.ROWS2_DIR || path.join(process.env.LOCALAPPDATA || path.join(os.homedir(), ".nexus-cockpit"), "nexus-cockpit", "research", "session-edge2", "v2");
const PAIRS = require("../../../engine/session-edge2.js").PAIRS.map((q) => q.key);
// 2026-10-25: ROWS2_EXTRA, a second rows folder read after the first (the scenario research labels its new pairs alone)
const ROWS2_EXTRA = process.env.ROWS2_EXTRA || null; // D173 (19.7b): the early takes appended
const BEFORE = { neither: 0, high: 1, low: 2, both: 3 }, DURING = { nothing: 0, reversal: 1, continuation: 2, both: 3 };
const F2 = ["zone", "zoneHTF", "zoneFvg", "zoneOb", "zoneSr", "premium", "trendWith", "trendAgainst", "topDown", "topDownAgainst", "d1IntWith", "h4IntWith", "h1With", "m15With", "volTake", "volConf", "volLeg", "shallow", "quick", "disp", "choch", "weekend", "takesPD", "takesP4", "takesEq", "rejected", "lateTake", "firstHalf", "htfLevel", "liqLevel", "tightRef", "clearPath", "refReversed", "refContinued", "refNothing", "trapTurn"];
const KEYS = []; for (const s of ["sweep", "zone", "swing"]) for (const t of ["R1.5", "R2", "level"]) KEYS.push(`${s}|${t}`);
const LEVELS = ["pdhDist", "pdlDist", "p4hDist", "p4lDist", "pwhDist", "pwlDist", "fvgAbove_own", "fvgBelow_own", "obAbove_own", "obBelow_own", "fvgAbove_1h", "fvgBelow_1h", "obAbove_1h", "obBelow_1h", "fvgAbove_4h", "fvgBelow_4h", "obAbove_4h", "obBelow_4h",
  "srAbove_15m", "srBelow_15m", "srAbove_1h", "srBelow_1h", "srAbove_4h", "srBelow_4h", "liqAbove_15m", "liqBelow_15m", "liqAbove_1h", "liqBelow_1h", "eqhDist_own", "eqlDist_own", "eqhDist_15m", "eqlDist_15m", "eqhDist_1h", "eqlDist_1h",
  "asiaHighDist", "asiaLowDist", "londonHighDist", "londonLowDist", "nyamHighDist", "nyamLowDist", "nypmHighDist", "nypmLowDist"];
const EXTRA = ["coin", "year", "side", "pair", "first", "kind", "conf", "before", "during", "refDuring", "confAt", "confChoch", "touchMin", "confMin", "favR", "advR", "refRangePct",
  "rsi_15m", "relVol_15m", "atrPct_15m", "rsi_1h", "relVol_1h", "atrPct_1h", "rsi_4h", "relVol_4h", "atrPct_4h",
  "riskPctSweep", "stopAtrSweep", "pathNSweep", "pathNearestRSweep", "againstNearestRSweep"].concat(F2.map((f) => "f2_" + f), KEYS.map((k) => "R_" + k.replace("|", "_").replace(".", "")), KEYS.map((k) => "min_" + k.replace("|", "_").replace(".", "")),
  // D173 (19.7a): the limit entry at the middle of the turn (ordered at the turn's close, filled if price comes back to it)
  KEYS.map((k) => "R_mid_" + k.replace("|", "_").replace(".", "")), KEYS.map((k) => "min_mid_" + k.replace("|", "_").replace(".", "")),
  // 2026-10-25, the scenario research (00_rules.md): the window's open in yesterday's range, what London and New York AM did today
  // before this window, the 5m turn before the 15m turn of the same take, the sweep's depth in 1H ATRs, the 1R target with the sweep stop
  ["openPosPD", "seqLondon", "seqNYAM", "m5Before", "depthAtr", "R_sweep_R1", "min_sweep_R1"]);
const COINS = L.coins();

function rowAt(tab, t) {
  const nC = tab.cols.length, tmin = (t - Fe.EPOCH) / MIN;
  let lo = 0, hi = tab.n;
  while (lo < hi) { const m = (lo + hi) >> 1; if (tab.rows[m * nC] <= tmin) lo = m + 1; else hi = m; }
  return lo - 1;
}

function runCoin(coin) {
  const file = path.join(ROWS2, `rows-${coin}.jsonl`);
  if (!fs.existsSync(file)) return null;
  const extraFile = ROWS2_EXTRA ? path.join(ROWS2_EXTRA, `rows-${coin}.jsonl`) : null;
  const tab = B.read(coin, "5m"), nC = tab.cols.length, CI = tab.CI;
  const htf = {}; for (const h of ["15m", "1h", "4h"]) { try { htf[h] = B.read(coin, h); } catch (e) { htf[h] = null; } }
  const cols = tab.cols.concat(EXTRA), nOut = cols.length, out = [];
  const LV = LEVELS.map((c) => CI[c]);
  let rows = 0;
  const lines = fs.readFileSync(file, "utf8").split("\n").concat(extraFile && fs.existsSync(extraFile) ? fs.readFileSync(extraFile, "utf8").split("\n") : []);
  // the day's sequence: what London (against Asia) and New York AM (against London) did today, by the day, read by a later window
  const seq = new Map();
  for (const line of lines) {
    if (!line) continue;
    const pr = line.indexOf('"pair":"'), pk = line.slice(pr + 8, line.indexOf('"', pr + 8));
    if (pk !== "London|Asia" && pk !== "NYAM|London") continue;
    const x = JSON.parse(line);
    if (!x.first) continue;
    const q = seq.get(x.day) || {}; q[pk === "London|Asia" ? "London" : "NYAM"] = { end: x.end, code: (DURING[x.during] ?? 0) + (x.first === 1 ? 0 : 4) }; seq.set(x.day, q);
  }
  for (const line of lines) {
    if (!line) continue;
    const s = line.indexOf('"start":'), st = +line.slice(s + 8, line.indexOf(",", s));
    if (st < FROM || st >= Y4) continue;
    const x = JSON.parse(line);
    if (!x.k || !x.first) continue;
    if (PAIRS.indexOf(x.pair) < 0) continue; // 2026-10-25: a pair the engine no longer has (the early takes of older rows files) is no candidate
    rows++;
    for (const kind of ["rev", "cont"]) {
      const k = x.k[kind];
      if (!k || !k.T) continue;
      for (const conf of ["c5", "c15"]) {
        const T = k.T[conf];
        if (!T) continue;
        const r = rowAt(tab, T - 5 * MIN);
        if (r < 0) continue;
        const row = new Float32Array(nOut);
        for (let c = 0; c < nC; c++) row[c] = tab.rows[r * nC + c];
        const close = tab.rows[r * nC + CI.close], atr = tab.rows[r * nC + CI.atr], side = kind === "rev" ? -x.first : x.first;
        let q = nC;
        row[q++] = COINS.indexOf(coin); row[q++] = 1 + Math.floor((x.start - Y0) / YEAR); row[q++] = side; row[q++] = PAIRS.indexOf(x.pair); row[q++] = x.first; row[q++] = kind === "rev" ? 1 : 2; row[q++] = conf === "c5" ? 1 : 2;
        row[q++] = BEFORE[x.before] ?? NaN; row[q++] = DURING[x.during] ?? NaN; row[q++] = x.refDuring == null ? NaN : DURING[x.refDuring] ?? NaN;
        // the confirmation's own flag (k.f[conf].choch, read at the confirmation). Not x.c5int: that is the first 5m event against
        // the take anywhere in the window, which for a continuation can come after the entry or never (a leak, found 2026-10-18)
        const fc = k.f && k.f[conf];
        row[q++] = (T - Fe.EPOCH) / MIN; row[q++] = fc && fc.choch ? 1 : 0; row[q++] = x.touchAt ? (x.touchAt - x.start) / MIN : NaN; row[q++] = (T - x.start) / MIN; row[q++] = x.favR ?? NaN; row[q++] = x.advR ?? NaN; row[q++] = x.refHigh && x.refLow ? (100 * (x.refHigh - x.refLow)) / close : NaN;
        for (const h of ["15m", "1h", "4h"]) { const ht = htf[h], rr = ht ? rowAt(ht, T - Fe.TF_MS[h]) : -1; for (const c of ["rsi", "relVol", "atrPct"]) row[q++] = rr >= 0 ? ht.rows[rr * ht.cols.length + ht.CI[c]] : NaN; }
        // the path with the sweep stop (the sweep's extreme is in the row)
        // D170: from the sweep's extreme up to the order (fc.ext), a reversal's only: x.sweepExt ran on past the order
        const risk = fc && Number.isFinite(fc.ext) ? side * (close - fc.ext) : NaN /* 2026-10-25: both kinds, fc.ext is each kind's own extreme up to the order */, riskPct = (100 * risk) / close;
        let pathN = NaN, nearest = NaN, against = NaN;
        if (risk > 0) { pathN = 0; for (const c of LV) { const d = tab.rows[r * nC + c]; if (Number.isNaN(d)) continue; const inR = Math.abs(d) / riskPct; if (side * d > 0) { if (inR < 1.5) pathN++; if (!(nearest <= inR)) nearest = inR; } else if (side * d < 0 && !(against <= inR)) against = inR; } }
        row[q++] = risk > 0 ? riskPct : NaN; row[q++] = risk > 0 && atr ? risk / atr : NaN; row[q++] = pathN; row[q++] = nearest; row[q++] = against;
        const f = (k.f && k.f[conf]) || {};
        for (const nm of F2) row[q++] = f[nm] ? 1 : 0;
        for (const key of KEYS) { const v = k.res && k.res[`${conf}|close|${key}`]; row[q++] = v && v[0] != null ? v[0] : NaN; }
        for (const key of KEYS) { const v = k.res && k.res[`${conf}|close|${key}`]; row[q++] = v && v[2] != null ? v[2] : NaN; }
        for (const key of KEYS) { const v = k.res && k.res[`${conf}|mid|${key}`]; row[q++] = v && v[0] != null ? v[0] : NaN; }
        for (const key of KEYS) { const v = k.res && k.res[`${conf}|mid|${key}`]; row[q++] = v && v[2] != null ? v[2] : NaN; }
        // the scenario columns (2026-10-25)
        row[q++] = x.pdh > x.pdl ? (x.open - x.pdl) / (x.pdh - x.pdl) : NaN;
        const sq = seq.get(x.day) || {};
        row[q++] = sq.London && sq.London.end <= x.start ? sq.London.code : NaN;
        row[q++] = sq.NYAM && sq.NYAM.end <= x.start ? sq.NYAM.code : NaN;
        row[q++] = conf === "c15" ? (k.T.c5 && k.T.c5 < T ? 1 : 0) : NaN;
        const lv = x.first === 1 ? x.H : x.L, a1 = htf["1h"], r1 = a1 ? rowAt(a1, T - Fe.TF_MS["1h"]) : -1, atr1 = r1 >= 0 ? (a1.rows[r1 * a1.cols.length + a1.CI.atrPct] / 100) * close : NaN;
        row[q++] = fc && Number.isFinite(fc.ext) && atr1 > 0 ? Math.abs(fc.ext - lv) / atr1 : NaN;
        // 1R with the sweep stop at the close entry, played on the 5m rows after the order (the stop first when a candle reaches both)
        const r15 = k.res && k.res[`${conf}|close|sweep|R1.5`];
        if (r15 && r15[0] != null && fc && Number.isFinite(fc.ext)) {
          const stop = fc.ext - side * fc.ext * BUF, risk = side * (close - stop), target = close + side * risk;
          let R = NaN, m = NaN;
          if (risk > 0) for (let j = r + 1; j < tab.n && j < r + 6000; j++) {
            const lo = tab.rows[j * nC + CI.low], hi = tab.rows[j * nC + CI.high];
            if (side === 1 ? lo <= stop : hi >= stop) { R = -1; m = (Fe.EPOCH + tab.rows[j * nC + CI.tmin] * MIN - x.start) / MIN; break; }
            if (side === 1 ? hi >= target : lo <= target) { R = 1; m = (Fe.EPOCH + tab.rows[j * nC + CI.tmin] * MIN - x.start) / MIN; break; }
          }
          row[q++] = R; row[q++] = m;
        } else { row[q++] = NaN; row[q++] = NaN; }
        out.push(row);
      }
    }
  }
  const all = new Float32Array(out.length * nOut);
  out.forEach((x, i) => all.set(x, i * nOut));
  fs.mkdirSync(OUT, { recursive: true });
  fs.writeFileSync(path.join(OUT, `baseL-${coin}.f32`), Buffer.from(all.buffer, all.byteOffset, all.byteLength));
  fs.writeFileSync(path.join(OUT, `baseL-${coin}.json`), JSON.stringify({ coin, n: out.length, cols, windows: rows, pairs: PAIRS, coins: COINS, from: FROM, to: Y4, builtAt: new Date().toISOString() }));
  return { windows: rows, candidates: out.length };
}

const want = process.argv.slice(2).length ? process.argv.slice(2) : COINS;
for (const coin of want) { const t0 = Date.now(); const r = runCoin(coin); console.log(coin, JSON.stringify(r), Math.round((Date.now() - t0) / 1000) + " s"); }
