// Tests for the journal review. No network. Run from the submodule root:
//   node --test cockpit/tests/review.test.js

const test = require("node:test");
const assert = require("node:assert");
const path = require("path");
const R = require("../tools/review.js");

const FIXTURE = path.join(__dirname, "fixtures", "journal-sample.json");
const entries = R.loadEntries(FIXTURE);
const byId = (part) => entries.find((e) => e.id.includes(part));
const closed = entries.filter((e) => e.isClosed);
const near = (a, b) => Math.abs(a - b) < 1e-9;

test("R: a saved R multiple is kept as it is", () => {
  assert.strictEqual(R.deriveR({ outcome: "win", rMultiple: 2.4, rewardR: 1.5 }), 2.4);
});

test("R: a win without an R multiple uses the planned reward", () => {
  assert.strictEqual(R.deriveR({ outcome: "win", rMultiple: null, rewardR: 1.5 }), 1.5);
  assert.strictEqual(byId("|102").r, 1.5);
});

test("R: a loss without an R multiple is minus one, breakeven is zero", () => {
  assert.strictEqual(R.deriveR({ outcome: "loss", rMultiple: null, rewardR: 3 }), -1);
  assert.strictEqual(R.deriveR({ outcome: "breakeven", rMultiple: null }), 0);
  assert.strictEqual(byId("|103").r, -1);
  assert.strictEqual(byId("|104").r, 0);
});

test("R: a win with no planned reward has unknown R, not zero", () => {
  assert.strictEqual(R.deriveR({ outcome: "win", rMultiple: null }), null);
});

test("loading: closed and running trades are told apart, missing fields are tolerated", () => {
  assert.strictEqual(closed.length, 7);
  assert.strictEqual(entries.filter((e) => e.isOpen).length, 1);
  const old = byId("|107");
  assert.strictEqual(old.snapshot, null);
  assert.strictEqual(old.confluences, null);
  assert.strictEqual(old.style, "unknown");
  assert.strictEqual(old.rulesBroken, false);
});

test("split: rules-broken trades go to the behaviour pile and everything else to detection", () => {
  const { behaviour, detection } = R.splitPiles(closed);
  assert.strictEqual(behaviour.length, 1);
  assert.ok(behaviour[0].id.includes("|105"));
  assert.strictEqual(detection.length, 6);
  assert.ok(detection.every((t) => !t.rulesBroken));
});

test("split: the behaviour pile never reaches the grouped detection results", () => {
  const { detection } = R.splitPiles(closed);
  const groups = R.groupBy(detection, (t) => t.style);
  const total = groups.reduce((a, [, list]) => a + list.length, 0);
  assert.strictEqual(total, 6);
  assert.ok(!groups.some(([, list]) => list.some((t) => t.id.includes("|105"))));
});

test("stats: win rate, total R and expectancy", () => {
  const { detection } = R.splitPiles(closed);
  const s = R.stats(detection);
  assert.strictEqual(s.n, 6);
  assert.strictEqual(s.wins, 3);
  assert.ok(near(s.winRate, 0.5));
  assert.ok(near(s.totalR, 3));
  assert.ok(near(s.expR, 0.5));
});

test("grouping: by style, coin and killzone", () => {
  const { detection } = R.splitPiles(closed);
  const style = new Map(R.groupBy(detection, (t) => t.style));
  assert.strictEqual(style.get("leg-retest").length, 3);
  assert.strictEqual(style.get("retracement-0.5").length, 2);
  assert.strictEqual(style.get("unknown").length, 1);
  assert.ok(near(R.stats(style.get("retracement-0.5")).totalR, 1.5));
  const coin = new Map(R.groupBy(detection, (t) => t.coin));
  assert.strictEqual(coin.get("BTC").length, 2);
  assert.strictEqual(coin.get("XRP").length, 2);
  const sess = new Map(R.groupBy(detection, (t) => t.sess));
  assert.strictEqual(sess.get("NYPM").length, 3);
});

test("grouping: the biggest group comes first", () => {
  const { detection } = R.splitPiles(closed);
  const groups = R.groupBy(detection, (t) => t.style);
  assert.strictEqual(groups[0][0], "leg-retest");
});

test("sample size warning appears below 20 trades and not at 20", () => {
  assert.match(R.sampleWarning(19), /too small to conclude anything/);
  assert.strictEqual(R.sampleWarning(20), "");
});

test("Berlin time: September is UTC plus 2", () => {
  assert.strictEqual(R.toBerlin(Date.UTC(2026, 8, 19, 10, 0)), "2026-09-19 12:00");
  assert.strictEqual(R.toBerlin(Date.UTC(2026, 0, 15, 23, 30)), "2026-01-16 00:30");
});

