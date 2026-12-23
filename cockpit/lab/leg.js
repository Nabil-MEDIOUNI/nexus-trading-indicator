// The leg as a trade (.claude/skills/blind-trial/references/legs.md): price broke structure, comes back, and goes on. The trader,
// 23 Dec 2026: "why didn't you just traded the A/B scenario itself? you know there's continuation, reversal, retracement". The
// continuation is JeaFx's (youtu.be/RvO3iQjXui0, 02:47 to 05:04, 17:26). On trial, no setup: only the lab reads it.
//
//   1 the break    a candle of the leg's timeframe closes over its last swing high. The leg runs from the lowest low since that
//                  high to the highest high so far. A new break draws a new leg
//   2 the return   price comes back to half of the leg or deeper, and no 15m candle closes under the leg's low (then it is over)
//   3 the turn     a 15m candle closes over the last 15m swing high before the low of the return
//   entry          "turn": a limit at half of the candles that turned, the stop under the low of the return, the target just
//                  before the leg's high (the next swing), so 1 to 3 and 1R or more
//                  "half": no wait for the turn, a limit at half of the leg from the break on, the stop under the leg's low, the
//                  target just before the next supply ("a risk entry", 03:13)
//
//   orders({ bars, from, use }), the same shape as lab/card.js, a sell is a buy on the market turned over
//   use: { tf: "1h" | "4h", entry: "turn" | "half" }
"use strict";
const M = require("../engine/map-events.js"), E = require("../engine/market.js"), Z = require("../engine/supply-demand.js"), C = require("./card.js"), { TF } = require("./reader.js");
const Q = TF["15m"], H = TF["1h"], LEG = Object.freeze({ tf: "1h", entry: "turn" });

function buys(bars, from, use) {
  const low = bars["15m"], big = bars[use.tf], ms = TF[use.tf], out = [], a15 = C.atrs(low), tops = C.swings(big, ms, true), highs = C.swings(low, Q, true), lows = C.swings(low, Q, false);
  const zones = [["1h", bars["1h"]], ["4h", bars["4h"]]].flatMap(([tf, b]) => Z.zones(b, TF[tf])).filter((z) => z.dir === -1);
  const inner = (tf) => M.events(bars[tf], tf, ["internal"]).filter((e) => e.kind === "choch" || e.kind === "bos").sort((a, b) => a.knownAt - b.knownAt);
  const breaks = { "1d": inner("1d"), "4h": inner("4h"), "1h": inner("1h") }, dirAt = (tf, t) => (breaks[tf].findLast((e) => e.knownAt <= t) || { dir: 0 }).dir;
  const ema = Object.fromEntries(["15m", "1h", "4h"].map((tf) => [tf, E.emaChannelSeries(bars[tf])])), emaAt = (tf, t) => { const k = C.count(bars[tf], TF[tf], t) - 1; return k < 0 ? 0 : ema[tf][k].state; };
  let leg = null, broke = -1;
  // from a while before, so a leg that stands at the start is known
  for (let i = C.count(low, Q, from - 5 * TF["1d"]); i < low.length; i++) {
    const c = low[i], t = c.time + Q;
    if (leg) {
      if (c.close < leg.lo) leg = null;
      else if (c.high > leg.hi) Object.assign(leg, { hi: c.high, back: Infinity, backAt: 0, done: false });
      else if (c.low <= leg.back) { leg.back = c.low; leg.backAt = c.time; }
    }
    let fresh = false;
    if (t % ms === 0) {
      const k = C.count(big, ms, t) - 1, b = big[k], top = b && b.time + ms === t ? tops.findLast((s) => s.knownAt <= b.time) : null;
      if (top && b.close > top.p && top.t !== broke && big[k - 1].close <= top.p) {
        broke = top.t; let lo = Infinity, hi = -Infinity; for (let j = top.i + 1; j <= k; j++) lo = Math.min(lo, big[j].low);
        for (let j = top.i; j <= k; j++) hi = Math.max(hi, big[j].high);
        leg = { lo, hi, line: top.p, t, back: Infinity, backAt: 0, done: false }; fresh = true;
      }
    }
    if (!leg || leg.done || t < from) continue;
    const half = (leg.lo + leg.hi) / 2, room = a15[i] / 10, now = C.minutes(t), open = now >= 480 && now < 1320; let order = null;
    if (use.entry === "half") {
      if (!fresh && t !== leg.t) continue;
      const z = zones.filter((x) => x.knownAt <= t && (x.brokenAt === null || x.brokenAt > t) && x.hi > half).sort((a, b) => a.lo - b.lo)[0];
      if (z) order = { entry: half, stop: leg.lo - room, target: z.lo - room };
    } else {
      if (!(leg.back <= half)) continue;
      const before = highs.findLast((h) => h.knownAt <= t && h.t < leg.backAt); if (!before || c.time < leg.backAt || !(c.close > before.p)) continue;
      const base = lows.findLast((s) => s.knownAt <= t && s.t >= leg.backAt), start = base ? base.i : low.findIndex((b) => b.time === leg.backAt); let top = -Infinity; for (let j = start; j <= i; j++) top = Math.max(top, low[j].high);
      leg.done = true; order = { entry: (low[start].low + top) / 2, stop: leg.back - room, target: leg.hi - room };
    }
    if (!order || !open || order.entry > c.close || !(order.target > c.close)) continue;
    const r = (order.target - order.entry) / (order.entry - order.stop); if (!(r >= 1)) continue;
    out.push({ t, way: "leg", dir: 1, bias: { "1w": 0, "1d": dirAt("1d", t), "4h": dirAt("4h", t) }, until: t + (1320 - now) * 60000, order: { ...order, r }, line: leg.line, low: leg.lo, high: leg.hi, back: leg.back === Infinity ? null : leg.back,
      facts: { deep: leg.back === Infinity ? null : (leg.hi - leg.back) / (leg.hi - leg.lo), ema15: emaAt("15m", t), ema1: emaAt("1h", t), ema4: emaAt("4h", t), internal1h: dirAt("1h", t), wait: (t - leg.t) / H } });
  }
  return out;
}
const orders = ({ bars, from, use }) => C.both(buys, bars, from, { ...LEG, ...use }).map((o) => (o.dir === 1 ? o : { ...o, high: -o.high, back: o.back === null ? null : -o.back }));
module.exports = { orders, LEG };
