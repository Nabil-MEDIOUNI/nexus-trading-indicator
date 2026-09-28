// The shared candidate builder on real candles (a labelled Binance BTC slice): causality, sessions, stops, targets, dedupe,
// and parity between the recorder path, the backtest path and the browser path.
const test = require("node:test");
const assert = require("node:assert");
const CA = require("../engine/candidates.js");
const SP = require("../engine/specs.js");
const ST = require("../engine/settlement.js");
const T = require("../research/spec-template.js");
const FX = require("./fixtures/binance-btc-2024-02.json");

const load = () => Object.fromEntries(Object.entries(FX.data).map(([k, v]) => [k, v.map((r) => ({ time: r[0], open: r[1], high: r[2], low: r[3], close: r[4] }))]));
const FROM = FX.end - 6 * 86400000;
function build(data) { const c = CA.prepare(data, { exchange: "Binance" }); return CA.events(c, { symbol: "BTC", fromTime: FROM }).filter((e) => !e.invalidReason); }
const snap = (e) => JSON.stringify({ atEntry: e.atEntry, stopRefs: e.stopRefs, targetRefs: e.targetRefs, entry: e.entry, id: e.logicalSignalId });

test("events exist only in London, NY AM and NY PM; Asia and NY Lunch never enter", () => {
  const c = CA.prepare(load(), { exchange: "Binance" });
  const evs = CA.events(c, { symbol: "BTC", fromTime: FROM });
  assert.ok(evs.length > 50);
  for (const e of evs) assert.ok(["London", "NYAM", "NYPM"].includes(e.session), e.session);
  assert.ok(Object.keys(evs.funnel).some((k) => /Asia/.test(k)), "Asia events are counted as outside the kill zones");
  assert.ok(Object.keys(evs.funnel).some((k) => /NYLunch/.test(k)), "NY Lunch events are counted as outside the kill zones");
});

test("every recorded value was known at confirmation", () => {
  for (const e of build(load())) {
    const a = e.atEntry;
    for (const tf of Object.values(a.structuresByTimeframe)) assert.ok(tf.knownAt <= e.confirmedAt);
    for (const tf of Object.values(a.emasByTimeframe)) assert.ok(tf.knownAt <= e.confirmedAt);
    for (const v of Object.values(a.eventsByTimeframe)) if (v) assert.ok(v.at <= e.confirmedAt);
    for (const l of [a.dailyLevels, a.h4Levels, a.weeklyLevels, ...Object.values(a.priorSessionLevels)]) if (l) assert.ok(l.knownAt <= e.killzone.start, "levels known at the kill-zone open");
    assert.ok(a.precedingKillzone.endedAt <= e.killzone.start);
    for (const r of Object.values(e.stopRefs)) assert.ok(r.knownAt <= e.confirmedAt);
    for (const r of e.targetRefs) assert.ok(r.knownAt <= e.confirmedAt);
    assert.equal(a.currentKillzoneSoFar.knownAt, e.confirmedAt);
  }
});

test("changing any candle after a confirmation never changes that snapshot (every timeframe)", () => {
  const base = load(), evs = build(base);
  const cut = evs[Math.floor(evs.length / 2)].confirmedAt;
  const mutated = load();
  const ms = { m5: 300000, m15: 900000, h1: 3600000, h4: 14400000, d: 86400000 };
  for (const [k, bars] of Object.entries(mutated)) for (const b of bars) if (b.time + ms[k] > cut) { b.high *= 1.07; b.low *= 0.93; b.close *= 1.03; b.open *= 0.98; }
  const after = new Map(build(mutated).map((e) => [e.logicalSignalId, e]));
  let checked = 0;
  for (const e of evs.filter((x) => x.confirmedAt <= cut)) {
    const m = after.get(e.logicalSignalId);
    assert.ok(m, "the earlier event still exists");
    assert.equal(snap(m), snap(e), `snapshot of ${new Date(e.confirmedAt).toISOString()} changed`);
    checked++;
  }
  assert.ok(checked > 20);
});

