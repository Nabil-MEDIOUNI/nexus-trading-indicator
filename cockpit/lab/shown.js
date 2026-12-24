// The trades the trader showed, asked of the reader (lab/liquidity.js) one by one. stdin: [{ name, dir, t, order, bars }], bars closed by
// the last moment kept. stdout: a line a trade: the stories of his side near his moment, what each had, lacked and ordered.
"use strict";
const L = require("./liquidity.js"), H = 3600000;
let s = "";
process.stdin.on("data", (x) => { s += x; }).on("end", () => {
  for (const k of JSON.parse(s)) {
    const bars = Object.fromEntries(Object.entries(k.bars).map(([tf, l]) => [tf, l.map(([time, open, high, low, close]) => ({ time, open, high, low, close }))]));
    const near = L.stories({ bars, from: k.t - 10 * H }).filter((e) => e.dir === k.dir && Math.abs(e.t - k.t) <= 3 * H);
    process.stdout.write(JSON.stringify({ name: k.name, stories: near.map((e) => ({ t: e.t, tf: e.tf, v: e.v.word, choch: e.choch.t, line: e.choch.level, point: e.point.p, taken: e.taken.map((l) => l.name), gap: e.gap && [e.gap.lo, e.gap.hi], missing: e.missing, good: e.good, order: e.order, why: e.why })) }) + "\n");
  }
});
