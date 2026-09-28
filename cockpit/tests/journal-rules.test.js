const test = require("node:test");
const assert = require("node:assert");
const J = require("../engine/journal-rules.js");

const T0 = Date.UTC(2026, 8, 20, 8, 0), MS5 = 300000, NOW = T0 + 3600000;
const trade = (o) => Object.assign({ id: "t", status: "open", source: "auto", dir: 1, entry: 100, stop: 99, target: 101.5, riskUsd: 25, time: T0, openedAt: NOW / 1000 }, o);
const bar = (i, h, l) => ({ time: T0 + i * MS5, open: 100, high: h, low: l, close: 100 });

test("risk: auto detections never count, manual trades do", () => {
  const list = [trade({ source: "auto" }), trade({ id: "m", source: "manual" }), trade({ id: "n", source: undefined, riskUsd: 10 })];
  assert.strictEqual(J.riskUsedToday(list, NOW), 35);
});

test("risk: every open trade counts whatever day it opened, and today's closed results give room back or use it", () => {
  const old = trade({ source: "manual", time: T0 - 3 * 86400000, openedAt: (T0 - 3 * 86400000) / 1000 });
  assert.strictEqual(J.riskUsedToday([old], NOW), 25, "a trade opened days ago and still running still uses its risk");
  const lost = trade({ id: "l", source: "manual", status: "closed", rMultiple: -1, resolvedTime: T0 + 600000 });
  const won = trade({ id: "w", source: "manual", status: "closed", rMultiple: 2.5, resolvedTime: T0 + 900000 });
  const yesterday = trade({ id: "y", source: "manual", status: "closed", rMultiple: -1, resolvedTime: T0 - 86400000 });
  assert.strictEqual(J.riskUsedToday([old, lost], NOW), 50, "today's loss uses the day's room");
  assert.strictEqual(J.riskUsedToday([old, won], NOW), 0, "today's win gives it back, never below zero");
  assert.strictEqual(J.riskUsedToday([yesterday], NOW), 0, "yesterday's result does not count");
});

const SUP = { suppress: true, kzCap: 3 }; // the legacy killzone cap is opt-in now

test("by default one trade per coin applies on any day, with no cap on the coins in a killzone", () => {
  const items = ["BTC", "ETH", "SOL", "XRP"].map((coin, i) => ({ key: coin, coin, sess: "London", entryAt: T0 + i * MS5, closedAt: null }));
  items.push({ key: "BTC2", coin: "BTC", sess: "London", entryAt: T0 + 9 * MS5, closedAt: null });
  const b = J.onePerCoin(items);
  assert.deepStrictEqual([...b.keys()], ["BTC2"], "the second BTC is blocked, four coins in one killzone are fine");
  assert.strictEqual(b.get("BTC2"), "BTC");
  // a day later, with the first BTC trade still open, the new one is still blocked; once it has closed, it is free
  const later = [{ key: "old", coin: "BTC", entryAt: T0, closedAt: null }, { key: "new", coin: "BTC", entryAt: T0 + 30 * 3600000, closedAt: null }];
  assert.strictEqual(J.onePerCoin(later).get("new"), "old");
  later[0].closedAt = T0 + 3600000;
  assert.strictEqual(J.onePerCoin(later).size, 0);
  assert.strictEqual(J.onePerCoin(items, { suppress: false }).size, 0);
  assert.deepStrictEqual(J.keepOnePerCoin([{ key: "a", coin: "LTC", time: T0, execTf: "m5", resolvedTime: null }, { key: "b", coin: "LTC", time: T0 + MS5, execTf: "m5", resolvedTime: null }], { m5: MS5, m15: 3 * MS5 }).blocked.map((x) => x.key), ["b"]);
});

test("killzone cap: at most 3 coins in the same killzone, the 4th is blocked as killzone full, another killzone is free", () => {
  const at = (i) => T0 + i * MS5;
  const items = ["BTC", "ETH", "SOL", "XRP"].map((coin, i) => ({ key: coin, coin, sess: "London", entryAt: at(i), closedAt: null }));
  items.push({ key: "DOGE", coin: "DOGE", sess: "NYAM", entryAt: at(10), closedAt: null });
  const b = J.onePerCoin(items, SUP);
  assert.deepStrictEqual([...b.keys()], ["XRP"]);
  assert.ok(J.isKillzoneFull(b.get("XRP")) && b.get("XRP").endsWith("|London"));
  assert.strictEqual(J.onePerCoin(items, { suppress: true, kzCap: 5 }).size, 0);
  assert.strictEqual(J.onePerCoin(items.map((x) => Object.assign({}, x, { sess: undefined })), SUP).size, 0, "without a killzone only one per coin applies");
});

