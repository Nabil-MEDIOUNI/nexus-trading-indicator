// Live's rows of a condition (tools/condition-live.js) on the made up history of tests/fixtures/known-history.js: the
// forming row carries the plan its alert says (autolab/questioner/forming.md, changes 1 to 4), a near warning from the
// trader's setting, the plan read again says where it moved from, and a waiting order and a filled one are two states.
// Run with: npm run test:unit
"use strict";
const test = require("node:test");
const assert = require("node:assert");
const fs = require("fs");
const os = require("os");
const path = require("path");
const { DatabaseSync } = require("node:sqlite");
const H = require("./fixtures/known-history.js");
const T = require("../tools/history-candles.js");
const K = require("../tools/rule-kit.js");
const R = require("../tools/condition-reader.js");
const CL = require("../tools/condition-live.js");
const TS = require("../tools/trader-settings.js");

const dir = fs.mkdtempSync(path.join(os.tmpdir(), "nexus-condition-live-"));
const built = H.build(dir), db = new DatabaseSync(built.file, { readOnly: true });
test.after(() => { db.close(); fs.rmSync(dir, { recursive: true, force: true }); });
const MIN = H.MIN, M5 = 5 * MIN;
const ask = db.prepare("SELECT t, o, h, l, c FROM m1 WHERE pair=? AND t>=? AND t<? ORDER BY t");
// the candles as the detector hands them: closed by `to`, its minutes as { time, open, high, low, close }
function candles(coin, to, raw = false) {
  const closed = (tf, back) => T.load(db, coin, tf, to - back, to).filter((b) => b.time + H.TF[tf] <= to);
  return {
    b5: closed("5m", 50 * H.DAY), b15: closed("15m", 70 * H.DAY), b1h: closed("1h", 140 * H.DAY),
    htf: { "4h": closed("4h", 430 * H.DAY), "1d": closed("1d", 610 * H.DAY), "1w": closed("1w", 690 * H.DAY) },
    minutes: (a, z) => (raw ? ask.all(coin, a, Math.min(z, to)) : ask.all(coin, a, Math.min(z, to)).map((r) => ({ time: r.t, open: r.o, high: r.h, low: r.l, close: r.c }))),
  };
}
const SWEPT = { tf: "5m", fact: "taken", where: { key: "Asia", side: "low" } };
const TOP = { tf: "5m", fact: "taken", where: { key: "Asia", side: "high" } };
const sweep = (entry, stop) => ({
  side: "long", bind: { windows: ["London", "Out1"], weekdays: [1, 2, 3, 4, 5] },
  steps: [{ checks: [{ ref: { fact: "session" }, is: "London" }, { ref: SWEPT, exists: true }], keep: { swept: SWEPT } }, { checks: [{ ref: TOP, exists: true }], wait: 60 }],
  entry, stop, target: { r: 2 }, cancel: [],
});
const LIMIT = sweep({ ref: { kept: "swept", field: "price" }, pct: 0.25 }, { ref: { kept: "swept", field: "price" }, pct: -0.1 });
const scanAt = (setup, now, near) => CL.scan({ coin: "BTC", candles: candles("BTC", now), now, since: built.from, setup: { condition: setup, since: built.from }, near });

test("the near warning is on by default at 5 minutes of travel, and his settings file can change it or turn it off", () => {
  const d = fs.mkdtempSync(path.join(os.tmpdir(), "nexus-near-"));
  const file = path.join(d, "settings.json");
  assert.deepStrictEqual(TS.nearOf(file), { min: 5 }, "no settings file: the default");
  fs.writeFileSync(file, JSON.stringify({ sounds: true }));
  assert.deepStrictEqual(TS.nearOf(file), { min: 5 }, "a file without the key: the default");
  fs.writeFileSync(file, JSON.stringify({ near: { atr: 1.5 } }));
  assert.deepStrictEqual(TS.nearOf(file), { atr: 1.5 });
  fs.writeFileSync(file, JSON.stringify({ near: null }));
  assert.strictEqual(TS.nearOf(file), null, "turned off");
  fs.rmSync(d, { recursive: true, force: true });
});

