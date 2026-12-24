// How many markets point one way (lab/agree.js): later candles change nothing, a candle still open is not read, five of seven is the line.
const test = require("node:test"), assert = require("node:assert/strict");
const A = require("../agree.js"), E = require("../../engine/market.js"), { market, bars } = require("./made-up.js"), H4 = 14400000;

test("a market's arrow is the one of its candles closed by the moment, whatever comes later", () => {
  const b = bars(market(77, 60))["4h"], at = A.arrow(b), seen = new Set();
  for (let i = 5; i < b.length; i += 3) {
    const t = b[i].time + H4, want = E.internalStructureSeries(b.slice(0, i + 1), 1).at(-1).state;
    assert.equal(at(t), want);
    assert.equal(at(t + H4 - 1), want, "the open candle is not read");
    seen.add(want);
  }
  assert.ok(seen.has(1) && seen.has(-1));
  assert.equal(at(b[0].time), 0);
});

test("five of the seven is the line, and a sell is asked of the arrows down", () => {
  const arrows = (l) => Object.fromEntries(["BTC", "ETH", "SOL", "XRP", "DOGE", "ADA", "LTC"].map((c, i) => [c, () => l[i]]));
  assert.deepEqual(A.ask(arrows([1, 1, 1, 1, 1, -1, -1]), "BTC", 0, 1), { agree: true, own: true, known: true });
  assert.deepEqual(A.ask(arrows([1, 1, 1, 1, -1, -1, -1]), "LTC", 0, 1), { agree: false, own: false, known: true });
  assert.deepEqual(A.ask(arrows([-1, -1, -1, -1, 0, 0, 0]), "BTC", 0, -1), { agree: false, own: true, known: false });
});
