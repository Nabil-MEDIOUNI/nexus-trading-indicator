// How the trader enters, and where his stop and target stand, as code. Measured from his own drawings, never from what others teach
// (.claude/skills/blind-trial/references/his-trades.md, his word of 23 Dec 2026: "we need accuracy and no mistakes. and setting SL and
// TP and where to enter need to be mastered"). On trial, no setup: only the lab and the playground read it.
//
//   1 the turn     on the 15m or the 4H, after a fall: a low, a bounce, a higher low, then a close over the bounce's high. That high is the line
//                  It counts only where Nexus writes a CHoCH or a BOS on that very close, and Nexus's level is the line. Only a CHoCH gives
//                  an order: a BOS goes on the way price already goes, no turn (24 Dec 2026)
//   2 the place    what carries the idea: a 1H or 4H zone or gap, known before the low, that price reached or all but reached
//   3 the reason   the 4H points the same way. Against it only once the low took yesterday's low and the 1H closed back over it. Taken
//                  but not closed back over yet is waited for: the turn is read again at each hour's close for four hours
//   4 the entry    one limit on the way back, at the line: both his trades were filled when price was back there. Only when the line
//                  pays less than 1R the next deeper one that does: the half from the higher low to the high of the break, or the near
//                  edge of the gap its candles left
//   5 the stop     a little of the risk behind the low, and behind the whole place once price was in it: one that lies over it
//                  and ends a little further counts with it (his SOL short stood over two gaps). Never behind a nearer small low.
//     a 4H turn    that changes the 4H's character is read from its last low before the close, not from the low of the whole fall. Its
//                  stop goes behind the whole place, touched or only near, and a 4H zone price was back in twice forbids nothing.
//                  So his Thursday short stood (24 Dec 2026)
//   6 the target   a little before the next 4H zone. A 1H zone on the way does not count: both his trades went past one, at 0.4R and
//                  at 0.8R. Nor does a 4H zone price was back in twice in the day before the turn's low: SOL had dipped twice into the nearer
//                  one, he aimed at the next. With no 4H zone within two daily ATRs, the last 4H swing high
//     a tall zone  over 1.25 average 4H candles is no edge to act on, the trade reads it as the picture draws it (engine/supply-demand.js
//                  near). Price standing inside a tall opposite one forbids nothing by itself: the closest smaller 1H or 4H zone inside it does, and
//                  that one is the target. The stop goes behind the part of a tall place price was in: the smaller zone that held the
//                  low, else half an average candle from its near edge, never nearer than the low. The trader, 24 Dec 2026, on a long
//                  the script left out inside a supply of 1.7 candles: "that was a clean position to take". A target zone met from outside
//                  keeps its near edge, as in both his trades
//   7 the order    1R or more, set from 08:00 to 22:00 Berlin, taken off at 22:00. Of the turns after 22:00 only the
//                  newest from a place counts at 08:00, with the order it had at its own close, when price has not been back to its entry since
//
//   turns({ bars, from, use }) -> every turn, oldest first, a sell is a buy on the market turned over:
//     { t, turnAt, tf, kind: "order" | "wait" | "skip", why, way, dir, line, low, higherLow, taken, place, facts, until, order }
//     place.part: what the stop stands behind when the place is a tall 4H zone, what is drawn of it
//     nexus: what Nexus wrote at the turn's close, its CHoCH or BOS with its level, or null
//   orders(...) the ones with an order alone, the shape lab/card.js gives
//   use: { on, back, near, gap, place, reason }
//     on      the timeframes a turn is read on. back: how many of its candles back the fall may have begun
//     near    how far price may stay off a place, in ATRs of the 4H
//     gap     the smallest gap, as a part of the price
//     place   false takes a turn anywhere, its stop behind the low. reason: false asks for no level and no bias
//     all     true says every CHoCH Nexus writes, the ones without a clean turn too, for the chart that tells the day
// Every turn is known at its t: later candles never change it (lab/tests/his-way.test.js).
"use strict";
const E = require("../engine/market.js"), M = require("../engine/map-events.js"), Z = require("../engine/supply-demand.js"), C = require("./card.js"), { TF } = require("./reader.js");

