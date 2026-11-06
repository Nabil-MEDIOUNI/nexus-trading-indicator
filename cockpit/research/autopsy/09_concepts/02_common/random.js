// The random entry baseline of the killzone research (09_concepts/02_common/SPEC.md, section 5, item s2.6). It draws 100,000
// random 5m closes of the learning set over the 15 coins (seed 20261026, spread over the coins by their 5m candle counts in
// the set, largest remainder), finds the window of each close (the ten windows of SPEC section 1), and plays each close both
// sides: a market entry at the next 1m open, the stop one tick past the extreme of the 15 minutes before the close (the P2
// stop of touches.js, built the same way), the targets 1.2R, 1.5R, 2R, 2.5R and 3R. The play is touches.js playOne and the
// outcome touches.js resolve (imported, never written twice): with real fills a target counts on a trade through by one tick,
// with touch fills on a touch, the stop on a touch in both, a minute touching both the stop.
//
// Each coin's stream of draws is seeded with 20261026 plus the coin's place in the list of 15 (BTC 0 to JTO 14), so a coin
// run alone draws the same closes. The 1m candles are read read only from the Kraken history.
// Run (from the repo root):
//   node cockpit/research/autopsy/09_concepts/02_common/random.js learning <coin>    one coin: its draws and tallies
//   node cockpit/research/autopsy/09_concepts/02_common/random.js learning summary   after the 15 coins: the report
// Writes %LOCALAPPDATA%/nexus-trading-indicator/research/concepts/learning/random-<coin>.json (the coin's quota, drawn closes and
// tallies), then learning/random.json (per target the win rate with its standard error and the break even rate, per window,
// per side, per coin, in all, at touch and at real fills, the verdict) and 09_concepts/02_common/random.md (the report).
"use strict";
const fs = require("fs");
const path = require("path");
const { execSync } = require("child_process");
const E = require("./events.js");
const X = require("./touches.js");
const M = require("../../../../engine/market.js");

const MIN = 60000, M5 = 5 * MIN, HOUR = 60 * MIN, DAY = 24 * HOUR;
let SET = "discovery"; // the set the baseline is drawn on, given on the command line
const SEED = 20261026, DRAWS = 100000;
const TARGETS = [1.2, 1.5, 2, 2.5, 3];
const SIDES = [1, -1], SIDE_NAME = { 1: "long", "-1": "short" };
const WKEY = Object.fromEntries(E.WINDOWS.map((w) => [w.code, w.key]));

