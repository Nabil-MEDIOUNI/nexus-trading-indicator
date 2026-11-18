// What the Chart's browser tests share (the chart*.spec.js files): how each test starts, opening the chart and finding a
// candle on the page.
const { openApp } = require("./fixtures");

// The e2e Kraken only has ALGO candles, so the chart starts on ALGO.
// Each chart test file runs this before every test: test.beforeEach(chartStart)
const chartStart = async ({ page }) => {
  // 2026-11-08: the rail shows its names from 1280px wide. These tests click candles at places measured for the chart's room
  // beside the icon rail, so the rail is folded to its icons, as the trader can fold it
  await page.addInitScript(() => { try { localStorage.setItem("nexusRail", "mini"); } catch (e) { /* storage blocked */ } });
  await page.addInitScript(() => { try { if (!localStorage.getItem("nexusChartView")) localStorage.setItem("nexusChartView", JSON.stringify({ coin: "ALGO", tf: "15m" })); } catch (e) { /* storage blocked */ } });
};

async function openChart(page, hash = "#tab=chart") {
  await openApp(page, { hash });
  await page.waitForFunction(() => typeof ChartView !== "undefined" && ChartView.chart && ChartView.chart.bars.length > 50);
}
// the page position of a time and a price on the chart
const at = (page, t, p) => page.evaluate(([t, p]) => { const c = ChartView.chart, r = document.getElementById("cvChart").getBoundingClientRect(); return { x: r.left + c.xOf(t), y: r.top + c.series.priceToCoordinate(p) }; }, [t, p]);
const bar = (page, i) => page.evaluate((i) => { const b = ChartView.chart.bars; return b[i < 0 ? b.length + i : i]; }, i);

module.exports = { chartStart, openChart, at, bar };
