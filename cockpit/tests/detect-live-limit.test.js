// D173 (19.7a), the trader: "forming a setup ... gives me the opportunity ... to draw the position, put a limit order, and wait for the
// price to hit that entry ... It has to be certain ... not redrawing every time now and then". A setup with the limit entry at the
// middle of the turn, run through the live detector every 5 minutes on a saved day: at the turn's close the order stands with its
// entry, stop and target, which never change after; it waits for the fill (a wick reaches the entry), then runs to its stop or
// target; an order that never fills ends and says why.
// Run: node --test cockpit/tests/detect-live-limit.test.js
const test = require("node:test");
const assert = require("node:assert");
const fs = require("fs");
const os = require("os");
const path = require("path");

const SETUPS = path.join(fs.mkdtempSync(path.join(os.tmpdir(), "nexus-limit-")), "setups.json");
fs.writeFileSync(SETUPS, JSON.stringify({ setups: [
  { key: "L7", base: "L", name: "London: Asia high reversal, sell, 5m limit entry, stop past the sweep, 1.5R", n: 130, win: 0.61, rule: { conf: 1, kind: 1, stopKind: "sweep", target: 1.5, pair: 0, entry: "mid", conds: [{ feature: "side", op: "==", value: -1 }], words: ["sell"] } },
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
const life = [];
for (let now = f.from + 6 * 3600000; now <= f.to; now += M5) for (const x of D.scan("SOL", cut(now), now)) if (/^live\|SOL\|autopsy\|L7\|/.test(x.id)) life.push({ now, x });

const byId = new Map();
for (const r of life) (byId.get(r.x.id) || byId.set(r.x.id, []).get(r.x.id)).push(r);

test("the limit order stands from the turn's close with its position, never redrawn after", () => {
  assert.ok(byId.size >= 1 && life.length > byId.size, "the fixture's London reversals confirm on the 5m and the detector sees each order over several runs");
  for (const runs of byId.values()) {
    const first = runs[0].x;
    assert.ok(first.entry > 0 && first.stop > first.entry && first.target < first.entry, "a sell: the stop above, the target below");
    assert.ok(first.facts.some((y) => /a limit order at [\d.]+ \(the middle of the turn\)/.test(y.text)), JSON.stringify(first.facts));
    for (const { x } of runs) assert.deepStrictEqual([x.entry, x.stop, x.target], [first.entry, first.stop, first.target], "the same position every run");
  }
});

test("it waits for the fill, and once filled or ended it never goes back to waiting", () => {
  const order = ["entry", "active", "closed"];
  for (const runs of byId.values()) {
  let k = -1;
  for (const { x } of runs) {
    const st = x.live.state;
    if (st === "expired") { assert.match(x.live.why, /^The limit order at [\d.]+ was not filled: (price reached the target first|the window ended)\. No trade$/); assert.strictEqual(x.result, undefined, "no result for an order not filled"); k = 99; continue; }
    assert.ok(k !== 99, "an order that ended unfilled does not come back");
    const i = order.indexOf(st);
    assert.ok(i >= k, `${st} after ${order[k]}`);
    k = i;
    if (st === "entry") assert.strictEqual(x.result, undefined, "waiting: no result yet");
  }
  }
  const seen = [...byId.values()].map((runs) => runs.map((r) => r.x.live.state).join(">"));
  console.log("the orders' lives:", seen.map((x) => [...new Set(x.split(">"))].join(" then ")).join(" | "));
});
