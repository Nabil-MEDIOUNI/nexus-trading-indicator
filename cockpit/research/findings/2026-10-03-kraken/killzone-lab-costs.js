#!/usr/bin/env node
// The killzone lab, the cost study: strategies D (flip) and M (momentum) beat both baselines before fees on the 15m trigger
// (killzone-lab-flip), but the 0.1% taker round trip turned them negative. Two execution levers, decided before this run:
//   - the trigger timeframe: 15m and 1H (a wider stop, so the fee is a smaller share of 1R)
//   - the order: taker at the trigger close (0.05% a side), or a maker limit at the trigger close that fills only if price trades
//     back to it within 3 trigger candles (maker 0.02% for the entry and the target exit, taker 0.05% for the stop exit; the fill
//     candle counts for the stop, so a fill on a move against the trade is a loss)
//   node cockpit/research/findings/2026-10-03-kraken/killzone-lab-costs.js
//
// DECISION RULES, written before the first run (do not edit after seeing results):
//   Q1 The same bar as K1 and K2 (D35): average R after fees positive in all 4 yearly windows and both coin groups, at least 0.10R
//      above both baselines (the same trade at a random killzone moment and in the other direction, with the same order model),
//      and a simulated pass rate of at least 50%.
//   Q2 Eight variants (D and M x 15m and 1H x taker and maker), counted with every comparison before them (6 + 122 + 2 + 4).
//   Q3 A variant passing Q1 is a finalist for the hold-out; nothing else is a rule.
"use strict";
const path = require("path"), fs = require("fs");
const { DatabaseSync } = require("node:sqlite");
const H = require(path.join(__dirname, "..", "..", "lib", "harness.js"));
const B = require(path.join(__dirname, "..", "..", "..", "tools", "backtest.js"));
const R = require(path.join(__dirname, "..", "..", "..", "engine", "strategy-run.js"));
const S = require(path.join(__dirname, "..", "..", "..", "engine", "strategies.js"));
const T = require(path.join(__dirname, "..", "..", "..", "engine", "trade-state.js"));

const STUDY = "killzone-lab-costs", MIN = 60000, DAY = 1440 * MIN, MS5 = 5 * MIN, TFM = { "15m": 15 * MIN, "1h": 60 * MIN };
const TAKER = 0.0005, MAKER = 0.0002;
const VARIANTS = [];
for (const st of ["D", "M"]) for (const trigTf of ["15m", "1h"]) for (const order of ["taker", "maker"]) VARIANTS.push({ key: `${st}-${trigTf}-${order}`, st, trigTf, order });
H.register(STUDY, __filename, { source: "kraken", period: "2022-07-01..2026-07-01", variants: VARIANTS.map((v) => v.key) });

const firstAt = (b, t) => { let lo = 0, hi = b.length; while (lo < hi) { const m = (lo + hi) >> 1; if (b[m].time < t) lo = m + 1; else hi = m; } return lo; };
// a trade under an order model: { R, resolvedAt } or null (no fill, or still open after 45 days)
function execute(b5, tr, order, trigMs) {
  let entryAt = tr.knownAt;
  if (order === "maker") {
    const i0 = firstAt(b5, tr.knownAt), end = tr.knownAt + 3 * trigMs;
    let fill = null;
    for (let i = i0; i < b5.length && b5[i].time < end; i++) if (tr.side === 1 ? b5[i].low <= tr.entry : b5[i].high >= tr.entry) { fill = b5[i].time; break; }
    if (fill === null) return null;
    entryAt = fill;
  }
  const i = firstAt(b5, entryAt), res = T.resolveTrade({ dir: tr.side, entry: tr.entry, stop: tr.stop, target: tr.target, entryAt, gross: true }, b5.slice(i, i + 45 * 288), Infinity);
  if (!res) return null;
  const risk = Math.abs(tr.entry - tr.stop), entryFee = order === "maker" ? MAKER : TAKER, exitFee = res.exit === "target" && order === "maker" ? MAKER : TAKER;
  return { R: res.rMultiple - ((entryFee + exitFee) * tr.entry) / risk, resolvedAt: res.resolvedTime };
}

