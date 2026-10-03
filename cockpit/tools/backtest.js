#!/usr/bin/env node
// The killzone lab backtest (docs/cockpit.md 0.9, plan 8.5): strategies A, B and C on 5m and 15m triggers, 15 coins, the fixed study
// period 2022-07-01 to 2026-07-01 (the hold-out from 2026-07-01 is never read here), each coin run through engine/strategy-run.js so
// no decision sees what came later. Trades close by engine/trade-state.js (stop or target touched, the stop first when one candle
// touches both, fees in R). Every variant is one account: one trade per coin at a time, the trader's 1R day stop (Kraken day from
// 00:30 UTC). Baselines: the same trade (side, stop and target distances) at a random killzone moment of the same coin and
// killzone, and the same entry in the other direction.
//   npm run backtest                     every coin
//   node cockpit/tools/backtest.js BTC   one coin (a quick look, not a result)
//
// DECISION RULES, written before the first run (D35; do not edit after seeing results):
//   K1 A variant (strategy x trigger timeframe) has an edge when its average R after fees is positive in all 4 yearly windows and
//      in both coin groups, and beats both baselines (random moment, other direction) over all trades by at least 0.10R.
//   K2 It can pass the evaluation when the simulated pass rate (whole trading days resampled, 1% risk, +10% before -6% static,
//      3% Kraken daily limit and the 1R day stop) is at least 50%.
//   K3 A variant meeting K1 and K2 is a finalist for the hold-out (plan 8.9). Nothing else is a rule: any other pattern in the
//      results (per killzone, per zone count, per coin) is a hypothesis for the conditions (plan 8.4) and is counted.
"use strict";
const path = require("path"), os = require("os"), fs = require("fs");
const { DatabaseSync } = require("node:sqlite");
const H = require("../research/lib/harness.js");
const R = require("../engine/strategy-run.js");
const S = require("../engine/strategies.js");
const T = require("../engine/trade-state.js");
const K = require("../engine/conditions.js");

const MIN = 60000, DAY = 1440 * MIN, MS5 = 5 * MIN;
const OUT_DIR = path.join(__dirname, "..", "data", "lab");
const FINDINGS = path.join(__dirname, "..", "research", "findings", "2026-10-03-kraken");
const VARIANTS = [];
for (const st of ["A", "B", "C"]) for (const trigTf of ["5m", "15m"]) VARIANTS.push({ key: `${st}-${trigTf}`, st, trigTf });

function load(db, coin, period = H.PERIOD) {
  const bars = {};
  for (const tf of ["5m", "15m", "1h", "4h", "1d", "1w"]) {
    const back = tf === "1w" ? 600 * DAY : tf === "1d" ? 300 * DAY : 60 * DAY;
    bars[tf] = db.prepare("SELECT t, o, h, l, c, v FROM agg WHERE pair=? AND tf=? AND t>=? AND t<? ORDER BY t").all(coin, tf, period.from - back, period.to + 45 * DAY)
      .map((r) => ({ time: r.t, open: r.o, high: r.h, low: r.l, close: r.c, volume: r.v }));
  }
  return bars;
}
const firstAt = (b, t) => { let lo = 0, hi = b.length; while (lo < hi) { const m = (lo + hi) >> 1; if (b[m].time < t) lo = m + 1; else hi = m; } return lo; };
// the result of a trade from its entry moment on 5m candles (at most 45 days; unresolved by then counts as open, excluded)
function resolve(b5, tr) {
  const i = firstAt(b5, tr.knownAt), win = b5.slice(i, i + 45 * 288);
  return T.resolveTrade({ dir: tr.side, entry: tr.entry, stop: tr.stop, target: tr.target, entryAt: tr.knownAt }, win, Infinity);
}

