// How he enters as code (lab/his-way.js) on made up markets: no later candle changes a turn, a market upside down gives the same turns
// upside down, and every order keeps his rules, checked here a second way from the raw candles.
const test = require("node:test"), assert = require("node:assert/strict");
const W = require("../his-way.js"), { market, bars, START } = require("./made-up.js");
const MIN = 60000, Q = 15 * MIN, FROM = START + 20 * 1440 * MIN;

const runs = Array.from({ length: 24 }, (_, i) => { const low = market(i * 6121 + 3, 50), b = bars(low); return { low, b, turns: W.turns({ bars: b, from: FROM }) }; });
const orders = runs.flatMap((r) => r.turns.filter((e) => e.order));

test("the markets hold orders of both sides, and each reason to skip", () => {
  assert.ok(orders.length > 40, `${orders.length} orders`);
  assert.deepEqual([...new Set(orders.map((o) => o.dir))].sort(), [-1, 1]);
  const why = new Set(runs.flatMap((r) => r.turns.map((e) => e.why)));
  for (const w of ["no place", "hours", "under 1R", "against the 4H, yesterday's level not taken", "the hour has not closed back over the level"]) assert.ok(why.has(w), w);
});

test("a turn known at its close never changes when later candles come", () => {
  for (const { low, turns } of runs) for (const e of [...turns.slice(0, 2), ...turns.filter((x) => x.order).slice(0, 2)]) {
    assert.deepEqual(W.turns({ bars: bars(low.filter((c) => c.time + Q <= e.t)), from: FROM }), turns.filter((x) => x.t <= e.t));
  }
});

test("a market upside down gives the same turns upside down", () => {
  for (const { low, turns } of runs.slice(0, 10)) {
    const up = W.turns({ bars: bars(low.map((c) => ({ ...c, open: 2048 - c.open, high: 2048 - c.low, low: 2048 - c.high, close: 2048 - c.close }))), from: FROM });
    const key = (e, d) => [e.t, d * e.dir, e.kind, e.why].join();
    assert.deepEqual(up.map((e) => key(e, -1)).sort(), turns.map((e) => key(e, 1)).sort());
    for (const e of turns.filter((x) => x.order)) {
      const u = up.find((x) => x.t === e.t && x.dir === -e.dir);
      for (const k of ["entry", "stop", "target"]) assert.ok(Math.abs(2048 - u.order[k] - e.order[k]) < 1e-6);
    }
  }
});

test("every order kept his rules", () => {
  for (const { low, turns } of runs) for (const e of turns.filter((x) => x.order)) {
    const d = e.dir, p = (x) => d * x, { entry, stop, target, r } = e.order, at = low.findIndex((c) => c.time + Q === e.t);
    assert.ok(p(low.find((c) => c.time + Q === e.turnAt).close) > p(e.line) && p(e.higherLow) > p(e.low), "a close over the line after a higher low");
    assert.ok(e.taken.includes("day") || p(e.bias["4h"]) === 1, "yesterday's level taken, or with the 4H");
    assert.ok(p(entry) <= p(low[at].close), "a limit on the way back");
    const far = Math.min(p(e.low), e.place.entered ? p(d === 1 ? e.place.lo : e.place.hi) : Infinity), beyond = (far - p(stop)) / Math.abs(entry - stop);
    assert.ok(beyond > 0.01 && beyond < 0.03, `the stop stands ${beyond} of the risk behind the place`);
    assert.ok(r >= 1 && Math.abs(r - (target - entry) / (entry - stop)) < 1e-9 && p(target) > p(low[at].close));
    assert.ok(e.until > e.t && e.until - e.t <= 14 * 60 * MIN);
  }
});

const quiet = Array.from({ length: 60 * 96 }, (_, i) => { const v = 110 + (i % 4 < 2 ? 0.4 : -0.4); return [v, v + 0.5, v - 0.5, v]; });
const last = (rows, before = quiet) => {
  const low = [...before, ...rows].map(([open, high, l, close], i) => ({ time: START + i * Q, open, high, low: l, close })), t = low.at(-1).time + Q;
  return { t, got: W.turns({ bars: bars(low), from: t - Q, use: { place: false, reason: false } }).filter((e) => e.dir === 1) };
};
test("the turn he selected: the line is the first bounce, not the high of the fall", () => {
  const rows = [[110, 110.4, 109, 109.2], [109.2, 109.4, 104, 104.2], [104.2, 104.4, 100, 101], [101, 103, 100.8, 102.6], [102.6, 102.8, 101.4, 101.6], [101.6, 102.4, 101.3, 102.2], [102.2, 104.2, 102, 104]];
  const { t, got } = last(rows);
  assert.equal(got.length, 1);
  assert.deepEqual([got[0].t, got[0].line, got[0].low, got[0].higherLow], [t, 103, 100, 101.3]);
});

