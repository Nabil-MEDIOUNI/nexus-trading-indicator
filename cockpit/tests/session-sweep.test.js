// The session sweep family as a person draws it (road A): the session ranges, the sweep of an earlier session's high or low
// with a close back inside, the range's width against its recent median, the CISD after the sweep, the previous 4H and 1H
// candles' lines and the room to the nearest opposite line. Made up candles, no network, no history.
//   node --test cockpit/tests/session-sweep.test.js
"use strict";
const test = require("node:test");
const assert = require("node:assert");
const S = require("../engine/session-sweep.js");
const ME = require("../engine/map-events.js");

const MIN = 60000, HOUR = 60 * MIN;
// Wednesday 14 January 2026, both clocks on winter time: New York is UTC minus 5. Asia 01:00 to 05:00 UTC, London 07:00 to
// 10:00, New York AM 14:30 to 16:00, New York PM 18:30 to 21:00.
const DAY = Date.UTC(2026, 0, 14);
const at = (h, m = 0) => DAY + h * HOUR + m * MIN;
const flat = (t) => ({ time: t, open: 100, high: 100, low: 100, close: 100 });
// a day of flat 1m candles at 100, with the given candles put in: { "HH:MM": [open, high, low, close] }
function day(patch) {
  const out = [];
  for (let i = 0; i < 1440; i++) out.push(flat(DAY + i * MIN));
  for (const [hm, [o, h, l, c]] of Object.entries(patch)) {
    const [hh, mm] = hm.split(":").map(Number);
    out[hh * 60 + mm] = { time: at(hh, mm), open: o, high: h, low: l, close: c };
  }
  return out;
}
// 1m candles joined into candles of `n` minutes
function agg(bars, n) {
  const out = [];
  for (const b of bars) {
    const t = b.time - (b.time % (n * MIN)), last = out[out.length - 1];
    if (last && last.time === t) { last.high = Math.max(last.high, b.high); last.low = Math.min(last.low, b.low); last.close = b.close; } else out.push({ time: t, open: b.open, high: b.high, low: b.low, close: b.close });
  }
  return out;
}
const PATCH = {
  "02:00": [100, 101, 100, 100], // the Asia high, 101
  "03:00": [100, 100, 99, 100], // the Asia low, 99
  // London: three up candles into a wick past the Asia high, a close back inside, then a close under the run's first open
  "07:20": [100, 100.4, 100, 100.4],
  "07:21": [100.4, 100.8, 100.4, 100.8],
  "07:22": [100.8, 101.5, 100.8, 101.2],
  "07:23": [101.2, 101.3, 100.6, 100.7],
  "07:24": [100.7, 100.7, 99.8, 99.9],
  // New York AM: a wick under the London low (99.8) that closes back inside at once
  "14:40": [100, 100, 99.5, 99.9],
  // after New York AM, before New York PM: its low is taken early. Then New York PM takes it again
  "17:00": [100, 100, 99.4, 100],
  "19:00": [100, 100, 99.3, 100],
};
const BARS = day(PATCH);

test("session ranges: Asia, London, New York AM and New York PM, each with its high, low and whether it is complete", () => {
  const r = S.sessionRanges(BARS, MIN);
  const of = (key) => r.find((x) => x.key === key);
  assert.deepStrictEqual(r.map((x) => x.key), ["Asia", "London", "NYAM", "NYPM"]);
  assert.deepStrictEqual([of("Asia").high, of("Asia").low, of("Asia").from, of("Asia").to, of("Asia").complete], [101, 99, at(1), at(5), true]);
  assert.deepStrictEqual([of("London").high, of("London").low, of("London").from, of("London").to], [101.5, 99.8, at(7), at(10)]);
  assert.deepStrictEqual([of("NYAM").from, of("NYAM").to, of("NYAM").low], [at(14, 30), at(16), 99.5]);
  assert.deepStrictEqual([of("NYPM").from, of("NYPM").to, of("NYPM").low], [at(18, 30), at(21), 99.3]);
  assert.strictEqual(of("Asia").highAt, at(2));
  assert.strictEqual(of("Asia").knownAt, at(5));
  // cut inside London: London is drawn so far, not complete, and has no knownAt
  const cut = S.sessionRanges(BARS.filter((b) => b.time < at(8)), MIN).find((x) => x.key === "London");
  assert.deepStrictEqual([cut.complete, cut.knownAt, cut.high], [false, null, 101.5]);
  // the last minute of London closed at 10:00: complete by its close
  assert.strictEqual(S.sessionRanges(BARS.filter((b) => b.time < at(10)), MIN).find((x) => x.key === "London").complete, true);
});

