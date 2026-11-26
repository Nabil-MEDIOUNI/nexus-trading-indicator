// Paths, the pure part (tools/paths.js, UPDATE-1.md Chapter 16 Part 2): each figure worked by hand.
// Run: node --test cockpit/tests/paths.test.js
const test = require("node:test");
const assert = require("node:assert");
const P = require("../tools/paths.js");

const M = 60000;
// minutes from 100, each { t, o, h, l, c }
const rows = (list) => list.map(([h, l, c], i) => ({ t: i * M, o: i ? list[i - 1][2] : 100, h, l, c }));

test("a path is in yardsticks, flipped so his direction points up", () => {
  const r = rows([[101, 99.5, 100.5], [102, 100, 101.5]]);
  const long = P.pathOf(r, { t: 0, p0: 100, yard: 2, side: 1 });
  assert.deepStrictEqual(long.map((m) => [m.close, m.up, m.down]), [[0.25, 0.5, -0.25], [0.75, 1, 0]]);
  const short = P.pathOf(r, { t: 0, p0: 100, yard: 2, side: -1 });
  assert.deepStrictEqual(short.map((m) => [m.close, m.up, m.down]), [[-0.25, 0.25, -0.5], [-0.75, 0, -1]]);
  assert.strictEqual(P.pathOf(r, { t: 0, p0: 100, yard: 0 }), null, "a yardstick too small is unclean");
});

test("a path stops at its expiry", () => {
  const r = rows([[101, 99, 100], [101, 99, 100], [101, 99, 100]]);
  assert.strictEqual(P.pathOf(r, { t: 0, p0: 100, yard: 1, until: 2 * M }).length, 2);
});

test("the stop counts first inside one minute, and a path out of time is neither, never dropped", () => {
  const both = P.pathOf(rows([[103, 97, 100]]), { t: 0, p0: 100, yard: 1 });
  assert.deepStrictEqual(P.firstHit(both, 2, 2), { first: "stop", minutes: 1 });
  const target = P.pathOf(rows([[100.5, 99.5, 100], [102.5, 100, 102]]), { t: 0, p0: 100, yard: 1 });
  assert.deepStrictEqual(P.firstHit(target, 2, 1), { first: "target", minutes: 2 });
  const quiet = P.pathOf(rows([[100.5, 99.5, 100], [100.5, 99.5, 100]]), { t: 0, p0: 100, yard: 1 });
  assert.deepStrictEqual(P.firstHit(quiet, 2, 1), { first: "neither", minutes: 2 });
  const g = P.grid([both, target, quiet], [2], [1]);
  assert.deepStrictEqual(g, [{ target: 2, stop: 1, n: 3, target_first: 1, stop_first: 1, neither: 1, minutes: 2 }]);
});

test("the fan holds the middle half and 80 percent, and stops where fewer than 30 paths are left", () => {
  // 40 paths, path k closes at k/10 in minute 1, and 10 of them run a second minute
  const paths = Array.from({ length: 40 }, (_, k) => Array.from({ length: k < 10 ? 2 : 1 }, () => ({ close: k / 10 })));
  const f = P.fan(paths);
  assert.strictEqual(f.length, 1, "minute 2 has 10 paths: the fan stops");
  assert.strictEqual(f[0].n, 40);
  assert.strictEqual(f[0].p50, P.quantile(paths.map((p) => p[0].close), 0.5));
  assert.ok(f[0].p10 < f[0].p25 && f[0].p25 < f[0].p50 && f[0].p50 < f[0].p75 && f[0].p75 < f[0].p90);
});

test("the range of luck is built from days: twelve cases on one day are one day", () => {
  const herd = Array.from({ length: 12 }, () => ({ day: "2024-01-08", v: 1 }));
  const mean = (xs) => xs.reduce((a, x) => a + x.v, 0) / xs.length;
  const one = P.luck(herd, mean);
  assert.deepStrictEqual([one.days, one.cases, one.low, one.high], [1, 12, 1, 1]);
  const spread = Array.from({ length: 20 }, (_, k) => ({ day: `d${k}`, v: k % 2 }));
  const l = P.luck(spread, mean, { seed: 7 });
  assert.ok(l.low < 0.5 && l.high > 0.5 && l.days === 20, JSON.stringify(l));
  assert.deepStrictEqual(P.luck(spread, mean, { seed: 7 }), l, "the same seed, the same range");
});

// the year check: cases made by a seeded walk, 2 a day, 90 days a year. drift: the walk's pull a minute, per year
function yearsOf(drifts, seed = 5) {
  const r = P.rng(seed), out = [];
  drifts.forEach((drift, y) => {
    for (let d = 0; d < 90; d++) for (let k = 0; k < 2; k++) {
      let p0 = 100, last = 100;
      const minutes = [];
      for (let i = 0; i < 120; i++) {
        const z = (r() + r() + r() - 1.5) * 0.6; // about a tenth of a yardstick a minute
        const c = last + drift + z, h = Math.max(last, c) + 0.05, l = Math.min(last, c) - 0.05;
        minutes.push({ t: i * M, o: last, h, l, c });
        last = c;
      }
      out.push({ t: Date.UTC(2023 + y, 0, 1) + d * 86400000, day: `${2023 + y}-${d}`, year: 2023 + y, path: P.pathOf(minutes, { t: 0, p0, yard: 10 }) });
    }
  });
  return out;
}
const yearOf = (c) => c.year;

test("the year check: the same walk every year is confirmed", () => {
  const got = P.yearCheck(yearsOf([0, 0, 0]), { yearOf });
  assert.strictEqual(got.word, "confirmed", JSON.stringify(got.years));
  assert.strictEqual(got.years.length, 3);
  for (const y of got.years) assert.ok(y.bands.length === 3 && y.cells > 0, JSON.stringify(y));
});

test("the year check: a year that pulls the other way is unstable", () => {
  const got = P.yearCheck(yearsOf([0.02, 0.02, -0.04]), { yearOf });
  assert.strictEqual(got.word, "unstable", JSON.stringify(got.years));
  assert.ok(!got.years.find((y) => y.year === 2025).holds, "the year that changed is the one that fails");
});

test("the year check: one year, or years too small, is too few to say", () => {
  assert.strictEqual(P.yearCheck(yearsOf([0]), { yearOf }).word, "too few to say");
  const thin = yearsOf([0, 0]).filter((c, i) => c.year === 2023 || i % 20 === 0);
  assert.strictEqual(P.yearCheck(thin, { yearOf }).word, "too few to say", "a year of 9 cases does not count");
});
