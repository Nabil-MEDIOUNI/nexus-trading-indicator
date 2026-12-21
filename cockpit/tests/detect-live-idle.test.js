// The detector runs the setups of setups.json, each read by the module it names. With no setup it answers at once and never
// opens the history. A setup's trades carry the detector's id and source, and a trade that fires while another trade of
// the coin is open is labelled, never held back.
//   node --test cockpit/tests/detect-live-idle.test.js
"use strict";
const test = require("node:test");
const assert = require("node:assert");
const fs = require("fs");
const os = require("os");
const path = require("path");
const { spawnSync } = require("child_process");
const D = require("../tools/detect-live.js");

const TOOL = path.join(__dirname, "..", "tools", "detect-live.js");

test("an empty setups file: an idle answer at once, and the history is never opened", () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "nexus-idle-"));
  const setups = path.join(dir, "setups.json");
  fs.writeFileSync(setups, JSON.stringify({ setups: [] }));
  const env = { ...process.env, NEXUS_SETUPS_FILE: setups, NEXUS_KRAKEN_DB: path.join(dir, "no-such-history.sqlite") };
  const t0 = Date.now(), r = spawnSync(process.execPath, ["--no-warnings", TOOL], { env, encoding: "utf8" });
  assert.strictEqual(r.status, 0, r.stderr);
  const got = JSON.parse(r.stdout);
  assert.deepStrictEqual(got.trades, []);
  assert.deepStrictEqual(got.errors, []);
  assert.strictEqual(got.idle, "no setup to run");
  assert.ok(Date.now() - t0 < 10000, "answers in seconds");
  assert.ok(!fs.existsSync(path.join(dir, "no-such-history.sqlite")), "the history was not opened");
  fs.rmSync(dir, { recursive: true, force: true });
});

test("a setup whose module cannot be read is said in the errors, the others still run", () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "nexus-setups-"));
  const file = path.join(dir, "setups.json");
  fs.writeFileSync(file, JSON.stringify({ setups: [{ key: "x1", name: "Missing", module: "cockpit/setups/no-such/live.js" }] }));
  const got = D.setupsOf(file);
  assert.strictEqual(got.length, 1);
  assert.ok(!got[0].mod && /x1: its module cannot be read/.test(got[0].error));
  assert.strictEqual(D.idle(got), false, "a setup in the file is not idle");
  fs.rmSync(dir, { recursive: true, force: true });
});

test("each setup's trades get the detector's id and source, and a trade fired while another is open is labelled", () => {
  const seen = [];
  const mod = {
    scan: ({ coin, now, since, setup }) => {
      seen.push({ coin, now, since, key: setup.key });
      return setup.key === "a"
        ? [{ key: "100|1", side: 1, orderAt: 100, entry: 10, stop: 9, target: 11.5, live: { state: "active", since: 100 } }]
        : [{ key: "200|1", side: 1, orderAt: 200, entry: 10.2, stop: 9.8, target: 10.8, live: { state: "entry", since: 200 } }, { side: 1 }];
    },
  };
  const setups = [{ setup: { key: "a", name: "First", n: 100, win: 0.6 }, mod }, { setup: { key: "b", name: "Second", n: 50, win: 0.55 }, mod }];
  const now = Date.UTC(2026, 10, 10), out = D.scan("BTC", {}, now, undefined, setups);
  assert.deepStrictEqual(out.map((f) => f.id), ["live|BTC|a|100|1", "live|BTC|b|200|1"], "a trade without its key is left out");
  assert.ok(out.every((f) => f.source === "live" && f.coin === "BTC"));
  assert.deepStrictEqual(out.map((f) => f.setup), ["First", "Second"]);
  assert.strictEqual(seen[0].since, now - 2 * 864e5, "two days back by default");
  const busy = out[1].busy;
  assert.ok(busy && busy.setup === "First" && busy.higherWin === false && busy.longerBacktest === false);
  assert.ok(/Another trade of this coin is open: First/.test(out[1].facts.slice(-1)[0].text));
  assert.strictEqual(out[0].busy, undefined, "the first trade is not labelled");
});

test("a setup's wakeAt becomes the detector's wake: within a day, soonest first, once each, a broken one ignored", () => {
  const now = 1797687300000, H = 3600000;
  const setups = [
    { setup: { key: "a" }, mod: { scan: () => [], wakeAt: ({ now: n }) => [n + 3 * 60000, n - 1, n + 30 * H, n + 3 * 60000] } },
    { setup: { key: "b" }, mod: { scan: () => [], wakeAt: () => [now + H] } },
    { setup: { key: "c" }, mod: { scan: () => [], wakeAt: () => { throw new Error("no"); } } },
    { setup: { key: "d" }, mod: { scan: () => [] } },
  ];
  assert.deepStrictEqual(D.wakeOf(setups, now), [now + 3 * 60000, now + H]);
});

test("a coin's candles say how far its minutes are stored, so a setup can wait for a minute not stored yet", () => {
  const { DatabaseSync } = require("node:sqlite");
  const db = new DatabaseSync(":memory:");
  db.exec("CREATE TABLE m1 (pair TEXT, t INTEGER, o REAL, h REAL, l REAL, c REAL); CREATE TABLE span (pair TEXT, t0 INTEGER, t1 INTEGER)");
  db.prepare("INSERT INTO span VALUES ('BTC', 0, ?)").run(1797687300000);
  const T = require("../tools/history-candles.js"), load = T.load;
  T.load = () => [];
  try {
    assert.strictEqual(D.candlesOf(db, "BTC", 1797687300000 + 5 * 60000).storedTo, 1797687300000);
    assert.strictEqual(D.candlesOf(db, "BTC", 1797687300000 - 60000).storedTo, 1797687300000 - 60000, "never past now");
  } finally { T.load = load; db.close(); }
});
