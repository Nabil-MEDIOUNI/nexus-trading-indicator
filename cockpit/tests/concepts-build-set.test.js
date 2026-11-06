// The build of a set (research/autopsy/09_concepts/02_common/build_set.js): its steps, and a part added after a build built
// alone (task 3.12, the part LTX of rules.md 2026-11-01 15:40 point 1) without a step of the build itself, and lturn.js reading
// its own part from its arguments. Nothing is run: the steps are only listed.
//   node --test cockpit/tests/concepts-build-set.test.js
"use strict";
const test = require("node:test");
const assert = require("node:assert");
const BS = require("../research/autopsy/09_concepts/02_common/build_set.js");
const LT = require("../research/autopsy/09_concepts/02_common/lturn.js");

test("a build's steps are unchanged: master tables, events, touches, reading, random, the liquidity turn LT, the random pool", () => {
  const steps = BS.stepsOf("discovery", "BTC");
  assert.deepStrictEqual(steps.map((s) => s[0]), ["master 5m", "master 15m", "master 1h", "master 4h", "master 1d", "master 1w", "events", "touches", "reading", "random", "lturn", "random pool"]);
  const lt = steps.find((s) => s[0] === "lturn");
  assert.deepStrictEqual(lt[1].slice(1), ["discovery", "BTC"]);
  assert.strictEqual(lt[2], "concepts/discovery/lturn-BTC.json");
});

test("the part LTX is built alone: lturn.js --ltx, its own files, nothing else", () => {
  const steps = BS.partStepsOf("LTX", "discovery", "SOL");
  assert.strictEqual(steps.length, 1);
  const [name, args, out] = steps[0];
  assert.strictEqual(name, "lturn LTX");
  assert.ok(args[0].endsWith("02_common/lturn.js"));
  assert.deepStrictEqual(args.slice(1), ["discovery", "SOL", "--ltx"]);
  assert.strictEqual(out, "concepts/discovery/lturnx-SOL.json");
  assert.throws(() => BS.partStepsOf("LTQ", "discovery", "SOL"), /no part LTQ/);
  assert.deepStrictEqual(BS.argsOf(["2", "discovery", "BTC,ETH", "--part=LTX"]), { build: "2", set: "discovery", only: "BTC,ETH", part: "LTX" });
  assert.deepStrictEqual(BS.argsOf(["2", "discovery"]), { build: "2", set: "discovery", only: undefined, part: null });
});

test("lturn.js reads its part from its arguments: LT on 5m and 15m to lturn-<coin>, LTX on 1m and 4H to lturnx-<coin>", () => {
  assert.deepStrictEqual(LT.argsOf(["discovery", "BTC"]), { set: "discovery", coin: "BTC", part: "LT", tfs: ["5m", "15m"], prefix: "lturn" });
  assert.deepStrictEqual(LT.argsOf(["discovery", "BTC", "--ltx"]), { set: "discovery", coin: "BTC", part: "LTX", tfs: ["1m", "4h"], prefix: "lturnx" });
});
