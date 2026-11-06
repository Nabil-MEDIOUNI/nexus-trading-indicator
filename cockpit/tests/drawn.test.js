// Nothing is read that the chart does not draw (D111; the trader, 2026-10-11: "we need sustainable solution that check all
// indicators in all timeframes making sure all being drawn correctly and no bugs"). The entry read (engine/entry-state.js) is
// what Claude and the checklist are told; engine/drawn.js is what a timeframe's chart draws. On every captured timeframe, 1m to
// Weekly, at many moments: every FVG, Liquidity Swings level and S/R channel the read states is one the chart draws then.
// Found on the SOL review of 5 Oct: the read put price inside a Daily FVG the Daily chart no longer drew (price had come back
// into it). Run: node --test cockpit/tests/drawn.test.js
const test = require("node:test");
const assert = require("node:assert");
const fs = require("fs");
const path = require("path");
const ES = require("../engine/entry-state.js");
const D = require("../engine/drawn.js");

const MIN = 60000;
const CAPS = { "1": ["1m", 1], "5": ["5m", 5], "15": ["15m", 15], "60": ["1h", 60], "240": ["4h", 240], D: ["1d", 1440], W: ["1w", 10080] };
const dir = path.join(__dirname, "fixtures", "tv");
const files = fs.readdirSync(dir).filter((f) => /-(1|5|15|60|240|D|W)\.json$/.test(f));
const load = (f) => JSON.parse(fs.readFileSync(path.join(dir, f), "utf8")).candles.map((r) => ({ time: r[0], open: r[1], high: r[2], low: r[3], close: r[4], volume: r[5] || 1 }));
const same = (a, b) => Math.abs(a - b) <= Math.abs(b) * 1e-7;

test("the captures cover every timeframe from 1m to Weekly", () => {
  const got = new Set(files.map((f) => f.match(/-(\w+)\.json$/)[1]));
  for (const k of Object.keys(CAPS)) assert.ok(got.has(k), `a capture of ${k}`);
});

for (const f of files) {
  const [tf, mins] = CAPS[f.match(/-(\w+)\.json$/)[1]], ms = mins * MIN, bars = load(f);
  test(`${f}: every gap, level and channel the entry read states is drawn on the ${tf} chart at that moment`, () => {
    let checked = 0;
    for (let k = 0; k < 30; k++) {
      const i = 120 + Math.floor((k * (bars.length - 125)) / 30), at = bars[i].time + ms, price = bars[i].close;
      const s = ES.frame(bars, ms, at, price); if (!s) continue;
      const closed = bars.filter((b) => b.time + ms <= at);
      const when = new Date(at).toISOString();
      // FVG: the chart's rule (its settings' defaults) on the candles closed by the moment
      const gaps = D.fvgShown(closed, ms, { now: at, price });
      for (const [side, z] of Object.entries(s.fvg)) if (z) {
        assert.ok(gaps.some((g) => same(g.lo, z.lo) && same(g.hi, z.hi)), `${tf} ${when}: the read's FVG ${side} ${z.lo} to ${z.hi} is not drawn`);
        assert.strictEqual(z.touched, false, `${tf} ${when}: a gap price came back into is not drawn`);
        checked++;
      }
      // Liquidity Swings: the levels the chart draws, live ones
      const levels = D.liquidityShown(closed);
      // D133: the swept ones too (the pine's line runs on until a close, the read says the sweep)
      for (const [side, x] of [["above", s.liquidity.above], ["below", s.liquidity.below], ...s.liquidity.swept.map((x) => ["swept", x])]) if (x) { assert.ok(levels.some((l) => same(l.y, x.price)), `${tf} ${when}: the read's level ${side} ${x.price} is not drawn`); checked++; }
      // S/R channels: the channels the chart draws
      const ch = D.srShown(closed);
      for (const [side, c] of Object.entries(s.sr)) if (c) { assert.ok(ch.some((x) => same(x.top, c.top) && same(x.bottom, c.bottom)), `${tf} ${when}: the read's S/R ${side} ${c.bottom} to ${c.top} is not drawn`); checked++; }
    }
    assert.ok(checked > 0, "something was read and checked");
  });
}

test("the chart's FVG settings and engine/drawn.js have one set of defaults", () => {
  const src = fs.readFileSync(path.join(__dirname, "..", "web", "indicators.js"), "utf8");
  const def = (id) => { const m = src.match(new RegExp(`id: "${id}"[^}]*def: ([^,]+),`)); return m && JSON.parse(m[1]); };
  assert.deepStrictEqual({ fresh: def("fvg_fresh"), minAtr: def("fvg_minAtr"), perSide: def("fvg_maxPerSide"), htfPerSide: def("fvg_htfPerSide") }, { fresh: D.FVG.fresh, minAtr: D.FVG.minAtr, perSide: D.FVG.perSide, htfPerSide: D.FVG.htfPerSide });
});

test("the chart draws from engine/drawn.js: no second copy of the FVG rule in nexus-chart.js", () => {
  const src = fs.readFileSync(path.join(__dirname, "..", "web", "nexus-chart.js"), "utf8");
  assert.ok(/NexusDrawn\.fvgShown\(/.test(src), "the chart's FVGs come from NexusDrawn.fvgShown");
  assert.ok(!/NexusFvg\.active\(/.test(src), "no NexusFvg.active of its own");
});
