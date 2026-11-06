// The higher timeframe chain's table (program.md 5.7, docs/catalogue.json rows of kind htf_chain, rules.md 2026-10-31 16:30
// point 16, 2026-11-03 23:09 step (e)). For one set and one coin it reads the candles as topdown.js does and writes one row per
// zone taken and CHoCH timeframe:
//   the zone    an S/R channel the pine draws on the 1H, 4H or Daily candles (engine/sr-channels.js, the history's candles as
//               they are, as lturn_levels.js reads its channels), a demand zone below price (the long) or a supply zone above
//               it (the short), reached at its first 1m touch through engine/level-ledger.js while the pine draws it (its near
//               edge: a low reaching a demand zone's top). One cell holds both (rules.md 16:30 point 16)
//   the CHoCH   the first closed internal CHoCH (engine/market.js internalStructureSeries, pivots of 1) on the 1H or 4H candles
//               (rebuilt from the cut minutes) away from the zone, its candle closing after the touch's minute began, before a
//               candle of that timeframe closes beyond the zone's far side and within 30 days. None: rowWhy says why
//   the leg     from the extreme reached at the zone (the 1m extreme against the trade from the touch to the CHoCH close, the
//               leg's origin) to the best price for the trade after it up to the CHoCH close. g6aT and g6bT the fib
//               extensions 0.236 and 0.618 beyond it
//   entries     a limit placed at the CHoCH close. half: at the leg's 0.5. fvg: at the near edge of the leg's FVG (engine/fvg.js
//               on the CHoCH's timeframe, its middle candle inside the leg, known and untouched at the CHoCH close), the nearest
//               to price. both: where the 0.5 and an FVG of the leg meet, the first price inside the FVG and past the 0.5
//               (min of the FVG's top and the 0.5 on a long), the FVG nearest to price among those that reach the 0.5
//   the stop    one tick past the leg's origin (the extreme at the zone), never rounded
//   cancelled   when the target trades before the fill and when a 1m close passes the stop before the fill (touches.js playOne
//               and resolve), and when structure turns back before the fill: the next internal break of the CHoCH's timeframe
//               the other way, at its close (why 18). With no turn the limit lives 30 days (why 7)
// Every price is in ticks from the zone's near edge (refPrice), every time in minutes since 2017-01-01 UTC. Each block holds
// topdown.js BF. The targets: the R multiples from the block (G1, G2), G6a and G6b from the row, G4 and G5 from the block when
// the events and the master table are read, G3 not read (no box, why 11). Nothing in a row reads a candle that closes after
// the CHoCH, the play of a block and tCancel (the structure's turn, a later event that cancels the order when it comes) aside.
// Run:
//   node cockpit/research/autopsy/09_concepts/02_common/htfchain.js <set> <coin>
// Writes <E.OUT_ROOT>/<set>/htfchain-<coin>.f32 (Float32, n rows times cols) and htfchain-<coin>.json.
"use strict";
const fs = require("fs");
const path = require("path");
const E = require("./events.js");
const X = require("./touches.js");
const TD = require("./topdown.js");

const { MIN, HOUR, DAY, EPOCH, TF_MS, BF, RMULT, TARGETS, SETCODE } = TD;
const ZONE_TFS = ["1h", "4h", "1d"];
const CHOCH_TFS = ["1h", "4h"];
const ENTRIES = ["half", "fvg", "both"];
const STOP = "origin";
const CAP = 30 * DAY; // the CHoCH's wait after the touch, and the limit's life with no turn of structure
const ZONE_CODE = { "1h": "SR1h", "4h": "SR4h", "1d": "SR1d" };

const ROW_WHY = {
  0: "a CHoCH away from the zone",
  1: "the zone was closed through (a close of the CHoCH's timeframe beyond its far side) before a CHoCH away from it",
  2: "the candles end before a CHoCH away from the zone",
  3: "no CHoCH away from the zone within 30 days",
};
const WHY = Object.assign({}, TD.WHY, {
  1: "no CHoCH on this row (rowWhy)",
  7: "a limit not filled within 30 days, structure never turned back",
  18: "a limit cancelled, structure turned back (an internal break the other way) before the fill",
  21: "fvg: the leg left no FVG of the CHoCH's timeframe standing at the CHoCH close",
  24: "both: no FVG of the leg reaches the 0.5",
});
for (const k of [20, 22, 23]) delete WHY[k];

