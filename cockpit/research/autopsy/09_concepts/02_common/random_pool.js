// The matched random pool of the killzone research (docs/research/rules.md, 2026-10-31 18:00 Berlin, the method of the search,
// part 2). Per set and coin: 200,000 random 5m closes (seed 20261031 plus the coin's place in events.js COINS, drawn distinct over
// the coin's 5m candles of the set, every candle when the coin has fewer), each played long and short as a market at the next
// 1m open. The stop sits a multiple of the coin's 15 minute range at the signal (the high minus the low of the 15 one minute
// candles before the signal, on the cut minutes) from the fill price on the protective side: 0.35, 0.75, 1.5, 3, 6 and 12 times
// the range, the middles of the stop bins (up to 0.5, 0.5 to 1, 1 to 2, 2 to 4, 4 to 8, over 8 times the range). Each stop is
// one touches.js playOne block, read by touches.js resolve at 1.2, 1.5, 2, 2.5, 3, 4 and 5R (never written twice: the strict
// player, the silences as holes, the bad prints cut as touches.js cuts them).
//
// One row per close, side and stop bin, Float32, the columns in COLS:
//   sig       the signal minute (the 5m close), minutes since 2017-01-01 UTC
//   day       the trading day of the close, days since 2017-01-01: the window's day of events.js windowsBetween (the New York
//             date, a close from 20:00 New York on counted to the next date, as the Asia window runs into it), the same day
//             column the touch and liquidity turn tables hold
//   year      the UTC year of the signal minute
//   w         the window code of the close (events.js WINDOWS), 0 when the close lies in no window
//   side      1 long, -1 short
//   bin       the stop bin, 0 to 5 (MULTS gives the multiple played)
//   range15T  the 15 minute range in ticks
//   yours     1 when the block says the trader's hours and the stop within 3 percent of the fill
//   p2Bin     the bin of the P2 stop of the same close and side (random.js stopOf, one tick past the extreme of the 15 minutes)
//   won_<T>, R_<T>, why_<T>   per target: 1 won, 0 lost, NaN no trade or unknown, the R, and the reason (touches.js WHY, 0 a trade)
//
// Run (from the repo root):
//   node --max-old-space-size=8192 cockpit/research/autopsy/09_concepts/02_common/random_pool.js <set> <coin>
//   node cockpit/research/autopsy/09_concepts/02_common/random_pool.js <set> summary
// Writes <OUT_ROOT>/<set>/randpool-<coin>.f32 and randpool-<coin>.json, then <OUT_ROOT>/<set>/randpool.json (the strata and
// the check of part 2 point 4 against random.js). The history is opened read only.
"use strict";
const fs = require("fs");
const path = require("path");
const crypto = require("crypto");
const { execSync } = require("child_process");
const E = require("./events.js");
const X = require("./touches.js");
const R = require("./random.js");
const M = require("../../../../engine/market.js");

const MIN = 60000, M5 = 5 * MIN, HOUR = 60 * MIN, DAY = 24 * HOUR;
const SEED = 20261031, DRAWS = 200000;
const MULTS = [0.35, 0.75, 1.5, 3, 6, 12];
const EDGES = [0.5, 1, 2, 4, 8]; // the upper edge of each bin but the last, in multiples of the 15 minute range
const TARGETS = [1.2, 1.5, 2, 2.5, 3, 4, 5];
const SIDES = [1, -1];
const tname = (T) => String(T).replace(".", "_");
const FACTS = ["sig", "day", "year", "w", "side", "bin", "range15T", "yours", "p2Bin"];
const COLS = FACTS.slice();
for (const T of TARGETS) COLS.push(`won_${tname(T)}`, `R_${tname(T)}`, `why_${tname(T)}`);
const CI = Object.fromEntries(COLS.map((c, i) => [c, i]));
const NC = COLS.length;
const streamSeed = (coin) => SEED + E.COINS.indexOf(coin);

// the stop bin of a stop distance (a price difference, positive) against the 15 minute range at the signal: 0 up to 0.5 times
// the range, 1 over 0.5 up to 1, 2 up to 2, 3 up to 4, 4 up to 8, 5 over 8. NaN for no distance or no range.
function binOf(stopDistance, range15) {
  const x = stopDistance / range15;
  if (!(x > 0) || !Number.isFinite(x)) return NaN;
  let k = 0;
  while (k < EDGES.length && x > EDGES[k]) k++;
  return k;
}

// the high minus the low of the 1m candles in the 15 minutes before sigAt, NaN when there is none
function range15Of(c, sigAt) {
  const ia = c.idx(sigAt - 15 * MIN), iz = c.idx(sigAt);
  if (iz <= ia) return NaN;
  return X.cleanPrice(X.range(c.hiT, ia, iz) - X.range(c.loT, ia, iz));
}

