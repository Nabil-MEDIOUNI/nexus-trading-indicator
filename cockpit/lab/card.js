// The confirmation card (.claude/skills/blind-trial/references/confirmation.md) as code: the trader, 23 Dec 2026, "clearly you're
// rushing for entry? and might need more confirmations", "translate everything to code". On trial, no setup: only the lab reads it.
//
//   1 place     a 1H or 4H zone (engine/supply-demand.js) that no candle of its timeframe closed through
//   2 taken     a 1H candle's wick goes past a level that was known before it opened, and reaches the zone. The levels: yesterday's
//               low, the last 4H low, the last 1H swing lows price has not been under since
//   3 back      that same 1H candle closes back over the level and not under the zone. A close under it is a break: no buy
//   4 control   a 15m candle closes over the last 15m swing high before the final low. With `high: "all"` over every swing high
//               since too (a spike after the low counts). Within a day, and the low must hold
//   5 room      the stop under the final low and the zone, the target just before the next supply over the entry, 1R or more
//   entry       one limit on the way back: "half" of the candles that made the turn (their last swing low to their high), the
//               "line" that broke, or the near edge of the "gap" they left. It ends at 22:00 Berlin
//   6 to 8      said beside each order (facts), never a rule here: the gap, the EMAs, the higher timeframe
//
// A sell is the same with every price turned over, so both sides are one piece of code.
//   orders({ bars, from, use }) -> [{ t, way, dir, bias, facts, until, order: { entry, stop, target, r } }], oldest first
//   use: { place, sweep, control: "swing" | "all" | "bump", entry: "half" | "line" | "gap", stop: "wick" | "turn", target: "zone" | "swing" }.
//   "turn" puts the stop under the last higher low the turn left, "swing" aims at the nearest 1H swing high over price (chart 6 of the
//   school, 23 Dec 2026: the card waited an hour too long. Claude's reading of it, his own stops stand further, references/his-trades.md). A line switched off is a question
//   to the count: what is it worth? "bump" takes the chart's own 15m CHoCH, however small what it broke
// Every order is known at its t: later candles never change it (lab/tests/card.test.js).
"use strict";
const M = require("../engine/map-events.js"), E = require("../engine/market.js"), Z = require("../engine/supply-demand.js");
const { TF } = require("./reader.js");
const H = TF["1h"], Q = TF["15m"], DAY = 24 * H, CARD = Object.freeze({ place: true, sweep: true, control: "swing", entry: "half", stop: "wick", target: "zone" });
const berlin = new Intl.DateTimeFormat("en-GB", { timeZone: "Europe/Berlin", hour: "2-digit", minute: "2-digit", hourCycle: "h23" });
const minutes = (t) => { const [h, m] = berlin.format(new Date(t)).split(":").map(Number); return h * 60 + m; };

const turned = (b) => ({ time: b.time, open: -b.open, high: -b.low, low: -b.high, close: -b.close });
const count = (list, ms, t) => { let lo = 0, hi = list.length; while (lo < hi) { const m = (lo + hi) >> 1; if (list[m].time + ms <= t) lo = m + 1; else hi = m; } return lo; };
// the swing highs (up) or lows of two candles on both sides, each known only once those behind it closed
function swings(bars, ms, up, n = 2) {
  const out = [], v = up ? (b) => b.high : (b) => -b.low;
  for (let i = n; i < bars.length - n; i++) { let is = true; for (let k = 1; k <= n && is; k++) is = v(bars[i]) > v(bars[i - k]) && v(bars[i]) >= v(bars[i + k]); if (is) out.push({ i, t: bars[i].time, p: up ? bars[i].high : bars[i].low, knownAt: bars[i + n].time + ms }); }
  return out;
}
function atrs(bars) { let a = null; return bars.map((c, i) => { const p = bars[i - 1], tr = p ? Math.max(c.high - c.low, Math.abs(c.high - p.close), Math.abs(c.low - p.close)) : c.high - c.low; a = a === null ? tr : (a * 13 + tr) / 14; return a; }); }

