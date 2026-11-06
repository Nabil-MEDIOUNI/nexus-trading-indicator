// Why random wins about 42 percent at 1.5R and not 40 (FULL_RUN_PROMPT.md section 6, phase 2, task 2.4). The random entries of
// random.js (a random 5m close, a market fill at the next 1m open, the stop one tick past the extreme of the 15 minutes before
// the close, the 1.5R target a tick through, played by touches.js playOne and resolve: never written twice) on three series of
// 1m candles of one coin and set:
//   walk      a simulated random walk with the coin's own minute volatility and tick, no drift, no gaps: a fair game, where a
//             target 1.5 times the stop away is reached first 1 / 2.5 = 40 percent of the time, minus what the strict fills cost
//             The walk has no exchange silences: its minutes are made, none is missing
//   shuffled  the coin's real minutes in a random order: each minute keeps its own move from the previous close and its own
//             shape (open, high, low, close), the order between minutes is gone. The minute times stay, so the real series'
//             silences (touches.js silencesFrom, 15 minutes of BTC or 3 of BTC and ETH both) are its silences too
//   wickless  the shuffled minutes with each high and low at the larger and the smaller of the open and the close (the same
//             shuffle, the same silences): what the wicks give the stop
//   real      the coin's minutes as they are
// Equal to 40 on the walk and on the shuffled minutes, and about 42 on the real ones, means the 2 points are the market's order
// between minutes. More than 40 on the walk or the shuffle is a bug in the play.
// On the real series also the stop overshoot (finding F3, rules.md 2026-10-31 22:00 point 5): of the random trades lost at the
// stop at 1.5R, how far the stop minute went past the stop in R (the median and the 90th percentile), and the R per trade with
// the stop filled at the stop, at the builder's fill (the worse of the stop and the stop minute's open) and at the stop
// minute's extreme (the worst a stop order could fill).
// Run: node --max-old-space-size=8192 cockpit/research/autopsy/09_concepts/02_common/random_null.js <set> <coin> [draws]
// Writes builds/<NEXUS_BUILD>/research/concepts/<set>/random-null-<coin>.json (through data-home).
"use strict";
const fs = require("fs");
const path = require("path");
const E = require("./events.js");
const X = require("./touches.js");
const R = require("./random.js");

const MIN = 60000, M5 = 5 * MIN, DAY = 1440 * MIN;

// a seeded normal (Box Muller on random.js's stream)
function normal(rand) {
  let u = 0;
  while (u === 0) u = rand();
  return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * rand());
}
const snap = (p, tick) => Math.round(p / tick) * tick;

// a random walk of n minutes from `start` at price p0: each minute is `steps` normal steps of sd sigma (in price), the open
// the previous close, prices on the tick grid
function walk(rand, n, start, p0, sigma, tick, steps = 30) {
  const rows = new Array(n);
  let p = p0;
  const sd = sigma / Math.sqrt(steps);
  for (let i = 0; i < n; i++) {
    const o = p;
    let h = p, l = p;
    for (let k = 0; k < steps; k++) { p += sd * normal(rand); if (p > h) h = p; if (p < l) l = p; }
    rows[i] = { time: start + i * MIN, open: snap(o, tick), high: snap(h, tick), low: snap(l, tick), close: snap(p, tick) };
  }
  return rows;
}

// the real minutes in a random order: each minute as ratios to the previous close, laid end to end from the first price.
// Minute times stay in place, so the windows and the 5m closes fall where they fell
function shuffled(rand, rows, tick) {
  const n = rows.length, moves = new Array(n - 1);
  for (let i = 1; i < n; i++) {
    const pc = rows[i - 1].close, r = rows[i];
    moves[i - 1] = [r.open / pc, r.high / pc, r.low / pc, r.close / pc];
  }
  for (let i = moves.length - 1; i > 0; i--) { const j = Math.floor(rand() * (i + 1)); const t = moves[i]; moves[i] = moves[j]; moves[j] = t; }
  const out = [Object.assign({}, rows[0])];
  let pc = rows[0].close;
  for (let i = 1; i < n; i++) {
    const [o, h, l, c] = moves[i - 1];
    out.push({ time: rows[i].time, open: snap(pc * o, tick), high: snap(pc * h, tick), low: snap(pc * l, tick), close: snap(pc * c, tick) });
    pc = pc * c;
  }
  out.silences = rows.silences || []; // the times stay, so do the exchange's silences
  return out;
}

