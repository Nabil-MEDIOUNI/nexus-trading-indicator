// One killzone-lab study run, shared by the study scripts in research/findings: the variants given (a strategy of
// engine/strategies.js, a trigger timeframe and the strategy's options) on the 15 coins over the fixed period, through
// engine/strategy-run.js, trades closed by engine/trade-state.js with the taker fee, one account per variant (one trade per coin,
// the 1R day stop), the two baselines, the pass rate, the bar of D35. The study script holds the DECISION RULES and registers
// itself; this module does the work and writes the output next to it.
//   runStudy({ study, script, variants: [{ key, st, trigTf, opts }], seed, title }) -> results
"use strict";
const path = require("path"), fs = require("fs");
const { DatabaseSync } = require("node:sqlite");
const H = require("./harness.js");
const B = require("../../tools/backtest.js");
const R = require("../../engine/strategy-run.js");
const S = require("../../engine/strategies.js");
const T = require("../../engine/trade-state.js");
const K = require("../../engine/conditions.js");

const MIN = 60000, MS5 = 5 * MIN;
const firstAt = (b, t) => { let lo = 0, hi = b.length; while (lo < hi) { const m = (lo + hi) >> 1; if (b[m].time < t) lo = m + 1; else hi = m; } return lo; };
function resolve(b5, tr) {
  const i = firstAt(b5, tr.knownAt);
  return T.resolveTrade({ dir: tr.side, entry: tr.entry, stop: tr.stop, target: tr.target, entryAt: tr.knownAt }, b5.slice(i, i + 45 * 288), Infinity);
}

// a limit order: filled when a 5m candle after knownAt (before validUntil) trades to the entry; the fill candle counts for the stop.
// Fees: maker 0.02% for the entry and a target exit, taker 0.05% for a stop exit. Returns { R, resolvedAt } or null (no fill, open).
const MAKER = 0.0002, TAKER = 0.0005;
function fillOrder(b5, o) {
  let i = firstAt(b5, o.knownAt), fill = -1;
  for (; i < b5.length && b5[i].time < o.validUntil; i++) if (o.side === 1 ? b5[i].low <= o.entry : b5[i].high >= o.entry) { fill = i; break; }
  if (fill < 0) return null;
  const res = T.resolveTrade({ dir: o.side, entry: o.entry, stop: o.stop, target: o.target, entryAt: b5[fill].time, gross: true }, b5.slice(fill, fill + 45 * 288), Infinity);
  if (!res) return null;
  return { rMultiple: res.rMultiple - ((MAKER + (res.exit === "target" ? MAKER : TAKER)) * o.entry) / Math.abs(o.entry - o.stop), resolvedTime: res.resolvedTime, filledAt: b5[fill].time };
}
const WINDOWS = { london: S.inLondon, nyict: S.inNyIct };

