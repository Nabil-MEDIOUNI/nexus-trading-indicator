// Parity with the real Nexus Pine indicator. The expected values were read from TradingView
// (KRAKEN:BTCUSD, 2026-09-19) and the candles saved next to them, so this runs offline.
// To refresh: open the chart, read the table with data_get_pine_tables, update
// fixtures/nexus-table.json, then run `node cockpit/tools/parity-table.js --save`.

const test = require("node:test");
const assert = require("node:assert");
const fs = require("fs");
const path = require("path");
const E = require("../engine/market.js");

const FIX = path.join(__dirname, "fixtures");
const table = JSON.parse(fs.readFileSync(path.join(FIX, "nexus-table.json"), "utf8"));
const MINUTES = { Weekly: 10080, Daily: 1440, "4H": 240, "1H": 60, "15m": 15, "5m": 5, "1m": 1 };
const arrow = (v) => (v === 1 ? "▲" : v === -1 ? "▼" : "◆");
const load = (m) => JSON.parse(fs.readFileSync(path.join(FIX, `nexus-table.candles.${m}.json`), "utf8"));

for (const row of table.rows) {
  test(`parity: ${row.tf} internal, swing and EMA state match the Market Direction Table`, () => {
    const bars = load(MINUTES[row.tf]);
    const L = bars.length - 1;
    assert.equal(arrow(E.internalStructureSeries(bars, 1)[L].state), row.internal, "internal");
    assert.equal(arrow(E.swingStructureSeries(bars, table.pivotLength)[L].bias), row.swing, "swing");
    assert.equal(arrow(E.emaChannelSeries(bars)[L].state), row.ema, "ema");
  });
}

test("parity: Daily swing labels end with the same pivots the chart shows (a trend that flips two bars in a row must keep the flip bar's extreme)", () => {
  const s = E.swingStructureSeries(load(1440), table.pivotLength);
  const tail = s.labels.slice(-4).map((l) => `${l.text} ${l.price}`);
  assert.deepEqual(tail, ["High 81461", "HL 76236.9", "HH 82288.1", "Low 74891.5"]);
});

test("parity: 15m internal breaks are a BOS at 81377.7 followed by a ChoCH at 81211.1, as on the chart", () => {
  const bars = JSON.parse(fs.readFileSync(path.join(FIX, "nexus-btc15m-2026-09-19.candles.json"), "utf8"));
  const events = E.internalStructureSeries(bars, 1).filter((s) => s.event).slice(-2);
  assert.equal(events[0].isChoch, false);
  assert.equal(events[0].level, 81377.7);
  assert.equal(events[1].isChoch, true);
  assert.equal(events[1].level, 81211.1);
});