// the minutes without wicks: the high and the low at the larger and the smaller of the open and the close, the silences kept
function wickless(rows) {
  const out = rows.map((r) => Object.assign({}, r, { high: Math.max(r.open, r.close), low: Math.min(r.open, r.close) }));
  out.silences = rows.silences || [];
  return out;
}

// one trade lost at the stop: how far the stop minute went past the stop and the R filled at that minute's extreme. c the
// minutes, b the played block (touches.js playOne), dir the side, stop the stop price, level the price fillT counts from
function stopExcess(c, b, dir, stop, level, tick) {
  const i = c.idx(X.EPOCH + b.stopAt * MIN), fill = level + b.fillT * tick, risk = dir * (fill - stop);
  const ext = dir === 1 ? c.low[i] : c.high[i];
  return { over: (dir * (stop - ext)) / risk, rExtreme: (dir * (ext - fill)) / risk };
}

// the random closes of rateOf (the same draws), the stop overshoot of the trades lost at 1.5R and the R per trade three ways
function overshootOf(rows, tick, rand, draws) {
  const c = X.minutesOf(rows);
  c.silences = rows.silences || [];
  let trades = 0, won = 0, losses = 0, rAtStop = 0, rBuilder = 0, rAtExtreme = 0;
  const over = [], first = rows[0].time + 20 * MIN, last = rows[rows.length - 1].time - 2 * DAY, slots = Math.floor((last - first) / M5);
  for (let k = 0; k < draws; k++) {
    const sigAt = first - (first % M5) + Math.floor(rand() * slots) * M5, i = c.idx(sigAt - MIN);
    if (i <= 0 || i >= c.n) continue;
    const level = c.close[i];
    for (const dir of [1, -1]) {
      const stop = R.stopOf(c, dir, sigAt, tick);
      if (Number.isNaN(stop)) continue;
      const b = X.playOne(c, { dir, sigAt, delay: 0, limit: NaN, stop, winClose: sigAt + 3600000, tick, level });
      const r = X.resolve(b, dir, 1.5);
      if (r.why) continue;
      trades++; rBuilder += r.R;
      if (r.won) { won++; rAtStop += r.R; rAtExtreme += r.R; continue; }
      const x = stopExcess(c, b, dir, stop, level, tick);
      losses++; rAtStop -= 1; rAtExtreme += x.rExtreme; over.push(x.over);
    }
  }
  over.sort((a, b) => a - b);
  const q = (p) => (over.length ? over[Math.floor(p * (over.length - 1))] : NaN);
  return { trades, won, losses, overshootMedianR: q(0.5), overshootP90R: q(0.9),
    rPerTradeStopAtStop: trades ? rAtStop / trades : NaN, rPerTradeBuilderFill: trades ? rBuilder / trades : NaN, rPerTradeStopAtExtreme: trades ? rAtExtreme / trades : NaN };
}

// the random closes of a series played both sides: the share won at 1.5R with real fills, its standard error and the trades
function rateOf(rows, tick, rand, draws) {
  const c = X.minutesOf(rows);
  c.silences = rows.silences || [];
  let trades = 0, won = 0;
  const first = rows[0].time + 20 * MIN, last = rows[rows.length - 1].time - 2 * DAY;
  const slots = Math.floor((last - first) / M5);
  for (let k = 0; k < draws; k++) {
    const sigAt = first - (first % M5) + Math.floor(rand() * slots) * M5;
    const i = c.idx(sigAt - MIN);
    if (i <= 0 || i >= c.n) continue;
    for (const side of R.playClose(c, { sigAt, sigClose: c.close[i], winClose: sigAt + 3600000, tick })) {
      const r = side.out[R.TARGETS.indexOf(1.5)];
      if (r.why) continue;
      trades++;
      won += r.real;
    }
  }
  const p = trades ? won / trades : NaN;
  return { trades, won, rate: p, se: trades ? Math.sqrt((p * (1 - p)) / trades) : NaN };
}