function runCoin(db, coin, rnd, withConditions = false, variants = VARIANTS) {
  const bars = load(db, coin), run = R.createRun({ coin, bars }), b5 = bars["5m"], trades = [], skips = {};
  for (const v of variants) {
    const moments = run.moments(v.trigTf, H.PERIOD.from, H.PERIOD.to);
    const byKz = {}; for (const t of moments) (byKz[run.stateAt(t).killzone] ||= []).push(t);
    let openUntil = 0;
    for (const t of moments) {
      if (t < openUntil) continue;
      const s = run.stateAt(t), r = S.STRATEGIES[v.st](s, { trigTf: v.trigTf });
      if (!r) continue;
      if (r.skip) { skips[`${v.key}|${r.skip}`] = (skips[`${v.key}|${r.skip}`] || 0) + 1; continue; }
      const c = r.candidate, res = resolve(b5, c);
      if (!res) continue;
      openUntil = res.resolvedTime + MS5;
      // baselines: the same distances at a random moment of the same killzone, and the same entry the other way
      const pool = byKz[c.killzone], t2 = pool[Math.floor(rnd() * pool.length)], e2 = run.stateAt(t2).candle(v.trigTf).close, k = e2 / c.entry;
      const rand = resolve(b5, { side: c.side, entry: e2, stop: c.stop * k, target: c.target * k, knownAt: t2 });
      const flip = resolve(b5, { side: -c.side, entry: c.entry, stop: 2 * c.entry - c.stop, target: 2 * c.entry - c.target, knownAt: t });
      trades.push({ variant: v.key, coin, side: c.side, entry: c.entry, stop: c.stop, target: c.target, plannedR: c.r, knownAt: t, resolvedAt: res.resolvedTime, R: res.rMultiple, killzone: c.killzone, zones: c.zonesTouched || null, window: H.windowOf(t), group: H.groupOf(coin), randR: rand ? rand.rMultiple : null, flipR: flip ? flip.rMultiple : null, why: c.why, cond: withConditions ? K.evaluate(s, c) : undefined });
    }
  }
  return { trades, skips };
}

// one account per variant: the 1R day stop (Kraken day from 00:30 UTC) applied in time order across the coins
const dayOf = (t) => Math.floor((t - 30 * MIN) / DAY);
function account(list) {
  const out = [], lossByDay = {};
  for (const tr of list.slice().sort((a, b) => a.knownAt - b.knownAt)) {
    const d = dayOf(tr.knownAt);
    const lost = out.filter((x) => dayOf(x.knownAt) === d && x.resolvedAt + MS5 <= tr.knownAt && x.R < 0).reduce((a, x) => a + x.R, 0);
    if (lost <= -1) continue;
    out.push(tr); lossByDay[d] = lost;
  }
  return out;
}
const avg = (l) => (l.length ? l.reduce((a, x) => a + x, 0) / l.length : null);
// the evaluation from whole trading days resampled: +10% before -6% static, at 1% risk; 3% daily is never reached under the 1R day stop
function passRate(list, rnd, runs = 2000) {
  const days = {}; for (const t of list) (days[dayOf(t.knownAt)] ||= []).push(t.R);
  const ds = Object.values(days), firstDay = dayOf(H.PERIOD.from), nDays = dayOf(H.PERIOD.to) - firstDay, empty = Math.max(0, nDays - ds.length);
  if (!ds.length) return null;
  let pass = 0, tradingDays = [];
  for (let k = 0; k < runs; k++) {
    let eq = 0, d = 0;
    for (; d < 3000; d++) {
      const pick = Math.floor(rnd() * (ds.length + empty));
      if (pick >= ds.length) continue; // a day without a trade
      for (const r of ds[pick]) { eq += r; if (eq <= -6 || eq >= 10) break; }
      if (eq <= -6 || eq >= 10) break;
    }
    if (eq >= 10) { pass++; tradingDays.push(d + 1); }
  }
  tradingDays.sort((a, b) => a - b);
  return { passRate: pass / runs, medianDaysToPass: tradingDays.length ? tradingDays[tradingDays.length >> 1] : null };
}
function summary(list, rnd) {
  const R_ = list.map((t) => t.R), cell = (f) => { const l = list.filter(f); return { n: l.length, avgR: avg(l.map((t) => t.R)) }; };
  let peak = 0, eq = 0, dd = 0, streak = 0, worst = 0;
  for (const r of R_) { eq += r; peak = Math.max(peak, eq); dd = Math.min(dd, eq - peak); streak = r < 0 ? streak + 1 : 0; worst = Math.max(worst, streak); }
  const both = list.filter((t) => t.randR !== null && t.flipR !== null);
  return {
    n: list.length, winRate: list.length ? list.filter((t) => t.R > 0).length / list.length : null, avgR: avg(R_), totalR: eq, maxDrawdownR: dd, longestLosingStreak: worst,
    baseline: { n: both.length, avgR: avg(both.map((t) => t.R)), randomMomentR: avg(both.map((t) => t.randR)), otherDirectionR: avg(both.map((t) => t.flipR)) },
    windows: [0, 1, 2, 3].map((w) => cell((t) => t.window === w)),
    groups: { A: cell((t) => t.group === "A"), B: cell((t) => t.group === "B") },
    killzones: { London: cell((t) => t.killzone === "London"), NYAM: cell((t) => t.killzone === "NYAM"), NYPM: cell((t) => t.killzone === "NYPM") },
    prop: passRate(list, rnd),
  };
}
function verdict(s) {
  const k1 = s.n > 0 && s.windows.every((w) => w.n > 0 && w.avgR > 0) && s.groups.A.avgR > 0 && s.groups.B.avgR > 0 && s.baseline.avgR - s.baseline.randomMomentR >= 0.1 && s.baseline.avgR - s.baseline.otherDirectionR >= 0.1;
  const k2 = !!(s.prop && s.prop.passRate >= 0.5);
  return { K1: k1, K2: k2, finalist: k1 && k2 };
}

