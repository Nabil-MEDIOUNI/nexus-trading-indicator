// His clean setup, the change of character of the 4H or the daily, as a trade. His words, 21 Dec 2026: "you just draw a clean Fibonacci on
// that internal candles leg ... if you go down to the lower time frames, you'll see the price started to range, consolidate in the
// same place. Then you see a reversal on the lower time frames. That means the 4 hour is about to retrace. So we can trade that
// retracement to where the change of character happened, or to fair value gap, or to the 0.5 ... you can also trade the
// continuation ... What's important is waiting for the confirmation. Then if nothing shows, he skips it." On trial, no setup.
//
//   the leg     from the lowest low since the broken swing to the highest high so far. It lives until the next internal break of its
//               timeframe, a price under its low, or `life`
//   the levels  the price of the change of character, the near edge of a standing gap of the leg, the half of the leg
//   way "back"  price ranges at the leg's high (`range` long with no new high, never a quarter of the leg down), then the lower
//               timeframe changes character down: sell its close. Stop over the high. Target the nearest level that pays 1R
//   way "on"    price comes back to the first level, then the lower timeframe changes character up: buy its close. Stop under the low of
//               the way back. Target the leg's high, 1R or more. A new high before that: it went without us
//   confirm     false takes the first close in his hours without waiting: what the waiting is worth
//   orders({ bars, from, use: { tf, way, confirm } }) -> the shape of lab/card.js, one order a leg. Down is up turned over
"use strict";
const E = require("../engine/market.js"), C = require("./card.js"), W = require("./his-way.js"), { TF } = require("./reader.js");
const H = TF["1h"], OPEN = 8 * 60, SHUT = 22 * 60, STOP_ROOM = 0.02, TARGET_ROOM = 0.03, FLAT = 0.25;
const FRAMES = Object.freeze({ "4h": { low: "15m", range: 2 * H, life: 48 * H }, "1d": { low: "1h", range: 8 * H, life: 120 * H } });

function ups(bars, from, use) {
  const { low, range, life } = FRAMES[use.tf], big = bars[use.tf], small = bars[low], ms = TF[use.tf], step = TF[low], out = [];
  const breaks = E.internalStructureSeries(big, 1), turns = E.internalStructureSeries(small, 1), gaps = W.gaps(big, ms, 0);
  breaks.forEach((b, k) => {
    const known = big[k].time + ms;
    if (!b.event || !b.isChoch || b.dir !== 1 || known + life <= from) return;
    let at = k;
    for (let j = k; j >= b.pivotIdx; j--) if (big[j].low < big[at].low) at = j;
    const next = breaks.findIndex((x, j) => j > k && x.event), end = Math.min(known + life, next < 0 ? Infinity : big[next].time + ms), bottom = big[at].low, leg = gaps.filter((g) => g.t >= big[at].time);
    let high = -Infinity, highAt = 0, under = Infinity, back = false;
    for (let i = C.count(small, step, big[at].time); i < small.length; i++) {
      const c = small[i], t = c.time + step, went = c.high > high;
      if (t >= end) return;
      if (went) { if (back && use.way === "on") return; high = c.high; highAt = t; under = Infinity; back = false; } else under = Math.min(under, c.low);
      if (t <= known) continue;
      if (c.low < bottom) return;
      const levels = [b.level, (high + bottom) / 2, ...leg.filter((g) => g.knownAt <= t && (g.brokenAt === null || g.brokenAt > t)).map((g) => g.hi)].filter((p) => p < high).sort((x, y) => y - x);
      if (under <= levels[0]) back = true;
      const now = C.minutes(t), turn = turns[i], on = use.way === "on";
      if (t < from || now < OPEN || now >= SHUT || (use.confirm !== false && !(turn.event && turn.isChoch && turn.dir === (on ? 1 : -1)))) continue;
      const ready = on ? back : t - highAt >= range && under >= high - FLAT * (high - bottom), side = on ? 1 : -1, entry = c.close;
      if (!ready) continue;
      const far = on ? under : high, stop = far - side * STOP_ROOM * Math.abs(entry - far), risk = side * (entry - stop);
      if (!(risk > 0)) continue;
      const target = (on ? [high] : levels).map((p) => p - side * TARGET_ROOM * risk).find((p) => side * (p - entry) >= risk);
      if (target === undefined) continue;
      out.push({ t, price: entry, way: `${use.tf} ${use.way}`, dir: side, line: b.level, bias: { "1w": 0, "1d": 0, "4h": 0 }, until: t + (SHUT - now) * 60000, facts: { known, high, bottom }, order: { entry, stop, target, r: Math.abs(target - entry) / risk } });
      return;
    }
  });
  return out;
}

const orders = ({ bars, from, use }) => {
  const u = { tf: "4h", way: "back", confirm: true, ...use }, over = (x) => ({ time: x.time, open: -x.open, high: -x.low, low: -x.high, close: -x.close });
  const turned = ups(Object.fromEntries(Object.entries(bars).map(([tf, l]) => [tf, l.map(over)])), from, u);
  const back = (o) => ({ ...o, price: -o.price, dir: -o.dir, line: -o.line, facts: { ...o.facts, high: -o.facts.high, bottom: -o.facts.bottom }, order: { entry: -o.order.entry, stop: -o.order.stop, target: -o.order.target, r: o.order.r } });
  return [...ups(bars, from, u), ...turned.map(back)].sort((x, y) => x.t - y.t);
};
module.exports = { orders };
