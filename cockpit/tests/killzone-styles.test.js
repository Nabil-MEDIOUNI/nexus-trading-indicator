// The zone-free killzone styles: sweep, broken level retest, break and continue, breakout.
// Data is a seeded random walk rebuilt into 5m, 15m, 1H, 4H and Daily candles. The gate and the fee cap are off so enough setups exist,
// the rules that define each style (what triggers it, where the stop and target go) are checked on every setup it produces.

const test = require("node:test");
const assert = require("node:assert");
const S = require("../engine/detector.js");
const E = require("../engine/market.js");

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
// The mechanics are checked with the plain rules: every grade, no filter, a 1.5R target (the live defaults filter far more).
const OPEN = { gateMode: "none", breakGate: "none", maxFeeR: 0, minRR: 1.0, minRiskPct: 0.0005, fixedRR: 1.5, onlyWhen: [], skipWhen: [] };
const ungated = (st) => Object.assign({}, st, st.kind === "break" ? { gate: "none" } : {});
const c = S.prepare(data, OPEN);
const byStyle = {};
for (const st of S.STYLES_ALL) byStyle[st.id] = S.scan(c, [ungated(st)]).setups;
const KZ = new Set(["London", "NYAM", "NYPM"]);
const TOL = 0.0005;
const levelOf = (s) => (s.dir === 1 ? s.zone.lo : s.zone.hi);

test("the default style is the killzone system; the sweep, the level retest and the break styles stay for research", () => {
  assert.deepStrictEqual(S.STYLES.map((s) => s.id), ["killzone-system"], "the killzone system only since engine 2026-09-25-a");
  assert.deepStrictEqual(S.STYLES_EXTRA.map((s) => s.id), ["killzone-sweep", "killzone-level-retest", "killzone-break-continuation", "killzone-breakout"]);
  assert.strictEqual(S.ENGINE_VERSION, "2026-09-25-a");
  assert.strictEqual(S.DEFAULTS.holdMode, "until-hit"); // a trade runs until its stop or target, like the live app
});