function runStudy({ study, script, variants, seed, title, conditions = true, period = H.PERIOD }) {
  H.register(study, script, { source: "kraken", period: `${new Date(period.from).toISOString().slice(0, 10)}..${new Date(period.to).toISOString().slice(0, 10)}`, variants: variants.map((v) => v.key) });
  const db = new DatabaseSync(H.HISTORY, { readOnly: true }), rnd = H.rng(seed);
  const all = [];
  for (const coin of H.COINS) {
    const t0 = Date.now(), bars = B.load(db, coin, period), run = R.createRun({ coin, bars }), b5 = bars["5m"];
    for (const v of variants) {
      const moments = run.moments(v.trigTf, period.from, period.to, v.window ? WINDOWS[v.window] : null);
      const byKz = {}; for (const t of moments) (byKz[run.stateAt(t).killzone] ||= []).push(t);
      let openUntil = 0;
      for (const t of moments) {
        if (t < openUntil) continue;
        const s = run.stateAt(t), r = S.STRATEGIES[v.st](s, Object.assign({ trigTf: v.trigTf }, v.opts || {}));
        if (r && r.order) {
          const o = r.order, res = fillOrder(b5, o);
          if (!res) continue;
          openUntil = res.resolvedTime + MS5;
          const close = s.candle(v.trigTf).close, pool = byKz[s.killzone] || moments, t2 = pool[Math.floor(rnd() * pool.length)], c2 = run.stateAt(t2).candle(v.trigTf).close, k = c2 / close;
          const shift = (x) => x * k, mirror = (x) => 2 * close - x;
          const rand = fillOrder(b5, Object.assign({}, o, { entry: shift(o.entry), stop: shift(o.stop), target: shift(o.target), knownAt: t2, validUntil: t2 + (o.validUntil - o.knownAt) }));
          const flip = fillOrder(b5, Object.assign({}, o, { side: -o.side, entry: mirror(o.entry), stop: mirror(o.stop), target: mirror(o.target) }));
          all.push({ variant: v.key, coin, side: o.side, entry: o.entry, stop: o.stop, target: o.target, plannedR: o.r, knownAt: res.filledAt, resolvedAt: res.resolvedTime, R: res.rMultiple, killzone: o.killzone, window: H.windowOf(t), group: H.groupOf(coin), randR: rand ? rand.rMultiple : null, flipR: flip ? flip.rMultiple : null, why: o.why, cond: conditions ? K.evaluate(s, o) : undefined });
          continue;
        }
        if (!r || !r.candidate) continue;
        const c = r.candidate, res = resolve(b5, c);
        if (!res) continue;
        openUntil = res.resolvedTime + MS5;
        const pool = byKz[c.killzone], t2 = pool[Math.floor(rnd() * pool.length)], e2 = run.stateAt(t2).candle(v.trigTf).close, k = e2 / c.entry;
        const rand = resolve(b5, { side: c.side, entry: e2, stop: c.stop * k, target: c.target * k, knownAt: t2 });
        const flip = resolve(b5, { side: -c.side, entry: c.entry, stop: 2 * c.entry - c.stop, target: 2 * c.entry - c.target, knownAt: t });
        all.push({ variant: v.key, coin, side: c.side, entry: c.entry, stop: c.stop, target: c.target, plannedR: c.r, knownAt: t, resolvedAt: res.resolvedTime, R: res.rMultiple, killzone: c.killzone, window: H.windowOf(t), group: H.groupOf(coin), randR: rand ? rand.rMultiple : null, flipR: flip ? flip.rMultiple : null, why: c.why, cond: conditions ? K.evaluate(s, c) : undefined });
      }
    }
    console.log(`${coin}: ${((Date.now() - t0) / 1000).toFixed(0)} s`);
  }
  const f = (x, d = 2) => (x === null || x === undefined ? "  -  " : (x >= 0 ? "+" : "") + x.toFixed(d));
  const lines = [`${title} Kraken 15 coins, ${new Date(period.from).toISOString().slice(0, 10)} to ${new Date(period.to).toISOString().slice(0, 10)}. Average R after fees (taker 0.05% a side; limit orders maker 0.02%, a stop exit taker).`, ""], results = {};
  for (const v of variants) {
    const acc = B.account(all.filter((t) => t.variant === v.key)), s = B.summary(acc, rnd), ver = B.verdict(s);
    const fee = acc.map((t) => ((v.window ? 0.0004 : 0.001) * t.entry) / Math.abs(t.entry - t.stop)), stopPct = acc.map((t) => (Math.abs(t.entry - t.stop) / t.entry) * 100).sort((a, b) => a - b);
    results[v.key] = Object.assign(s, { verdict: ver, feeR: B.avg(fee), grossR: B.avg(acc.map((t, i) => t.R + fee[i])), medianStopPct: stopPct.length ? stopPct[stopPct.length >> 1] : null });
    const x = results[v.key];
    lines.push(`${v.key.padEnd(16)} n ${String(s.n).padStart(5)}  win ${((s.winRate || 0) * 100).toFixed(0)}%  avg ${f(s.avgR)}R (before fees ${f(x.grossR)}, fee ${f(x.feeR)}, median stop ${x.medianStopPct ? x.medianStopPct.toFixed(2) : "-"}%)  total ${f(s.totalR, 0)}R  maxDD ${f(s.maxDrawdownR, 0)}R  streak ${s.longestLosingStreak} | years ${s.windows.map((w) => f(w.avgR)).join(" ")} | groups A ${f(s.groups.A.avgR)} B ${f(s.groups.B.avgR)} | random ${f(s.baseline.randomMomentR)} other way ${f(s.baseline.otherDirectionR)} | London ${f(s.killzones.London.avgR)} NYAM ${f(s.killzones.NYAM.avgR)} NYPM ${f(s.killzones.NYPM.avgR)} | pass ${s.prop ? (s.prop.passRate * 100).toFixed(0) + "%" : "-"}${s.prop && s.prop.medianDaysToPass ? " in " + s.prop.medianDaysToPass + " days" : ""}  => ${ver.finalist ? "FINALIST" : "no"}`);
  }
  const text = lines.join("\n"), dir = path.dirname(script);
  console.log("\n" + text);
  fs.writeFileSync(path.join(dir, `${study}.output.txt`), text + "\n");
  fs.writeFileSync(path.join(dir, `${study}.json`), JSON.stringify(results, null, 1));
  const data = path.join(__dirname, "..", "..", "data", "lab");
  fs.mkdirSync(data, { recursive: true });
  fs.writeFileSync(path.join(data, `${study}-trades.json`), JSON.stringify(all));
  H.record(study, Object.fromEntries(Object.entries(results).map(([k, s]) => [k, { n: s.n, avgR: s.avgR, grossR: s.grossR, verdict: s.verdict, passRate: s.prop && s.prop.passRate }])));
  return { results, trades: all };
}

module.exports = { runStudy };
