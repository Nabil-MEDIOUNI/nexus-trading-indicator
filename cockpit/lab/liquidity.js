// How price turns at liquidity, read candle by candle on the 5m and the 15m. The trader, 24 Dec 2026: "liquidity is the V shape they create
// then they generate a choch ... a FVG was shown and wait for price to mitigate it". A buy is the same on the market turned over:
//   1 level    a high that rested there: last week's, yesterday's, the last 4H candle's, a finished session's, equal highs, a swing high.
//              One counts until the first candle trades through it
//   2 taken    the run up since the last CHoCH up traded through it. The highest wick is the point of the V
//   3 back     a candle closed under the level again
//   4 choch    Nexus writes a CHoCH down on this timeframe
//   5 gap      the way down left a gap by Nexus' own rule: a strong candle whose neighbours do not touch. This file finds it, the
//              chart's layer stays off
//   6 return   an order waits at the near edge of the gap, the stop behind the point of the V and
//              behind the whole 4H zone it stands in, as in his own trades, the target before the next 4H zone
// 2 to 5 may come in any order after the point. The last one makes it ready. A higher point, a CHoCH the other way or a close through the
// gap ends the story. What only weighs is a fact and forbids nothing: the 4H zone at the point, the EMAs, the swing, the bias, the hour.
//
//   stories({ bars, from, tfs }) -> [{ t, tf, dir, choch, point, taken, gap, missing, facts, order, why }], oldest first
//     t        when it was ready, or when the CHoCH closed for one that never was. missing: what it never had
//     order    { entry, stop, target, r, until } or null with why
//     since    when it was ready in the night, for one that still stood at 08:00: t is 08:00 then
//     good     what makes it a strong one, of three: a big level (a session's or more), a 4H zone, a kill zone. It ranks, it forbids nothing
// Closed candles alone are read, and a later one never changes a story already told as ready (lab/tests/liquidity.test.js).
"use strict";
const E = require("../engine/market.js"), M = require("../engine/map-events.js"), O = require("../engine/nexus-overlay.js"), C = require("./card.js"), W = require("./his-way.js");
const TF = { "5m": 300000, ...require("./reader.js").TF };
const OPEN = 8 * 60, SHUT = 22 * 60, H4 = TF["4h"];
const BIG = /week|yesterday|equal|Asia|London|New York/;
const STOP_ROOM = 0.02, TARGET_ROOM = 0.03; // of the risk, as lab/his-way.js
const PERIODS = [["1w", "last week's high", "last week's low"], ["1d", "yesterday's high", "yesterday's low"], ["4h", "the last 4H high", "the last 4H low"]];
const NAMES = Object.fromEntries(O.SETTINGS.sessions.map((s) => [s.key, s.name]));

// every level price could take on one side, with when it was known and when the first candle of this timeframe traded through it
function levels(bars, tf, dir) {
  const low = bars[tf], ms = TF[tf], up = dir === -1, side = up ? "high" : "low", list = [], add = (name, p, at, knownAt, until = Infinity) => list.push({ name, p, at, knownAt, until });
  for (const [of, high, under] of PERIODS) (bars[of] || []).forEach((c) => add(up ? high : under, c[side], c.time, c.time + TF[of], c.time + 2 * TF[of]));
  const quarter = M.events(bars["15m"], "15m", ["session", "equal", "swing"]);
  for (const e of quarter) {
    if (e.kind === "session") add(`the ${NAMES[e.key]} ${side}`, e[side], up ? e.highAt : e.lowAt, e.knownAt);
    else if (e.kind === (up ? "eqh" : "eql")) add(up ? "equal highs" : "equal lows", up ? Math.max(e.level1, e.level2) : Math.min(e.level1, e.level2), e.drawnAt, e.knownAt);
    else if (e.kind === "swing" && e.side === side) add(`a 15m swing ${side}`, e.price, e.drawnAt, e.knownAt);
  }
  for (const l of list) {
    const k = low.findIndex((c, i) => i >= C.count(low, ms, l.knownAt) && (up ? c.high > l.p : c.low < l.p));
    l.takenAt = k < 0 || low[k].time >= l.until ? null : low[k].time;
    if (l.takenAt - l.knownAt > TF["1d"] && l.name.startsWith("the ") && !/last 4H/.test(l.name)) l.name = l.name.replace("the ", "an older "); // not today's or yesterday's session
  }
  return list.filter((l) => l.takenAt !== null);
}

