// The swing labels the chart draws (engine/map-events.js drawnSwings) against the labels the real Nexus indicator drew on
// TradingView (the captures of tools/tv-capture.js): the same swing, on the same candle, at the same price. From 1H up the chart's
// own swings, below 1H the 1H swings placed on the candle inside the hour that made the extreme.
// The latest pivot may still be forming on TradingView (not confirmed yet): at most one label is only on its side.
// Run: node --test cockpit/tests/chart-swings.test.js
const test = require("node:test");
const assert = require("node:assert");
const fs = require("fs");
const path = require("path");
const C = require("../engine/map-events.js");

const DIR = path.join(__dirname, "fixtures", "tv");
const TF = { 1: "1m", 5: "5m", 15: "15m", 60: "1h", 240: "4h", D: "1d", "1D": "1d", W: "1w", "1W": "1w" };
const toBars = (rows) => rows.map((r) => ({ time: r[0], open: r[1], high: r[2], low: r[3], close: r[4] }));
const SW = ["HH", "HL", "LH", "LL", "High", "Low"];

for (const f of fs.readdirSync(DIR).filter((x) => x.endsWith(".json")).sort()) {
  const cap = JSON.parse(fs.readFileSync(path.join(DIR, f), "utf8")), tf = TF[cap.resolution];
  if (!tf || !cap.htf || !cap.htf["60"]) continue;
  test(`${cap.symbol} ${cap.resolution}: every swing label is on TradingView's candle at TradingView's price`, () => {
    const bars = toBars(cap.candles), h1 = toBars(cap.htf["60"]);
    const ours = C.drawnSwings(tf, C.events(bars, tf, ["swing"]), C.events(h1, "1h", ["swing"]), bars);
    const t0 = bars[Math.min(bars.length - 1, 150)].time, tN = bars[bars.length - 1].time;
    const key = (l) => `${l.text}@${l.t} ${l.y}`;
    const tv = new Set(cap.labels.filter((l) => SW.includes(l.text) && l.t !== null && l.t >= t0 && l.t < tN).map(key));
    const us = new Set(ours.filter((l) => l.t >= t0 && l.t < tN).map(key));
    const onlyUs = [...us].filter((k) => !tv.has(k)), onlyTv = [...tv].filter((k) => !us.has(k));
    assert.deepStrictEqual(onlyUs, [], "a label we draw that TradingView does not");
    assert.ok(onlyTv.length <= 1, `labels only TradingView has: ${onlyTv.join(" | ")}`);
    assert.ok(us.size >= (+cap.resolution === 1 || /W/.test(cap.resolution) ? 5 : 15), `labels compared: ${us.size}`); // weekly: 389 candles, few swings
    // and every label sits on the extreme of its candle
    const byT = new Map(bars.map((b) => [b.time, b]));
    for (const l of ours.filter((x) => x.t >= t0 && x.t < tN)) {
      const b = byT.get(l.t);
      assert.ok(b, `no candle at ${l.t}`);
      assert.ok(tf === "1m" || Math.abs((l.isHigh ? b.high : b.low) - l.y) <= 1e-9 * l.y || cap.resolution === "D", `${key(l)} is not on the candle's extreme`);
    }
  });
}
