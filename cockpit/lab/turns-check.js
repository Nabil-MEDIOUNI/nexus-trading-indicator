// The judge of lab/turns.js: each CHoCH after liquidity, counted again from the raw minutes. It shares no code with the script, the engine or
// lab/v-shape.js: the break rule, the point, the levels swept on the way to it and the five measures of the V are written here once more.
//   turns(minutes, tf, clock, rule)  -> Map(close time -> { dir, level, point, word, in, out, swept, v })
"use strict";
const K = require("./levels-check.js"), W = require("./sweeps-check.js");
const RULE = {
  deep: 1.5, uneven: 2.5, few: 3, fast: 1, rest: 0.5, long: 6, steep: 0.3, // the limits of a V, ours: no source names a number
  counts: (how) => how === "swept" || how === "late", // a touch swept nothing, one still past is none yet
  most: 4, // price is back within this many candles, each time it closed past the level
  furthest: (a, b) => a <= b, // of two equal points the last one
  needs: (swept) => swept.length > 0, // no V without liquidity taken
};

function turns(minutes, tf, clock = K.byDate, rule = RULE) {
  const c = K.group(minutes, K.TF[tf], K.RULE.start), told = W.walk(minutes, tf, clock), out = new Map(), met = [];
  let up = null, down = null, way = 0, atr = null, was = null; const size = [];
  c.forEach((b, n) => {
    const tr = n ? Math.max(b.h, c[n - 1].c) - Math.min(b.l, c[n - 1].c) : b.h - b.l; atr = atr === null ? tr : atr + (tr - atr) / 14; size.push(atr);
    for (const x of told[n].met) met.push({ ...x, n, open: x.how === "past" });
    for (const x of told[n].back) { const m = met.findLast((y) => y.open && y.name === x.name && y.p === x.p); if (m) { m.open = false; m.how = "late"; m.candles = x.candles; } }
    for (const m of met) { const past = m.side === "high" ? b.c > m.p : b.c < m.p; if (past) m.run = (m.run || 0) + 1; else if (m.run) { m.long = Math.max(m.long || 0, m.run); m.run = 0; } }
    if (n > 1) {
      const [x, y] = [c[n - 2], c[n - 1]];
      if (y.h >= x.h && y.h > b.h) up = { p: y.h, n: n - 1 };
      if (y.l <= x.l && y.l < b.l) down = { p: y.l, n: n - 1 };
    }
    const dir = up && b.c > up.p ? 1 : down && b.c < down.p ? -1 : 0; if (!dir) return;
    const broken = dir === 1 ? up : down; if (dir === 1) up = null; else down = null;
    const turned = way && way !== dir; way = dir;
    if (!turned) return;
    const start = was; was = { dir, n: broken.n }; if (!start) return;
    const low = (x) => (dir === 1 ? x.l : -x.h), high = (x) => (dir === 1 ? x.h : -x.l), line = broken.p * dir;
    let at = start.n; for (let i = start.n + 1; i <= n; i++) if (rule.furthest(low(c[i]), low(c[at]))) at = i;
    const point = low(c[at]); let from = 0; for (let i = 0; i < at; i++) if (high(c[i]) >= line) from = i;
    // one step of the clock after the other, a silence keeps the last price
    const unit = K.TF[tf], leg = []; for (let t = c[from].t, i = from; t <= b.t; t += unit) { while (i < n && c[i + 1].t <= t) i++; leg.push(c[i]); }
    const fall = Math.max(1, (c[at].t - c[from].t) / unit), rise = Math.max(1, (b.t - c[at].t) / unit), depth = (line - point) / size[at];
    const near = leg.filter((x) => 4 * (x.c * dir - point) <= line - point).length, slow = Math.max(fall, rise), quick = Math.min(fall, rise);
    const word = depth < rule.deep - 1e-9 ? "small" : near > rule.rest * leg.length && leg.length >= rule.long ? "U" : slow > rule.uneven * quick && slow - quick > rule.few && depth < rule.fast * slow - 1e-9 ? (rise > fall ? "slow back" : "slow in") : depth < rule.steep * slow - 1e-9 ? "wide" : "V";
    const swept = met.filter((x) => x.side === (dir === 1 ? "low" : "high") && x.n >= start.n && rule.counts(x.how) && !x.run && (x.long || 0) <= rule.most).map(({ name, side, p, how, candles = 0 }) => ({ name, side, p, how, candles })).sort((x, y) => (x.p - y.p) * dir || (x.name < y.name ? -1 : 1));
    out.set(b.t + K.TF[tf], { dir, level: broken.p, point: point * dir, when: c[at].t, word, in: fall, out: rise, swept, v: !rule.needs(swept) ? "no level" : word === "V" ? "yes" : "no" });
  });
  return out;
}
module.exports = { turns, RULE };
