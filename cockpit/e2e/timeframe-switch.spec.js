// Switching the chart timeframe never shows another timeframe's candles: the tab, the chart and the candle spacing always agree,
// also when the tabs are clicked faster than the candles load.
const { test, expect, openApp } = require("./fixtures");

const MS = { "1m": 60000, "5m": 300000, "15m": 900000, "1h": 3600000, "4h": 14400000, "1d": 86400000 };

async function openChart(page) {
  await openApp(page, { start: true });
  await page.locator(".row-open").first().click();
  await expect(page.locator("#chartOv")).toBeVisible();
  await page.waitForFunction(() => chart.view && chart.lay);
}
const spacing = (page) => page.evaluate(() => { let min = Infinity; for (let i = 1; i < Math.min(chart.bars.length, 200); i++) { const d = chart.bars[i].time - chart.bars[i - 1].time; if (d > 0 && d < min) min = d; } return { tf: chart.tf, min, n: chart.bars.length, msg: chart.msg }; });

test("each timeframe shows its own candles, one candle apart", async ({ page }) => {
  await openChart(page);
  for (const tf of ["5m", "1h", "4h", "1d", "15m"]) {
    await page.locator(`#tfTabs [data-tf="${tf}"]`).click();
    await page.waitForFunction((t) => chart.tf === t && chart.lay && !chart.msg, tf);
    const s = await spacing(page);
    expect(s.tf).toBe(tf);
    expect(s.min % MS[tf]).toBe(0);
    expect(s.min).toBeGreaterThanOrEqual(MS[tf]);
    await expect(page.locator(`#tfTabs [data-tf="${tf}"]`)).toHaveAttribute("aria-selected", "true");
  }
});

test("clicking through the tabs faster than they load ends on the last one, with its own candles", async ({ page }) => {
  await openChart(page);
  for (const tf of ["1h", "4h", "1d", "5m", "15m", "1h", "5m"]) await page.locator(`#tfTabs [data-tf="${tf}"]`).click({ noWaitAfter: true });
  await page.waitForFunction(() => chart.tf === "5m" && chart.lay && !chart.msg);
  const s = await spacing(page);
  expect(s.tf).toBe("5m");
  expect(s.min).toBe(MS["5m"]);
  await expect(page.locator('#tfTabs [data-tf="5m"]')).toHaveAttribute("aria-selected", "true");
});

test("while a timeframe loads the chart says so and never keeps the previous timeframe's candles", async ({ page }) => {
  await openChart(page);
  // hold every candle request for the timeframe about to be chosen, so the chart has nothing to show for it yet
  await page.route("**/api/candles?*tf=4h*", async (route) => { await new Promise((r) => setTimeout(r, 1500)); await route.continue(); });
  await page.evaluate(() => { chartData.clear(); chartAux.clear(); });
  await page.locator('#tfTabs [data-tf="4h"]').click();
  const during = await page.evaluate(() => ({ tf: chart.tf, msg: chart.msg, n: chart.bars.length }));
  expect(during.n === 0 || during.tf === "4h").toBe(true); // either the message or the right candles, never the old ones
  await page.waitForFunction(() => chart.tf === "4h" && chart.lay && !chart.msg, null, { timeout: 15000 });
  expect((await spacing(page)).min).toBeGreaterThanOrEqual(MS["4h"]);
});

test("a timeframe with no candles says so instead of loading forever", async ({ page }) => {
  await openChart(page);
  await page.locator('#tfTabs [data-tf="1m"]').click();
  await page.waitForFunction(() => chart.msg && !/^Loading/.test(chart.msg), null, { timeout: 20000 }); // the fake Kraken has no 1m candles
  expect(await page.evaluate(() => chart.msg)).toMatch(/No 1m candles|Could not load 1m|Could not load candles/);
});
