// The answer key of the drills (lab/drill.js) against a second reading of each definition, written from the words of the skill's
// references/backbone.md and not from the key's code. A key that is wrong teaches wrong.
const test = require("node:test"), assert = require("node:assert/strict");
const D = require("../drill.js"), { market, bars, START } = require("./made-up.js");
const MIN = 60000, MS = { "15m": 15 * MIN, "1h": 60 * MIN, "4h": 240 * MIN, "1d": 1440 * MIN };
const rowsOf = (b) => Object.fromEntries(Object.entries(b).map(([k, l]) => [k, l.map((c) => [c.time, c.open, c.high, c.low, c.close])]));
const asks = Array.from({ length: 30 }, (_, i) => { const b = bars(market(i * 7919 + 3, 50)), tf = ["15m", "1h", "4h"][i % 3]; return { b, tf, moment: START + 49 * MS["1d"] + (i % 5) * 4 * MS["1h"] }; });
const closed = ({ b, tf, moment }, k = tf) => b[k].filter((c) => c.time + MS[k] <= moment);
const key = (q, concept, b = q.b) => D.key({ concept, tf: q.tf, moment: q.moment, bars: rowsOf(b) });

test("the key reads closed candles only", () => {
  for (const q of asks.slice(0, 9)) {
    const later = Object.fromEntries(Object.entries(q.b).map(([k, l]) => [k, l.map((c) => (c.time + MS[k] > q.moment ? { ...c, high: c.high * 2, low: c.low / 2, close: c.close * 2 } : c))]));
    for (const c of Object.keys(D.CONCEPTS)) assert.deepEqual(key(q, c, later), key(q, c), c);
  }
});

test("the last candle against the one before it", () => {
  const seen = new Set();
  for (const q of asks) for (const back of [0, 1, 2, 3, 4, 5]) {
    const at = { ...q, moment: q.moment - back * MS[q.tf] }, l = closed(at), c = l.at(-1), p = l.at(-2), got = key(at, "candle").key;
    let want = "inside"; if (c.high > p.high) want = "wick over"; if (c.low < p.low) want = want === "wick over" ? "both wicks" : "wick under"; if (c.close > p.high) want = "closed over"; if (c.close < p.low) want = "closed under";
    assert.equal(got.past, want); assert.equal(got.side, c.close >= c.open ? "up" : "down"); seen.add(want);
  }
  assert.ok(seen.size >= 5, [...seen].join());
});

test("the newest break, read forward candle by candle from the words", () => {
  for (const q of asks) {
    const l = closed(q); let hi = null, lo = null, last = null, dirWas = 0;
    for (let i = 2; i < l.length; i++) {
      const [a, m, c] = [l[i - 2], l[i - 1], l[i]];
      if (m.high >= a.high && m.high > c.high) hi = { p: m.high, used: false };
      if (m.low <= a.low && m.low < c.low) lo = { p: m.low, used: false };
      if (hi && !hi.used && m.close <= hi.p && c.close > hi.p) { hi.used = true; last = { dir: "up", line: hi.p, kind: dirWas === -1 ? "CHoCH" : "BOS", ago: l.length - 1 - i }; dirWas = 1; }
      if (lo && !lo.used && m.close >= lo.p && c.close < lo.p) { lo.used = true; last = { dir: "down", line: lo.p, kind: dirWas === 1 ? "CHoCH" : "BOS", ago: l.length - 1 - i }; dirWas = -1; }
    }
    assert.deepEqual(key(q, "break").key, { kind: last.kind, dir: last.dir, line: last.line, ago: last.ago });
  }
});

test("the newest gap and the extremes of the last 48 candles", () => {
  let gaps = 0;
  for (const q of asks) {
    const l = closed(q), { key: g, unit } = key(q, "gap"), all = [];
    for (let i = l.length - 48; i < l.length; i++) { const x = l[i - 2], z = l[i]; if (z.low - x.high >= unit / 4) all.push({ dir: "up", high: z.low, low: x.high }); if (x.low - z.high >= unit / 4) all.push({ dir: "down", high: x.low, low: z.high }); }
    assert.deepEqual(g, all.at(-1) || null); gaps += !!g;
    const e = key(q, "extremes").key, near = l.slice(-48).sort((a, b) => b.high - a.high); assert.equal(e.high, near[0].high); assert.equal(e.low, near.sort((a, b) => a.low - b.low)[0].low);
  }
  assert.ok(gaps > 5);
});

