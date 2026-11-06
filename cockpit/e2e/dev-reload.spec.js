// Hot reload (D85): the page listens on /api/dev/reload; when its stream drops because the server restarted itself (a change
// under cockpit/server), the page waits for the server to answer again and reloads itself, so the new code is on screen with
// no hand on the browser (the trader, 2026-10-08: "i want my server to refresh itself when code changes and don't have to
// empty the page application browser cache to see the results").
const { test, expect, openApp } = require("./fixtures");

test.use({ serverEnv: { NEXUS_DEV_RELOAD: "1", NEXUS_SUPERVISE: "0" } }); // hot reload on, no supervisor around the test server
// the e2e Kraken only has ALGO candles, so the chart starts on ALGO
test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => { try { if (!localStorage.getItem("nexusChartView")) localStorage.setItem("nexusChartView", JSON.stringify({ coin: "ALGO", tf: "15m" })); } catch (e) { /* storage blocked */ } });
});

test("the page reloads itself when its reload stream comes back after a drop", async ({ page }) => {
  await openApp(page, { hash: "#tab=chart" });
  await page.waitForFunction(() => typeof ChartView !== "undefined" && ChartView.chart && ChartView.chart.bars.length > 50);
  await page.evaluate(() => { window.__sameLoad = true; });
  // the stream is cut, as it is when the server goes down: the page asks once more, and the server is not there yet
  let down = true;
  await page.route("**/api/dev/reload", (route) => (down ? route.abort("connectionrefused") : route.continue()));
  await page.evaluate(() => { const es = window.__devReloadSource; if (es) es.dispatchEvent(new Event("error")); });
  await page.waitForTimeout(1500);
  expect(await page.evaluate(() => window.__sameLoad === true)).toBe(true); // nothing reloads while the server is down
  // the server answers again: the page reloads once
  down = false;
  await page.waitForFunction(() => window.__sameLoad !== true, null, { timeout: 15000 });
  await page.waitForFunction(() => typeof ChartView !== "undefined" && ChartView.chart && ChartView.chart.bars.length > 50);
  await page.unrouteAll({ behavior: "ignoreErrors" });
});
