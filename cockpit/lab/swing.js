// The swing at a close, read twice (his question 226, 24 Dec 2026: "u only tested internal structure or u did swing as well?").
//   script  the engine the chart draws with (market.js swingStructureSeries)
//   judge   the rule in plain words from the candles alone, written apart: it looks each thing up in the past instead of carrying it along
// Both say: the way of the leg, its furthest point and that point's name so far, the last turns that stand, the way of the swing, and the
// two prices the next candle can change something at: `turn` ends the leg when it is reached, `past` changes the name of its point.
//   stdin { moments: [t], step, bars: [[t, o, h, l, c]], minutes: the same candles put together from raw minutes, hour: { bars, minutes } the 1H's under
//   1H, the open one too, as far as it is at the moment: the caller cuts it (concepts.js hourNow), a kept hour knows the minutes to come } -> { script, judge, hour: { script, judge }, breaks: [[t, dir]] the internal's }
"use strict";
const E = require("../engine/market.js"), S = require("../engine/nexus-overlay.js").SETTINGS;

function script(b, len = S.swingLen) {
  const w = E.swingStructureSeries(b, len), e = w.at(-1), v = w.live, up = e.trend === 1, last = b.slice(-(len - 1));
  const stand = w.labels.map((x) => ({ name: x.text, p: x.price, t: b[x.idx].time, made: b[x.confirmedAt].time })), before = v && v.fromPrice;
  const old = w.labels.filter((x) => (up ? ["High", "HH", "LH"] : ["Low", "LL", "HL"]).includes(x.text)).at(-1);
  const past = old && v && (up ? v.price <= old.price : v.price >= old.price) ? old.price : null, bit = Math.abs(past || 0) * 1e-9, p = up ? past + bit : past - bit;
  const then = past == null ? null : E.swingStructureSeries([...b, { time: b.at(-1).time + 1, open: p, high: p, low: p, close: p, volume: 0 }], len).live.text; // the engine's own word for a point just past it
  const turn = last.length < len - 1 ? null : up ? Math.min(...last.map((c) => c.low)) : Math.max(...last.map((c) => c.high));
  return {
    at: { turn: turn == null ? null : last.findLast((c) => (up ? c.low : c.high) === turn).time, past: past == null ? null : b[old.idx].time },
    leg: up ? "up" : "down", swing: e.bias > 0 ? "up" : e.bias < 0 ? "down" : "mixed", live: v && before != null ? { name: v.text, p: v.price, t: b[v.idx].time } : null, turns: stand.slice(-4),
    turn, past, then,
  };
}

// each part of the rule in its own line, so it can be broken on purpose (lab/swing-years.js)
const RULE = {
  len: S.swingLen,
  lowest: (b, i, n) => i >= n - 1 && b.slice(i - n + 1, i).every((c) => c.low >= b[i].low), // the lowest low of ten, an equal one is enough
  highest: (b, i, n) => i >= n - 1 && b.slice(i - n + 1, i).every((c) => c.high <= b[i].high),
  span: (from, to) => [from, to - 1], // the leg's furthest point is looked for up to the candle before the one that ends it
  beyond: (v, old) => v > old, // a wick is enough, the same price is not
  first: true, // of two equal furthest points the first one holds
  strong: (x, before) => { // over the high before it. HH when it is over the last High or HH too and no Low was named since, else High
    let ref = null; for (const y of before) { if (y.high === x.high && y.name !== weak(x.high)) ref = y.p; if (y.high !== x.high && y.name === (x.high ? "Low" : "High")) ref = null; }
    return ref != null && (x.high ? x.p > ref : x.p < ref) ? (x.high ? "HH" : "LL") : x.high ? "High" : "Low";
  },
  way: (live, hi, lo) => { // the way of the live point when it went past the one before it, else what both newest names say, else as it was
    if (live && live.name !== weak(live.high)) return live.high ? 1 : -1;
    const a = hi && (hi.name === "LH" ? -1 : 1), z = lo && (lo.name === "HL" ? 1 : -1); return a && a === z ? a : 0;
  },
};
const weak = (high) => (high ? "LH" : "HL");

// every close of the candles given, by the plain rule
function judge(b, rule = RULE) {
  const out = [], turns = []; let from = 0, up = true, way = 0;
  const name = (x) => { const old = turns.findLast((y) => y.high === x.high); if (old && !rule.beyond(x.high ? x.p : -x.p, x.high ? old.p : -old.p)) return weak(x.high); return rule.strong(x, turns); };
  const furthest = (a, z, high) => { let k = a; for (let i = a + 1; i <= z; i++) { const v = high ? b[i].high - b[k].high : b[k].low - b[i].low; if (v > 0 || (!rule.first && v === 0)) k = i; } return k; };
  for (let i = 0; i < b.length; i++) {
    if (up ? rule.lowest(b, i, rule.len) : rule.highest(b, i, rule.len)) {
      const k = furthest(...rule.span(from, i), up), x = { high: up, p: up ? b[k].high : b[k].low, t: b[k].time, made: b[i].time };
      if (i > 0) { x.name = name(x); turns.push(x); up = !up; from = i; }
    }
    const k = furthest(from, i, up), live = turns.some((y) => y.high !== up) ? { high: up, p: up ? b[k].high : b[k].low, t: b[k].time } : null; if (live) live.name = name(live);
    const hi = up && live ? live : turns.findLast((y) => y.high), lo = !up && live ? live : turns.findLast((y) => !y.high); way = rule.way(live, hi, lo) || way;
    const l = b.slice(Math.max(0, i - rule.len + 2), i + 1), old = turns.findLast((y) => y.high === up);
    out.push({
      leg: up ? "up" : "down", swing: way > 0 ? "up" : way < 0 ? "down" : "mixed", live: live && { name: live.name, p: live.p, t: live.t }, turns: turns.slice(-4).map((y) => ({ name: y.name, p: y.p, t: y.t, made: y.made })),
      turn: l.length < rule.len - 1 ? null : up ? Math.min(...l.map((c) => c.low)) : Math.max(...l.map((c) => c.high)), past: live && old && !rule.beyond(up ? live.p : -live.p, up ? old.p : -old.p) ? old.p : null,
    });
    const z = out.at(-1), bit = Math.abs(z.past || 0) * 1e-9; z.then = z.past == null ? null : rule.strong({ high: up, p: up ? z.past + bit : z.past - bit }, turns);
  }
  return out;
}
const bar = ([time, open, high, low, close]) => ({ time, open, high, low, close, volume: 0 });
function ask({ moments, step, bars, minutes, hour }) {
  const cut = (l, m) => l.filter((c) => c[0] + step <= m).map(bar), all = cut(bars, moments.at(-1)), inner = E.internalStructureSeries(all, S.cbLength);
  return {
    script: moments.map((m) => script(cut(bars, m))), judge: moments.map((m) => judge(cut(minutes, m)).at(-1)), breaks: all.flatMap((c, i) => (inner[i].event ? [[c.time, inner[i].dir]] : [])),
    hour: hour ? { script: script(hour.bars.map(bar)), judge: judge(hour.minutes.map(bar)).at(-1) } : null, // the open hour counts for its point so far and its way, as on the chart
  };
}
if (require.main === module) { let s = ""; process.stdin.on("data", (x) => { s += x; }).on("end", () => process.stdout.write(JSON.stringify(ask(JSON.parse(s))))); }
module.exports = { script, judge, ask, RULE, weak };
