// The zone-free killzone styles: sweep, broken level retest, break and continue, breakout.
// Data is a seeded random walk rebuilt into 5m, 15m, 1H, 4H and Daily candles. The gate and the fee cap are off so enough setups exist,
// the rules that define each style (what triggers it, where the stop and target go) are checked on every setup it produces.

const test = require("node:test");
const assert = require("node:assert");
const S = require("../setups.js");
const E = require("../engine.js");

function rng(seed) { let s = seed >>> 0; return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296); }
function makeData(days, seed) {
  const r = rng(seed), start = Date.UTC(2026, 0, 1), n = days * 288;
  const m5 = []; let p = 100, vol = 0.0015, drift = 0;
  for (let i = 0; i < n; i++) {
    if (i % 400 === 0) { vol = 0.0008 + r() * 0.002; drift = (r() - 0.5) * 0.0008; }
    const ret = drift + (r() + r() + r() - 1.5) * vol * 2;
    const o = p, c = p * (1 + ret);
    m5.push({ time: start + i * 300000, open: o, high: Math.max(o, c) * (1 + r() * vol), low: Math.min(o, c) * (1 - r() * vol), close: c, volume: 1 });
    p = c;
  }
  const agg = (k) => { const out = []; for (let i = 0; i + k <= m5.length; i += k) { const g = m5.slice(i, i + k); out.push({ time: g[0].time, open: g[0].open, high: Math.max(...g.map((b) => b.high)), low: Math.min(...g.map((b) => b.low)), close: g[k - 1].close, volume: k }); } return out; };
  return { m5, m15: agg(3), h1: agg(12), h4: agg(48), d: agg(288) };
}

const data = makeData(70, 7);
const OPEN = { gateMode: "none", breakGate: "none", maxFeeR: 0, minRR: 1.0, minRiskPct: 0.0005 };
const ungated = (st) => Object.assign({}, st, st.kind === "break" ? { gate: "none" } : {});
const c = S.prepare(data, OPEN);
const byStyle = {};
for (const st of S.STYLES_ALL) byStyle[st.id] = S.scan(c, [ungated(st)]).setups;
const KZ = new Set(["London", "NYAM", "NYPM"]);
const TOL = 0.0005;
const levelOf = (s) => (s.dir === 1 ? s.zone.lo : s.zone.hi);

test("the default styles are the sweep and the level retest, the other two stay available", () => {
  assert.deepStrictEqual(S.STYLES.map((s) => s.id), ["killzone-sweep", "killzone-level-retest"]);
  assert.deepStrictEqual(S.STYLES_EXTRA.map((s) => s.id), ["killzone-break-continuation", "killzone-breakout"]);
  assert.strictEqual(S.ENGINE_VERSION, "2026-09-20-a");
});

for (const st of S.STYLES_ALL) {
  test(`${st.id}: shape, killzone, fixed 1.5R target, one trade per killzone and direction`, () => {
    const list = byStyle[st.id];
    assert.ok(list.length >= 10, "needs enough setups to mean something, got " + list.length);
    const seen = new Set();
    for (const s of list) {
      assert.strictEqual(s.styleId, st.id);
      assert.ok(["A", "A+"].includes(s.grade));
      assert.ok(KZ.has(E.sessionOf(s.entryTime)) && s.sess === E.sessionOf(s.entryTime), "the trigger candle closes inside a tradable killzone");
      assert.ok((s.entry - s.stop) * s.dir > 0, "the stop is on the losing side");
      assert.ok(Math.abs(s.entry - s.stop) / s.entry >= 0.0005);
      assert.ok(Math.abs(s.rewardR - 1.5) < 1e-9 && (s.target - s.entry) * s.dir > 0, "fixed 1.5R target");
      assert.strictEqual(s.zone.kind, st.kind === "sweep" ? "sweep" : "level");
      assert.ok(s.zone.lo <= s.zone.hi && s.zone.formedTime <= s.entryTime);
      assert.ok(s.groupKey && s.zoneKey && Array.isArray(s.confluences) && s.facts && "legStart" in s);
      const k = s.groupKey + "|" + s.dir;
      assert.ok(!seen.has(k), "one trade per killzone and direction: " + k);
      seen.add(k);
    }
  });
}

test("broken level retest: the trigger closes beyond the broken level and a wick came back to it first", () => {
  for (const s of byStyle["killzone-level-retest"]) {
    const level = levelOf(s);
    assert.ok((s.entry - level) * s.dir > 0, "entry candle closed beyond the previous killzone extreme");
    const bars = c.data[s.execTf];
    const touched = bars.some((b) => b.time > s.zone.formedTime && b.time <= s.entryTime && (s.dir === 1 ? b.low <= level * (1 + TOL) && b.close >= level * (1 - TOL) : b.high >= level * (1 - TOL) && b.close <= level * (1 + TOL)));
    assert.ok(touched, "a candle after the break came back to the level and held");
    assert.ok((s.legStart - s.entry) * s.dir < 0, "the retest extreme is on the losing side of the entry");
    assert.ok(Math.abs(s.stop - s.legStart * (1 - s.dir * 0.0005)) < 1e-9 * s.entry, "stop sits the buffer beyond the retest wick");
  }
});

