// The post-trade AI review, the Nexus side: the snapshot Claude sees, the strict time separation, the same-time candidates
// settled by the normal trade rules, the AI quality measures, the nightly correction groups and the reset command.
// Run: node --test cockpit/tests/post-review.test.js
const test = require("node:test");
const assert = require("node:assert");
const fs = require("fs");
const os = require("os");
const path = require("path");
const { spawnSync } = require("child_process");
const P = require("../engine/post-review.js");
const S = require("../engine/detector.js");
const AI = require("../engine/ai-review.js");
const CS = require("../research/correction-study.js");
const data = require("./fixtures/kraken-algo-2026-09-19.json");

// The trader's ALGO long of 2026-09-19 as the journal saves a detection, closed at the stop for the review
const s = S.scan(S.prepare(data, { fee: 0.0005 }), [S.STYLE_SWEEP], { fromTime: Date.UTC(2026, 8, 19, 6, 0) }).setups[0];
const NOW = data.m5[data.m5.length - 1].time + 300000;
const autoTrade = (o) => Object.assign({
  id: "ALGO|" + s.key, coin: "ALGO", source: "auto", tf: "15m", time: s.time, sess: s.sess, dir: s.dir, grade: s.grade, pattern: s.pattern,
  entry: s.entry, stop: s.stop, target: s.target, rewardR: s.rewardR, status: "closed", outcome: "loss", exitKind: "stop", rMultiple: -1, resolvedTime: s.time + 2 * 3600000,
  snapshot: { styleId: s.styleId, facts: s.facts, sweepTime: s.time, entryTime: s.entryTime }, context: { structure: { h4: { bias: -1, internal: 1, ema: 1 }, h1: { bias: 1, internal: -1, ema: 0 } } },
}, o);

test("post: the review of an automatic loss sees the entry, the after part and the original Nexus setup", () => {
  const snap = P.buildSnapshot(autoTrade(), data, NOW);
  assert.strictEqual(snap.source, "auto");
  assert.strictEqual(snap.entryAt, Date.UTC(2026, 8, 19, 8, 30), "the close of the confirmation candle");
  assert.deepStrictEqual(snap.entry.marketDirectionTable.h4, { swing: -1, internal: 1, ema: 1 }, "the table saved at the entry");
  assert.ok(snap.entry.rsi && snap.entry.volume);
  const orig = snap.candidates.find((c) => c.id === "original");
  assert.ok(orig, "the original setup is found at the entry");
  assert.deepStrictEqual([orig.entry, orig.stop, orig.target], [+s.entry.toPrecision(10), +s.stop.toPrecision(10), +s.target.toPrecision(10)]);
  assert.strictEqual(orig.result.exitKind, "target", "settled by the normal trade rules on the real candles");
  assert.ok(snap.candidates.some((c) => c.id === "no_trade"));
  assert.strictEqual(snap.after.outcome, "stop");
  assert.ok(snap.allowedConditions.includes("rsi-cross50") && !snap.allowedConditions.some((n) => /^(kz-|style-|tf-|grade-)/.test(n)));
  assert.ok(JSON.stringify(snap).length < 12000, "a short prompt");
});

test("post: every candidate was confirmed at the very same moment, and variants that equal the original are dropped", () => {
  const snap = P.buildSnapshot(autoTrade(), data, NOW);
  for (const c of snap.candidates) if (c.kind !== "no_trade") assert.strictEqual(c.confirmedAt, snap.entryAt, c.id);
  const orig = snap.candidates.find((c) => c.id === "original");
  for (const c of snap.candidates.filter((x) => x.kind === "variant")) assert.ok(c.stop !== orig.stop || c.target !== orig.target, c.id);
  assert.ok(snap.candidates.some((c) => c.id === "variant:target-1.5R"));
  assert.strictEqual(P.entryIsClean(snap), true);
});

