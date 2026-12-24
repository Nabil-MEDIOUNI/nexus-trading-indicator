// How price turns at liquidity, read candle by candle on the 5m and the 15m. The trader, 24 Dec 2026: "liquidity is the V shape they create
// then they generate a choch ... a FVG was shown and wait for price to mitigate it". A buy is the same on the market turned over:
//   1 level    a high that rested there: last week's, yesterday's, the last 4H candle's, a finished session's, equal highs, a swing high.
//              One counts until the first candle trades through it
//   2 taken    price came into a supply zone, or the run up since the last CHoCH up traded through it. The highest wick is the point of the V
//   3 back     a candle closed under the level again
//   4 choch    Nexus writes a CHoCH down on this timeframe
//   5 return   an order waits where price comes back to. His three places (23 Dec 2026: "wait for the price to come back to the same level
//              of the choch line, or ... FVG ... or Fibb ... 0.5 ... it'll be perfect if all sit in the same place"): the near edge of the
//              gap, then the CHoCH line, then 0.5 of the leg: the first that is outside a 4H zone against it and pays 1R. The gap is by
//              Nexus' own rule, a strong candle whose neighbours do not touch, found here, the chart's layer stays off. The order stands
//              at the CHoCH's close: his SOL short was filled two minutes after it. A gap left later, before price came back, moves the
//              order there (the same CHoCH told again, moved: true): 24 Dec 2026, "better entry could have been here where a FVG was
//              shown". order.with names the other places that lie within half an average candle of it.
//              The stop behind the point of the V and the place it stands in, the target before the next 4H zone, both by the one piece
//              that learned them from his trades (exits in his-way.js)
// 2 to 4 may come in any order after the point. The last one makes it ready. A higher point, a CHoCH the other way or a close through the
// gap ends the story. What only weighs is a fact and forbids nothing: the 4H zone at the point, the EMAs, the swing, the bias, the hour.
//
//   stories({ bars, from, tfs }) -> [{ t, tf, dir, choch, point, taken, gap, missing, facts, order, why }], oldest first
//     t        when it was ready, or when the CHoCH closed for one that never was. missing: what it never had
//     order    { entry, stop, target, r, until } or null with why
//     v        the shape of the turn: { word: "V" | "small" | "slow back" | "slow in" | "wide" | "U", depth, in, out, ... } (v-shape.js)
//     moved    true: the order of this CHoCH, told before and not filled, now waits at a gap left since
//     since    when it was ready in the night, for one that still stood at 08:00: t is 08:00 then
//     good     what makes it a strong one, of five: a big level (a session's or more), a 4H zone, a kill zone, force (a gap or a true V)
//              and the 4H structure with it. It ranks, it forbids nothing: his own SOL short had no gap, no clean V and no kill zone
// Closed candles alone are read, and a later one never changes a story already told as ready (lab/tests/liquidity.test.js).
"use strict";
const E = require("../engine/market.js"), M = require("../engine/map-events.js"), O = require("../engine/nexus-overlay.js"), C = require("./card.js"), W = require("./his-way.js"), V = require("./v-shape.js");
const TF = { "5m": 300000, ...require("./reader.js").TF };
const OPEN = 8 * 60, SHUT = 22 * 60;
const BIG = /week|yesterday|equal|Asia|London|New York/;
const PERIODS = [["1w", "last week's high", "last week's low"], ["1d", "yesterday's high", "yesterday's low"], ["4h", "the last 4H high", "the last 4H low"]];
const NAMES = Object.fromEntries(O.SETTINGS.sessions.map((s) => [s.key, s.name]));

// every level price could take on one side, with when it was known and when the first candle of this timeframe traded through it
function levels(bars, tf, dir) {
  const low = bars[tf], ms = TF[tf], up = dir === -1, side = up ? "high" : "low", list = [], add = (name, p, at, knownAt, until = Infinity, since = null) => list.push({ name, p, at, knownAt, until, since });
  for (const [of, high, under] of PERIODS) (bars[of] || []).forEach((c) => add(up ? high : under, c[side], c.time, c.time + TF[of], c.time + 2 * TF[of]));
  const quarter = M.events(bars["15m"], "15m", ["session", "equal", "swing"]);
  for (const e of quarter) {
    if (e.kind === "session") add(`the ${NAMES[e.key]} ${side}`, e[side], up ? e.highAt : e.lowAt, e.knownAt, Infinity, e.end);
    else if (e.kind === (up ? "eqh" : "eql")) add(up ? "equal highs" : "equal lows", up ? Math.max(e.level1, e.level2) : Math.min(e.level1, e.level2), e.drawnAt, e.knownAt);
    else if (e.kind === "swing" && e.side === side) add(`a 15m swing ${side}`, e.price, e.drawnAt, e.knownAt);
  }
  for (const l of list) {
    // a session's line runs from its last candle on, and a touch at the price ends it, as the chart draws it. The first candle after the session
    // was left out here, and it takes one line in six (24 Dec 2026, 14,407 of 84,100). Any other level is taken by a price past it
    const first = l.since == null ? C.count(low, ms, l.knownAt) : low.findIndex((c) => c.time >= l.since), hit = l.since == null ? (p) => p > 0 : (p) => p >= 0;
    let k = first < 0 ? low.length : first; while (k < low.length && !hit(up ? low[k].high - l.p : l.p - low[k].low)) k++;
    l.takenAt = k === low.length || low[k].time >= l.until ? null : low[k].time;
    if (l.takenAt - l.knownAt > TF["1d"] && l.name.startsWith("the ") && !/last 4H/.test(l.name)) l.name = l.name.replace("the ", "an older "); // not today's or yesterday's session
  }
  return list.filter((l) => l.takenAt !== null);
}