test("a forming row carries its plan: the level, the stop, the target, when it formed, the latest it stands", () => {
  const all = R.run(K.handle(candles("BTC", built.to, true), built.to), LIMIT, { from: built.from, to: built.to }).events;
  const f = all.find((e) => e.kind === "forming"), fill = all.find((e) => e.kind === "entry" && e.plan === f.plan);
  const row = scanAt(LIMIT, f.t + M5, null).find((x) => x.orderAt === f.t);
  assert.strictEqual(row.live.state, "forming");
  assert.deepStrictEqual(row.plan, { entry: f.entry, stop: f.stop, target: f.target, level: f.entry, expected: true, key: "limit", formedAt: f.t, readAt: f.t, endsBy: f.endsBy });
  assert.ok(fill.t > f.t + M5, "the order still waits a close later");
});

test("an order waiting and an order filled are two states: forming until the fill minute, then active as a limit", () => {
  const all = R.run(K.handle(candles("BTC", built.to, true), built.to), LIMIT, { from: built.from, to: built.to }).events;
  const f = all.find((e) => e.kind === "forming"), fill = all.find((e) => e.kind === "entry" && e.plan === f.plan);
  const before = scanAt(LIMIT, fill.known - M5, null).find((x) => x.orderAt === f.t);
  assert.strictEqual(before.live.state, "forming", "the close before the fill: the order waits");
  const after = scanAt(LIMIT, fill.known, null).find((x) => x.orderAt === f.t);
  assert.deepStrictEqual(after.live, { state: "active", since: fill.t, order: "limit" }, "filled: in the trade since its fill minute");
  // an entry at the close is a market order: no limit on it
  const atClose = { ...LIMIT, entry: { at: "close" } };
  const m = scanAt(atClose, built.to, null).find((x) => x.live.state === "active");
  assert.ok(m && m.live.order === undefined, "a market entry carries no limit");
});

test("the near warning reaches Live's row: its minute, how far in minutes and ATR, and the price then", () => {
  const near = { min: 60 }, all = R.run(K.handle(candles("BTC", built.to, true), built.to), LIMIT, { from: built.from, to: built.to, near }).events;
  const n = all.find((e) => e.kind === "near"), f = all.find((e) => e.kind === "forming" && e.plan === n.plan);
  assert.strictEqual(scanAt(LIMIT, n.t - MIN, near).find((x) => x.orderAt === f.t).plan.nearAt, undefined, "not before its minute closed");
  // Live reads it at the minute it closed, between two 5m closes too (the server's minute check, live_detect.py)
  const row = scanAt(LIMIT, n.t, near).find((x) => x.orderAt === f.t);
  assert.strictEqual(row.plan.nearAt, n.t);
  assert.strictEqual(row.plan.nearMin, n.minutes);
  assert.strictEqual(row.plan.nearAtr, n.atr);
  assert.ok(Math.abs(row.plan.nearPrice - ask.get("BTC", n.t - MIN, n.t).c) < 1e-9, "the close of the minute it was read at");
});

test("a market plan is marked on its row, and a plan read again on a new day says where it moved from", () => {
  const market = sweep({ ref: { kept: "swept", field: "price" }, pct: 50 }, { ref: { kept: "swept", field: "price" }, pct: -0.1 });
  const all = R.run(K.handle(candles("BTC", built.to, true), built.to), market, { from: built.from, to: built.to }).events;
  const f = all.find((e) => e.kind === "forming");
  assert.strictEqual(scanAt(market, f.t, null).find((x) => x.orderAt === f.t).plan.atMarket, true);
  // today's low 3 percent under: a level that changes from day to day, so the plan read again moves
  const moving = sweep({ ref: { fact: "day", field: "low" }, pct: -3 }, { ref: { fact: "day", field: "low" }, pct: -4 });
  const ev = R.run(K.handle(candles("BTC", built.to, true), built.to), moving, { from: built.from, to: built.to }).events;
  const first = ev.find((e) => e.kind === "forming"), again = ev.find((e) => e.kind === "forming" && e.again);
  assert.ok(again && Math.abs(again.entry - first.entry) > 1e-9, "the made up days move the low");
  const row = scanAt(moving, again.t, null).find((x) => x.orderAt === first.t);
  assert.strictEqual(row.plan.movedFrom, first.entry);
  assert.strictEqual(row.plan.entry, again.entry);
  assert.strictEqual(row.plan.formedAt, first.t, "formed when it first formed");
  assert.strictEqual(row.plan.readAt, again.t, "read again at the new day's first close");
});
