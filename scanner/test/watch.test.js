// The background watcher's decisions, with a temp folder and no network: who alerts, the file ledger, the heartbeat and what gets saved.
const test = require("node:test");
const assert = require("node:assert");
const fs = require("fs");
const os = require("os");
const path = require("path");
const J = require("../journal-core.js");
const W = require("../tools/watch.js");

const NOW = Date.UTC(2026, 8, 20, 10, 0); // 12:00 Berlin
const tmp = () => path.join(fs.mkdtempSync(path.join(os.tmpdir(), "nexus-watch-")), "alerts.json");
const row = (o) => Object.assign({ key: "ALGO|k1", coin: "ALGO", tf: "5m", entryTime: NOW - 10 * 60000, time: NOW - 30 * 60000, outcome: "open", rewardR: 1.5, dir: 1, grade: "A", pattern: "Killzone sweep + CHoCH", entry: 0.1, stop: 0.099, target: 0.1015, riskUsd: 25, sess: "London" }, o);
const run = (rows, file, journalIds = new Set(), now = NOW) => W.decide({ rows, journalIds, ledger: W.openLedger(file), now });

test("first run: what is already valid is remembered silently, nothing alerts", () => {
  const f = tmp();
  const plan = run([row()], f);
  assert.strictEqual(plan.first, true);
  assert.deepStrictEqual(plan.alerts, []);
  assert.deepStrictEqual(Object.keys(JSON.parse(fs.readFileSync(f, "utf8"))), ["ALGO|k1"]);
});

test("first run with nothing valid still creates the ledger so the next setup alerts", () => {
  const f = tmp();
  run([], f);
  assert.ok(fs.existsSync(f));
  const plan = run([row({ key: "ALGO|new" })], f);
  assert.deepStrictEqual(plan.alerts.map((r) => r.key), ["ALGO|new"]);
});

test("a new valid setup alerts once, across restarts (the ledger is a file)", () => {
  const f = tmp();
  run([], f);
  assert.strictEqual(run([row()], f).alerts.length, 1);
  assert.strictEqual(run([row()], f).alerts.length, 0);      // the next loop
  assert.strictEqual(run([row()], f).alerts.length, 0);      // a new process reads the same file
  assert.strictEqual(J.createAlertLedger(W.fileStorage(f), "ledger", 1e9).has("ALGO|k1"), true);
});

test("no alert when the reward is below 1.5R, the setup expired, or price already hit stop or target", () => {
  const f = tmp();
  run([], f);
  const plan = run([row({ key: "a", rewardR: 1.2 }), row({ key: "b", entryTime: NOW - 3 * 3600000 }), row({ key: "c", outcome: "loss" }), row({ key: "d", outcome: "win" })], f);
  assert.deepStrictEqual(plan.alerts, []);
});

test("a setup the page already alerted (acknowledged in the ledger file) does not alert again", () => {
  const f = tmp();
  run([], f);
  const ledger = W.openLedger(f);
  ledger.add("ALGO|k1", NOW);                                 // what POST /api/watcher/ack does
  assert.strictEqual(run([row()], f).alerts.length, 0);
});

test("old ledger keys are dropped after three days", () => {
  const f = tmp();
  run([], f);
  W.openLedger(f).add("ALGO|old", NOW - 4 * 86400000);
  W.openLedger(f).add("ALGO|fresh", NOW);
  assert.strictEqual(W.openLedger(f).has("ALGO|old"), false);
});

test("every detection of today that is not in the journal is saved, once", () => {
  const f = tmp();
  const rows = [row({ key: "in-journal" }), row({ key: "new" }), row({ key: "yesterday", entryTime: NOW - 30 * 3600000 })];
  const plan = run(rows, f, new Set(["in-journal"]));
  assert.deepStrictEqual(plan.toJournal.map((r) => r.key), ["new"]);
});

test("heartbeat: alive while recent, dead when stale, stopped or missing", () => {
  assert.strictEqual(J.heartbeatFresh({ updatedAt: NOW - 30000, alive: true }, NOW, W.HEARTBEAT_MAX_MS), true);
  assert.strictEqual(J.heartbeatFresh({ updatedAt: NOW - 200000, alive: true }, NOW, W.HEARTBEAT_MAX_MS), false);
  assert.strictEqual(J.heartbeatFresh({ updatedAt: NOW - 1000, alive: false }, NOW, W.HEARTBEAT_MAX_MS), false);
  assert.strictEqual(J.heartbeatFresh(null, NOW, W.HEARTBEAT_MAX_MS), false);
});

test("heartbeat file: written with the process id and read back as fresh, then marked stopped", () => {
  const f = path.join(path.dirname(tmp()), "watcher.json");
  W.writeHeartbeat(true, { coins: 15 }, f);
  const hb = JSON.parse(fs.readFileSync(f, "utf8"));
  assert.strictEqual(hb.pid, process.pid);
  assert.strictEqual(J.heartbeatFresh(hb, Date.now(), W.HEARTBEAT_MAX_MS), true);
  W.writeHeartbeat(false, null, f);
  assert.strictEqual(J.heartbeatFresh(JSON.parse(fs.readFileSync(f, "utf8")), Date.now(), W.HEARTBEAT_MAX_MS), false);
});

test("the journal entry has the same fields the page saves, and a settled detection is closed", () => {
  const d = row({ key: "ALGO|k1", zone: { kind: "sweep" }, styleId: "killzone-sweep", points: 7 });
  const candles = Array.from({ length: 60 }, (_, i) => ({ time: NOW - (60 - i) * 300000, open: 1, high: 1.02, low: 0.98, close: 1 }));
  const open = J.buildAutoEntry(d, { now: NOW, candles5m: candles, levels: { prevDailyHigh: 2 }, rules: { fee: 0.0005 }, engineVersion: "v", berlinTime: "20/09, 11:50", result: null });
  for (const k of ["id", "coin", "tf", "time", "sess", "pattern", "dir", "grade", "entry", "stop", "target", "rewardR", "riskUsd", "status", "source", "autoJournaledAt", "detectionSnapshot", "entryCandles", "atrAtEntry", "prevDailyHigh", "prevDailyLow", "prevH4High", "prevH4Low", "prevWeekHigh", "prevWeekLow", "snapshot"]) assert.ok(k in open, k);
  assert.deepStrictEqual([open.id, open.status, open.source, open.entryCandles.length, open.prevDailyHigh, open.prevDailyLow], ["ALGO|k1", "open", "auto", 50, 2, null]);
  assert.ok(Math.abs(open.atrAtEntry - 0.04) < 1e-9);
  const closed = J.buildAutoEntry(d, { now: NOW, candles5m: candles, result: { outcome: "win", rMultiple: 1.4 } });
  assert.deepStrictEqual([closed.status, closed.outcome, closed.rMultiple, closed.dollarResult], ["closed", "win", 1.4, 35]);
});

test("the alert text names the grade, style, side, coin and the three prices", () => {
  const t = W.alertText(row());
  assert.strictEqual(t.title, "ENTRY NOW: A Killzone sweep + CHoCH Long ALGO");
  assert.match(t.body, /Entry 0\.100000, stop 0\.099000, take profit 0\.101500 \(1\.5R\)/);
});

test("command line options are read, the rest keep their defaults", () => {
  const o = W.parseArgs(["--interval", "30", "--url", "http://x:9"]);
  assert.deepStrictEqual([o.interval, o.url, o.account], [30, "http://x:9", 5000]);
});
