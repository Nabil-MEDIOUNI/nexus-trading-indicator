// NEAR7's detector module (cockpit/setups/near7/live.js) on made-up minutes: each part of the frozen rule
// (autolab/theses/NEAR7/card.md) pinned by a case that fails when that part is changed. The parity against run.js on the
// real facts half is autolab/theses/NEAR7/port/parity.js.
//   node --test cockpit/tests/near7-live.test.js
"use strict";
const test = require("node:test");
const assert = require("node:assert");
const N = require("../setups/near7/live.js");

const MIN = 60000, HOUR = 60 * MIN;
const DATE = "2026-01-14"; // a Wednesday, Berlin on UTC+1
const SES = N.sessionOf(DATE, "W");
const COINS = N.DEFAULTS.coins;

// one coin's minutes: a quiet price (each minute 0.1 percent either side) from 80 hours before the range, the range, the
// three minutes to the order, then `after` minutes. spec: { price, hi, lo, ref, p1, p2, p3, after: [[o, h, l, c]], skip: [t] }
function minutesOf(spec) {
  const out = [], u = spec.price * (spec.quiet || 0.001), skip = new Set(spec.skip || []);
  const add = (t, o, h, l, c) => { if (!skip.has(t)) out.push({ time: t, open: o, high: h, low: l, close: c }); };
  for (let t = SES.S - 80 * HOUR; t < SES.S; t += MIN) add(t, spec.price, spec.price + u, spec.price - u, spec.price);
  for (let t = SES.S; t < SES.T; t += MIN) {
    const last = t === SES.T - MIN, c = last ? spec.ref : spec.price;
    add(t, spec.price, t === SES.S ? spec.hi : Math.max(spec.price, c), t === SES.S + MIN ? spec.lo : Math.min(spec.price, c), c);
  }
  const ps = [spec.p1, spec.p2, spec.p3];
  ps.forEach((c, k) => { const t = SES.T + k * MIN, o = k ? ps[k - 1] : spec.ref; add(t, o, Math.max(o, c), Math.min(o, c), c); });
  (spec.after || []).forEach(([o, h, l, c], k) => add(SES.O + k * MIN, o, h, l, c));
  return out;
}
// a coin that stays in its range: 0.4 percent wide around 100, P at `p` for the three minutes after the close
const calm = (p, extra = {}) => Object.assign({ price: 100, hi: 100.2, lo: 99.8, ref: p, p1: p, p2: p, p3: p }, extra);
function world(specs, now) {
  const mins = Object.fromEntries(COINS.map((c) => [c, minutesOf(specs[c] || calm(100))]));
  const candles = (c) => ({ storedTo: now, minutes: (a, z) => mins[c].filter((r) => r.time >= a && r.time < Math.min(z, now)) });
  return { candles, market: candles };
}
function scanAll(specs, now) {
  const w = world(specs, now), out = [];
  for (const coin of COINS) out.push(...N.scan({ coin, candles: w.candles(coin), now, since: SES.T, setup: { key: "near7" }, market: w.market }).map((r) => Object.assign({ coin }, r)));
  return out;
}
const buyOf = (hi) => hi * (1 + 0.0005), sellOf = (lo) => lo * (1 - 0.0005);
// every coin calm at 100, ETH nearest its sell price and BTC nearest its buy price (ETH nearer)
const BASE = { BTC: calm(100.1), ETH: calm(99.85) };
const after = (n, c) => Array.from({ length: n }, () => [c, c, c, c]);

test("the session's clock: the range 09:00 to 09:15 Berlin, the order at 09:18, cancelled at 10:30", () => {
  assert.strictEqual(new Date(SES.S).toISOString(), "2026-01-14T08:00:00.000Z");
  assert.strictEqual(SES.O - SES.T, 3 * MIN);
  assert.strictEqual(SES.E - SES.T, 75 * MIN);
  const r = N.sessionOf(DATE, "R");
  assert.strictEqual(new Date(r.S).toISOString(), "2026-01-14T14:30:00.000Z", "09:30 New York");
});