test("the sweep and the close back inside, at 1m, 5m and 15m, for the three members", () => {
  for (const n of [1, 5, 15]) {
    const bars = n === 1 ? BARS : agg(BARS, n), ms = n * MIN;
    const la = S.sessionSweeps(bars, ms, { swept: "Asia", window: "London" });
    assert.strictEqual(la.length, 1, `${n}m L-ASIA`);
    const s = la[0];
    assert.deepStrictEqual([s.side, s.dir, s.level, s.windowFrom, s.windowTo, s.takenBefore], ["high", -1, 101, at(7), at(10), null], `${n}m`);
    const takeBar = n === 15 ? at(7, 15) : n === 5 ? at(7, 20) : at(7, 22);
    const backBar = n === 1 ? at(7, 23) : takeBar; // at 5m and 15m the candle that took the high closed back inside
    assert.strictEqual(s.takenAt, takeBar, `${n}m takenAt`);
    assert.strictEqual(s.reclaim.at, backBar, `${n}m reclaim`);
    assert.strictEqual(s.reclaim.knownAt, backBar + ms, `${n}m reclaim knownAt`);
    assert.strictEqual(s.extreme, 101.5);
    const am = S.sessionSweeps(bars, ms, { swept: "London", window: "NYAM" });
    assert.deepStrictEqual(am.map((x) => [x.side, x.level, x.takenAt, x.reclaim && x.reclaim.at]), [["low", 99.8, at(14, n === 1 ? 40 : n === 5 ? 40 : 30), at(14, n === 1 ? 40 : n === 5 ? 40 : 30)]], `${n}m AM-LONDON`);
    const pm = S.sessionSweeps(bars, ms, { swept: "NYAM", window: "NYPM" });
    assert.strictEqual(pm.length, 1, `${n}m PM-AM`);
    assert.strictEqual(pm[0].takenBefore, at(17, 0), `${n}m taken before the window`);
    assert.strictEqual(pm[0].side, "low");
  }
});

test("a wick to the tick takes nothing, and a sweep with no close back inside by the window's end has no reclaim", () => {
  const tick = day(Object.assign({}, PATCH, { "07:22": [100.8, 101, 100.8, 101], "07:23": [101, 101, 100.6, 100.7] }));
  assert.deepStrictEqual(S.sessionSweeps(tick, MIN, { swept: "Asia", window: "London" }), []);
  // London takes the Asia high at 09:59 and closes beyond it: the window ends with no close back inside
  const late = day({ "02:00": [100, 101, 100, 100], "03:00": [100, 100, 99, 100], "09:59": [100, 101.4, 100, 101.3] });
  const s = S.sessionSweeps(late, MIN, { swept: "Asia", window: "London" });
  assert.deepStrictEqual([s.length, s[0].takenAt, s[0].reclaim, s[0].cisd], [1, at(9, 59), null, null]);
});

test("CISD: after the sweep, the first close past the open of the run of candles that made it", () => {
  const s = S.sessionSweeps(BARS, MIN, { swept: "Asia", window: "London" })[0];
  // the run of up candles into the high is 07:20 to 07:22, its first open is 100, and 07:24 is the first close under it
  assert.deepStrictEqual(s.cisd, { at: at(7, 24), knownAt: at(7, 25), dir: -1, line: 100, runFrom: at(7, 20), extreme: 101.5, extremeAt: at(7, 22), close: 99.9 });
  // and the function alone, from the candle that took the line, on a mirror (a low swept, a run of down candles)
  const mirror = BARS.map((b) => ({ time: b.time, open: 200 - b.open, high: 200 - b.low, low: 200 - b.high, close: 200 - b.close }));
  const i = mirror.findIndex((b) => b.time === at(7, 22));
  const c = S.cisd(mirror, i, 1, { until: at(10) });
  assert.deepStrictEqual([c.at, c.line, c.extreme, c.close], [at(7, 24), 100, 98.5, 100.1]);
  // a close at the line is not past it
  const atLine = BARS.map((b) => (b.time === at(7, 24) ? Object.assign({}, b, { close: 100 }) : b));
  assert.strictEqual(S.cisd(atLine, BARS.findIndex((b) => b.time === at(7, 22)), -1, { until: at(7, 30) }), null);
});