// the coin's minute volatility in price: the standard deviation of close to close moves
function sigmaOf(rows) {
  let s = 0, s2 = 0, n = 0;
  for (let i = 1; i < rows.length; i++) { const d = rows[i].close - rows[i - 1].close; s += d; s2 += d * d; n++; }
  return Math.sqrt(s2 / n - (s / n) ** 2);
}

function run(set, coin, draws) {
  const T = require("../../../../tools/find-setups.js");
  const { DatabaseSync } = require("node:sqlite");
  const from = Date.parse(E.SETS[set][0] + "T00:00:00Z"), to = Date.parse(E.SETS[set][1] + "T00:00:00Z");
  const db = new DatabaseSync(T.HISTORY, { readOnly: true });
  let rows, silences;
  try {
    rows = db.prepare("SELECT t AS time, o AS open, h AS high, l AS low, c AS close FROM m1 WHERE pair=? AND t>=? AND t<? ORDER BY t").all(coin, from, to);
    silences = X.silencesFrom(db, from, to);
  } finally { db.close(); }
  let c = X.minutesOf(rows);
  c.silences = silences;
  c = X.cleanContext({ c }).c; // the bad prints cut as touches.js cuts them
  const clean = Array.from({ length: c.n }, (_, i) => ({ time: c.time[i], open: c.open[i], high: c.high[i], low: c.low[i], close: c.close[i] }));
  clean.silences = silences;
  const tick = X.tickOf(c, from), sigma = sigmaOf(clean);
  const out = { set, coin, draws, tick, sigma, minutes: clean.length, seed: R.SEED };
  out.silences = { count: silences.length, note: "the real, shuffled and wickless series read these silences, the walk has none" };
  out.real = rateOf(clean, tick, R.rng(R.SEED + 1), draws);
  out.overshoot = overshootOf(clean, tick, R.rng(R.SEED + 1), draws);
  const sh = shuffled(R.rng(R.SEED + 2), clean, tick);
  out.shuffled = rateOf(sh, tick, R.rng(R.SEED + 1), draws);
  out.wickless = rateOf(wickless(sh), tick, R.rng(R.SEED + 1), draws);
  const w = walk(R.rng(R.SEED + 3), Math.min(clean.length, 400000), from, clean[0].close, sigma, tick);
  out.walk = rateOf(w, tick, R.rng(R.SEED + 1), draws);
  return out;
}

function main() {
  const [set, coin, n] = process.argv.slice(2);
  if (!E.SETS[set] || !E.COINS.includes(coin)) { console.error("usage: node random_null.js <set> <coin> [draws]"); process.exit(2); }
  const t0 = Date.now(), out = run(set, coin, +(n || 20000));
  out.runtimeSec = Math.round((Date.now() - t0) / 1000);
  const dir = path.join(E.OUT_ROOT, set);
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(path.join(dir, `random-null-${coin}.json`), JSON.stringify(out, null, 1));
  const f = (x) => `${(100 * x.rate).toFixed(2)} +- ${(100 * x.se).toFixed(2)} (${x.trades})`;
  const o = out.overshoot, x = (v) => v.toFixed(3);
  console.log(`${set} ${coin} at 1.5R: real ${f(out.real)}, shuffled ${f(out.shuffled)}, wickless ${f(out.wickless)}, walk ${f(out.walk)}, ${out.runtimeSec}s`);
  console.log(`${set} ${coin} stop overshoot in R: median ${x(o.overshootMedianR)}, p90 ${x(o.overshootP90R)}. R per trade: stop at the stop ${x(o.rPerTradeStopAtStop)}, builder's fill ${x(o.rPerTradeBuilderFill)}, at the stop minute's extreme ${x(o.rPerTradeStopAtExtreme)}`);
}

if (require.main === module) main();
module.exports = { walk, shuffled, wickless, rateOf, overshootOf, stopExcess, sigmaOf, normal };
