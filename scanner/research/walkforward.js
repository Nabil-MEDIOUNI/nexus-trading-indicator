#!/usr/bin/env node
// Section C of the edge research: a walk-forward that CHOOSES its own rule each month, then trades it on the next month it has never seen.
//   node research/walkforward.js                  the development period, month by month
//   node research/walkforward.js --final          also freezes the rule chosen on ALL development data and scores it once on
//                                                  (1) the untouched recent holdout and (2) the older years in candidates_long, if built
// Each month the procedure looks at every (context x concept filter x stop x reward) and pairs of the best filters on the past only,
// keeps the one with the best lower confidence bound (mean minus one standard error, at least 150 trades), and trades it on the next month.
// The trades of that next month are genuinely out of sample, so their average is an honest estimate of the whole procedure.

const L = require("./lib.js");
const X = require("./common.js");
const D = X.open();
const { C, n, dayCut, gdId, gdCount } = D;
const FINAL = process.argv.includes("--final");
const fmt = X.fmt;
let devEnd = 0;
while (devEnd < n && C.day[devEnd] < dayCut) devEnd++;
const { CTX, F } = require("./rules.js").define(C, devEnd);

// contexts the procedure may use, and the reward configs with stops wide enough for the fee
const USE_CTX = ["against: continue the sweep after a CHoCH", "against: any pierced side", "follow: break and hold", "follow: sweep + CHoCH"];
const CFGS = D.cfgs.filter((c) => ["leg", "atr15", "atr2"].includes(c.stop));
const FEE = 0.0005;
const filters = F.filter((f) => f.id !== "none");
const mask = (pred) => { const m = new Uint8Array(n); for (let i = 0; i < n; i++) m[i] = pred(i) ? 1 : 0; return m; };
const fMask = filters.map((f) => mask(f.p));
const cRows = {};
for (const k of USE_CTX) { const a = []; for (let i = 0; i < n; i++) if (CTX[k](i)) a.push(i); cRows[k] = Int32Array.from(a); }

// month boundaries in row order (rows are sorted by time)
const monthOf = (i) => C.month[i];
const months = [...new Set(Array.from(C.month.subarray(0, devEnd)))].sort((a, b) => a - b);
const startIdx = (m) => { let lo = 0, hi = n; while (lo < hi) { const mid = (lo + hi) >> 1; if (C.month[mid] < m) lo = mid + 1; else hi = mid; } return lo; };

const stamp = new Int32Array(gdCount);
let stampNo = 0;
// score of a rule on rows [from, to) of a context: first qualifying row per killzone and direction
function evalRule(rows, cf, a, b, from, to, out) {
  const net = cf.net[FEE]; stampNo++;
  let cnt = 0, sum = 0, sq = 0;
  for (let k = 0; k < rows.length; k++) {
    const i = rows[k];
    if (i < from) continue;
    if (i >= to) break;
    const v = net[i];
    if (Number.isNaN(v) || stamp[gdId[i]] === stampNo || (a && !a[i]) || (b && !b[i])) continue;
    stamp[gdId[i]] = stampNo; cnt++; sum += v; sq += v * v;
    if (out) out.push(i);
  }
  const mean = cnt ? sum / cnt : 0, sd = cnt > 1 ? Math.sqrt(Math.max(0, sq / cnt - mean * mean)) : 1;
  return { cnt, mean, score: cnt ? mean - sd / Math.sqrt(cnt) : -9 };
}

// the best (context, config, rule) on rows [0, trainEnd)
function choose(trainEnd) {
  let best = null;
  for (const ck of USE_CTX) {
    const rows = cRows[ck];
    for (const cf of CFGS) {
      const singles = [];
      const none = evalRule(rows, cf, null, null, 0, trainEnd);
      if (none.cnt >= 150 && (!best || none.score > best.score)) best = { ck, cf, fa: -1, fb: -1, ...none };
      for (let f = 0; f < filters.length; f++) { const r = evalRule(rows, cf, fMask[f], null, 0, trainEnd); if (r.cnt >= 150) { singles.push({ f, ...r }); if (!best || r.score > best.score) best = { ck, cf, fa: f, fb: -1, ...r }; } }
      singles.sort((x, y) => y.score - x.score);
      const top = singles.slice(0, 15);
      for (let x = 0; x < top.length; x++) for (let y = x + 1; y < top.length; y++) {
        const r = evalRule(rows, cf, fMask[top[x].f], fMask[top[y].f], 0, trainEnd);
        if (r.cnt >= 150 && (!best || r.score > best.score)) best = { ck, cf, fa: top[x].f, fb: top[y].f, ...r };
      }
    }
  }
  return best;
}
const label = (b) => `${b.ck} | ${b.fa < 0 ? "no filter" : filters[b.fa].id}${b.fb >= 0 ? " AND " + filters[b.fb].id : ""} | ${b.cf.id}`;
function apply(b, from, to) {
  const out = [];
  evalRule(cRows[b.ck], b.cf, b.fa >= 0 ? fMask[b.fa] : null, b.fb >= 0 ? fMask[b.fb] : null, from, to, out);
  return out;
}