function onOne(bars, from, tf) {
  const low = bars[tf], ms = TF[tf], out = [], inner = {}, ema = {}, atr = C.atrs(low);
  for (const k of new Set([tf, "15m", "1h", "4h", "1d"])) { inner[k] = M.events(bars[k], k, ["internal"]); ema[k] = E.emaChannelSeries(bars[k]); }
  const swing = Object.fromEntries([tf, "1h"].map((k) => [k, M.events(bars[k], k, ["swing"]).filter((e) => e.kind === "bias")])), gaps = M.events(low, tf, ["fvg"]);
  const last = (list, t) => (list.findLast((e) => e.knownAt <= t) || { dir: 0 }).dir, emaAt = (k, t) => { const i = C.count(bars[k], TF[k], t) - 1; return i < 0 ? 0 : ema[k][i].state; };
  const zones = W.pauses(bars["4h"], H4), stands = (z, t) => z.knownAt <= t && (z.brokenAt === null || z.brokenAt > t), breaks = inner[tf].filter((e) => e.kind === "choch");
  const rest = { 1: levels(bars, tf, 1), "-1": levels(bars, tf, -1) };

  for (const e of breaks) {
    const d = e.dir, s = (p) => d * p, before = breaks.findLast((x) => x.dir === -d && x.knownAt < e.knownAt); // s: higher is better for the trade
    if (!before || e.knownAt < from) continue;
    const worst = (c) => (d === 1 ? c.low : c.high), first = low.findIndex((c) => c.time === before.pivotAt), shut = C.count(low, ms, e.knownAt);
    let at = first; for (let k = first; k < shut; k++) if (s(worst(low[k])) <= s(worst(low[at]))) at = k;
    const point = { t: low[at].time, p: worst(low[at]) }, turned = breaks.find((x) => x.dir === -d && x.knownAt > e.knownAt);
    const taken = rest[d].filter((l) => l.takenAt >= low[first].time && l.takenAt <= point.t);
    const mine = gaps.filter((g) => g.kind === "fvg" && g.dir === d && g.drawnAt >= point.t), over = new Set();
    let got = null, gap = null;
    // the moment the last of the four is there
    for (let i = at; i < low.length; i++) {
      const c = low[i], t = c.time + ms;
      if (i >= shut && (s(worst(c)) < s(point.p) || (turned && turned.knownAt <= t))) break;
      for (const g of mine) if (g.knownAt <= t && s(c.close) < s(d === 1 ? g.lo : g.hi)) over.add(g);
      if (i < shut - 1) continue; // a gap closed through before the CHoCH is over too
      gap = mine.findLast((g) => g.knownAt <= t && !over.has(g)) || null;
      if (gap && taken.some((l) => s(c.close) > s(l.p))) { got = { i, t }; break; }
    }
    // ready in the night: the one that still stands at 08:00 is his at 08:00 (24 Dec 2026: a clean short of 07:15 was never told)
    const early = got && C.minutes(got.t) < OPEN ? got.t + (OPEN - C.minutes(got.t)) * 60000 : null;
    if (early && low.at(-1).time + ms >= early) {
      const n = C.count(low, ms, early), night = low.slice(got.i + 1, n), near = d === 1 ? gap.hi : gap.lo;
      if (!(turned && turned.knownAt <= early) && night.every((c) => s(worst(c)) >= s(point.p) && s(worst(c)) > s(near))) got = { i: n - 1, t: early, since: got.t };
    }
    const t = got ? got.t : e.knownAt, close = low[C.count(low, ms, t) - 1].close, back = taken.filter((l) => s(close) > s(l.p));
    const missing = [...(taken.length ? (back.length ? [] : ["back"]) : ["taken"]), ...(got || (gap && gap.knownAt <= t) ? [] : ["gap"])];
    const held = zones.filter((z) => z.dir === d && stands(z, point.t) && stands(z, t) && point.p >= z.lo && point.p <= z.hi); // zones that lie over each other are one place
    const place = held.length ? { lo: Math.min(...held.map((z) => z.lo)), hi: Math.max(...held.map((z) => z.hi)), t: Math.min(...held.map((z) => z.t)) } : null;
    const facts = {
      place: place ? { tf: "4h", lo: place.lo, hi: place.hi, t: place.t } : null, killzone: E.sessionOf(t), ema: d * emaAt(tf, t) || 0, swing: d * last(swing[tf], t) || 0,
      "15m": d * last(inner["15m"], t) || 0, "1h": d * last(inner["1h"], t) || 0, "4h": d * last(inner["4h"], t) || 0, "1d": d * last(inner["1d"], t) || 0,
      leg: Math.abs(e.level - point.p) / atr[at],
    };
    const good = [back.some((l) => BIG.test(l.name)) && "level", place && "place", facts.killzone && "killzone"].filter(Boolean);
    const story = { t, tf, dir: d, choch: { t: e.knownAt, level: e.level, from: e.pivotAt }, point, from: low[first].time, taken: back.length ? back.map(({ name, p, at: a, takenAt }) => ({ name, p, at: a, takenAt })) : [], gap: got ? { lo: gap.lo, hi: gap.hi, t: gap.drawnAt, knownAt: gap.knownAt } : null, missing, facts, good, since: got && got.since ? got.since : null, order: null, why: null };
    out.push({ ...story, ...(got ? plan(story, close, zones.filter((z) => z.dir === -d && stands(z, t)), t, place) : { why: "not ready" }) });
  }
  return out;
}

