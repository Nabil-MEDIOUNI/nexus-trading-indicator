// The exchange's silences (engine/silences.js) on the shared cases of fixtures/silences-cases.json, the same cases
// tests/test_silences.py holds the server's reader to. Run: node --test cockpit/tests/silences.test.js
const test = require("node:test");
const assert = require("node:assert");
const fs = require("fs");
const path = require("path");
const S = require("../engine/silences.js");

const MIN = 60000;
const data = JSON.parse(fs.readFileSync(path.join(__dirname, "fixtures", "silences-cases.json"), "utf8"));
const at = (m) => data.base + m * MIN;

for (const c of data.cases) {
  test(c.name, () => {
    let got = c.eth ? S.silencesOfBoth(c.times.map(at), c.eth.map(at), at(c.from), at(c.to)) : S.silencesOf(c.times.map(at), at(c.from), at(c.to), c.minRun);
    if (c.others) got = S.unheard(got, c.others.map(at));
    assert.deepStrictEqual(got, c.expect.map(([a, b]) => [at(a), at(b)]));
  });
}

test("firstAt gives the first silence that has not ended by the minute", () => {
  const s = [[at(10), at(30)], [at(50), at(70)]];
  assert.deepStrictEqual(S.firstAt(s, at(0)), s[0]);
  assert.deepStrictEqual(S.firstAt(s, at(30)), s[0]);
  assert.deepStrictEqual(S.firstAt(s, at(31)), s[1]);
  assert.strictEqual(S.firstAt(s, at(71)), null);
});

// what a feed knows by a minute: BTC silent from minute 1 to 19, ETH silent with it from 4 to
// 8, then both silent from 22 to 24
test("cutAt keeps what was a silence by the cut: 15 minutes of BTC, or 3 of both coins", () => {
  const s = S.silencesOfBoth([0, 20, 21, 25].map(at), [0, 1, 2, 3, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20, 21, 25].map(at), at(0), at(26));
  assert.deepStrictEqual(s, [[at(1), at(19)], [at(22), at(24)]]);
  assert.deepStrictEqual(s.bothSilent, [[at(4), at(8)], [at(22), at(24)]]);
  assert.deepStrictEqual(S.cutAt(s, at(6)), [], "both silent for 2 minutes only by minute 6");
  assert.deepStrictEqual(S.cutAt(s, at(7)), [[at(4), at(6)]], "both silent for 3 minutes by minute 7");
  assert.deepStrictEqual(S.cutAt(s, at(12)), [[at(4), at(8)]], "the long BTC stretch not yet 15 minutes, its both silent part is");
  assert.deepStrictEqual(S.cutAt(s, at(16)), [[at(1), at(15)]], "15 minutes of BTC: the stretch whole");
  assert.deepStrictEqual(S.cutAt(s, at(24)), [[at(1), at(19)]], "both silent for 2 minutes only by minute 24");
  assert.deepStrictEqual(S.cutAt(s, at(25)), [[at(1), at(19)], [at(22), at(24)]]);
  // a list of the one coin reader (no bothSilent): only the 15 minute rule
  assert.deepStrictEqual(S.cutAt([[at(1), at(19)]], at(12)), []);
});
