// The orders of the eight named families built with top down and the higher timeframe chain (rules.md 2026-11-03 23:49 point 2,
// step (e) of 23:09): EM0812, B, C, D, O3, O4, O6 and O8, each as its words there say. For one set and one coin it reads the
// candles as topdown.js does (the swing bias, the internal state and the EMA state read at or before the signal candle close)
// and writes the orders only, in the form of search/london_orders.js: { family, coin, side, orderAt, entry, stop, target,
// targetR, market, fillBy, cancelOnTarget, day, w }. No outcome is written: the search settles each order minute by minute
// with the one player (server/lab_result.py strict mode). A market order fills at the open of the first minute at or after
// orderAt (entry is the signal's close, for the record), a limit fills at entry from orderAt until fillBy, cancelled when the
// target trades first (cancelOnTarget). Each family is one cell at 1.5R: target = entry + side * 1.5 * |entry - stop| (the
// player may set it from the fill with targetR instead). A family's signal that gives no order is written with its reason
// (skipped). Every stop is one tick past its extreme, never rounded.
//   EM0812  at each London, New York AM and New York PM open the Daily, 4H and 1H swing from their last closed candles, a
//           direction only when all three agree, locked for the window. The first closed 5m CHoCH or BOS that way inside the
//           window whose candle's 5m EMA state is not 0, a market at its close, the stop past the last 5m swing point (P3)
//   B       the 1H swing bias at the touch sets the side, the first 1m touch of a 1H FVG the chart draws or a 1H S/R channel
//           the pine draws on that side (a demand zone below price for a long), within the 4 5m candles from the one holding
//           the touch a closed 5m CHoCH with the bias whose close is not past the zone's far side, its close inside London,
//           New York AM or New York PM, a market at the close, the stop past the zone's far edge or the pullback's extreme
//           (the 1m extreme from the touch to the close), the further. When several zones share one CHoCH, one order
//   C       a closed 1H or 4H internal CHoCH with the 1H swing bias whose leg (topdown.js legOf: from the broken pivot's
//           candle) left an FVG of its timeframe, a limit at the leg's 0.5 placed at the CHoCH close, the stop past the leg's
//           origin, cancelled when the target trades first, and when structure turns back before the fill (the next
//           internal break the other way on that timeframe: fillBy), at most 30 days (program 5.7)
//   D       a 4H S/R channel the pine draws at a 4H close and the next 4H candle closes through it (from inside or the near
//           side to beyond its far side), the trade the way of the break. Within 24 hours of that close the first closed 5m
//           CHoCH that way whose close is inside London, New York AM or New York PM (rules.md 2026-11-04 01:27 point 4), a market at its
//           close, the stop past the extreme of the last 8 5m candles (the CHoCH candle and the 7 before it)
//   O3      the LTH turns on a 1H swing point (lturnh rows SW1h_low long, SW1h_high short, a 1H CHoCH, the turn) at E4 and P1:
//           a market at the CHoCH close, the stop past the swept extreme, kept when the last 4H internal CHoCH closed by the
//           signal goes the trade's way and is clean: its leg left a 4H FVG and no 1m wick came back to the leg's origin from
//           that CHoCH's close to the signal
//   O4      the LT turns of London on the Asia high or low taken inside it on a 15m CHoCH (lturn rows, the CHoCH by the New
//           York AM open), then the first closed 5m CHoCH or BOS the same way inside New York AM, a market at its close, the
//           stop P1 past the swept extreme (the 1m extreme from the take to the 15m CHoCH close). No order when a 1m candle
//           passes the swept extreme before that close, or no confirmation by 11:00 New York
//   O6      at each London open the last 4H internal CHoCH closed by then, the price then (the last 1m close before the open)
//           inside the FVG of its leg (4H, known by then) or past the leg's 0.5, the 1H swing bias and the 1H internal state
//           with it: a market at the open, the stop past the leg's origin (topdown.js legOf at the CHoCH close)
//   O8      at each New York AM open the 4H and 1H swing bias agree: a limit at the 0.5 of the last 1H swing leg that way (the
//           live leg when the 1H swing trend goes that way, else the last finished one, from its swing point to the next),
//           live only in New York AM (fillBy its close), cancelled when the target trades first, the stop past the leg's origin
// Run:
//   node cockpit/research/autopsy/09_concepts/02_common/named_e.js <set> <coin>
// Writes <E.OUT_ROOT>/<set>/named-e-<coin>.json: { orders, skipped (the counts per family and reason), the fingerprint }. O3 and
// O4 read the build's lturnh-<coin> and lturn-<coin> tables of that set (left out with a note when a table is missing).
"use strict";
const fs = require("fs");
const path = require("path");
const E = require("./events.js");
const X = require("./touches.js");
const LT = require("./lturn.js");
const TD = require("./topdown.js");
const M = require("../../../../engine/market.js");
const SR = require("../../../../engine/sr-channels.js");

