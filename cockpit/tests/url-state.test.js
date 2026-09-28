const test = require("node:test");
const assert = require("node:assert");
const S = require("../web/url-state.js");

const ids = ["coin", "time", "setup", "rank", "result"];
const ctx = { coins: ["ALGO", "BTC"], sortIds: { enter: ids, open: ids, history: ids } };

test("state: an empty address is the default screen (Enter now) and writes nothing", () => {
  const st = S.parseHash("", ctx);
  assert.deepStrictEqual(st, { ...S.DEFAULTS });
  assert.strictEqual(st.view, "enter");
  assert.strictEqual(S.serialize(st), "");
});

test("state: every parameter survives a round trip", () => {
  const st = { tab: "live", view: "history", q: "sweep btc", coin: "BTC", exit: "stop", src: "missed", lesson: "slop", trade: "BTC|2026-09-20|London|k|1", tf: "1h", se: "rank.1", so: "time.-1", sh: "result.1" };
  assert.deepStrictEqual(S.parseHash(S.serialize(st), ctx), st);
  const open = { ...S.DEFAULTS, view: "open", so: "coin.1" };
  assert.deepStrictEqual(S.parseHash(S.serialize(open), ctx), open);
});

test("state: invalid or stale values fall back to the default and never throw", () => {
  const st = S.parseHash("#tab=nope&view=journaled&exit=dayend&src=scanner&coin=DOGE&tf=7m&sh=drop.table&se=zzzzzzzzzzzzzz.1&q=%00%01hi&trade=", ctx);
  assert.strictEqual(st.tab, "live");
  assert.strictEqual(st.view, "enter");      // the old Journaled list is gone
  assert.strictEqual(st.exit, "");           // there is no day end exit any more
  assert.strictEqual(st.src, "");
  assert.strictEqual(st.coin, "");           // DOGE is not on this watchlist
  assert.strictEqual(st.tf, "15m");
  assert.strictEqual(st.sh, "time.-1");
  assert.strictEqual(st.se, "rank.1");
  assert.strictEqual(st.q, "hi");            // control characters are dropped
  assert.doesNotThrow(() => S.parseHash("#%E0%A4%A", ctx));
  assert.doesNotThrow(() => S.parseHash(undefined, ctx));
});

test("state: a very long text is cut and the coin is normalised", () => {
  const st = S.parseHash("#view=history&coin=btc&q=" + "a".repeat(500), ctx);
  assert.strictEqual(st.coin, "BTC");
  assert.strictEqual(st.q.length, 80);
});

test("state: filters only count on History, the sort of a list only on that list", () => {
  assert.strictEqual(S.serialize({ view: "enter", q: "x", exit: "stop", coin: "BTC", sh: "coin.1" }), "");
  assert.strictEqual(S.serialize({ view: "history", so: "coin.1" }), "#view=history");
  assert.strictEqual(S.serialize({ view: "open", so: "coin.1" }), "#view=open&so=coin.1");
  assert.strictEqual(S.serialize({ tab: "backtest", view: "history", q: "x" }), "#tab=backtest");
  assert.strictEqual(S.serialize({ tf: "1h" }), ""); // the timeframe belongs to an open trade
  assert.strictEqual(S.serialize({ tf: "1h", trade: "A|1" }), "#trade=A%7C1&tf=1h");
});

test("state: the sort helpers", () => {
  assert.deepStrictEqual(S.parseSort("result.-1"), { id: "result", dir: -1 });
  assert.strictEqual(S.formatSort({ id: "coin", dir: 1 }), "coin.1");
  assert.strictEqual(S.formatSort({ id: "coin", dir: 0 }), "coin.1");
});

test("navigation: tabs, lists and a newly opened trade push a history entry, filters and the chart timeframe replace", () => {
  const base = { ...S.DEFAULTS };
  assert.strictEqual(S.navKind(null, base), "replace");
  assert.strictEqual(S.navKind(base, { ...base, tab: "backtest" }), "push");
  assert.strictEqual(S.navKind(base, { ...base, view: "history" }), "push");
  assert.strictEqual(S.navKind(base, { ...base, trade: "A|1" }), "push");
  assert.strictEqual(S.navKind({ ...base, trade: "A|1" }, { ...base, trade: "B|2" }), "push");
  assert.strictEqual(S.navKind({ ...base, trade: "A|1" }, { ...base, trade: "" }), "replace");
  assert.strictEqual(S.navKind(base, { ...base, q: "x" }), "replace");
  assert.strictEqual(S.navKind({ ...base, trade: "A|1" }, { ...base, trade: "A|1", tf: "1h" }), "replace");
});

test("same: missing keys count as their default", () => {
  assert.strictEqual(S.same({ view: "enter" }, { ...S.DEFAULTS }), true);
  assert.strictEqual(S.same({ view: "history" }, { ...S.DEFAULTS }), false);
});