test("a limit held harder drops the gap that sits on it", () => {
  const u = 15 * MIN, row = (i, l, h) => [START + i * u, l, h, l, h], flat = Array.from({ length: 60 }, (_, i) => row(i, 100, 101));
  flat[57] = row(57, 100, 101); flat[58] = row(58, 101, 102); flat[59] = row(59, 101.28, 102.28);
  const ask = (bend) => D.key({ concept: "gap", tf: "15m", moment: START + 60 * u, bend, bars: { "15m": flat } }).key;
  assert.equal(ask(1).dir, "up"); assert.equal(ask(1.25), null);
});

test("the EMAs against a second way to work them out, and a line too close to call is no question", () => {
  const seen = new Set();
  for (const q of asks) {
    const l = closed(q), run = (n) => l.reduce((a, c) => (a === null ? c.close : a + (2 / (n + 1)) * (c.close - a)), null), f = run(8), s = run(14), c = l.at(-1).close, { key: k, unit } = key(q, "ema");
    assert.equal(k.fast, f > s ? "over" : "under"); assert.equal(k.price, c > Math.max(f, s) ? "over both" : c < Math.min(f, s) ? "under both" : "between"); seen.add(k.price);
    const near = Math.min(Math.abs(f - s), Math.abs(c - f), Math.abs(c - s)) < unit / 10, hard = D.key({ concept: "ema", tf: q.tf, moment: q.moment, bend: 1.25, bars: rowsOf(q.b) }).key;
    assert.equal(hard.fast === "too close", near);
  }
  assert.ok(seen.size > 1);
});

test("the session running and the last one that ended, by the New York clock", () => {
  const at = { b: bars(market(5, 50)), tf: "15m" }, day = START + 48 * MS["1d"]; // winter: New York is 5 hours behind UTC
  for (const [h, now, last, from, to] of [[8, "London", "Asia", 1, 5], [11, "none", "London", 7, 10], [15, "New York AM", "London", 7, 10], [19, "New York PM", "New York Lunch", 17, 18]]) {
    const k = D.key({ concept: "session", tf: "15m", moment: day + h * MS["1h"], bars: rowsOf(at.b) }).key;
    const l = at.b["15m"].filter((c) => c.time >= day + from * MS["1h"] && c.time < day + to * MS["1h"]);
    assert.deepEqual(k, { now, last, high: Math.max(...l.map((c) => c.high)), low: Math.min(...l.map((c) => c.low)) });
  }
});

test("a zone holds its whole pause, nothing went through it, and none stands nearer", () => {
  let seen = 0;
  for (const q of asks) {
    const l = closed(q), price = l.at(-1).close, { key: z } = key(q, "zone");
    for (const side of ["demand", "supply"]) if (z[side]) {
      const { high, low } = z[side], up = side === "demand", far = up ? low : high;
      const i = l.findLastIndex((c) => (up ? c.low : c.high) === far); assert.ok(i > 0, "the far edge is a wick");
      assert.ok(l.slice(i + 1).every((c) => (up ? c.low >= low : c.high <= high)), "no wick went through it");
      assert.ok(up ? low <= price : high >= price); seen++;
    }
  }
  assert.ok(seen > 30);
});

test("yesterday's high and low and what the hours of today did with them", () => {
  const states = new Set();
  for (const q of asks) for (const h of [0, 3, 7, 11, 17]) {
    const at = { ...q, moment: q.moment + h * MS["1h"] }; if (at.moment > START + 50 * MS["1d"]) continue;
    const day = at.moment - ((at.moment - START) % MS["1d"]), y = q.b["15m"].filter((c) => c.time >= day - MS["1d"] && c.time < day), t = q.b["15m"].filter((c) => c.time >= day && c.time + MS["15m"] <= at.moment);
    if (!t.length) continue;
    const k = key(at, "levels").key, high = Math.max(...y.map((c) => c.high)); assert.equal(k.pdh, high);
    const want = !t.some((c) => c.high > high) ? "not reached" : t.at(-1).close > high ? "closed past" : "closed back"; assert.equal(k.pdh_state, want); states.add(want);
  }
  assert.equal(states.size, 3);
});

