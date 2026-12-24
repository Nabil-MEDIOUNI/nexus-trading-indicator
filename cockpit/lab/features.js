// What Nexus shows at a turn, each as one question with yes or no. The trader, 23 Dec 2026: "find what nexus features to use to help
// find the entry and Sl/Tp", "know when to skip the day and when to take the trade". The list was written before any of it was
// counted (lab/feature_count.py), so no question is there because it once looked good.
//
//   reader(bars, dir) -> (turn) -> { name: true | false }     turn: one of lab/his-way.js, dir its side, gap: its smallest gap
//   LIST              -> [[name, what it asks of a buy]]      a sell is asked the same on the market turned over
// Only candles closed at the turn's t are read: later ones change no answer (lab/tests/features.test.js).
"use strict";
const E = require("../engine/market.js"), M = require("../engine/map-events.js"), C = require("./card.js"), W = require("./his-way.js"), { TF } = require("./reader.js");
const Q = TF["15m"], H = TF["1h"], DAY = TF["1d"];

const LIST = Object.freeze([
  ["place4h", "the low stands at a 4H zone or gap"],
  ["place1h", "the low stands at a 1H zone or gap and at no 4H one"],
  ["zone", "the place is a zone and no gap"],
  ["entered", "price went into the place, not only near it"],
  ["tookDay", "the fall took yesterday's low and an hour closed back over it"],
  ["took4h", "the same with the last 4H candle's low"],
  ["tookSwing", "the same with a 1H swing low"],
  ["tookWeek", "the same with last week's low"],
  ["tookSession", "the same with the low of the last finished session (Asia, London, New York)"],
  ["tookEqual", "the same with equal lows of the 1H"],
  ["tookAny", "any of these"],
  ["bias1w", "the weekly internal structure points up"],
  ["bias1d", "the daily internal structure points up"],
  ["bias4h", "the 4H internal structure points up"],
  ["bias1h", "the 1H internal structure points up"],
  ["swing4h", "the 4H swing structure points up"],
  ["ema15", "15m: price over both EMAs, the fast over the slow"],
  ["ema1h", "1H: the same"],
  ["ema4h", "4H: the same"],
  ["ema1d", "daily: the same"],
  ["london", "the turn closed in the London kill zone"],
  ["nyam", "in the New York morning kill zone"],
  ["nypm", "in the New York afternoon kill zone"],
  ["killzone", "in any of the three"],
  ["gap", "the candles of the turn left a gap"],
  ["choch", "the 15m internal structure changed to up between the low and the close"],
  ["cheap", "the entry stands in the lower half of yesterday's range"],
  ["spent", "today already moved a whole average day"],
  ["volume", "the closing candle had 1.5 times the volume of the 20 before it"],
  ["big", "from the low to the line three average candles or more"],
  ["far", "the target pays 2R or more"],
  ["chop", "the last 24 closed hours went nowhere: from the first to the last close less than a tenth of all their steps added up"], // written 24 Dec 2026, before its count
  ["meet", "the line, the edge of the gap and the half stand within a quarter of an average candle"], // these two too
  ["second", "an earlier turn stood at the same 4H place and this low went under its low"],
]);

// 25 closes, 24 steps: how much of the way led anywhere. A walk without direction keeps about a fifth
function chopped(b) {
  const c = b.map((x) => x.close), way = c.slice(1).reduce((x, p, i) => x + Math.abs(p - c[i]), 0);
  return b.length === 25 && way > 0 && Math.abs(c.at(-1) - c[0]) < way / 10;
}

const over = (b) => ({ ...b, open: -b.open, high: -b.low, low: -b.high, close: -b.close });

