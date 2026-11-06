// The chart reading of the liquidity turn at its CHoCH close (rules.md 2026-11-04 00:45, one factor, point 3). For one set,
// one coin and one part of the liquidity turn (lturn.js: LT, LTX, LTA, LTAX, LTH, LTHX) it writes one row per row of that
// part's table, the 28 factors of program 5.5 read by reading.js's own functions (readAt) at the row's CHoCH close (tChoch, the
// signal of the first trade, which the second trade keeps, as ideas.js does). Every value is known at that minute: a candle,
// a touch or a level after it changes nothing. A row with no CHoCH (rowWhy not 0) is all unknown (NaN).
//
// How a row of the liquidity turn is read as a touch of reading.js at the minute T of its CHoCH close:
//   the touch   the take's own touch event (the same minute, side and nearest price, for AnyH and AnyL the level taken last by
//               the CHoCH close, the one the row holds), read at T. It is left out of the day's and the window's earlier
//               touches (the last take, the whipsaws, the levels on the way, the window before), since it is this take. A
//               chart level of LTA or LTH has no touch event: no box (F08, F25) and no age (F16), unknown
//   the window  the window of the ten holding T and its Nexus day (the window, the minute into it, the opening range, the
//               window before), as a touch at T is read
//   the stop    the typical stop (the reach of "between the level and the target") of that window read at T (rTypOf)
//   the signal  T for both sides: srReachedSig_cont and srReachedSig_rev read the S/R channels at T
//   the volume  volTouch reads the take's own 5m candle, only when it closed by T (unknown when the CHoCH closed inside it)
// The table also holds, after reading.js's columns, the columns of each timeframe that reading.js folds into one (EXTRA_COLS:
// the previous Daily, 4H and Weekly level's band each, the 1H, 4H and Daily S/R channel reached each) and the row's levelSide
// and side (the trade's direction), so a trade's codes need no other table.
// Run:
//   node cockpit/research/autopsy/09_concepts/02_common/lturn_reading.js <set> <coin> [--part=LT|LTX|LTA|LTAX|LTH|LTHX]
// Reads <E.OUT_ROOT>/<set>/<prefix>-<coin>.f32 and .json piece by piece (a table of LTA is about 2.2 GB a coin) and everything
// reading.js loadContext reads (the events, the touch table, the master tables, the history read only), and writes
// reading-<prefix>-<coin>.f32 (Float32, n rows times the columns) and reading-<prefix>-<coin>.json (the columns, the counts of
// every state, the runtime). A part not built is skipped. The test is tests/concepts-lturn-reading.test.js.
"use strict";
const fs = require("fs");
const path = require("path");
const E = require("./events.js");
const R = require("./reading.js");
const LT = require("./lturn.js");
const LV = require("./lturn_levels.js");

const MIN = 60000, DAY = 24 * 60 * MIN;
const EPOCH = R.EPOCH;
const TAIL = ["levelSide", "side"];
const COLS = R.COLS.concat(R.EXTRA_COLS, TAIL);
const CI = Object.fromEntries(COLS.map((c, i) => [c, i]));
const NC = COLS.length;
// the columns of an lturn row this file reads
const LT_COLS = ["rowWhy", "tChoch", "tTake", "levelSide", "side", "levelPrice", "levelName"];
const ROWS_AT_ONCE = 4096;
const isoDay = (ms) => new Date(ms).toISOString().slice(0, 10);

