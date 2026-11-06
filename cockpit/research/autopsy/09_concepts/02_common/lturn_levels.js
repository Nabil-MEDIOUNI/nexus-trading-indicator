// The chart levels the liquidity turn reads beyond the events' levels (docs/catalogue.json parts LTA and LTH, task 3.8): each
// level of a kind as one instance { id, name (the catalogue's code), levelKind, side (1 a high, above price, -1 a low), price,
// born, expire, touch }, born when the chart first draws it, its take the first 1m touch read through engine/level-ledger.js
// (the one reader of a level's state), null when it was not touched before it expired. Every instance is made by the engine's
// own reader of that kind, on the history's candles as they are (events.js reads its levels so), its state read on the 1m
// candles with the bad prints cut (the ledger of the context):
//   SW<tf>_high/_low  the swing points the chart draws (engine/market.js swingStructureSeries, length 10, as touches.js
//                     swingPointsOf), born at the close that confirms it, "the last swing": it expires when the next swing
//                     point of its side is confirmed. 5m, 15m, 1H, 4H, Daily
//   P1HH, P1HL        the previous 1H candle's high and low, born at its close, living one hour (as events.js P4HH)
//   FVG<tf>_above/_below  the FVG the chart draws (engine/fvg.js with engine/drawn.js FVG settings, the 0.25 ATR floor), its
//                     near edge: the bottom of a bearish gap (above price), the top of a bullish one, born at its third
//                     candle's close. 15m, 1H, 4H, Daily
//   SR<tf>_above/_below   an S/R channel the pine draws (engine/sr-channels.js, as features.js reads it at every candle),
//                     its near edge from the side price is on (engine/level-ledger.js channelTake), born when the pine
//                     first drew it or when price left a channel drawn around it. Its take counts only while the pine still
//                     draws it. 15m, 1H, 4H
//   LS<tf>_above/_below   a Liquidity Swings level (engine/liquidity-swings.js, as features.js reads it at every candle),
//                     born at the first close at which the pine draws it live. 15m, 1H, 4H
//   EQ<tf>_above/_below   equal highs (above) or lows (below) (engine/concepts.js equal events), born when known. 5m, 15m, 1H
// The pines are read at every candle from `since` on (the candles before only warm them), so the cost stays with the dates built.
"use strict";
const M = require("../../../../engine/market.js");
const FVG = require("../../../../engine/fvg.js");
const DR = require("../../../../engine/drawn.js");
const SR = require("../../../../engine/sr-channels.js");
const LQ = require("../../../../engine/liquidity-swings.js");
const C = require("../../../../engine/concepts.js");
const LG = require("../../../../engine/level-ledger.js");

const MIN = 60000, HOUR = 60 * MIN;
const TF_MS = { "5m": 5 * MIN, "15m": 15 * MIN, "1h": HOUR, "4h": 4 * HOUR, "1d": 24 * HOUR };
const SWING_LEN = 10;
// the kinds and their timeframes (docs/catalogue.json OTHER and SWINGS, the LTH levels)
const KINDS = {
  SW: ["5m", "15m", "1h", "4h", "1d"],
  FVG: ["15m", "1h", "4h", "1d"],
  SR: ["15m", "1h", "4h"],
  LS: ["15m", "1h", "4h"],
  EQ: ["5m", "15m", "1h"],
};
const codeOf = (kind, tf, side) => (kind === "SW" ? `SW${tf}_${side === 1 ? "high" : "low"}` : `${kind}${tf}_${side === 1 ? "above" : "below"}`);
// every code this file makes, in the catalogue's order (OTHER, then SWINGS), then P1HH and P1HL
const CODES = [];
for (const kind of ["FVG", "SR", "LS", "EQ"]) for (const tf of KINDS[kind]) CODES.push(codeOf(kind, tf, 1), codeOf(kind, tf, -1));
for (const tf of KINDS.SW) CODES.push(codeOf("SW", tf, 1), codeOf("SW", tf, -1));
CODES.push("P1HH", "P1HL");
const at = (bars, t) => { let lo = 0, hi = bars.length; while (lo < hi) { const m = (lo + hi) >> 1; if (bars[m].time < t) lo = m + 1; else hi = m; } return lo; };