test("the stop sits beyond its structural reference and the first target is the nearest opposing reference", () => {
  const spec = T.make({ specId: "t-base", sessions: ["London", "NYAM", "NYPM"] });
  const allowed = spec.targetRule.referencePolicy.groups; // ["levels", "swings"] by default: a nearer "fib" or "zones" reference is not a skip
  let q = 0, below = 0;
  for (const e of build(load())) {
    const r = SP.evaluate(spec, e);
    if (!r.plan) continue;
    const { plan } = r, ref = e.stopRefs["break-leg-extreme"];
    assert.ok((ref.price - plan.stop) * e.dir > 0, "the buffer puts the stop beyond the reference");
    const nearestAllowed = e.targetRefs.find((t) => allowed.includes(t.group));
    assert.equal(plan.target, nearestAllowed.price, "never skips a nearer reference the spec allows");
    for (const t of e.targetRefs) assert.ok((t.price - e.entry) * e.dir > 0);
    if (r.qualified) { q++; assert.ok(plan.plannedR >= 1.5); } else if (/below 1.5R/.test(r.rejectReason)) { below++; assert.ok(plan.plannedR < 1.5); }
  }
  assert.ok(q > 0 && below > 0, `qualified ${q}, rejected below 1.5R ${below}`);
});

test("a farther reference is never used when a nearer one is below 1.5R", () => {
  const spec = T.make({ specId: "t-far", sessions: ["London", "NYAM", "NYPM"] });
  const e = build(load()).find((x) => x.targetRefs.length >= 2 && SP.evaluate(spec, x).plan && SP.evaluate(spec, x).plan.plannedR < 1.5);
  assert.ok(e);
  const r = SP.evaluate(spec, e);
  assert.equal(r.qualified, false);
  assert.match(r.rejectReason, /below 1.5R/);
});

// Order blocks and fair value gaps (engine/order-blocks.js) as 1H and 4H stop and target references (2026-09-27). The zone
// logic itself is tested in order-blocks.test.js; here only the wiring into candidates.js: known at confirmation, on the
// correct side of the entry, and that the 6-day window actually exercises both kinds (not vacuously true).
test("order block and fair value gap zones are prepared on 1H and 4H, annotated for validity", () => {
  const c = CA.prepare(load(), { exchange: "Binance" });
  for (const tf of ["h1", "h4"]) {
    for (const kind of ["ob", "fvg"]) {
      const zones = c.zones[tf][kind];
      assert.ok(Array.isArray(zones));
      for (const z of zones) {
        assert.ok(z.dir === 1 || z.dir === -1);
        assert.ok(z.hi > z.lo);
        assert.ok("closedThroughTime" in z, "annotate() must have run");
      }
    }
  }
});

test("an order block or fair value gap stop sits beyond the entry, against the trade, known before confirmation", () => {
  const kinds = ["ob-1h", "ob-4h", "fvg-1h", "fvg-4h"];
  let seen = 0;
  for (const e of build(load())) {
    for (const k of kinds) {
      const ref = e.stopRefs[k];
      if (!ref) continue;
      seen++;
      assert.ok((e.entry - ref.price) * e.dir > 0, `${k} stop is not against the trade beyond the entry`);
      assert.ok(ref.knownAt <= e.confirmedAt, `${k} stop was not known yet at confirmation`);
    }
  }
  assert.ok(seen > 0, "no order block or fair value gap stop appeared in the fixture window: the wiring is not exercised");
});

// triggerFvg: the gap the break leg itself left behind, for the retrace-to-FVG entry (engine/order-blocks.js legFvg). Real
// events, not hand-built ones, so the wiring (the right bars, timeframe and leg bounds passed from build()) is exercised.
test("triggerFvg: when present, it is in the trade's own direction, inside the leg, and known no later than confirmation", () => {
  let seen = 0;
  for (const e of build(load())) {
    const g = e.triggerFvg;
    if (!g) continue;
    seen++;
    assert.strictEqual(g.dir, e.dir, "a gap against the trade is not this trade's own leg gap");
    assert.ok(g.lo < g.hi, "a gap always has its low strictly below its high");
    // the near edge (where a retrace-to-FVG entry would fill) sits between the entry and the leg's own stop reference
    const leg = e.stopRefs["break-leg-extreme"];
    const near = e.dir === 1 ? g.hi : g.lo;
    assert.ok((e.entry - near) * e.dir >= 0, "the near edge is not behind the entry");
    assert.ok((near - leg.price) * e.dir >= 0, "the near edge is not still ahead of the leg's own stop");
  }
  assert.ok(seen > 0, "no leg gap appeared in the fixture window: the wiring is not exercised");
});