// ---- the seeded stream (mulberry32): numbers in [0, 1)
function rng(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const streamSeed = (coin) => SEED + E.COINS.indexOf(coin);

// the draws of each coin by its candle count, largest remainder (ties by the coin's name), summing to total
function allocate(counts, total) {
  const sum = Object.values(counts).reduce((a, b) => a + b, 0);
  const rows = Object.entries(counts).map(([coin, n]) => { const q = sum > 0 ? (total * n) / sum : 0; return { coin, k: Math.floor(q), rem: q - Math.floor(q) }; });
  const left = total - rows.reduce((a, r) => a + r.k, 0);
  rows.slice().sort((a, b) => b.rem - a.rem || (a.coin < b.coin ? -1 : 1)).slice(0, left).forEach((r) => { r.k++; });
  return Object.fromEntries(rows.map((r) => [r.coin, r.k]));
}

// k distinct indices of [0, n), drawn from the stream, sorted
function drawDistinct(rand, n, k) {
  if (k > n) throw new Error(`cannot draw ${k} of ${n}`);
  const s = new Set();
  while (s.size < k) s.add(Math.floor(rand() * n));
  return [...s].sort((a, b) => a - b);
}

// the window holding the 5m candle opening at t (open at or after the window's open, close at or before its close), else null.
// wins sorted by open
function windowOf(wins, t) {
  let lo = 0, hi = wins.length;
  while (lo < hi) { const m = (lo + hi) >> 1; if (wins[m].open <= t) lo = m + 1; else hi = m; }
  const w = wins[lo - 1];
  return w && t + M5 <= w.close ? w : null;
}

// the stop one tick past the extreme of the 15 minutes before the signal, as touches.js builds P2: never rounded to the tick
// grid, only the float error of the sum removed (cleanPrice, rules.md 2026-10-27 05:05, rule 1)
function stopOf(c, dir, sigAt, tick) {
  const ia = c.idx(sigAt - 15 * MIN), iz = c.idx(sigAt);
  if (iz <= ia) return NaN;
  return X.cleanPrice(X.range(dir === 1 ? c.loT : c.hiT, ia, iz) - dir * tick);
}

// one random close played both sides. o: { sigAt (ms, the 5m close), sigClose, winClose, tick }. Returns per side
// { dir, stop, yours, out: per target { why } or { why: 0, real, touch, tie, realR, touchR } }
function playClose(c, o) {
  return SIDES.map((dir) => {
    const stop = stopOf(c, dir, o.sigAt, o.tick);
    const b = Number.isNaN(stop) ? X.newBlock(9) : X.playOne(c, { dir, sigAt: o.sigAt, delay: 0, limit: NaN, stop, winClose: o.winClose, tick: o.tick, level: o.sigClose });
    const out = TARGETS.map((T) => {
      const r = X.resolve(b, dir, T);
      if (r.why) return { why: r.why };
      const touch = r.won || r.touch ? 1 : 0;
      return { why: 0, real: r.won, touch, tie: r.tie, realR: r.R, touchR: touch ? T : r.R };
    });
    return { dir, stop, yours: b.why ? 0 : b.yours, out };
  });
}

// ---- the tallies: by window code, side and target
const cell = () => ({ trades: 0, real: 0, touch: 0, ties: 0, realR: 0, touchR: 0, big: 0 });
function newTally() {
  const t = { why: {}, byWin: {} };
  for (const w of E.WINDOWS) { t.byWin[w.code] = {}; for (const d of SIDES) t.byWin[w.code][SIDE_NAME[d]] = TARGETS.map(cell); }
  t.yours = TARGETS.map(cell);
  return t;
}
function addPlay(t, w, side) {
  side.out.forEach((r, k) => {
    if (r.why) { const key = `${TARGETS[k]}|${r.why}`; t.why[key] = (t.why[key] || 0) + 1; return; }
    for (const x of side.yours ? [t.byWin[w][SIDE_NAME[side.dir]][k], t.yours[k]] : [t.byWin[w][SIDE_NAME[side.dir]][k]]) {
      x.trades++; x.real += r.real; x.touch += r.touch; x.ties += r.tie; x.realR += r.realR; x.touchR += r.touchR; x.big += !r.real && r.realR < -2 ? 1 : 0;
    }
  });
}
function sumCells(cells) {
  return TARGETS.map((_, k) => cells.reduce((a, cs) => { const x = cs[k]; a.trades += x.trades; a.real += x.real; a.touch += x.touch; a.ties += x.ties; a.realR += x.realR; a.touchR += x.touchR; a.big += x.big || 0; return a; }, cell()));
}

// ---- one coin
function counts5m(db, from, to) {
  const q = db.prepare("SELECT COUNT(*) AS n FROM agg WHERE pair=? AND tf='5m' AND t>=? AND t<=?");
  return Object.fromEntries(E.COINS.map((coin) => [coin, q.get(coin, from, to - M5).n]));
}

function meta() {
  const T = require("../../../../tools/find-setups.js");
  let commit = null, st = null;
  try { commit = execSync("git rev-parse --short HEAD", { cwd: path.join(__dirname, "..", "..", "..", ".."), stdio: ["ignore", "pipe", "ignore"] }).toString().trim(); } catch (e) { commit = null; }
  try { st = fs.statSync(T.HISTORY); } catch (e) { st = null; }
  return { commit, fingerprint: st ? { history: T.HISTORY, size: st.size, mtime: new Date(st.mtimeMs).toISOString() } : null };
}

function runCoin(coin) {
  const T = require("../../../../tools/find-setups.js");
  const { DatabaseSync } = require("node:sqlite");
  const t0 = Date.now();
  const from = Date.parse(E.SETS[SET][0] + "T00:00:00Z"), to = Date.parse(E.SETS[SET][1] + "T00:00:00Z");
  const db = new DatabaseSync(T.HISTORY, { readOnly: true });
  let counts, b5, c;
  try {
    counts = counts5m(db, from, to);
    b5 = db.prepare("SELECT t, c FROM agg WHERE pair=? AND tf='5m' AND t>=? AND t<=? ORDER BY t").all(coin, from, to - M5);
    c = X.minutesOf(db.prepare("SELECT t AS time, o AS open, h AS high, l AS low, c AS close FROM m1 WHERE pair=? AND t>=? AND t<? ORDER BY t").all(coin, from - 8 * DAY, to + 32 * DAY));
    c.silences = X.silencesFrom(db, from - 8 * DAY, to + 32 * DAY); // a play never decided across a stop of the exchange
  } finally { db.close(); }
  // the bad prints cut as touches.js cuts them (rules.md rule 9), so the baseline plays the same minutes as the touches
  const ctx = X.cleanContext({ c });
  c = ctx.c;
  if (b5.length !== counts[coin]) throw new Error(`${coin}: ${b5.length} candles against the count ${counts[coin]}`);
  const quota = allocate(counts, DRAWS)[coin], tick = X.tickOf(c, from);
  const wins = E.windowsBetween(from - 3 * DAY, to + 3 * DAY).sort((a, b) => a.open - b.open);
  const idx = drawDistinct(rng(streamSeed(coin)), b5.length, quota);
  const tally = newTally();
  let notInWindow = 0;
  const draws = [];
  for (const i of idx) {
    const bar = b5[i], sigAt = bar.t + M5, w = windowOf(wins, bar.t);
    draws.push((sigAt - X.EPOCH) / MIN);
    if (!w) { notInWindow++; continue; }
    for (const side of playClose(c, { sigAt, sigClose: bar.c, winClose: w.close, tick })) addPlay(tally, w.w, side);
  }
  const out = Object.assign({ coin, set: SET, built: new Date().toISOString(), seed: SEED, streamSeed: streamSeed(coin), candles5m: b5.length, counts, quota, tick, minutes: c.n, notInWindow, targets: TARGETS, draws, tally }, meta());
  out.runtimeSec = +((Date.now() - t0) / 1000).toFixed(1);
  const dir = path.join(E.OUT_ROOT, SET);
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(path.join(dir, `random-${coin}.json`), JSON.stringify(out));
  console.log(`${SET} ${coin}: ${quota} closes of ${b5.length}, tick ${tick}, ${notInWindow} outside a window, ${out.runtimeSec}s`);
  return out;
}

// ---- the report
const breakEven = (T) => 1 / (1 + T);
function rate(x, T) {
  const n = x.trades, p = n ? x.touch / n : NaN, q = n ? x.real / n : NaN;
  const se = (v) => (n ? Math.sqrt((v * (1 - v)) / n) : NaN);
  return { trades: n, touch: { wins: x.touch, rate: p, se: se(p), rPerTrade: n ? x.touchR / n : NaN, rAtStop: p * T - (1 - p) }, real: { wins: x.real, rate: q, se: se(q), rPerTrade: n ? x.realR / n : NaN, rAtStop: q * T - (1 - q) }, ties: x.ties, lossesPast2R: x.big || 0, touchMinusReal: p - q };
}
function lineOf(cells) {
  return TARGETS.map((T, k) => {
    const r = rate(cells[k], T), be = breakEven(T);
    return Object.assign({ target: T, breakEven: be, touchVsBreakEvenSE: (r.touch.rate - be) / r.touch.se, realVsBreakEvenSE: (r.real.rate - be) / r.real.se }, r);
  });
}

function summarize(files) {
  const coins = files.map((f) => f.coin);
  const quotaSum = files.reduce((a, f) => a + f.quota, 0), closes = files.reduce((a, f) => a + f.draws.length, 0);
  const all = [], byWin = {}, bySide = { long: [], short: [] }, byCoin = {}, why = {};
  for (const w of E.WINDOWS) byWin[w.code] = [];
  for (const f of files) {
    const coinCells = [];
    for (const w of E.WINDOWS) for (const d of SIDES) { const cs = f.tally.byWin[w.code][SIDE_NAME[d]]; all.push(cs); byWin[w.code].push(cs); bySide[SIDE_NAME[d]].push(cs); coinCells.push(cs); }
    byCoin[f.coin] = lineOf(sumCells(coinCells));
    for (const [k, v] of Object.entries(f.tally.why)) why[k] = (why[k] || 0) + v;
  }
  const inAll = lineOf(sumCells(all));
  const verdict = inAll.map((r) => ({ target: r.target, within: Math.abs(r.touchVsBreakEvenSE) <= 2 }));
  return {
    item: "s2.6", set: SET, seed: SEED, draws: DRAWS, coins, quotaSum, closes, notInWindow: files.reduce((a, f) => a + f.notInWindow, 0),
    plays: closes * SIDES.length, why, whyNames: X.WHY,
    quota: Object.fromEntries(files.map((f) => [f.coin, { quota: f.quota, candles5m: f.candles5m, tick: f.tick, streamSeed: f.streamSeed }])),
    inAll, byWindow: Object.fromEntries(E.WINDOWS.map((w) => [w.key, lineOf(sumCells(byWin[w.code]))])),
    bySide: { long: lineOf(sumCells(bySide.long)), short: lineOf(sumCells(bySide.short)) }, byCoin,
    yours: lineOf(sumCells(files.map((f) => f.tally.yours))),
    bar: "the win rate at touch fills within two standard errors of the break even rate 1 / (1 + T), every target, in all",
    verdict, pass: verdict.every((v) => v.within),
    commit: files[0] ? files[0].commit : null, fingerprint: files[0] ? files[0].fingerprint : null, runtimeSec: +files.reduce((a, f) => a + f.runtimeSec, 0).toFixed(1),
  };
}

// ---- the plain report
const pct = (v) => (Number.isNaN(v) ? "none" : (100 * v).toFixed(2) + "%");
const pts = (v) => (Number.isNaN(v) ? "none" : (100 * v).toFixed(2));
const num = (v) => v.toLocaleString("en-US");
const fx = (v, d = 2) => (Number.isNaN(v) ? "none" : v.toFixed(d));
function clock(t) {
  const hm = (ms) => new Date(ms).toISOString().slice(11, 16);
  return `${new Date(t + X.berlinOffsetHours(t) * HOUR).toISOString().slice(0, 10)} ${hm(t + X.berlinOffsetHours(t) * HOUR)} Berlin (${hm(t - M.nyOffsetHours(t) * HOUR)} New York)`;
}
// the set's random.json as the report names it: under %LOCALAPPDATA%, never the trader's own folder name
function dataPath(set) {
  const file = path.join(E.OUT_ROOT, set, "random.json"), home = process.env.LOCALAPPDATA;
  const shown = home && file.toLowerCase().startsWith(home.toLowerCase()) ? "%LOCALAPPDATA%" + file.slice(home.length) : file;
  return shown.split(path.sep).join("/");
}
function markdown(s) {
  const L = [];
  const g15 = s.inAll[1];
  L.push("# The random entry baseline", "");
  const days = E.SETS[s.set] ? `${E.SETS[s.set][0]} to ${E.SETS[s.set][1]} UTC` : "dates not known";
  L.push(`Built ${clock(Date.now())} by \`random.js\` (SPEC section 5, item s2.6), commit ${s.commit || "unknown"}, seed ${s.seed}. The data: \`${dataPath(s.set)}\`.`, "");
  L.push("## What was played", "");
  L.push(`${num(s.closes)} random 5m closes of the ${s.set} set (${days}) over the ${s.coins.length} coins, spread by each coin's 5m candle count, every close inside one of the ten windows (${s.notInWindow} outside). Each close is played long and short: a market entry at the next 1m open, the stop one tick past the extreme of the 15 minutes before the close, the targets 1.2R, 1.5R, 2R, 2.5R and 3R on the 1m candles, the same play as \`touches.js\` (its \`playOne\` and \`resolve\`). With touch fills the target counts when price touches it, with real fills when price trades through it by one tick. The stop counts on a touch, and a minute touching both is the stop. That makes ${num(s.plays)} plays. The standard error is sqrt(p (1 minus p) / n) on the plays with a result.`, "");
  L.push("## In all", "");
  L.push("| Target | Plays with a result | Break even | Touch fills | Real fills | Touch minus real (points) | Touch against break even (standard errors) | R per play, real fills, the stop at its price | R per play, real fills, the stop at its fill | Losses past 2R |");
  L.push("|---|---|---|---|---|---|---|---|---|---|");
  for (const r of s.inAll) L.push(`| ${r.target}R | ${num(r.trades)} | ${pct(r.breakEven)} | ${pct(r.touch.rate)} ± ${pts(r.touch.se)} | ${pct(r.real.rate)} ± ${pts(r.real.se)} | ${pts(r.touchMinusReal)} | ${fx(r.touchVsBreakEvenSE)} | ${fx(r.real.rAtStop, 3)} | ${fx(r.real.rPerTrade, 3)} | ${num(r.lossesPast2R)} |`);
  L.push("", `The stop fills at the worse of its price and the open of the stop minute. Losses past 2R come from a stop minute opening far past a stop a few ticks from the fill, so the R per play with the stop at its fill is pulled down by ${num(g15.lossesPast2R)} losses of ${num(g15.trades - g15.real.wins)} at 1.5R. The win rate is what this baseline measures.`, "");
  L.push("## Per window, touch fills then real fills", "");
  L.push("| Window | Plays at 1.5R | " + TARGETS.map((T) => `${T}R touch, real`).join(" | ") + " |");
  L.push("|---|---|" + TARGETS.map(() => "---").join("|") + "|");
  for (const [key, rows] of Object.entries(s.byWindow)) L.push(`| ${key} | ${num(rows[1].trades)} | ` + rows.map((r) => `${pct(r.touch.rate)}, ${pct(r.real.rate)}`).join(" | ") + " |");
  L.push("", `The break even rates: ${TARGETS.map((T) => `${T}R ${pct(breakEven(T))}`).join(", ")}. One standard error per window at 1.5R is about ${pts(Math.max(...Object.values(s.byWindow).map((r) => r[1].touch.se)))} points at most.`, "");
  L.push("## Per side and on your trades", "");
  L.push("| Plays | Plays at 1.5R | " + TARGETS.map((T) => `${T}R touch, real`).join(" | ") + " |");
  L.push("|---|---|" + TARGETS.map(() => "---").join("|") + "|");
  for (const [name, rows] of [["Long", s.bySide.long], ["Short", s.bySide.short], ["Your trades (06:00 to 24:00 Berlin, stop within 3 percent)", s.yours]]) L.push(`| ${name} | ${num(rows[1].trades)} | ` + rows.map((r) => `${pct(r.touch.rate)}, ${pct(r.real.rate)}`).join(" | ") + " |");
  L.push("");
  L.push("## Per coin at 1.5R", "");
  L.push("| Coin | Closes drawn | Plays with a result | Touch fills | Real fills |", "|---|---|---|---|---|");
  for (const coin of s.coins) { const r = s.byCoin[coin][1]; L.push(`| ${coin} | ${num(s.quota[coin].quota)} | ${num(r.trades)} | ${pct(r.touch.rate)} | ${pct(r.real.rate)} |`); }
  L.push("");
  const noResult = Object.entries(s.why).filter(([k]) => k.startsWith("1.5|")).map(([k, v]) => `${num(v)} ${s.whyNames[k.split("|")[1]] || "reason " + k.split("|")[1]}`);
  L.push(`Plays without a result at 1.5R: ${noResult.length ? noResult.join(", ") : "none"}.`, "");
  if (s.check) L.push("## The second count", "", `\`random_check.py\` works every play out again from the definition alone (numpy, none of random.js or touches.js) on the same drawn closes: ${num(s.check.compared)} counts compared (per coin, side and target the plays with a result, the real wins and the touch wins), ${num(s.check.differ)} differ, ${s.check.tickDiffer} ticks differ.`, "");
  if (s.check && s.check.finerTick.length) L.push("## The tick", "", `The tick is the smallest price step of the set's first month (touches.js \`tickOf\`). ${s.check.finerTick.map((x) => `${x.coin} trades on ${x.last} in the set's last month against its tick of ${x.tick}`).join(", ")}: on such a coin a stop sits one coarse tick past the extreme, never rounded to a grid (rules.md 2026-10-27 05:05). touches.js reads the tick and builds the stop the same way.`, "");
  L.push("## The verdict", "");
  const off = s.verdict.filter((v) => !v.within).map((v) => `${v.target}R`);
  L.push(`The bar: at touch fills the win rate sits within two standard errors of break even, every target, in all. ${s.pass ? "It holds on all five targets." : `It fails on ${off.join(", ")}.`} ${s.inAll.map((r) => `At ${r.target}R touch fills won ${pct(r.touch.rate)} against ${pct(r.breakEven)}, ${fx(r.touchVsBreakEvenSE)} standard errors.`).join(" ")}`, "");
  const over = s.coins.filter((coin) => s.byCoin[coin][1].real.rate > 0.4).length, wOver = Object.values(s.byWindow).filter((r) => r[1].real.rate > 0.4).length, left = s.why["1.5|14"] || 0;
  L.push(`What it means: random closes with this stop win more often than break even, by ${pts(s.inAll[0].touch.rate - s.inAll[0].breakEven)} points at 1.2R up to ${pts(s.inAll[4].touch.rate - s.inAll[4].breakEven)} at 3R with touch fills, in ${wOver} of ${Object.keys(s.byWindow).length} windows, on both sides and on ${over} of ${s.coins.length} coins at 1.5R with real fills. ${num(left)} plays of ${num(s.plays)} (${pct(left / s.plays)}) are left out because the next 1m open already sat past the stop, a choice this bar does not see. So break even is not the ground a cell is read against: a cell of the map is read against the random win rate at its target (rules.md, the random entry baseline, 3 points above it).`, "");
  L.push(`The deciding number for the map: at 1.5R with real fills random entries won ${pct(g15.real.rate)} ± ${pts(g15.real.se)} on ${num(g15.trades)} plays, the break even is ${pct(g15.breakEven)}. Real fills cost ${pts(g15.touchMinusReal)} points against touch fills at 1.5R.`, "");
  L.push("Read with care: the long and the short of the same close share their minutes, and closes of one coin a few minutes apart overlap, so the plays are not fully independent and the true standard error is somewhat larger than the one shown.", "");
  return L.join("\n");
}

function runSummary() {
  const dir = path.join(E.OUT_ROOT, SET);
  // a coin with no 5m candle in the set (BNB before 2025-04) has no draws and no file, any other missing file is an error
  const T = require("../../../../tools/find-setups.js"), { DatabaseSync } = require("node:sqlite");
  const from = Date.parse(E.SETS[SET][0] + "T00:00:00Z"), to = Date.parse(E.SETS[SET][1] + "T00:00:00Z");
  const db = new DatabaseSync(T.HISTORY, { readOnly: true });
  let counts;
  try { counts = counts5m(db, from, to); } finally { db.close(); }
  const files = E.COINS.filter((coin) => counts[coin] > 0).map((coin) => { const f = path.join(dir, `random-${coin}.json`); if (!fs.existsSync(f)) throw new Error(`missing ${f}`); return JSON.parse(fs.readFileSync(f, "utf8")); });
  const s = summarize(files);
  const chk = path.join(dir, "random-check.json");
  if (fs.existsSync(chk)) { const k = JSON.parse(fs.readFileSync(chk, "utf8")); s.check = { compared: k.compared, differ: k.differ, tickDiffer: k.tickDiffer, finerTick: k.perCoin.filter((r) => r.tickLast < r.tick - 1e-12).map((r) => ({ coin: r.coin, tick: r.tick, last: r.tickLast })) }; }
  if (s.quotaSum !== DRAWS || s.closes !== DRAWS) throw new Error(`the quotas sum to ${s.quotaSum}, ${s.closes} closes drawn, ${DRAWS} expected`);
  s.built = new Date().toISOString();
  fs.writeFileSync(path.join(dir, "random.json"), JSON.stringify(s, null, 1));
  fs.writeFileSync(path.join(__dirname, "random.md"), markdown(s));
  const g = s.inAll[1];
  console.log(`random baseline: ${s.closes} closes, ${s.plays} plays, 1.5R touch ${pct(g.touch.rate)} real ${pct(g.real.rate)} (break even ${pct(g.breakEven)}), pass ${s.pass}`);
  return s;
}

function main() {
  const [set, what] = process.argv.slice(2);
  if (!E.SETS[set] || !(what === "summary" || E.COINS.includes(what))) { console.error("usage: node random.js <discovery|confirmation|validation|exam> <coin|summary>"); process.exit(2); }
  SET = set;
  if (what === "summary") runSummary();
  else runCoin(what);
}

if (require.main === module) main();
module.exports = { rng, allocate, drawDistinct, windowOf, stopOf, playClose, newTally, addPlay, sumCells, summarize, markdown, lineOf, breakEven, streamSeed, SEED, DRAWS, TARGETS, SET };
