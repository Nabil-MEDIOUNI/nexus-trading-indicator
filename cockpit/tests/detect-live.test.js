// Live detection (D143, 10.9, tools/detect-live.js): on the trader's SOL 4 Oct fixture, the London setup is forming once the Asia
// high is touched and the change of character has not closed, an entry once it has, and closed with its result at the end;
// nothing read after `now`. Run: node --test cockpit/tests/detect-live.test.js
// the London setup left the detector in D165; its code stays behind the switch, tested here
process.env.NEXUS_LONDON_SETUP = "1";
const test = require("node:test");
const assert = require("node:assert");
const fs = require("fs");
const path = require("path");
const D = require("../tools/detect-live.js");
const H = require("../research/lib/harness.js");

const MIN = 60000;
const bars = (rows) => rows.map((r) => ({ time: r[0], open: r[1], high: r[2], low: r[3], close: r[4], volume: r[5] }));
const FIX = JSON.parse(fs.readFileSync(path.join(__dirname, "fixtures", "killzone-trades.json"), "utf8"));
const f = FIX.find((x) => x.coin === "SOL" && x.day === "2026-10-04");
const cut = (now) => {
  const keep = (b, ms) => b.filter((x) => x.time + ms <= now), b5 = keep(bars(f.b5), 5 * MIN);
  return { b5, b15: keep(H.aggregate(bars(f.b5), 15), 15 * MIN), b1h: keep(bars(f.b1h), 60 * MIN), htf: { "4h": keep(bars(f.h4), 240 * MIN), "1d": keep(bars(f.d1), 1440 * MIN), "1w": keep(bars(f.w1), 10080 * MIN) }, minutes: (a, z) => bars(f.m1.filter((r) => r[0] >= a && r[0] < Math.min(z, now))) };
};
const TOUCH = Date.parse("2026-10-04T07:25:00.000Z"), ORDER = Date.parse("2026-10-04T07:35:00.000Z"); // the trader's trade: the touch at 09:25 Berlin, the order at 09:35

test("forming once the Asia high is touched in London, before the change of character", () => {
  const now = TOUCH + 5 * MIN, out = D.scan("SOL", cut(now), now);
  const forming = out.filter((x) => x.live.state === "forming" && /^London Asia Sweep/.test(x.setup));
  assert.ok(forming.length >= 1, JSON.stringify(out.map((x) => [x.setup, x.live.state])));
  assert.strictEqual(forming[0].side, -1);
  assert.strictEqual(forming[0].entry, null);
  assert.ok(/waiting for the 5m change of character down/.test(forming[0].facts[0].text));
});

test("an entry once the change of character closed, nothing read past now, closed with its result at the end", () => {
  const now = ORDER + 5 * MIN, out = D.scan("SOL", cut(now), now);
  const mine = out.find((x) => /^London Asia Sweep, 5m CHoCH 0.5$/.test(x.setup));
  assert.ok(mine, JSON.stringify(out.map((x) => [x.setup, x.live.state])));
  assert.ok(["entry", "active"].includes(mine.live.state));
  assert.strictEqual(mine.result, undefined);
  assert.ok(Math.abs(mine.entry - 121.111167) / 121.111167 < 0.0003 && Math.abs(mine.stop - 121.27608) / 121.27608 < 0.0003);
  const end = f.to, done = D.scan("SOL", cut(end), end).find((x) => /^London Asia Sweep, 5m CHoCH 0.5$/.test(x.setup));
  assert.ok(done && done.live.state === "closed" && done.result && done.result.exit === "target", JSON.stringify(done && done.live));
});

test("every finding has an id, a coin, a window, a setup name in plain words and a live state", () => {
  const now = f.to, out = D.scan("SOL", cut(now), now);
  assert.ok(out.length >= 1);
  for (const x of out) {
    assert.ok(/^live\|SOL\|/.test(x.id) && x.kz && x.setup && ["forming", "entry", "active", "closed"].includes(x.live.state), JSON.stringify(x).slice(0, 200));
    assert.ok(!/;| - |–|—/.test(x.setup) && x.facts.every((q) => !/;| - |–|—/.test(q.text)), "plain words");
    if (x.live.state !== "forming") assert.ok(x.entry > 0 && x.stop > 0 && x.target > 0);
  }
});
