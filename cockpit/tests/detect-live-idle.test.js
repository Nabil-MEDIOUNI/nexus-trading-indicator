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

test("a graduated system's own setups file runs beside setups.json, and its trades carry the system", () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "nexus-systems-"));
  const main = path.join(dir, "setups.json"), sys = path.join(dir, "systems", "c_abcdef1234");
  fs.writeFileSync(main, JSON.stringify({ setups: [] }));
  fs.mkdirSync(sys, { recursive: true });
  const mod = path.join(sys, "rule.js");
  // an hour before the run's moment: a row outside the time the detector asked about is dropped by the rule's host
  const at = Date.UTC(2026, 10, 10) - 3600000;
  fs.writeFileSync(mod, `exports.scan = () => [{ key: '1', side: 1, orderAt: ${at}, entry: 10, stop: 9, target: 12, live: { state: 'active', since: ${at} } }];`);
  fs.writeFileSync(path.join(sys, "setups.json"), JSON.stringify({ setups: [{ key: "sabcd1234", name: "Up breaks", module: mod, system: "c_abcdef1234" }] }));
  // the rule is asked at each 5m close of the window, so the probe gives it the 5m candles of the last three hours
  const probe = `const D = require(${JSON.stringify(path.join(__dirname, "..", "tools", "detect-live.js"))}); const s = D.setupsOf(), now = Date.UTC(2026, 10, 10);
    const b5 = Array.from({ length: 36 }, (_, i) => ({ time: now - (36 - i) * 300000, open: 10, high: 11, low: 9, close: 10, volume: 1 }));
    process.stdout.write(JSON.stringify({ idle: D.idle(s), rows: D.scan("BTC", { b5, b15: [], b1h: [], htf: {} }, now, undefined, s) }));`;
  const r = spawnSync(process.execPath, ["--no-warnings", "-e", probe], { env: { ...process.env, NEXUS_SETUPS_FILE: main, NEXUS_SYSTEMS_DIR: path.join(dir, "systems") }, encoding: "utf8" });
  assert.strictEqual(r.status, 0, r.stderr);
  const got = JSON.parse(r.stdout);
  assert.strictEqual(got.idle, false, "a system's rule makes the detector run");
  assert.deepStrictEqual(got.rows.map((f) => [f.id, f.setup, f.system]), [["live|BTC|sabcd1234|1", "Up breaks", "c_abcdef1234"]]);
  fs.rmSync(dir, { recursive: true, force: true });
});

test("a system rule that hangs is stopped for the run, and another system's trade still comes through", () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "nexus-systems-"));
  const main = path.join(dir, "setups.json"), now = Date.UTC(2026, 10, 10), at = now - 3600000;
  fs.writeFileSync(main, JSON.stringify({ setups: [] }));
  const sys = (id, code) => {
    const d = path.join(dir, "systems", id);
    fs.mkdirSync(d, { recursive: true });
    fs.writeFileSync(path.join(d, "rule.js"), code);
    fs.writeFileSync(path.join(d, "setups.json"), JSON.stringify({ setups: [{ key: `s${id}`, name: id, module: path.join(d, "rule.js"), system: id }] }));
  };
  sys("c_hang000001", "exports.scan = () => { for (;;) {} };");
  sys("c_good000002", `exports.scan = () => [{ key: '1', side: 1, orderAt: ${at}, entry: 10, stop: 9, target: 12 }];`);
  const probe = `const D = require(${JSON.stringify(path.join(__dirname, "..", "tools", "detect-live.js"))}); const s = D.setupsOf(), now = ${now}, errors = [];
    const b5 = Array.from({ length: 36 }, (_, i) => ({ time: now - (36 - i) * 300000, open: 10, high: 11, low: 9, close: 10, volume: 1 }));
    const c = { b5, b15: [], b1h: [], htf: {} }, rows = [];
    for (const coin of ["BTC", "ETH", "SOL"]) rows.push(...D.scan(coin, c, now, undefined, s, errors));
    process.stdout.write(JSON.stringify({ rows: rows.map((f) => [f.coin, f.system]), errors }));`;
  const t0 = Date.now();
  const r = spawnSync(process.execPath, ["--no-warnings", "-e", probe], { env: { ...process.env, NEXUS_SETUPS_FILE: main, NEXUS_SYSTEMS_DIR: path.join(dir, "systems"), NEXUS_RULE_TIMEOUT: "1500" }, encoding: "utf8" });
  assert.strictEqual(r.status, 0, r.stderr);
  const got = JSON.parse(r.stdout);
  assert.deepStrictEqual(got.rows.sort(), [["BTC", "c_good000002"], ["ETH", "c_good000002"], ["SOL", "c_good000002"]], "the other system's trades");
  assert.ok(got.errors.some((e) => /stopped for this run/.test(e)), got.errors.join(" | "));
  assert.ok(Date.now() - t0 < 15000, "the hanging rule is tried once, not on every market");
  fs.rmSync(dir, { recursive: true, force: true });
});
