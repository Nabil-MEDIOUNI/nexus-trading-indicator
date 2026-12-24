// The script's words held against the chart's own drawings (lab/truth.js), on made up markets, and the check held against wrong answers
const test = require("node:test"), assert = require("node:assert/strict");
const X = require("../truth.js"), Z = require("../../engine/supply-demand.js"), W = require("../his-way.js"), { market, bars, START } = require("./made-up.js");
const FROM = START + 20 * 86400000, all = Array.from({ length: 8 }, (_, i) => bars(market(i * 911 + 5, 40)));

test("every name, bias, level and zone the script says is what the chart shows at that moment", () => {
  const got = all.map((b) => X.check({ bars: b, from: FROM }));
  assert.deepEqual(got.flatMap((g) => g.wrong), []);
  assert.ok(got.reduce((n, g) => n + g.turns, 0) > 100 && got.reduce((n, g) => n + g.orders, 0) > 5);
});

test("a wrong word is caught", () => {
  const spoil = {
    name: (e) => { e.nexus = { ...e.nexus, kind: e.nexus.kind === "bos" ? "choch" : "bos" }; },
    "bias 4h": (e) => { e.bias = { ...e.bias, "4h": -(e.bias["4h"] || 1) }; },
    level: (e) => { e.taken = ["day"]; e.low += e.dir * 1e6; },
    drawn: (e) => { if (e.place && e.place.what === "zone") e.place = { ...e.place, lo: e.place.lo + 0.013, hi: e.place.hi + 0.013 }; },
    change: (e) => { if (e.order) e.nexus = { ...e.nexus, kind: "bos" }; },
    order: (e) => { if (e.order) e.order = { ...e.order, r: 0.5 }; },
  };
  for (const [what, f] of Object.entries(spoil)) assert.ok(all.some((b) => X.check({ bars: b, from: FROM, spoil: f }).wrong.some((w) => w.what === what)), `${what} was not caught`);
});

// 24 Dec 2026: a third of the zones the script traded were never drawn, for the two asked another distance and chose another pause
test("the zones traded and the zones drawn are the same ones", () => {
  let seen = 0;
  for (const b of all) for (const [tf, ms] of [["4h", 14400000], ["1h", 3600000]]) {
    const live = W.pauses(b[tf], ms).filter((z) => z.brokenAt === null);
    for (const dir of [1, -1]) {
      const drawn = Z.open(b[tf], dir * Infinity).filter((z) => z.dir === dir).map((z) => `${z.lo} ${z.hi}`);
      for (const z of live.filter((x) => x.dir === dir && b[tf].findIndex((c) => c.time === x.end) > 15)) { seen++; assert.ok(drawn.includes(`${z.lo} ${z.hi}`), `${tf} ${z.lo} to ${z.hi} is traded and never drawn`); }
    }
  }
  assert.ok(seen > 40, `${seen} seen`);
});
