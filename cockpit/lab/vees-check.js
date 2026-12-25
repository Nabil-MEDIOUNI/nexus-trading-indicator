// The judge of lab/vees.js: the V inside a sweep, one timeframe down, counted again from the raw minutes. It walks forward and shares no code with
// the script, the engine or lab/v-shape.js.
//   vees(minutes, tf, clock, rule)  -> Map(close time -> [{ side, levels, from, back, point, word, kind, line, at, in, out }])
"use strict";
const K = require("./levels-check.js"), W = require("./sweeps-check.js"), MIN = 60000;
const DOWN = { "5m": 1, "15m": 1, "1h": 5, "4h": 15, "1d": 60 };
const RULE = {
  down: (tf) => DOWN[tf] * MIN,
  most: 1, // closed back in the same candle or the next one
  waits: 1, // the lower turn may come one candle after the close back
  beats: true, // price past the point first: the sweep has failed
  after: true, // the turn closes after the point
  last: (a, b) => a >= b, // of two equal points the last one
  bos: true, // a break with the lower trend turns price as well
  deep: 1.5, uneven: 2.5, few: 3, fast: 1, rest: 0.5, long: 6, steep: 0.3, // the limits of a V, ours: no source names a number
};

// each break of the lower timeframe: a close past the last turn of one candle on each side, each turn broken once
function broken(c, step) {
  const out = []; let up = null, down = null, way = 0;
  c.forEach((b, n) => {
    if (n > 1) { const [x, y] = [c[n - 2], c[n - 1]]; if (y.h >= x.h && y.h > b.h) up = y.h; if (y.l <= x.l && y.l < b.l) down = y.l; }
    const dir = up !== null && b.c > up ? 1 : down !== null && b.c < down ? -1 : 0; if (!dir) return;
    out.push({ n, t: b.t + step, dir, line: dir === 1 ? up : down, kind: way && way !== dir ? "choch" : "bos" }); way = dir; if (dir === 1) up = null; else down = null;
  });
  return out;
}

function vees(minutes, tf, clock = K.byDate, rule = RULE) {
  const step = K.TF[tf], small = rule.down(tf), low = K.group(minutes, small, K.RULE.start), told = W.walk(minutes, tf, clock), out = new Map(), last = { high: null, low: null }, size = [];
  low.forEach((b, n) => { const tr = n ? Math.max(b.h, low[n - 1].c) - Math.min(b.l, low[n - 1].c) : b.h - b.l; size.push(n ? size[n - 1] + (tr - size[n - 1]) / 14 : tr); });
  const turns = broken(low, small), first = (list, t) => { let a = 0, b = list.length; while (a < b) { const m = (a + b) >> 1; if (list[m].t < t) a = m + 1; else b = m; } return a; };
  told.forEach((x, n) => {
    const now = x.t + step, list = [];
    for (const side of ["high", "low"]) {
      const s = side === "high" ? 1 : -1, got = [...x.met.filter((l) => l.side === side && l.how === "swept").map((l) => ({ ...l, i: n })), ...x.back.filter((l) => l.side === side && l.candles <= rule.most).map((l) => ({ ...l, i: n - l.candles }))];
      if (got.length) last[side] = { n, from: told[Math.min(...got.map((l) => l.i))].t, back: now, levels: got.map(({ name, p }) => ({ name, p })).sort((a, b) => (b.p - a.p) * s || (a.name < b.name ? -1 : 1)) };
      const w = last[side]; if (!w || n - w.n > rule.waits) continue;
      const far = (b) => (s === 1 ? b.h : -b.l); let at = null, gone = Infinity;
      for (let i = first(low, w.from); i < low.length && low[i].t < w.back; i++) if (at === null || rule.last(far(low[i]), far(low[at]))) at = i;
      if (at === null) continue;
      for (let i = first(low, w.back); rule.beats && i < low.length && low[i].t + small <= now; i++) if (far(low[i]) > far(low[at])) { gone = low[i].t + small; break; }
      const e = turns.slice(first(turns, rule.after ? low[at].t + 1 : w.from + 1)).find((y) => y.t > now || (y.dir === -s && (rule.bos || y.kind === "choch"))), ok = e && e.t <= now && e.t < gone;
      const row = { side, levels: w.levels, from: w.from, back: w.back, point: { p: far(low[at]) * s, t: low[at].t }, word: gone < Infinity ? "failed" : w.n === n ? "waiting" : "no turn" };
      if (ok) {
        const line = -e.line * s, near = (b) => (s === 1 ? -b.l : b.h), point = -far(low[at]), tall = line - point; let from = 0; for (let i = at - 1; i >= 0; i--) if (near(low[i]) >= line) { from = i; break; }
        const fall = Math.max(1, at - from), rise = Math.max(1, e.n - at), leg = low.slice(from, e.n + 1), slow = Math.max(fall, rise), quick = Math.min(fall, rise), depth = tall / size[at];
        const rests = leg.filter((b) => 4 * (-b.c * s - point) <= tall).length;
        row.word = depth < rule.deep ? "small" : rests > rule.rest * leg.length && leg.length >= rule.long ? "U" : slow > rule.uneven * quick && slow - quick > rule.few && depth < rule.fast * slow ? (rise > fall ? "slow back" : "slow in") : depth < rule.steep * slow ? "wide" : "V";
        Object.assign(row, { kind: e.kind, line: e.line, at: e.t, in: fall, out: rise });
      }
      list.push(row);
    }
    if (list.length) out.set(now, list);
  });
  return out;
}
module.exports = { vees, RULE };