// the take of a level born at `born`: its first touch, kept while it is before the level's expiry
function take(touch, tf, price, high, born, expire) {
  const t = touch(tf, price, high, born);
  return t != null && t < expire ? t : null;
}

function swings(bars, tf, touch, out) {
  const ms = TF_MS[tf], labels = M.swingStructureSeries(bars, SWING_LEN).labels;
  for (const side of [1, -1]) {
    const list = labels.filter((x) => (side === 1) === /^(HH|LH|High)$/.test(x.text));
    for (let q = 0; q < list.length; q++) {
      const born = bars[list[q].confirmedAt].time + ms, expire = q + 1 < list.length ? bars[list[q + 1].confirmedAt].time + ms : Infinity, price = list[q].price;
      out.push({ id: `${codeOf("SW", tf, side)}|${born}`, name: codeOf("SW", tf, side), levelKind: "swing", side, price, born, expire, touch: take(touch, tf, price, side === 1, born, expire) });
    }
  }
}

function prevHour(b1h, touch, out, horizon) {
  for (const b of b1h) {
    const born = b.time + HOUR;
    if (born > horizon) break;
    for (const [name, price, side] of [["P1HH", b.high, 1], ["P1HL", b.low, -1]]) out.push({ id: `${name}|${born}`, name, levelKind: "daily", side, price, born, expire: born + HOUR, touch: take(touch, "1h", price, side === 1, born, born + HOUR) });
  }
}

function fvgs(bars, tf, touch, out) {
  const S0 = DR.FVG, opt = { strongMult: S0.strongMult, lookback: S0.lookback, minGapPct: S0.minGapPct / 100 };
  for (const z of FVG.fvgs(bars, TF_MS[tf], opt)) {
    if (S0.minAtr > 0 && z.atr != null && z.hi - z.lo < S0.minAtr * z.atr) continue;
    const side = z.dir === -1 ? 1 : -1, price = side === 1 ? z.lo : z.hi, name = codeOf("FVG", tf, side);
    out.push({ id: `${name}|${z.knownAt}`, name, levelKind: "chart", side, price, born: z.knownAt, expire: Infinity, touch: take(touch, tf, price, side === 1, z.knownAt, Infinity) });
  }
}

// the channels the pine draws at each candle from k0 on (features.js srList), each new one once
function channels(bars, tf, touch, b5, k0, out) {
  const ms = TF_MS[tf], lists = new Map();
  const chansAt = (k) => { if (!lists.has(k)) lists.set(k, k < 40 ? [] : SR.srChannels(bars.slice(Math.max(0, k - 330), k + 1)).map((c) => ({ lo: c.bottom, hi: c.top }))); return lists.get(k); };
  const drawn = (k, c) => chansAt(k).some((q) => q.lo === c.lo && q.hi === c.hi);
  const start = Math.max(1, k0);
  for (let k = start; k < bars.length; k++) {
    for (const c of chansAt(k)) {
      // a channel already drawn at the first candle read is read too: channelTake walks back to the close that first drew it
      if (k > start && drawn(k - 1, c)) continue;
      const x = LG.channelTake(c, k, bars, ms, chansAt, touch, tf, b5);
      if (!x) continue;
      const side = x.high ? 1 : -1, name = codeOf("SR", tf, side);
      // the take counts while the pine still draws the channel: at the last candle closed by the take
      let t = x.t;
      if (t != null) { const kk = at(bars, t - ms + 1) - 1; if (kk < k || !drawn(kk, c)) t = null; }
      out.push({ id: `${name}|${x.born}|${c.lo}|${c.hi}`, name, levelKind: "chart", side, price: x.price, born: x.born, expire: Infinity, touch: t });
    }
  }
}

