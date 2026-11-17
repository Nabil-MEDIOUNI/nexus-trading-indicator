// The style label of a trade: Scalping, Day trading or Swing trading, from how long it was held and nothing else.
const test = require("node:test");
const assert = require("node:assert");
const fs = require("fs");
const path = require("path");
const S = require("../engine/holding-style.js");

const MIN = 60000, H = 60 * MIN;
// Berlin time written as UTC: winter is UTC+1, summer UTC+2
const at = (iso) => Date.parse(iso);

test("under 60 minutes is Scalping, to the minute", () => {
  const t0 = at("2026-11-10T09:00:00Z");
  assert.strictEqual(S.of(t0, t0), "scalp");
  assert.strictEqual(S.of(t0, t0 + 59 * MIN), "scalp");
  assert.strictEqual(S.of(t0, t0 + 60 * MIN), "day");
});

test("under 24 hours is Day trading even across midnight, and the same Berlin day is Day trading", () => {
  const evening = at("2026-11-10T21:00:00Z"); // 22:00 Berlin
  assert.strictEqual(S.of(evening, evening + 5 * H), "day"); // closed 03:00 the next day, held 5 hours
  assert.strictEqual(S.of(evening, evening + 24 * H - MIN), "day");
  assert.strictEqual(S.of(evening, evening + 24 * H), "swing");
  assert.strictEqual(S.of(evening, evening + 9 * 24 * H), "swing");
});

test("the day is the Berlin calendar day by the real clock rules: the 25 hour day of the autumn change is one day", () => {
  // 2026-10-25: Berlin goes from summer to winter time, the day is 25 hours long (22:00 UTC to 23:00 UTC)
  const start = at("2026-10-24T22:00:00Z"), end = at("2026-10-25T22:30:00Z"); // 00:00 and 23:30 Berlin, the same day
  assert.strictEqual(end - start, 24.5 * H);
  assert.strictEqual(S.of(start, end), "day");
  // the same 24.5 hours on a normal day reach the next day: Swing trading
  const n0 = at("2026-11-09T23:00:00Z");
  assert.strictEqual(S.of(n0, n0 + 24.5 * H), "swing");
});

test("a trade with no exit has no label", () => {
  assert.strictEqual(S.of(at("2026-11-10T09:00:00Z"), null), null);
  assert.strictEqual(S.of(undefined, at("2026-11-10T09:00:00Z")), null);
  assert.strictEqual(S.of(at("2026-11-10T09:00:00Z"), at("2026-11-10T08:00:00Z")), null);
});

test("the three names, and nothing but a label: no risk, no timeframe, no cadence", () => {
  assert.deepStrictEqual(S.KEYS.map(S.name), ["Scalping", "Day trading", "Swing trading"]);
  assert.deepStrictEqual(Object.keys(S).sort(), ["DAY_UNDER_H", "KEYS", "NAMES", "SCALP_UNDER_MIN", "WHAT", "accounts", "name", "of"]);
});

test("the Accounts page by style counts closed trades and the accounts they were in", () => {
  const t0 = at("2026-11-10T09:00:00Z");
  const tr = (mins, R) => ({ orderAt: t0, exitAt: mins == null ? undefined : t0 + mins * MIN, R });
  const rows = S.accounts([
    { result: "passed", trades: [tr(10, 2), tr(30, -1), tr(300, 1.5), tr(null, undefined)] },
    { result: "failed", trades: [tr(20, -1), tr(3 * 24 * 60, -1)] },
    { result: null, trades: [] },
  ]);
  assert.deepStrictEqual(rows.map((r) => [r.key, r.trades, r.won, r.totalR, r.avgR, r.accounts, r.passed, r.failed]), [
    ["scalp", 3, 1, 0, 0, 2, 1, 1],
    ["day", 1, 1, 1.5, 1.5, 1, 1, 0],
    ["swing", 1, 0, -1, -1, 1, 0, 1],
  ]);
});

test("the thresholds are written in one file only", () => {
  // no page and no server file repeats the label's rule: they all ask this module
  const dirs = ["../web", "../server", "../tools"].map((d) => path.join(__dirname, d));
  for (const d of dirs) for (const f of fs.readdirSync(d)) {
    if (!/\.(js|py)$/.test(f)) continue;
    const src = fs.readFileSync(path.join(d, f), "utf8");
    assert.ok(!/SCALP_UNDER_MIN|DAY_UNDER_H/.test(src), `${f} repeats a threshold`);
  }
});