test("post: the entry part never holds a candle that closed after the entry, even when the data goes on", () => {
  const snap = P.buildSnapshot(autoTrade(), data, NOW);
  for (const b of snap.entry.candles15m) assert.ok(b[0] + 900000 <= snap.entryAt);
  for (const b of snap.entry.candles1h) assert.ok(b[0] + 3600000 <= snap.entryAt);
  const tampered = JSON.parse(JSON.stringify(snap));
  tampered.entry.candles15m.push([snap.entryAt, 1, 1, 1, 1, 1]); // a candle that closes 15 minutes after the entry
  assert.strictEqual(P.entryIsClean(tampered), false, "future data is rejected for the entry judgment");
  const later = JSON.parse(JSON.stringify(snap));
  later.candidates.push({ id: "setup:later", kind: "setup", confirmedAt: snap.entryAt + 900000 });
  assert.strictEqual(P.entryIsClean(later), false, "a later entry is not a same-time candidate");
});

test("post: a manual trade is reviewed the same way, without an original Nexus setup", () => {
  const manual = autoTrade({ id: "m-1", source: "manual", snapshot: { styleId: s.styleId, facts: s.facts }, time: Date.UTC(2026, 8, 19, 8, 30) });
  const snap = P.buildSnapshot(manual, data, NOW);
  assert.strictEqual(snap.source, "manual");
  assert.strictEqual(snap.entryAt, Date.UTC(2026, 8, 19, 8, 30), "a manual trade holds its exact entry moment");
  assert.ok(!snap.candidates.some((c) => c.id === "original"), "a manual trade has no original Nexus setup");
  assert.ok(snap.candidates.some((c) => c.kind === "setup"), "but the Nexus setup at that moment is listed");
  const early = P.buildSnapshot(autoTrade({ id: "m-2", source: "manual", snapshot: {}, time: Date.UTC(2026, 8, 19, 7, 0) }), data, NOW);
  assert.ok(!early.candidates.some((c) => c.kind === "setup"), "no Nexus setup existed at that manual entry");
});

test("post: for a trade added by hand, Nexus lists its moments in the killzone and every check of the killzone system at the last one", () => {
  const E = require("../engine/market.js");
  // 08:15 UTC in London: the last CHoCH / BOS of the long side confirmed at 08:10; the London setup needs the 1H EMA with the trade
  const at = Date.UTC(2026, 8, 19, 8, 15), n = P.nexusChecksAt(data, at, 1, E.sessionOf(at));
  assert.strictEqual(n.trigger.minutesBeforeEntry, 5);
  assert.strictEqual(n.trigger.setup, "London 1H pullback");
  assert.deepStrictEqual(n.shown, [], "Nexus did not show it");
  assert.deepStrictEqual(n.checks.map((c) => c.id), ["check:london-pullback:1", "check:london-pullback:2"]);
  assert.deepStrictEqual(n.checks.filter((c) => !c.pass).map((c) => c.text), ["the 1H EMA is with the trade"]);
  assert.ok(n.triggers.length >= 1 && n.triggers.every((t) => t <= at), "only moments before the entry");
  assert.match(n.trigger.group, /^London \| prev both sides \| /, "London knows what Asia did against the previous NY PM");
  assert.strictEqual(P.nexusChecksAt(data, Date.UTC(2026, 8, 19, 5, 0), 1, "London").trigger, null, "before London opens there is no moment");
  const snap = P.buildSnapshot(autoTrade({ id: "m-3", source: "manual", snapshot: { styleId: "continuation", classified: { matched: true, why: ["the 1H swing is up"] } }, time: at, outcome: "win", exitKind: "target", rMultiple: 1.4 }), data, NOW);
  assert.deepStrictEqual(snap.allowedRelax, [], "the checks of the killzone system are reviewed, never loosened one by one");
  assert.ok(snap.entry.nexusChecks);
  assert.deepStrictEqual(snap.entry.matchedSetup, { matched: true, style: "continuation", live: false, why: ["the 1H swing is up"] });
  assert.deepStrictEqual(snap.allowedStyles, ["style:continuation"], "a not-live setup may be proposed for the test");
  assert.deepStrictEqual(P.buildSnapshot(autoTrade(), data, NOW).allowedRelax, [], "an automatic trade never loosens a rule");
});

test("nightly: a loosening correction tests the live rule without that one check, or with the setup added", () => {
  const o = S.effectiveOptions();
  assert.strictEqual(CS.setFor("relax:gate-ema"), "gateMode=" + o.gateMode.split("+").filter((p) => p !== "ema").join("+"));
  assert.strictEqual(CS.setFor("relax:only-volume-back-stronger"), "onlyWhen=" + o.onlyWhen.map((r) => r.split("&").filter((x) => x !== "volume-back-stronger").join("&")).join("|"));
  assert.strictEqual(CS.setFor("relax:skip-trend4h-mixed"), "skipWhen=" + o.skipWhen.filter((x) => x !== "trend4h-mixed").join("+"));
  assert.ok(CS.setFor("style:continuation").endsWith("+continuation"));
  assert.ok(CS.setFor("skip:vol-wild").endsWith("+vol-wild"));
  assert.throws(() => CS.setFor("move:stop"), /unknown condition/);
});

