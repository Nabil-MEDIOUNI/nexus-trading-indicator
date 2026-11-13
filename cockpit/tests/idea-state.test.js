// The chart state answered from memory (cockpit/research/ideas/lib/state.js): for a run that asks it thousands of times it
// must be the tool's own answer (tools/entry-state.js), moment for moment, and a question it cannot answer goes to the tool.
// Run: npm run test:unit
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("fs");
const os = require("os");
const path = require("path");
const { DatabaseSync } = require("node:sqlite");
const TOOL = require("../tools/entry-state.js");
const S = require("../research/ideas/lib/state.js");

const cap = JSON.parse(fs.readFileSync(path.join(__dirname, "fixtures", "tv", "BTCUSD-60.json"), "utf8"));
const bars = cap.candles.map((r) => ({ time: r[0], open: r[1], high: r[2], low: r[3], close: r[4], volume: r[5] || 1 }));
const H = 3600000, M = 60000;

// a small history: the capture's 1h candles, and 4h, 15m and 1m candles made from them
function history() {
  const file = path.join(fs.mkdtempSync(path.join(os.tmpdir(), "state-")), "h.sqlite"), db = new DatabaseSync(file);
  db.exec("CREATE TABLE m1 (pair TEXT, t INTEGER, o REAL, h REAL, l REAL, c REAL, v REAL); CREATE TABLE agg (pair TEXT, tf TEXT, t INTEGER, o REAL, h REAL, l REAL, c REAL, v REAL);");
  const agg = db.prepare("INSERT INTO agg VALUES (?,?,?,?,?,?,?,?)"), m1 = db.prepare("INSERT INTO m1 VALUES (?,?,?,?,?,?,?)");
  db.exec("BEGIN");
  for (const b of bars) {
    agg.run("BTC", "1h", b.time, b.open, b.high, b.low, b.close, b.volume);
    for (let k = 0; k < 4; k++) agg.run("BTC", "15m", b.time + k * 15 * M, b.open, b.high, b.low, b.close, b.volume / 4);
  }
  for (let i = 0; i + 3 < bars.length; i += 4) { const x = bars.slice(i, i + 4); agg.run("BTC", "4h", x[0].time, x[0].open, Math.max(...x.map((b) => b.high)), Math.min(...x.map((b) => b.low)), x[3].close, x.reduce((s, b) => s + b.volume, 0)); }
  for (const b of bars.slice(-80)) for (let k = 0; k < 60; k++) m1.run("BTC", b.time + k * M, b.open, b.high, b.low, b.close, b.volume / 60);
  db.exec("COMMIT"); db.close();
  return file;
}

test("the state from memory is the tool's own state, at 12 moments", () => {
  const file = history(), db = new DatabaseSync(file, { readOnly: true });
  try {
    const from = bars[bars.length - 60].time, to = bars[bars.length - 1].time + H, read = S.reader(db, "BTC", from, to);
    for (let k = 0; k < 12; k++) {
      const b = bars[bars.length - 58 + k * 4], at = b.time + 17 * M, price = k % 2 ? b.close : null;
      // the reader sends a call with a file to the tool, so its own answer is asked without one
      assert.deepEqual(read("BTC", at, price, undefined), TOOL.entryState("BTC", at, price, file), new Date(at).toISOString());
    }
  } finally { db.close(); fs.rmSync(path.dirname(file), { recursive: true, force: true }); }
});

test("the caller's own 1m candles are used as they are", () => {
  const file = history(), db = new DatabaseSync(file, { readOnly: true });
  try {
    const from = bars[bars.length - 40].time, to = bars[bars.length - 1].time + H;
    const m1 = db.prepare("SELECT t, o, h, l, c, v FROM m1 WHERE pair='BTC' ORDER BY t").all().map((r) => ({ time: r.t, open: r.o, high: r.h, low: r.l, close: r.c, volume: r.v }));
    const at = bars[bars.length - 10].time + 5 * M;
    assert.deepEqual(S.reader(db, "BTC", from, to, m1)("BTC", at, null, undefined), TOOL.entryState("BTC", at, null, file));
  } finally { db.close(); fs.rmSync(path.dirname(file), { recursive: true, force: true }); }
});

test("use() puts the reader in the tool's place and gives the tool back", () => {
  const file = history(), db = new DatabaseSync(file, { readOnly: true }), own = TOOL.entryState;
  try {
    const stop = S.use(db, "BTC", bars[bars.length - 40].time, bars[bars.length - 1].time + H);
    assert.notEqual(TOOL.entryState, own);
    // a call with a file of its own, and a call for a moment outside what was read, go to the tool
    const at = bars[bars.length - 10].time;
    assert.deepEqual(TOOL.entryState("BTC", at, null, file), own("BTC", at, null, file));
    stop();
    assert.equal(TOOL.entryState, own);
  } finally { db.close(); fs.rmSync(path.dirname(file), { recursive: true, force: true }); }
});