const { MIN, HOUR, DAY, TF_MS, lastClosed } = TD;
const M5 = 5 * MIN;
const R = 1.5;
const FAMILIES = ["EM0812", "B", "C", "D", "O3", "O4", "O6", "O8"];
const THREE = new Set([3, 5, 9]);
const C_CAP = 30 * DAY;

// ---- the readings shared by the families (the history's candles as the master table reads them)
const biasOf = (ctx, tf, T) => { const j = lastClosed(ctx.raw[tf], TF_MS[tf], T); return j >= 0 ? ctx.bias[tf][j].bias : NaN; };
// the internal state of the 1H at T on the history's candles (the master table's in_1h)
function internalOf(ctx, tf, T) {
  const key = `in_${tf}`;
  if (!ctx[key]) ctx[key] = M.internalStructureSeries(ctx.raw[tf], 1);
  const j = lastClosed(ctx.raw[tf], TF_MS[tf], T);
  return j >= 0 && ctx[key][j] ? ctx[key][j].state : NaN;
}
// the 1m extreme against the trade over [a, z), NaN when no minute
function extAgainst(ctx, a, z, dir) {
  const c = ctx.c, ia = c.idx(a), iz = c.idx(z);
  return iz > ia ? X.range(dir === 1 ? c.loT : c.hiT, ia, iz) : NaN;
}
// the last 1m close before T, NaN when none
function closeBefore(ctx, T) { const c = ctx.c, i = c.idx(T) - 1; return i >= 0 ? c.close[i] : NaN; }

// an order, or the reason there is none. o: { family, side, orderAt, entry, stop, market, fillBy, W }
function orderOf(ctx, o) {
  const risk = o.side * (o.entry - o.stop);
  if (!Number.isFinite(o.stop)) return { why: "no stop" };
  if (!(risk > 0)) return { why: "the stop on the wrong side of the entry" };
  return {
    order: {
      family: o.family, coin: ctx.coin, side: o.side, orderAt: o.orderAt, entry: o.entry, stop: o.stop, target: X.cleanPrice(o.entry + o.side * R * risk), targetR: R,
      market: !!o.market, fillBy: o.market ? null : o.fillBy, cancelOnTarget: !o.market, day: o.W ? o.W.day : null, w: o.W ? o.W.w : 0,
    },
  };
}
// the collector of one family: add(o) or skip(why, at)
function collector(family) {
  const orders = [], skipped = {};
  const skip = (why) => { skipped[why] = (skipped[why] || 0) + 1; };
  return { family, orders, skipped, skip, add: (ctx, o) => { const x = orderOf(ctx, Object.assign({ family }, o)); if (x.order) orders.push(x.order); else skip(x.why); } };
}
const windowsOf = (ctx, codes) => ctx.windows.filter((W) => codes.has(W.w) && W.open >= ctx.from && W.open < ctx.to);
// the first internal event of a series (CHoCH, or CHoCH and BOS) in the direction dir whose close is in (a, z] and passes ok(i)
function firstEvent(S, dir, a, z, chochOnly, ok = () => true) {
  const idx = chochOnly ? S.ch[dir] : S.ev[dir];
  for (let k = TD.firstAfter(idx, a); k >= 0 && k < idx.i.length && idx.close[k] <= z; k++) if (ok(idx.i[k])) return { i: idx.i[k], at: idx.close[k] };
  return null;
}

// ---- EM0812
function em0812(ctx) {
  const F = collector("EM0812"), S = TD.series(ctx, "5m");
  for (const W of windowsOf(ctx, THREE)) {
    const b = ["1d", "4h", "1h"].map((tf) => biasOf(ctx, tf, W.open));
    if (b.some((x) => Number.isNaN(x)) || b[0] === 0 || b[0] !== b[1] || b[1] !== b[2]) { F.skip("the Daily, 4H and 1H swing do not agree at the open"); continue; }
    const dir = b[0], ev = firstEvent(S, dir, W.open, Math.min(W.close, ctx.horizon), false, (i) => S.ema[i].state !== 0);
    if (!ev) { F.skip("no 5m CHoCH or BOS that way with the EMA state not 0 inside the window"); continue; }
    const j = ev.i, sw = dir === 1 ? ctx.sw["5m"].lastLow[j] : ctx.sw["5m"].lastHigh[j];
    F.add(ctx, { side: dir, orderAt: ev.at, entry: S.bars[j].close, stop: X.cleanPrice(sw - dir * ctx.tick), market: true, W });
  }
  return F;
}