test("post: an automatic trade says which engine found it and whether the live system of today would still show it", () => {
  const snap = P.buildSnapshot(autoTrade({ snapshot: { styleId: s.styleId, facts: s.facts, sweepTime: s.time, entryTime: s.entryTime, engineVersion: "2026-09-19-old" } }), data, NOW);
  assert.deepStrictEqual(snap.engine, { foundBy: "2026-09-19-old", today: S.ENGINE_VERSION });
  assert.strictEqual(snap.entry.nexusChecks.trigger.minutesBeforeEntry, 0, "the trade's own trigger");
  assert.strictEqual(snap.entry.nexusChecks.trigger.setup, "London 1H pullback");
  assert.ok(snap.entry.nexusChecks.checks.some((c) => !c.pass), "the old sweep long of 19/09 is not a trade of today's killzone system");
  assert.deepStrictEqual(snap.allowedRelax, [], "a loss never loosens a rule");
});

test("what if: a variant is a backtest setting, and the comparison splits the year, the year before and the last 90 days", () => {
  const TC = require("../tools/test-change.js");
  assert.strictEqual(TC.setOfVariant("variant:stop-1h-swing"), "structStop=swing1h");
  assert.strictEqual(TC.setOfVariant("variant:stop-killzones"), "structStop=session");
  assert.strictEqual(TC.setOfVariant("variant:target-1.5R"), "fixedRR=1.5");
  assert.throws(() => TC.setOfVariant("variant:move-stop"), /unknown variant/);
  const DAY = 86400000, now = Date.now(), cut = now - 365 * DAY;
  const list = (n, r, from, to) => Array.from({ length: n }, (_, i) => ({ time: from + ((to - from) * (i + 0.5)) / n, rMultiple: r }));
  const c0 = list(40, 0.2, now - 700 * DAY, cut).concat(list(40, 0.1, cut, now)), c1 = list(40, 0.1, now - 700 * DAY, cut).concat(list(40, 0.3, cut, now));
  const x = TC.compare(c0, c1, cut);
  assert.deepStrictEqual([x.control.n, x.candidate.n, x.holdout.control.n], [40, 40, 40]);
  assert.strictEqual(x.candidate.exp, 0.3);
  assert.strictEqual(x.holdout.candidate.exp, 0.1);
  assert.strictEqual(x.verdict, "reject", "worse on the year before: not an improvement");
  assert.ok(x.recent.candidate.n > 0 && x.recent.candidate.n < 40);
});

test("post: a trade without enough candles before the entry is refused, not guessed", () => {
  assert.throws(() => P.buildSnapshot(autoTrade({ time: data.m15[5].time, snapshot: {} }), data, NOW), /not enough candles/);
});

test("quality: each measure on its own, pre-entry opinions against outcomes and the losses' review", () => {
  const q = AI.qualityOf({
    reviews: {
      a: { setupId: "a", status: "done", decision: "take", confidence: 0.8, outcome: { rMultiple: 2.5 } },
      b: { setupId: "b", status: "done", decision: "take", confidence: 0.75, outcome: { rMultiple: -1 } },
      c: { setupId: "c", status: "done", decision: "skip", confidence: 0.6, outcome: { rMultiple: -1 } },
      d: { setupId: "d", status: "unavailable" },
    },
    postTrade: { b: { status: "done", lossType: "normal_loss" }, c: { status: "done", lossType: "detector_false_positive" }, e: { status: "unavailable" } },
    corrections: { c: { id: "c", condition: "skip:vol-wild" }, x: { id: "x", condition: "skip:h4int-against" } },
    decisions: { c: { decision: "keep" }, x: { decision: "reject" } },
    research: { "skip:vol-wild": { status: "promising, not live", test: {} } },
  });
  assert.strictEqual(q.preEntry.byDecision.take.n, 2);
  assert.strictEqual(q.preEntry.byDecision.take.wins, 1);
  assert.deepStrictEqual(q.preEntry.byDecision.take.lossesBy, { normal_loss: 1 }, "a valid loss is told apart");
  assert.deepStrictEqual(q.preEntry.byDecision.skip.lossesBy, { detector_false_positive: 1 });
  assert.strictEqual(q.preEntry.unavailableRate, 0.25);
  assert.strictEqual(q.postLoss.unavailableRate, 1 / 3);
  assert.strictEqual(q.postLoss.agreement, 0.5);
  assert.strictEqual(q.corrections.rejectedRate, 0.5);
  assert.strictEqual(q.corrections.keptSuccess, 1);
  assert.strictEqual(q.preEntry.confidence[2].n, 2, "take at 70 percent or more");
});