// his selection on chart 6 of the school: a big low, a far bounce, a second and higher low, and the turn that starts there
test("his turn on chart 6: it starts at the second low, the big low stays the one that carries the stop", () => {
  const rows = [[98.77, 98.807, 97.715, 98.006], [97.99, 99.112, 97.889, 99.076], [99.055, 99.664, 98.586, 98.591], [98.654, 99.049, 98.375, 98.902], [98.897, 99.223, 98.465, 99.112], [99.086, 99.086, 97.99, 98.285], [98.196, 98.433, 98.027, 98.433],
    [98.433, 98.512, 98.301, 98.38], [98.38, 98.681, 98.38, 98.665], [98.67, 98.749, 98.459, 98.554], [98.559, 98.559, 98.28, 98.359], [98.338, 98.618, 98.206, 98.554], [98.559, 98.686, 98.544, 98.67], [98.67, 98.976, 98.67, 98.976]];
  const { t, got } = last(rows, quiet.map((r) => r.map((v) => 99.9 + (v - 110) * 0.3)));
  assert.equal(got.length, 1);
  assert.deepEqual([got[0].t, got[0].line, got[0].low, got[0].higherLow], [t, 98.749, 97.715, 98.206]);
});

const H4 = 4 * 60 * MIN, four = (rows) => rows.map(([open, high, low, close], i) => ({ time: START + i * H4, open, high, low, close }));
test("a zone stands from the moment price left it until a wick goes through its far edge", () => {
  const calm = Array.from({ length: 20 }, () => [100, 101, 99, 100]), leave = [[100, 100.5, 96, 96.5], [96.5, 97.5, 95.5, 96], [96, 97, 95.6, 96.8], [96.8, 100, 96.7, 99.8], [99.8, 102, 99.5, 101.5]];
  const zone = (rows) => W.pauses(four([...calm, ...leave, ...rows]), H4).filter((z) => z.dir === 1 && z.lo < 96);
  const [z] = zone([[101.5, 102, 98, 98.2], [98.2, 98.5, 95.7, 97]]);
  assert.ok(z && z.brokenAt === null && z.lo === 95.5, "a visit does not end it");
  const [gone] = zone([[101.5, 102, 98, 98.2], [98.2, 98.5, 95.4, 97]]);
  assert.equal(gone.brokenAt, START + 27 * H4, "a wick through it does, at that candle's close");
});

test("the zones known at a moment are the same when later candles come", () => {
  const seen = (z, t) => z.filter((x) => x.knownAt <= t && (x.brokenAt === null || x.brokenAt > t)).map((x) => [x.dir, x.lo, x.hi, x.knownAt].join()).sort();
  for (const { b } of runs.slice(0, 8)) for (const n of [80, 140, 200]) {
    const t = b["4h"][n - 1].time + H4;
    assert.deepEqual(seen(W.pauses(b["4h"].slice(0, n), H4), t), seen(W.pauses(b["4h"], H4), t));
  }
});

test("of the night's turns one is read again at 08:00, and only while price has not been back", () => {
  const night = runs.flatMap(({ low, turns }) => turns.filter((e) => e.night).map((e) => ({ low, e }))), taken = night.filter(({ e }) => e.order);
  assert.ok(taken.length > 3, `${taken.length} orders of the night`);
  assert.equal(new Set(night.map(({ low, e }) => low[0].close + "," + e.t + "," + e.turnAt)).size, new Set(night.map(({ low, e }) => low[0].close + "," + e.t)).size, "one turn a night");
  for (const { low, e } of taken) for (const c of low.filter((x) => x.time >= e.turnAt && x.time + Q <= e.t)) assert.ok(e.dir === 1 ? c.low > e.order.entry : c.high < e.order.entry);
});

test("no order stands inside a fresh 4H zone against it", () => {
  for (const { b, turns } of runs) for (const e of turns.filter((x) => x.order)) {
    const day = b["15m"].filter((c) => c.time >= e.t - 1440 * MIN && c.time + Q <= e.t);
    for (const z of W.pauses(b["4h"], H4)) {
      if (z.dir === e.dir || z.knownAt > e.t || (z.brokenAt !== null && z.brokenAt <= e.t) || e.order.entry < z.lo || e.order.entry > z.hi) continue;
      const inside = day.map((c) => c.time >= z.knownAt && (z.dir === -1 ? c.high >= z.lo : c.low <= z.hi));
      let visits = 0, left = -Infinity;
      inside.forEach((x, i) => { if (x) { if (i - left > 4) visits++; left = i; } });
      assert.ok(visits >= 2, `${z.lo} to ${z.hi} was new, the entry ${e.order.entry} stood in it`);
    }
  }
});

// The answer key: the trader's own order and selections, with the candles behind them. His data, so it stays out of the repo and the
// test is skipped where it is missing
const fs = require("node:fs"), KEY = require("node:path").join(__dirname, "..", "..", "data", "playground", "key", "his-way.json");
test("his own order and selections come out of the code", { skip: !fs.existsSync(KEY) && "no answer key on this computer" }, () => {
  for (const k of JSON.parse(fs.readFileSync(KEY, "utf8"))) {
    const b = Object.fromEntries(Object.entries(k.bars).map(([tf, l]) => [tf, l.map(([time, open, high, low, close]) => ({ time, open, high, low, close }))]));
    const e = W.turns({ bars: b, from: k.t - 3600000 }).filter((x) => x.dir === k.dir && x.tf === "15m").at(-1);
    assert.ok(e, k.name);
    if (k.turn) for (const f of ["line", "higherLow"]) assert.ok(Math.abs(e[f] - k.turn[f]) < 0.01, `${k.name}: ${f} ${e[f]}`);
    if (k.order) {
      const [entry, stop, target] = k.order, risk = Math.abs(entry - stop);
      for (const [f, want] of Object.entries({ entry, stop, target })) assert.ok(Math.abs(e.order[f] - want) < 0.03 * risk, `${k.name}: ${f} ${e.order[f]}, his ${want}`);
    }
  }
});