const Q = TF["15m"], H = TF["1h"], WAIT = 4 * H, OPEN = 8 * 60, SHUT = 22 * 60;
const HIS = Object.freeze({ on: ["15m", "4h"], back: 48, near: 0.25, gap: 0.001, place: true, reason: true, refine: true, nexus: true, all: false });
const STOP_ROOM = 0.02, TARGET_ROOM = 0.03; // of the risk: 2 percent behind the place, 2 to 4 before the zone, in both his trades
const FAR = 200;                           // candles of its timeframe: how far back a place is looked for, about what his picture holds
const REACH = 2;                            // daily ATRs: as far as a target may stand, hours to two days away
const JOIN = 0.25;                          // of the place's height: how much further another one may reach and still count with it
const EDGE = 1.25, PART = 0.5;              // average 4H candles: a zone up to EDGE is acted on whole, of a taller one without a smaller one inside its near PART
const LEFT = Z.LEFT;                        // of an ATR: how far price must leave a pause for a zone, the one the chart is drawn by
const TALL = Z.BASE;                         // ATRs of its timeframe: a taller one is an old wick, no place. His own target zone had 1.6
const SIZE = 2, BOUNCE = 1, RETURN = 0.6;    // ATRs of its timeframe: from the low to the line (his smallest 2.1), the last bounce, the way back to the
                                            // higher low (his smallest 0.62)

// the zones of one timeframe by his rule (engine/supply-demand.js baseOf): the whole pause, wicks included. A zone counts once price
// went half an ATR away from its near edge, and until a wick goes through its far edge: what rested there is taken. One that price
// made later inside an older one takes its place. Two blind readers drew 44 zones on six charts: this finds 34 of them, asking for a gap and
// a whole ATR found 19 (23 Dec 2026)
// Of several candles that could have come in before one that leaves, the earliest that gives no zone too tall: a reader took the clean
// pause inside a range where this gave nothing (24 Dec 2026). atr: another size of the average candle, for the drills
function pauses(bars, ms, left = LEFT, tall = TALL, atr = C.atrs(bars)) {
  const out = [], seen = new Set();
  for (let i = 1; i < bars.length - 1; i++) for (const dir of [1, -1]) {
    const g = Z.baseOf(bars, i, dir), key = g && dir * g.leaves;
    if (!g || seen.has(key) || g.hi - g.lo > tall * atr[g.leaves - 1]) continue;
    seen.add(key);
    const up = dir === 1, a = atr[g.leaves - 1];
    let knownAt = null, brokenAt = null;
    for (let k = g.leaves; k < bars.length && brokenAt === null; k++) {
      const c = bars[k], t = c.time + ms;
      if (up ? c.low < g.lo : c.high > g.hi) brokenAt = t;
      else if (knownAt === null && (up ? c.high - g.hi : g.lo - c.low) >= left * a) knownAt = t;
    }
    if (knownAt !== null) out.push({ dir, lo: g.lo, hi: g.hi, t: bars[g.from].time, end: bars[g.leaves].time, knownAt, brokenAt, sweptAt: brokenAt });
  }
  // over once a newer one inside it is known, never before
  for (const z of out) for (const y of out) if (y.dir === z.dir && y.t >= z.end && y.lo >= z.lo && y.hi <= z.hi && (z.brokenAt === null || y.knownAt < z.brokenAt)) z.brokenAt = y.knownAt;
  return out;
}