// the touches by their minute, and the windows in time, once per context (after reading.js prepare)
function prepareLturn(ctx) {
  ctx.touchAt = new Map();
  ctx.touches.forEach((e, i) => { if (!ctx.touchAt.has(e.tTouch)) ctx.touchAt.set(e.tTouch, []); ctx.touchAt.get(e.tTouch).push(i); });
  ctx.winList = [...ctx.windows.values()].filter((w) => w.w >= 1 && w.w <= 10).sort((a, b) => a.open - b.open);
  return ctx;
}
// the window of the ten holding t, null when none
function windowAt(ctx, t) {
  const L = ctx.winList;
  let lo = 0, hi = L.length;
  while (lo < hi) { const m = (lo + hi) >> 1; if (L[m].open <= t) lo = m + 1; else hi = m; }
  for (let k = lo - 1; k >= 0 && k >= lo - 3; k--) if (L[k].open <= t && t < L[k].close) return L[k];
  return null;
}
// the take's touch event: the touch of that minute on that side nearest the row's price, of the row's level name unless the row
// is AnyH or AnyL. -1 for a chart level (no event) or none found
function takeTouch(ctx, take, side, price, name) {
  if (LV.CODES.includes(name)) return -1;
  const group = name === "AnyH" || name === "AnyL";
  let best = -1;
  for (const i of ctx.touchAt.get(take) || []) {
    const e = ctx.touches[i];
    if (e.side !== side || (!group && e.name !== name)) continue;
    if (best < 0 || Math.abs(e.price - price) < Math.abs(ctx.touches[best].price - price)) best = i;
  }
  return best;
}

// one lturn row to one reading row. f: the row's facts (LT_COLS), out and off where it is written
function readRow(ctx, f, out, off) {
  for (let k = 0; k < NC; k++) out[off + k] = NaN;
  out[off + CI.levelSide] = f.levelSide;
  out[off + CI.side] = f.side;
  if (f.rowWhy !== 0 || !Number.isFinite(f.tChoch)) return;
  const T = EPOCH + f.tChoch * MIN, take = EPOCH + f.tTake * MIN, name = LT.ALL_LEVELS[f.levelName - 1];
  const self = takeTouch(ctx, take, f.levelSide, f.levelPrice, name), t = self >= 0 ? ctx.touches[self] : null;
  const W = windowAt(ctx, T), day = W ? W.day : isoDay(T);
  const e = { level: t ? t.level : null, name: t ? t.name : name, levelKind: t ? t.levelKind : "chart", side: f.levelSide, price: t ? t.price : f.levelPrice, w: W ? W.w : NaN, day, tTouch: T };
  const rTyp = W ? R.rTypOf(ctx, W.w, (Date.parse(day + "T00:00:00Z") - EPOCH) / DAY, f.tChoch) : NaN;
  const extra = {};
  R.readAt(ctx, e, { self, rTyp, sig: () => f.tChoch, touchCandle: take, knownBy: T, extra }, out, off);
  for (const c of R.EXTRA_COLS) out[off + CI[c]] = extra[c];
}

// the reading rows of an lturn table given as rows of facts (an array or any iterable of objects with LT_COLS). With sink, the
// rows go to it in blocks and rows is null
function build(ctx, facts, sink, chunk = ROWS_AT_ONCE) {
  R.prepare(ctx);
  prepareLturn(ctx);
  if (!sink) {
    const list = Array.from(facts), rows = new Float32Array(list.length * NC);
    list.forEach((f, r) => readRow(ctx, f, rows, r * NC));
    return { rows, n: list.length, cols: COLS };
  }
  const buf = new Float32Array(chunk * NC);
  let k = 0, n = 0;
  for (const f of facts) { readRow(ctx, f, buf, (k++) * NC); n++; if (k === chunk) { sink(buf); k = 0; } }
  if (k) sink(buf.subarray(0, k * NC));
  return { rows: null, n, cols: COLS };
}

// the facts of an lturn table's rows, read piece by piece from its file (only LT_COLS kept)
function* factsOf(file, meta, per = ROWS_AT_ONCE) {
  const nC = meta.cols.length, ci = Object.fromEntries(meta.cols.map((c, i) => [c, i]));
  for (const c of LT_COLS) if (ci[c] == null) throw new Error(`${file}: no column ${c}`);
  const fd = fs.openSync(file, "r"), buf = Buffer.alloc(per * nC * 4);
  try {
    for (let r0 = 0; r0 < meta.n; r0 += per) {
      const k = Math.min(per, meta.n - r0), want = k * nC * 4;
      let got = 0;
      while (got < want) { const g = fs.readSync(fd, buf, got, want - got, r0 * nC * 4 + got); if (g <= 0) throw new Error(`${file}: read stopped at row ${r0}`); got += g; }
      const a = new Float32Array(buf.buffer, buf.byteOffset, k * nC);
      for (let q = 0; q < k; q++) { const f = {}; for (const c of LT_COLS) f[c] = a[q * nC + ci[c]]; yield f; }
    }
  } finally { fs.closeSync(fd); }
}

