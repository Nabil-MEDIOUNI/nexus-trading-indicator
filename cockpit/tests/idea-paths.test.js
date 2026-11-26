// Paths of an idea's windows (tools/search.js ideaPaths, UPDATE-1.md Chapter 16 Part 2): in yardsticks known at the
// trigger, from the trigger to the window's end, each case checked by hand. On a made up world of planted edges.
// Run: node --test cockpit/tests/idea-paths.test.js
"use strict";
const test = require("node:test");
const assert = require("node:assert");
const fs = require("fs");
const os = require("os");
const path = require("path");
const W = require("../tools/test-world/markets.js");
const S = require("../tools/search.js");
const K = require("../tools/rule-kit.js");

const DAY = 86400000, M = 60000;
const dir = fs.mkdtempSync(path.join(os.tmpdir(), "nexus-test-paths-"));
test.after(() => { try { fs.rmSync(dir, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 }); } catch {} });
const world = W.build({ size: "tiny", kind: "edge", seed: 4, dir, days: 90, markets: 4 });
const from = world.from + 3 * DAY, to = world.to;
const TAKEN = { ref: { tf: "5m", fact: "taken", where: { key: "Asia", side: "low" } }, exists: true };
const UP = { ref: { tf: "1h", fact: "swingBias" }, is: 1 };
const idea = { bind: { windows: ["London"], weekdays: [1, 2, 3, 4, 5, 6, 7] }, steps: [{ checks: [TAKEN] }, { checks: [UP] }] };
const ALL_STUDY = JSON.parse(fs.readFileSync(path.join(__dirname, "fixtures", "split-all-study.json"), "utf8"));

test("the yardstick is the range of the session the idea names, the last whole one before the trigger", () => {
  assert.strictEqual(S.sessionOf(idea), "Asia");
  assert.strictEqual(S.sessionOf({ steps: [{ checks: [UP] }] }), null);
  // Monday 8 January 2024: the engine's Asia window holds the closes from 01:15 to 05:15 UTC (a time names the candle that
  // closes at it). A whole Asia of range 2 that day, then the next day's Asia still running at the trigger, range 10: the
  // trigger reads the whole one
  const mon = Date.UTC(2024, 0, 8, 1, 15), tue = mon + DAY;
  const rows = [];
  for (let i = 0; i < 60; i++) rows.push({ t: mon + i * M, o: 100, h: 101, l: 99, c: 100 });
  for (let i = 0; i < 30; i++) rows.push({ t: tue + i * M, o: 100, h: 105, l: 95, c: 100 });
  assert.strictEqual(K.kzOf(mon), "Asia");
  assert.deepStrictEqual(S.yardstick(rows, tue + 31 * M, "Asia"), { kind: "Asia range", size: 2, lo: 99, hi: 101 });
  // no session named: the average range of the last 24 1H candles
  const hour = Date.UTC(2024, 0, 8, 6), flat = []; // two whole clock hours: ranges 1 and 3
  for (let i = 0; i < 120; i++) flat.push({ t: hour + i * M, o: 100, h: 100 + (i < 60 ? 1 : 3), l: 100, c: 100 });
  assert.deepStrictEqual(S.yardstick(flat, hour + 120 * M, null), { kind: "1H range", size: 2 });
});

test("each window's path runs from its trigger in yardsticks, every case counted, the same each time", () => {
  const db = S.openHistory(world.file);
  try {
    const windows = Object.fromEntries(world.markets.map((m) => [m, S.ideaWindows(db, null, m, idea, from, to)]));
    const n = Object.values(windows).reduce((a, x) => a + x.length, 0);
    const got = S.ideaPaths({ db, idea, markets: world.markets, windows, split: ALL_STUDY });
    assert.ok(n > 0, "the planted edges give windows");
    assert.strictEqual(got.cases + got.unclean, n, "every window is a case or unclean, none dropped");
    assert.strictEqual(got.yardstick, "Asia range");
    assert.ok(got.days > 0 && got.days <= got.cases);
    for (const c of got._cases) assert.strictEqual(c.path[0].t, c.t, "a path starts at its trigger");
    for (const cell of got.first) assert.strictEqual(cell.target_first + cell.stop_first + cell.neither, got.cases, "each cell counts every case");
    // one case by hand: its tenth minute's close in yardsticks
    const c = got._cases[0], q = db.prepare("SELECT t, o, h, l, c FROM m1 WHERE pair=? AND t>=? AND t<? ORDER BY t");
    const back = q.all(c.coin, c.t - 30 * 3600000, c.t), p0 = back[back.length - 1].c, y = S.yardstick(back, c.t, "Asia").size;
    const tenth = q.all(c.coin, c.t, c.t + 10 * M)[9];
    assert.ok(Math.abs(c.path[9].close - (tenth.c - p0) / y) < 1e-9);
    assert.deepStrictEqual(S.ideaPaths({ db, idea, markets: world.markets, windows, split: ALL_STUDY }).fan, got.fan, "the same paths");
  } finally {
    db.close();
  }
});