// the levels that lay under price when the 1H candle k opened: yesterday's low, the last 4H low, the last 1H swing lows price has not
// been under since. lows1: the 1H swing lows
function levelsUnder(bars, lows1, k) {
  const h1 = bars["1h"], h4 = bars["4h"], d1 = bars["1d"], t = h1[k].time, day = d1[count(d1, DAY, t) - 1], four = h4[count(h4, 4 * H, t) - 1], list = [];
  if (day) list.push({ name: "day", p: day.low });
  if (four) list.push({ name: "4h", p: four.low });
  let under = Infinity;
  for (let j = lows1.length - 1, back = k - 1, n = 0; j >= 0 && n < 5; j--) {
    const s = lows1[j]; if (s.knownAt > t) continue; if (s.t < t - 5 * DAY) break;
    for (; back > s.i; back--) under = Math.min(under, h1[back].low);
    if (under > s.p) { list.push({ name: "swing", p: s.p }); n++; }
  }
  return list.filter((l) => h1[k].open > l.p);
}

// the buys of one market, in the prices given
function buys(bars, from, use) {
  const low = bars["15m"], h1 = bars["1h"], h4 = bars["4h"], out = [], a15 = atrs(low);
  const zones = [["1h", h1], ["4h", h4]].flatMap(([tf, b]) => Z.zones(b, TF[tf]).map((z) => ({ ...z, tf })));
  const live = (dir, t) => zones.filter((z) => z.dir === dir && z.knownAt <= t && (z.brokenAt === null || z.brokenAt > t));
  const lows1 = swings(h1, H, false), tops1 = swings(h1, H, true), highs = swings(low, Q, true), lows = swings(low, Q, false);
  const inner = (tf) => M.events(bars[tf], tf, ["internal"]).filter((e) => e.kind === "choch" || e.kind === "bos").sort((a, b) => a.knownAt - b.knownAt);
  const breaks = { "1d": inner("1d"), "4h": inner("4h"), "1h": inner("1h") }, dirAt = (tf, t) => (breaks[tf].findLast((e) => e.knownAt <= t) || { dir: 0 }).dir;
  const bumps = new Map(M.events(low, "15m", ["internal"]).filter((e) => e.kind === "choch" && e.dir === 1).map((e) => [e.knownAt, e]));
  const ema = Object.fromEntries(["15m", "1h", "4h"].map((tf) => [tf, E.emaChannelSeries(bars[tf])]));
  const emaAt = (tf, t) => { const k = count(bars[tf], TF[tf], t) - 1; return k < 0 ? 0 : ema[tf][k].state; };
  let i = count(low, Q, from), hunt = null;

  // lines 1 to 3 at the close of the 1H candle k
  function swept(k) {
    const c = h1[k], t = c.time + H, taken = use.sweep ? levelsUnder(bars, lows1, k).filter((l) => c.low < l.p && c.close > l.p) : [{ name: "none", p: c.low }];
    if (!taken.length) return null;
    const z = live(1, c.time).filter((x) => c.low <= x.hi && c.close >= x.lo).sort((a, b) => b.hi - a.hi)[0];
    return use.place && !z ? null : { t, low: c.low, at: c.time, zone: z || null, taken: [...new Set(taken.map((l) => l.name))] };
  }
  for (; i < low.length; i++) {
    const c = low[i], t = c.time + Q;
    if (hunt) {
      if (c.low < hunt.low) { hunt.low = c.low; hunt.lowAt = c.time; }
      const k = count(h1, H, t) - 1;
      if (t - hunt.t > DAY || (t % H === 0 && k >= 0 && h1[k].close < (hunt.zone ? Math.min(hunt.zone.lo, hunt.first) : hunt.first))) hunt = null;
    }
    if (t % H === 0) {
      const k = count(h1, H, t) - 1, s = k > 0 && h1[k].time + H === t ? swept(k) : null;
      if (s && (!hunt || s.low <= hunt.low || !use.sweep)) {
        let at = i; for (let j = i; j >= 0 && low[j].time >= s.at; j--) if (low[j].low <= low[at].low) at = j;
        hunt = { ...s, first: s.low, lowAt: low[at].time };
      }
    }
    if (!hunt) continue;
    const known = highs.filter((h) => h.knownAt <= t && h.t > hunt.lowAt - 2 * DAY), before = known.findLast((h) => h.t < hunt.lowAt); let line = null;
    if (use.control === "bump") { const e = bumps.get(t); line = e ? e.level : null; } else if (before) line = use.control === "all" ? Math.max(before.p, ...known.filter((h) => h.t >= hunt.lowAt).map((h) => h.p)) : before.p;
    if (line === null || !(c.close > line) || c.time < hunt.lowAt) continue;
    // line 4 is a yes. The order, or none: one try a sweep
    const h = hunt; hunt = null;
    const now = minutes(t); if (now < 480 || now >= 1320) continue;
    const base = lows.findLast((s) => s.knownAt <= t && s.t >= h.lowAt), start = base ? base.i : low.findIndex((b) => b.time === h.lowAt);
    let top = -Infinity, gap = null; for (let j = start; j <= i; j++) { top = Math.max(top, low[j].high); if (j >= start + 2 && low[j].low > low[j - 2].high) gap = low[j].low; }
    const entry = use.entry === "line" ? line : use.entry === "gap" ? gap : (low[start].low + top) / 2; if (entry === null || entry > c.close) continue;
    const room = a15[i] / 10, stop = (use.stop === "turn" ? low[start].low : Math.min(h.low, h.zone ? h.zone.lo : h.low)) - room, over = live(-1, t).filter((z) => z.hi > entry).sort((a, b) => a.lo - b.lo)[0];
    const near = use.target === "swing" ? tops1.filter((s) => s.knownAt <= t && s.t > t - 5 * DAY && s.p - room > c.close).sort((a, b) => a.p - b.p)[0] : null, aim = Math.min(near ? near.p : Infinity, over ? over.lo : Infinity);
    if (aim === Infinity) continue;
    const target = aim - room, r = (target - entry) / (entry - stop); if (!(r >= 1) || !(target > c.close)) continue;
    const mid = (c.close - entry) / a15[i];
    out.push({ t, way: "card", dir: 1, bias: { "1w": 0, "1d": dirAt("1d", t), "4h": dirAt("4h", t) }, until: t + (1320 - now) * 60000, order: { entry, stop, target, r }, line, sweptAt: h.t, low: h.low,
      facts: { taken: h.taken, gap: gap !== null, ema15: emaAt("15m", t), ema1: emaAt("1h", t), ema4: emaAt("4h", t), internal1h: dirAt("1h", t), zone: h.zone ? h.zone.tf : null, wait: (t - h.t) / H, far: mid } });
  }
  return out;
}

const flipFacts = (f) => ({ ...f, ema15: -f.ema15, ema1: -f.ema1, ema4: -f.ema4, internal1h: -f.internal1h });
const orders = ({ bars, from, use }) => both(buys, bars, from, { ...CARD, ...use });
// a rule for buys on both sides: the sells are its buys on the market turned over
function both(rule, bars, from, u) {
  const over = Object.fromEntries(Object.entries(bars).map(([tf, b]) => [tf, b.map(turned)]));
  const sells = rule(over, from, u).map((o) => ({ ...o, dir: -1, line: -o.line, low: -o.low, bias: Object.fromEntries(Object.entries(o.bias).map(([k, v]) => [k, -v || 0])), facts: flipFacts(o.facts), order: { entry: -o.order.entry, stop: -o.order.stop, target: -o.order.target, r: o.order.r } }));
  return [...rule(bars, from, u), ...sells].sort((a, b) => a.t - b.t);
}
module.exports = { orders, both, swings, atrs, count, minutes, levelsUnder, CARD };
