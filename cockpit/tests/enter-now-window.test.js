// The killzone cards (a clock) and the engine must agree on every day of the year, including the days the clocks change.
const test = require("node:test");
const assert = require("node:assert");
const E = require("../engine/market.js");
globalThis.NexusMarket = E;
globalThis.NexusOrderBlocks = require("../engine/order-blocks.js");
globalThis.NexusKillzoneCompare = require("../engine/killzone-compare.js");
globalThis.NexusDetector = require("../engine/detector.js");
require("../web/scan.js");
const L = globalThis.NexusScan;

const MIN = 60000;
const berlin = (ms) => new Date(ms).toLocaleTimeString("en-GB", { timeZone: "Europe/Berlin", hour: "2-digit", minute: "2-digit" });

test("killzone windows: every day of 2026 the card start and end are the first and the last minute the engine calls that killzone", () => {
  const bad = [];
  for (let day = 0; day < 365; day++) {
    const noon = Date.UTC(2026, 0, 1 + day, 12);
    for (const w of L.windowsFor(noon)) {
      const inside = (t) => E.sessionOf(t) === w.sess;
      // 5 minute candles are what the engine looks at, so compare on that grid
      if (!inside(w.start) || inside(w.start - 5 * MIN) || !inside(w.end - 5 * MIN) || inside(w.end)) bad.push(`${new Date(w.start).toISOString().slice(0, 10)} ${w.sess} ${berlin(w.start)}-${berlin(w.end)}`);
    }
  }
  assert.deepStrictEqual(bad, []);
});

test("killzone windows in Berlin time: 08:00 to 11:00 London, 15:30 to 17:00 NY AM, 19:30 to 22:00 NY PM on an ordinary summer and winter day", () => {
  const show = (d) => L.windowsFor(d).map((w) => `${w.sess} ${berlin(w.start)}-${berlin(w.end)}`);
  const expected = ["London 08:00-11:00", "NYAM 15:30-17:00", "NYPM 19:30-22:00"];
  assert.deepStrictEqual(show(Date.UTC(2026, 6, 15, 12)), expected); // July: both sides on summer time
  assert.deepStrictEqual(show(Date.UTC(2026, 0, 15, 12)), expected); // January: both sides on winter time
});

test("killzone windows in Berlin time when only New York is on summer time (the weeks in March and late October) they start an hour earlier", () => {
  const show = (d) => L.windowsFor(d).map((w) => `${w.sess} ${berlin(w.start)}-${berlin(w.end)}`);
  const expected = ["London 07:00-10:00", "NYAM 14:30-16:00", "NYPM 18:30-21:00"];
  assert.deepStrictEqual(show(Date.UTC(2026, 2, 20, 12)), expected); // 20 March: New York already changed (8 March), Berlin not yet (29 March)
  assert.deepStrictEqual(show(Date.UTC(2026, 9, 28, 12)), expected); // 28 October: Berlin already changed (25 October), New York not yet (1 November)
});
