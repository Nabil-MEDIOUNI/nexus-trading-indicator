// The facts known at a touch (research/lab/touch-facts.js): on a made up market in an in-memory history. The facts of
// a touch read on the whole history equal the facts read on the history cut at the touch (no lookahead), the first
// minute that reaches a level is exact, and each place of a level reads as the card says.
"use strict";

const test = require("node:test");
const assert = require("node:assert");
const { DatabaseSync } = require("node:sqlite");
const F = require("../touch-facts.js");
const { rng } = require("../../../cockpit/tools/paths.js");

const MIN = 60000, DAY = 86400000;
const T0 = Date.UTC(2024, 0, 1);
const TF = { "5m": 5, "15m": 15, "1h": 60, "4h": 240, "1d": 1440 };

// a random walk of `days` days of minutes, and its higher candles, cut before `cut`
function history(days, cut = Infinity, seed = 7) {
  const r = rng(seed), m1 = [];
  let p = 100;
  for (let t = T0; t < T0 + days * DAY; t += MIN) {
    const o = p; p = Math.max(1, p * (1 + (r() - 0.5) * 0.004));
    const h = Math.max(o, p) * (1 + r() * 0.001), l = Math.min(o, p) * (1 - r() * 0.001);
    m1.push({ t, o, h, l, c: p });
  }
  const db = new DatabaseSync(":memory:");
  db.exec("CREATE TABLE m1 (pair TEXT, t INTEGER, o REAL, h REAL, l REAL, c REAL, PRIMARY KEY (pair, t)) WITHOUT ROWID");
  db.exec("CREATE TABLE agg (pair TEXT, tf TEXT, t INTEGER, o REAL, h REAL, l REAL, c REAL, v REAL, n INTEGER, PRIMARY KEY (pair, tf, t)) WITHOUT ROWID");
  const ins = db.prepare("INSERT INTO m1 VALUES ('AAA', ?, ?, ?, ?, ?)");
  for (const b of m1) if (b.t < cut) ins.run(b.t, b.o, b.h, b.l, b.c);
  const ia = db.prepare("INSERT INTO agg VALUES ('AAA', ?, ?, ?, ?, ?, ?, 1, 1)");
  for (const [tf, m] of Object.entries(TF)) {
    const ms = m * MIN, by = new Map();
    for (const b of m1) { const k = b.t - (b.t % ms); if (!by.has(k)) by.set(k, []); by.get(k).push(b); }
    for (const [k, bs] of by) if (k + ms <= cut && bs.length === m) ia.run(tf, k, bs[0].o, Math.max(...bs.map((x) => x.h)), Math.min(...bs.map((x) => x.l)), bs[bs.length - 1].c);
  }
  return { db, m1 };
}

test("the facts of a touch on the whole history equal those on the history cut at the touch", () => {
  const full = history(40);
  const cases = [];
  for (const day of [30, 34, 38]) {
    const t = T0 + day * DAY + 9 * 3600000 + 17 * MIN;
    const asia = full.m1.filter((b) => b.t >= T0 + day * DAY + 3600000 && b.t < T0 + day * DAY + 5 * 3600000);
    const high = Math.max(...asia.map((b) => b.h)), low = Math.min(...asia.map((b) => b.l));
    const prev = full.m1.filter((b) => b.t >= T0 + (day - 1) * DAY && b.t < T0 + day * DAY);
    cases.push({ t, side: day % 4 ? "high" : "low", line: day % 4 ? high : low, range: high - low, asiaFrom: T0 + day * DAY + 3600000, asiaTo: T0 + day * DAY + 5 * 3600000, prevDay: { high: Math.max(...prev.map((b) => b.h)), low: Math.min(...prev.map((b) => b.l)), to: T0 + day * DAY } });
  }
  const P = F.prepare(full.db, "AAA", Infinity);
  for (const k of cases) {
    const cut = history(40, k.t);
    const Q = F.prepare(cut.db, "AAA", Infinity);
    assert.deepStrictEqual(F.factsAt(Q, k), F.factsAt(P, k), new Date(k.t).toISOString());
  }
});

test("the first minute that reaches a level is exact, from the middle of an hour and across many hours", () => {
  const { db, m1 } = history(20);
  const hours = db.prepare("SELECT t, h, l FROM agg WHERE pair='AAA' AND tf='1h' ORDER BY t").all().map((r) => ({ time: r.t, high: r.h, low: r.l }));
  const reach = F.reacher(db, "AAA", hours);
  const r = rng(3);
  for (let i = 0; i < 200; i++) {
    const from = T0 + Math.floor(r() * 18 * DAY / MIN) * MIN, up = r() < 0.5;
    const at = m1.find((b) => b.t === from);
    const y = up ? at.h * (1 + r() * 0.03) : at.l * (1 - r() * 0.03);
    const want = m1.find((b) => b.t >= from && (up ? b.h >= y : b.l <= y));
    assert.strictEqual(reach(from, y, up), want ? want.t : null, `${from} ${y} ${up}`);
  }
});

test("the place of a level: at the line, near, far, taken during Asia, taken before Asia, none", () => {
  const k = { t: 1000, line: 110, range: 10, asiaFrom: 500, asiaTo: 800 };
  const lv = (y, known, taken = null) => ({ y, known, taken });
  assert.deepStrictEqual(F.placeOf([lv(110.5, 0)], k, 1), { status: "at the line", d: 0.05 });
  assert.deepStrictEqual(F.placeOf([lv(113, 0), lv(118, 0)], k, 1), { status: "near", d: 0.3 });
  assert.deepStrictEqual(F.placeOf([lv(118, 0)], k, 1), { status: "far", d: 0.8 });
  assert.deepStrictEqual(F.placeOf([lv(113, 0, 600)], k, 1), { status: "taken during Asia" });
  assert.deepStrictEqual(F.placeOf([lv(113, 0, 400)], k, 1), { status: "taken before Asia" });
  assert.deepStrictEqual(F.placeOf([lv(113, 1200)], k, 1), { status: "none" }, "a level drawn after the touch is not known");
  assert.deepStrictEqual(F.placeOf([lv(113, 0, 1000)], k, 1), { status: "near", d: 0.3 }, "taken at the touch's own minute: still alive before it");
  assert.deepStrictEqual(F.placeOf([lv(97, 0)], { ...k, line: 100 }, -1), { status: "near", d: 0.3 }, "the low side is the mirror");
});

test("a level Asia already took reads taken during Asia, though it lies inside the range by the touch", () => {
  const k = { t: 1000, line: 110, range: 10, asiaFrom: 500, asiaTo: 800 };
  assert.deepStrictEqual(F.placeOf([{ y: 107, known: 0, taken: 650 }], k, 1), { status: "taken during Asia" });
  assert.deepStrictEqual(F.placeOf([{ y: 104, known: 0, taken: 300 }], k, 1), { status: "taken before Asia" });
});

test("a swing point made inside Asia is the line itself and is left out", () => {
  const k = { t: 1000, line: 110, range: 10, asiaFrom: 500, asiaTo: 800 };
  assert.deepStrictEqual(F.placeOf([{ y: 110, from: 600, known: 700, taken: null }], k, 1), { status: "none" });
  assert.deepStrictEqual(F.placeOf([{ y: 110, from: 600, known: 700, taken: null }, { y: 113, from: 100, known: 200, taken: null }], k, 1), { status: "near", d: 0.3 });
});