// the gaps of one timeframe that stand under price: a candle whose neighbours do not touch. Over once a candle closes under it
// Nexus calls it a gap from a tenth of a percent of the price (engine/fvg.js, minGapPct). A smaller one nobody sees on the chart: round 21
// put a stop behind one of 0.02. Prices of the market turned over are below zero
const LEAST = HIS.gap, isGap = (lo, hi, close, least) => hi > lo && (hi - lo) / Math.abs(close) >= least;
function gaps(bars, ms, least = LEAST) {
  const out = [];
  for (let i = 2; i < bars.length; i++) {
    const lo = bars[i - 2].high, hi = bars[i].low;
    if (!isGap(lo, hi, bars[i - 1].close, least)) continue;
    const end = bars.findIndex((b, k) => k > i && b.close < lo);
    out.push({ dir: 1, lo, hi, t: bars[i - 1].time, knownAt: bars[i].time + ms, brokenAt: end < 0 ? null : bars[end].time + ms });
  }
  return out;
}
const standing = (p, t) => p.knownAt <= t && (p.brokenAt === null || p.brokenAt > t);
const recent = (p, t) => p.t >= (Math.floor(t / TF[p.tf]) - FAR) * TF[p.tf]; // closed candles alone are counted
// how often price came into a zone over it, the candles oldest first. Out and back within an hour is one visit
function visits(z, bars) {
  let n = 0, left = -Infinity;
  bars.forEach((c, k) => { if (c.time < z.knownAt || c.high < z.lo) return; if (k - left > 4) n++; left = k; });
  return n;
}

// the turn that the candle i closed, or null: the newest bounce it closed over first. The bounce may start at the big low or at a
// higher low after it (his turn on chart 6 of the school did). The big low is the lowest since the top the fall began at
function turnAt(low, i, atr, back) {
  const c = low[i], first = Math.max(1, i - back);
  let higher = i, shut = -Infinity; // the lowest candle and the highest close between the bounce and this candle
  for (let k = i - 1; k > first; k--) {
    const line = low[k].high;
    if (k < i - 1 && line >= shut && line < c.close && line > low[k + 1].high) {
      let top = k, from = low[k].low;
      for (let j = k - 1; j >= first; j--) if (low[j].high > low[top].high) top = j;
      for (let j = k - 1; j >= top; j--) { from = Math.min(from, low[j].low); if (low[j].high > line) break; }
      let at = k; for (let j = k; j > top; j--) if (low[j].low < low[at].low) at = j;
      const rose = at < k && line >= low[k - 1].high;
      if (top < at && rose && line - low[at].low >= SIZE * atr && line - from >= BOUNCE * atr && line - low[higher].low >= RETURN * atr && low[higher].low > from) return { top, at, higher, line };
    }
    shut = Math.max(shut, low[k].close);
    if (higher === i || low[k].low < low[higher].low) higher = k;
  }
  return null;
}

// a swing high as backbone.md says it: not under the candle before it, over the one after it, known once that one closed
function tops(b, ms) {
  const out = [];
  for (let i = 1; i < b.length - 1; i++) if (b[i].high >= b[i - 1].high && b[i].high > b[i + 1].high) out.push({ t: b[i].time, p: b[i].high, knownAt: b[i + 1].time + ms, tf: "4h" });
  return out;
}