test("nightly: corrections are grouped by condition, auto and manual apart, and only kept ones are tested", () => {
  const corrections = {
    a: { id: "a", source: "auto", condition: "skip:h4int-against", text: "x" },
    b: { id: "b", source: "manual", condition: "skip:h4int-against", text: "y" },
    c: { id: "c", source: "auto", condition: "skip:vol-wild", text: "z" },
    d: { id: "d", source: "auto", condition: "", text: "Wait for NY." },
    e: { id: "e", source: "auto", condition: "skip:trend1h-choppy", text: "w" },
  };
  const decisions = { a: { decision: "keep" }, b: { decision: "keep" }, c: { decision: "reject" }, d: { decision: "keep" }, e: { decision: "later" } };
  const g = Object.fromEntries(CS.groupCorrections(corrections, decisions).map((x) => [x.key, x]));
  assert.deepStrictEqual([g["skip:h4int-against"].kept, g["skip:h4int-against"].auto, g["skip:h4int-against"].manual], [2, 1, 1]);
  assert.strictEqual(CS.statusOf(g["skip:vol-wild"], null, null), "rejected by the trader, not tested");
  assert.match(CS.statusOf(g["text:wait for ny"], null, null), /names no Nexus condition/);
  assert.strictEqual(CS.statusOf(g["skip:trend1h-choppy"], null, null), "waiting for your decision", "review later has no effect");
  const pass = { verdict: "ready" };
  assert.match(CS.statusOf(g["skip:h4int-against"], pass, 0.05), new RegExp(`needs ${CS.MIN_CASES} kept cases`), "two kept cases are not enough");
  assert.strictEqual(CS.statusOf({ ...g["skip:h4int-against"], kept: 3 }, pass, 0.05), "eligible for your approval, not live");
  assert.strictEqual(CS.statusOf({ ...g["skip:h4int-against"], kept: 3 }, pass, -0.1), "promising, not live", "a worse holdout is not eligible");
  assert.strictEqual(CS.statusOf({ ...g["skip:h4int-against"], kept: 3 }, { verdict: "reject" }, 0.1), "did not pass the test, not live");
});

test("reset: lists only the AI records, deletes nothing without --confirm, and never the journal", () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "nexus-reset-"));
  const keep = ["journal.json", "journal.json.bak", "approved-settings.json", "decisions.json", "progress.json"];
  for (const f of keep.concat(["ai-reviews.json"])) fs.writeFileSync(path.join(dir, f), "[]");
  for (const d of ["ai-snapshots", "ai-work", "nightly", "screenshots"]) { fs.mkdirSync(path.join(dir, d)); fs.writeFileSync(path.join(dir, d, "x.json"), "{}"); }
  const run = (args) => spawnSync(process.execPath, [path.join(__dirname, "..", "tools", "reset-ai-review.js")].concat(args), { encoding: "utf8", env: { ...process.env, NEXUS_JOURNAL_DIR: dir } });
  const dry = run([]);
  assert.match(dry.stdout, /Would delete/);
  assert.ok(fs.existsSync(path.join(dir, "ai-reviews.json")), "nothing deleted without --confirm");
  run(["--confirm"]);
  for (const f of ["ai-reviews.json", "ai-snapshots", "ai-work"]) assert.ok(!fs.existsSync(path.join(dir, f)), f);
  for (const f of keep.concat(["nightly/x.json", "screenshots/x.json"])) assert.ok(fs.existsSync(path.join(dir, f)), "kept " + f);
  fs.rmSync(dir, { recursive: true, force: true });
});
