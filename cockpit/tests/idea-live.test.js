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
  assert.deepStrictEqual({ liveOnly: got.liveOnly, scoutOnly: got.scoutOnly, early: got.early }, { liveOnly: 0, scoutOnly: 0, early: 0 });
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
