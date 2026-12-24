// What Nexus shows at a turn (lab/features.js): no later candle changes an answer, a market upside down gives the same answers, every
// question gets a yes and a no somewhere, and the plain ones are asked here a second way.
const test = require("node:test"), assert = require("node:assert/strict");
const W = require("../his-way.js"), F = require("../features.js"), { market, bars, START } = require("./made-up.js");
const MIN = 60000, Q = 15 * MIN, H = 60 * MIN, DAY = 1440 * MIN, FROM = START + 20 * DAY, ALL = { place: false, reason: false };

const loud = (low) => low.map((c, i) => ({ ...c, volume: 10 + ((i * 7919) % 97) }));
const WEEK = 7 * DAY, monday = (t) => Math.floor((t - 4 * DAY) / WEEK) * WEEK + 4 * DAY;
function weeks(low) {
  const out = [];
  for (const c of low) {
    const time = monday(c.time), w = out.at(-1);
    if (!w || w.time !== time) out.push({ ...c, time }); else { w.high = Math.max(w.high, c.high); w.low = Math.min(w.low, c.low); w.close = c.close; }
  }
  return out.filter((w) => w.time + WEEK <= low.at(-1).time + Q);
}
const withVolume = (low) => ({ ...bars(low), "15m": loud(low), "1w": weeks(low) });
const runs = Array.from({ length: 48 }, (_, i) => {
  const low = market(i * 6121 + 3, 50), b = withVolume(low), ask = { 1: F.reader(b, 1), [-1]: F.reader(b, -1) };
  return { low, b, orders: W.orders({ bars: b, from: FROM, use: ALL }).map((e) => ({ e, got: ask[e.dir](e) })) };
});
const all = runs.flatMap((r) => r.orders.map((o) => ({ ...o, ...r })));

test("every question is answered yes or no, and the markets hold both", () => {
  assert.ok(all.length > 100, `${all.length} orders`);
  for (const [name] of F.LIST) {
    assert.ok(all.every((x) => typeof x.got[name] === "boolean"), name);
    if (name.endsWith("1w")) continue; // fifty made up days hold no weekly structure
    if (name === "choch") continue; // an order needs its CHoCH since 24 Dec 2026, so it is always yes
    assert.equal(new Set(all.map((x) => x.got[name])).size, 2, `${name} is always the same`);
  }
  assert.deepEqual(Object.keys(all[0].got).sort(), F.LIST.map(([n]) => n).sort());
});

test("no later candle changes an answer", () => {
  for (const { low, orders } of runs) for (const { e, got } of orders.slice(0, 3)) {
    assert.deepEqual(F.reader(withVolume(low.filter((c) => c.time + Q <= e.t)), e.dir)(e), got);
  }
});

test("a market upside down gives the same answers", () => {
  const over = (v) => 2048 - v;
  for (const { low, orders } of runs.slice(0, 8)) {
    const b = withVolume(low.map((c) => ({ ...c, open: over(c.open), high: over(c.low), low: over(c.high), close: over(c.close) })));
    for (const { e } of orders) {
      const got = F.reader(withVolume(low), e.dir, 0)(e); // the smallest gap is a part of the price, and the price is another one here
      const o = e.order, u = { ...e, dir: -e.dir, line: over(e.line), low: over(e.low), half: over(e.half), gapAt: e.gapAt === null ? null : over(e.gapAt), place: e.place && { ...e.place, lo: over(e.place.hi), hi: over(e.place.lo) }, order: { ...o, entry: over(o.entry) } };
      assert.deepEqual(F.reader(b, -e.dir, 0)(u), got);
    }
  }
});

test("yesterday's level, its middle, the hours and the volume, asked from the raw candles", () => {
  for (const { e, got, low } of all) {
    const d = e.dir, day = Math.floor(e.t / DAY) * DAY, before = low.filter((c) => c.time >= day - DAY && c.time < day);
    const mid = (Math.max(...before.map((c) => c.high)) + Math.min(...before.map((c) => c.low))) / 2;
    assert.equal(got.cheap, d * (mid - e.order.entry) > 0);
    const his = Math.floor(e.lowAt / DAY) * DAY, old = low.filter((c) => c.time >= his - DAY && c.time < his), level = d === 1 ? Math.min(...old.map((c) => c.low)) : Math.max(...old.map((c) => c.high));
    const open = low.find((c) => c.time === Math.floor(e.lowAt / H) * H).open, hour = low.findLast((c) => c.time + Q <= Math.floor(e.t / H) * H).close;
    assert.equal(got.tookDay, d * (level - e.low) > 0 && d * (open - level) > 0 && d * (hour - level) > 0);
    const ny = new Intl.DateTimeFormat("en-GB", { timeZone: "America/New_York", hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).format(new Date(e.t - MIN));
    assert.equal(got.london, ny >= "02:00" && ny < "05:00");
    assert.equal(got.nyam, ny >= "09:30" && ny < "11:00");
    assert.equal(got.far, e.order.r >= 2);
  }
});

test("chop: hours that go back and forth, never a day that led somewhere, the same for a buy and a sell", () => {
  const { chopped } = require("../features.js"), bars = (p) => p.map((close) => ({ close })), saw = Array.from({ length: 25 }, (_, i) => 100 + (i % 2)), up = Array.from({ length: 25 }, (_, i) => 100 + i);
  assert.equal(chopped(bars(saw)), true); assert.equal(chopped(bars(up)), false); assert.equal(chopped(bars(up.map((p) => -p))), false); assert.equal(chopped(bars(saw.map((p) => -p))), true);
  assert.equal(chopped(bars(saw.slice(1))), false, "too few hours say nothing");
});

test("three prices that meet, and a second turn at one place, asked a second way", () => {
  for (const { e, got, b } of all) {
    const c = b[e.tf], i = c.findIndex((x) => x.time + (e.tf === "15m" ? Q : 4 * H) === e.turnAt), k = c.findIndex((x, n) => n <= i && (e.whole ? x.time >= e.lowAt : x.time > e.lowAt) && (e.dir === 1 ? x.low : x.high) === e.higherLow);
    const leg = c.slice(k, i + 1), end = e.dir === 1 ? Math.max(...leg.map((x) => x.high)) : Math.min(...leg.map((x) => x.low));
    assert.ok(k > 0 && Math.abs(e.half - (end + e.higherLow) / 2) < 1e-9, "the half of the candles that turned");
    if (got.meet) assert.ok(got.gap && Math.abs(e.line - e.half) <= Math.abs(end - e.higherLow));
  }
  let seen = 0;
  for (const { b, orders } of runs) for (const { e, got } of orders) {
    const before = W.turns({ bars: b, from: b["15m"][0].time, use: ALL }).filter((x) => x.dir === e.dir && x.turnAt <= e.lowAt && x.place && e.place && x.place.tf === "4h" && e.place.tf === "4h" && (e.dir === 1 ? x.place.hi === e.place.hi && x.low > e.low : x.place.lo === e.place.lo && x.low < e.low));
    if (before.length) { seen++; assert.ok(got.second); }
    if (got.second) assert.equal(e.place.tf, "4h");
  }
  assert.ok(seen > 3, `${seen} second turns`);
});
