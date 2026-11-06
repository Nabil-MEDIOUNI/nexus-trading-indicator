// Why random wins about 42 percent (research/autopsy/09_concepts/02_common/random_null.js, task 2.4): the random entries of
// random.js on a fair random walk win about 1 / 2.5 = 40 percent at 1.5R, never more, and shuffling the walk's minutes keeps
// it there. Run: node --test cockpit/tests/concepts-random-null.test.js
const test = require("node:test");
const assert = require("node:assert");
const N = require("../research/autopsy/09_concepts/02_common/random_null.js");
const R = require("../research/autopsy/09_concepts/02_common/random.js");

const start = Date.UTC(2023, 0, 2);

test("a fair random walk wins about 40 percent at 1.5R, never more", () => {
  const rows = N.walk(R.rng(7), 150000, start, 10000, 8, 0.01);
  const got = N.rateOf(rows, 0.01, R.rng(8), 6000);
  assert.ok(got.trades > 10000, `${got.trades} trades`);
  assert.ok(got.rate < 0.40 + 2 * got.se, `${got.rate} is over 40 percent`);
  assert.ok(got.rate > 0.37, `${got.rate} is far under 40 percent`);
});

test("the walk's minutes shuffled stay a fair game, and keep their times", () => {
  const rows = N.walk(R.rng(9), 150000, start, 10000, 8, 0.01);
  const sh = N.shuffled(R.rng(10), rows, 0.01);
  assert.deepStrictEqual(sh.map((r) => r.time).slice(0, 5), rows.map((r) => r.time).slice(0, 5));
  const got = N.rateOf(sh, 0.01, R.rng(8), 6000);
  assert.ok(Math.abs(got.rate - 0.4) < 0.025, `${got.rate}`);
});

// rules.md 2026-10-31 22:00 point 5: the controls read the same silences as the real series (the shuffle keeps the minute times)
test("the shuffled and the wickless minutes keep the real series' silences, and a silence makes their plays unknown", () => {
  const rows = N.walk(R.rng(11), 20000, start, 10000, 8, 0.01);
  rows.silences = [[start + 3000 * 60000, start + 3019 * 60000]];
  const sh = N.shuffled(R.rng(12), rows, 0.01), nw = N.wickless(sh);
  assert.deepStrictEqual(sh.silences, rows.silences);
  assert.deepStrictEqual(nw.silences, rows.silences);
  // a silence over every minute after the tenth: no play of the shuffle is decided (without the silences it plays hundreds)
  assert.ok(N.rateOf(N.shuffled(R.rng(12), rows.slice(), 0.01), 0.01, R.rng(8), 500).trades > 500);
  const all = N.shuffled(R.rng(12), Object.assign(rows.slice(), { silences: [[start + 10 * 60000, start + 30000 * 60000]] }), 0.01);
  assert.strictEqual(N.rateOf(all, 0.01, R.rng(8), 500).trades, 0);
});

test("the wickless minutes have their high and low at the open or the close, the open and the close unchanged", () => {
  const rows = [{ time: start, open: 10, high: 12, low: 9, close: 11 }, { time: start + 60000, open: 11, high: 11.5, low: 9.5, close: 10 }];
  assert.deepStrictEqual(N.wickless(rows).map((r) => [r.open, r.high, r.low, r.close]), [[10, 11, 10, 11], [11, 11, 10, 10]]);
});

test("the stop overshoot: how far the stop minute went past the stop, in R, and the R at that minute's extreme", () => {
  const X = require("../research/autopsy/09_concepts/02_common/touches.js");
  // a long filled at 100 (the level 99, fillT 10 ticks of 0.1), the stop at 99, the stop minute's low at 98.5: half an R past
  const t0 = start, c = X.minutesOf([0, 1, 2].map((i) => ({ time: t0 + i * 60000, open: 100, high: 100.2, low: i === 2 ? 98.5 : 99.8, close: 100 })));
  const b = { stopAt: (t0 + 2 * 60000 - X.EPOCH) / 60000, fillT: 10 };
  const x = N.stopExcess(c, b, 1, 99, 99, 0.1);
  assert.ok(Math.abs(x.over - 0.5) < 1e-9 && Math.abs(x.rExtreme + 1.5) < 1e-9, JSON.stringify(x));
  // a short: filled at 100, the stop at 101, the stop minute's high at 102: one R past, -2R at the extreme
  const s = N.stopExcess(X.minutesOf([{ time: t0, open: 100, high: 102, low: 100, close: 101 }]), { stopAt: (t0 - X.EPOCH) / 60000, fillT: 10 }, -1, 101, 99, 0.1);
  assert.ok(Math.abs(s.over - 1) < 1e-9 && Math.abs(s.rExtreme + 2) < 1e-9, JSON.stringify(s));
});

test("the overshoot of the random trades on a walk: the losses past the stop, the R at the extreme never above the R at the stop", () => {
  const rows = N.walk(R.rng(13), 60000, start, 10000, 8, 0.01);
  const o = N.overshootOf(rows, 0.01, R.rng(8), 2000), r = N.rateOf(rows, 0.01, R.rng(8), 2000);
  assert.strictEqual(o.trades, r.trades, "the same draws as rateOf");
  assert.strictEqual(o.won, r.won);
  assert.strictEqual(o.losses, o.trades - o.won);
  assert.ok(o.overshootMedianR >= 0 && o.overshootP90R >= o.overshootMedianR, JSON.stringify(o));
  assert.ok(o.rPerTradeStopAtExtreme <= o.rPerTradeBuilderFill + 1e-12 && o.rPerTradeBuilderFill <= o.rPerTradeStopAtStop + 1e-12, JSON.stringify(o));
});

// rules.md 2026-10-31 22:00 point 5: the report names its own set and dates, never the learning set for every set
test("the random baseline's report names the set it was drawn on and its dates", () => {
  const E = require("../research/autopsy/09_concepts/02_common/events.js");
  const file = { coin: "BTC", quota: 0, draws: [], tally: R.newTally(), notInWindow: 0, candles5m: 0, tick: 0.1, streamSeed: 1, runtimeSec: 0 };
  for (const set of ["discovery", "confirmation"]) {
    const s = Object.assign(R.summarize([file]), { set });
    const md = R.markdown(s);
    assert.ok(md.includes(`of the ${set} set (${E.SETS[set][0]} to ${E.SETS[set][1]} UTC)`), md.split("\n")[4]);
    assert.ok(!md.includes("learning set"));
    assert.ok(md.includes(`/${set}/random.json`));
  }
});
