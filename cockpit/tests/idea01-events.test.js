// Idea 1's event table on the trader's example days (docs/ideas/idea-01/rules.md, 2026-11-07 18:00, step 1): three days cut
// from the Kraken history to fixtures (cockpit/research/ideas/idea-01/event/fixture.js). They check the event, never evidence.
//   XRP 2026-10-17: both Asia levels untouched before London, London reaches the high at 08:14 Berlin (14 minutes in)
//   BTC 2026-10-26: the week Europe had changed its clock and New York had not, London 07:00 to 10:00 Berlin, the high at
//     09:41 Berlin (161 minutes in)
//   ATOM 2026-11-07: both levels untouched, neither reached inside London: not reached
"use strict";
const test = require("node:test");
const assert = require("node:assert");
const path = require("path");
const E2 = require("../research/ideas/idea-01/event/events.js");
const E = require("../research/ideas/lib/levels.js");

const KEYS = ["m1", "b5", "b15", "b1h", "b4h", "b1d"];
const Z = (s) => Date.parse(s);
function candles(fx) {
  const c = { coin: fx.coin };
  for (const k of KEYS) c[k] = fx[k].map(([time, open, high, low, close]) => ({ time, open, high, low, close }));
  return c;
}
function lineOf(fx, from, to) {
  const ctx = E.prepare(candles(fx), Z(from), Z(to)), all = E2.lines(ctx, { [fx.coin]: ctx.cores }, null, []);
  assert.strictEqual(all.length, 1);
  return all[0];
}
const XRP = require(path.join(__dirname, "fixtures", "idea01-xrp-2026-10-17.json"));
const BTC = require(path.join(__dirname, "fixtures", "idea01-btc-2026-10-26.json"));
const ATOM = require(path.join(__dirname, "fixtures", "idea01-atom-2026-11-07.json"));

test("XRP 2026-10-17: the event on the high at 08:14 Berlin, 14 minutes into London", () => {
  const d = lineOf(XRP, "2026-10-17T00:00:00Z", "2026-10-18T00:00:00Z");
  assert.strictEqual(d.state, "event");
  assert.strictEqual(d.side, "high");
  assert.strictEqual(d.touchAt, Z("2026-10-17T06:14:00Z")); // 08:14 Berlin, 02:14 New York, both on summer time
  assert.strictEqual(d.minutesIntoLondon, 14);
  assert.strictEqual(d.london.start, Z("2026-10-17T06:00:00Z"));
  assert.strictEqual(d.asia.start, Z("2026-10-17T00:00:00Z")); // 20:00 New York of the 16th, 02:00 Berlin
});

test("BTC 2026-10-26: Europe on winter time, New York still on summer time, London 07:00 Berlin, the high at 09:41", () => {
  const d = lineOf(BTC, "2026-10-26T00:00:00Z", "2026-10-27T00:00:00Z");
  assert.strictEqual(d.state, "event");
  assert.strictEqual(d.side, "high");
  assert.strictEqual(d.touchAt, Z("2026-10-26T08:41:00Z")); // 09:41 Berlin, 04:41 New York
  assert.strictEqual(d.minutesIntoLondon, 161);
  assert.strictEqual(d.london.start, Z("2026-10-26T06:00:00Z")); // 02:00 New York is 07:00 Berlin that week
  assert.strictEqual(d.london.end, Z("2026-10-26T09:00:00Z"));
});

test("ATOM 2026-11-07: both levels untouched before London, neither reached inside it: not reached", () => {
  const d = lineOf(ATOM, "2026-11-07T00:00:00Z", "2026-11-08T00:00:00Z");
  assert.strictEqual(d.state, "not reached");
  assert.strictEqual(d.touchAt, undefined);
  assert.strictEqual(d.london.start, Z("2026-11-07T07:00:00Z")); // both on winter time again: 08:00 Berlin
});