// where a buy's stop and target stand, one piece for every reader of an entry (this file's turns and lab/liquidity.js): 24 Dec 2026, a second
// reader was written beside this one and lost what his trades had taught it
//   placeOf(turn, t)                        the place that carries it. turn: { low, lowAt, whole }
//   orderAt(entry, turn, place, t, price)   { order } or { why, against }
function exits(bars, use = HIS) {
  const low = bars["15m"], atr = Object.fromEntries(["15m", "1h", "4h", "1d"].map((tf) => [tf, C.atrs(bars[tf])])), tops4 = tops(bars["4h"], TF["4h"]);
  const fits = (tf) => (z) => { const a = atr[tf][C.count(bars[tf], TF[tf], z.knownAt) - 1]; return z.hi - z.lo <= TALL * a; };
  const zones = ["1h", "4h"].flatMap((tf) => pauses(bars[tf], TF[tf]).map((z) => ({ ...z, tf, what: "zone" })));
  const places = [...zones.filter((z) => z.dir === 1), ...["1h", "4h"].flatMap((tf) => gaps(bars[tf], TF[tf], use.gap).filter(fits(tf)).map((g) => ({ ...g, tf, what: "gap" })))];

  // the place that carries the turn, or null. His word: the higher timeframe gives the place, so a 4H one comes before a 1H one, then one
  // price was in before one it only stood near: the stop belongs behind what price is in (rounds 14 and 15, 24 Dec 2026). A place
  // the low went through carries nothing (round 4). One that lies over it and ends a little further makes it longer,
  // of two 4H zones however much further: they are one place (24 Dec 2026, a short stopped at 102.33 under a supply drawn up to 103.03)
  function placeOf(turn, t) {
    const off = use.near * atr["4h"][C.count(bars["4h"], TF["4h"], t) - 1];
    const held = (p) => standing(p, t) || (p.sweptAt !== undefined && p.brokenAt > turn.lowAt && (p.sweptAt === null || p.sweptAt > t)); // a newer one inside it came after the low
    const there = places.filter((p) => p.knownAt <= turn.lowAt && recent(p, t) && held(p)), first = there.filter((p) => turn.low <= p.hi + off && turn.low >= p.lo).sort((a, b) => (b.tf === "4h") - (a.tf === "4h") || (turn.low <= b.hi) - (turn.low <= a.hi) || b.lo - a.lo)[0];
    if (!first) return null;
    const lo = Math.min(first.lo, ...there.filter((p) => p.hi > first.lo && p.lo < first.lo && (first.lo - p.lo <= JOIN * (first.hi - first.lo) || (p.tf === "4h" && first.tf === "4h" && p.what === "zone" && first.what === "zone"))).map((p) => p.lo));
    return { tf: first.tf, what: first.what, t: first.t, lo, hi: first.hi, own: first.lo, part: null, entered: turn.low <= first.hi };
  }

  // the order with its entry at one price: { order } or { why } there is none
  function orderAt(entry, turn, place, t, price) {
    const no = (why) => ({ why }), a4 = atr["4h"][C.count(bars["4h"], TF["4h"], t) - 1], tall = (z) => use.refine && !turn.whole && z.tf === "4h" && z.what === "zone" && z.hi - z.lo > EDGE * a4;
    const within = (z, dir) => zones.filter((x) => x.dir === dir && standing(x, t) && x.lo >= z.lo && x.hi <= z.hi && x.hi - x.lo <= EDGE * a4);
    let far = place && place.lo;
    if (place && tall(place)) { const held = within(place, 1).filter((x) => x.lo <= turn.low && x.hi >= turn.low).sort((a, b) => b.hi - b.lo - (a.hi - a.lo))[0]; far = held ? held.lo : place.hi - PART * a4; place.part = held ? { tf: held.tf, t: held.t, lo: held.lo, hi: held.hi } : { tf: place.tf, t: place.t, lo: far, hi: place.hi }; }
    const first = place && (place.entered || (turn.whole && place.tf === "4h")) ? Math.min(turn.low, far) : turn.low;
    if (entry > price) return no("no way back");
    const big = zones.filter((z) => z.tf === "4h" && recent(z, t) && standing(z, t)), past = (z) => low.slice(C.count(low, Q, z.knownAt), C.count(low, Q, t));
    const stop = first - STOP_ROOM * (entry - first), risk = entry - stop;
    const reach = REACH * atr["1d"][C.count(bars["1d"], TF["1d"], t) - 1], before = low.slice(C.count(low, Q, turn.lowAt - TF["1d"]), C.count(low, Q, turn.lowAt)); // the turn's own touches use nothing up
    // a tall one price stands in: the closest smaller supply inside it over the entry, or none. Then its near part counts, as it is drawn
    const seen = (z) => { if (!tall(z) || z.lo > price) return z; const x = within(z, -1).filter((y) => y.hi >= entry).sort((a, b) => a.lo - b.lo)[0]; return x ? { ...z, ...x } : { ...z, hi: z.lo + PART * a4 }; };
    const against = big.filter((z) => z.dir === -1).map(seen).filter((z) => z.dir === -1 && z.hi >= entry && z.lo - entry <= reach && !(turn.whole && z.lo <= entry && visits(z, before) >= 2)).sort((a, b) => a.lo - b.lo);
    const over = against.find((z) => z.lo <= entry); if (over) return { ...no("inside an opposite 4H zone"), against: { tf: over.tf, lo: over.lo, hi: over.hi, t: over.t } }; // which one, for the drawing
    const next = against.find((z) => visits(z, before) < 2);
    const last = next ? null : tops4.findLast((s) => s.knownAt <= t && s.p > price && recent(s, t) && low.slice(C.count(low, Q, s.t + TF["4h"]), C.count(low, Q, t)).every((c) => c.high <= s.p));
    if (!next && !(last && last.p - entry <= reach)) return no("nothing to aim at"); // a newest swing further than two daily ranges is none, never an older one instead
    const target = (next ? next.lo : last.p) - TARGET_ROOM * risk, r = (target - entry) / risk;
    if (!(r >= 1) || !(target > price)) return { ...no("under 1R"), goal: next ? { tf: next.tf, lo: next.lo, hi: next.hi, t: next.t } : null };
    const used = against.find((z) => z !== next && z.lo < (next ? next.lo : last.p)); // passed over: price came into it twice in the day before
    return { order: { entry, stop, target, r }, used: used ? { tf: used.tf, lo: used.lo, hi: used.hi, t: used.t } : null };
  }

  return { atr, placeOf, orderAt };
}

