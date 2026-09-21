const test = require("node:test");
const assert = require("node:assert");
const J = require("../journal-core.js");

const T0 = Date.UTC(2026, 8, 20, 8, 0), MS5 = 300000, NOW = T0 + 3600000;
const trade = (o) => Object.assign({ id: "t", status: "open", source: "auto", dir: 1, entry: 100, stop: 99, target: 101.5, riskUsd: 25, time: T0, openedAt: NOW / 1000 }, o);
const bar = (i, h, l) => ({ time: T0 + i * MS5, open: 100, high: h, low: l, close: 100 });

test("risk: auto detections never count, manual trades do", () => {
  const list = [trade({ source: "auto" }), trade({ id: "m", source: "manual" }), trade({ id: "n", source: undefined, riskUsd: 10 })];
  assert.strictEqual(J.riskUsedToday(list, NOW), 35);
});

test("risk: only trades opened today count", () => {
  const old = trade({ source: "manual", time: T0 - 3 * 86400000, openedAt: (T0 - 3 * 86400000) / 1000 });
  assert.strictEqual(J.riskUsedToday([old], NOW), 0);
});

test("live list: an open auto entry stays, a manual or closed one leaves", () => {
  assert.strictEqual(J.leavesLive(trade()), false);
  assert.strictEqual(J.leavesLive(trade({ source: "manual" })), true);
  assert.strictEqual(J.leavesLive(trade({ status: "closed" })), true);
  assert.strictEqual(J.leavesLive(undefined), false);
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

test("enterable: a fresh running setup with 1.5R or more can be taken", () => {
  assert.strictEqual(J.isEnterable(setup(), NOW, NOW - 10 * 60000, HOUR, undefined), true);
});

test("enterable: too old, already hit, closed or below 1.5R is not enterable", () => {
  assert.strictEqual(J.isEnterable(setup(), NOW, NOW - 2 * HOUR, HOUR, undefined), false);
  assert.strictEqual(J.isEnterable(setup(), NOW, NOW - 60000, HOUR, { kind: "loss" }), false);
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

test("missed trades: only the ones you took use your risk, and none of them stay in Live unless taken", () => {
  const missedNotTaken = trade({ source: "manual", origin: "missed", taken: false });
  const missedTaken = trade({ id: "m2", source: "manual", origin: "missed", taken: true });
  assert.strictEqual(J.isMissed(missedNotTaken), true);
  assert.strictEqual(J.riskUsedToday([missedNotTaken, missedTaken], NOW), 25);
  assert.strictEqual(J.staysInLive(missedNotTaken, false), false);
  assert.strictEqual(J.staysInLive(missedTaken, false), true);
});

test("live list rule: an open auto setup stays only while it can still be entered", () => {
  assert.strictEqual(J.staysInLive(trade({ source: "auto" }), true), true);
  assert.strictEqual(J.staysInLive(trade({ source: "auto" }), false), false);
  assert.strictEqual(J.staysInLive(trade({ source: "auto", status: "closed" }), true), false);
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