function onOne(bars, from, tf, sides) {
  const low = bars[tf], ms = TF[tf], out = [], inner = {}, ema = {}, atr = C.atrs(low);
  for (const k of new Set([tf, "15m", "1h", "4h", "1d"])) { inner[k] = M.events(bars[k], k, ["internal"]); ema[k] = E.emaChannelSeries(bars[k]); }
  const swing = Object.fromEntries([tf, "1h"].map((k) => [k, M.events(bars[k], k, ["swing"]).filter((e) => e.kind === "bias")])), gaps = M.events(low, tf, ["fvg"]);
  const last = (list, t) => (list.findLast((e) => e.knownAt <= t) || { dir: 0 }).dir, emaAt = (k, t) => { const i = C.count(bars[k], TF[k], t) - 1; return i < 0 ? 0 : ema[k][i].state; };
  const breaks = inner[tf].filter((e) => e.kind === "choch");
  const rest = { 1: levels(bars, tf, 1), "-1": levels(bars, tf, -1) };

  for (const e of breaks) {
    const d = e.dir, s = (p) => d * p, before = breaks.findLast((x) => x.dir === -d && x.knownAt < e.knownAt); // s: higher is better for the trade
    if (!before || e.knownAt < from) continue;
    const worst = (c) => (d === 1 ? c.low : c.high), first = low.findIndex((c) => c.time === before.pivotAt), shut = C.count(low, ms, e.knownAt);
    let at = first; for (let k = first; k < shut; k++) if (s(worst(low[k])) <= s(worst(low[at]))) at = k;
    const point = { t: low[at].time, p: worst(low[at]) }, turned = breaks.find((x) => x.dir === -d && x.knownAt > e.knownAt);
    const taken = rest[d].filter((l) => l.takenAt >= low[first].time && l.takenAt <= point.t && s(point.p) < s(l.p)); // a touch alone ends a line and sweeps nothing
    const mine = gaps.filter((g) => g.kind === "fvg" && g.dir === d && g.drawnAt >= point.t), over = new Set();
    // a V is one only where price swept a level the chart draws or came into a supply or demand zone (24 Dec 2026). A 15m swing alone is neither
    const side = { exits: sides[d], turn: { low: d * point.p, lowAt: point.t, whole: false } }; side.place = side.exits.placeOf(side.turn, e.knownAt);
    const inZone = !!(side.place && side.place.entered && side.place.what === "zone"), swept = taken.filter((l) => !/15m swing/.test(l.name)), needs = inZone ? null : swept;
    const v = V.shape(low, at, shut - 1, e.level, d, atr[at]);
    let got = null, gap = null;
    // the moment the last of the four is there
    for (let i = at; i < low.length; i++) {
      const c = low[i], t = c.time + ms;
      if (i >= shut && (s(worst(c)) < s(point.p) || (turned && turned.knownAt <= t))) break;
      for (const g of mine) if (c.time >= g.knownAt && s(worst(c)) <= s(d === 1 ? g.hi : g.lo)) over.add(g); // price came back to it: mitigated, used up (24 Dec 2026)
      if (i < shut - 1) continue; // a gap price came back to before the CHoCH is used up too
      gap = mine.findLast((g) => g.knownAt <= t && !over.has(g)) || null;
      if (!needs || needs.some((l) => s(c.close) > s(l.p))) { got = { i, t }; break; }
    }
    // ready in the night: the one that still stands at 08:00 is his at 08:00 (24 Dec 2026: a clean short of 07:15 was never told)
    const best = (n) => Math.max(...low.slice(at, n + 1).map((c) => s(d === 1 ? c.high : c.low))); // the furthest price of the leg by a candle
    const places = (n, gap) => [...(gap ? [["gap", d === 1 ? gap.hi : gap.lo]] : []), ["line", e.level], ["half", d * ((s(point.p) + best(n)) / 2)]].filter(([, p]) => s(low[n].close) > s(p));
    const early = got && C.minutes(got.t) < OPEN ? got.t + (OPEN - C.minutes(got.t)) * 60000 : null;
    if (early && low.at(-1).time + ms >= early) {
      const n = C.count(low, ms, early), night = low.slice(got.i + 1, n), near = (places(n - 1, gap)[0] || [0, low[n - 1].close])[1];
      if (!(turned && turned.knownAt <= early) && night.every((c) => s(worst(c)) >= s(point.p) && s(worst(c)) > s(near))) got = { i: n - 1, t: early, since: got.t };
    }
    const tell = (got, gap, moved) => {
    const t = got ? got.t : e.knownAt, close = low[C.count(low, ms, t) - 1].close, back = taken.filter((l) => s(close) > s(l.p));
    const missing = !needs ? [] : needs.length ? (needs.some((l) => s(close) > s(l.p)) ? [] : ["back"]) : ["taken"];
    if (!got && !missing.length) missing.push("held"); // a later candle broke the point before price closed back
    side.place = side.exits.placeOf(side.turn, t);
    const p = side.place && side.place.entered ? side.place : null, place = p && { tf: p.tf, what: p.what, lo: d === 1 ? p.lo : -p.hi, hi: d === 1 ? p.hi : -p.lo, t: p.t };
    const facts = {
      place, killzone: E.sessionOf(t), ema: d * emaAt(tf, t) || 0, swing: d * last(swing[tf], t) || 0,
      "15m": d * last(inner["15m"], t) || 0, "1h": d * last(inner["1h"], t) || 0, "4h": d * last(inner["4h"], t) || 0, "1d": d * last(inner["1d"], t) || 0,
      leg: Math.abs(e.level - point.p) / atr[at],
    };
    const good = [back.some((l) => BIG.test(l.name)) && "level", place && "place", facts.killzone && "killzone", ((got && gap) || v.word === "V") && "force", facts["4h"] === 1 && "bias"].filter(Boolean);
    const story = { t, tf, dir: d, choch: { t: e.knownAt, level: e.level, from: e.pivotAt }, point, from: low[first].time, taken: back.length ? back.map(({ name, p, at: a, takenAt }) => ({ name, p, at: a, takenAt })) : [], v, gap: got && gap ? { lo: gap.lo, hi: gap.hi, t: gap.drawnAt, knownAt: gap.knownAt } : null, missing, facts, good, since: got && got.since ? got.since : null, moved, order: null, why: null };
    const all = { ...story, ...(got ? plan(story, close, t, places(got.i, gap), atr[at], side) : { why: "not ready" }) };
    const part = place && side.place.part; // of a tall zone the part the stop stands behind, known once the order is asked
    if (part) place.part = d === 1 ? { lo: part.lo, hi: part.hi } : { lo: -part.hi, hi: -part.lo };
    return all;
    };
    const told = tell(got, gap, false); out.push(told);
    if (!told.order || told.order.at === "gap") continue;
    // the order waits elsewhere: a gap left before price is back moves it there, once
    for (let i = got.i + 1; i < low.length; i++) {
      const c = low[i], t = c.time + ms;
      if (t > told.order.until || s(worst(c)) <= s(told.order.entry) || s(d === 1 ? c.high : c.low) >= s(told.order.target) || s(worst(c)) < s(point.p) || (turned && turned.knownAt <= t)) break;
      const late = mine.find((g) => g.knownAt === t), next = late && tell({ i, t }, late, true);
      if (next && next.order && next.order.at === "gap") { out.push(next); break; }
    }
  }
  return out;
}