function buys(bars, from, use) {
  const low = bars["15m"], h1 = bars["1h"], { atr, placeOf, orderAt } = exits(bars, use), lows1 = C.swings(h1, H, false), out = [];
  const breaks = Object.fromEntries(["1d", "4h", "1h"].map((tf) => [tf, M.events(bars[tf], tf, ["internal"]).filter((e) => e.kind === "choch" || e.kind === "bos").sort((a, b) => a.knownAt - b.knownAt)]));
  const side = (tf, t) => (breaks[tf].findLast((e) => e.knownAt <= t) || { dir: 0 }).dir;
  // the levels the fall took: they stood under price at its top, or in the hour of its low. Yesterday is the day before the low's own:
  // a fall that began a day earlier had an older day's low under it, which is no level any more (round 4, 23 Dec 2026)
  const taken = (turn) => {
    const day = bars["1d"][C.count(bars["1d"], TF["1d"], turn.lowAt) - 1], near = [turn.topAt, turn.lowAt].map((t) => C.count(h1, H, t)).filter((k) => k > 0 && k < h1.length).flatMap((k) => C.levelsUnder(bars, lows1, k)).filter((l) => l.name !== "day");
    return [...(day && turn.top > day.low ? [{ name: "day", p: day.low }] : []), ...near].filter((l) => turn.low < l.p);
  };

  const inner4 = E.internalStructureSeries(bars["4h"], 1);
  // what Nexus writes on the chart at this close, up: { kind: "choch" | "bos", level, from }, or null. The turn is this file's own shape, so its
  // name is never made up here (the trader, 24 Dec 2026: "was a bos in 15min not a choch")
  const named = Object.fromEntries(use.on.map((tf) => [tf, new Map(M.events(bars[tf], tf, ["internal"]).filter((e) => e.dir === 1 && (e.kind === "choch" || e.kind === "bos")).map((e) => [e.knownAt, { kind: e.kind, level: e.level, from: e.pivotAt }]))]));
  const against = Object.fromEntries(use.on.map((tf) => [tf, new Set(M.events(bars[tf], tf, ["internal"]).filter((e) => e.dir === -1 && e.kind === "choch").map((e) => e.knownAt))]));
  const nexusAt = (tf, t) => named[tf].get(t) || null;

  // the turn the last closed candle of a timeframe made, in prices and times
  function turnOn(tf, t) {
    const b = bars[tf], i = C.count(b, TF[tf], t) - 1;
    if (i < use.back || b[i].time + TF[tf] !== t) return null;
    const x = turnAt(b, i, atr[tf][i], use.back);
    if (!x || b[i].low < b[x.at].low) return null; // the candle that closed over the line went under the low itself: it is the low now
    let high = -Infinity, gap = null;
    for (let k = x.higher; k <= i; k++) { high = Math.max(high, b[k].high); if (k >= x.higher + 2 && isGap(b[k - 2].high, b[k].low, b[k - 1].close, use.gap)) gap = b[k].low; }
    const whole = tf === "4h" && inner4[i].event && inner4[i].isChoch && inner4[i].dir === 1, at = whole ? x.higher : x.at;
    // only what stands on the chart: a close Nexus calls a CHoCH or a BOS, at the line Nexus drew. All four turns he traded or selected are one
    const nexus = nexusAt(tf, t); if (use.nexus && !(nexus && nexus.level > b[x.higher].low)) return null;
    const line = use.nexus ? nexus.level : x.line;
    return { tf, t, whole, nexus, topAt: b[x.top].time, top: b[x.top].high, lowAt: b[at].time, low: b[at].low, higherLow: b[x.higher].low, line, high, gap };
  }

  // what is said of a turn at t, price closed at `price`. byNight: as if his hours were open, for the turn that is asked again at 08:00
  function read(turn, t, price, byNight = false) {
    const now = C.minutes(t), place = placeOf(turn, t), hour = h1[C.count(h1, H, t) - 1], levels = taken(turn), back = levels.filter((x) => hour && hour.close > x.p);
    const bias = { "1w": 0, "1d": side("1d", t), "4h": side("4h", t) }, big = (x) => x.name === "day";
    const offers = [turn.line, ...[(turn.higherLow + turn.high) / 2, turn.gap].filter((p) => p !== null && p < turn.line && p > turn.higherLow).sort((a, b) => b - a)];
    const said = { t, readAt: t, turnAt: turn.t, tf: turn.tf, whole: turn.whole, nexus: turn.nexus, way: "his", dir: 1, line: turn.line, low: turn.low, lowAt: turn.lowAt, higherLow: turn.higherLow, half: (turn.higherLow + turn.high) / 2, gapAt: turn.gap, bias, taken: [...new Set(back.map((x) => x.name))], place, facts: { internal1h: side("1h", t), gap: turn.gap !== null } };
    const no = (why, kind = "skip", against = null) => ({ ...said, kind, why, against, order: null });

    if (use.nexus && turn.nexus.kind !== "choch") return no("a BOS, the change came before");
    if (use.place && !place) return no("no place");
    if (use.reason && bias["4h"] !== 1 && !back.some(big)) return levels.some(big) ? no("the hour has not closed back over the level", "wait") : no("against the 4H, yesterday's level not taken");
    if (!byNight && (now < OPEN || now >= SHUT)) return no("hours");
    if (turn.t !== t && price <= turn.line) return no("came back while it waited");
    const orders = offers.map((entry) => orderAt(entry, turn, place, t, price)), first = orders.find((o) => o.order) || orders[0];
    return first.order ? { ...said, kind: "order", why: null, until: t + (SHUT - now) * 60000, order: first.order } : no(first.why, "skip", first.against);
  }

  // a CHoCH Nexus writes without a clean low, bounce and higher low before it: it is said, never traded (24 Dec 2026)
  const bare = (tf, t, n) => ({ t, readAt: t, turnAt: t, tf, whole: false, nexus: n, way: "his", dir: 1, line: n.level, low: n.level, lowAt: n.from, higherLow: n.level, half: n.level, gapAt: null, bias: { "1w": 0, "1d": side("1d", t), "4h": side("4h", t) }, taken: [], place: null, facts: { internal1h: side("1h", t) }, kind: "skip", why: "no clean turn", against: null, order: null });

  const nightly = (t) => C.minutes(t) > SHUT || C.minutes(t) < OPEN; // closed after 22:00: an order of an earlier one ended that evening

  // each timeframe holds its newest turn while it waits
  const waits = {};
  let night = null; // the newest turn from a place that closed after 22:00: { turn, e }, e as it was read at its own close
  for (let i = C.count(low, Q, from); i < low.length; i++) {
    const c = low[i], t = c.time + Q, now = C.minutes(t);
    if (now === SHUT) night = null;
    if (now === OPEN && night) {
      // its order is the one it had then, nothing is asked anew. One that is over still stands before the older ones of the night
      const { turn, e } = night, since = low.slice(C.count(low, Q, e.t), i + 1), why = since.some((x) => x.low < turn.low) ? "its low was lost in the night"
        : e.order && since.some((x) => x.low <= e.order.entry) ? "came back in the night" : e.order && since.some((x) => x.high >= e.order.target) ? "reached the target in the night" : null;
      out.push({ ...e, t, night: true, ...(why ? { kind: "skip", why, order: null } : e.order ? { until: t + (SHUT - OPEN) * 60000 } : {}) });
      night = null;
    }
    if (C.count(bars["4h"], TF["4h"], t) < 1) continue;
    for (const tf of use.on) {
      const fresh = turnOn(tf, t), n = nexusAt(tf, t);
      if (use.all && !fresh && n && n.kind === "choch") out.push(bare(tf, t, n));
      let turn = fresh || waits[tf] || null;
      if (turn && use.nexus && !fresh && against[tf].has(t)) turn = null; // the character changed back while it waited: the idea is wrong
      if (turn && (c.low < turn.low || t - turn.t > WAIT)) turn = null;
      waits[tf] = turn;
      if (!turn || !(fresh || t % H === 0)) continue;
      const e = read(turn, t, c.close);
      if (e.kind !== "wait") waits[tf] = null;
      if ((now < OPEN || now > SHUT) && nightly(turn.t) && (e.place || !use.place)) night = { turn, e: read(turn, t, c.close, true) };
      if (fresh || e.kind !== "wait") out.push(e);
    }
  }
  return out;
}