const FACTS = ["coin", "set", "day", "w", "zoneTf", "chochTf", "side", "refPrice", "tick", "zoneLoT", "zoneHiT", "tZoneBorn", "tTouch", "rowWhy", "tChoch", "wChoch",
  "minToChoch", "brokenT", "cCloseT", "tOrigin", "originT", "legEndT", "legFvgs", "tCancel", "bias_1D", "bias_4H", "bias_1H", "g3T", "g6aT", "g6bT"];
const COLS = FACTS.slice();
const BLOCKS = [];
for (const en of ENTRIES) {
  BLOCKS.push({ key: `${en}_${STOP}`, en, base: COLS.length });
  for (const f of BF) COLS.push(`${en}_${STOP}_${f}`);
}
const CI = Object.fromEntries(COLS.map((c, i) => [c, i]));
const NC = COLS.length;
const tmin = (t) => (t - EPOCH) / MIN;

// the zones of the chain: the S/R channels of the 1H, 4H and Daily (topdown.js channelZones), or ctx.chainZones when given (a
// test's hand made zones), each taken in [from, to), by their take
function chainZonesOf(ctx) {
  let list = ctx.chainZones;
  if (!list) {
    list = [];
    for (const tf of ZONE_TFS) list.push(...TD.channelZones(ctx, tf, TD.at(ctx.raw[tf] || [], ctx.from - 2 * DAY - TF_MS[tf])));
  }
  return list.filter((z) => z.touch != null && z.touch >= ctx.from && z.touch < ctx.to)
    .sort((a, b) => a.touch - b.touch || ZONE_TFS.indexOf(a.tf) - ZONE_TFS.indexOf(b.tf) || a.near - b.near);
}

// the CHoCH of a zone taken on one timeframe: { k (in S.ch[dir]), at } or { why }
function chochOf(ctx, S, z, dir) {
  const k = TD.firstAfter(S.ch[dir], z.touch), limit = Math.min(z.touch + CAP, ctx.horizon);
  const chAt = k >= 0 && S.ch[dir].close[k] <= limit ? S.ch[dir].close[k] : Infinity;
  // the first close of the timeframe beyond the zone's far side, after the touch and before the CHoCH (or the limit)
  const bars = S.bars, ms = S.ms;
  for (let i = TD.at(bars, z.touch - ms + 1); i < bars.length; i++) {
    const t = bars[i].time + ms;
    if (t >= chAt || t > limit) break;
    if (dir * (bars[i].close - z.far) < 0) return { why: 1 };
  }
  if (chAt < Infinity) return { k, at: chAt };
  return { why: ctx.horizon < z.touch + CAP ? 2 : 3 };
}