// the order where price comes back to, or why there is none. The stop and the target are lab/his-way.js' own, learned from his trades
function plan(e, close, t, places, atr, side) {
  const d = e.dir, now = C.minutes(t);
  if (now < OPEN || now >= SHUT) return { why: "hours" };
  if (!places.length || (e.gap && places[0][0] !== "gap")) return { why: "price is back already" };
  const { exits, turn, place } = side, flip = (z) => (z ? { ...z, lo: d === 1 ? z.lo : -z.hi, hi: d === 1 ? z.hi : -z.lo } : null);
  let first = null;
  for (const [at, entry] of places) {
    const got = exits.orderAt(d * entry, turn, place, t, d * close), o = got.order;
    if (!o) { first ??= { why: got.why, goal: flip(got.against || got.goal) }; continue; }
    return { used: flip(got.used), order: { entry, stop: d * o.stop, target: d * o.target, r: o.r, until: t + (SHUT - now) * 60000, at, with: places.filter(([k, p]) => k !== at && Math.abs(p - entry) <= atr / 2).map(([k]) => k) } };
  }
  return first;
}

const stories = ({ bars, from, tfs = ["15m", "5m"] }) => {
  const down = Object.fromEntries(Object.entries(bars).map(([tf, b]) => [tf, b.map(W.over)])), sides = { 1: W.exits(bars), "-1": W.exits(down) }; // a sell is a buy on the market turned over
  return tfs.filter((tf) => bars[tf]).flatMap((tf) => onOne(bars, from, tf, sides)).sort((a, b) => a.t - b.t || (a.tf < b.tf ? -1 : 1));
};
module.exports = { stories, levels };

if (require.main === module) {
  let s = "";
  process.stdin.on("data", (x) => { s += x; }).on("end", () => {
    const ask = JSON.parse(s), bars = Object.fromEntries(Object.entries(ask.bars).map(([tf, l]) => [tf, l.map(([time, open, high, low, close]) => ({ time, open, high, low, close }))]));
    process.stdout.write(JSON.stringify(stories({ bars, from: ask.from, tfs: ask.tfs })));
  });
}
