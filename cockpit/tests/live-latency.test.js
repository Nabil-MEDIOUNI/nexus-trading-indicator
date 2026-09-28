// A setup is detected the moment its confirmation candle closes, not minutes later.
// Real candles of one setup that the live scan used to find only after the NEXT 15m candle closed (JTO NY PM 2026-09-26, a 5m
// trigger in the last minutes of a 15m slot): the killzone group of the trigger came from closed 15m candles only, so a 5m trigger
// inside a still-forming 15m candle had no group and was skipped.
const test = require("node:test");
const assert = require("node:assert");
const fs = require("fs");
const path = require("path");
const W = require("../tools/watcher.js");

const fx = JSON.parse(fs.readFileSync(path.join(__dirname, "fixtures", "live-latency-jto-2026-09-26.json"), "utf8"));
const MS = { m5: 300000, m15: 900000, h1: 3600000, h4: 14400000, d: 86400000 };
const toBars = (rows) => rows.map((k) => ({ time: k[0], open: k[1], high: k[2], low: k[3], close: k[4], volume: k[5] }));
const all = Object.fromEntries(Object.entries(fx.data).map(([k, v]) => [k, toBars(v)]));
const { S } = W.loadEngine();

// what the live scan sees at a moment: the candles that have closed by then
function scanAt(now) {
  const cut = {};
  for (const k of Object.keys(all)) cut[k] = all[k].filter((b) => b.time + MS[k] <= now);
  const c = S.prepare(cut, { fee: 0.0005 });
  return S.scan(c, S.liveStyles(), { fromTime: cut.m15[Math.max(0, cut.m15.length - 480)].time }).setups;
}

test("a 5m trigger inside a forming 15m candle is found the second its 5m candle closes", () => {
  const seen = scanAt(fx.entryAt + 1000).find((s) => s.key === fx.key);
  assert.ok(seen, "the setup is not found at its entry moment");
  assert.strictEqual(seen.dir, fx.setup.dir);
  assert.ok(Math.abs(seen.entry - fx.setup.entry) < 1e-9);
});

test("the setup is the same one, with the same prices, once the 15m candle has closed too", () => {
  const early = scanAt(fx.entryAt + 1000).find((s) => s.key === fx.key), late = scanAt(fx.entryAt + 900000).find((s) => s.key === fx.key);
  assert.ok(early && late);
  assert.deepStrictEqual([early.entry, early.stop, early.target], [late.entry, late.stop, late.target]);
});

test("nothing is found before its confirmation candle has closed", () => {
  assert.strictEqual(scanAt(fx.entryAt - 1000).some((s) => s.key === fx.key), false);
});

test("the research candidates read the same moment without waiting for the 15m candle either", () => {
  const CA = require("../engine/candidates.js");
  const cut = {};
  const now = fx.entryAt + 1000;
  for (const k of Object.keys(all)) cut[k] = all[k].filter((b) => b.time + MS[k] <= now);
  const c = CA.prepare(cut, {});
  const evs = CA.events(c, { symbol: "JTO", fromTime: fx.entryAt - 3600000, toTime: now, closedUntil: now });
  const atEntry = evs.filter((e) => e.confirmedAt === fx.entryAt && e.triggerTimeframe === "5m");
  assert.ok(atEntry.length > 0, "no 5m trigger at the entry moment");
  assert.ok(atEntry.every((e) => e.invalidReason !== "killzone candles missing"), "the killzone group was missing");
});