// ---------------------------------------------------------------- walk-forward over the development months
const MIN_TRAIN_MONTHS = 6;
console.log(`C. Walk-forward on the development period (${dayCut - D.dMin} days, ${months.length} months). Train on all months before, trade the next month. Fee 0.05 percent.`);
console.log("Procedure: best lower-confidence-bound rule on the past among " + USE_CTX.length + " contexts x " + filters.length + " filters (and pairs of the best 15) x " + CFGS.length + " stop/reward configs.\n");
const oosByCfg = new Map(), all = [], foldLog = [];
for (let mi = MIN_TRAIN_MONTHS; mi < months.length; mi++) {
  const m = months[mi], trainEnd = startIdx(m), testEnd = Math.min(devEnd, startIdx(m + 1));
  if (testEnd <= trainEnd) continue;
  const b = choose(trainEnd), idx = apply(b, trainEnd, testEnd);
  const nets = idx.map((i) => b.cf.net[FEE][i]);
  foldLog.push({ month: m, rule: label(b), trainMean: b.mean, trainN: b.cnt, n: idx.length, oos: idx.length ? L.mean(nets) : NaN });
  for (const i of idx) all.push({ i, cf: b.cf });
  console.log(`month ${String(m).padStart(3)}  train net ${fmt(b.mean)} (n ${String(b.cnt).padStart(4)})  ->  next month n=${String(idx.length).padStart(3)} net ${fmt(idx.length ? L.mean(nets) : NaN)}   ${label(b).slice(0, 150)}`);
}
function report(title, list, fees = [0.0005, 0.0002]) {
  const days = list.map((x) => C.day[x.i]);
  console.log("\n" + title);
  for (const fee of fees) {
    const nets = list.map((x) => { const r = x.cf.risk[x.i], g = x.cf.gross[x.i]; return g - (2 * fee) / r; });
    const st = L.clusterStats(nets, days), gross = L.mean(list.map((x) => x.cf.gross[x.i]));
    console.log(`  fee ${(fee * 100).toFixed(2)}%: ${list.length} trades, gross ${fmt(gross)}, net ${fmt(st.mean)}, t ${st.t.toFixed(2)}, one-sided p ${st.p.toFixed(3)}`);
  }
}
report("Out-of-sample trades of the whole procedure (each month chosen with only the past):", all);
const posMonths = foldLog.filter((f) => f.oos > 0).length;
console.log(`  months with a positive out-of-sample result: ${posMonths} of ${foldLog.filter((f) => Number.isFinite(f.oos)).length}`);
const freq = new Map();
for (const f of foldLog) freq.set(f.rule, (freq.get(f.rule) || 0) + 1);
console.log("\nMost chosen rules:");
[...freq.entries()].sort((a, b) => b[1] - a[1]).slice(0, 8).forEach(([r, c]) => console.log(`  ${c}x  ${r.slice(0, 190)}`));

// ---------------------------------------------------------------- freeze and score once
if (FINAL) {
  const b = choose(devEnd);
  console.log("\nFROZEN RULE (chosen on ALL development data): " + label(b));
  console.log(`  development: n ${b.cnt}, net ${fmt(b.mean)} at 0.05 percent`);
  const ho = apply(b, devEnd, n);
  report(`  HOLDOUT (recent days never used): ${ho.length} trades`, ho.map((i) => ({ i, cf: b.cf })));
  const byCoin = new Map();
  for (const i of ho) (byCoin.get(C.coin[i]) || byCoin.set(C.coin[i], []).get(C.coin[i])).push(b.cf.net[FEE][i]);
  const E = require("../engine.js");
  console.log("  holdout by coin: " + [...byCoin.entries()].map(([c, v]) => `${E.WATCHLIST[c]} ${fmt(L.mean(v), 2)}(${v.length})`).join("  "));
  // the older years, if the long table exists
  try {
    const LD = X.open("candidates_long");
    const { CTX: CTX2, F: F2 } = require("./rules.js").define(LD.C, LD.n);
    const pred = (i) => CTX2[b.ck](i) && (b.fa < 0 || F2.find((f) => f.id === filters[b.fa].id).p(i)) && (b.fb < 0 || F2.find((f) => f.id === filters[b.fb].id).p(i));
    const cf = LD.cfgs.find((c) => c.id === b.cf.id);
    let cut = 0;
    while (cut < LD.n && LD.C.day[cut] < D.dMin) cut++;
    const idx = X.pick(LD, pred, cf, FEE, { to: cut });
    const s = X.summarize(LD, idx, cf, FEE), s2 = X.summarize(LD, idx, cf, 0.0002);
    console.log(`\n  VALIDATION on the older years never used to find the rule (${LD.C.day[0] ? "" : ""}days before the 700 day window): ${s.n} trades, gross ${fmt(s.gross)}, net ${fmt(s.net)} (maker ${fmt(s2.net)}), t ${s.t.toFixed(2)}, p ${s.p.toFixed(3)}, coins positive ${s.coins[0]}/${s.coins[1]}, months positive ${s.months[0]}/${s.months[1]}`);
  } catch (e) { console.log("\n  (no candidates_long table yet: run build_dataset.js with --days 1500 --name candidates_long)"); }
}
