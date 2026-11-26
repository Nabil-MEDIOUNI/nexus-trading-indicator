// Live finds an idea's windows one for one with the scout (PLAN.md Chapter 3, c3-003): tools/live-vs-backtest.js --ideas
// replays Live at each day's end on the detector's candles as they stood, and sets it beside the scout's windows. And
// Live sees a window only once its candle has closed. Run: node --test cockpit/tests/idea-live.test.js
"use strict";
const test = require("node:test");
const assert = require("node:assert");
const fs = require("fs");
const os = require("os");
const path = require("path");
const { execFileSync } = require("child_process");
const { DatabaseSync } = require("node:sqlite");
const W = require("../tools/test-world/markets.js");
const S = require("../tools/search.js");
const D = require("../tools/detect-live.js");
const CL = require("../tools/condition-live.js");

const DAY = 86400000, MIN = 60000;
const dir = fs.mkdtempSync(path.join(os.tmpdir(), "nexus-test-idea-live-"));
test.after(() => { try { fs.rmSync(dir, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 }); } catch {} });
const world = W.build({ size: "tiny", kind: "edge", seed: 4, dir, days: 40, markets: 2 });
const from = world.from + 3 * DAY, to = world.to;
const TAKEN = { ref: { tf: "5m", fact: "taken", where: { key: "Asia", side: "low" } }, exists: true };
const UP = { ref: { tf: "1h", fact: "swingBias" }, is: 1 };
const idea = { bind: { windows: ["London"], weekdays: [1, 2, 3, 4, 5, 6, 7] }, steps: [{ checks: [TAKEN] }, { checks: [UP] }] };

test("live-vs-backtest --ideas: Live's windows are the scout's, one for one", () => {
  const file = path.join(dir, "ideas.json");
  fs.writeFileSync(file, JSON.stringify([{ name: "London takes the Asia low, the 1H swing up", idea }]));
  const out = execFileSync(process.execPath, [path.join(__dirname, "..", "tools", "live-vs-backtest.js"), "--ideas", file, "--from", String(from), "--to", String(to), "--coins", world.markets.join(",")], { env: { ...process.env, NEXUS_KRAKEN_DB: world.file }, encoding: "utf8" });
  const got = JSON.parse(out.trim().split("\n").pop());
  assert.ok(got.same > 0, "windows to compare");
  assert.deepStrictEqual({ liveOnly: got.liveOnly, scoutOnly: got.scoutOnly, late: got.late }, { liveOnly: 0, scoutOnly: 0, late: 0 });
});

test("Live sees a window at its close, never a minute sooner", () => {
  const db = new DatabaseSync(world.file, { readOnly: true });
  try {
    const coin = world.markets[0], scout = S.ideaWindows(db, null, coin, idea, from, to);
    assert.ok(scout.length > 0);
    for (const w of scout.slice(0, 6)) {
      const seen = (now) => CL.windows({ candles: D.candlesOf(db, coin, now), now, since: from, setup: { idea, since: from } }).some((x) => x.t === w.t);
      assert.strictEqual(seen(w.t - MIN), false, `not before ${new Date(w.t).toISOString()}`);
      assert.strictEqual(seen(w.t), true, `at ${new Date(w.t).toISOString()}`);
    }
  } finally {
    db.close();
  }
});

// the review of Chapter 3, H3: an idea that opens one window a leg, Live started in the middle of a leg
test("one window a leg: Live started mid leg opens none for it, and agrees with the scout from there", () => {
  const shapes = W.build({ size: "tiny", kind: "shapes", seed: 5, dir });
  const LEG = { tf: "1h", fact: "leg", kind: "swing", pivot: 10 };
  const legIdea = { bind: { windows: ["Asia", "London", "Out1", "NYAM", "Out2", "NYPM", "Out3"], weekdays: [1, 2, 3, 4, 5, 6, 7] }, steps: [{ checks: [{ ref: { ...LEG, field: "dir" }, is: -1 }, { ref: { ...LEG, field: "size" }, op: ">=", than: 4 }] }], once: { ...LEG, field: "at" } };
  const db = new DatabaseSync(shapes.file, { readOnly: true });
  try {
    const coin = shapes.markets[0], scout = S.ideaWindows(db, null, coin, legIdea, shapes.from + 2 * DAY, shapes.to);
    assert.ok(scout.length >= 2);
    let checked = 0;
    for (const w of scout) {
      const since = w.t + 3600000, now = Math.min(shapes.to, since + 6 * 3600000); // an hour after a window opened
      const live = CL.windows({ candles: D.candlesOf(db, coin, now), now, since, setup: { idea: legIdea, since } });
      const fromScout = S.ideaWindows(db, null, coin, legIdea, since, now);
      assert.deepStrictEqual(live.map((x) => x.t), fromScout.map((x) => x.t), `Live and the scout from ${new Date(since).toISOString()}`);
      assert.ok(!live.some((x) => x.t < w.t + 6 * 3600000 && x.t >= since && x.t <= since + 3600000), "no window for the leg it started in");
      checked++;
    }
    assert.ok(checked >= 2);
  } finally {
    db.close();
  }
  // and the tool on the leg idea, from the middle of the span
  const file = path.join(dir, "leg-idea.json");
  fs.writeFileSync(file, JSON.stringify([{ name: "a 1H leg down of 4 percent", idea: legIdea }]));
  const mid = shapes.from + Math.floor((shapes.to - shapes.from) / 2 / 3600000) * 3600000 + 1800000;
  const out = execFileSync(process.execPath, [path.join(__dirname, "..", "tools", "live-vs-backtest.js"), "--ideas", file, "--from", String(mid), "--to", String(shapes.to), "--coins", shapes.markets.join(",")], { env: { ...process.env, NEXUS_KRAKEN_DB: shapes.file }, encoding: "utf8" });
  const got = JSON.parse(out.trim().split("\n").pop());
  assert.deepStrictEqual({ liveOnly: got.liveOnly, scoutOnly: got.scoutOnly, late: got.late }, { liveOnly: 0, scoutOnly: 0, late: 0 });
});
