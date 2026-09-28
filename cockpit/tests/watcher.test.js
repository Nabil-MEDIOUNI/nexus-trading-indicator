// The background watcher's decisions, with a temp folder and no network: who alerts, the file ledger, the heartbeat and what gets saved.
const test = require("node:test");
const assert = require("node:assert");
const fs = require("fs");
const os = require("os");
const path = require("path");
const J = require("../engine/journal-rules.js");
const W = require("../tools/watcher.js");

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
  const context = { levels: { prevDayHigh: 2, prevDayLow: null } };
  const open = J.buildAutoEntry(d, { now: NOW, candles5m: candles, context, rules: { fee: 0.0005 }, engineVersion: "v", berlinTime: "20/09, 11:50", result: null });
  for (const k of ["id", "coin", "tf", "time", "sess", "pattern", "dir", "grade", "entry", "stop", "target", "rewardR", "riskUsd", "status", "source", "autoJournaledAt", "detectionSnapshot", "entryCandles", "atrAtEntry", "prevDailyHigh", "prevDailyLow", "prevH4High", "prevH4Low", "prevWeekHigh", "prevWeekLow", "snapshot", "context"]) assert.ok(k in open, k);
  assert.deepStrictEqual([open.id, open.status, open.source, open.entryCandles.length, open.prevDailyHigh, open.prevDailyLow], ["ALGO|k1", "open", "auto", 50, 2, null]);
  assert.ok(Math.abs(open.atrAtEntry - 0.04) < 1e-9);
  // Only candles that closed before the entry are saved, never the ones after it (the entry is the close of the 5m confirmation).
  assert.ok(open.entryCandles.every((b) => b.time + 300000 <= J.confirmedAtMs(d)));
  const closed = J.buildAutoEntry(d, { now: NOW, candles5m: candles, result: { outcome: "win", rMultiple: 1.4 } });
  assert.deepStrictEqual([closed.status, closed.outcome, closed.rMultiple, closed.dollarResult], ["closed", "win", 1.4, 35]);
});

test("the alert text names the rank, grade, style, side, coin, the three prices and why this rank", () => {
  const t = W.alertText(row({ rank: 2, rankWhy: "+0.05R expected: A Killzone sweep + CHoCH in London, 400 similar trades." }));
  assert.strictEqual(t.title, "ENTER NOW #2: A Killzone sweep + CHoCH Long ALGO");
  assert.match(t.body, /Entry 0\.100000, stop 0\.099000, take profit 0\.101500 \(1.5R\)\. \+0\.05R expected/);
});

test("one trade per coin: a new setup on a coin with an open trade is blocked and never alerts; a trade you took is never blocked", () => {
  const journal = [
    { id: "ALGO|open", coin: "ALGO", status: "open", source: "auto", time: NOW - 3 * 3600000, tf: "5m", snapshot: { sweepTime: NOW - 3 * 3600000 } },
    { id: "BTC|mine", coin: "BTC", status: "open", source: "manual", time: NOW - 20 * 60000, tf: "5m", snapshot: {} },
  ];
  const rows = [row({ key: "ALGO|new" }), row({ key: "BTC|older", coin: "BTC", entryTime: NOW - 3 * 3600000 })];
  const b = W.blockedKeys({ rows, journal, fiveOf: () => [], now: NOW });
  assert.strictEqual(b.get("ALGO|new"), "ALGO|open", "ALGO has an open trade from three hours ago");
  assert.strictEqual(b.has("BTC|mine"), false, "a trade you took is never blocked");
  const ledger = { isFirstRun: () => false, has: () => false, add() {} };
  assert.strictEqual(W.decide({ rows: [row({ key: "ALGO|new" })], journalIds: new Set(), ledger, now: NOW, blocked: b }).alerts.length, 0);
  // another coin, or the same coin once the earlier trade has closed, alerts
  assert.strictEqual(W.decide({ rows: [row({ key: "ETH|new", coin: "ETH" })], journalIds: new Set(), ledger, now: NOW, blocked: b }).alerts.length, 1);
  const closed = [Object.assign({}, journal[0], { status: "closed", resolvedTime: NOW - 2 * 3600000, closedAt: (NOW - 2 * 3600000) / 1000 })];
  assert.strictEqual(W.blockedKeys({ rows: [row({ key: "ALGO|new" })], journal: closed, fiveOf: () => [], now: NOW }).size, 0);
});

test("a setup whose price has moved away from its entry does not alert", () => {
  const ledger = { isFirstRun: () => false, has: () => false, add() {} };
  const r = row({ key: "ALGO|far" });
  const near = W.decide({ rows: [r], journalIds: new Set(), ledger, now: NOW, blocked: new Map(), priceOf: () => r.entry });
  assert.strictEqual(near.alerts.length, 1);
  const risk = Math.abs(r.entry - r.stop), far = W.decide({ rows: [r], journalIds: new Set(), ledger, now: NOW, blocked: new Map(), priceOf: () => r.entry + r.dir * risk });
  assert.strictEqual(far.alerts.length, 0, "a full R beyond the entry is chasing");
});

test("the watcher reads --no-candidates", () => {
  assert.strictEqual(W.parseArgs(["--no-candidates"]).noCandidates, true);
  assert.strictEqual(W.parseArgs([]).noCandidates, undefined);
  assert.strictEqual(W.parseArgs(["--no-candidates", "--interval", "30"]).interval, 30);
});

