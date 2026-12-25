// Parity with the real Nexus indicator on TradingView: what the Cockpit draws (engine/nexus-overlay.js) must be exactly what
// the indicator drew. The fixtures are captures of TradingView (tools/tv-capture.js, 2026-09-24): the chart candles, the Nexus
// EMA values on every candle and every line, label and box it drew. To add or refresh one:
//   node cockpit/tools/tv-capture.js --symbol KRAKEN:ALGOUSD --tf 5
// Run: node --test cockpit/tests/nexus-overlay.test.js
const test = require("node:test");
const assert = require("node:assert");
const fs = require("fs");
const path = require("path");
const P = require("../tools/tv-parity.js");
const O = require("../engine/nexus-overlay.js");

const DIR = path.join(__dirname, "fixtures", "tv");
const files = fs.readdirSync(DIR).filter((f) => f.endsWith(".json")).sort();

test("there are captures for every chart timeframe and a small price coin", () => {
  for (const f of ["BTCUSD-5.json", "BTCUSD-15.json", "BTCUSD-60.json", "BTCUSD-240.json", "BTCUSD-D.json", "ALGOUSD-15.json", "BTCUSD-1.json"]) assert.ok(files.includes(f), f);
});

for (const f of files) {
  const cap = JSON.parse(fs.readFileSync(path.join(DIR, f), "utf8"));
  test(`parity ${cap.symbol} ${cap.resolution}: swings, overlay, CHoCH / BOS, sessions, levels, equal levels and EMAs match TradingView`, () => {
    const { report } = P.compare(cap);
    const bad = report.filter((r) => !r.ok).map((r) => `${r.name}: only TradingView ${r.onlyTv.slice(0, 3).join(" | ")}; only Cockpit ${r.onlyUs.slice(0, 3).join(" | ")}`);
    assert.deepStrictEqual(bad, []);
    // the comparison must have had something to compare
    const n = Object.fromEntries(report.map((r) => [r.name, r.tv]));
    assert.ok(n["swing labels"] >= (+cap.resolution === 1 || /W/.test(cap.resolution) ? 10 : 20), `swing labels compared: ${n["swing labels"]}`); // a 1m capture covers under 6 days, a weekly one has fewer swings
    assert.ok(n["previous levels"] >= 2 || ["D", "1D", "W", "1W"].includes(String(cap.resolution)), "previous levels compared"); // weekly charts draw none
    if (+cap.resolution <= 30) assert.ok(n["session boxes"] >= (+cap.resolution === 1 ? 20 : 50), "session boxes compared");
  });
}

test("the pivot of CHoCH / BOS: an equal low on the left still makes a pivot, on the right it does not (like ta.pivotlow)", () => {
  const E = require("../engine/market.js");
  const bar = (low) => ({ time: 0, open: low + 1, high: low + 2, low, close: low + 1 });
  const s = E.internalStructureSeries([bar(10), bar(9), bar(9), bar(11), { time: 0, open: 10, high: 10, low: 8, close: 8.5 }], 1);
  // bar 2 (the second 9) is the pivot low, and bar 4 closes below it: a break down
  assert.strictEqual(s[4].dir, -1);
  assert.strictEqual(s[4].pivotIdx, 2);
});

test("sessions follow the New York clock, and a session like Asia crosses midnight", () => {
  const asia = O.SETTINGS.sessions.find((s) => s.key === "Asia"), ldn = O.SETTINGS.sessions.find((s) => s.key === "London");
  assert.ok(O.inSession(Date.UTC(2026, 8, 24, 6, 0), ldn)); // 02:00 New York (summer time)
  assert.ok(!O.inSession(Date.UTC(2026, 8, 24, 9, 0), ldn));
  assert.ok(O.inSession(Date.UTC(2026, 8, 24, 3, 45), asia)); // 23:45 New York
  assert.ok(!O.inSession(Date.UTC(2026, 8, 24, 4, 0), asia)); // 00:00 New York, the end is not included
});

test("the Market Direction Table matches the one read from TradingView (KRAKEN:BTCUSD, 2026-09-19)", () => {
  const table = JSON.parse(fs.readFileSync(path.join(__dirname, "fixtures", "nexus-table.json"), "utf8"));
  const load = (m) => JSON.parse(fs.readFileSync(path.join(__dirname, "fixtures", `nexus-table.candles.${m}.json`), "utf8"));
  const series = { W: load(10080), D: load(1440), "4H": load(240), "1H": load(60), "15m": load(15), "5m": load(5), "1m": load(1) };
  const t = Math.max(...Object.values(series).map((b) => b[b.length - 1].time));
  const out = O.directionTable(series, t, { lowerLen: table.pivotLength, swingLen: table.pivotLength });
  const arrow = (v) => (v === 1 ? "▲" : v === -1 ? "▼" : "◆");
  for (const row of out.rows) {
    const want = table.rows.find((r) => r.tf === row.tf);
    assert.deepStrictEqual([arrow(row.internal), arrow(row.swing), arrow(row.ema)], [want.internal, want.swing, want.ema], row.tf);
  }
});

test("previous-period levels do not depend on the forming higher-timeframe candle being there (it can fail to load)", () => {
  const cap = JSON.parse(fs.readFileSync(path.join(DIR, "JTOUSD-15.json"), "utf8"));
  const bars = (rows) => rows.map((r) => ({ time: r[0], open: r[1], high: r[2], low: r[3], close: r[4] }));
  const chart = { tfMin: 15, candles: bars(cap.candles), h1: bars(cap.htf["60"]), h4: bars(cap.htf["240"]), d: bars(cap.htf.D), w: bars(cap.htf.W) };
  const last = chart.candles[chart.candles.length - 1].time;
  const full = O.overlay(chart).levels;
  // the same chart with the forming 4H and Daily candles missing
  const closedOnly = O.overlay(Object.assign({}, chart, { h4: chart.h4.filter((b) => b.time + 4 * 3600000 <= last), d: chart.d.filter((b) => b.time + 86400000 <= last) })).levels;
  assert.deepStrictEqual(closedOnly, full);
  assert.deepStrictEqual(full.map((l) => l.text), ["P4HH", "P4HL", "PDH", "PDL"]);
});

test("a quiet stretch before the last candle does not stretch the levels' lines", () => {
  // 25 Dec 2026: after 15 silent minutes on the 5m the lines ran 60 candles ahead instead of 20, and their names lay under the table
  const cap = JSON.parse(fs.readFileSync(path.join(DIR, "JTOUSD-15.json"), "utf8")), MIN15 = 15 * 60000;
  const bars = (rows) => rows.map((r) => ({ time: r[0], open: r[1], high: r[2], low: r[3], close: r[4] }));
  const chart = { tfMin: 15, candles: bars(cap.candles), h1: bars(cap.htf["60"]), h4: bars(cap.htf["240"]), d: bars(cap.htf.D), w: bars(cap.htf.W) };
  const n = chart.candles.length, last = chart.candles[n - 1].time, quiet = chart.candles.filter((_, i) => i !== n - 2 && i !== n - 3);
  for (const candles of [chart.candles, quiet]) for (const l of O.overlay({ ...chart, candles }).levels) assert.equal(l.t2 - last, 20 * MIN15, l.text);
});
