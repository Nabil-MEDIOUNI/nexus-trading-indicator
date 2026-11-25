// The test world's markets (tools/test-world/markets.js, PLAN.md Chapter 15 part 1): the format of the Kraken history, one
// seed one world, candles built from their own minutes, and every planted marker playing out as its answer key says.
"use strict";
const test = require("node:test");
const assert = require("node:assert");
const fs = require("fs");
const os = require("os");
const path = require("path");
const crypto = require("crypto");
const { DatabaseSync } = require("node:sqlite");
const W = require("../tools/test-world/markets.js");
const PP = require("../engine/position-play.js");

const MIN = 60000;
const dir = fs.mkdtempSync(path.join(os.tmpdir(), "nexus-test-world-"));
// Windows lets go of a closed database a moment late: the folder is removed with retries, and a leftover in the temp
// folder is never a failure
test.after(() => { try { fs.rmSync(dir, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 }); } catch {} });

const open = (file) => new DatabaseSync(file, { readOnly: true });
function digest(file) {
  const db = open(file), h = crypto.createHash("sha256");
  for (const table of ["m1", "agg", "span", "meta"]) for (const r of db.prepare(`SELECT * FROM ${table} ORDER BY 1, 2`).all()) h.update(JSON.stringify(r));
  db.close();
  return h.digest("hex");
}

test("the same seed gives the same world to the last number, another seed another world", () => {
  const a = W.build({ size: "tiny", kind: "edge", seed: 11, dir: path.join(dir, "a") });
  const b = W.build({ size: "tiny", kind: "edge", seed: 11, dir: path.join(dir, "b") });
  const c = W.build({ size: "tiny", kind: "edge", seed: 12, dir: path.join(dir, "c") });
  assert.strictEqual(digest(a.file), digest(b.file));
  assert.deepStrictEqual(a.markers, b.markers);
  assert.notStrictEqual(digest(a.file), digest(c.file));
});

test("the tables and columns of the Kraken history, and only made up market names", () => {
  const w = W.build({ size: "tiny", kind: "null", seed: 3, dir });
  const db = open(w.file);
  const sql = Object.fromEntries(db.prepare("SELECT name, sql FROM sqlite_master WHERE sql IS NOT NULL").all().map((r) => [r.name, r.sql]));
  assert.match(sql.m1, /pair TEXT NOT NULL, t INTEGER NOT NULL, o REAL NOT NULL, h REAL NOT NULL, l REAL NOT NULL, c REAL NOT NULL, v REAL NOT NULL, n INTEGER NOT NULL, PRIMARY KEY \(pair, t\)\) WITHOUT ROWID/);
  assert.match(sql.agg, /PRIMARY KEY \(pair, tf, t\)\) WITHOUT ROWID/);
  assert.ok(sql.span && sql.meta && sql.span_pair);
  const pairs = db.prepare("SELECT DISTINCT pair FROM m1").all().map((r) => r.pair);
  assert.deepStrictEqual(pairs.sort(), ["TEST-A", "TEST-B"]);
  const tfs = db.prepare("SELECT DISTINCT tf FROM agg").all().map((r) => r.tf).sort();
  assert.deepStrictEqual(tfs, ["15m", "1M", "1d", "1h", "1w", "4h", "5m"].sort());
  db.close();
});

test("every candle of every timeframe is exactly its own minutes, a week from Monday, a month from its first", () => {
  const w = W.build({ size: "tiny", kind: "hostile", seed: 5, dir });
  const db = open(w.file);
  const rows = db.prepare("SELECT t, o, h, l, c FROM m1 WHERE pair='TEST-A' ORDER BY t").all();
  for (const [tf, span] of [["5m", 5 * MIN], ["1h", 60 * MIN]]) {
    const agg = db.prepare("SELECT t, o, h, l, c FROM agg WHERE pair='TEST-A' AND tf=? ORDER BY t").all(tf);
    const byKey = new Map();
    for (const r of rows) { const k = r.t - (r.t % span); (byKey.get(k) || byKey.set(k, []).get(k)).push(r); }
    assert.strictEqual(agg.length, byKey.size, tf);
    for (const a of agg) {
      const ms = byKey.get(a.t);
      assert.strictEqual(a.o, ms[0].o);
      assert.strictEqual(a.c, ms[ms.length - 1].c);
      assert.strictEqual(a.h, Math.max(...ms.map((x) => x.h)));
      assert.strictEqual(a.l, Math.min(...ms.map((x) => x.l)));
    }
  }
  for (const r of db.prepare("SELECT t FROM agg WHERE tf='1w'").all()) assert.strictEqual(new Date(r.t).getUTCDay(), 1);
  for (const r of db.prepare("SELECT t FROM agg WHERE tf='1M'").all()) assert.strictEqual(new Date(r.t).getUTCDate(), 1);
  for (const r of rows) assert.ok(r.l <= Math.min(r.o, r.c) && r.h >= Math.max(r.o, r.c), "a candle holds its open and close");
  db.close();
});