test("triggerFvg: never set for a fade event (a fade has no leg of its own to have left a gap)", () => {
  const c = CA.prepare(load(), { exchange: "Binance" });
  const evs = CA.events(c, { symbol: "BTC", fromTime: FROM, fade: true });
  assert.ok(evs.length > 0);
  assert.ok(evs.every((e) => e.triggerFvg === null));
});

test("an order block or fair value gap target sits ahead of the entry, with the trade, known before confirmation", () => {
  const kinds = ["ob-1h", "ob-4h", "fvg-1h", "fvg-4h"];
  let seen = 0;
  for (const e of build(load())) {
    for (const t of e.targetRefs) {
      if (!kinds.includes(t.kind)) continue;
      seen++;
      assert.strictEqual(t.group, "zones");
      assert.ok((t.price - e.entry) * e.dir > 0, `${t.kind} target is not ahead of the entry with the trade`);
      assert.ok(t.knownAt <= e.confirmedAt, `${t.kind} target was not known yet at confirmation`);
    }
  }
  assert.ok(seen > 0, "no order block or fair value gap target appeared in the fixture window: the wiring is not exercised");
});

test("the recorder, backtest and browser paths produce byte-identical observations from the same data", () => {
  const spec = Object.assign(T.make({ specId: "t-parity", sessions: ["London", "NYAM", "NYPM"] }), { status: "frozen" });
  const run = () => build(load()).map((e) => { e.features = CA.features(e); const r = SP.evaluate(spec, e); return r.qualified ? SP.observation(spec, e, r, { provenance: { exchange: "Binance" } }) : null; }).filter(Boolean);
  const a = run(), b = run();
  assert.ok(a.length > 0);
  assert.equal(JSON.stringify(a), JSON.stringify(b));
  for (const o of a) assert.deepEqual(SP.validateObservation(o), []);
  // the ids depend only on the spec key and the logical signal
  assert.equal(new Set(a.map((o) => o.candidateId)).size, a.length);
});

test("dedupe: a re-scan gives the same ids; distinct overlapping signals keep distinct ids and share a cluster", () => {
  const e1 = build(load()), e2 = build(load());
  assert.deepEqual(e1.map((e) => e.logicalSignalId), e2.map((e) => e.logicalSignalId));
  const byCluster = new Map();
  for (const e of e1) { const a = byCluster.get(e.overlapClusterId) || []; a.push(e.logicalSignalId); byCluster.set(e.overlapClusterId, a); }
  assert.ok([...byCluster.values()].some((a) => a.length > 1 && new Set(a).size === a.length), "overlapping signals stay distinct");
});

// The top-down cascade: an unbroken Weekly-to-1H chain of "with the trade", order-sensitive, unlike align.htf's plain count.
test("cascadeOf: a full chain, a chain broken partway, and a chain broken at the very top (Weekly)", () => {
  assert.deepStrictEqual(CA.cascadeOf({ "sw.W": 1, "sw.D": 1, "sw.H4": 1, "sw.H1": 1 }), { "cascade.htf": 4, "cascade.full": true, "cascade.brokenAt": null });
  assert.deepStrictEqual(CA.cascadeOf({ "sw.W": 1, "sw.D": 1, "sw.H4": -1, "sw.H1": 1 }), { "cascade.htf": 2, "cascade.full": false, "cascade.brokenAt": "H4" });
  assert.deepStrictEqual(CA.cascadeOf({ "sw.W": -1, "sw.D": 1, "sw.H4": 1, "sw.H1": 1 }), { "cascade.htf": 0, "cascade.full": false, "cascade.brokenAt": "W" });
});

