// The killzone groups (engine/killzone-groups.js): every CHoCH / BOS in a killzone after 30 minutes, its group, its stops, its
// path and its labels, on the saved ALGO candles. The moments must never read a candle from after their entry.
// Run: node --test cockpit/tests/killzone-groups.test.js
const test = require("node:test");
const assert = require("node:assert");
const S = require("../engine/detector.js");
const KG = require("../engine/killzone-groups.js");
const data = require("./fixtures/kraken-algo-2026-09-19.json");

const H = { lastClosedIdx: S.lastClosedIdx, levelsAt: S.levelsAt, factsAt: S.factsAt };
const prep = (d) => S.prepare(d, { onlyWhen: [], skipWhen: [], gateMode: "none" });
const FROM = Date.UTC(2026, 8, 18, 0, 0);
const all = KG.moments(prep(data), H, { fromTime: FROM, coin: "ALGO" });
const TF = { m5: 300000, m15: 900000, h1: 3600000, h4: 14400000, d: 86400000 };

test("groups: every moment is a CHoCH or BOS inside a killzone after its first 30 minutes, entered at the candle close", () => {
  assert.ok(all.length > 5, "the fixture has moments");
  for (const m of all) {
    assert.ok(["London", "NYAM", "NYPM"].includes(m.sess));
    assert.ok(m.min > 30, "after the first 30 minutes");
    assert.ok(m.t <= m.kzEnd, "confirmed inside the killzone");
    assert.ok(["CHoCH", "BOS"].includes(m.ev) && ["m5", "m15"].includes(m.tf));
    const bars = data[m.tf], b = bars.find((x) => x.time + TF[m.tf] === m.t);
    assert.ok(b && b.close === m.entry, "the entry is the close of the confirmation candle");
    assert.ok((m.entry - m.stop) * m.dir > 0 && m.riskPct >= 0.15, "the protected stop is on the right side and not too tight");
  }
});

test("groups: the group names five Nexus facts, and the market state follows the 4H and 1H swing", () => {
  for (const m of all) {
    const g = KG.groupOf(m);
    assert.strictEqual(g.key, m.group);
    assert.deepStrictEqual(Object.keys(g.parts), ["sess", "prev", "soFar", "move", "state"]);
    assert.ok(["continuation", "reversal", "both", "range"].includes(g.parts.move));
    const expect = m.er4h != null && m.er4h < 0.13 ? "sideways" : m.b.h4Sw === 1 && m.b.h1Sw === 1 ? "trend" : m.b.h4Sw === -1 && m.b.h1Sw === -1 ? "pullback" : "mixed";
    assert.strictEqual(m.state, expect);
    const core = (l) => l.filter((k) => k !== "p4h");
    if (m.kind === "reversal") assert.ok(core(m.swept).length > 0 && core(m.held).length === 0);
    if (m.kind === "continuation") assert.ok(core(m.held).length > 0 && core(m.swept).length === 0);
  }
});

test("groups: a moment reads nothing from after its entry (the same result on candles cut at the entry)", () => {
  const pick = all.filter((_, i) => i % Math.max(1, Math.floor(all.length / 6)) === 0).slice(0, 6);
  for (const m of pick) {
    const cut = {}; for (const k of Object.keys(TF)) cut[k] = data[k].filter((b) => b.time + TF[k] <= m.t);
    const again = KG.moments(prep(cut), H, { fromTime: FROM, coin: "ALGO" }).find((x) => x.t === m.t && x.tf === m.tf && x.dir === m.dir);
    assert.ok(again, "the moment exists on the cut candles, the moment it confirms");
    assert.strictEqual(again.paths.protected.fx.length, 0, "no path yet: nothing after the entry is known");
    for (const k of ["kind", "group", "stop", "entry", "state", "grade", "kzSoFar", "prevBehavior"]) assert.deepStrictEqual(again[k], m[k], k);
    assert.deepStrictEqual(again.swept, m.swept); assert.deepStrictEqual(again.held, m.held); assert.deepStrictEqual(again.b, m.b);
  }
});