test("the one coin is the eligible coin nearest its own edge, with one stop order on that edge", () => {
  const rows = scanAll(BASE, SES.O).filter((r) => r.live.state === "entry");
  assert.strictEqual(rows.length, 1, "one order a session");
  const r = rows[0];
  assert.strictEqual(r.coin, "ETH");
  assert.strictEqual(r.side, -1);
  assert.strictEqual(r.order, sellOf(99.8));
  assert.strictEqual(r.entry, sellOf(99.8));
  assert.strictEqual(r.stop, buyOf(100.2), "the stop is the far order price");
  assert.strictEqual(r.target, r.entry - 2 * (r.stop - r.entry), "2R");
  assert.strictEqual(r.targetR, 2);
  assert.strictEqual(r.stopEntry, true);
  assert.strictEqual(r.orderAt, SES.O, "placed 180 seconds after the range close");
  assert.strictEqual(r.expiresAt, SES.E, "cancelled 75 minutes after the range close");
});

test("P is the close of the minute that ends at the order minute, not the one before or after", () => {
  // ETH is nearest its sell price only in the minute 09:17 (p3): before and after it sits mid range
  const specs = { BTC: calm(100.1), ETH: Object.assign(calm(100), { p3: 99.82 }) };
  assert.strictEqual(scanAll(specs, SES.O).find((r) => r.live.state === "entry").coin, "ETH");
  const other = { BTC: calm(100.1), ETH: Object.assign(calm(100), { p2: 99.82 }) };
  assert.strictEqual(scanAll(other, SES.O).find((r) => r.live.state === "entry").coin, "BTC");
});

test("a coin whose P passed an edge, or whose minute at the order has no trade, is not eligible", () => {
  const passed = { BTC: calm(100.1), ETH: calm(99.85, { p3: 99.7 }) }; // under the sell price at the order minute
  assert.strictEqual(scanAll(passed, SES.O).find((r) => r.live.state === "entry").coin, "BTC");
  const quiet = { BTC: calm(100.1), ETH: Object.assign(calm(99.85), { skip: [SES.O - MIN] }) };
  assert.strictEqual(scanAll(quiet, SES.O).find((r) => r.live.state === "entry").coin, "BTC");
});

test("the floor and the cap: a range under 1 ATR of the 5m or over 3 ATR of the 1h is out", () => {
  // ETH's range of 0.4 percent: under the floor with a quiet price of 0.3 percent either side, over the cap at 0.05
  for (const quiet of [0.003, 0.0005]) {
    const specs = { BTC: calm(100.1), ETH: calm(99.85, { quiet }) };
    assert.strictEqual(scanAll(specs, SES.O).find((r) => r.live.state === "entry").coin, "BTC", `quiet ${quiet}`);
  }
  const k = N.readRange;
  const m = { T: Float64Array.from([SES.S]), H: Float64Array.from([2]), L: Float64Array.from([1]), C: Float64Array.from([1.5]), n: 1 };
  const cs = (atr) => ({ t: Float64Array.from([SES.T - HOUR]), atr: Float64Array.from([atr]), size: 5 * MIN });
  assert.strictEqual(k(m, cs(1), { ...cs(1 / 3), size: HOUR }, SES).skip, undefined, "1 ATR of the 5m and 3 ATR of the 1h are in");
  assert.strictEqual(k(m, cs(1.0001), { ...cs(1), size: HOUR }, SES).skip, "floor");
  assert.strictEqual(k(m, cs(1), { ...cs(0.333), size: HOUR }, SES).skip, "cap");
});

test("the ATR is Wilder's: the mean of the first 14 true ranges, then 13 parts the last and 1 part the new", () => {
  const rows = Array.from({ length: 16 }, (_, i) => ({ time: i * 5 * MIN, open: 10, high: 10 + (i + 1) / 10, low: 10, close: 10 }));
  const m = { T: Float64Array.from(rows.map((r) => r.time)), H: Float64Array.from(rows.map((r) => r.high)), L: Float64Array.from(rows.map((r) => r.low)), C: Float64Array.from(rows.map((r) => r.close)), n: 16 };
  const cs = N.candles(m, 5 * MIN), tr = rows.map((r) => r.high - r.low);
  const first = tr.slice(0, 14).reduce((x, y) => x + y, 0) / 14;
  assert.ok(Number.isNaN(cs.atr[12]));
  assert.strictEqual(cs.atr[13], first);
  assert.strictEqual(cs.atr[14], (first * 13 + tr[14]) / 14);
  assert.strictEqual(N.atrAt(cs, 15 * 5 * MIN), cs.atr[14], "the last candle closed by the moment");
});