// ---- B
function familyB(ctx) {
  const F = collector("B"), S = TD.series(ctx, "5m"), b5 = S.bars, used = new Set();
  const zones = TD.fvgZones(ctx, "1h").concat(TD.channelZones(ctx, "1h", TD.at(ctx.raw["1h"], ctx.from - 2 * DAY - HOUR)))
    .filter((z) => z.touch != null && z.touch >= ctx.from && z.touch < ctx.to).sort((a, b) => a.touch - b.touch || a.near - b.near);
  for (const z of zones) {
    const dir = -z.side, bias = biasOf(ctx, "1h", z.touch);
    if (bias !== dir) { F.skip("the 1H swing bias at the touch is not the zone's side"); continue; }
    const j0 = TD.at(b5, z.touch - M5 + 1);
    let hit = null;
    for (let i = j0; i < Math.min(b5.length, j0 + 4); i++) {
      const t = b5[i].time + M5;
      if (t > ctx.horizon) break;
      if (S.it[i] && S.it[i].event && S.it[i].isChoch && S.it[i].dir === dir) { hit = { i, at: t }; break; }
    }
    if (!hit) { F.skip("no closed 5m CHoCH with the bias within 4 5m candles"); continue; }
    const close = b5[hit.i].close;
    if (dir * (close - z.far) < 0) { F.skip("the CHoCH closed past the zone's far side"); continue; }
    const W = TD.windowAt(ctx, hit.at);
    if (!W || !THREE.has(W.w)) { F.skip("the CHoCH closed outside London, New York AM and New York PM"); continue; }
    const key = `${hit.at}|${dir}`;
    if (used.has(key)) { F.skip("one CHoCH, one order"); continue; }
    used.add(key);
    const retr = extAgainst(ctx, z.touch, hit.at, dir), ext = dir === 1 ? Math.min(z.far, retr) : Math.max(z.far, retr);
    F.add(ctx, { side: dir, orderAt: hit.at, entry: close, stop: X.cleanPrice(ext - dir * ctx.tick), market: true, W });
  }
  return F;
}

// ---- C
function familyC(ctx) {
  const F = collector("C");
  for (const tf of ["1h", "4h"]) {
    const S = TD.series(ctx, tf);
    for (const dir of [1, -1]) {
      const idx = S.ch[dir];
      for (let k = 0; k < idx.i.length; k++) {
        const i = idx.i[k], at = idx.close[k];
        if (at < ctx.from || at >= ctx.to || at > ctx.horizon) continue;
        if (biasOf(ctx, "1h", at) !== dir) { F.skip("the CHoCH is not with the 1H swing bias"); continue; }
        const leg = TD.legOf(S.bars, S.it[i].pivotIdx, i, dir);
        if (!leg) { F.skip("no leg"); continue; }
        if (!legLeftFvg(S, leg, i, dir, at)) { F.skip("the leg left no FVG of its timeframe"); continue; }
        const half = X.snapTo((leg.origin + leg.end) / 2, ctx.tick), close = S.bars[i].close;
        if (dir * (half - close) >= 0) { F.skip("the 0.5 at or beyond the close"); continue; }
        const kt = TD.firstAfter(S.ev[-dir], at), turn = kt >= 0 ? S.ev[-dir].close[kt] : Infinity;
        F.add(ctx, { side: dir, orderAt: at, entry: half, stop: X.cleanPrice(leg.origin - dir * ctx.tick), market: false, fillBy: Math.min(turn, at + C_CAP), W: TD.windowAt(ctx, at) });
      }
    }
  }
  F.orders.sort((a, b) => a.orderAt - b.orderAt);
  return F;
}
// the leg left an FVG of its timeframe: one whose middle candle lies in the leg and is known by T, touched since or not (I06b)
function legLeftFvg(S, leg, i, dir, T) {
  return S.fvgs.some((z) => z.dir === dir && z.tImpulse >= leg.tOrigin && z.tImpulse <= S.bars[i].time && z.knownAt <= T);
}

