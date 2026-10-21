// D172, the trader: "when I open a forming, I see two conditions, like if the candle closes above or beyond this 5 minutes, and it
// did ... But there's another line saying if the candle closes below 15 minutes. Why is there two conditions?". A forming row
// gives only the closes its family's variants wait on, each waiting variant with the conditions it reads at its turn, and a row
// that ends says which condition did not hold and what it was.
// Run: node --test cockpit/tests/detect-live-forming.test.js
const test = require("node:test");
const assert = require("node:assert");
const fs = require("fs");
const os = require("os");
const path = require("path");

// one family with one variant that confirms on the 15m only, and a condition that cannot hold on a reversal of the high (it sells)
const SETUPS = path.join(fs.mkdtempSync(path.join(os.tmpdir(), "nexus-forming-")), "setups.json");
fs.writeFileSync(SETUPS, JSON.stringify({ setups: [
  { key: "L9", base: "L", name: "London: Asia high reversal, buy, 15m entry, stop past the sweep, 1.5R", n: 130, win: 0.61, rule: { conf: 2, kind: 1, stopKind: "sweep", target: 1.5, pair: 0, conds: [{ feature: "side", op: "==", value: 1 }], words: ["buy"] } },
] }));
process.env.NEXUS_AUTOPSY_SETUPS = SETUPS;
const D = require("../tools/detect-live.js");
const H = require("../research/lib/harness.js");

const MIN = 60000, M5 = 5 * MIN;
const bars = (rows) => rows.map((r) => ({ time: r[0], open: r[1], high: r[2], low: r[3], close: r[4], volume: r[5] }));
const FIX = JSON.parse(fs.readFileSync(path.join(__dirname, "fixtures", "killzone-trades.json"), "utf8"));
const f = FIX.find((x) => x.coin === "SOL" && x.day === "2026-10-04");
const cut = (now) => {
  const keep = (b, ms) => b.filter((x) => x.time + ms <= now), b5 = keep(bars(f.b5), 5 * MIN);
  return { b5, b15: keep(H.aggregate(bars(f.b5), 15), 15 * MIN), b1h: keep(bars(f.b1h), 60 * MIN), htf: { "4h": keep(bars(f.h4), 240 * MIN), "1d": keep(bars(f.d1), 1440 * MIN), "1w": keep(bars(f.w1), 10080 * MIN) }, minutes: (a, z) => bars(f.m1.filter((r) => r[0] >= a && r[0] < Math.min(z, now))) };
};
// the detector every five minutes over the fixture's day, as the server runs it: every forming row it showed
const runs = [];
for (let now = f.from + 6 * 3600000; now <= f.to; now += M5) for (const x of D.scan("SOL", cut(now), now)) if (/autopsy-forming/.test(x.id)) runs.push({ now, x });

test("a family whose variants confirm on the 15m waits for a 15m close only: no 5m price", () => {
  const forming = runs.filter((r) => r.x.live.state === "forming");
  assert.ok(forming.length > 0, "the fixture's London takes the Asia high and forms");
  for (const { x } of forming) {
    assert.ok(!("need5" in x.plan), `no 5m close is waited on: ${JSON.stringify(x.plan)}`);
    assert.strictEqual(x.tf, "15m", "the row says the timeframe it waits on (it said 5m for every row)");
    assert.ok("need15" in x.plan && x.plan.level > 0, JSON.stringify(x.plan));
    assert.ok(/1 variant of this setup waits for the 15m turn, then its conditions are read$/.test(x.facts[0].text), x.facts[0].text);
    assert.ok(x.facts.some((y) => y.text === "L9, on the 15m, needs at its turn: buy"), JSON.stringify(x.facts));
  }
});

test("a forming row that ends says which condition did not hold and what it was", () => {
  const ended = runs.find((r) => r.x.live.state === "expired");
  assert.ok(ended, "the 15m turn closes inside the window");
  assert.strictEqual(ended.x.tf, "15m");
  assert.match(ended.x.live.why, /^The 15m turn down closed at \d\d:\d\d Berlin, but the conditions of this setup did not hold: no trade\. Not held: buy \(it was -1\)\.$/);
  assert.ok(!/[;\u2013\u2014]/.test(ended.x.live.why), "plain text (D105)");
});