// the order at the near edge of the gap, or why there is none
function plan(e, close, against, t, place) {
  const d = e.dir, s = (p) => d * p, now = C.minutes(t), entry = d === 1 ? e.gap.hi : e.gap.lo, far = place ? (d === 1 ? Math.min(place.lo, e.point.p) : Math.max(place.hi, e.point.p)) : e.point.p;
  if (now < OPEN || now >= SHUT) return { why: "hours" };
  if (s(close) <= s(entry)) return { why: "price is back in the gap already" };
  const stop = far - d * STOP_ROOM * Math.abs(entry - far), risk = Math.abs(entry - stop);
  const next = against.filter((z) => s(d === 1 ? z.hi : z.lo) > s(entry)).sort((a, b) => s(d === 1 ? a.lo : a.hi) - s(d === 1 ? b.lo : b.hi))[0];
  if (!next) return { why: "no 4H zone to aim at" };
  const target = (d === 1 ? next.lo : next.hi) - d * TARGET_ROOM * risk, r = (d * (target - entry)) / risk;
  const goal = { lo: next.lo, hi: next.hi, t: next.t };
  if (!(r >= 1)) return { why: r > 0 ? "under 1R" : "inside a 4H zone against it", goal };
  return { goal, order: { entry, stop, target, r, until: t + (SHUT - now) * 60000 } };
}

const stories = ({ bars, from, tfs = ["15m", "5m"] }) => tfs.filter((tf) => bars[tf]).flatMap((tf) => onOne(bars, from, tf)).sort((a, b) => a.t - b.t || (a.tf < b.tf ? -1 : 1));
module.exports = { stories, levels };

if (require.main === module) {
  let s = "";
  process.stdin.on("data", (x) => { s += x; }).on("end", () => {
    const ask = JSON.parse(s), bars = Object.fromEntries(Object.entries(ask.bars).map(([tf, l]) => [tf, l.map(([time, open, high, low, close]) => ({ time, open, high, low, close }))]));
    process.stdout.write(JSON.stringify(stories({ bars, from: ask.from, tfs: ask.tfs })));
  });
}
