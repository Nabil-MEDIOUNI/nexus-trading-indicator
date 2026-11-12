// The levels and zones of the common market data (cockpit/tools/build-base-levels.js): a level is known when its period ends
// and used at the first 5m candle whose wick reaches it, never before it is known (the level ledger's rule). On the
// TradingView captures of BTCUSD 5m and 15m (fixtures/tv-wickless), no history.
// Run: npm run test:unit
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const path = require("path");
const BL = require("../tools/build-base-levels.js");
const LL = require("../engine/level-ledger.js");

const MIN = 60000;
const load = (f) => require(path.join(__dirname, "fixtures", "tv-wickless", f)).bars.map(([time, open, high, low, close]) => ({ time, open, high, low, close }));
const b5 = load("tv-btcusd-5.json"), b15 = load("tv-btcusd-15.json");
const b4h = []; for (const b of b5) { const t = b.time - (b.time % (4 * 3600000)), x = b4h[b4h.length - 1]; if (x && x.time === t) { x.high = Math.max(x.high, b.high); x.low = Math.min(x.low, b.low); x.close = b.close; } else b4h.push({ ...b, time: t }); }

test("every level is used at the first 5m wick that reaches it, never before it is known", () => {
  const led = LL.ledger(b5), levels = BL.levelsOf(b5, b4h);
  assert.ok(levels.some((l) => l.kind.startsWith("session")) && levels.some((l) => l.kind === "4h"));
  let used = 0;
  for (const l of levels) {
    // the level was made by a candle that closed by its known time (a level known too early would fail here)
    const src = l.kind === "4h" ? b4h.map((b) => ({ ...b, end: b.time + 4 * 3600000 })) : b5.map((b) => ({ ...b, end: b.time + 5 * MIN }));
    assert.ok(src.some((b) => b.end <= l.known_at && (l.high ? b.high === l.price : b.low === l.price)), `${l.kind} known before it was made`);
    const u = led.touch(l.price, !!l.high, l.known_at);
    const reach = (b) => (l.high ? b.high >= l.price : b.low <= l.price);
    const first = b5.find((b) => b.time >= l.known_at && reach(b));
    assert.equal(u, first ? first.time : null, `${l.kind} ${l.high ? "high" : "low"} ${l.price}`);
    if (u != null) { assert.ok(u >= l.known_at); used++; }
  }
  assert.ok(used > 5);
});

test("a zone is known at its last candle's close and touched only after", () => {
  const led = LL.ledger(b5), zones = BL.zonesOf(b15, 15 * MIN, led);
  assert.ok(zones.length > 0);
  for (const z of zones) {
    assert.ok(Number.isFinite(z.known_at) && z.hi >= z.lo);
    if (z.touched_at != null) assert.ok(z.touched_at >= z.known_at, `${z.kind} touched before it was known`);
    if (z.closed_at != null) assert.ok(z.closed_at > z.known_at);
  }
});
