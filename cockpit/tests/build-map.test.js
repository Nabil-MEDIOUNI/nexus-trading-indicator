// The market map builder (tools/build-map.js): a map continued as new candles arrive holds exactly what a full rebuild holds,
// and it never reads a candle whose minutes the history does not cover. Uses a temporary history built from a TradingView
// capture's candles. Run: node --test cockpit/tests/build-map.test.js
const test = require("node:test");
const assert = require("node:assert");
const fs = require("fs");
const os = require("os");
const path = require("path");
const { DatabaseSync } = require("node:sqlite");
const B = require("../tools/build-map.js");

const cap = JSON.parse(fs.readFileSync(path.join(__dirname, "fixtures", "tv", "BTCUSD-15.json"), "utf8"));
const MS = 15 * 60000;
const bars = cap.candles.slice(0, -1).map((b) => (Array.isArray(b) ? b : [b.time, b.open, b.high, b.low, b.close]));

const opened = [];
function history(dir, upTo) {
  const db = new DatabaseSync(path.join(dir, "h.sqlite"));
  opened.push(db);
  db.exec(`CREATE TABLE IF NOT EXISTS m1 (pair TEXT, t INTEGER, o REAL, h REAL, l REAL, c REAL, v REAL, n INTEGER, PRIMARY KEY (pair, t)) WITHOUT ROWID;
    CREATE TABLE IF NOT EXISTS agg (pair TEXT, tf TEXT, t INTEGER, o REAL, h REAL, l REAL, c REAL, v REAL, n INTEGER, PRIMARY KEY (pair, tf, t)) WITHOUT ROWID;
    CREATE TABLE IF NOT EXISTS span (pair TEXT, source TEXT, t0 INTEGER, t1 INTEGER); DELETE FROM agg; DELETE FROM span;`);
  const ins = db.prepare("INSERT INTO agg VALUES ('BTC','15m',?,?,?,?,?,1,1)");
  // one transaction for the candles: each insert saved alone took 7 ms, 105 s for the three histories of the first test
  db.exec("BEGIN");
  for (const b of bars) if (b[0] + MS <= upTo) ins.run(b[0], b[1], b[2], b[3], b[4]);
  db.exec("COMMIT");
  db.prepare("INSERT INTO span VALUES ('BTC','archive',?,?)").run(bars[0][0], upTo);
  return db;
}
const dump = (map) => map.prepare("SELECT id, known_at, data FROM events WHERE coin='BTC' AND tf='15m' ORDER BY id").all().map((r) => ({ ...r }));

test("a map continued as candles arrive equals a full rebuild", () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "nexus-map-"));
  try {
    const cut = bars[Math.floor(bars.length * 0.7)][0], end = bars[bars.length - 1][0] + MS;
    const quiet = () => {};
    const a = B.openMap(path.join(dir, "a.sqlite"));
    B.buildOne(history(dir, cut), a, "BTC", "15m", false, quiet); // built at 70 percent of the data
    B.buildOne(history(dir, end), a, "BTC", "15m", false, quiet); // continued when the rest arrived
    const b = B.openMap(path.join(dir, "b.sqlite"));
    B.buildOne(history(dir, end), b, "BTC", "15m", true, quiet); // built at once
    const x = dump(a), y = dump(b);
    assert.ok(y.length > 1000, `events: ${y.length}`);
    assert.deepStrictEqual(x, y);
    const sa = a.prepare("SELECT t, state FROM series WHERE coin='BTC' AND tf='15m' ORDER BY t").all().map((r) => ({ ...r }));
    const sb = b.prepare("SELECT t, state FROM series WHERE coin='BTC' AND tf='15m' ORDER BY t").all().map((r) => ({ ...r }));
    assert.deepStrictEqual(sa, sb);
    a.close(); b.close();
  } finally { while (opened.length) opened.pop().close(); fs.rmSync(dir, { recursive: true, force: true }); }
});

test("a candle whose minutes are not all covered is never read", () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "nexus-map-"));
  try {
    const upTo = bars[100][0] + MS / 2; // coverage ends in the middle of candle 100
    const got = B.candles(history(dir, upTo), "BTC", "15m", 0);
    assert.strictEqual(got[got.length - 1].time, bars[99][0]);
  } finally { while (opened.length) opened.pop().close(); fs.rmSync(dir, { recursive: true, force: true }); }
});

