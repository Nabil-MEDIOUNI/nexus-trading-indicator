// Live detection of the autopsy program's setups (D145, D147, tools/detect-live.js section 4): the setups come from one file of
// definitions and are read by engine/autopsy-rules.js, the same module as the research; a base C rule fires on a 5m structure
// event, a base L rule on a level take with a turn; a row that fires while another trade of the coin is open carries the busy
// label and its fact, and is never hidden. Run: node --test cockpit/tests/detect-live-autopsy.test.js
const test = require("node:test");
const assert = require("node:assert");
const fs = require("fs");
const os = require("os");
const path = require("path");

// the setups file before the detector loads: two rules that cannot miss on the fixture's London (every bearish 5m event in
// London for base C, every London reversal at the Asia level with a 5m confirmation for base L)
const SETUPS = path.join(fs.mkdtempSync(path.join(os.tmpdir(), "nexus-autopsy-")), "setups.json");
fs.writeFileSync(SETUPS, JSON.stringify({ setups: [
  { key: "C1", base: "C", name: "London: 5m structure break, sell, in London, stop past the last 6 candles, 1.5R", n: 150, win: 0.62, rule: { stop: "B", target: 1.5, window: 2, conds: [{ feature: "side", op: "==", value: -1 }], words: ["sell"] } },
  { key: "L1", base: "L", name: "London: Asia high reversal, sell, 5m entry, stop past the sweep, 1.5R", n: 130, win: 0.61, rule: { conf: 1, kind: 1, stopKind: "sweep", target: 1.5, pair: 0, conds: [{ feature: "side", op: "==", value: -1 }], words: ["sell"] } },
] }));
process.env.NEXUS_AUTOPSY_SETUPS = SETUPS;
const D = require("../tools/detect-live.js");
const H = require("../research/lib/harness.js");

const MIN = 60000;
const C1 = /^live\|SOL\|autopsy\|C1\|/, L1 = /^live\|SOL\|autopsy\|L1\|/;
const bars = (rows) => rows.map((r) => ({ time: r[0], open: r[1], high: r[2], low: r[3], close: r[4], volume: r[5] }));
const FIX = JSON.parse(fs.readFileSync(path.join(__dirname, "fixtures", "killzone-trades.json"), "utf8"));
const f = FIX.find((x) => x.coin === "SOL" && x.day === "2026-10-04");
const cut = (now) => {
  const keep = (b, ms) => b.filter((x) => x.time + ms <= now), b5 = keep(bars(f.b5), 5 * MIN);
  return { b5, b15: keep(H.aggregate(bars(f.b5), 15), 15 * MIN), b1h: keep(bars(f.b1h), 60 * MIN), htf: { "4h": keep(bars(f.h4), 240 * MIN), "1d": keep(bars(f.d1), 1440 * MIN), "1w": keep(bars(f.w1), 10080 * MIN) }, minutes: (a, z) => bars(f.m1.filter((r) => r[0] >= a && r[0] < Math.min(z, now))) };
};

test("a base C setup fires on the 5m structure events of its window, with the position and the facts in plain words", () => {
  const now = f.to, out = D.scan("SOL", cut(now), now);
  const c = out.filter((x) => C1.test(x.id));
  assert.ok(c.length >= 1, JSON.stringify(out.map((x) => [x.id, x.setup]).slice(0, 10)));
  for (const x of c) {
    assert.strictEqual(x.kz, "London");
    assert.strictEqual(x.side, -1);
    assert.ok(x.entry > 0 && x.stop > x.entry && x.target < x.entry, "a sell: the stop above, the target below");
    assert.ok(Math.abs((x.entry - x.target) / (x.stop - x.entry) - 1.5) < 1e-6, "1.5R");
    assert.ok(/^London: the 5m (change of character|break of structure) down closed/.test(x.facts[0].text), x.facts[0].text);
    assert.ok(["active", "closed"].includes(x.live.state));
    assert.ok(!/;| - |–|—/.test(x.setup) && x.facts.every((q) => !/;| - |–|—/.test(q.text)), "plain words");
  }
});