// the Liquidity Swings levels drawn live at each candle from k0 on (features.js pinesAt lq), each born at its first such close
function liquidity(bars, tf, touch, k0, out) {
  const ms = TF_MS[tf], seen = new Set();
  for (let k = Math.max(60, k0); k < bars.length; k++) {
    for (const l of LQ.liquiditySwings(bars.slice(Math.max(0, k - 400), k + 1)).levels) {
      if (!l.live) continue;
      const key = `${l.high}|${l.y}|${l.t1}`;
      if (seen.has(key)) continue;
      seen.add(key);
      // the pine colours a level some candles after its pivot is confirmed: a wick that reached it in between used it before the
      // chart drew it, so it is never taken
      const side = l.high ? 1 : -1, name = codeOf("LS", tf, side), born = bars[k].time + ms, confirmed = l.t1 + (LQ.SETTINGS.length + 1) * ms, t = touch(tf, l.y, l.high, confirmed);
      out.push({ id: `${name}|${born}|${l.y}`, name, levelKind: "chart", side, price: l.y, born, confirmed, expire: Infinity, touch: t != null && t >= born ? t : null });
    }
  }
}

function equals(bars, tf, touch, out) {
  for (const e of C.events(bars, tf, ["equal"])) {
    const side = e.kind === "eqh" ? 1 : -1, name = codeOf("EQ", tf, side);
    out.push({ id: `${name}|${e.knownAt}`, name, levelKind: "chart", side, price: e.level2, born: e.knownAt, expire: Infinity, touch: take(touch, tf, e.level2, side === 1, e.knownAt, Infinity) });
  }
}

// the instances of the codes wanted. o: { bars: { "5m", "15m", "1h", "4h", "1d" } the history's candles oldest first, b5 the 5m
// candles the ledger reads (rebuilt where a bad print was cut), minutes(a, z) the cut 1m candles of [a, z), since (ms: the pines
// are read at the candles closing from then on), horizon (ms: nothing born after it), codes (a Set, every code when left out) }.
// Returns the instances, oldest born first
function instancesOf(o) {
  const want = (kind, tf) => !o.codes || o.codes.has(codeOf(kind, tf, 1)) || o.codes.has(codeOf(kind, tf, -1));
  const bars = o.bars, out = [], horizon = o.horizon == null ? Infinity : o.horizon;
  const own = {};
  for (const tf of ["15m", "1h", "4h", "1d"]) if (bars[tf] && bars[tf].length) own[tf] = bars[tf];
  const touch = LG.multi(own, o.b5, o.minutes);
  const k0 = (b, tf) => at(b, (o.since == null ? -Infinity : o.since) - TF_MS[tf]);
  for (const tf of KINDS.SW) if (want("SW", tf) && bars[tf]) swings(bars[tf], tf, touch, out);
  for (const tf of KINDS.FVG) if (want("FVG", tf) && bars[tf]) fvgs(bars[tf], tf, touch, out);
  for (const tf of KINDS.SR) if (want("SR", tf) && bars[tf]) channels(bars[tf], tf, touch, o.b5, k0(bars[tf], tf), out);
  for (const tf of KINDS.LS) if (want("LS", tf) && bars[tf]) liquidity(bars[tf], tf, touch, k0(bars[tf], tf), out);
  for (const tf of KINDS.EQ) if (want("EQ", tf) && bars[tf]) equals(bars[tf], tf, touch, out);
  if ((!o.codes || o.codes.has("P1HH") || o.codes.has("P1HL")) && bars["1h"]) prevHour(bars["1h"], touch, out, horizon);
  return out.filter((x) => x.born <= horizon && (!o.codes || o.codes.has(x.name))).sort((a, b) => a.born - b.born || (a.id < b.id ? -1 : 1));
}

module.exports = { instancesOf, codeOf, CODES, KINDS, SWING_LEN };
