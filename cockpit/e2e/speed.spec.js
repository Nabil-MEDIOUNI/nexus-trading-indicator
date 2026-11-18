// The Cockpit's speed (the trader, 2026-11-12: "make sure the platform is great in speed ... changing pages, timeframes,
// coins and indicators"): every page of the rail opens fast, a page seen before opens faster, and the chart changes its
// timeframe and an indicator fast. The limits are wide enough for a busy laptop and narrow enough to catch a page that
// starts to wait on something.
const { test, expect, openApp } = require("./fixtures");

const PAGES = ["railChart", "railReviews", "railBacktest", "railForward", "railAccounts", "railStatistics", "railImprove", "railLive"];
const FIRST_MS = 1500, AGAIN_MS = 600, TF_MS = 2500, LAYER_MS = 600;

// the e2e Kraken only has ALGO candles, so the chart starts on ALGO
test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => { try { if (!localStorage.getItem("nexusChartView")) localStorage.setItem("nexusChartView", JSON.stringify({ coin: "ALGO", tf: "15m" })); } catch (e) { /* storage blocked */ } });
});

// from the click on a rail button to its page being the current one, with its heading on screen and nothing still loading
async function openPage(page, id) {
  const t0 = Date.now();
  await page.locator(`#${id}`).click();
  await expect(page.locator(`#${id}`)).toHaveAttribute("aria-current", "page");
  await expect(page.locator("h1")).toBeVisible();
  return Date.now() - t0;
}

test("every page of the rail opens fast, and faster the second time", async ({ page }) => {
  await openApp(page, { hash: "#tab=chart" });
  await page.waitForFunction(() => typeof ChartView !== "undefined" && ChartView.chart && ChartView.chart.bars.length > 50);
  const first = {}, again = {};
  for (const id of PAGES) first[id] = await openPage(page, id);
  for (const id of PAGES) again[id] = await openPage(page, id);
  console.log("first visit (ms):", JSON.stringify(first), "second visit (ms):", JSON.stringify(again));
  for (const id of PAGES) {
    expect(first[id], `${id}, first visit`).toBeLessThan(FIRST_MS);
    expect(again[id], `${id}, second visit`).toBeLessThan(AGAIN_MS);
  }
});

test("the chart changes its timeframe and an indicator fast", async ({ page }) => {
  await page.addInitScript(() => { try { if (!localStorage.getItem("nexusIndicators")) localStorage.setItem("nexusIndicators", JSON.stringify({ added: ["nexus", "volume"], values: {}, v: 7 })); } catch (e) { /* storage blocked */ } }); // Volume is off by default since 2026-11-16, this test adds it
  await openApp(page, { hash: "#tab=chart" });
  await page.waitForFunction(() => typeof ChartView !== "undefined" && ChartView.chart && ChartView.chart.bars.length > 50);
  const took = {};
  for (const tf of ["1h", "5m", "4h", "15m"]) {
    const t0 = Date.now();
    await page.locator(`#cvTfs [data-tf="${tf}"]`).click();
    await expect(page.locator(`#cvTfs [data-tf="${tf}"]`)).toHaveAttribute("aria-selected", "true");
    await page.waitForFunction((want) => ChartView.chart && ChartView.chart.tf === want && ChartView.chart.bars.length > 10, tf);
    took[tf] = Date.now() - t0;
  }
  // an indicator off and on again through the legend's eye
  const row = page.locator('#cvLegend .lg-row[data-lg="volume"]');
  await row.hover();
  const eye = row.locator("button").first(), t1 = Date.now();
  await eye.click();
  await eye.click();
  took.indicator = Date.now() - t1;
  console.log("chart (ms):", JSON.stringify(took));
  for (const tf of ["1h", "5m", "4h", "15m"]) expect(took[tf], `timeframe ${tf}`).toBeLessThan(TF_MS);
  expect(took.indicator, "an indicator off and on").toBeLessThan(LAYER_MS);
});