test("range skip: too wide or too narrow against the median of the earlier ranges of its kind", () => {
  // 8 Asia ranges, widths 2, 2, 2, 2, 2, then 5 (wide), 0.5 (narrow), 2.2 (fit)
  const widths = [2, 2, 2, 2, 2, 5, 0.5, 2.2];
  const ranges = widths.map((w, k) => ({ key: "Asia", from: DAY + k * 86400000, to: DAY + k * 86400000 + 4 * HOUR, high: 100 + w, low: 100, open: 100, close: 100 + w / 2, complete: true, knownAt: DAY + k * 86400000 + 4 * HOUR }));
  ranges.push({ key: "London", from: DAY, to: DAY + HOUR, high: 101, low: 100, open: 100, close: 101, complete: true, knownAt: DAY + HOUR });
  const q = S.rangeQuality(ranges, { lookback: 20, wide: 2, narrow: 0.5, minHistory: 5 });
  const asia = q.filter((x) => x.key === "Asia");
  assert.deepStrictEqual(asia.slice(0, 5).map((x) => x.median), [null, null, null, null, null], "too little history");
  assert.deepStrictEqual(asia.slice(5).map((x) => [x.median, x.tooWide, x.tooNarrow]), [[2, true, false], [2, false, true], [2, false, false]]);
  assert.strictEqual(asia[5].ratio, 2.5);
  assert.strictEqual(asia[5].closePos, 0.5);
  // the London range has no history of its own kind
  assert.strictEqual(q.find((x) => x.key === "London").median, null);
  // the defaults are numbers, not rules: they are exported for a card to name
  assert.deepStrictEqual(S.RANGE_DEFAULTS, { lookback: 20, wide: 2, narrow: 0.5, minHistory: 5 });
  // a range not yet complete is never measured
  const open = S.rangeQuality([Object.assign({}, ranges[0], { complete: false, knownAt: null })]);
  assert.strictEqual(open[0].ratio, null);
});

test("the previous 4H and 1H candles' highs and lows, as lines, the same 4H candle as the map's period layer", () => {
  const h1 = agg(BARS, 60), h4 = agg(BARS, 240);
  // at 07:30 the last 4H candle closed is 00:00 to 04:00 (high 101 at 02:00), the last 1H candle closed is 06:00 to 07:00
  const lines = S.previousLines({ h4, h1 }, at(7, 30));
  assert.deepStrictEqual(lines.map((l) => [l.tf, l.side, l.y, l.from]), [["4h", "high", 101, at(0)], ["4h", "low", 99, at(0)], ["1h", "high", 100, at(6)], ["1h", "low", 100, at(6)]]);
  // at the close of the 04:00 candle exactly, it is the previous candle
  assert.strictEqual(S.previousCandle(h4, 4 * HOUR, at(8)).time, at(4));
  assert.strictEqual(S.previousCandle(h4, 4 * HOUR, at(8) - 1).time, at(0));
  assert.strictEqual(S.previousCandle(h4, 4 * HOUR, at(3)), null);
  // the map's period layer gives the same 4H candle known at the same time
  for (const t of [at(4), at(9), at(13), at(23, 59)]) {
    const p = ME.mapAt(ME.events(h4, "4h", ["period"]), null, t).events.filter((e) => e.kind === "period").pop();
    const c = S.previousCandle(h4, 4 * HOUR, t);
    assert.deepStrictEqual([c.time, c.high, c.low], [p.drawnAt, p.high, p.low]);
  }
});