test("the stop must be at least 1 over the coin's leverage in percent: 0.1 for BTC, 0.2 for the 5 times coins", () => {
  const o = (buy, sell, P) => ({ buy, sell, P, i0: 1, rangePct: 0.1 });
  assert.ok(N.eligOf("BTC", o(100.15, 100, 100.1)), "0.15 percent on BTC");
  assert.strictEqual(N.eligOf("ADA", o(100.15, 100, 100.1)), null, "0.15 percent on ADA");
  assert.ok(N.eligOf("ADA", o(100.21, 100, 100.1)));
  assert.strictEqual(N.levFit("BTC"), 0.1);
  assert.strictEqual(N.levFit("SOL"), 0.2);
});

test("equal distances are no order on that coin, and a tie between coins goes to the smaller range", () => {
  assert.strictEqual(N.eligOf("ETH", { buy: 102, sell: 98, P: 100, i0: 1, rangePct: 4 }), null);
  const a = { coin: "A", distPct: 0.1, rangePct: 0.5 }, b = { coin: "B", distPct: 0.1, rangePct: 0.4 }, c = { coin: "C", distPct: 0.2, rangePct: 0.1 };
  assert.strictEqual(N.chooseNear([a, b, c]).coin, "B");
  assert.strictEqual(N.chooseNear([]), null);
});

test("the fill: at the order price, or at the open when it is already past, and the target is 2R from the fill", () => {
  const level = sellOf(99.8), stop = buyOf(100.2);
  const touch = { ...BASE, ETH: calm(99.85, { after: [[99.84, 99.85, 99.7, 99.72]] }) };
  const r = scanAll(touch, SES.O + MIN).find((x) => x.coin === "ETH" && x.live.state === "active");
  assert.strictEqual(r.entry, level);
  assert.strictEqual(r.filledAt, SES.O);
  const gap = { ...BASE, ETH: calm(99.85, { after: [[99.6, 99.65, 99.5, 99.55]] }) };
  const g = scanAll(gap, SES.O + MIN).find((x) => x.coin === "ETH" && x.live.state === "active");
  assert.strictEqual(g.entry, 99.6, "the open past the order");
  assert.strictEqual(g.target, 99.6 - 2 * (stop - 99.6));
});

test("an order not filled by 75 minutes after the range close is cancelled, and a fill at that minute is none", () => {
  const late = { ...BASE, ETH: calm(99.85, { after: after(72, 99.85).concat([[99.7, 99.7, 99.6, 99.6]]) }) };
  const rows = scanAll(late, SES.E + 2 * MIN).filter((x) => x.coin === "ETH");
  assert.strictEqual(rows.length, 1);
  assert.strictEqual(rows[0].live.state, "expired");
  assert.match(rows[0].live.why, /did not fill by 10:30 Berlin/);
  const inTime = { ...BASE, ETH: calm(99.85, { after: after(71, 99.85).concat([[99.7, 99.7, 99.6, 99.6]]) }) };
  assert.strictEqual(scanAll(inTime, SES.E + 2 * MIN).find((x) => x.coin === "ETH").live.state, "active", "the minute before the cancel fills");
});

test("forming at the range close names every eligible coin with its order, then the chosen one stands and the rest end", () => {
  const specs = { BTC: calm(100.1, { p2: 100.12, p3: 100.15 }), ETH: calm(99.85, { p1: 99.9, p2: 100, p3: 100.05 }) };
  const atT = scanAll(specs, SES.T);
  assert.ok(atT.length >= 2 && atT.every((r) => r.live.state === "forming"), "forming only");
  const eth = atT.find((r) => r.coin === "ETH"), btc = atT.find((r) => r.coin === "BTC");
  assert.strictEqual(eth.side, -1);
  assert.deepStrictEqual([eth.plan.key, eth.plan.entry, eth.plan.stop, eth.plan.endsBy], ["stop", sellOf(99.8), buyOf(100.2), SES.O]);
  assert.strictEqual(eth.plan.target, eth.plan.entry - 2 * (eth.plan.stop - eth.plan.entry));
  assert.strictEqual(btc.side, 1);
  assert.deepStrictEqual(atT.filter((r) => r.plan.expected).map((r) => r.coin), ["ETH"], "only the nearest now rings, the others are listed");
  assert.strictEqual(btc.plan.level, 100.2, "a listed coin shows its edge");
  // by 09:18 ETH moved to mid range and BTC nearer its buy: BTC gets the order, ETH's forming row ends with the reason
  const atO = scanAll(specs, SES.O);
  const order = atO.filter((r) => r.live.state === "entry");
  assert.strictEqual(order.map((r) => r.coin).join(), "BTC");
  assert.deepStrictEqual([order[0].entry, order[0].stop], [buyOf(100.2), sellOf(99.8)], "a buy stop, its stop the far order price");
  const ended = atO.find((r) => r.coin === "ETH");
  assert.strictEqual(ended.live.state, "expired");
  assert.strictEqual(ended.id, undefined);
  assert.strictEqual(ended.key, eth.key, "the same row ends");
  assert.match(ended.live.why, /BTC stood nearer its edge, so the one order went to BTC long/);
});

