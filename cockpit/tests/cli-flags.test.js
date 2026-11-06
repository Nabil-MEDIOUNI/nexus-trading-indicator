const test = require("node:test");
const assert = require("node:assert");
const { flag } = require("../tools/cli-flags.js");

test("flag: defaults, numbers, lists and clear errors", () => {
  assert.strictEqual(flag(["--days", "200"], "days", 700, { type: "int", min: 30 }), 200);
  assert.strictEqual(flag([], "days", 700, { type: "int" }), 700);
  assert.deepStrictEqual(flag(["--coins", "BTC, ETH"], "coins", [], { type: "list", allowed: ["BTC", "ETH", "SOL"] }), ["BTC", "ETH"]);
  assert.throws(() => flag(["--days", "abc"], "days", 1, { type: "int" }), /whole number/);
  assert.throws(() => flag(["--days", "1.5"], "days", 1, { type: "int" }), /whole number/);
  assert.throws(() => flag(["--days", "5"], "days", 1, { type: "int", min: 30 }), /at least 30/);
  assert.throws(() => flag(["--days", "9999"], "days", 1, { type: "int", max: 2000 }), /at most 2000/);
  assert.throws(() => flag(["--coins", "XYZ"], "coins", [], { type: "list", allowed: ["BTC"] }), /unknown value "XYZ"/);
  assert.throws(() => flag(["--days"], "days", 1, { type: "int" }), /needs a value/);
  assert.throws(() => flag(["--days", "--seed"], "days", 1, { type: "int" }), /needs a value/);
});