const over = (b) => ({ time: b.time, open: -b.open, high: -b.low, low: -b.high, close: -b.close });
function turns({ bars, from, use }) {
  const u = { ...HIS, ...use }, down = Object.fromEntries(Object.entries(bars).map(([tf, b]) => [tf, b.map(over)]));
  const sells = buys(down, from, u).map((e) => ({
    ...e, dir: -1, line: -e.line, low: -e.low, higherLow: -e.higherLow, half: -e.half, gapAt: e.gapAt === null ? null : -e.gapAt,
    bias: Object.fromEntries(Object.entries(e.bias).map(([k, v]) => [k, -v || 0])), facts: { ...e.facts, internal1h: -e.facts.internal1h || 0 },
    against: e.against && { ...e.against, lo: -e.against.hi, hi: -e.against.lo },
    nexus: e.nexus && { ...e.nexus, level: -e.nexus.level },
    place: e.place && { ...e.place, lo: -e.place.hi, hi: -e.place.lo, own: -e.place.own, part: e.place.part && { ...e.place.part, lo: -e.place.part.hi, hi: -e.place.part.lo } },
    order: e.order && { entry: -e.order.entry, stop: -e.order.stop, target: -e.order.target, r: e.order.r },
  }));
  // of the night's two sides the newest turn stands, the other one is over
  const all = [...buys(bars, from, u), ...sells].sort((a, b) => a.t - b.t || b.turnAt - a.turnAt); // of two at one close the newer turn first
  return all.filter((e) => !e.night || !all.some((o) => o.night && o.t === e.t && o.turnAt > e.turnAt));
}
const orders = (ask) => turns(ask).filter((e) => e.kind === "order");
module.exports = { exits, over, turns, orders, gaps, pauses, HIS };

if (require.main === module) {
  let s = "";
  process.stdin.on("data", (x) => { s += x; }).on("end", () => {
    const ask = JSON.parse(s), bars = Object.fromEntries(Object.entries(ask.bars).map(([tf, l]) => [tf, l.map(([time, open, high, low, close]) => ({ time, open, high, low, close }))]));
    process.stdout.write(JSON.stringify(turns({ bars, from: ask.from, use: ask.use })));
  });
}
