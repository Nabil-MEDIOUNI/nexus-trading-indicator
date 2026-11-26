// The plain version of an idea (tools/search.js plainTrades, UPDATE-1.md Chapter 16 Part 2): in at the next 1m open, stop
// and target one yardstick away, out at the window's end, played by the engine's strict player. Each case checked by hand.
// Run: node --test cockpit/tests/plain-backtest.test.js
"use strict";
const test = require("node:test");
const assert = require("node:assert");
const fs = require("fs");
const os = require("os");
const path = require("path");
const W = require("../tools/test-world/markets.js");
const S = require("../tools/search.js");
const PP = require("../engine/position-play.js");

const DAY = 86400000;
const dir = fs.mkdtempSync(path.join(os.tmpdir(), "nexus-test-plain-"));
test.after(() => { try { fs.rmSync(dir, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 }); } catch {} });
const world = W.build({ size: "tiny", kind: "edge", seed: 4, dir, days: 90, markets: 4 });
const from = world.from + 3 * DAY, to = world.to;
const TAKEN = { ref: { tf: "5m", fact: "taken", where: { key: "Asia", side: "low" } }, exists: true };
const idea = { bind: { windows: ["London"], weekdays: [1, 2, 3, 4, 5, 6, 7] }, steps: [{ checks: [TAKEN] }] };
const ALL_STUDY = JSON.parse(fs.readFileSync(path.join(__dirname, "fixtures", "split-all-study.json"), "utf8"));

test("each window traded the plain way, by the strict player, in R, with its days and its range of luck", () => {
  const db = S.openHistory(world.file);
  try {
    const windows = Object.fromEntries(world.markets.map((m) => [m, S.ideaWindows(db, null, m, idea, from, to)]));
    const got = S.plainTrades({ db, idea, markets: world.markets, windows, split: ALL_STUDY });
    assert.ok(got.trades.length > 0);
    for (const t of got.trades) {
      assert.ok(Number.isFinite(t.R), "every trade has its R");
      assert.ok(t.R >= -1.5 && t.R <= 1.5, `a stop and a target of one yardstick: ${t.R}`);
    }
    assert.ok(got.mean.low <= got.mean.value && got.mean.value <= got.mean.high);
    assert.ok(got.days > 0 && got.days <= got.trades.length);
    // one trade by hand: the strict player on the minutes from the trigger to the expiry
    const t = got.trades[0], q = db.prepare("SELECT t, o, h, l, c FROM m1 WHERE pair=? AND t>=? AND t<? ORDER BY t");
    const rows = q.all(t.coin, t.t, t.expiry).map((r) => ({ time: r.t, open: r.o, high: r.h, low: r.l, close: r.c }));
    const entry = rows[0].open, hand = PP.play(rows, { side: 1, entryTime: t.t, entry, stop: entry - t.yard, target: entry + t.yard, market: true }, [], { strict: true, tick: t.tick });
    const R = hand.exit === "open" ? (rows[rows.length - 1].close - entry) / t.yard : hand.R;
    assert.ok(Math.abs(R - t.R) < 1e-9, `${R} against ${t.R}`);
  } finally {
    db.close();
  }
});