function main() {
  const only = process.argv[2] ? process.argv[2].split(",") : null, coins = only || H.COINS;
  const study = only ? null : "killzone-lab-base";
  if (study) H.register(study, __filename, { source: "kraken", period: "2022-07-01..2026-07-01", variants: VARIANTS.map((v) => v.key) });
  const db = new DatabaseSync(H.HISTORY, { readOnly: true }), rnd = H.rng(2031);
  let all = [], skips = {};
  for (const coin of coins) {
    const t0 = Date.now(), r = runCoin(db, coin, rnd);
    all = all.concat(r.trades); for (const [k, v] of Object.entries(r.skips)) skips[k] = (skips[k] || 0) + v;
    console.log(`${coin}: ${r.trades.length} trades (${((Date.now() - t0) / 1000).toFixed(0)} s)`);
  }
  const results = {};
  for (const v of VARIANTS) { const acc = account(all.filter((t) => t.variant === v.key)), s = summary(acc, rnd); results[v.key] = Object.assign(s, { verdict: verdict(s) }); }
  const f = (x, d = 2) => (x === null || x === undefined ? "  -  " : (x >= 0 ? "+" : "") + x.toFixed(d));
  const lines = [`Killzone lab, strategies A to C, Kraken ${only ? only.join(",") + " (a look, not a result)" : "15 coins"}, 2022-07-01 to 2026-07-01. Average R after fees; baselines on the same trades.`, ""];
  for (const [k, s] of Object.entries(results)) {
    lines.push(`${k.padEnd(6)} n ${String(s.n).padStart(5)}  win ${(s.winRate * 100 || 0).toFixed(0)}%  avg ${f(s.avgR)}R  total ${f(s.totalR, 0)}R  maxDD ${f(s.maxDrawdownR, 0)}R  streak ${s.longestLosingStreak}  | years ${s.windows.map((w) => f(w.avgR)).join(" ")} | groups A ${f(s.groups.A.avgR)} B ${f(s.groups.B.avgR)} | random ${f(s.baseline.randomMomentR)} other way ${f(s.baseline.otherDirectionR)} | London ${f(s.killzones.London.avgR)} NYAM ${f(s.killzones.NYAM.avgR)} NYPM ${f(s.killzones.NYPM.avgR)} | pass ${s.prop ? (s.prop.passRate * 100).toFixed(0) + "%" : "-"}${s.prop && s.prop.medianDaysToPass ? " in " + s.prop.medianDaysToPass + " days" : ""}  => K1 ${s.verdict.K1 ? "yes" : "no"} K2 ${s.verdict.K2 ? "yes" : "no"}${s.verdict.finalist ? "  FINALIST" : ""}`);
  }
  lines.push("", "Skipped setups: " + Object.entries(skips).map(([k, v]) => `${k} ${v}`).join("; "));
  const text = lines.join("\n");
  console.log("\n" + text);
  fs.mkdirSync(OUT_DIR, { recursive: true });
  fs.writeFileSync(path.join(OUT_DIR, only ? `backtest-${only.join("-")}.json` : "backtest-base.json"), JSON.stringify({ ranAt: new Date().toISOString(), results, trades: all }));
  if (study) {
    fs.writeFileSync(path.join(FINDINGS, "killzone-lab-base.output.txt"), text + "\n");
    fs.writeFileSync(path.join(FINDINGS, "killzone-lab-base.json"), JSON.stringify(results, null, 1));
    H.record(study, Object.fromEntries(Object.entries(results).map(([k, s]) => [k, { n: s.n, avgR: s.avgR, verdict: s.verdict, passRate: s.prop && s.prop.passRate }])));
  }
}
if (require.main === module) main();
module.exports = { VARIANTS, load, runCoin, account, summary, verdict, passRate, avg };