test("tabs: a setup you can take now is Enter now, a running one Open, a touched one History, a blocked one hidden", () => {
  assert.strictEqual(J.phaseOf({ outcome: "open", enterable: true }), "enter");
  assert.strictEqual(J.phaseOf({ outcome: "open", enterable: false }), "open");
  assert.strictEqual(J.phaseOf({ outcome: "win", enterable: true }), "history");
  assert.strictEqual(J.phaseOf({ outcome: "loss" }), "history");
  assert.strictEqual(J.phaseOf({ outcome: "breakeven" }), "history");
  assert.strictEqual(J.phaseOf({ outcome: "open", enterable: true, blockedBy: "BTC|x" }), "hidden");
  assert.strictEqual(J.phaseOf({ outcome: "win", blockedBy: "BTC|x" }), "hidden");
});

test("tabs: a trade whose killzone is over without a touch is Open, never History", () => {
  const r = setup({ outcome: "open", kzEnd: NOW - 60000 });
  const enterable = J.isEnterable(r, NOW, NOW - 2 * 3600000, 3600000, undefined);
  assert.strictEqual(enterable, false);
  assert.strictEqual(J.phaseOf({ ...r, enterable }), "open");
});

test("one per coin: a trade is blocked while an earlier trade on the same coin is still open", () => {
  const b = J.onePerCoin([
    { key: "a", coin: "BTC", entryAt: T0, closedAt: T0 + 2 * HOUR },
    { key: "b", coin: "BTC", entryAt: T0 + HOUR, closedAt: T0 + 3 * HOUR }, // a is still open
    { key: "c", coin: "BTC", entryAt: T0 + 2 * HOUR, closedAt: null }, // a closed exactly then: allowed
    { key: "d", coin: "BTC", entryAt: T0 + 5 * HOUR, closedAt: null }, // c never closed
    { key: "e", coin: "ETH", entryAt: T0 + HOUR, closedAt: null }, // other coins never block
  ], SUP);
  assert.deepStrictEqual([...b.entries()].sort(), [["b", "a"], ["d", "c"]]);
});

test("one per coin: a blocked trade never blocks a later one, order of the input does not matter, ties go by key", () => {
  const items = [
    { key: "z", coin: "SOL", entryAt: T0, closedAt: T0 + HOUR },
    { key: "y", coin: "SOL", entryAt: T0 + 30 * 60000, closedAt: T0 + 5 * HOUR }, // blocked by z
    { key: "x", coin: "SOL", entryAt: T0 + HOUR, closedAt: null }, // z is over, y was blocked: allowed
    { key: "w", coin: "ADA", entryAt: T0, closedAt: null }, { key: "v", coin: "ADA", entryAt: T0, closedAt: null },
  ];
  const b = J.onePerCoin(items.slice().reverse(), SUP);
  assert.strictEqual(b.get("y"), "z");
  assert.strictEqual(b.has("x"), false);
  assert.strictEqual(b.get("w"), "v");
  assert.strictEqual(J.onePerCoin([{ key: "n", coin: "BTC", entryAt: NaN }], SUP).size, 0);
});

test("one per coin for engine setups: the backtest keeps the same trades the live app would", () => {
  const TF = { m5: MS5, m15: 3 * MS5 };
  const s = (key, time, execTf, resolvedTime) => ({ key, coin: "LTC", time, execTf, resolvedTime });
  const { kept, blocked } = J.keepOnePerCoin([
    s("late", T0 + HOUR, "m5", T0 + 2 * HOUR), s("first", T0, "m15", T0 + HOUR), s("open", T0 + 3 * HOUR, "m5", null), s("after", T0 + 4 * HOUR, "m5", null),
  ], TF, SUP);
  assert.deepStrictEqual(kept.map((x) => x.key), ["first", "open"]); // "late" entered at T0+1h+5m, "first" closed at T0+1h+15m
  assert.deepStrictEqual(blocked.map((x) => x.key), ["late", "after"]);
});

test("entry time is the stored time (an edit wins over the snapshot), never the save time", () => {
  assert.strictEqual(J.entryMs(trade({ snapshot: { entryTime: T0 + 5 }, time: T0 })), T0);
  assert.strictEqual(J.entryMs(trade({ snapshot: { entryTime: T0 + 5 }, time: undefined, openedAt: 1 })), T0 + 5);
  assert.strictEqual(J.entryMs(trade({ snapshot: null })), T0);
});

test("settlement: a stop touch gives a close request with a loss and dollar result", () => {
  const s = J.settlement(trade(), [bar(1, 100.2, 98.9)], NOW);
  assert.strictEqual(s.body.status, "closed");
  assert.strictEqual(s.body.outcome, "loss");
  assert.ok(s.body.dollarResult < -25);
  assert.strictEqual(s.body.followedRules, true);
});

