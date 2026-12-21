// The lead measure of a card's near alert (tools/lead-forming.js, autolab/questioner/forming.md change 5): per market the
// plans, the market plans, the fills warned with the minutes from near to fill, the near with no fill and the fills with
// no near. Read only. Run with: npm run test:unit
"use strict";
const test = require("node:test");
const assert = require("node:assert");
const fs = require("fs");
const os = require("os");
const path = require("path");
const { spawnSync } = require("child_process");
const { DatabaseSync } = require("node:sqlite");
const H = require("./fixtures/known-history.js");
const L = require("../tools/lead-forming.js");
const R = require("../tools/condition-reader.js");
const K = require("../tools/rule-kit.js");

const MIN = 60000;
test("the counts of a hand made reading", () => {
  const ev = [
    { kind: "forming", t: 0, plan: "a" }, { kind: "near", t: 10 * MIN, plan: "a" }, { kind: "entry", t: 14 * MIN, plan: "a" },
    { kind: "forming", t: 0, plan: "b" }, { kind: "near", t: 20 * MIN, plan: "b" }, { kind: "entry", t: 21 * MIN, plan: "b" },
    { kind: "forming", t: 0, plan: "c" }, { kind: "near", t: 5 * MIN, plan: "c" }, { kind: "cancel", t: 9 * MIN, plan: "c" },
    { kind: "forming", t: 0, plan: "d", atMarket: true }, { kind: "entry", t: MIN, plan: "d" },
    { kind: "forming", t: 0, plan: "e" },
  ];
  assert.deepStrictEqual(L.measure(ev), { plans: 5, market: 1, fills: 3, warned: 2, false: 1, missed: 1, leadMedian: 2.5, leadAtLeast3: 0.5 });
  assert.deepStrictEqual(L.measure([]), { plans: 0, market: 0, fills: 0, warned: 0, false: 0, missed: 0, leadMedian: null, leadAtLeast3: null });
});

test("on a history: the reader's own events counted, and the tool prints them without writing anything", () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "nexus-lead-"));
  try {
    const built = H.build(dir), db = new DatabaseSync(built.file, { readOnly: true });
    const SW = { tf: "5m", fact: "taken", where: { key: "Asia", side: "low" } }, TP = { tf: "5m", fact: "taken", where: { key: "Asia", side: "high" } };
    const card = {
      side: "long", bind: { windows: ["London", "Out1"], weekdays: [1, 2, 3, 4, 5] },
      steps: [{ checks: [{ ref: { fact: "session" }, is: "London" }, { ref: SW, exists: true }], keep: { swept: SW } }, { checks: [{ ref: TP, exists: true }], wait: 60 }],
      entry: { ref: { kept: "swept", field: "price" }, pct: 0.25 }, stop: { ref: { kept: "swept", field: "price" }, pct: -0.1 }, target: { r: 2 }, cancel: [],
    };
    const near = { min: 60 }, got = L.market(db, "BTC", card, { from: built.from, to: built.to, near });
    const want = L.measure(R.run(K.handle(L.candlesOf(db, "BTC", built.from, built.to), built.to), card, { from: built.from, to: built.to, near }).events);
    db.close();
    assert.deepStrictEqual(got, want);
    assert.ok(got.plans > 0 && got.fills > 0 && got.warned > 0, JSON.stringify(got));
    const file = path.join(dir, "card.json");
    fs.writeFileSync(file, JSON.stringify({ name: "Sweep card", condition: card }));
    const before = fs.statSync(built.file).mtimeMs;
    const r = spawnSync(process.execPath, [path.join(__dirname, "..", "tools", "lead-forming.js"), "--card", file, "--coins", "BTC", "--to", String(built.to), "--days", String((built.to - built.from) / H.DAY), "--near", "min:60"], { env: { ...process.env, NEXUS_KRAKEN_DB: built.file }, encoding: "utf8" });
    assert.strictEqual(r.status, 0, r.stderr);
    assert.match(r.stdout, /^Sweep card, 21 days, near 60 minutes of travel\n {2}BTC: \d+ plans, \d+ at market, \d+ filled, \d+ warned \(median lead [\d.]+ minutes, \d+ percent at 3 minutes or more\), \d+ near with no fill, \d+ fills with no near\n$/);
    assert.doesNotMatch(r.stdout, /[;\u2012-\u2015]/);
    assert.strictEqual(fs.statSync(built.file).mtimeMs, before, "the history is read only");
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
});
