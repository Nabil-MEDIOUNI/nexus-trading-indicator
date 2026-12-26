// The judge of lab/sweeps.js: liquidity from the raw 1m candles alone, one candle after the other as if live. It shares no code with the engine
// or the script: the script looks back from a moment, this walks forward and keeps what stands. RULE holds the plain rules, each broken on
// purpose by lab/sweeps-years.js.
//   walk(minutes, tf, clock, rule)   -> [{ t, close, over, under, rest, met, back, undone, used }], one a candle, as it stood at its close.
//   open: the levels price closed past and has not come back over, while they are watched
//   used: the levels that candle still had and that hold nothing any more, each with its word
"use strict";
const K = require("./levels-check.js"), MIN = 60000;
const RULE = {
  ...K.RULE,
  how: (far, close, p, s) => (far === p ? "touched" : close * s <= p * s ? "swept" : "past"), // the stops lie past the level
  once: true, // the first candle to reach a level uses it up
  further: (a, b, s) => (a * s > b * s ? a : b), // of two equal highs the stops lie past the higher one
  near: 0.1, // two turns are equal within a tenth of the average candle
  dead: true, // a pair price passed before it was known holds nothing
  watch: true, // one closed past just before its renewal is watched on
  ahead: true, // what the next candle meets is known at this close
  aged: true, // a session's level ends with its day
  undo: true, // a level taken and closed past later is told once more, until the next of its kind is there
  hold: 4, // more candles than this past a level and the way back was no sweep
  known: 3, // a turn is known once this many candles lie on its other side
};

const HALF_HOUR = 30 * MIN;

