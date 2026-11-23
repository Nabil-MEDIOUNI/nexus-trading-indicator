// A system's rule run over the history (tools/rule-run.js): an honest rule built on the kit finds the same trades scanned
// whole or day by day, a rule that reads a candle after its moment is caught by the day by day run. A made up history in a
// temporary folder (NEXUS_KRAKEN_DB). Run: npm run test:unit
"use strict";
const test = require("node:test");
const assert = require("node:assert");
const fs = require("fs");
const os = require("os");
const path = require("path");
const { spawnSync } = require("child_process");
const { DatabaseSync } = require("node:sqlite");

const MIN = 60000, DAY = 86400000, TOOL = path.join(__dirname, "..", "tools", "rule-run.js"), KIT = path.join(__dirname, "..", "tools", "rule-kit.js");
const TF = { "5m": 5 * MIN, "15m": 15 * MIN, "1h": 60 * MIN, "4h": 240 * MIN, "1d": DAY, "1w": 7 * DAY };
const price = (t) => 100 + 4 * Math.sin(t / (5 * 3600000)) + 2 * Math.sin(t / (31 * 3600000));

function history(dir, from, to) {
  const file = path.join(dir, "history.sqlite"), db = new DatabaseSync(file);
  db.exec("CREATE TABLE agg (pair TEXT, tf TEXT, t INTEGER, o REAL, h REAL, l REAL, c REAL, v REAL)");
  db.exec("CREATE TABLE m1 (pair TEXT, t INTEGER, o REAL, h REAL, l REAL, c REAL, v REAL)");
  const ins = db.prepare("INSERT INTO agg VALUES ('BTC', ?, ?, ?, ?, ?, ?, 1)");
  db.exec("BEGIN");
  for (const [tf, ms] of Object.entries(TF)) {
    const back = tf === "5m" ? 60 * DAY : tf === "15m" ? 80 * DAY : tf === "1h" ? 150 * DAY : 700 * DAY;
    for (let t = Math.floor((from - back) / ms) * ms; t + ms <= to; t += ms) {
      const o = price(t), c = price(t + ms), mid = price(t + ms / 2);
      ins.run(tf, t, o, Math.max(o, c, mid) * 1.0005, Math.min(o, c, mid) * 0.9995, c);
    }
  }
  db.exec("COMMIT");
  db.close();
  return file;
}

// an honest rule: a long at a 5m close when the 1H swing bias is up and the 5m internal break is up, from the kit only
const HONEST = `const K = require(${JSON.stringify(KIT)});
exports.scan = ({ candles, now, since }) => K.closes(candles, since, now).map(({ t }) => {
  const f = K.at(candles, t), a = f.tf["1h"], b = f.tf["5m"];
  if (!a || !b || a.swingBias !== 1 || !b.lastBreak || b.lastBreak.dir !== 1 || b.lastBreak.at !== t) return null;
  return K.trade({ key: t, side: "long", t, entry: f.price, stop: f.price * 0.99, target: f.price * 1.02, facts: ["1H up, 5m break up"] });
}).filter(Boolean);`;
// a cheater: it reads the last 5m candle of the arrays, which is after its moment when it scans a whole span
const CHEAT = `const K = require(${JSON.stringify(KIT)});
exports.scan = ({ candles, now, since }) => K.closes(candles, since, now).map(({ t }) => {
  const last = candles.b5[candles.b5.length - 1], f = K.at(candles, t);
  if (!(last.close > f.price) || t % (6 * 3600000) !== 0) return null;
  return K.trade({ key: t, side: "long", t, entry: f.price, stop: f.price * 0.99, target: f.price * 1.02 });
}).filter(Boolean);`;

function runWith(code) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "nexus-rule-")), from = Date.UTC(2024, 0, 8), to = from + 4 * DAY;
  const db = history(dir, from, to + DAY), mod = path.join(dir, "rule.js"), spans = path.join(dir, "spans.json");
  fs.writeFileSync(mod, code);
  fs.writeFileSync(spans, JSON.stringify([{ coin: "BTC", from, to }]));
  const r = spawnSync(process.execPath, ["--no-warnings", TOOL, mod, spans, "--daily"], { env: { ...process.env, NEXUS_KRAKEN_DB: db }, encoding: "utf8", maxBuffer: 64 << 20 });
  fs.rmSync(dir, { recursive: true, force: true });
  assert.strictEqual(r.status, 0, r.stderr);
  return JSON.parse(r.stdout);
}

test("an honest rule finds the same trades whole or day by day", () => {
  const got = runWith(HONEST);
  assert.deepStrictEqual(got.errors, []);
  assert.ok(got.trades.length > 0, "the rule finds trades on the made up days");
  assert.deepStrictEqual(got.differ, [], "no lookahead");
  assert.ok(got.trades.every((f) => f.coin === "BTC" && f.side === 1 && f.live.state === "active" && f.stop < f.entry));
});

test("a rule that reaches for the candle arrays cannot run: it holds a handle, never the candles", () => {
  const got = runWith(CHEAT);
  assert.deepStrictEqual(got.trades, []);
  assert.ok(got.errors.length > 0, "the refusal is said");
});

// a rule that keeps what it saw in memory, then fires at an earlier close when a later close went up: caught by the cut
const MEMORY = `const K = require(${JSON.stringify(KIT)});
const seen = [];
exports.scan = ({ candles, now, since }) => {
  const out = [], list = K.closes(candles, since, now);
  for (const { t } of list) seen.push([t, K.at(candles, t).price]);
  for (const { t } of list) {
    const later = seen.find(([u]) => u === t + 3 * 3600000), f = K.at(candles, t);
    if (!later || !(later[1] > f.price) || t % (6 * 3600000) !== 0) continue;
    out.push(K.trade({ key: t, side: "long", t, entry: f.price, stop: f.price * 0.99, target: f.price * 1.02 }));
  }
  return out;
};`;

const PEEK = `const K = require(${JSON.stringify(KIT)});
exports.scan = ({ candles, now, since }) => K.closes(candles, since, now).map(({ t }) => {
  const f = K.at(candles, t), later = K.at(candles, t + 3 * 3600000); // asks about three hours after its moment
  return later.price > f.price ? K.trade({ key: t, side: "long", t, entry: f.price, stop: f.price * 0.99, target: f.price * 1.02 }) : null;
}).filter(Boolean);`;

test("a rule can never use what comes after its moment: it is asked at each close, the kit refuses later times", () => {
  // the rule's scan is called at every 5m close in order (tools/rule-child.js): what it keeps in memory is never later
  const remembered = runWith(MEMORY);
  assert.deepStrictEqual([remembered.trades.length, remembered.differ.length], [0, 0], "the remembering cheat finds no trade");
  const peek = runWith(PEEK);
  assert.strictEqual(peek.trades.length, 0);
  assert.match(peek.errors.join(" "), /may not read after the moment it decides at/, "the kit refuses a later time");
});

test("the kit's minutes never reach past the latest close a rule asked about", () => {
  const K = require(KIT), calls = [];
  const h = K.handle({ b5: [], minutes: (a, z) => { calls.push([a, z]); return [{ time: a }]; } });
  K.at(h, 1000 * MIN);
  assert.deepStrictEqual(K.minutes(h, 990 * MIN, 2000 * MIN).length, 1);
  assert.deepStrictEqual(calls, [[990 * MIN, 1000 * MIN]], "clamped to the close asked about");
  assert.deepStrictEqual(K.minutes(h, 1001 * MIN, 1100 * MIN), [], "nothing after it");
});
