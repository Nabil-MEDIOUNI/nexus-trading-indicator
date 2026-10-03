// Zones and sweeps (engine/zones.js): the order blocks of the trader's definition as map events, known at the strong candle's close,
// never earlier (cut test), ended only by a close through the far edge.
// Run: node --test cockpit/tests/zones.test.js
const test = require("node:test");
const assert = require("node:assert");
const fs = require("fs");
const path = require("path");
const Z = require("../engine/zones.js");
const OB = require("../engine/order-blocks.js");

const DIR = path.join(__dirname, "fixtures", "tv");
const TF = { 5: "5m", 15: "15m", 60: "1h", 240: "4h", D: "1d", "1D": "1d" };
const bars = (rows) => rows.map((r) => ({ time: r[0], open: r[1], high: r[2], low: r[3], close: r[4] }));

for (const f of fs.readdirSync(DIR).filter((x) => x.endsWith(".json")).sort()) {
  const cap = JSON.parse(fs.readFileSync(path.join(DIR, f), "utf8")), tf = TF[cap.resolution];
  if (!tf) continue;
  const b = bars(cap.candles), ms = Z.TF_MS[tf];
  test(`order blocks ${cap.symbol} ${cap.resolution}: the validated definition, known at the strong candle's close`, () => {
    const ev = Z.obEvents(b, tf), zones = ev.filter((e) => e.kind === "ob"), ref = OB.findOrderBlocks(b, ms);
    assert.strictEqual(zones.length, ref.length);
    assert.ok(zones.length > 3, `zones: ${zones.length}`);
    for (const e of zones) assert.strictEqual(e.knownAt, e.impulseAt + ms);
    for (const e of ev.filter((x) => x.kind === "ob-end")) {
      const k = b.findIndex((x) => x.time + ms === e.knownAt);
      assert.ok(e.dir === 1 ? b[k].close < e.lo : b[k].close > e.hi, "ended by a close through the far edge");
    }
  });
  test(`order blocks ${cap.symbol} ${cap.resolution}: nothing known before it happened (cut test)`, () => {
    const all = Z.obEvents(b, tf);
    for (const k of [0.4, 0.7]) {
      const cutAt = b[Math.floor(b.length * k)].time, part = b.filter((x) => x.time + ms <= cutAt);
      assert.deepStrictEqual(Z.obEvents(part, tf).map((e) => e.id), all.filter((e) => e.knownAt <= cutAt).map((e) => e.id));
    }
  });
}

test("a sweep is a wick beyond the level with the close back inside", () => {
  assert.strictEqual(Z.sweep({ high: 101, low: 99, close: 99.5 }, 100, "high"), true);
  assert.strictEqual(Z.sweep({ high: 101, low: 99, close: 100.5 }, 100, "high"), false); // closed beyond: a break, not a sweep
  assert.strictEqual(Z.sweep({ high: 99.9, low: 99, close: 99.5 }, 100, "high"), false);
  assert.strictEqual(Z.sweep({ high: 101, low: 98, close: 99.5 }, 99, "low"), true);
  assert.strictEqual(Z.half(100, 110), 105);
});
