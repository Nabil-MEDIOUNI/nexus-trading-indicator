// The two slower trades (lab/slow.js) on made up markets: no later candle changes an order, the state is asked a second way, and each order is
// what the page says, read again from the raw candles.
const test = require("node:test"), assert = require("node:assert/strict");
const B = require("../slow.js"), C = require("../card.js"), { market, bars, START } = require("./made-up.js");
const MIN = 60000, Q = 15 * MIN, DAY = 1440 * MIN, FROM = START + 25 * DAY;
const runs = Array.from({ length: 12 }, (_, i) => { const low = market(i * 2741 + 13, 120), b = bars(low); return { low, b, trend: B.orders({ bars: b, from: FROM, use: { way: "trend" } }), weekend: B.orders({ bars: b, from: FROM, use: { way: "weekend" } }) }; });
const berlin = (t) => new Intl.DateTimeFormat("en-GB", { timeZone: "Europe/Berlin", weekday: "short", hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).format(new Date(t));

test("no later candle changes an order", () => {
  for (const { low, trend, weekend } of runs) for (const [way, list] of [["trend", trend], ["weekend", weekend]]) for (const o of [...list.slice(0, 2), ...list.slice(-1)]) {
    assert.deepEqual(B.orders({ bars: bars(low.filter((c) => c.time + Q <= o.t)), from: FROM, use: { way } }), list.filter((x) => x.t <= o.t));
  }
});

test("the state starts over the 20 closes before and ends under the middle that only rises", () => {
  const day = (closes) => closes.map((close, i) => ({ time: i * DAY, open: close, high: close, low: close, close }));
  const flat = Array.from({ length: 20 }, (_, i) => 100 + (i % 2)); // 100 and 101
  assert.equal(B.states(day([...flat, 101])).at(-1), false, "a close at the highest one is not over it");
  assert.equal(B.states(day([...flat, 110])).at(-1), true);
  assert.equal(B.states(day([...flat, 110, 105.1])).at(-1), true, "over the middle of 100 and 110");
  assert.equal(B.states(day([...flat, 110, 104.9])).at(-1), false);
  const run = [...flat, ...Array.from({ length: 25 }, (_, i) => 110 + i)]; // up to 134, the last 20 closes from 115
  assert.equal(B.states(day([...run, 125.1])).at(-1), true);
  assert.equal(B.states(day([...run, 124.4])).at(-1), false);
});

test("the trend is bought at 08:00, one average day of risk", () => {
  let n = 0;
  for (const { b, trend } of runs) for (const o of trend) {
    n++;
    const days = b["1d"].filter((d) => d.time + DAY <= o.t), c = b["15m"].find((x) => x.time + Q === o.t);
    assert.match(berlin(o.t), /08:00$/);
    assert.equal(o.dir, 1);
    assert.equal(o.order.entry, c.close);
    assert.equal(B.states(days).at(-1), true);
    assert.ok(Math.abs(o.order.entry - o.order.stop - C.atrs(days).at(-1)) < 1e-9 && Math.abs(o.order.target - o.order.entry - 2 * (o.order.entry - o.order.stop)) < 1e-9);
  }
  assert.ok(n > 50, `${n}`);
});

test("the weekend's range is broken on a Monday, with the state, both sides", () => {
  const sides = new Set();
  for (const { low, b, weekend } of runs) for (const o of weekend) {
    sides.add(o.dir);
    const monday = Math.floor(o.t / DAY) * DAY, two = low.filter((c) => c.time >= monday - 2 * DAY && c.time < monday), hi = Math.max(...two.map((c) => c.high)), lo = Math.min(...two.map((c) => c.low));
    assert.match(berlin(o.t), /^Mon.* 08:00$/);
    const edge = o.dir === 1 ? hi * 1.0005 : lo * 0.9995, { entry, stop, target } = o.order;
    assert.ok(Math.abs(entry - edge) < 1e-9 && Math.abs(stop - (hi + lo) / 2) < 1e-9 && Math.abs(target - entry - 2 * (entry - stop)) < 1e-9);
    assert.ok(o.dir * (entry - o.price) > 0, "price is not past it yet");
    const days = b["1d"].filter((d) => d.time + DAY <= o.t).map((d) => (o.dir === 1 ? d : { close: -d.close }));
    assert.equal(B.states(days).at(-1), true);
    assert.equal(o.until - o.t, 14 * 60 * MIN);
  }
  assert.deepEqual([...sides].sort(), [-1, 1]);
});