// ---- D
function familyD(ctx) {
  const F = collector("D"), bars = ctx.raw["4h"], ms = TF_MS["4h"], S = TD.series(ctx, "5m"), b5 = S.bars, lists = new Map(), seen = new Set();
  const chansAt = (k) => { if (!lists.has(k)) lists.set(k, k < 40 ? [] : SR.srChannels(bars.slice(Math.max(0, k - 330), k + 1)).map((c) => ({ lo: c.bottom, hi: c.top }))); return lists.get(k); };
  for (let k = Math.max(1, TD.at(bars, ctx.from - DAY - ms)); k < bars.length; k++) {
    const brkAt = bars[k].time + ms;
    if (brkAt >= ctx.to || brkAt > ctx.horizon) break;
    for (const c of chansAt(k - 1)) {
      const p = bars[k - 1].close, q = bars[k].close;
      const dir = q < c.lo && p >= c.lo ? -1 : q > c.hi && p <= c.hi ? 1 : 0;
      if (!dir || seen.has(`${k}|${dir}`)) continue;
      seen.add(`${k}|${dir}`);
      if (brkAt + DAY < ctx.from) continue;
      const ev = firstEvent(S, dir, brkAt, Math.min(brkAt + DAY, ctx.horizon), true, (i) => { const W = TD.windowAt(ctx, b5[i].time + M5); return !!W && THREE.has(W.w); });
      if (!ev) { F.skip("no closed 5m CHoCH the way of the break in London, New York AM or New York PM within 24 hours"); continue; }
      if (ev.at < ctx.from || ev.at >= ctx.to) continue;
      let ext = dir === 1 ? Infinity : -Infinity;
      for (let i = Math.max(0, ev.i - 7); i <= ev.i; i++) ext = dir === 1 ? Math.min(ext, b5[i].low) : Math.max(ext, b5[i].high);
      F.add(ctx, { side: dir, orderAt: ev.at, entry: b5[ev.i].close, stop: X.cleanPrice(ext - dir * ctx.tick), market: true, W: TD.windowAt(ctx, ev.at) });
    }
  }
  return F;
}

// the last internal CHoCH of a series closed at or before T, either way: { d, k (in S.ch[d]), at }, null when none
function lastChoch(S, T) {
  let best = null;
  for (const d of [1, -1]) {
    const f = TD.firstAfter(S.ch[d], T), k = f < 0 ? S.ch[d].close.length - 1 : f - 1;
    if (k >= 0 && (!best || S.ch[d].close[k] > best.at)) best = { d, k, at: S.ch[d].close[k] };
  }
  return best;
}

// ---- O3: turns { side, tTake, tChoch } (ms) of the LTH table on the 1H swing points
function familyO3(ctx, turns) {
  const F = collector("O3"), S = TD.series(ctx, "4h");
  for (const t of turns) {
    const dir = t.side, sigAt = t.tChoch;
    // the last 4H internal CHoCH closed by the signal, either way
    const last = lastChoch(S, sigAt);
    if (!last || last.d !== dir) { F.skip("the last 4H CHoCH is not the trade's way"); continue; }
    const i = S.ch[dir].i[last.k], leg = TD.legOf(S.bars, S.it[i].pivotIdx, i, dir);
    if (!leg || !legLeftFvg(S, leg, i, dir, last.at)) { F.skip("the 4H CHoCH's leg left no 4H FVG"); continue; }
    const back = extAgainst(ctx, last.at, sigAt, dir);
    if (!Number.isNaN(back) && dir * (back - leg.origin) <= 0) { F.skip("a wick came back to the 4H leg's origin"); continue; }
    const ext = extAgainst(ctx, t.tTake, sigAt, dir), c = ctx.c, i1 = c.idx(sigAt) - 1;
    F.add(ctx, { side: dir, orderAt: sigAt, entry: i1 >= 0 ? c.close[i1] : NaN, stop: X.cleanPrice(ext - dir * ctx.tick), market: true, W: TD.windowAt(ctx, sigAt) });
  }
  return F;
}

