// The reader: how the trader reads a chart, as code, the same on every day. On trial, no setup: it is held against his days in the
// playground (tools/playground.py watch) and nothing of Live reads it. So far structure and supply and demand zones. Kill zones
// and EMAs come later (his words, 23 Dec 2026: "we trying to create a system here on how i read the chart").
//
//   The map      every timeframe's zones, none on another (engine/supply-demand.js layers), new at each 4H close.
//   Ways in      none preferred: "a professional trader react to what the price is actually doing".
//     turn       the 4H closes a change of character (CHoCH), anywhere. The trade goes with it.
//     hold       price is in a zone of the 4H or higher and the 15m closes a CHoCH out of it (scenario A). Back from the zone.
//     break      price is in that zone and a 15m candle closes beyond it (scenario B). With the move.
//   Entry        never chased: one resting limit at the level that broke, taken when price comes back to it.
//   Stop         beyond the zone behind the trade. Of a turn: the nearest 1H or 4H zone behind the leg's end, when it starts within
//                one 4H ATR of it, else the leg's end (the trader's short of 23 Dec 2026 stood behind the 1H supply over the high).
//                Of a hold: the zone and the furthest price in it. Of a break: the whole zone. A tenth of a 15m ATR more.
//   Target       a tenth of a 15m ATR before the next zone of the 4H or higher, and only when it is clean ("a/b should only be drawn
//                when we have clean zones to target"): price came back to it once at most, and it is within two daily ATRs, so
//                hours to two days away. The next zone is never jumped over for a cleaner one behind it.
//   No order     no clean zone to aim at, the target under 1R, or closed outside 08:00 to 22:00 Berlin.
//   Over         the idea of a zone lives until a 15m candle closes beyond it, or price reaches another one.
//
//   next({ bars: { "1w", "1d", "4h", "1h", "15m" }, from }) -> every step after `from`, oldest first. It reads on through an order:
//   which one is taken (one trade at a time) is said by who asks, never here
//     { t, kind: "map", zones: { supply, demand }, price, goals }   at `from`
//     { t, kind: "reach", side, zone, zones, price, goals }         price came into a zone: A and B are open
//   goals { A, B }: the clean zone each way leads to, or null. Of the map A is up and B down, of a zone A holds and B breaks
//     { t, kind: "order" | "skip", way, dir, level, from, why, order: { entry, stop, target, r }, behind, zones }
//   return       only when asked for (`also`), no part of the way he taught: what a Claude did on its first 40 charts of the school,
//                made a rule to be counted on thousands. The 4H and the 1H point the same way, and a 1H zone price never came back to
//                stands behind price within one 4H ATR: the limit at its near edge, the stop behind it, one order a zone.
//   Every step is known at its close t: later candles never change it (lab/tests/reader.test.js).
"use strict";
const M = require("../engine/map-events.js"), O = require("../engine/nexus-overlay.js"), Z = require("../engine/supply-demand.js");
const MIN = 60000, TF = { "1w": 10080 * MIN, "1d": 1440 * MIN, "4h": 240 * MIN, "1h": 60 * MIN, "15m": 15 * MIN }, HOURS = [8, 22];
const berlin = new Intl.DateTimeFormat("en-GB", { timeZone: "Europe/Berlin", hour: "2-digit", hourCycle: "h23" });
const awake = (t) => { const h = Number(berlin.format(new Date(t))); return h >= HOURS[0] && h < HOURS[1]; };

// the ATR(14) at each candle
function atrs(bars) {
  let a = null; return bars.map((c, i) => { const p = bars[i - 1], tr = p ? Math.max(c.high - c.low, Math.abs(c.high - p.close), Math.abs(c.low - p.close)) : c.high - c.low; a = a === null ? tr : (a * 13 + tr) / 14; return a; });
}
const closedBy = (bars, ms, t) => { let lo = 0, hi = bars.length; while (lo < hi) { const m = (lo + hi) >> 1; if (bars[m].time + ms <= t) lo = m + 1; else hi = m; } return lo; };