test("room: the distance from the entry to the nearest opposite line, in units of the stop distance", () => {
  const lines = [{ y: 104, kind: "a" }, { y: 103, kind: "b" }, { y: 97, kind: "c" }, { y: 100, kind: "at entry" }];
  // a long at 100, stop 99: the nearest line above is 103, 3R away
  assert.deepStrictEqual(S.room(100, 99, lines), { dir: 1, risk: 1, roomR: 3, line: lines[1] });
  // a short at 100, stop 101.5: the nearest line below is 97, 2R away
  assert.deepStrictEqual(S.room(100, 101.5, lines), { dir: -1, risk: 1.5, roomR: 2, line: lines[2] });
  // nothing in the way
  assert.deepStrictEqual(S.room(100, 99, [{ y: 98 }]), { dir: 1, risk: 1, roomR: Infinity, line: null });
  // no risk, no answer
  assert.strictEqual(S.room(100, 100, lines), null);
});

test("the lines at a time: previous 4H and 1H candles and the complete session ranges, nothing known later", () => {
  const h1 = agg(BARS, 60), h4 = agg(BARS, 240), ranges = S.sessionRanges(BARS, MIN);
  const lines = S.levelsAt(at(7, 30), { h4, h1, ranges });
  // Asia ended at 05:00, London is still open at 07:30: only Asia's two lines from the sessions
  assert.deepStrictEqual(lines.filter((l) => l.source === "session").map((l) => [l.key, l.side, l.y]), [["Asia", "high", 101], ["Asia", "low", 99]]);
  assert.strictEqual(lines.filter((l) => l.source === "previous").length, 4);
  assert.ok(lines.every((l) => l.knownAt <= at(7, 30)));
});

// ---- no lookahead: a value known at a candle's close never changes when later candles arrive
function walk(n, ms, seed, t0) {
  let a = seed >>> 0;
  const rnd = () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  const out = [];
  let p = 100;
  for (let i = 0; i < n; i++) {
    const o = p, c = Math.max(1, o * (1 + (rnd() - 0.5) * 0.004)), h = Math.max(o, c) * (1 + rnd() * 0.002), l = Math.min(o, c) * (1 - rnd() * 0.002);
    out.push({ time: t0 + i * ms, open: o, high: h, low: l, close: c });
    p = c;
  }
  return out;
}

test("no lookahead: ranges, sweeps, CISDs and range checks known at a cut are the same in the full history", () => {
  const all = walk(8 * 1440, MIN, 21, Date.UTC(2026, 2, 2)); // eight days over the US clock change of 8 March 2026
  const members = [["Asia", "London"], ["London", "NYAM"], ["NYAM", "NYPM"]];
  for (const n of [1, 5, 15]) {
    const bars = n === 1 ? all : agg(all, n), ms = n * MIN;
    const full = { ranges: S.sessionRanges(bars, ms), sweeps: members.map(([a, b]) => S.sessionSweeps(bars, ms, { swept: a, window: b })) };
    const fq = S.rangeQuality(full.ranges, { minHistory: 3 });
    const key = (x) => x.key + "|" + x.from;
    let seen = 0;
    for (let cut = 97; cut < bars.length; cut += Math.floor(bars.length / 23)) {
      const part = bars.slice(0, cut), t = part[part.length - 1].time + ms;
      const r = S.sessionRanges(part, ms);
      for (const x of r.filter((x) => x.complete)) assert.deepStrictEqual(x, full.ranges.find((y) => key(y) === key(x)), `${n}m range at ${cut}`);
      for (const x of S.rangeQuality(r, { minHistory: 3 }).filter((x) => x.complete)) assert.deepStrictEqual(x, fq.find((y) => key(y) === key(x)), `${n}m quality at ${cut}`);
      members.forEach(([a, b], m) => {
        for (const x of S.sessionSweeps(part, ms, { swept: a, window: b })) {
          const y = full.sweeps[m].find((z) => z.rangeFrom === x.rangeFrom && z.side === x.side);
          assert.ok(y, `${n}m a sweep at ${cut} is in the full history`);
          assert.deepStrictEqual([x.takenAt, x.takenBefore, x.level], [y.takenAt, y.takenBefore, y.level]);
          if (x.reclaim) { seen++; assert.deepStrictEqual(x.reclaim, y.reclaim, `${n}m reclaim at ${cut}`); assert.ok(x.reclaim.knownAt <= t); }
          if (x.cisd) { assert.deepStrictEqual(x.cisd, y.cisd, `${n}m cisd at ${cut}`); assert.ok(x.cisd.knownAt <= t); }
        }
      });
    }
    assert.ok(seen > 0, `${n}m the walk held sweeps to compare`);
  }
});