for (const st of S.STYLES_ALL.filter((x) => x.kind !== "system")) { // the system has its own stops and targets (killzone-groups.test.js)
  test(`${st.id}: shape, killzone, fixed 1.5R target, one trade per killzone and direction`, () => {
    const list = byStyle[st.id];
    assert.ok(list.length >= 10, "needs enough setups to mean something, got " + list.length);
    assert.ok(list.some((s) => s.dir === 1) && list.some((s) => s.dir === -1), "every setup works both ways: longs and shorts");
    const seen = new Set();
    for (const s of list) {
      assert.strictEqual(s.styleId, st.id);
      assert.ok(["A", "A+"].includes(s.grade));
      assert.ok(KZ.has(E.sessionOf(s.entryTime)) && s.sess === E.sessionOf(s.entryTime), "the trigger candle closes inside a tradable killzone");
      assert.ok((s.entry - s.stop) * s.dir > 0, "the stop is on the losing side");
      assert.ok(Math.abs(s.entry - s.stop) / s.entry >= 0.0005);
      assert.ok(Math.abs(s.rewardR - (1.5 + s.feeR)) < 1e-9 && (s.target - s.entry) * s.dir > 0, "fixed target: 1.5R after the fee");
      assert.strictEqual(s.zone.kind, st.kind === "sweep" ? "sweep" : st.kind === "poi" ? "poi" : "level");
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
  const gated = S.scan(S.prepare(data, { ...OPEN, breakGate: "ema15start+h1sw" }), [S.STYLES_ALL.find((x) => x.id === "killzone-break-continuation")]).setups;
  assert.ok(gated.length > 0 && gated.length < byStyle["killzone-break-continuation"].length, "the gate removes some setups");
  for (const s of gated) { assert.strictEqual(s.factsStart.ema15, s.dir); assert.strictEqual(s.facts.h1Sw, s.dir); }
  const breakout = S.scan(S.prepare(data, OPEN), [S.STYLES_ALL.find((x) => x.id === "killzone-breakout")]).setups;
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

// Structural stops (option structStop, research candidates for the self-improving loop): the stop never sits closer than the
// default one, never farther than maxStopR times the default risk, and the default setting changes nothing.
test("structural stops: at or beyond the default stop, within maxStopR, and the default is unchanged", () => {
  const keyOf = (s) => s.key;
  for (const style of [S.STYLES_ALL[0], S.STYLES_ALL[1]]) {
    const base = S.scan(S.prepare(data, OPEN), [ungated(style)]).setups;
    const same = S.scan(S.prepare(data, Object.assign({}, OPEN, { structStop: "extreme" })), [ungated(style)]).setups;
    assert.deepStrictEqual(same.map((s) => [s.key, s.stop]), base.map((s) => [s.key, s.stop]));
    const byKey = new Map(base.map((s) => [keyOf(s), s]));
    for (const mode of ["swing15", "swing1h", "session"]) {
      const list = S.scan(S.prepare(data, Object.assign({}, OPEN, { structStop: mode, maxStopR: 2 })), [ungated(style)]).setups;
      assert.ok(list.length > 0, `${style.id} ${mode} finds setups`);
      let moved = 0;
      for (const s of list) {
        const b = byKey.get(keyOf(s));
        if (!b) continue;
        const r0 = Math.abs(b.entry - b.stop), r1 = Math.abs(s.entry - s.stop);
        assert.ok((b.stop - s.stop) * s.dir >= -1e-12, `${style.id} ${mode}: the stop is never closer than the default`);
        assert.ok(r1 <= 2 * r0 * (1 + 1e-9) + b.entry * 0.001, `${style.id} ${mode}: at most maxStopR times the default risk`);
        if (r1 > r0 * 1.001) moved++;
      }
      assert.ok(moved > 0, `${style.id} ${mode} moves at least one stop`);
    }
  }
});

test("the live defaults since engine 2026-09-24-d: only A+ with the trigger closing RSI across 50 and a stronger move back, skip a 4H internal structure against or a mixed 4H trend, 2.5R", () => {
  assert.deepStrictEqual(S.DEFAULTS.onlyWhen, ["grade-A+&rsi-cross50&volume-back-stronger"]);
  assert.deepStrictEqual(S.DEFAULTS.skipWhen, ["h4int-against", "trend4h-mixed"]);
  assert.strictEqual(S.DEFAULTS.fixedRR, 2.5);
  // the random walk has the same volume on every candle, so the 15m volume is varied here for the volume rule
  const varied = Object.assign({}, data, { m15: data.m15.map((b, i) => Object.assign({}, b, { volume: 1 + ((i * 37) % 11) })) });
  const live = S.scan(S.prepare(varied, { gateMode: "none", breakGate: "none", maxFeeR: 0, minRR: 1.0, minRiskPct: 0.0005 }), [S.STYLE_SWEEP].map(ungated)).setups;
  assert.ok(live.length > 0);
  for (const s of live) {
    assert.strictEqual(s.grade, "A+");
    assert.ok((s.facts.rsi - 50) * s.dir > 0 && (s.facts.rsiPrev - 50) * s.dir <= 0, "the trigger closes RSI across 50");
    assert.ok((s.dir === 1 ? s.facts.volBackLong : s.facts.volBackShort) > 1, "more volume on the move back");
    assert.ok(s.facts.h4Int !== -s.dir, "4H internal structure not against");
    assert.ok(Math.abs(s.rewardR - (2.5 + s.feeR)) < 1e-9);
  }
});

test("skipWhen skips setups by their market condition at the trigger", () => {
  const all = S.scan(S.prepare(data, OPEN), [S.STYLE_SWEEP].map(ungated)).setups;
  const onlyAPlus = S.scan(S.prepare(data, { ...OPEN, skipWhen: ["grade-A"] }), [S.STYLE_SWEEP].map(ungated)).setups;
  assert.ok(all.some((s) => s.grade === "A") && onlyAPlus.length > 0, "the fixture has both grades");
  assert.ok(onlyAPlus.every((s) => s.grade === "A+"));
  const noAgainst = S.scan(S.prepare(data, { ...OPEN, skipWhen: ["h4int-against"] }), [S.STYLE_SWEEP].map(ungated)).setups;
  assert.ok(noAgainst.every((s) => s.facts.h4Int !== -s.dir));
  assert.ok(noAgainst.length < all.length);
});

test("the volatility rank works with the 720 1H candles Kraken sends (it was always empty live before 2026-09-24)", () => {
  const live = Object.assign({}, data, { h1: data.h1.slice(-720) });
  const setups = S.scan(S.prepare(live, OPEN), [S.STYLE_SWEEP].map(ungated)).setups.filter((s) => s.time >= live.h1[400].time);
  assert.ok(setups.length > 0);
  assert.ok(setups.every((s) => Number.isFinite(s.facts.volRank)));
});

test("retracement entries: a limit order fills only when price comes back, a take profit first cancels it, and every trade is still a sweep", () => {
  const list = S.scan(S.prepare(data, { ...OPEN, entryMode: "level" }), [S.STYLE_SWEEP]).setups;
  const filled = list.filter((s) => s.outcome === "win" || s.outcome === "loss"), unfilled = list.filter((s) => s.outcome === "unfilled");
  assert.ok(filled.length > 0 && unfilled.length > 0, "some fill, some do not");
  for (const s of filled) {
    if (s.entryMode === "close") continue;
    const bars = data[s.execTf], k = bars.findIndex((b) => b.time === s.fillTime);
    assert.ok(k > 0 && (s.dir === 1 ? bars[k].low <= s.entry : bars[k].high >= s.entry), "filled on a candle that reached the entry");
    assert.ok(s.fillTime > s.time && s.fillTime < s.fillBy, "after the confirmation, before the killzone ended");
  }
  for (const s of unfilled) { assert.ok(["target-first", "expired"].includes(s.unfilled)); assert.strictEqual(s.rMultiple, 0); }
});

test("approved settings: the trader's approval changes the options and the live setups, and can be cleared", () => {
  try {
    S.applyApproved({ options: { skipWhen: ["grade-A"] }, styles: ["killzone-sweep", "continuation"] });
    assert.deepStrictEqual(S.liveStyles().map((s) => s.id), ["killzone-sweep", "continuation"]);
    assert.deepStrictEqual(S.prepare(data, { gateMode: "none" }).o.skipWhen, ["grade-A"]);
    assert.deepStrictEqual(S.prepare(data, { ...OPEN, skipWhen: [] }).o.skipWhen, [], "options passed in still win");
  } finally { S.applyApproved(null); }
  assert.deepStrictEqual(S.liveStyles().map((s) => s.id), S.STYLES.map((s) => s.id));
  assert.deepStrictEqual(S.prepare(data, {}).o.skipWhen, S.DEFAULTS.skipWhen);
});