function next({ bars, from, also, near }) {
  const low = bars["15m"], h4 = bars["4h"], a15 = atrs(low), a4 = atrs(h4), a1 = atrs(bars["1d"]), out = [];
  const chochs = (b, tf) => { const m = new Map(); for (const e of M.events(b, tf, ["internal"])) if (e.kind === "choch") m.set(e.knownAt, e); return m; };
  const turns = chochs(h4, "4h"), small = chochs(low, "15m");
  // the internal structure's side on the weekly, daily and 4H at t: that of its last break. It is said, no rule yet
  const breaks = Object.fromEntries(["1w", "1d", "4h"].map((tf) => [tf, M.events(bars[tf], tf, ["internal"]).filter((e) => e.kind === "choch" || e.kind === "bos").sort((a, b) => a.knownAt - b.knownAt)]));
  const biasAt = (t) => Object.fromEntries(Object.entries(breaks).map(([tf, l]) => [tf, (l.findLast((e) => e.knownAt <= t) || { dir: 0 }).dir]));
  const mapAt = (t, price) => Z.layers(Object.fromEntries(["1w", "1d", "4h", "1h"].map((tf) => [tf, bars[tf].slice(0, closedBy(bars[tf], TF[tf], t))])), price);
  let i = closedBy(low, TF["15m"], from); if (!i) return out;
  // asked for with `near`: the refined picture beside each step (engine/supply-demand.js near), for the drawing only
  // beside the pause of a side the zone its break came from, when Nexus wrote one: a way ends at the first of the two edges price meets
  const wider = (cut, price, n) => {
    for (const [side, dir, way] of [["supply", -1, "A"], ["demand", 1, "B"]]) {
      const z = n[side].box; if (!z || z.tf !== "1h" || z.whole || n.goals[way].open) continue;
      const o = Z.origin(cut[z.tf], z, M.events(cut[z.tf], z.tf, ["internal"]).filter((e) => e.kind === "choch" || e.kind === "bos").map((e) => ({ at: e.drawnAt, dir: e.dir, level: e.level, pivotAt: e.pivotAt })), price);
      const h = n.held, clear = o && (!h || (dir === 1 ? o.hi < h.lo : o.lo > h.hi)); if (!clear) continue;
      n[side].origin = { ...z, ...o }; n.goals[way] = { ...n.goals[way], p: dir === 1 ? o.hi : o.lo };
    }
    return n;
  };
  // the open 4H candle as the closed 1H candles built it: a 1H close out of a 4H pause leaves it, no need to wait for the 4H (24 Dec 2026, his
  // range of 99.07 to 101.54 stood on the 4H an hour before the script saw it). Nothing after the moment is in it
  const withOpen = (cut) => { const b = cut["4h"], at = b.length ? b.at(-1).time + TF["4h"] : 0, part = at ? cut["1h"].filter((c) => c.time >= at) : []; return part.length ? { ...cut, "4h": [...b, { time: at, open: part[0].open, high: Math.max(...part.map((c) => c.high)), low: Math.min(...part.map((c) => c.low)), close: part.at(-1).close }] } : cut; };
  const seen = (t, price) => { const done = Object.fromEntries(["1w", "1d", "4h", "1h"].map((tf) => [tf, bars[tf].slice(0, closedBy(bars[tf], TF[tf], t))])), cut = withOpen(done), last = (a, tf) => a[Math.max(0, done[tf].length - 1)]; return { ...wider(cut, price, Z.near(cut, price, { h4: last(a4, "4h"), d1: last(a1, "1d"), held: near.held })), h4: last(a4, "4h"), m15: a15[closedBy(low, TF["15m"], t) - 1] }; };
  const hours = also === "return" ? M.events(bars["1h"], "1h", ["internal"]).filter((e) => e.kind === "choch" || e.kind === "bos").sort((a, b) => a.knownAt - b.knownAt) : null, used = new Set();
  let map = mapAt(from, low[i - 1].close), at = null;
  const big = (z) => z.from !== "1h";
  // the next zone of the 4H or higher from a price on in a direction, and whether it is clean
  const ahead = (dir, p) => (dir === 1 ? map.supply : map.demand).filter((z) => big(z) && (dir === 1 ? z.lo > p : z.hi < p)).sort((a, b) => (dir === 1 ? a.lo - b.lo : b.hi - a.hi))[0];
  const clean = (z, dir, p, t) => !!z && z.tested <= 1 && dir * ((dir === 1 ? z.lo : z.hi) - p) <= 2 * a1[Math.max(0, closedBy(bars["1d"], TF["1d"], t) - 1)];
  const goal = (dir, p, t) => { const z = ahead(dir, p); return clean(z, dir, p, t) ? z : null; };
  const start = low[i - 1].close; out.push({ t: from, kind: "map", zones: map, price: start, goals: { A: goal(1, start, from), B: goal(-1, start, from) } });

  // what the chart said beside the order, for the counts (lab/reader_facts.py): the Nexus table's sides, his sessions, how fresh the
  // zone was and how long price stood in it. Said, never a rule here
  const KEY = { "1w": "W", "1d": "D", "4h": "4H", "1h": "1H", "15m": "15m" };
  function facts(t, zone) {
    const cut = Object.fromEntries(Object.entries(KEY).map(([tf, k]) => [k, bars[tf].slice(Math.max(0, closedBy(bars[tf], TF[tf], t) - 400), closedBy(bars[tf], TF[tf], t))])), rows = O.directionTable(cut, t).rows;
    const of = (tf) => rows.find((r) => r.tf === { W: "Weekly", D: "Daily" }[tf] || r.tf === tf) || {}, side = (v) => (v === 1 || v === "bull" ? 1 : v === -1 || v === "bear" ? -1 : 0);
    const sess = O.SETTINGS.sessions.find((s) => O.inSession(t, s));
    return { ema: { d: side(of("D").ema), h4: side(of("4H").ema), h1: side(of("1H").ema) }, internal1h: side(of("1H").internal), m15: { ema: side(of("15m").ema), internal: side(of("15m").internal) }, swing4h: side(of("4H").swing), session: sess ? sess.key : null, tested: zone ? zone.tested : null, place: zone ? zone.from || zone.tf : null, inside: at ? (t - at.t) / TF["1h"] : null };
  }

  // the order of a way in, or why there is none
  function order(way, dir, { level, from: made }, t, k, behind, zone) {
    const room = a15[k] / 10, stop = dir === 1 ? behind - room : behind + room;
    const aim = goal(dir, level, t);
    const base = { t, way, dir, bias: biasAt(t), level, from: made, behind: zone ? { ...zone, side: zone.side || (dir === 1 ? "demand" : "supply") } : null, zones: map };
    if (!aim) return { ...base, kind: "skip", why: "no clean zone" };
    const target = dir === 1 ? aim.lo - room : aim.hi + room, r = (dir * (target - level)) / Math.abs(level - stop);
    if (r >= 1 && !awake(t)) return { ...base, kind: "skip", why: "hours", r };
    return !(dir * (level - stop) > 0) || !(r >= 1) ? { ...base, kind: "skip", why: "under 1R", r } : { ...base, kind: "order", facts: facts(t, zone), order: { entry: level, stop, target, r } };
  }

  for (; i < low.length; i++) {
    const c = low[i], t = c.time + TF["15m"]; let step = null;
    for (const side of ["supply", "demand"]) {
      const z = map[side].find((x) => big(x) && (side === "supply" ? c.high >= x.lo : c.low <= x.hi)); if (!z || (at && z.lo <= at.zone.hi && z.hi >= at.zone.lo)) continue;
      at = { side, zone: z, t, end: side === "supply" ? c.high : c.low }; const up = side === "supply" ? 1 : -1; out.push({ t, kind: "reach", side, zone: z, zones: map, price: c.close, goals: { A: goal(-up, c.close, t), B: goal(up, up === 1 ? z.hi : z.lo, t) } }); break;
    }
    if (at) {
      const up = at.side === "supply", z = at.zone, e = small.get(t); at.end = up ? Math.max(at.end, c.high) : Math.min(at.end, c.low);
      if (up ? c.close > z.hi : c.close < z.lo) { map = mapAt(t, c.close); step = order("break", up ? 1 : -1, { level: up ? z.hi : z.lo, from: z.t }, t, i, up ? z.lo : z.hi, { ...z, side: at.side }); at = null; }
      else if (e && e.dir === (up ? -1 : 1)) step = order("hold", e.dir, { level: e.level, from: e.pivotAt }, t, i, up ? Math.max(z.hi, at.end) : Math.min(z.lo, at.end), z);
    }
    if (t % TF["4h"] === 0) map = mapAt(t, c.close);
    const big4 = turns.get(t);
    if (big4 && !(step && step.kind === "order")) { // one candle, one order
      const d = big4.dir; let end = null; // the leg's end: the furthest price since the swing that broke was made
      for (let k = i; k >= 0 && low[k].time >= big4.pivotAt; k--) end = end === null ? (d === 1 ? low[k].low : low[k].high) : d === 1 ? Math.min(end, low[k].low) : Math.max(end, low[k].high);
      const reach = a4[closedBy(h4, TF["4h"], t) - 1], back = ["1h", "4h"].flatMap((tf) => Z.open(bars[tf].slice(0, closedBy(bars[tf], TF[tf], t)), c.close).map((z) => ({ ...z, tf }))).filter((z) => z.dir === d && (d === 1 ? z.lo < end && z.hi >= end - reach : z.hi > end && z.lo <= end + reach)).sort((a, b) => a.far - b.far)[0];
      if (step) out.push(step);
      step = order("turn", d, { level: big4.level, from: big4.pivotAt }, t, i, back ? (d === 1 ? back.lo : back.hi) : end, back);
    }
    if (step) out.push(step);
    if (hours && t % TF["1h"] === 0 && !(step && step.kind === "order") && awake(t)) {
      const d = biasAt(t)["4h"], h = hours.findLast((e) => e.knownAt <= t); if (!d || !h || h.dir !== d) continue;
      const reach = a4[closedBy(h4, TF["4h"], t) - 1], n = closedBy(bars["1h"], TF["1h"], t), z = Z.open(bars["1h"].slice(Math.max(0, n - 300), n), c.close).filter((x) => x.dir === d && !x.tested && !used.has(x.t) && (d === 1 ? x.hi < c.close && c.close - x.hi <= reach : x.lo > c.close && x.lo - c.close <= reach)).sort((a, b) => a.far - b.far)[0];
      if (!z) continue;
      const o = order("return", d, { level: d === 1 ? z.hi : z.lo, from: z.t }, t, i, d === 1 ? z.lo : z.hi, { ...z, tf: "1h" }); if (o.kind === "order") { used.add(z.t); out.push(o); }
    }
  }
  if (near) for (const e of out) e.near = seen(e.t, low[closedBy(low, TF["15m"], e.t) - 1].close);
  return out;
}

if (require.main === module) {
  let s = ""; process.stdin.on("data", (x) => { s += x; }).on("end", () => {
    const q = JSON.parse(s); for (const k of Object.keys(q.bars)) q.bars[k] = q.bars[k].map(([time, open, high, low, close]) => ({ time, open, high, low, close }));
    process.stdout.write(JSON.stringify(next(q)) + "\n");
  });
}
module.exports = { next, TF };
