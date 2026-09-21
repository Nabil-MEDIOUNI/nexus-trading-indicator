const test = require("node:test");
const assert = require("node:assert");
const S = require("../app-state.js");

const ctx = { coins: ["ALGO", "BTC"], sortIds: ["coin", "time", "grade", "r"] };

test("state: an empty address is the default screen and writes nothing", () => {
  const st = S.parseHash("", ctx);
  assert.deepStrictEqual(st, { ...S.DEFAULTS });
  assert.strictEqual(S.serialize(st), "");
});

test("state: every parameter survives a round trip", () => {
  const st = { tab: "live", view: "journaled", q: "sweep btc", outcome: "loss", coin: "BTC", trade: "BTC|2026-09-20|London|k|1", tf: "1h", sl: "time.-1", sj: "grade.1" };
  const hash = S.serialize(st);
  assert.deepStrictEqual(S.parseHash(hash, ctx), st);
});

test("state: invalid or stale values fall back to the default and never throw", () => {
  const st = S.parseHash("#tab=nope&view=x&outcome=maybe&coin=DOGE&tf=7m&sj=drop.table&sl=zzzzzzzzzzzzzz.1&q=%00%01hi&trade=", ctx);
  assert.strictEqual(st.tab, "live");
  assert.strictEqual(st.view, "live");
  assert.strictEqual(st.outcome, "");
  assert.strictEqual(st.coin, "");           // DOGE is not on this watchlist
  assert.strictEqual(st.tf, "15m");
  assert.strictEqual(st.sj, "time.-1");
  assert.strictEqual(st.sl, "time.-1");
  assert.strictEqual(st.q, "hi");           // control characters are dropped
  assert.doesNotThrow(() => S.parseHash("#%E0%A4%A", ctx));
  assert.doesNotThrow(() => S.parseHash(undefined, ctx));
});

test("state: a very long text is cut and the coin is normalised", () => {
  const st = S.parseHash("#view=journaled&coin=btc&q=" + "a".repeat(500), ctx);
  assert.strictEqual(st.coin, "BTC");
  assert.strictEqual(st.q.length, 80);
});

test("state: filters and sorts of another list are not written", () => {
  assert.strictEqual(S.serialize({ view: "live", q: "x", outcome: "win", coin: "BTC", sj: "grade.1" }), "");
  assert.strictEqual(S.serialize({ view: "journaled", sl: "grade.1" }), "#view=journaled");
  assert.strictEqual(S.serialize({ tab: "backtest", view: "journaled", q: "x" }), "#tab=backtest");
  assert.strictEqual(S.serialize({ tf: "1h" }), ""); // the timeframe belongs to an open trade
  assert.strictEqual(S.serialize({ tf: "1h", trade: "A|1" }), "#trade=A%7C1&tf=1h");
});

test("state: the sort helpers", () => {
  assert.deepStrictEqual(S.parseSort("grade.-1"), { id: "grade", dir: -1 });
  assert.strictEqual(S.formatSort({ id: "coin", dir: 1 }), "coin.1");
  assert.strictEqual(S.formatSort({ id: "coin", dir: 0 }), "coin.1");
});

test("navigation: tabs, lists and a newly opened trade push a history entry, filters and the chart timeframe replace", () => {
  const base = { ...S.DEFAULTS };
  assert.strictEqual(S.navKind(null, base), "replace");
  assert.strictEqual(S.navKind(base, { ...base, tab: "backtest" }), "push");
  assert.strictEqual(S.navKind(base, { ...base, view: "journaled" }), "push");
  assert.strictEqual(S.navKind(base, { ...base, trade: "A|1" }), "push");
  assert.strictEqual(S.navKind({ ...base, trade: "A|1" }, { ...base, trade: "B|2" }), "push");
  assert.strictEqual(S.navKind({ ...base, trade: "A|1" }, { ...base, trade: "" }), "replace");
  assert.strictEqual(S.navKind(base, { ...base, q: "x" }), "replace");
  assert.strictEqual(S.navKind({ ...base, trade: "A|1" }, { ...base, trade: "A|1", tf: "1h" }), "replace");
});

test("same: missing keys count as their default", () => {
  assert.strictEqual(S.same({ view: "live" }, { ...S.DEFAULTS }), true);
  assert.strictEqual(S.same({ view: "journaled" }, { ...S.DEFAULTS }), false);
});