test("groups: the path gives every target its result, exit and label, and one candle touching both counts the stop", () => {
  const m5 = [{ time: 0, open: 10, high: 10, low: 10, close: 10 }, { time: 300000, open: 10, high: 10.6, low: 9.7, close: 10.5 }, { time: 600000, open: 10.5, high: 11.6, low: 10.4, close: 11.5 }, { time: 900000, open: 11.5, high: 11.6, low: 8.9, close: 9 }];
  const p = KG.pathFrom(m5, 1, 10, 9, 1, 3600000 * 48, 12 * 3600000, 300000);
  assert.strictEqual(p.fav, 1.6);
  assert.deepStrictEqual(KG.outcome(p, 1.5), { r: 1.5, exit: "target", hours: 0.167, label: "clean win" });
  assert.strictEqual(KG.outcome(p, 2).exit, "stop");
  assert.strictEqual(KG.outcome(p, 2).r, -1);
  const both = KG.pathFrom([{ time: 0, open: 10, high: 12, low: 8.5, close: 10 }], 0, 10, 9, 1, 3600000, 3600000, 0);
  assert.strictEqual(KG.outcome(both, 1.5).exit, "stop", "a candle touching both counts the stop");
  const heat = KG.pathFrom([{ time: 0, open: 10, high: 10.1, low: 9.3, close: 9.5 }, { time: 300000, open: 9.5, high: 11.6, low: 9.5, close: 11.5 }], 0, 10, 9, 1, 3600000, 3600000, 0);
  assert.strictEqual(KG.outcome(heat, 1.5).label, "win after heat");
  const quiet = KG.pathFrom([{ time: 0, open: 10, high: 10.2, low: 9.9, close: 10.1 }], 0, 10, 9, 1, 3600000, 3600000, 0);
  assert.deepStrictEqual([KG.outcome(quiet, 1.5).exit, KG.outcome(quiet, 1.5).label], ["horizon", "never moved"]);
});

test("groups: the level target is the nearest Nexus level at least 1.5R away, else 2.5R", () => {
  const m = { risk: 1, lvR: { prevKz: 0.8, pd: 2.2, pw: 4 }, paths: { protected: { risk: 1 }, nyPm: { risk: 2 } } };
  assert.strictEqual(KG.targetR(m, "protected", "level"), 2.2);
  assert.strictEqual(KG.targetR(m, "nyPm", "level"), 2, "a wider stop measures the same levels in its own R");
  assert.strictEqual(KG.targetR({ risk: 1, lvR: { prevKz: 1 }, paths: { protected: { risk: 1 } } }, "protected", "level"), 2.5);
  assert.strictEqual(KG.targetR(m, "protected", 4), 4);
});

test("groups: the detector style takes the first moment per killzone, and group rules keep only the taken groups", () => {
  const c = prep(data);
  const every = S.scan(c, [S.STYLE_GROUPS], { fromTime: FROM }).setups;
  assert.ok(every.length > 0 && every.every((s) => s.styleId === "killzone-groups" && s.group));
  const keys = every.map((s) => s.key);
  assert.strictEqual(new Set(keys.map((k) => k.split("|").slice(0, 2).join("|"))).size, keys.length, "one trade per killzone");
  const one = every[0].group;
  const c2 = S.prepare(data, { onlyWhen: [], skipWhen: [], gateMode: "none", groupRules: { [one]: { verdict: "take", stop: "protected", target: 1.5 } } });
  const r = S.scan(c2, [S.STYLE_GROUPS], { fromTime: FROM, diagnose: true });
  assert.ok(r.setups.length >= 1 && r.setups.every((s) => s.group === one && Math.abs(s.rewardR - 1.5) < 1e-9));
  assert.ok(r.rejected.some((x) => /group without a record/.test(x.reason)), "other groups are rejected, with the reason");
  assert.ok(!S.STYLES_ALL.includes(S.STYLE_GROUPS) && !S.liveStyles().includes(S.STYLE_GROUPS), "switched off: not live, not in the nightly styles");
});

test("records: setups carry live/research identity and entry-time placement methods", () => {
  const row = S.scan(prep(data), [S.STYLE_GROUPS], { fromTime: FROM }).setups[0];
  assert.ok(row, "fixture has a group setup");
  assert.strictEqual(row.strategyStatus, "research");
  assert.strictEqual(row.engineVersion, S.ENGINE_VERSION);
  assert.strictEqual(row.setupName, row.pattern);
  assert.strictEqual(row.stopMethod, "protected");
  assert.strictEqual(row.targetMethod, row.targetKind);
  assert.strictEqual(row.grossRR, row.rewardR);
});

test("research placement study: returns only entry-time variants when the fixture contains a passed system moment", () => {
  const c = prep(data);
  const rows = S.scan(c, [S.STYLE_SYSTEM], { fromTime: FROM, placementStudy: ["protected", "killzone", "nyPm"] }).setups;
  assert.ok(rows.every((r) => r.studyOnly && r.rewardR >= 1.5 && r.engineVersion === S.ENGINE_VERSION));
  if (rows.length) {
    assert.ok(new Set(rows.map((r) => r.stopMethod)).size >= 1);
    assert.ok(new Set(rows.map((r) => r.targetMethod)).has("1.5R"));
  }
});

test("groups: firstPerKillzone keeps the earliest matching moment of each coin and killzone", () => {
  const l = [{ coin: "A", day: "d", sess: "NYAM", t: 1, g: 1 }, { coin: "A", day: "d", sess: "NYAM", t: 2, g: 2 }, { coin: "B", day: "d", sess: "NYAM", t: 3, g: 2 }];
  assert.deepStrictEqual(KG.firstPerKillzone(l).map((x) => x.t), [1, 3]);
  assert.deepStrictEqual(KG.firstPerKillzone(l, (x) => x.g === 2).map((x) => x.t), [2, 3]);
});