test("settlement: a target touch is a win", () => {
  assert.strictEqual(J.settlement(trade(), [bar(1, 101.6, 99.5)], NOW).body.outcome, "win");
});

test("settlement: nothing hit, closed entries and entries without prices are left alone", () => {
  assert.strictEqual(J.settlement(trade(), [bar(1, 100.5, 99.5)], NOW), null);
  assert.strictEqual(J.settlement(trade({ status: "closed" }), [bar(1, 105, 95)], NOW), null);
  assert.strictEqual(J.settlement(trade({ stop: null }), [bar(1, 105, 95)], NOW), null);
});

const HOUR = 3600000;
const setup = (o) => Object.assign({ outcome: "open", rewardR: 1.5 }, o);

test("enterable: a running setup with 1.5R or more can be taken while its killzone runs", () => {
  assert.strictEqual(J.isEnterable(setup({ kzEnd: NOW + 30 * 60000 }), NOW, NOW - 10 * 60000, HOUR, undefined), true);
});

test("the entry window is the killzone clock, never 60 minutes after the confirmation", () => {
  // NY PM 2026-09-26 21:40 Berlin (19:40 UTC) ends at 22:00 Berlin (20:00 UTC): 20 minutes left, not 60
  const at = Date.UTC(2026, 8, 26, 19, 40), s = setup({ sess: "NYPM" });
  assert.strictEqual(J.kzEndOf("NYPM", at), Date.UTC(2026, 8, 26, 20, 0));
  assert.strictEqual(J.enterUntil(s, at), Date.UTC(2026, 8, 26, 20, 0));
  assert.strictEqual(J.enterState(s, at + 60000, at, undefined, undefined).leftMs, 19 * 60000);
  // an order that waits for its retest ends with its limit window when that comes first
  assert.strictEqual(J.enterUntil(setup({ sess: "NYPM", limitUntil: at + 5 * 60000 }), at), at + 5 * 60000);
  // London 02:00 to 05:00 New York; a moment at the very end of the killzone belongs to it
  assert.strictEqual(J.kzEndOf("London", Date.UTC(2026, 8, 26, 8, 15)), Date.UTC(2026, 8, 26, 9, 0));
  assert.strictEqual(J.kzEndOf("London", Date.UTC(2026, 8, 26, 12, 0)), null); // not a London moment
});

test("the row keeps its killzone end when its scanned copy is gone (no shrinking to 60 minutes)", () => {
  const at = Date.UTC(2026, 8, 26, 8, 15); // London, 08:15 UTC, ends 09:00 UTC
  const withKz = setup({ sess: "London", kzEnd: Date.UTC(2026, 8, 26, 9, 0) }), without = setup({ sess: "London" });
  assert.strictEqual(J.enterUntil(withKz, at), J.enterUntil(without, at));
});

test("enterable: price close to the entry is valid, far away leaves Enter now and comes back only near the entry", () => {
  const s = setup({ entry: 100, stop: 99, dir: 1, kzEnd: NOW + 30 * 60000, rewardR: 2 });
  const ok = (price, latched) => J.enterState(s, NOW, NOW - 60000, undefined, price, latched);
  assert.strictEqual(ok(100.0).ok, true);
  assert.strictEqual(ok(100.25).ok, true, "up to 0.3R beyond the entry can still be taken");
  assert.strictEqual(ok(100.35).ok, false);
  assert.strictEqual(ok(100.35).reason, "price moved away");
  assert.strictEqual(ok(99.5).ok, true, "a pullback toward the stop is still the entry zone");
  assert.strictEqual(ok(99.3).ok, false);
  assert.strictEqual(ok(99.3).reason, "price moved against");
  // hysteresis: once out, it returns only inside the inner band, so an edge price cannot flicker the row
  assert.strictEqual(ok(100.25, true).ok, false);
  assert.strictEqual(ok(100.15, true).ok, true);
  assert.strictEqual(ok(99.5, true).ok, false);
  assert.strictEqual(ok(99.6, true).ok, true);
  assert.strictEqual(ok(undefined).ok, true, "no price yet: the window alone decides");
  assert.deepStrictEqual(ok(100.35).latched, true);
});

test("enterable: a short mirrors a long", () => {
  const s = setup({ entry: 100, stop: 101, dir: -1, kzEnd: NOW + 30 * 60000, rewardR: 2 });
  assert.strictEqual(J.enterState(s, NOW, NOW - 60000, undefined, 99.75).ok, true);
  assert.strictEqual(J.enterState(s, NOW, NOW - 60000, undefined, 99.6).ok, false);
  assert.strictEqual(J.enterState(s, NOW, NOW - 60000, undefined, 100.7).ok, false);
});