// the trading day of a 5m candle opening at t, days since 2017-01-01: the New York date, from 20:00 New York the next one
function dayOf(t) {
  const ny = t - M.nyOffsetHours(t) * HOUR;
  let d = Math.floor(ny / DAY);
  if ((ny - d * DAY) / MIN >= 1200) d++;
  return d - X.EPOCH / DAY;
}

// one random close played both sides at every stop. o: { sigAt (ms, the 5m close), sigClose, winClose, tick }. Returns per
// side { dir, range15, p2Bin, plays: per stop bin { bin, stop, b (the block), out (resolve per target) } }
function playPool(c, o) {
  const rg = range15Of(c, o.sigAt), i = c.idx(o.sigAt), fill = i < c.n ? c.open[i] : NaN;
  return SIDES.map((dir) => {
    const p2Bin = binOf(dir * (fill - R.stopOf(c, dir, o.sigAt, o.tick)), rg);
    const plays = MULTS.map((m, bin) => {
      const stop = Number.isFinite(fill) ? X.cleanPrice(fill - dir * m * rg) : NaN;
      const b = Number.isNaN(rg) ? X.newBlock(9) : X.playOne(c, { dir, sigAt: o.sigAt, delay: 0, limit: NaN, stop, winClose: o.winClose, tick: o.tick, level: o.sigClose });
      return { bin, stop, b, out: TARGETS.map((T) => X.resolve(b, dir, T)) };
    });
    return { dir, range15: rg, p2Bin, plays };
  });
}

// the table of the drawn closes. b5: [{ t (open ms), c (close) }], idx: the drawn indices, wins: windowsBetween sorted by open.
// Returns { data (Float32Array), n, why (per target name, per reason, a count), notInWindow }
function buildTable(c, b5, idx, wins, tick) {
  const per = SIDES.length * MULTS.length, data = new Float32Array(idx.length * per * NC);
  const why = Object.fromEntries(TARGETS.map((T) => [tname(T), {}]));
  let r = 0, notInWindow = 0;
  for (const i of idx) {
    const bar = b5[i], sigAt = bar.t + M5, w = R.windowOf(wins, bar.t);
    if (!w) notInWindow++;
    const day = w ? (Date.parse(w.day + "T00:00:00Z") - X.EPOCH) / DAY : dayOf(bar.t);
    const year = new Date(sigAt).getUTCFullYear();
    for (const side of playPool(c, { sigAt, sigClose: bar.c, winClose: w ? w.close : sigAt + DAY, tick })) {
      for (const p of side.plays) {
        const o = r * NC;
        data[o + CI.sig] = (sigAt - X.EPOCH) / MIN; data[o + CI.day] = day; data[o + CI.year] = year; data[o + CI.w] = w ? w.w : 0;
        data[o + CI.side] = side.dir; data[o + CI.bin] = p.bin; data[o + CI.range15T] = side.range15 / tick;
        data[o + CI.yours] = p.b.why ? 0 : p.b.yours; data[o + CI.p2Bin] = side.p2Bin;
        p.out.forEach((x, k) => {
          const n = tname(TARGETS[k]);
          data[o + CI[`won_${n}`]] = x.why ? NaN : x.won;
          data[o + CI[`R_${n}`]] = x.why ? NaN : x.R;
          data[o + CI[`why_${n}`]] = x.why || 0;
          why[n][x.why || 0] = (why[n][x.why || 0] || 0) + 1;
        });
        r++;
      }
    }
  }
  return { data, n: r, why, notInWindow };
}

// ---- the summary: per stratum (coin, year, window, side, stop bin, target) the trades with a result, the wins, the R summed,
// the unknown (an exchange silence or no decision in 30 days) and the no trade
const STRATA_COLS = ["coin", "year", "w", "side", "bin", "target", "trades", "wins", "rate", "rPerTrade", "unknown", "noTrade"];
function addStrata(map, coin, data, n) {
  for (let r = 0; r < n; r++) {
    const o = r * NC, head = `${coin}|${data[o + CI.year]}|${data[o + CI.w]}|${data[o + CI.side]}|${data[o + CI.bin]}`;
    TARGETS.forEach((T) => {
      const key = `${head}|${T}`, nm = tname(T), won = data[o + CI[`won_${nm}`]], why = data[o + CI[`why_${nm}`]];
      let s = map.get(key);
      if (!s) { s = { trades: 0, wins: 0, R: 0, unknown: 0, noTrade: 0 }; map.set(key, s); }
      if (!Number.isNaN(won)) { s.trades++; s.wins += won; s.R += data[o + CI[`R_${nm}`]]; }
      else if (why === 12 || why === 15) s.unknown++;
      else s.noTrade++;
    });
  }
}
function strataRows(map) {
  return [...map.entries()].map(([key, s]) => {
    const [coin, year, w, side, bin, T] = key.split("|");
    return [coin, +year, +w, +side, +bin, +T, s.trades, s.wins, s.trades ? s.wins / s.trades : null, s.trades ? s.R / s.trades : null, s.unknown, s.noTrade];
  }).sort((a, b) => (a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : 0) || a[1] - b[1] || a[2] - b[2] || a[3] - b[3] || a[4] - b[4] || a[5] - b[5]);
}