// ---- one row
function rowOf(ctx, z, tf, out, off, counts) {
  const S = TD.series(ctx, tf), dir = -z.side, L = z.near, tick = ctx.tick, c = ctx.c;
  const TK = (p) => (p - L) / tick, set = (name, v) => { out[off + CI[name]] = v; };
  for (let k = 0; k < NC; k++) out[off + k] = NaN;
  const W = TD.windowAt(ctx, z.touch + MIN);
  set("coin", E.COINS.indexOf(ctx.coin)); set("set", SETCODE[ctx.set] || 0); set("w", W ? W.w : 0);
  if (W) set("day", (Date.parse(W.day + "T00:00:00Z") - EPOCH) / DAY);
  set("zoneTf", TF_MS[z.tf] / MIN); set("chochTf", S.ms / MIN); set("side", dir); set("refPrice", L); set("tick", tick);
  set("zoneLoT", TK(z.lo)); set("zoneHiT", TK(z.hi)); set("tZoneBorn", tmin(z.born)); set("tTouch", tmin(z.touch));
  const ch = chochOf(ctx, S, z, dir);
  if (ch.why) {
    set("rowWhy", ch.why); counts.rowWhy[ch.why] = (counts.rowWhy[ch.why] || 0) + 1;
    for (const b of BLOCKS) out[off + b.base] = 1;
    return;
  }
  set("rowWhy", 0); counts.rowWhy[0] = (counts.rowWhy[0] || 0) + 1;
  const i = S.ch[dir].i[ch.k], bar = S.bars[i], sigAt = ch.at, Wc = TD.windowAt(ctx, sigAt);
  set("tChoch", tmin(sigAt)); set("wChoch", Wc ? Wc.w : 0); set("minToChoch", (sigAt - z.touch) / MIN); set("brokenT", TK(S.it[i].level)); set("cCloseT", TK(bar.close));
  const bias = TD.biasRelOf(TD.swingBiasAt(ctx, sigAt), dir);
  for (const k of ["bias_1D", "bias_4H", "bias_1H"]) set(k, bias[k]);
  // the leg: the extreme reached at the zone, from the touch's minute to the CHoCH close, then the best price after it
  const ia = c.idx(z.touch), iz = c.idx(sigAt);
  const origin = iz > ia ? X.range(dir === 1 ? c.loT : c.hiT, ia, iz) : NaN;
  const io = Number.isNaN(origin) ? -1 : X.first(dir === 1 ? c.loT : c.hiT, ia, iz, origin);
  const end = io >= 0 ? X.range(dir === 1 ? c.hiT : c.loT, io, iz) : NaN;
  let fvgs = [];
  if (io >= 0) {
    const tO = c.time[io], len = Math.abs(end - origin);
    set("tOrigin", tmin(tO)); set("originT", TK(origin)); set("legEndT", TK(end));
    set("g6aT", TK(end + dir * 0.236 * len)); set("g6bT", TK(end + dir * 0.618 * len));
    fvgs = TD.legFvgsOf(S, tO - (tO % S.ms), bar.time, dir, sigAt);
  }
  set("legFvgs", fvgs.length);
  // the turn of structure: the next internal break of this timeframe the other way, closed after the CHoCH
  const kt = TD.firstAfter(S.ev[-dir], sigAt), turn = kt >= 0 ? S.ev[-dir].close[kt] : Infinity;
  if (turn < Infinity) set("tCancel", tmin(turn));
  const expiry = Math.min(turn, sigAt + CAP);
  const half = io >= 0 ? X.snapTo((origin + end) / 2, tick) : NaN;
  const lim = {
    half: io >= 0 ? { limit: half, why: 0 } : { limit: NaN, why: 20 },
    fvg: fvgs.length ? { limit: dir === 1 ? fvgs[0].hi : fvgs[0].lo, why: 0 } : { limit: NaN, why: 21 },
  };
  const meet = fvgs.filter((g) => (dir === 1 ? g.lo <= half : g.hi >= half)).map((g) => (dir === 1 ? Math.min(g.hi, half) : Math.max(g.lo, half)));
  lim.both = !fvgs.length ? { limit: NaN, why: 21 } : meet.length ? { limit: dir === 1 ? Math.max(...meet) : Math.min(...meet), why: 0 } : { limit: NaN, why: 24 };
  const stop = io >= 0 ? X.cleanPrice(origin - dir * tick) : NaN;
  for (const { en, base } of BLOCKS) {
    const b = TD.playBlock(ctx, { dir, sigAt, close: bar.close, limit: lim[en].limit, stop, expiry, L, why: lim[en].why });
    if (b.why === 7 && turn <= sigAt + CAP) b.why = 18;
    for (let q = 0; q < BF.length; q++) out[off + base + q] = b[BF[q]];
    if (!counts.why[en]) counts.why[en] = {};
    counts.why[en][b.why] = (counts.why[en][b.why] || 0) + 1;
  }
}

// the whole table: one row per zone taken and CHoCH timeframe. Returns { rows, n, cols, counts }
function build(ctx) {
  TD.prepare(ctx);
  const zones = chainZonesOf(ctx), n = zones.length * CHOCH_TFS.length, rows = new Float32Array(n * NC);
  const counts = { rows: n, zones: zones.length, byZoneTf: {}, rowWhy: {}, why: {} };
  for (const z of zones) counts.byZoneTf[z.tf] = (counts.byZoneTf[z.tf] || 0) + 1;
  let r = 0;
  for (const z of zones) for (const tf of CHOCH_TFS) rowOf(ctx, z, tf, rows, (r++) * NC, counts);
  return { rows, n, cols: COLS, counts };
}