test("enterable: the killzone over, already hit, closed or below 1.5R is not enterable", () => {
  assert.strictEqual(J.isEnterable(setup({ kzEnd: NOW - 1 }), NOW, NOW - 2 * HOUR, HOUR, undefined), false);
  assert.strictEqual(J.isEnterable(setup({ kzEnd: NOW + HOUR }), NOW, NOW - 60000, HOUR, { kind: "loss" }), false);
  assert.strictEqual(J.isEnterable(setup({ outcome: "loss" }), NOW, NOW - 60000, HOUR, undefined), false);
  assert.strictEqual(J.isEnterable(setup({ rewardR: 1.2 }), NOW, NOW - 60000, HOUR, undefined), false);
  assert.strictEqual(J.isEnterable(setup({ rewardR: null }), NOW, NOW - 60000, HOUR, undefined), false);
});

const fakeStorage = (init) => { const m = init ? { k: init } : {}; return { getItem: (k) => (k in m ? m[k] : null), setItem: (k, v) => { m[k] = v; }, dump: () => m.k }; };

test("alert ledger: a key alerts once and is remembered after a reload", () => {
  const st = fakeStorage();
  const a = J.createAlertLedger(st, "k", 3 * 86400000);
  assert.strictEqual(a.isFirstRun(), true);
  a.add("ALGO|1", NOW);
  const b = J.createAlertLedger(st, "k", 3 * 86400000); // the page reloads
  assert.strictEqual(b.isFirstRun(), false);
  assert.strictEqual(b.has("ALGO|1"), true);
  assert.strictEqual(b.has("ALGO|2"), false);
});

test("alert ledger: old keys are dropped after the keep time and broken storage does not throw", () => {
  const st = fakeStorage();
  const a = J.createAlertLedger(st, "k", 1000);
  a.add("old", NOW); a.add("new", NOW + 5000);
  assert.strictEqual(a.has("old"), false);
  assert.strictEqual(a.has("new"), true);
  const bad = J.createAlertLedger({ getItem() { throw new Error("blocked"); }, setItem() { throw new Error("blocked"); } }, "k", 1000);
  assert.doesNotThrow(() => bad.add("x", NOW));
});

test("missed trades: only the ones you took with real money use your risk", () => {
  const missedNotTaken = trade({ source: "manual", origin: "missed", taken: false });
  const missedTaken = trade({ id: "m2", source: "manual", origin: "missed", taken: true });
  assert.strictEqual(J.isMissed(missedNotTaken), true);
  assert.strictEqual(J.riskUsedToday([missedNotTaken, missedTaken], NOW), 25);
});

test("settlement: a live price at the stop closes the trade without waiting for a candle", () => {
  const s = J.settlement(trade(), [bar(1, 100.2, 99.5)], NOW, { price: 98.95, time: NOW - 1000 });
  assert.strictEqual(s.body.outcome, "loss");
  assert.strictEqual(s.body.exitKind, "stop");
  assert.strictEqual(s.body.exitPrice, 99);
});

test("watch plan: a blocked setup never alerts", () => {
  const rows = [{ key: "A", outcome: "open", rewardR: 1.5, time: NOW - 10 * 60000, tf: "5m" }, { key: "B", outcome: "open", rewardR: 1.5, time: NOW - 10 * 60000, tf: "5m" }];
  const ledger = { isFirstRun: () => false, has: () => false };
  const p = J.planWatch({ rows, journalIds: new Set(), ledger, now: NOW, freshMs: HOUR, blocked: new Set(["B"]) });
  assert.deepStrictEqual(p.alerts.map((r) => r.key), ["A"]);
});

test("same coin, same day: every trade gets its own number, other coins and other days do not mix", () => {
  const at = (r) => r.t;
  const D = 86400000;
  const rows = [
    { key: "a", coin: "ALGO", t: T0 + 3 * HOUR }, { key: "b", coin: "ALGO", t: T0 }, { key: "c", coin: "ALGO", t: T0 + 6 * HOUR },
    { key: "d", coin: "BTC", t: T0 }, { key: "e", coin: "ALGO", t: T0 + D }, { key: "b", coin: "ALGO", t: T0 },
  ];
  const n = J.dayNumbers(rows, at);
  assert.deepStrictEqual(n.get("b"), { n: 1, total: 3 });
  assert.deepStrictEqual(n.get("a"), { n: 2, total: 3 });
  assert.deepStrictEqual(n.get("c"), { n: 3, total: 3 });
  assert.deepStrictEqual(n.get("d"), { n: 1, total: 1 });
  assert.deepStrictEqual(n.get("e"), { n: 1, total: 1 });
});