test("report: has the required sections and the small sample warning", () => {
  const report = R.buildReport(entries, { today: "2026-09-19" });
  for (const heading of ["## Totals", "## Detection pile results (rules followed)", "## Behaviour pile (rules broken)", "## Closed trades", "## Running trades", "### By style", "### By grade", "### By killzone", "### By coin", "### By killzone scenario", "### By confluence (with and without)"]) {
    assert.ok(report.includes(heading), heading);
  }
  assert.match(report, /Sample size warning/);
  assert.match(report, /Closed trades: 7\. Running trades: 1\./);
});

test("report: totals split all, detection and behaviour", () => {
  const report = R.buildReport(entries, { today: "2026-09-19" });
  assert.match(report, /\| All closed \| 7 \| 43% \| \+2\.00 \|/);
  assert.match(report, /\| Detection pile \(rules followed\) \| 6 \| 50% \| \+3\.00 \| \+0\.50 \|/);
  assert.match(report, /\| Behaviour pile \(rules broken\) \| 1 \| 0% \| -1\.00 \| -1\.00 \|/);
});

test("report: confluence table counts only trades with saved confluences", () => {
  const report = R.buildReport(entries, { today: "2026-09-19" });
  assert.match(report, /\| killzone fits \| 4 \| \+0\.63 \| 1 \| -1\.00 \| too small \|/);
  assert.match(report, /Only trades with saved confluence data are counted here \(5 of 6\)/);
});