test("break and continue: the confirmation comes after the first breaking candle, stop beyond the pullback", () => {
  for (const s of byStyle["killzone-break-continuation"]) {
    assert.ok((s.entry - levelOf(s)) * s.dir > 0);
    assert.ok(s.zone.formedTime < s.entryTime, "at least one candle after the first breaking candle");
    assert.ok(Math.abs(s.stop - s.legStart * (1 - s.dir * 0.0005)) < 1e-9 * s.entry, "stop sits the buffer beyond the pullback extreme");
  }
});

test("breakout: the trigger is the first 15m close beyond the level, stop just beyond the level", () => {
  for (const s of byStyle["killzone-breakout"]) {
    const level = levelOf(s);
    assert.strictEqual(s.execTf, "m15");
    assert.ok((s.entry - level) * s.dir > 0);
    assert.ok(Math.abs(s.stop - level * (1 - s.dir * 0.0005)) < 1e-9 * s.entry, "stop is the buffer beyond the level on the other side");
    const g = c.groups.find((x) => x.key === s.groupKey);
    for (const b of g.bars) { if (b.time >= s.entryTime) break; assert.ok((b.close - level) * s.dir <= 0, "no earlier 15m close beyond the level in this killzone"); }
  }
});

test("the break styles gate on the 15m EMA at the killzone start and the 1H swing (Nexus features)", () => {
  const gated = S.scan(S.prepare(data, { ...OPEN, breakGate: "ema15start+h1sw" }), [S.STYLES_EXTRA[0]]).setups;
  assert.ok(gated.length > 0 && gated.length < byStyle["killzone-break-continuation"].length, "the gate removes some setups");
  for (const s of gated) { assert.strictEqual(s.factsStart.ema15, s.dir); assert.strictEqual(s.facts.h1Sw, s.dir); }
  const breakout = S.scan(S.prepare(data, OPEN), [S.STYLES_EXTRA[1]]).setups;
  for (const s of breakout) { assert.strictEqual(s.factsStart.ema15, s.dir); assert.strictEqual(s.facts.h1Sw, s.dir); assert.strictEqual(s.facts.int15, s.dir); }
});

test("break styles grade A+ only when the Daily, 4H and 1H swing all agree", () => {
  for (const s of byStyle["killzone-level-retest"].concat(byStyle["killzone-break-continuation"])) {
    const aligned = s.facts.dSw === s.dir && s.facts.h4Sw === s.dir && s.facts.h1Sw === s.dir;
    assert.strictEqual(s.grade, aligned ? "A+" : "A");
  }
});

test("priority: two styles in the same killzone, coin and direction keep the one listed first", () => {
  const pairs = [[S.STYLES_ALL[0], S.STYLES_ALL[1]], [S.STYLES_ALL[1], S.STYLES_ALL[2]], [S.STYLES_ALL[2], S.STYLES_ALL[3]], [S.STYLES_ALL[0], S.STYLES_ALL[3]]];
  let checked = 0;
  for (const [a, b] of pairs) {
    const ka = new Set(byStyle[a.id].map((s) => s.groupKey + "|" + s.dir)), overlap = byStyle[b.id].filter((s) => ka.has(s.groupKey + "|" + s.dir)).map((s) => s.groupKey + "|" + s.dir);
    if (!overlap.length) continue;
    for (const [first, second] of [[a, b], [b, a]]) {
      const got = S.scan(c, [ungated(first), ungated(second)]).setups;
      const keys = new Map();
      for (const s of got) { const k = s.groupKey + "|" + s.dir; assert.ok(!keys.has(k) || keys.get(k) === s.styleId, "never two styles in one killzone and direction"); keys.set(k, s.styleId); }
      for (const k of overlap) assert.strictEqual(keys.get(k), first.id, "the first listed style wins the overlap " + k);
    }
    checked++;
  }
  assert.ok(checked >= 1, "the data must contain at least one overlapping pair");
});

test("pending break items for the live view use kind level and the same zone key as the setup", () => {
  const snap = S.snapshotNow(S.prepare(data, { ...OPEN }), [ungated(S.STYLES_ALL[1])]);
  for (const p of snap.pending) {
    assert.strictEqual(p.zone.kind, "level");
    assert.ok(p.zoneKey.startsWith("killzone-level-retest|") && p.waitingFor);
  }
});