// part 2 point 4: per window at 1.5R the pool's plays whose stop bin is the bin of their own P2 stop, against random.js's
// tallies (real fills) of the same window, long and short together
function p2Check(coin, data, n, rnd) {
  const nm = tname(1.5), pool = {};
  for (const W of E.WINDOWS) pool[W.code] = { trades: 0, wins: 0 };
  for (let r = 0; r < n; r++) {
    const o = r * NC, w = data[o + CI.w], won = data[o + CI[`won_${nm}`]];
    if (!w || Number.isNaN(won) || data[o + CI.bin] !== data[o + CI.p2Bin]) continue;
    pool[w].trades++; pool[w].wins += won;
  }
  const k = R.TARGETS.indexOf(1.5), se = (p, m) => Math.sqrt((p * (1 - p)) / m);
  const rows = E.WINDOWS.map((W) => {
    const a = pool[W.code], t = rnd.tally.byWin[W.code], rt = t.long[k].trades + t.short[k].trades, rw = t.long[k].real + t.short[k].real;
    const pr = a.trades ? a.wins / a.trades : NaN, rr = rt ? rw / rt : NaN;
    return { window: W.key, poolTrades: a.trades, poolRate: pr, poolSE: se(pr, a.trades), randomTrades: rt, randomRate: rr, randomSE: se(rr, rt), diffPoints: 100 * (pr - rr), within1: Math.abs(pr - rr) <= 0.01 };
  });
  const pt = rows.reduce((s, x) => s + x.poolTrades, 0), pw = rows.reduce((s, x) => s + x.poolRate * x.poolTrades, 0);
  const rt = rows.reduce((s, x) => s + x.randomTrades, 0), rw = rows.reduce((s, x) => s + x.randomRate * x.randomTrades, 0);
  return { coin, randomSeed: rnd.seed, randomCommit: rnd.commit, randomSet: rnd.set, perWindow: rows, inAll: { poolTrades: pt, poolRate: pw / pt, randomTrades: rt, randomRate: rw / rt, diffPoints: 100 * (pw / pt - rw / rt) }, allWithin1: rows.every((x) => x.within1) };
}

// tables: [{ coin, data, n }], randoms: { coin: random-<coin>.json } (may be empty)
function summarize(tables, randoms = {}) {
  const map = new Map();
  for (const t of tables) addStrata(map, t.coin, t.data, t.n);
  const checks = tables.filter((t) => randoms[t.coin]).map((t) => p2Check(t.coin, t.data, t.n, randoms[t.coin]));
  return { coins: tables.map((t) => t.coin), plays: tables.reduce((a, t) => a + t.n, 0), targets: TARGETS, mults: MULTS, binEdges: EDGES, strataCols: STRATA_COLS, strata: strataRows(map), check: checks };
}

// ---- one coin
function meta() {
  const T = require("../../../../tools/find-setups.js");
  let commit = null, st = null;
  try { commit = execSync("git rev-parse --short HEAD", { cwd: path.join(__dirname, "..", "..", "..", ".."), stdio: ["ignore", "pipe", "ignore"] }).toString().trim(); } catch (e) { commit = null; }
  try { st = fs.statSync(T.HISTORY); } catch (e) { st = null; }
  return { commit, fingerprint: st ? { history: T.HISTORY, size: st.size, mtime: new Date(st.mtimeMs).toISOString() } : null };
}