test("a base L setup fires on the London reversal at the Asia high with its 5m confirmation, read by the second round's engine", () => {
  const now = f.to, out = D.scan("SOL", cut(now), now);
  const l = out.filter((x) => L1.test(x.id));
  assert.ok(l.length >= 1, JSON.stringify(out.map((x) => [x.id, x.setup]).slice(0, 10)));
  const x = l[0];
  assert.strictEqual(x.kz, "London");
  assert.strictEqual(x.tf, "5m");
  assert.ok(x.entry > 0 && x.stop > x.entry && x.target < x.entry);
  assert.ok(/^Price reached the high/.test(x.facts[0].text), x.facts[0].text);
  assert.ok(x.facts.some((q) => /5m (change of character|break of structure) down closed: entry at its close/.test(q.text)), JSON.stringify(x.facts));
});

test("a row that fires while another trade of the coin is open carries the busy label and is not hidden (D147)", () => {
  const now = f.to, out = D.scan("SOL", cut(now), now);
  const live = out.filter((x) => x.entry > 0 && x.live.state !== "closed").sort((a, b) => a.orderAt - b.orderAt);
  // the first open row has no label; a later one that fired while the first was open says so, with the comparison when both are backtested
  if (live.length >= 2) {
    assert.ok(!live[0].busy, "the first open trade is not busy");
    const later = live.find((x) => x.busy);
    assert.ok(later, "a later row carries the busy label");
    assert.strictEqual(later.busy.setup, live[0].setup);
    assert.ok(/^Another trade of this coin is open: .* Your call\.$/.test(later.facts[later.facts.length - 1].text), later.facts[later.facts.length - 1].text);
  }
  // nothing was dropped for being on a busy coin: every C1 event of London is a row
  const c = out.filter((x) => C1.test(x.id));
  const times = new Set(c.map((x) => x.orderAt));
  assert.strictEqual(times.size, c.length, "one row per event");
});

test("between the take and its turn, the forming row is named after the known family that waits on it (D154)", () => {
  const l = D.scan("SOL", cut(f.to), f.to).find((x) => L1.test(x.id));
  assert.ok(l && l.touchAt, "the fixture's London takes the Asia high");
  // the first closed 5m candle after the take, before the confirmation closed
  const now = l.touchAt - (l.touchAt % (5 * MIN)) + 5 * MIN;
  assert.ok(now < l.orderAt, "the fixture leaves a candle between the take and the turn");
  const out = D.scan("SOL", cut(now), now), forming = out.filter((x) => /autopsy-forming/.test(x.id));
  assert.strictEqual(forming.length, 1, JSON.stringify(out.map((x) => [x.id, x.setup])));
  assert.strictEqual(forming[0].setup, "London: Asia high reversal (forming)");
  assert.strictEqual(forming[0].side, -1, "a reversal of the high sells");
  assert.strictEqual(forming[0].live.state, "forming");
  assert.strictEqual(forming[0].tf, "5m", "its variant confirms on the 5m");
  assert.ok(/1 variant of this setup waits for the 5m turn/.test(forming[0].facts[0].text), forming[0].facts[0].text);
  // D172: each waiting variant with the conditions it reads at its turn
  assert.ok(forming[0].facts.some((x) => x.text === "L1, on the 5m, needs at its turn: sell"), JSON.stringify(forming[0].facts));
  // D167: what is known before the turn: the level taken and the close each timeframe waits for, never a position (the stop is
  // the furthest point price reaches until the turn closes); a reversal of the high sells, so it waits for a close below.
  // D172: only the closes its variants wait for: L1 confirms on the 5m, so no 15m price (the trader saw both and waited on the wrong one)
  // D173, the trader: "none of them is showing the position drawn": the position its variant would trade if the turn closed at
  // its trigger now, by the variant's own rules (L1: the stop past the sweep, 1.5R), said as expected
  const pl = forming[0].plan;
  assert.deepStrictEqual(Object.keys(pl).sort(), ["entry", "expected", "key", "level", "need5", "need5At", "stop", "target"], JSON.stringify(pl));
  // D181: the trigger's line starts on the candle that made its swing point, at or before the turn it waits for
  assert.ok(pl.need5At > 0 && pl.need5At < now, "the candle of the swing point, a closed one");
  assert.ok(pl.level > 0 && pl.need5 < pl.level, "a sell waits for a close below the high it took");
  assert.strictEqual(pl.entry, pl.need5, "the entry is the close that triggers it");
  assert.ok(pl.stop > pl.level && pl.target < pl.entry, "a sell: the stop past the sweep above, the target below");
  assert.ok(Math.abs((pl.entry - pl.target) / (pl.stop - pl.entry) - 1.5) < 1e-9, "1.5R");
  assert.strictEqual(pl.key, "L1");
});