test("every planted marker plays to its planted end with the engine's strict player", () => {
  let played = 0;
  for (const seed of [21, 22, 23]) {
    const w = W.build({ size: "tiny", kind: "edge", seed, dir });
    const db = open(w.file);
    for (const m of w.markers) {
      const bars = db.prepare("SELECT t, o, h, l, c FROM m1 WHERE pair=? AND t>=? ORDER BY t LIMIT 400").all(m.coin, m.t).map((r) => [r.t, r.o, r.h, r.l, r.c]);
      const got = PP.play(bars, { side: 1, entryTime: m.t, entry: m.entry, stop: m.stop, target: m.target, market: true }, [], { strict: true, tick: 1e-6 });
      assert.strictEqual(got.exit, m.planted === "win" ? "target" : "stop", `${m.coin} ${new Date(m.t).toISOString()} ${JSON.stringify(got)}`);
      played++;
    }
    db.close();
  }
  assert.ok(played >= 20, `enough markers to mean something: ${played}`);
});

test("a hostile world's holes are gaps in the spans, a late market and a stopped one hold no minute outside them", () => {
  const w = W.build({ size: "tiny", kind: "hostile", seed: 9, dir });
  const db = open(w.file);
  for (const h of w.hard.holes) {
    const inside = db.prepare("SELECT count(*) AS n FROM m1 WHERE pair=? AND t>=? AND t<?").get(h.pair, h.t0, h.t1).n;
    assert.strictEqual(inside, 0, "no minute in a hole");
    const covered = db.prepare("SELECT count(*) AS n FROM span WHERE pair=? AND t0<? AND t1>?").get(h.pair, h.t1, h.t0).n;
    assert.strictEqual(covered, 0, "a hole is not covered by a span: it is not known, never read as quiet");
  }
  const late = w.hard.lateStart, stop = w.hard.stop;
  assert.strictEqual(db.prepare("SELECT count(*) AS n FROM m1 WHERE pair=? AND t<?").get(late.pair, late.t).n, 0);
  assert.strictEqual(db.prepare("SELECT count(*) AS n FROM m1 WHERE pair=? AND t>=?").get(stop.pair, stop.t).n, 0);
  for (const q of w.hard.quietHours) {
    const covered = db.prepare("SELECT count(*) AS n FROM span WHERE pair=? AND t0<=? AND t1>=?").get(q.pair, q.t0, q.t1).n;
    const late2 = late.pair === q.pair && q.t0 < late.t, stopped = stop.pair === q.pair && q.t1 > stop.t;
    if (!late2 && !stopped) assert.ok(covered >= 1 || w.hard.holes.some((h) => h.pair === q.pair && h.t0 < q.t1 && h.t1 > q.t0), "a quiet hour is known: inside a span");
  }
  db.close();
});

test("the edge world plants about +0.50R a trade, the null world plants nothing", () => {
  let wins = 0, n = 0;
  for (const seed of [31, 32, 33, 34, 35, 36]) {
    const w = W.build({ size: "tiny", kind: "edge", seed, dir });
    for (const m of w.markers) { n++; if (m.planted === "win") wins++; }
  }
  const r = (3 * wins - n) / n; // +2R a win, -1R a loss
  assert.ok(n >= 40 && r > 0.1 && r < 0.9, `${wins} wins of ${n}: ${r.toFixed(2)}R a trade`);
  const z = W.build({ size: "tiny", kind: "null", seed: 31, dir });
  assert.ok(z.markers.length > 0 && z.markers.every((m) => m.planted === null));
});

test("a world measured like the trader's history gives back his numbers, within a tolerance", () => {
  const C = require("../tools/test-world/calibrate.js");
  const shape = JSON.parse(fs.readFileSync(path.join(__dirname, "..", "tools", "test-world", "shape.json"), "utf8"));
  const w = W.build({ size: "tiny", kind: "null", seed: 101, dir });
  const db = open(w.file);
  const m = C.measure(db, w.markets, w.from, w.to);
  db.close();
  const near = (got, want, tol, what) => assert.ok(Math.abs(got - want) <= tol, `${what}: ${got.toFixed(4)} against ${want} (within ${tol})`);
  near(m.minuteVol / shape.minuteVol, 1, 0.2, "a minute's typical move, as a part of his");
  near(m.session.NYAM, shape.session.NYAM, 0.2, "NY AM against the day");
  near(m.session.London, shape.session.London, 0.15, "London against the day");
  near(m.weekend, shape.weekend, 0.15, "the weekend against the weekdays");
  near(m.cluster, shape.cluster, 0.1, "one hour's move against the next");
  near(m.together, shape.together, 0.1, "markets moving together");
});
