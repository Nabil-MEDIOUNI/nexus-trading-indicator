// What the Chart's browser tests share (the chart*.spec.js files): how each test starts, opening the chart and finding a
// candle on the page.
const { openApp } = require("./fixtures");

// The e2e Kraken only has ALGO candles, so the chart starts on ALGO.
// Each chart test file runs this before every test: test.beforeEach(chartStart)
const chartStart = async ({ page }) => {
  // These tests click candles at places measured for the chart's room beside the icon rail. Since 2026-11-18 that is the
  // rail's default: set here as well, so a test stays right whatever the default becomes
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

// the replay bar: the clock and the speed on the screen, every control whole, none touching, none over the chart
const barFaults = (page) => page.evaluate(() => {
  const bar = document.getElementById("cvReplayBar"), R = bar.getBoundingClientRect(), bad = [], seen = [...bar.children].filter((e) => !e.matches(".sr, .play-sep") && e.getClientRects().length);
  for (const id of ["rpTime", "rpSpeed"]) if (!seen.some((e) => e.id === id)) bad.push(`${id} does not show`);
  const box = seen.map((e) => [e.id, e.getBoundingClientRect()]);
  for (const [id, q] of box) if (q.left < R.left + 4 || q.right > R.right - 4 || q.top < R.top + 4 || q.bottom > Math.min(R.bottom, innerHeight) - 4) bad.push(`${id} at the edge or cut`);
  for (let i = 0; i < box.length; i++) for (let k = i + 1; k < box.length; k++) { const a = box[i][1], b = box[k][1]; if (a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom) bad.push(`${box[i][0]} lies on ${box[k][0]}`); }
  const t = document.getElementById("rpTime"); if (t.scrollWidth > t.clientWidth + 1) bad.push("the clock is cut"); if (t.getBoundingClientRect().height > 40) bad.push("the clock breaks over two lines");
  if (document.getElementById("cvChart").getBoundingClientRect().bottom > R.top + 1) bad.push("the bar lies on the chart");
  return bad;
});

// The gaps, the liquidity swings, the S/R channels and the RSI are off by default (the trader, 2026-12-23). A test that reads what
// they draw starts with them on
const partsOn = (page, parts = ["fvg", "liquidity"]) => page.addInitScript((l) => { try { if (!localStorage.getItem("nexusIndicators")) localStorage.setItem("nexusIndicators", JSON.stringify({ added: ["nexus", "volume"], values: { nexus: Object.fromEntries(l.map((k) => [k, true])) }, v: 10 })); } catch (e) { /* storage blocked */ } }, parts);

module.exports = { partsOn, chartStart, openChart, at, bar, barFaults };