test("the comparisons: a normal moment and the same move without the idea, each on a day the idea did not fire", () => {
  const db = S.openHistory(world.file);
  try {
    const windows = Object.fromEntries(world.markets.map((m) => [m, S.ideaWindows(db, null, m, idea, from, to)]));
    const fired = new Set(Object.entries(windows).flatMap(([m, ws]) => ws.map((w) => `${m}|${K.berlin(w.t).day}`)));
    const got = S.ideaComparisons({ db, idea, markets: world.markets, windows, split: ALL_STUDY, seed: 3 });
    assert.ok(got.normal.cases > 0 && got.move.cases > 0, `normal ${got.normal.cases}, move ${got.move.cases}`);
    const mine = S.ideaPaths({ db, idea, markets: world.markets, windows, split: ALL_STUDY })._cases;
    for (const x of got._normal) {
      assert.ok(!fired.has(`${x.coin}|${x.day}`), "a normal moment is on a day the idea did not fire");
      const like = mine.find((c) => c.coin === x.coin && Math.abs(c.t - x.t) <= 14 * DAY && K.kzOf(c.t) === K.kzOf(x.t)
        && c.t - S.windowStart(c.t) === x.t - S.windowStart(x.t) && (K.berlin(c.t).weekday >= 6) === (K.berlin(x.t).weekday >= 6));
      assert.ok(like, "the same market, window, minute of the window and kind of day, near in date");
    }
    for (const x of got._move) assert.ok(!fired.has(`${x.coin}|${x.day}`), "a move without the idea");
    assert.strictEqual(got.cells.length, 16);
    for (const cell of got.cells) {
      assert.ok(cell.idea && cell.idea.days > 0, "each cell with its days");
      assert.strictEqual(typeof cell.differs, "boolean");
    }
    const again = S.ideaComparisons({ db, idea, markets: world.markets, windows, split: ALL_STUDY, seed: 3 });
    assert.deepStrictEqual(again.cells, got.cells, "the same seed, the same comparisons");
  } finally {
    db.close();
  }
});

test("the third comparison: the level the idea names, moved by a random part of its range, read the same way", () => {
  const db = S.openHistory(world.file);
  try {
    const windows = Object.fromEntries(world.markets.map((m) => [m, S.ideaWindows(db, null, m, idea, from, to)]));
    const got = S.ideaComparisons({ db, idea, markets: world.markets, windows, split: ALL_STUDY, seed: 3 });
    assert.ok(got.level && got.level.cases > 0, `cases at a moved Asia low: ${got.level && got.level.cases}`);
    const q = db.prepare("SELECT t, o, h, l, c FROM m1 WHERE pair=? AND t>=? AND t<? ORDER BY t");
    for (const x of got._level) {
      const y = S.yardstick(q.all(x.coin, x.t - 30 * 3600000, x.t), x.t, "Asia");
      assert.ok(y && y.lo <= y.hi && y.size === y.hi - y.lo, "the session's low and high beside its range");
      assert.strictEqual(K.kzOf(x.t), "London", "the moved level is crossed inside the idea's window");
    }
    for (const cell of got.cells) {
      assert.ok(cell.level, "each cell has the level's comparison");
      const apart = (a, b) => a && b && (a.low > b.high || a.high < b.low);
      if (cell.differs) assert.ok(apart(cell.idea, cell.level), "a cell differs only apart from the moved level too");
    }
    // an idea that names no level has no third comparison, and its verdict reads the other two only
    const plain = { bind: idea.bind, steps: [{ checks: [UP] }] };
    const pw = Object.fromEntries(world.markets.map((m) => [m, S.ideaWindows(db, null, m, plain, from, to)]));
    const none = S.ideaComparisons({ db, idea: plain, markets: world.markets, windows: pw, split: ALL_STUDY, seed: 3 });
    assert.strictEqual(none.level, null);
    assert.ok(none.cells.every((c) => c.level === null));
  } finally {
    db.close();
  }
});
