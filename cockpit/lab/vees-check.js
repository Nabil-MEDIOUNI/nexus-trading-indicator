// The judge of lab/vees.js: the V inside a sweep, one timeframe down, counted again from the raw minutes. It walks forward and shares no code with
// the script, the engine or lab/v-shape.js.
//   vees(minutes, tf, clock, rule)  -> Map(close time -> [{ side, levels, from, back, point, word, kind, line, at, done, in, out, lost }])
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
  home: true, // the turn counts from a close back over every level taken
  each: true, // a sweep is told to its end though the next candle is one too
  clock: true, // the arms in time, a silence is no speed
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
  const step = K.TF[tf], small = rule.down(tf), low = K.group(minutes, small, K.RULE.start), told = W.walk(minutes, tf, clock), out = new Map(), last = { high: [], low: [] }, size = [];
  low.forEach((b, n) => { const tr = n ? Math.max(b.h, low[n - 1].c) - Math.min(b.l, low[n - 1].c) : b.h - b.l; size.push(n ? size[n - 1] + (tr - size[n - 1]) / 14 : tr); });
  const turns = broken(low, small), first = (list, t) => { let a = 0, b = list.length; while (a < b) { const m = (a + b) >> 1; if (list[m].t < t) a = m + 1; else b = m; } return a; };
  // one sweep, read on the lower timeframe up to this close
  function one(w, s, n, now) {
    const far = (b) => (s === 1 ? b.h : -b.l), back = (b) => -s * b.c; let at = null, gone = Infinity;
    for (let i = first(low, w.from); i < low.length && low[i].t < w.back; i++) if (at === null || rule.last(far(low[i]), far(low[at]))) at = i;
    if (at === null) return null;
    for (let i = first(low, w.back); rule.beats && i < low.length && low[i].t + small <= now; i++) if (far(low[i]) > far(low[at])) { gone = low[i].t + small; break; }
    const e = turns.slice(first(turns, rule.after ? low[at].t + 1 : w.from + 1)).find((y) => y.t > now || (y.dir === -s && (rule.bos || y.kind === "choch"))), turned = e && e.t <= now && e.t < gone;
    const row = { levels: w.levels, from: w.from, back: w.back, point: { p: far(low[at]) * s, t: low[at].t }, word: gone < Infinity ? "failed" : w.n === n ? "waiting" : turned ? "short" : "no turn" };
    if (!turned) return row;
    const point = -far(low[at]), line = [-e.line * s, point + rule.deep * size[at], ...(rule.home ? w.levels.map((l) => -s * l.p) : [])].reduce((a, b) => (b > a ? b : a));
    let end = null; for (let i = e.n; i < low.length && low[i].t + small <= now && low[i].t + small < gone; i++) if (back(low[i]) >= line) { end = i; break; }
    const names = { kind: e.kind, line: e.line, at: e.t }; if (end === null) return gone < Infinity ? row : Object.assign(row, names);
    const near = (b) => (s === 1 ? -b.l : b.h), tall = line - point; let from = 0; for (let i = at - 1; i >= 0; i--) if (near(low[i]) >= line) { from = i; break; }
    // one minute (or five, or fifteen) after the other, a silence keeps the last price
    const leg = []; if (rule.clock) for (let t = low[from].t, i = from; t <= low[end].t; t += small) { while (i < end && low[i + 1].t <= t) i++; leg.push(low[i]); } else leg.push(...low.slice(from, end + 1));
    const far1 = (a, b) => Math.max(1, rule.clock ? (low[b].t - low[a].t) / small : b - a), fall = far1(from, at), rise = far1(at, end), slow = Math.max(fall, rise), quick = Math.min(fall, rise), depth = tall / size[at];
    const rests = leg.filter((b) => 4 * (back(b) - point) <= tall).length;
    row.word = rests > rule.rest * leg.length && leg.length >= rule.long ? "U" : slow > rule.uneven * quick && slow - quick > rule.few && depth < rule.fast * slow - 1e-9 ? (rise > fall ? "slow back" : "slow in") : depth < rule.steep * slow - 1e-9 ? "wide" : "V";
    return Object.assign(row, names, { done: low[end].t + small, in: fall, out: rise, ...(gone < Infinity && { lost: gone }) });
  }
  told.forEach((x, n) => {
    const now = x.t + step, list = [];
    for (const side of ["high", "low"]) {
      const s = side === "high" ? 1 : -1, got = [...x.met.filter((l) => l.side === side && l.how === "swept").map((l) => ({ ...l, i: n })), ...x.back.filter((l) => l.side === side && l.candles <= rule.most).map((l) => ({ ...l, i: n - l.candles }))];
      if (got.length) {
        const first = Math.min(...got.map((l) => l.i)); last[side] = last[side].filter((w) => rule.each && w.n < first);
        last[side].push({ n, from: told[first].t, back: now, levels: got.map(({ name, p }) => ({ name, p })).sort((a, b) => (b.p - a.p) * s || (a.name < b.name ? -1 : 1)) });
      }
      last[side] = last[side].filter((w) => n - w.n <= rule.waits);
      for (const w of last[side]) { const row = one(w, s, n, now); if (row) list.push({ side, ...row }); }
    }
    if (list.length) out.set(now, list);
  });
  return out;
}
module.exports = { vees, RULE };