function runCoin(set, coin) {
  const T = require("../../../../tools/find-setups.js");
  const { DatabaseSync } = require("node:sqlite");
  const t0 = Date.now();
  const from = Date.parse(E.SETS[set][0] + "T00:00:00Z"), to = Date.parse(E.SETS[set][1] + "T00:00:00Z");
  const db = new DatabaseSync(T.HISTORY, { readOnly: true });
  let b5, c;
  try {
    b5 = db.prepare("SELECT t, c FROM agg WHERE pair=? AND tf='5m' AND t>=? AND t<=? ORDER BY t").all(coin, from, to - M5);
    c = X.minutesOf(db.prepare("SELECT t AS time, o AS open, h AS high, l AS low, c AS close FROM m1 WHERE pair=? AND t>=? AND t<? ORDER BY t").all(coin, from - 8 * DAY, to + 32 * DAY));
    c.silences = X.silencesFrom(db, from - 8 * DAY, to + 32 * DAY);
  } finally { db.close(); }
  const ctx = X.cleanContext({ c });
  c = ctx.c;
  const tick = X.tickOf(c, from), quota = Math.min(DRAWS, b5.length);
  const wins = E.windowsBetween(from - 3 * DAY, to + 3 * DAY).sort((a, b) => a.open - b.open);
  const idx = R.drawDistinct(R.rng(streamSeed(coin)), b5.length, quota);
  const tab = buildTable(c, b5, idx, wins, tick);
  const dir = path.join(E.OUT_ROOT, set);
  fs.mkdirSync(dir, { recursive: true });
  const buf = Buffer.from(tab.data.buffer, tab.data.byteOffset, tab.data.byteLength);
  fs.writeFileSync(path.join(dir, `randpool-${coin}.f32`), buf);
  const out = Object.assign({ coin, set, built: new Date().toISOString(), seed: SEED, streamSeed: streamSeed(coin), draws: quota, candles5m: b5.length, tick, minutes: c.n, badPrints: ctx.badPrints, notInWindow: tab.notInWindow,
    rows: tab.n, cols: COLS, mults: MULTS, binEdges: EDGES, targets: TARGETS, why: tab.why, whyNames: X.WHY, f32Sha256: crypto.createHash("sha256").update(buf).digest("hex"), bytes: buf.length }, meta());
  out.runtimeSec = +((Date.now() - t0) / 1000).toFixed(1);
  fs.writeFileSync(path.join(dir, `randpool-${coin}.json`), JSON.stringify(out, null, 1));
  console.log(`${set} ${coin}: ${quota} closes of ${b5.length}, ${tab.n} rows, ${(buf.length / 1e6).toFixed(1)} MB, ${out.runtimeSec}s`);
  return out;
}

function readTable(dir, coin) {
  const j = JSON.parse(fs.readFileSync(path.join(dir, `randpool-${coin}.json`), "utf8"));
  if (j.cols.join() !== COLS.join()) throw new Error(`${coin}: the columns differ`);
  const buf = fs.readFileSync(path.join(dir, `randpool-${coin}.f32`));
  return { coin, n: j.rows, data: new Float32Array(buf.buffer, buf.byteOffset, buf.byteLength / 4), meta: j };
}

function runSummary(set) {
  const dir = path.join(E.OUT_ROOT, set), t0 = Date.now();
  const have = E.COINS.filter((coin) => fs.existsSync(path.join(dir, `randpool-${coin}.json`)));
  const tables = [], randoms = {};
  for (const coin of have) {
    tables.push(readTable(dir, coin));
    const f = path.join(dir, `random-${coin}.json`);
    if (fs.existsSync(f)) { const j = JSON.parse(fs.readFileSync(f, "utf8")); if (j.set === set) randoms[coin] = j; }
  }
  const s = Object.assign({ set, built: new Date().toISOString(), seed: SEED, missing: E.COINS.filter((coin) => !have.includes(coin)) }, summarize(tables, randoms), meta());
  s.runtimeSec = +((Date.now() - t0) / 1000).toFixed(1);
  fs.writeFileSync(path.join(dir, "randpool.json"), JSON.stringify(s));
  console.log(`randpool summary ${set}: ${s.coins.length} coins, ${s.plays} rows, ${s.strata.length} strata, missing ${s.missing.join(" ") || "none"}`);
  for (const k of s.check) {
    console.log(`${k.coin} P2 bin at 1.5R, pool against random.js (points): ` + k.perWindow.map((x) => `${x.window} ${x.diffPoints.toFixed(2)}`).join(", ") + `, in all ${k.inAll.diffPoints.toFixed(2)}`);
  }
  return s;
}

function main() {
  const [set, what] = process.argv.slice(2);
  if (!E.SETS[set] || !(what === "summary" || E.COINS.includes(what))) { console.error("usage: node random_pool.js <discovery|confirmation|validation|exam|learning> <coin|summary>"); process.exit(2); }
  if (what === "summary") runSummary(set);
  else runCoin(set, what);
}

if (require.main === module) main();
module.exports = { binOf, range15Of, dayOf, playPool, buildTable, summarize, addStrata, strataRows, p2Check, readTable, streamSeed, COLS, CI, NC, FACTS, MULTS, EDGES, TARGETS, SEED, DRAWS, STRATA_COLS };