const db = new DatabaseSync(H.HISTORY, { readOnly: true }), rnd = H.rng(2034);
let all = [];
for (const coin of H.COINS) {
  const t0 = Date.now(), bars = B.load(db, coin), run = R.createRun({ coin, bars }), b5 = bars["5m"];
  for (const v of VARIANTS) {
    const ms = TFM[v.trigTf], moments = run.moments(v.trigTf, H.PERIOD.from, H.PERIOD.to);
    const byKz = {}; for (const t of moments) (byKz[run.stateAt(t).killzone] ||= []).push(t);
    let openUntil = 0;
    for (const t of moments) {
      if (t < openUntil) continue;
      const s = run.stateAt(t), r = S.STRATEGIES[v.st](s, { trigTf: v.trigTf });
      if (!r || !r.candidate) continue;
      const c = r.candidate, res = execute(b5, c, v.order, ms);
      if (!res) continue;
      openUntil = res.resolvedAt + MS5;
      const pool = byKz[c.killzone], t2 = pool[Math.floor(rnd() * pool.length)], e2 = run.stateAt(t2).candle(v.trigTf).close, k = e2 / c.entry;
      const rand = execute(b5, { side: c.side, entry: e2, stop: c.stop * k, target: c.target * k, knownAt: t2 }, v.order, ms);
      const flip = execute(b5, { side: -c.side, entry: c.entry, stop: 2 * c.entry - c.stop, target: 2 * c.entry - c.target, knownAt: t }, v.order, ms);
      all.push({ variant: v.key, coin, side: c.side, entry: c.entry, stop: c.stop, target: c.target, plannedR: c.r, knownAt: t, resolvedAt: res.resolvedAt, R: res.R, killzone: c.killzone, window: H.windowOf(t), group: H.groupOf(coin), randR: rand ? rand.R : null, flipR: flip ? flip.R : null });
    }
  }
  console.log(`${coin}: ${((Date.now() - t0) / 1000).toFixed(0)} s`);
}

const f = (x, d = 2) => (x === null || x === undefined ? "  -  " : (x >= 0 ? "+" : "") + x.toFixed(d));
const lines = ["Killzone lab, the cost study: D and M, 15m and 1H trigger, taker and maker orders. Kraken 15 coins, 2022-07-01 to 2026-07-01. Average R after fees.", ""], results = {};
for (const v of VARIANTS) {
  const acc = B.account(all.filter((t) => t.variant === v.key)), s = B.summary(acc, rnd), ver = B.verdict(s);
  results[v.key] = Object.assign(s, { verdict: ver });
  lines.push(`${v.key.padEnd(14)} n ${String(s.n).padStart(5)}  win ${((s.winRate || 0) * 100).toFixed(0)}%  avg ${f(s.avgR)}R  total ${f(s.totalR, 0)}R  maxDD ${f(s.maxDrawdownR, 0)}R  streak ${s.longestLosingStreak} | years ${s.windows.map((w) => f(w.avgR)).join(" ")} | groups A ${f(s.groups.A.avgR)} B ${f(s.groups.B.avgR)} | random ${f(s.baseline.randomMomentR)} other way ${f(s.baseline.otherDirectionR)} | London ${f(s.killzones.London.avgR)} NYAM ${f(s.killzones.NYAM.avgR)} NYPM ${f(s.killzones.NYPM.avgR)} | pass ${s.prop ? (s.prop.passRate * 100).toFixed(0) + "%" : "-"}${s.prop && s.prop.medianDaysToPass ? " in " + s.prop.medianDaysToPass + " days" : ""}  => ${ver.finalist ? "FINALIST" : "no"}`);
}
const text = lines.join("\n");
console.log("\n" + text);
fs.writeFileSync(path.join(__dirname, `${STUDY}.output.txt`), text + "\n");
fs.writeFileSync(path.join(__dirname, `${STUDY}.json`), JSON.stringify(results, null, 1));
fs.writeFileSync(path.join(__dirname, "..", "..", "..", "data", "lab", `${STUDY}-trades.json`), JSON.stringify(all));
H.record(STUDY, Object.fromEntries(Object.entries(results).map(([k, s]) => [k, { n: s.n, avgR: s.avgR, verdict: s.verdict, passRate: s.prop && s.prop.passRate }])));