// ---- O4: turns { side, tTake, tChoch } of the LT table, London, the Asia high or low taken inside, a 15m CHoCH
function familyO4(ctx, turns) {
  const F = collector("O4"), S = TD.series(ctx, "5m"), nyam = ctx.windows.filter((W) => W.w === 5);
  for (const t of turns) {
    const dir = t.side, W = nyam.find((x) => x.open >= t.tChoch);
    if (!W) { F.skip("no New York AM after the CHoCH"); continue; }
    const ext = extAgainst(ctx, t.tTake, t.tChoch, dir);
    const ev = firstEvent(S, dir, W.open, Math.min(W.close, ctx.horizon), false);
    if (!ev) { F.skip("no 5m CHoCH or BOS that way inside New York AM"); continue; }
    const c = ctx.c, ia = c.idx(t.tChoch), iz = c.idx(ev.at);
    const passed = iz > ia ? X.first(dir === 1 ? c.loT : c.hiT, ia, iz, ext, true) : -1;
    if (passed >= 0) { F.skip("price passed the swept extreme before the confirmation"); continue; }
    F.add(ctx, { side: dir, orderAt: ev.at, entry: S.bars[ev.i].close, stop: X.cleanPrice(ext - dir * ctx.tick), market: true, W });
  }
  return F;
}

// ---- O6
function familyO6(ctx) {
  const F = collector("O6"), S = TD.series(ctx, "4h");
  for (const W of windowsOf(ctx, new Set([3]))) {
    const T0 = W.open;
    const last = lastChoch(S, T0);
    if (!last) { F.skip("no 4H CHoCH yet"); continue; }
    const dir = last.d, i = S.ch[dir].i[last.k], leg = TD.legOf(S.bars, S.it[i].pivotIdx, i, dir);
    if (!leg) { F.skip("no leg"); continue; }
    if (biasOf(ctx, "1h", T0) !== dir || internalOf(ctx, "1h", T0) !== dir) { F.skip("the 1H swing and 1H internal are not both with the CHoCH"); continue; }
    const p = closeBefore(ctx, T0), half = (leg.origin + leg.end) / 2;
    if (!(dir * (p - leg.origin) > 0)) { F.skip("price at or past the leg's origin"); continue; }
    const inFvg = S.fvgs.some((z) => z.dir === dir && z.tImpulse >= leg.tOrigin && z.tImpulse <= S.bars[i].time && z.knownAt <= T0 && p >= z.lo && p <= z.hi);
    if (!inFvg && !(dir * (half - p) >= 0)) { F.skip("price neither inside the leg's FVG nor past its 0.5"); continue; }
    F.add(ctx, { side: dir, orderAt: T0, entry: p, stop: X.cleanPrice(leg.origin - dir * ctx.tick), market: true, W });
  }
  return F;
}

// ---- O8: the last 1H swing leg the way d at the last 1H candle closed by T: the live leg when the trend goes that way (the
// master table's swLegFrom and swLegTo, engine/features.js series), else the last finished leg that way
function swingLegOf(ctx, T, d) {
  const bars = ctx.raw["1h"], sw = ctx.bias["1h"], j = lastClosed(bars, HOUR, T);
  if (j < 0) return null;
  const labels = sw.labels.filter((l) => l.confirmedAt <= j), isHigh = (l) => /^(HH|LH|High)$/.test(l.text);
  if (sw[j].trend === d) {
    // from the last confirmed swing point against d to the running extreme since the trend turned d (features.js legFrom, legTo)
    const from = labels.filter((l) => isHigh(l) === (d === -1)).pop();
    if (!from) return null;
    let k0 = j;
    while (k0 > 0 && sw[k0 - 1].trend === d) k0--;
    let end = d === 1 ? -Infinity : Infinity;
    for (let k = Math.max(k0, from.confirmedAt); k <= j; k++) end = d === 1 ? Math.max(end, bars[k].high) : Math.min(end, bars[k].low);
    return { origin: from.price, end };
  }
  // the last finished leg that way: the last swing point of d's end and the swing point before it on the other side
  const endL = labels.filter((l) => isHigh(l) === (d === 1)).pop();
  if (!endL) return null;
  const fromL = labels.filter((l) => isHigh(l) === (d === -1) && l.confirmedAt <= endL.confirmedAt && l.idx <= endL.idx).pop();
  return fromL ? { origin: fromL.price, end: endL.price } : null;
}
function familyO8(ctx) {
  const F = collector("O8");
  for (const W of windowsOf(ctx, new Set([5]))) {
    const T0 = W.open, b4 = biasOf(ctx, "4h", T0), b1 = biasOf(ctx, "1h", T0);
    if (Number.isNaN(b4) || b4 === 0 || b4 !== b1) { F.skip("the 4H and 1H swing do not agree at 09:30"); continue; }
    const d = b4, leg = swingLegOf(ctx, T0, d);
    if (!leg || d * (leg.end - leg.origin) <= 0) { F.skip("no 1H swing leg that way"); continue; }
    const limit = X.snapTo((leg.origin + leg.end) / 2, ctx.tick), p = closeBefore(ctx, T0);
    if (!(d * (p - limit) > 0)) { F.skip("price at or beyond the 0.5 at 09:30"); continue; }
    F.add(ctx, { side: d, orderAt: T0, entry: limit, stop: X.cleanPrice(leg.origin - d * ctx.tick), market: false, fillBy: W.close, W });
  }
  return F;
}