test("the alert at the range close names every candidate nearest first with both its prices, and the order is one of them", () => {
  // the trader's rule 14: the forming alert with level, stop and target. The coin is decided at 09:18, so the one row that
  // rings carries every coin that can still get the order, and the order 3 minutes later is one of their prices
  const specs = { BTC: calm(100.1, { p2: 100.12, p3: 100.15 }), ETH: calm(99.85, { p1: 99.9, p2: 100, p3: 100.05 }) };
  const atT = scanAll(specs, SES.T), ring = atT.filter((r) => r.plan.expected);
  assert.strictEqual(ring.length, 1, "one alert a session");
  const p = ring[0].plan;
  assert.strictEqual(p.decideAt, SES.O, "decided at the order minute");
  assert.strictEqual(p.candidates.length, atT.length, "every forming coin is a candidate");
  assert.deepStrictEqual(p.candidates.slice(0, 2), [{ coin: "ETH", side: -1, buy: buyOf(100.2), sell: sellOf(99.8) }, { coin: "BTC", side: 1, buy: buyOf(100.2), sell: sellOf(99.8) }], "nearest first, each with its side now");
  assert.strictEqual(new Set(p.candidates.map((c) => c.coin)).size, p.candidates.length, "each coin once");
  for (const r of atT.filter((x) => !x.plan.expected)) assert.strictEqual(r.plan.candidates, undefined, "the others stay silent");
  const order = scanAll(specs, SES.O).find((r) => r.live.state === "entry"), c = p.candidates.find((x) => x.coin === order.coin);
  assert.strictEqual(order.side === 1 ? c.buy : c.sell, order.order, "the order's price was named at the close");
  assert.strictEqual(order.side === 1 ? c.sell : c.buy, order.stop, "and its stop, the coin's other price");
});

test("every row carries the card's slip, 0.02 percent a side, and a setup can set it off", () => {
  const rows = scanAll(BASE, SES.O);
  assert.ok(rows.length > 1 && rows.every((r) => r.slipPct === 0.02));
  const w = world(BASE, SES.O);
  const off = N.scan({ coin: "ETH", candles: w.candles("ETH"), now: SES.O, since: SES.T, setup: { key: "near7-off", rules: { slipPct: 0 } }, market: w.market });
  assert.ok(off.length && off.every((r) => !("slipPct" in r)));
});

test("nothing is decided before every coin's order minute is stored, and the decision never changes after", () => {
  const w = world(BASE, SES.O), early = N.decide(SES, (c) => Object.assign(w.candles(c), { storedTo: c === "LTC" ? SES.O - MIN : SES.O }), SES.O);
  assert.strictEqual(early.decided, false, "LTC's last minute is not stored yet");
  const at = (now) => N.decide(SES, world(BASE, now).candles, now);
  const a = at(SES.O), b = at(SES.E + 5 * MIN);
  assert.deepStrictEqual([a.pick.coin, a.pick.side, a.pick.buy, a.pick.sell], [b.pick.coin, b.pick.side, b.pick.buy, b.pick.sell]);
});

test("the detector is asked to run at each order minute, on weekdays only", () => {
  const w = N.wakeAt({ now: SES.T });
  assert.strictEqual(w[0], SES.O);
  assert.ok(w.includes(N.sessionOf(DATE, "R").O));
  const fri = N.sessionOf("2026-01-16", "R");
  assert.ok(!N.wakeAt({ now: fri.E }).some((t) => t < fri.E + 2 * 24 * HOUR && t > fri.E && new Date(t).getUTCDay() % 6 === 0), "no weekend order");
});

test("a coin outside the seven gets no row", () => {
  const w = world(BASE, SES.O);
  assert.deepStrictEqual(N.scan({ coin: "AAVE", candles: w.candles("BTC"), now: SES.O, since: SES.T, setup: {}, market: w.market }), []);
});