test("report: lists every closed trade with notes and screenshot paths, and the running trade", () => {
  const report = R.buildReport(entries, { today: "2026-09-19" });
  assert.match(report, /screenshots\/t1-exit\.png/);
  assert.match(report, /Stopped out on a second push/);
  assert.match(report, /Broke my rules, chased it/);
  assert.match(report, /## Running trades\n\n- .* ETH long/);
  assert.strictEqual((report.match(/^### \d{4}-\d{2}-\d{2} \d{2}:\d{2} /gm) || []).length, 7);
});

test("report: approximate excursion is shown only when it was fetched and is labelled", () => {
  const without = R.buildReport(entries, { today: "2026-09-19" });
  assert.ok(!without.includes("Approximate (Binance price"));
  const id = byId("|100").id;
  const withMfe = R.buildReport(entries, { today: "2026-09-19", mfe: { [id]: { mfeR: 2.4, maeR: 0.3 } } });
  assert.match(withMfe, /Approximate \(Binance price, not Kraken\): price went 2\.40R in favour and 0\.30R against/);
});

test("report: no em dashes", () => {
  assert.ok(!R.buildReport(entries, { today: "2026-09-19" }).includes(String.fromCharCode(8212)));
});

const T = Date.UTC(2026, 8, 21, 7, 0);
const mk = (id, minutes, o) => R.normalize(Object.assign({ id, coin: "BTC", status: "closed", outcome: "win", time: T + minutes * 60000, closedAt: (T + (minutes + 20) * 60000) / 1000, riskUsd: 25 }, o));

test("process check: a loss taken by the plan then the same size later is no tilt", () => {
  const pc = R.processCheck([mk("a", 0, { outcome: "loss" }), mk("b", 240, {})]);
  assert.strictEqual(pc.afterLoss.length, 1);
  assert.strictEqual(pc.tilt.length, 0);
});

test("process check: bigger risk, a quick re-entry or broken rules after a loss are tilt signs", () => {
  const pc = R.processCheck([mk("a", 0, { outcome: "loss" }), mk("b", 30, { riskUsd: 50 }), mk("c", 400, { outcome: "loss" }), mk("d", 700, { followedRules: false })]);
  assert.strictEqual(pc.afterLoss.length, 2);
  assert.strictEqual(pc.afterLoss[0].sizedUp, true);
  assert.strictEqual(pc.afterLoss[0].quick, true);
  assert.strictEqual(pc.afterLoss[1].followedRules, false);
  assert.strictEqual(pc.tilt.length, 2);
});

test("process check: auto detections never count and the report says a followed loss is a good trade", () => {
  const auto = mk("x", 0, { source: "auto", outcome: "loss" }), taken = mk("y", 10, {});
  const md = R.buildReport([auto, taken], { today: "2026-09-21" });
  assert.match(md, /Process check/);
  assert.match(md, /good trade/);
  assert.match(md, /Rules followed: 1 of 1/);
  assert.doesNotMatch(md, /â€”/);
});

test("missed trades: listed in their own section, kept out of the detection results and the process check", () => {
  const missed = mk("miss", 0, { origin: "missed", taken: false, source: "manual", outcome: "win", entryNote: "sweep of the Asia low" });
  const md = R.buildReport([missed], { today: "2026-09-21" });
  assert.match(md, /## Missed by the app/);
  assert.match(md, /not taken/);
  assert.match(md, /sweep of the Asia low/);
  assert.match(md, /No trades taken yet/);
});

test("selection check: taken setups and untouched detections are compared, missed trades stay out", () => {
  const taken = mk("t1", 0, { source: "manual", outcome: "win", rMultiple: 1.4 });
  const left1 = mk("a1", 60, { source: "auto", outcome: "loss", rMultiple: -1.1 });
  const left2 = mk("a2", 120, { source: "auto", outcome: "loss", rMultiple: -1.1 });
  const missed = mk("m1", 180, { source: "manual", origin: "missed", taken: false, outcome: "win", rMultiple: 1.4 });
  const sc = R.selectionCheck([taken, left1, left2, missed]);
  assert.strictEqual(sc.taken.n, 1);
  assert.strictEqual(sc.left.n, 2);
  const md = R.buildReport([taken, left1, left2, missed], { today: "2026-09-21" });
  assert.match(md, /Your selection versus the Cockpit/);
  assert.match(md, /Not enough yet/);
  assert.doesNotMatch(md, /â€”/);
});

// The self-improvement sections: after-exit verdicts, where the stop sat against the structure, and skipped setups.
const withReview = (over) => R.normalize(Object.assign({ id: "X|" + Math.random(), status: "closed", coin: "ALGO", dir: 1, entry: 1, stop: 0.9, target: 1.15, rewardR: 1.5, pattern: "Killzone sweep + CHoCH" }, over));
test("after the exit: verdicts are counted per style, with the share of stops that were too tight", () => {
  const list = [
    withReview({ outcome: "loss", rMultiple: -1, afterExit: { verdict: "stop-too-tight" } }),
    withReview({ outcome: "loss", rMultiple: -1, afterExit: { verdict: "stop-was-right" } }),
    withReview({ outcome: "win", rMultiple: 1.5, afterExit: { verdict: "target-too-close" } }),
    withReview({ outcome: "win", rMultiple: 1.5 }), // no verdict yet
  ];
  const text = R.afterExitSection(list).join("\n");
  assert.match(text, /\| Killzone sweep \+ CHoCH \| 3 \| 1 \| 1 \| 1 \| 0 \| 0 \|/);
  assert.match(text, /Stops: 1 of 2 were too tight \(50%\)/);
  assert.match(text, /1 trade\(s\) have no verdict yet/);
});

test("placement: trades are grouped by the nearest level beyond the stop, with its distance in R", () => {
  const pl = (kind, r) => ({ placement: { riskPct: 1, rewardR: 1.5, stopSide: [{ kind: "5m swing low (HL)", r: 0.5, protectedByStop: true }, { kind, r, protectedByStop: false }], targetSide: [{ kind: "London 2026-09-19 high", r: 1.2, beforeTarget: true }] } });
  const list = [
    withReview({ outcome: "loss", rMultiple: -1, context: pl("15m swing low (LL)", 1.3), afterExit: { verdict: "stop-too-tight" } }),
    withReview({ outcome: "loss", rMultiple: -1, context: pl("15m swing low (HL)", 1.1), afterExit: { verdict: "stop-was-right" } }),
    withReview({ outcome: "win", rMultiple: 1.5, context: pl("previous Daily low", 2) }),
  ];
  const text = R.placementSection(list).join("\n");
  assert.match(text, /\| 15m swing \| 2 \| 1 \| 1 \| 1\.30 \|/);
  assert.match(text, /\| previous Daily \| 1 \| 0 \| 0 \| 2\.00 \|/);
  assert.match(text, /Targets with a structure level between the entry and the target: 3 of 3\. Of those, 1 reached the target\./);
});

test("placement: without saved contexts it says how to fill them in", () => {
  assert.match(R.placementSection([withReview({ outcome: "win" })]).join("\n"), /backfill-context\.js/);
});

test("skipped setups are counted apart and never mixed into the detection results", () => {
  const list = [withReview({ outcome: "loss", rMultiple: -1, blockedBy: "ALGO|older" }), withReview({ outcome: "win", rMultiple: 1.5 })];
  assert.match(R.blockedSection(list).join("\n"), /1 setup\(s\) were skipped .* 1 closed, total -1\.00R/);
  const report = R.buildReport(list, { today: "2026-09-23" });
  assert.match(report, /Detection pile \(rules followed\) \| 1 \|/);
});
