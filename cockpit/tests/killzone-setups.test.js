// Sessions, killzones and day levels (engine/killzone-setups.js): the sessions sit on the New York clock, a level stands
// only while untaken, the first candle that reaches a level is its touch, and a session with a gap inside it is one box.
// The candles are real Kraken candles of a few days (fixtures/killzone-trades.json). Run: node --test cockpit/tests/killzone-setups.test.js
const test = require("node:test");
const assert = require("node:assert");
const fs = require("fs");
const path = require("path");
const K = require("../engine/killzone-setups.js");

const bars = (rows) => rows.map((r) => ({ time: r[0], open: r[1], high: r[2], low: r[3], close: r[4], volume: r[5] }));
const FIX = JSON.parse(fs.readFileSync(path.join(__dirname, "fixtures", "killzone-trades.json"), "utf8"));

test("the sessions are on the New York clock and a level stands only while untaken", () => {
  // Monday 5 Oct 2026, summer time: London 02:00 to 05:00 New York is 06:00 to 09:00 UTC
  const f = FIX.find((x) => x.day === "2026-10-05"), b5 = bars(f.b5), boxes = K.sessionBoxes(b5);
  const ldn = boxes.find((x) => x.key === "London" && x.start >= f.from);
  assert.strictEqual(new Date(ldn.start).toISOString(), "2026-10-05T06:00:00.000Z");
  assert.strictEqual(ldn.end - ldn.start, 3 * 3600000);
  const levels = K.kzLevels(ldn, boxes, K.dayLevels(b5), b5);
  for (const lv of levels) {
    const i0 = K.at(b5, lv.since), i1 = K.at(b5, ldn.start);
    for (let i = i0; i < i1; i++) assert.ok(lv.side === "high" ? b5[i].high <= lv.price : b5[i].low >= lv.price, `${lv.kind} was taken at ${new Date(b5[i].time).toISOString()}`);
  }
  assert.ok(levels.some((lv) => lv.kind === "Asia high"));
});

test("the touch of a level is the first candle in the killzone that reaches it, a wick to the price counts", () => {
  const f = FIX.find((x) => x.day === "2026-10-10"), b5 = bars(f.b5), boxes = K.sessionBoxes(b5), days = K.dayLevels(b5);
  const ldn = boxes.find((x) => x.key === "London" && x.start >= f.from);
  for (const lv of K.kzLevels(ldn, boxes, days, b5)) {
    const ev = K.touches(ldn, [lv], b5)[0];
    const reach = (b) => (lv.side === "high" ? b.high >= lv.price : b.low <= lv.price);
    const first = b5.findIndex((b) => b.time >= ldn.start && b.time < ldn.end && reach(b));
    if (first < 0) { assert.strictEqual(ev, undefined, `${lv.kind}: no touch`); continue; }
    assert.strictEqual(ev.i, first, `${lv.kind}: the first candle that reached it`);
    assert.strictEqual(ev.side, lv.side === "high" ? -1 : 1);
  }
});

test("a session with a gap of hours inside it is one box with the whole session's high and low (a thin coin)", () => {
  // the audit of 2026-10-17 (D139): CRV on 26 Apr 2024 traded in 58 five minute slots; London's box started again after a gap of
  // more than two hours and the later part overwrote the session, so its high read 0.438 where the candles say 0.442
  const f = FIX.find((x) => x.day === "2026-10-05"), b5 = bars(f.b5), boxes = K.sessionBoxes(b5);
  const ldn = boxes.find((x) => x.key === "London" && x.start >= f.from), i0 = K.at(b5, ldn.start), i1 = K.at(b5, ldn.end);
  // the same candles with the middle of London missing (two and a half hours of no trades), the first candle the session's high
  const thin = b5.slice(0, i0 + 1).concat(b5.slice(i1 - 4));
  thin[i0] = { ...thin[i0], high: ldn.high * 1.01 };
  const again = K.sessionBoxes(thin).filter((x) => x.key === "London" && x.start === ldn.start);
  assert.strictEqual(again.length, 1, "one London box");
  assert.strictEqual(again[0].high, ldn.high * 1.01, "the session's high from before the gap");
  assert.strictEqual(again[0].end, ldn.end);
});