// ---- reading a table
function tableOf(rows, n, cols) {
  const ci = Object.fromEntries(cols.map((c, i) => [c, i])), nC = cols.length;
  const get = (r, name) => rows[r * nC + ci[name]];
  const block = (r, entry) => { const b = {}, o = r * nC + ci[`${entry}_${STOP}_why`]; for (let q = 0; q < BF.length; q++) b[BF[q]] = rows[o + q]; return b; };
  return { rows, n, cols, ci, get, block };
}
function readTable(set, coin, dir = path.join(E.OUT_ROOT, set)) {
  const meta = JSON.parse(fs.readFileSync(path.join(dir, `htfchain-${coin}.json`), "utf8"));
  const buf = fs.readFileSync(path.join(dir, `htfchain-${coin}.f32`));
  return Object.assign(tableOf(new Float32Array(buf.buffer, buf.byteOffset, buf.byteLength / 4), meta.n, meta.cols), { meta });
}
function targetOf(tab, r, b, target) {
  if (RMULT[target]) return RMULT[target];
  return { T: target === "G3" ? tab.get(r, "g3T") : target === "G4" ? b.g4T : target === "G5" ? b.g5T : target === "G6a" ? tab.get(r, "g6aT") : tab.get(r, "g6bT") };
}
function playOf(tab, r, entry, target) {
  const b = tab.block(r, entry);
  return X.resolve(b, tab.get(r, "side"), targetOf(tab, r, b, target));
}
// the catalogue's id of a row's cell for an entry and a target: HC|SR1h|1h|half|G1
const catalogueIdOf = (tab, r, entry, target) => `HC|${ZONE_CODE[{ 60: "1h", 240: "4h", 1440: "1d" }[tab.get(r, "zoneTf")]]}|${{ 60: "1h", 240: "4h" }[tab.get(r, "chochTf")]}|${entry}|${target}`;

function main() {
  const [set, coin] = process.argv.slice(2);
  if (!E.SETS[set] || !E.COINS.includes(coin)) { console.error("usage: node htfchain.js <set> <coin>"); process.exit(2); }
  const t0 = Date.now(), [from, to] = TD.setDates(set);
  const { ctx, eventsFrom, master } = TD.loadContext(set, coin, from, to);
  const loaded = Date.now();
  const { rows, n, counts } = build(ctx);
  const built = Date.now(), dir = path.join(E.OUT_ROOT, set);
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(path.join(dir, `htfchain-${coin}.f32`), Buffer.from(rows.buffer, rows.byteOffset, rows.byteLength));
  const summary = {
    coin, set, from: E.SETS[set][0], to: E.SETS[set][1], built: new Date().toISOString(), commit: TD.commitOf(), seed: "none, deterministic",
    fingerprint: TD.fingerprint({ events: eventsFrom, master: master ? X.V2 : null }), n, tick: ctx.tick, minutes: ctx.c.n, badPrints: ctx.badPrints || 0,
    loadSec: +((loaded - t0) / 1000).toFixed(1), buildSec: +((built - loaded) / 1000).toFixed(1),
    counts: Object.assign({}, counts, { rowWhy: Object.fromEntries(Object.entries(counts.rowWhy).map(([k, v]) => [`${k} ${ROW_WHY[k]}`, v])) }),
    zoneTfs: ZONE_TFS, chochTfs: CHOCH_TFS, entries: ENTRIES, stop: STOP, targets: TARGETS, rowWhy: ROW_WHY, why: WHY, blockFields: BF, cols: COLS,
  };
  summary.runtimeSec = +((Date.now() - t0) / 1000).toFixed(1);
  fs.writeFileSync(path.join(dir, `htfchain-${coin}.json`), JSON.stringify(summary));
  console.log(`${set} ${coin} chain: ${n} rows (${counts.zones} zones), ${summary.runtimeSec}s`);
}

if (require.main === module) main();
module.exports = { build, rowOf, chochOf, chainZonesOf, tableOf, readTable, targetOf, playOf, catalogueIdOf, ZONE_TFS, CHOCH_TFS, ENTRIES, STOP, CAP, ZONE_CODE, ROW_WHY, WHY, FACTS, COLS, CI, NC, BLOCKS };