test("the watcher reads --no-draw", () => {
  assert.strictEqual(W.parseArgs(["--no-draw"]).noDraw, true);
  assert.strictEqual(W.parseArgs([]).noDraw, undefined);
});

test("command line options are read, the rest keep their defaults", () => {
  const o = W.parseArgs(["--interval", "30", "--url", "http://x:9"]);
  assert.deepStrictEqual([o.interval, o.url, o.account], [30, "http://x:9", 5000]);
});

// A second `npm run watch` must refuse to start instead of racing the first one on the same alert ledger (two schedulers can
// double an alert or miss one). The lock is the same heartbeat file the page reads, at the same freshness threshold.
test("lockStatus: a fresh, alive heartbeat locks; a stale or dead one does not", () => {
  const f = path.join(fs.mkdtempSync(path.join(os.tmpdir(), "nexus-lock-")), "watcher.json");
  const alive = () => true; // the pid check is injected here so the test never depends on a real OS process table
  assert.deepStrictEqual(W.lockStatus(f, NOW, alive), { locked: false }); // no file yet: nothing running
  fs.writeFileSync(f, JSON.stringify({ pid: 123, alive: true, updatedAt: NOW - 1000 }));
  const locked = W.lockStatus(f, NOW, alive);
  assert.strictEqual(locked.locked, true);
  assert.strictEqual(locked.pid, 123);
  fs.writeFileSync(f, JSON.stringify({ pid: 123, alive: true, updatedAt: NOW - W.HEARTBEAT_MAX_MS - 1 }));
  assert.strictEqual(W.lockStatus(f, NOW, alive).locked, false, "a heartbeat older than the threshold is a dead process, not a lock");
  fs.writeFileSync(f, JSON.stringify({ pid: 123, alive: false, updatedAt: NOW - 1000 }));
  assert.strictEqual(W.lockStatus(f, NOW, alive).locked, false, "a graceful stop (alive: false) never locks, even if fresh");
  fs.writeFileSync(f, "not json");
  assert.strictEqual(W.lockStatus(f, NOW, alive).locked, false, "a corrupt file is treated as nothing running, not a permanent lock");
});

// A hard kill (Task Manager, a crash, a power loss) skips every exit handler, so the heartbeat file still says alive: true for
// up to HEARTBEAT_MAX_MS after the process is really gone. Without a pid check, a restart in that window would be refused for
// no reason the trader could fix except waiting: this is the bug hit live once this session, fixed here.
test("lockStatus: a fresh heartbeat whose pid is no longer a real process does not lock", () => {
  const f = path.join(fs.mkdtempSync(path.join(os.tmpdir(), "nexus-lock-")), "watcher.json");
  fs.writeFileSync(f, JSON.stringify({ pid: 999999, alive: true, updatedAt: NOW - 1000 }));
  assert.strictEqual(W.lockStatus(f, NOW, () => false).locked, false);
  assert.strictEqual(W.lockStatus(f, NOW, () => true).locked, true, "a fresh heartbeat with a live pid still locks");
});

test("writeHeartbeat carries a scan failure through as extra fields, for the page to show", () => {
  const f = path.join(fs.mkdtempSync(path.join(os.tmpdir(), "nexus-lock-")), "watcher.json");
  W.writeHeartbeat(true, { coins: 15, lastError: "Kraken timed out", lastErrorAt: NOW }, f);
  const h = JSON.parse(fs.readFileSync(f, "utf8"));
  assert.strictEqual(h.alive, true);
  assert.strictEqual(h.lastError, "Kraken timed out");
  assert.strictEqual(h.lastErrorAt, NOW);
});

// The lock in practice: a second `npm run watch` started a moment after the first must refuse, not race it. A pure test of
// lockStatus() alone would not catch this: the bug this guards against was the gap between process start and the first
// heartbeat write, during which two processes could both see "nothing running" (a full scan can take longer than that gap).
test("a watcher started a moment after another one refuses to run alongside it", { timeout: 10000 }, async () => {
  const { spawn } = require("child_process");
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "nexus-watch-race-"));
  const env = Object.assign({}, process.env, { NEXUS_JOURNAL_DIR: dir });
  // port 1: nothing answers there, so once past the lock check a real scan fails fast on its first network call instead of
  // reaching out to live Kraken (this test only cares about the lock, not the scan, and must not depend on the network).
  const args = ["../tools/watcher.js", "--no-candidates", "--no-draw", "--no-stream", "--url", "http://127.0.0.1:1"];
  // Read whatever a child has printed so far, then kill it outright (SIGKILL): once past the network-touching part of startup a
  // watcher only stops gracefully after its current tick resolves, which the test must not wait on.
  const capture = (child) => { let out = ""; child.stdout.on("data", (d) => (out += String(d))); return { child, text: () => out }; };
  const a = capture(spawn(process.execPath, args, { cwd: __dirname, env, stdio: ["ignore", "pipe", "ignore"] }));
  await new Promise((r) => setTimeout(r, 250)); // long enough for A's startup heartbeat, short enough that a real scan has not finished
  const b = capture(spawn(process.execPath, args, { cwd: __dirname, env, stdio: ["ignore", "pipe", "ignore"] }));
  await new Promise((r) => setTimeout(r, 400)); // B has had time to hit the lock check and print its refusal, if it was going to
  const [outA, outB] = [a.text(), b.text()];
  a.child.kill("SIGKILL"); b.child.kill("SIGKILL");
  assert.match(outA, /Nexus watcher started/);
  assert.match(outB, /Another watcher is already running/);
  assert.doesNotMatch(outB, /Nexus watcher started/);
});