// ---- the turns of the liquidity turn tables (lturn.js tableOf rows), as { side, tTake, tChoch } in ms
const msOf = (m) => X.EPOCH + m * MIN;
function turnsOf(tab, keep) {
  const out = [];
  for (let r = 0; r < tab.n; r++) if (tab.get(r, "rowWhy") === 0 && tab.get(r, "play") === 1 && keep(r)) out.push({ side: tab.get(r, "side"), tTake: msOf(tab.get(r, "tTake")), tChoch: msOf(tab.get(r, "tChoch")) });
  return out;
}
// O3: LTH|any|SW1h_{low,high}|any|1h, the turn
const lthTurns = (tab) => turnsOf(tab, (r) => tab.get(r, "chochTf") === 60 && ["SW1h_low", "SW1h_high"].includes(LT.ALL_LEVELS[tab.get(r, "levelName") - 1]));
// O4: LT|London|Asia{H,L}|inside|15m, the turn
const ltTurns = (tab) => turnsOf(tab, (r) => tab.get(r, "w") === 3 && tab.get(r, "chochTf") === 15 && tab.get(r, "takeRel") === 2 && ["Asia high", "Asia low"].includes(LT.ALL_LEVELS[tab.get(r, "levelName") - 1]));

// every family of a context. turns: { O3, O4 } (null leaves the family out)
function build(ctx, turns = {}) {
  TD.prepare(ctx);
  const fams = [em0812(ctx), familyB(ctx), familyC(ctx), familyD(ctx), turns.O3 ? familyO3(ctx, turns.O3) : null, turns.O4 ? familyO4(ctx, turns.O4) : null, familyO6(ctx), familyO8(ctx)].filter(Boolean);
  return { orders: fams.flatMap((f) => f.orders), skipped: Object.fromEntries(fams.map((f) => [f.family, f.skipped])), counts: Object.fromEntries(fams.map((f) => [f.family, f.orders.length])) };
}

function main() {
  const [set, coin] = process.argv.slice(2);
  if (!E.SETS[set] || !E.COINS.includes(coin)) { console.error("usage: node named_e.js <set> <coin>"); process.exit(2); }
  const t0 = Date.now(), [from, to] = TD.setDates(set), dir = path.join(E.OUT_ROOT, set), notes = [];
  const { ctx } = TD.loadContext(set, coin, from, to, { zoneTfs: { FVG: [], SR: [] } });
  const turns = {};
  for (const [fam, part, of] of [["O3", "LTH", lthTurns], ["O4", "LT", ltTurns]]) {
    try { turns[fam] = of(LT.readTable(set, coin, dir, part)); } catch (e) { notes.push(`${fam} left out: no ${LT.PARTS[part].prefix}-${coin} table in ${dir}`); }
  }
  const out = build(ctx, turns);
  fs.mkdirSync(dir, { recursive: true });
  const summary = Object.assign({ coin, set, from: E.SETS[set][0], to: E.SETS[set][1], built: new Date().toISOString(), commit: TD.commitOf(), fingerprint: TD.fingerprint({}), tick: ctx.tick, notes, families: FAMILIES, targetR: R }, out);
  summary.runtimeSec = +((Date.now() - t0) / 1000).toFixed(1);
  fs.writeFileSync(path.join(dir, `named-e-${coin}.json`), JSON.stringify(summary));
  console.log(`${set} ${coin} named (e): ${JSON.stringify(out.counts)}, ${summary.runtimeSec}s`);
}

if (require.main === module) main();
module.exports = { build, lastChoch, em0812, familyB, familyC, familyD, familyO3, familyO4, familyO6, familyO8, swingLegOf, legLeftFvg, orderOf, lthTurns, ltTurns, turnsOf, biasOf, internalOf, FAMILIES, R, C_CAP };