function reader(given, dir, gap = W.HIS.gap) {
  const bars = dir === 1 ? given : Object.fromEntries(Object.entries(given).map(([tf, b]) => [tf, b.map(over)]));
  const low = bars["15m"], h1 = bars["1h"], lows1 = C.swings(h1, H, false), once = {};
  const kept = (name, make) => (once[name] ||= make());
  const last = (tf, t) => C.count(bars[tf], TF[tf], t) - 1;
  const inner = (tf) => kept(`inner ${tf}`, () => M.events(bars[tf], tf, ["internal"]).filter((e) => e.kind === "choch" || e.kind === "bos").sort((a, b) => a.knownAt - b.knownAt));
  const side = (tf, t) => (inner(tf).findLast((e) => e.knownAt <= t) || { dir: 0 }).dir;
  const ema = (tf, t) => { const k = last(tf, t); return k >= 0 && kept(`ema ${tf}`, () => E.emaChannelSeries(bars[tf]))[k].state === 1; };
  const swing = (t) => { const k = last("4h", t), s = kept("swing", () => E.swingStructureSeries(bars["4h"], 10)); return k >= 0 && s[k].bias === 1; };
  const equals = kept("equal", () => M.events(h1, "1h", ["equal"]).filter((e) => e.kind === "eql"));
  const sessions = kept("sessions", () => E.tagSessions(low).filter((g) => g.sess !== "NYLunch").map((g) => ({ end: g.bars.at(-1).time + Q, low: Math.min(...g.bars.map((b) => b.low)) })));
  const range = kept("range", () => C.atrs(bars["1d"])), size = kept("size", () => ({ "15m": C.atrs(low), "4h": C.atrs(bars["4h"]) }));

  // every turn the market made on this side, with its place: what a second one at the same place is asked against
  const turns = () => kept("turns", () => W.turns({ bars, from: low[0].time, use: { gap, place: false, reason: false } }).filter((e) => e.dir === 1 && e.place && e.place.tf === "4h"));

  return (turn) => {
    const s = dir, t = turn.t, price = (p) => s * p, at = price(turn.low), entry = price(turn.order.entry);
    const hour = h1[C.count(h1, H, t) - 1], day = bars["1d"][last("1d", t)], week = bars["1w"][last("1w", t)], k = last("15m", t);
    // a level the fall took: it stood under the open of the low's own hour, the low went under it, and the last closed hour is over it
    const before = C.count(h1, H, turn.lowAt), was = h1[Math.min(before, h1.length - 1)].open;
    const took = (p) => p !== undefined && p !== null && at < p && was > p && hour.close > p;
    const under = before > 0 && before < h1.length ? C.levelsUnder(bars, lows1, before) : [], named = (name) => under.some((l) => l.name === name && took(l.p));
    const session = sessions.findLast((x) => x.end <= turn.lowAt), equal = equals.filter((e) => e.knownAt <= turn.lowAt && e.knownAt > t - 5 * DAY);
    const oldWeek = bars["1w"][last("1w", turn.lowAt)], now = E.sessionOf(t - 1);
    const a = size[turn.tf][last(turn.tf, t)], today = low.slice(C.count(low, Q, t - (t % DAY)), k + 1), base = low.slice(Math.max(0, k - 20), k), usual = base.reduce((x, c) => x + c.volume, 0) / base.length;
    const got = {
      place4h: !!turn.place && turn.place.tf === "4h", place1h: !!turn.place && turn.place.tf === "1h",
      zone: !!turn.place && turn.place.what === "zone", entered: !!turn.place && turn.place.entered,
      tookDay: named("day"), took4h: named("4h"), tookSwing: named("swing"), tookWeek: !!oldWeek && took(oldWeek.low),
      tookSession: !!session && took(session.low), tookEqual: equal.some((e) => took(Math.min(e.level1, e.level2))),
      bias1w: !!week && side("1w", t) === 1, bias1d: side("1d", t) === 1, bias4h: side("4h", t) === 1, bias1h: side("1h", t) === 1, swing4h: swing(t),
      ema15: ema("15m", t), ema1h: ema("1h", t), ema4h: ema("4h", t), ema1d: ema("1d", t),
      london: now === "London", nyam: now === "NYAM", nypm: now === "NYPM", killzone: ["London", "NYAM", "NYPM"].includes(now),
      gap: turn.facts.gap, choch: inner("15m").some((e) => e.kind === "choch" && e.dir === 1 && e.knownAt > turn.lowAt && e.knownAt <= t),
      cheap: entry < (day.high + day.low) / 2, spent: today.length > 0 && Math.max(...today.map((c) => c.high)) - Math.min(...today.map((c) => c.low)) >= range[last("1d", t)],
      volume: usual > 0 && low[k].volume >= 1.5 * usual, big: price(turn.line) - at >= 3 * a, far: turn.order.r >= 2, chop: chopped(h1.slice(0, C.count(h1, H, t)).slice(-25)),
    };
    const three = [turn.line, turn.half, turn.gapAt], edge = turn.place && (s === 1 ? turn.place.hi : -turn.place.lo);
    got.meet = turn.gapAt !== null && Math.max(...three) - Math.min(...three) <= a / 4;
    got.second = got.place4h && turns().some((e) => e.turnAt < turn.lowAt + TF[turn.tf] && e.low > at && e.place.hi === edge);
    got.tookAny = got.tookDay || got.took4h || got.tookSwing || got.tookWeek || got.tookSession || got.tookEqual;
    return got;
  };
}
module.exports = { reader, LIST, chopped };
