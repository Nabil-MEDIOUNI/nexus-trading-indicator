// His take or skip of each Live alert (web/live-choices.js): which rows he can still choose on, the setup's record said in
// words read only from the server's numbers, the score's rows in R, and the head cell's lines. Every text it says comes
// through plainText unchanged: no semicolon, no dash. Run with: npm run test:unit
"use strict";
const test = require("node:test");
const assert = require("node:assert");
const fs = require("fs");
const path = require("path");
const vm = require("vm");
const C = require("../web/live-choices.js");

const ctx = { window: {} };
vm.createContext(ctx);
const src = fs.readFileSync(path.join(__dirname, "..", "web", "ui-kit.js"), "utf8");
vm.runInContext(src.slice(src.indexOf("// ---- text the application shows"), src.indexOf("const esc = (s) => escRaw")), ctx);
const plain = ctx.window.NexusText.plainText;

const row = (state, o) => ({ id: "live|BTC|k|1|1", source: "live", coin: "BTC", side: 1, live: { state }, ...o });

test("only an open alert can be chosen: near, setting up or its order waiting, never one in trade, ended or closed", () => {
  for (const st of ["near", "forming", "entry"]) assert.strictEqual(C.canChoose(row(st)), true, st);
  for (const st of ["active", "closed", "expired"]) assert.strictEqual(C.canChoose(row(st)), false, st);
  assert.strictEqual(C.canChoose(row("entry", { result: { R: -1 } })), false); // played already
  assert.strictEqual(C.canChoose(row("forming", { source: "backtest" })), false); // a backtest trade is no alert
  assert.strictEqual(C.canChoose(null), false);
  // a proposal that filled before he confirmed it can still be confirmed late, never one he confirmed or one that ended
  const filled = (book, o) => row("active", { book, ...o });
  assert.strictEqual(C.canChoose(filled({ book: "proposed" })), true);
  assert.strictEqual(C.canChoose(filled({ book: "proposed", confirmed: true })), false);
  assert.strictEqual(C.canChoose(filled({ book: true, confirmed: true })), false);
  assert.strictEqual(C.canChoose(filled({ book: "proposed" }, { result: { R: 1.5 } })), false);
});

test("an order to cancel is said first in the head's cell, as a warning", () => {
  const c = C.cell({ calls: [{}], groups: null, toCancel: [{ id: "a", why: "x" }] }, 2);
  assert.deepStrictEqual([c.sub, c.warn], ["1 order to cancel", true]);
  assert.strictEqual(C.cell({ calls: [], toCancel: [] }, 2).warn, false);
});

test("the record says the count, the wins, the mean and its range, and which record it is", () => {
  const rec = { by: "setup", name: "k1", family: "London: Asia break", backtest: { n: 412, won: 251, meanR: 0.123, lowR: 0.031, highR: 0.215 }, forward: { n: 0, won: 0, meanR: null } };
  assert.deepStrictEqual(C.recordLines(rec), [
    "This setup's record",
    "Backtest: 412 trades, 251 won, mean +0.12R. The mean stands between +0.03R and +0.21R 90 times in 100.",
    "Forward test: no closed trade yet.",
  ]);
  const fam = { by: "family", name: "London: Asia break", family: "London: Asia break", backtest: { n: 1, won: 0, meanR: -1, lowR: null, highR: null }, forward: { n: 3, won: 1, meanR: -0.2, lowR: -1.1, highR: 0.7 } };
  assert.deepStrictEqual(C.recordLines(fam), [
    "Its family's record (no backtest trade carries this setup's key)",
    "Backtest: 1 trade, 0 won, mean -1.00R. One trade has no range.",
    "Forward test: 3 trades, 1 won, mean -0.20R. The mean stands between -1.10R and +0.70R 90 times in 100.",
  ]);
  for (const l of [...C.recordLines(rec), ...C.recordLines(fam)]) assert.strictEqual(plain(l), l);
  assert.deepStrictEqual(C.recordLines(null), []);
});

test("the score's rows are taken, skipped, not chosen and every alert, in R, a group with nothing closed has no mean", () => {
  const groups = {
    taken: { n: 2, entered: 1, played: 1, won: 1, R: 1.5, meanR: 1.5 },
    skipped: { n: 3, entered: 2, played: 2, won: 0, R: -2, meanR: -1 },
    cancelled: { n: 1, entered: 1, played: 1, won: 1, R: 1.5, meanR: 1.5 },
    unchosen: { n: 1, entered: 0, played: 0, won: 0, R: 0, meanR: null },
    all: { n: 6, entered: 3, played: 3, won: 1, R: -0.5, meanR: -0.167 },
  };
  const rows = C.scoreRows(groups);
  assert.deepStrictEqual(rows.map((r) => r.word), ["Taken", "Skipped", "Taken, then cancelled", "Not chosen", "Every alert"]);
  assert.deepStrictEqual(rows.map((r) => [r.n, r.played, r.R, r.meanR]), [[2, 1, 1.5, 1.5], [3, 2, -2, -1], [1, 1, 1.5, 1.5], [1, 0, 0, null], [6, 3, -0.5, -0.167]]);
  assert.deepStrictEqual(C.scoreRows(null), []);
});

test("the head's cell says how many choices, how many alerts wait, and each group's R once one closed", () => {
  const none = C.cell({ calls: [], groups: null }, 0);
  assert.deepStrictEqual([none.big, none.sub], ["No choice yet", "No alert waits"]);
  assert.deepStrictEqual(none.rows.map((r) => r[1]), ["none", "none", "none"]);
  const ans = { calls: [{}, {}, {}], groups: { taken: { n: 1, played: 0, R: 0 }, skipped: { n: 2, played: 2, R: -2 }, all: { n: 4, played: 3, R: 0.5 } } };
  const c = C.cell(ans, 1);
  assert.deepStrictEqual([c.big, c.sub], ["3 choices", "1 alert to choose"]);
  assert.deepStrictEqual(c.rows, [["Taken", "1, none closed yet", ""], ["Skipped, what they did", "2, -2.00R", "down"], ["Every alert", "4, +0.50R", "up"]]);
  for (const s of [c.big, c.sub, ...c.rows.map((r) => r[1])]) assert.strictEqual(plain(s), s);
});