function walk(minutes, tf, clock = K.byDate, rule = RULE) {
  const step = K.TF[tf], c = K.group(minutes, step, rule.start), out = [], run = {}, turn = { side: 1, 1: null, "-1": null };
  const periods = [["P4H", "4h", 60 * MIN], ["PD", "1d", 240 * MIN], ["PW", "1w", 0]].filter(([, big, most]) => (big === "1w" ? tf === "1d" : step <= most)).map(([name, big]) => ({ name, big, blocks: K.group(minutes, K.TF[big], rule.start), start: null, empty: true }));
  // live: what each name stands for now. before: the one it replaced, kept only while price has closed past it and not come back
  const live = new Map(), before = new Map();
  const renew = (name, l) => { const old = live.get(name); if (rule.watch && old && old.state === "past") before.set(name, old); else before.delete(name); if (l) live.set(name, l); else live.delete(name); };
  const fresh = (p, s, day = null) => ({ p, s, day, state: "stands" });
  const agedAt = (t) => { if (rule.aged) for (const m of [live, before]) for (const [name, l] of [...m]) if (l.day !== null && l.day < rule.day(t)) m.delete(name); };
  const periodsAt = (t) => { for (const p of periods) {
    const start = rule.start(t, K.TF[p.big]); if (start === p.start) continue;
    const b = rule.before(p.blocks, start), pair = b && [[`${p.name}H`, fresh(b.h, 1)], [`${p.name}L`, fresh(b.l, -1)]], first = p.start === null || !p.empty;
    p.start = start; p.empty = true; if (!pair) continue;
    for (const [name, l] of pair) if (first) renew(name, l); else live.set(name, l); // a period nobody traded in replaced nothing
  } };
  let average = null, sum = 0;
  c.forEach((b, n) => {
    periodsAt(b.t); periods.forEach((p) => { p.empty = false; });
    if (step <= HALF_HOUR) for (const [name, from, to] of K.SESSIONS) {
      const m = clock(b.t), r = run[name]; if (m < from || m >= to) { if (r) { if (!r.told) { live.set(`${name} high`, fresh(r.h, 1, r.day)); live.set(`${name} low`, fresh(r.l, -1, r.day)); } run[name] = null; } continue; }
      if (r) { Object.assign(r, { h: Math.max(r.h, b.h), l: Math.min(r.l, b.l), day: rule.day(b.t), told: false }); live.delete(`${name} high`); live.delete(`${name} low`); }
      else { run[name] = { h: b.h, l: b.l, day: rule.day(b.t), told: false }; renew(`${name} high`, null); renew(`${name} low`, null); }
    }
    agedAt(b.t);
    const met = [], back = [], undone = [], row = (name, l) => ({ name, side: l.s === 1 ? "high" : "low", p: l.p });
    for (const [name, l] of [...before, ...live]) {
      const far = l.s === 1 ? b.h : b.l;
      if (l.state === "past" && b.c * l.s <= l.p * l.s) { l.state = "late"; l.long = n - l.n; back.push({ ...row(name, l), candles: n - l.n }); continue; }
      if (rule.undo && live.get(name) === l && !l.undone && l.state !== "stands" && l.state !== "past" && b.c * l.s > l.p * l.s) { l.undone = true; undone.push({ ...row(name, l), was: l.state === "touched" ? "touched" : l.long > rule.hold ? "stood" : "swept" }); }
      if (l.state !== "stands" && (rule.once || l.state === "past")) continue;
      if (far * l.s < l.p * l.s) continue;
      l.state = rule.how(far, b.c, l.p, l.s); l.n = n; met.push({ ...row(name, l), how: l.state });
    }
    const used = [...live].filter(([, l]) => l.state !== "stands").map(([name, l]) => ({ ...row(name, l), state: l.state }));
    // the average candle: the first 200 as they are, then each new one weighs a two hundredth
    const tr = n ? Math.max(b.h, c[n - 1].c) - Math.min(b.l, c[n - 1].c) : b.h - b.l;
    if (n < 200) { sum += tr; if (n === 199) average = sum / 200; } else average += (tr - average) / 200;
    const i = n - rule.known;
    if (i >= 0) {
      const later = c.slice(i + 1, n + 1), side = later.every((x) => x.h < c[i].h) ? 1 : later.every((x) => x.l > c[i].l) ? -1 : turn.side;
      if (side !== turn.side) {
        const p = side === 1 ? c[i].h : c[i].l, was = turn[side];
        if (was && average !== null && Math.abs(was.p - p) < rule.near * average) {
          const far = rule.further(was.p, p, side), from = far === p ? i : was.i, gone = rule.dead && c.slice(from + 1, n + 1).some((x) => (side === 1 ? x.h >= far : x.l <= far));
          renew(side === 1 ? "EQH" : "EQL", gone ? null : fresh(far, side));
        }
        turn[side] = { p, i }; turn.side = side;
      }
    }
    // the close can be the end of a period or a session: what the next candle meets is known now
    const next = b.t + step;
    if (rule.ahead) {
      periodsAt(next);
      if (step <= HALF_HOUR) for (const [name, from, to] of K.SESSIONS) { const r = run[name], m = clock(next); if (r && (m < from || m >= to)) { r.told = true; live.set(`${name} high`, fresh(r.h, 1, r.day)); live.set(`${name} low`, fresh(r.l, -1, r.day)); } }
      agedAt(next);
    }
    const rest = [...live].filter(([, l]) => l.state === "stands"), near = (s) => {
      const l = rest.filter(([, x]) => x.s === s).sort((x, y) => (x[1].p - y[1].p) * s); // the level nearest to price is the lowest high, the highest low
      return l.length ? { p: l[0][1].p, names: l.filter((x) => x[1].p === l[0][1].p).map((x) => x[0]).sort() } : null;
    };
    const order = (list) => ["high", "low"].flatMap((side) => list.filter((x) => x.side === side).sort((x, y) => (side === "high" ? y.p - x.p : x.p - y.p) || (x.name < y.name ? -1 : 1)));
    out.push({ t: b.t, close: b.c, over: near(1), under: near(-1), rest: rest.map(([name, l]) => row(name, l)), met: order(met), back: order(back), undone: order(undone), used, open: [...before, ...live].filter(([, l]) => l.state === "past").map(([name, l]) => row(name, l)) });
  });
  return out;
}
module.exports = { walk, RULE };
