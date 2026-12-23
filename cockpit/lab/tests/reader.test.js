// The reader (lab/reader.js) on made up markets: a later candle never changes a step, a market turned upside down gives the same
// steps turned upside down, and every order keeps the trader's rules.
const test = require("node:test"), assert = require("node:assert/strict");
const R = require("../reader.js");
const MIN = 60000, Q = 15 * MIN, START = Date.UTC(2001, 0, 1); // a Monday

// a market of 15m candles that wanders, and its higher candles
function market(seed, days) {
  let s = seed, p = 100, drift = 0; const rnd = () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; }, low = [];
  for (let i = 0; i < days * 96; i++) {
    if (i % 40 === 0) drift = (rnd() - 0.5) * 0.25;
    const open = p, close = open + drift + (rnd() - 0.5) * 0.7; p = close;
    low.push({ time: START + i * Q, open, high: Math.max(open, close) + rnd() * 0.2, low: Math.min(open, close) - rnd() * 0.2, close });
  }
  return low;
}
function bars(low) {
  const out = { "15m": low };
  for (const tf of ["1h", "4h", "1d", "1w"]) {
    const m = new Map(); for (const c of low) { const t = START + Math.floor((c.time - START) / R.TF[tf]) * R.TF[tf], b = m.get(t); if (!b) m.set(t, { ...c, time: t }); else { b.high = Math.max(b.high, c.high); b.low = Math.min(b.low, c.low); b.close = c.close; } }
    out[tf] = [...m.values()].filter((b) => b.time + R.TF[tf] <= low.at(-1).time + Q);
  }
  return out;
}
const SEEDS = Array.from({ length: 24 }, (_, i) => i * 7919 + 3), FROM = START + 40 * 1440 * MIN;
const runs = SEEDS.map((s) => { const low = market(s, 50); return { low, steps: R.next({ bars: bars(low), from: FROM }) }; });

test("the markets hold every way in, and orders of both sides", () => {
  const all = runs.flatMap((r) => r.steps), ways = new Set(all.filter((e) => e.way).map((e) => e.way)), sides = new Set(all.filter((e) => e.kind === "order").map((e) => e.dir));
  assert.deepEqual([...ways].sort(), ["break", "hold", "turn"]); assert.deepEqual([...sides].sort(), [-1, 1]);
});

test("a step known at its close never changes when later candles come", () => {
  for (const { low, steps } of runs) for (const e of [steps[0], steps[Math.floor(steps.length / 2)], steps.at(-1)]) {
    const cut = R.next({ bars: bars(low.filter((c) => c.time + Q <= e.t)), from: FROM });
    assert.deepEqual(cut, steps.filter((x) => x.t <= e.t));
  }
});

test("a market upside down gives the same steps upside down", () => {
  const near = (a, b) => assert.ok(Math.abs(a - b) < 1e-6, `${a} ${b}`);
  for (const { low, steps } of runs) {
    const up = R.next({ bars: bars(low.map((c) => ({ ...c, open: 1000 - c.open, high: 1000 - c.low, low: 1000 - c.high, close: 1000 - c.close }))), from: FROM });
    assert.deepEqual(up.map((e) => [e.t, e.kind, e.way, e.why, -e.dir]), steps.map((e) => [e.t, e.kind, e.way, e.why, e.dir === undefined ? NaN : e.dir]));
    steps.forEach((e, i) => { if (e.order) for (const k of ["entry", "stop", "target"]) near(1000 - up[i].order[k], e.order[k]); });
  }
});