test("top down: the two directions, and places wholly over and under price that nothing nearer or higher covers", () => {
  let one = 0, inside = 0, stood = 0;
  for (const q of asks) {
    const { key: k } = key({ ...q, tf: "15m" }, "topdown"), price = closed(q, "15m").at(-1).close, dir = (tf) => key({ ...q, tf }, "break").key.dir;
    assert.equal(k.daily, dir("1d")); assert.equal(k.four, dir("4h")); assert.equal(k.bias, k.daily === k.four ? k.daily : "split");
    for (const [side, up] of [["above", true], ["below", false]]) {
      const z = k[side], near = (tf) => { const w = key({ ...q, tf }, "zone").key[up ? "supply" : "demand"]; return w && (up ? w.low > price : w.high < price) ? w : null; };
      const four = near("4h"); if (z) assert.ok(up ? z.low > price : z.high < price);
      if (four) assert.ok(z && (up ? z.low <= four.low : z.high >= four.high), "never further than the nearest 4H zone");
      if (z && z.tf === "1h" && four) { one++; assert.ok(z.low > four.high || z.high < four.low, "a 1H zone never on a 4H one"); }
    }
    inside += k.inside !== "none";
    for (const w of Object.values(key({ ...q, tf: "4h" }, "zone").key)) if (w && w.low <= price && w.high >= price) {
      stood++; for (const z of [k.above, k.below]) if (z) assert.ok(z.low > w.high || z.high < w.low, "a place to go to never touches the one price stands in");
    }
  }
  assert.ok(one > 2 && inside > 2 && stood > 2, `${one} ${inside} ${stood}`);
});

test("A and B: only at one place, each to the clean place of its side and worth 1R, the turn only after price came in", () => {
  const seen = { air: 0, a: 0, b: 0, poor: 0, yes: 0, no: 0, wall: 0, shut: 0 };
  for (const q of asks) for (let h = 0; h < 40; h++) {
    const at = { ...q, tf: "15m", moment: q.moment - h * MS["4h"] }, t = key(at, "topdown").key, { key: k } = key(at, "ways"), l = closed(at, "15m"), price = l.at(-1).close;
    if (k.place === "several") continue;
    if (!k.place) { seen.air++; assert.equal(t.inside, "none"); assert.deepEqual(k, { place: null, a: null, b: null, turn: "no" }); continue; }
    const up = k.place.side === "demand", { high, low } = k.place, far = up ? low : high; assert.equal(t.inside, k.place.side); assert.ok(low <= price && price <= high);
    const [ga, gb] = up ? [t.above && t.above.low, t.below && t.below.high] : [t.below && t.below.high, t.above && t.above.low];
    // a standing 4H zone the way meets first, touching the place: found with the plain zone question
    const w4 = key({ ...at, tf: "4h" }, "zone").key, wall = (dir) => { const y = dir === 1 ? w4.supply : w4.demand; return y && !(y.high === high && y.low === low) && y.low <= high && y.high >= low && (dir === 1 ? y.high > price : y.low < price); };
    for (const [dir, got] of [[up ? 1 : -1, k.a], [up ? -1 : 1, k.b]]) if (wall(dir)) { assert.equal(got, null, "never past a place that stands in the way"); seen.wall++; }
    for (const [name, got, goal, reward, risk] of [["a", k.a, ga, Math.abs(ga - price), Math.abs(price - far)], ["b", k.b, gb, Math.abs(gb - far), high - low]]) {
      if (goal === null) assert.equal(got, null); else if (reward >= risk) { if (got === null) seen.shut++; else { assert.equal(got, goal); seen[name]++; } } else { assert.equal(got, null); seen.poor++; }
    }
    const { key: br } = key(at, "break"), stay = l.slice(l.findLastIndex((c) => c.close < low || c.close > high) + 1);
    assert.equal(k.turn, br.dir === (up ? "up" : "down") && br.ago < stay.length ? "yes" : "no"); seen[k.turn]++;
  }
  assert.ok(Object.values(seen).every((n) => n > 2), JSON.stringify(seen));
});