test("a map built when the layer column had another name is renamed in place, its events kept and not rebuilt", () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "nexus-map-"));
  try {
    const file = path.join(dir, "old.sqlite");
    const old = new DatabaseSync(file);
    old.exec(`CREATE TABLE events (coin TEXT NOT NULL, tf TEXT NOT NULL, id TEXT NOT NULL, old_name TEXT NOT NULL, kind TEXT NOT NULL,
      drawn_at INTEGER NOT NULL, known_at INTEGER NOT NULL, data TEXT NOT NULL, PRIMARY KEY (coin, tf, id)) WITHOUT ROWID;
      CREATE TABLE built (coin TEXT NOT NULL, tf TEXT NOT NULL, version TEXT NOT NULL, to_t INTEGER NOT NULL, PRIMARY KEY (coin, tf));`);
    old.prepare("INSERT INTO events VALUES ('BTC','15m','swing|15m|1|h','swing','swing',1,2,'{}')").run();
    old.prepare("INSERT INTO built VALUES ('BTC','15m','before-2026-10-03-b',5), ('ETH','15m','older',5)").run();
    old.close();
    const map = B.openMap(file);
    assert.deepStrictEqual(map.prepare("SELECT layer, kind FROM events").all().map((r) => ({ ...r })), [{ layer: "swing", kind: "swing" }]);
    const versions = map.prepare("SELECT coin, version FROM built ORDER BY coin").all().map((r) => ({ ...r }));
    assert.deepStrictEqual(versions, [{ coin: "BTC", version: B.VERSION }, { coin: "ETH", version: "older" }]); // an older build is still rebuilt
    map.close();
  } finally { while (opened.length) opened.pop().close(); fs.rmSync(dir, { recursive: true, force: true }); }
});

test("a map continued over quiet candles equals a full rebuild", () => {
  // a market with quiet candles: one 15m candle in four had no trade, so it has no candle
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "nexus-map-"));
  try {
    const quietBars = bars.filter((b, i) => i % 4 !== 1);
    const sparse = (file, upTo) => {
      const db = new DatabaseSync(path.join(dir, file));
      opened.push(db);
      db.exec(`CREATE TABLE IF NOT EXISTS m1 (pair TEXT, t INTEGER, o REAL, h REAL, l REAL, c REAL, v REAL, n INTEGER, PRIMARY KEY (pair, t)) WITHOUT ROWID;
        CREATE TABLE IF NOT EXISTS agg (pair TEXT, tf TEXT, t INTEGER, o REAL, h REAL, l REAL, c REAL, v REAL, n INTEGER, PRIMARY KEY (pair, tf, t)) WITHOUT ROWID;
        CREATE TABLE IF NOT EXISTS span (pair TEXT, source TEXT, t0 INTEGER, t1 INTEGER); DELETE FROM agg; DELETE FROM span;`);
      const ins = db.prepare("INSERT INTO agg VALUES ('BTC','15m',?,?,?,?,?,1,1)");
      db.exec("BEGIN");
      for (const b of quietBars) if (b[0] + MS <= upTo) ins.run(b[0], b[1], b[2], b[3], b[4]);
      db.exec("COMMIT");
      db.prepare("INSERT INTO span VALUES ('BTC','archive',?,?)").run(quietBars[0][0], upTo);
      return db;
    };
    const quiet = () => {};
    const end = bars[bars.length - 1][0] + MS;
    const a = B.openMap(path.join(dir, "a.sqlite"));
    opened.push(a);
    for (const share of [0.55, 0.7, 0.85]) B.buildOne(sparse("h.sqlite", bars[Math.floor(bars.length * share)][0]), a, "BTC", "15m", false, quiet);
    B.buildOne(sparse("h.sqlite", end), a, "BTC", "15m", false, quiet);
    const b = B.openMap(path.join(dir, "b.sqlite"));
    opened.push(b);
    B.buildOne(sparse("h2.sqlite", end), b, "BTC", "15m", true, quiet);
    assert.deepStrictEqual(dump(a), dump(b));
    const series = (m) => m.prepare("SELECT t, known_at, fast, slow, state FROM series WHERE coin='BTC' AND tf='15m' ORDER BY t").all().map((r) => ({ ...r }));
    assert.deepStrictEqual(series(a), series(b));
  } finally { while (opened.length) opened.pop().close(); fs.rmSync(dir, { recursive: true, force: true }); }
});

test("higher candles still to build (a stop between the minutes and them) are not read", () => {
  // the minutes reach `end`, the 15m candles from `cut` on are still to build: the candle at `cut` holds only part of
  // its minutes, so the map reads the candles before it and nothing after
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "nexus-map-"));
  try {
    const cut = bars[Math.floor(bars.length * 0.7)][0], end = bars[bars.length - 1][0] + MS;
    const db = history(dir, end);
    db.exec("DELETE FROM agg WHERE t>" + cut);
    db.prepare("UPDATE agg SET c=c*1.5, h=h*1.5 WHERE t=?").run(cut); // its first minutes only
    db.exec("CREATE TABLE meta (k TEXT PRIMARY KEY, v TEXT NOT NULL)");
    db.prepare("INSERT INTO meta VALUES (?,?)").run("agg_pending:BTC", JSON.stringify({ "15m": cut + 5 * 60000, "1h": cut }));
    const got = B.candles(db, "BTC", "15m", 0);
    assert.strictEqual(got[got.length - 1].time, bars.find((b) => b[0] < cut && b[0] + MS <= cut + 5 * 60000 && b[0] === cut - MS)[0]);
    assert.ok(got.every((b) => b.time + MS <= cut + 5 * 60000));
  } finally { while (opened.length) opened.pop().close(); fs.rmSync(dir, { recursive: true, force: true }); }
});