test("an order: at least 1R, in his hours, the stop beyond the zone behind it, the target before the zone ahead", () => {
  let n = 0;
  for (const { steps } of runs) for (const e of steps.filter((x) => x.kind === "order")) {
    const { entry, stop, target, r } = e.order, d = e.dir, h = Number(new Intl.DateTimeFormat("en-GB", { timeZone: "Europe/Berlin", hour: "2-digit", hourCycle: "h23" }).format(e.t)); n++;
    assert.ok(r >= 1 && h >= 8 && h < 22); assert.ok(d * (entry - stop) > 0 && d * (target - entry) > 0);
    if (e.behind) assert.ok(d === 1 ? stop < e.behind.lo : stop > e.behind.hi);
    const ahead = (d === 1 ? e.zones.supply : e.zones.demand).filter((z) => z.from !== "1h");
    assert.ok(ahead.some((z) => (d === 1 ? target < z.lo && z.lo - target < 1 : target > z.hi && target - z.hi < 1)));
  }
  assert.ok(n > 20, `${n} orders`);
});

test("price in a zone, then a close beyond it: B, with the move, never both", () => {
  for (const { steps } of runs) steps.forEach((e, i) => {
    if (e.way !== "break" && e.way !== "hold") return;
    const r = steps.slice(0, i + 1).findLast((x) => x.kind === "reach"); assert.ok(r, "nothing answers a zone price never reached");
    assert.equal(e.dir, (e.way === "break") === (r.side === "supply") ? 1 : -1);
  });
});

test("A and B are drawn only to a clean zone, the very next one of the 4H or higher, and an order aims at nothing else", () => {
  let some = 0, none = 0;
  for (const { steps } of runs) for (const e of steps) {
    const next = (side) => { const up = side === "supply"; return e.zones[side].filter((z) => z.from !== "1h" && (up ? z.lo > e.price : z.hi < e.price)).sort((a, b) => (up ? a.lo - b.lo : b.hi - a.hi))[0]; };
    if (e.goals) for (const g of [e.goals.A, e.goals.B]) { if (!g) { none++; continue; } some++; assert.ok(g.tested <= 1, "came back to twice"); assert.notEqual(g.from, "1h"); }
    if (e.kind === "map") { if (e.goals.A) assert.equal(e.goals.A.lo, next("supply").lo); if (e.goals.B) assert.equal(e.goals.B.hi, next("demand").hi); }
    if (e.kind === "order") { const z = e.zones[e.dir === 1 ? "supply" : "demand"].filter((x) => x.from !== "1h" && (e.dir === 1 ? x.lo > e.order.target : x.hi < e.order.target)).sort((a, b) => (e.dir === 1 ? a.lo - b.lo : b.hi - a.hi))[0]; assert.ok(z.tested <= 1); }
  }
  assert.ok(some > 50 && none > 50, `${some} clean, ${none} without`);
});

test("the facts beside an order are of candles closed by its moment", () => {
  for (const { low, steps } of runs.slice(0, 8)) for (const e of steps.filter((x) => x.kind === "order").slice(0, 2)) {
    const f = R.next({ bars: bars(low.filter((c) => c.time + Q <= e.t)), from: FROM }).at(-1).facts;
    assert.deepEqual(f, e.facts); assert.ok([1, 0, -1].includes(f.internal1h) && (f.inside === null || f.inside >= 0));
  }
});

test("the return way comes only when asked for, once a zone, with the 4H, and no later candle changes it", () => {
  let n = 0;
  for (const { low, steps } of runs.slice(0, 10)) {
    assert.ok(!steps.some((e) => e.way === "return"));
    const got = R.next({ bars: bars(low), from: FROM, also: "return" }).filter((e) => e.way === "return"); n += got.length;
    assert.equal(new Set(got.map((e) => e.from)).size, got.length);
    for (const e of got) { assert.equal(e.bias["4h"], e.dir); assert.equal(e.behind.tested, 0); assert.ok(e.order.r >= 1); }
    const mid = got[Math.floor(got.length / 2)]; if (!mid) continue;
    assert.deepEqual(R.next({ bars: bars(low.filter((c) => c.time + Q <= mid.t)), from: FROM, also: "return" }).filter((e) => e.way === "return"), got.filter((e) => e.t <= mid.t));
  }
  assert.ok(n > 10, `${n} orders`);
});