// the counts of every state of every column, from blocks of rows
function counter() {
  const counts = Object.fromEntries(COLS.filter((c) => c !== "tTouch" && c !== "row5" && c !== "rTyp").map((c) => [c, {}]));
  return { counts, add(rows) { const n = rows.length / NC; for (const c of Object.keys(counts)) { const k = CI[c], o = counts[c]; for (let r = 0; r < n; r++) { const v = rows[r * NC + k], key = Number.isNaN(v) ? "NaN" : String(v); o[key] = (o[key] || 0) + 1; } } } };
}

function argsOf(argv) {
  const flag = argv.find((a) => a.startsWith("--part=")), part = flag ? flag.slice("--part=".length) : "LT", [set, coin] = argv.filter((a) => !a.startsWith("--"));
  return { set, coin, part: LT.PARTS[part] ? part : null, prefix: LT.PARTS[part] ? LT.PARTS[part].prefix : null };
}

function main() {
  const { set, coin, part, prefix } = argsOf(process.argv.slice(2));
  if (!part || !E.SETS[set] || !E.COINS.includes(coin)) { console.error(`usage: node lturn_reading.js <set> <coin> [--part=${Object.keys(LT.PARTS).join("|")}]`); process.exit(2); }
  const t0 = Date.now(), dir = path.join(E.OUT_ROOT, set), src = path.join(dir, `${prefix}-${coin}`);
  if (!fs.existsSync(`${src}.json`) || !fs.existsSync(`${src}.f32`)) { console.log(`${set} ${coin} ${part}: no ${prefix} table, skipped`); return; }
  const meta = JSON.parse(fs.readFileSync(`${src}.json`, "utf8"));
  const ctx = R.loadContext(set, coin);
  const loaded = Date.now();
  const name = `reading-${prefix}-${coin}`, tmp = path.join(dir, `${name}.f32.part`), cnt = counter();
  const fd = fs.openSync(tmp, "w");
  let n = 0;
  try {
    if (!ctx.touches.length) throw new Error(`${set} ${coin}: no touch events, the reading has no context`);
    ({ n } = build(ctx, factsOf(`${src}.f32`, meta), (rows) => { cnt.add(rows); fs.writeSync(fd, Buffer.from(rows.buffer, rows.byteOffset, rows.byteLength)); }));
  } finally { fs.closeSync(fd); }
  if (n !== meta.n) throw new Error(`${name}: ${n} rows written, the table holds ${meta.n}`);
  fs.renameSync(tmp, path.join(dir, `${name}.f32`));
  const summary = { coin, set, part, table: `${prefix}-${coin}`, n, cols: COLS, extraCols: R.EXTRA_COLS, factors: R.FACTORS, readAt: "the CHoCH close (tChoch), all unknown when rowWhy is not 0",
    rule: "rules.md 2026-11-04 00:45 point 3", counts: cnt.counts, built: new Date().toISOString(), loadSec: +((loaded - t0) / 1000).toFixed(1), runtimeSec: +((Date.now() - t0) / 1000).toFixed(1) };
  fs.writeFileSync(path.join(dir, `${name}.json`), JSON.stringify(summary));
  console.log(`${set} ${coin} ${part}: ${n} rows of the reading at the CHoCH close, ${summary.runtimeSec}s`);
}

if (require.main === module) main();
module.exports = { build, readRow, prepareLturn, windowAt, takeTouch, factsOf, counter, argsOf, COLS, CI, NC, TAIL, LT_COLS };
