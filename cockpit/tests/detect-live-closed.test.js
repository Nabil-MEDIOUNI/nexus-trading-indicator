// D182: the live detector counts a candle as closed when its last minute is stored, not when the clock passed its end
// (XRP short, 24 Oct 20:10 Berlin: the run read the 20:05 candle before the keeper stored 20:09 and entered at the 20:08 close)
const test = require("node:test");
const assert = require("node:assert");
const { DatabaseSync } = require("node:sqlite");
const { candlesOf } = require("../tools/detect-live.js");

const MIN = 60000, T0 = Date.UTC(2026, 9, 24, 18, 0);

function store(coveredTo) {
  const db = new DatabaseSync(":memory:");
  db.exec("CREATE TABLE agg (pair TEXT, tf TEXT, t INTEGER, o REAL, h REAL, l REAL, c REAL, v REAL)");
  db.exec("CREATE TABLE m1 (pair TEXT, t INTEGER, o REAL, h REAL, l REAL, c REAL, v REAL)");
  db.exec("CREATE TABLE span (pair TEXT, source TEXT, t0 INTEGER, t1 INTEGER)");
  const put = db.prepare("INSERT INTO agg VALUES (?,?,?,?,?,?,?,?)");
  for (let t = T0 - 3 * 3600000; t <= T0 + 10 * MIN; t += 5 * MIN) put.run("XRP", "5m", t, 1, 1, 1, 1, 1);
  db.prepare("INSERT INTO span VALUES (?,?,?,?)").run("XRP", "ohlc", T0 - 3 * 3600000, coveredTo);
  return db;
}

test("a 5m candle whose last minute is not stored yet is not closed, whatever the clock says", () => {
  const now = T0 + 11 * MIN; // 20:11 Berlin, a minute after the 20:05 candle's end
  const late = candlesOf(store(T0 + 9 * MIN), "XRP", now).b5; // the keeper reached 20:09 only
  assert.strictEqual(late[late.length - 1].time, T0, "the 20:05 candle waits for its last minute");
  const ready = candlesOf(store(T0 + 10 * MIN), "XRP", now).b5;
  assert.strictEqual(ready[ready.length - 1].time, T0 + 5 * MIN, "once 20:09 is stored the candle is closed");
});

test("a store without spans keeps the clock", () => {
  const db = store(T0);
  db.exec("DROP TABLE span");
  const b5 = candlesOf(db, "XRP", T0 + 11 * MIN).b5;
  assert.strictEqual(b5[b5.length - 1].time, T0 + 5 * MIN);
});
