// Executable definitions of the killzone comparison. Summer time: New York is UTC-4.
// Asia 00:00-04:00 UTC, London 06:00-09:00 UTC, NY AM 13:30-15:00 UTC, NY Lunch 16:00-17:00 UTC, NY PM 17:30-20:00 UTC.

const test = require("node:test");
const assert = require("node:assert");
const K = require("../engine/killzone-compare.js");

const M = 15 * 60000;
const at = (h, m = 0) => Date.UTC(2026, 8, 14, h, m);
const bar = (t, o, h, l, c) => ({ time: t, open: o, high: h, low: l, close: c, volume: 1 });
// Asia range 90 to 100, closes at 95
const asia = [bar(at(0), 95, 100, 92, 96), bar(at(0, 15), 96, 99, 90, 95)];

function london(...rows) { return [...asia, ...rows.map((r, i) => bar(at(6, 15 * i), r[0], r[1], r[2], r[3]))]; }
function scenario(bars, hour, minute) {
  const groups = K.buildGroups(bars);
  const gi = groups.findIndex((g) => g.sess === "London");
  return K.scenarioAt(groups, gi, at(hour, minute), M);
}

test("killzone comparison: staying inside the previous killzone's range", () => {
  assert.equal(scenario(london([95, 98, 93, 96]), 6, 15).label, "inside previous range");
});
test("killzone comparison: trading above the previous high and closing above it is 'broke high, holding'", () => {
  assert.equal(scenario(london([95, 102, 94, 101]), 6, 15).label, "broke high, holding");
});
test("killzone comparison: trading above the previous high but closing back under it is 'swept high, back inside'", () => {
  assert.equal(scenario(london([95, 102, 94, 97]), 6, 15).label, "swept high, back inside");
});
test("killzone comparison: the same two cases below the previous low", () => {
  assert.equal(scenario(london([95, 96, 88, 89]), 6, 15).label, "broke low, holding");
  assert.equal(scenario(london([95, 96, 88, 93]), 6, 15).label, "swept low, back inside");
});
test("killzone comparison: trading beyond both sides is 'both sides'", () => {
  assert.equal(scenario(london([95, 102, 94, 97], [97, 98, 88, 92]), 6, 30).label, "both sides");
});
test("killzone comparison: only closed candles count, so a candle that has not closed yet is ignored", () => {
  const b = london([95, 98, 93, 96], [96, 105, 95, 104]);
  assert.equal(scenario(b, 6, 15).label, "inside previous range", "the second candle closes at 06:30");
  assert.equal(scenario(b, 6, 30).label, "broke high, holding");
});
test("killzone comparison: the previous killzone's close position in its own range is reported", () => {
  const s = scenario(london([95, 98, 93, 96]), 6, 15);
  assert.equal(s.prevSess, "Asia");
  assert.equal(s.prevHigh, 100);
  assert.equal(s.prevLow, 90);
  assert.equal(s.prevCloseLoc, 0.5);
});
test("killzone comparison: NY Lunch is ignored, so NY PM is compared with NY AM", () => {
  const bars = [
    bar(at(13, 30), 100, 110, 99, 105), bar(at(13, 45), 105, 108, 100, 104), // NY AM
    bar(at(16, 0), 104, 105, 103, 104), bar(at(16, 15), 104, 105, 103, 104),  // NY Lunch
    bar(at(17, 30), 104, 111, 103, 110),                                       // NY PM
  ];
  const groups = K.buildGroups(bars);
  assert.deepEqual(groups.map((g) => g.sess), ["NYAM", "NYPM"]);
  assert.equal(groups[1].prevIdx, 0, "NY PM points at NY AM, not at NY Lunch");
  assert.equal(K.scenarioAt(groups, 1, at(17, 45), M).prevSess, "NYAM");
});
test("killzone comparison: a killzone that follows the right one gets it as its previous killzone", () => {
  const bars = [bar(at(13, 30), 100, 110, 99, 105), bar(at(17, 30), 104, 111, 103, 110.5)];
  const groups = K.buildGroups(bars);
  assert.equal(groups[1].prevIdx, 0);
  assert.equal(K.scenarioAt(groups, 1, at(17, 45), M).label, "broke high, holding");
});
test("killzone comparison: which scenarios support a trade", () => {
  assert.equal(K.fits("broke high, holding", 1), true);
  assert.equal(K.fits("swept low, back inside", 1), true);
  assert.equal(K.fits("swept high, back inside", 1), false);
  assert.equal(K.fits("broke low, holding", -1), true);
  assert.equal(K.fits("swept high, back inside", -1), true);
  assert.equal(K.fits("inside previous range", 1), false);
  assert.equal(K.fits("both sides", -1), false);
});
