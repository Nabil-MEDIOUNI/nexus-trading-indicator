// Liquidity Swings [LuxAlgo] on the Cockpit (engine/liquidity-swings.js) against what the real indicator drew on the trader's
// TradingView chart (captures of tools/tv-capture.js --study "Liquidity Swings", 2026-10-03): the same zones, levels and labels,
// on the same candles, at the same prices, with the same text. TradingView ran the indicator on a longer history, so objects
// that start in the first candles of the capture are left out (a warm-up), and so are times past the last candle.
// Run: node --test cockpit/tests/liquidity-swings.test.js
const test = require("node:test");
const assert = require("node:assert");
const fs = require("fs");
const path = require("path");
const LS = require("../engine/liquidity-swings.js");

const DIR = path.join(__dirname, "fixtures", "tv-liquidity");
const argb = (v) => { if (v == null) return null; const x = v >>> 0; return "#" + [x & 255, (x >>> 8) & 255, (x >>> 16) & 255].map((n) => n.toString(16).padStart(2, "0")).join(""); };

for (const f of fs.readdirSync(DIR).filter((x) => x.endsWith(".json")).sort()) {
  const cap = JSON.parse(fs.readFileSync(path.join(DIR, f), "utf8"));
  test(`Liquidity Swings ${cap.symbol} ${cap.resolution}: zones, levels and labels equal TradingView's`, () => {
    const bars = cap.candles.map((r) => ({ time: r[0], open: r[1], high: r[2], low: r[3], close: r[4], volume: r[5] }));
    const out = LS.liquiditySwings(bars);
    const warm = bars[300].time, last = bars[bars.length - 1].time;
    const inside = (t) => t != null && t >= warm && t < last;
    const end = (t) => (t != null && t < last ? t : "future");
    // labels: candle, price and the volume text
    const key = (l) => `${l.t} ${l.y} ${l.text}`;
    const tvL = cap.labels.filter((l) => inside(l.t)).map(key).sort(), usL = out.labels.filter((l) => inside(l.t)).map(key).sort();
    assert.deepStrictEqual(usL, tvL);
    // zones: from the swing candle, top and bottom, how far price traded in it
    const zk = (z) => `${z.t1} ${end(z.t2)} ${z.top} ${z.bottom}`;
    const tvZ = cap.boxes.filter((b) => inside(b.t1) && b.border != null && argb(b.border) !== null && (b.border >>> 24) === 0x80).map((b) => zk({ t1: b.t1, t2: b.t2, top: b.top, bottom: b.bottom })).sort();
    const usZ = out.zones.filter((z) => inside(z.t1)).map(zk).sort();
    assert.deepStrictEqual(usZ, tvZ);
    // levels: visible ones, solid until price closed through, then dashed and ended there
    const lk = (l) => `${l.t1} ${end(l.t2)} ${l.y} ${l.dashed ? "dsh" : "sol"}`;
    const tvV = cap.lines.filter((l) => inside(l.t1) && l.color != null && (l.color >>> 24) > 0).map((l) => lk({ t1: l.t1, t2: l.t2, y: l.y1, dashed: l.style === "dsh" })).sort();
    const usV = out.levels.filter((l) => inside(l.t1)).map(lk).sort();
    assert.deepStrictEqual(usV, tvV);
    assert.ok(tvL.length >= 20 && tvZ.length >= 20 && tvV.length >= 20, `compared ${tvL.length} labels, ${tvZ.length} zones, ${tvV.length} levels`);
  });
}

test("volume text like Pine's format.volume", () => {
  assert.strictEqual(LS.volText(4465.2), "4.465K");
  assert.strictEqual(LS.volText(30490), "30.49K");
  assert.strictEqual(LS.volText(1234567), "1.235M");
});
test("volume under 1000 is a whole number", () => { assert.strictEqual(LS.volText(878.395), "878"); });

// D86 (the trader, 2026-10-08, on BTCUSD 1H: "i see 4H liq and idk where are they coming from cause when i switch to 4H i
// don't see them"): a level is live only while its own line still runs past the last candle and is not dashed. A lower chart
// projects live levels only. On the BTC 4H candles of 2026-09-19 most levels that are not dashed had ended at the next pivot
// of their side long before the last candle: the port marks closed-through on the newest level of a side only, as Pine does.
test("a liquidity level is live only while its line runs past the last candle and is not dashed", () => {
  const rows = JSON.parse(fs.readFileSync(path.join(__dirname, "fixtures", "kraken-btc-240-2026-09-19.json"), "utf8"));
  const bars = rows.map((r) => ({ time: r.time, open: r.open, high: r.high, low: r.low, close: r.close, volume: r.volume }));
  const out = LS.liquiditySwings(bars), last = bars[bars.length - 1].time;
  const live = out.levels.filter((l) => l.live), ended = out.levels.filter((l) => !l.dashed && l.t2 <= last);
  assert.ok(live.length >= 1 && live.length <= 2, `live levels: ${live.length} (one side each at most)`);
  for (const l of live) { assert.ok(l.t2 > last, "a live level runs past the last candle"); assert.ok(!l.dashed); }
  assert.ok(ended.length >= 10, `levels not dashed but ended at the next pivot: ${ended.length}`);
  for (const l of ended) assert.ok(!l.live, `ended at ${new Date(l.t2).toISOString()}: not live`);
  for (const l of out.levels.filter((l) => l.dashed)) assert.ok(!l.live, "closed through: not live");
  // the rule itself, so a change to the port cannot drift from it
  for (const l of out.levels) assert.strictEqual(!!l.live, l.t2 > last && !l.dashed);
});