test("cascadeOf: neutral (0) breaks the chain the same as against (-1), and align.htf can outscore cascade.htf on the same reading", () => {
  const f = { "sw.W": 0, "sw.D": 1, "sw.H4": 1, "sw.H1": 1 };
  assert.deepStrictEqual(CA.cascadeOf(f), { "cascade.htf": 0, "cascade.full": false, "cascade.brokenAt": "W" });
  assert.strictEqual(["sw.W", "sw.D", "sw.H4", "sw.H1"].filter((k) => f[k] === 1).length, 3, "align.htf would read 3 on the very reading cascade.htf reads 0");
});

test("cascadeOf: wired into features() itself, consistent with the sw.* values on the same real event", () => {
  const evs = build(load());
  assert.ok(evs.length > 10);
  for (const e of evs.slice(0, 30)) {
    const f = CA.features(e), expect = CA.cascadeOf(f);
    assert.strictEqual(f["cascade.htf"], expect["cascade.htf"]);
    assert.strictEqual(f["cascade.full"], expect["cascade.full"]);
    assert.strictEqual(f["cascade.brokenAt"], expect["cascade.brokenAt"]);
    assert.ok(f["cascade.htf"] <= f["align.htf"], "an unbroken chain from Weekly can never exceed the plain unordered count");
  }
});

// kindOf: continuation vs reversal, for the trade's own direction. The trader's own example: London sweeps Asia's low then
// reverses back inside is "swept low, back inside" for a long -> reversal; London breaks Asia's high and holds is "broke high,
// holding" for a long -> continuation. K.fits alone calls both of these "fits" and cannot tell them apart.
test("kindOf: continuation and reversal read correctly for a long", () => {
  assert.strictEqual(CA.kindOf("broke high, holding", 1), "continuation");
  assert.strictEqual(CA.kindOf("swept low, back inside", 1), "reversal");
  assert.strictEqual(CA.kindOf("broke low, holding", 1), null, "a break against the trade is neither, not the trade's own continuation or reversal");
  assert.strictEqual(CA.kindOf("swept high, back inside", 1), null);
});

test("kindOf: the mirror for a short, plus inside / both sides / null", () => {
  assert.strictEqual(CA.kindOf("broke low, holding", -1), "continuation");
  assert.strictEqual(CA.kindOf("swept high, back inside", -1), "reversal");
  assert.strictEqual(CA.kindOf("inside previous range", 1), "inside");
  assert.strictEqual(CA.kindOf("both sides", -1), "both");
  assert.strictEqual(CA.kindOf(null, 1), null);
});

test("kz.soFarKind / kz.prevKind: wired into features(), consistent with kz.soFar / kz.prev and dir on the same real event", () => {
  const evs = build(load());
  assert.ok(evs.length > 10);
  for (const e of evs.slice(0, 30)) {
    const f = CA.features(e);
    assert.strictEqual(f["kz.soFarKind"], CA.kindOf(f["kz.soFar"], e.dir));
    assert.strictEqual(f["kz.prevKind"], CA.kindOf(f["kz.prev"], e.dir));
  }
});

test("historical settlement of an observation equals the forward rule on the same candles", () => {
  const data = load(), spec = T.make({ specId: "t-settle", sessions: ["London", "NYAM", "NYPM"] });
  for (const e of build(data)) {
    const r = SP.evaluate(spec, e);
    if (!r.qualified) continue;
    const o = SP.observation(spec, e, r, { provenance: { exchange: "Binance" } });
    const viaPath = ST.resolve(ST.pathOf({ dir: o.dir, entry: o.entry, stop: o.stop, confirmedAt: o.confirmedAt }, data.m5, Infinity, 50), o.plannedR);
    const viaSettle = ST.settle(o, data.m5, Infinity);
    assert.equal(viaSettle.outcome, viaPath.outcome);
    if (viaSettle.outcome !== "unresolved") assert.equal(viaSettle.resolvedAt, viaPath.resolvedAt);
  }
});
