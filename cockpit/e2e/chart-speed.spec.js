// The Chart's speed where the trader feels it (2026-11-18: "example nexus table it takes so much time for it show, i need speed
// in the chart handling in all its features"): the Nexus table follows a timeframe switch, a coin switch and a replay step at
// once, and is always the table of the coin, timeframe and moment on the chart. The table says whose it is (data-for: coin,
// timeframe, moment) and whether its rows are still coming (aria-busy). The full measure on the real history is the deciding
// test of the goal sheet (a script beside the goal sheet, not in the repo): this file holds the parts that broke.
const { test, expect, ASOF } = require("./fixtures");
const { chartStart } = require("./chart-helpers");

test.beforeEach(chartStart);

const MIN = 60000;
const tableFor = (page) => page.evaluate(() => { const el = document.querySelector("#cvTable"); return { for: el.dataset.for || "", busy: el.getAttribute("aria-busy"), rows: el.querySelectorAll("tbody tr").length }; });
async function open(page) {
  await page.goto(`/chart?asof=${ASOF}`);
  await page.waitForFunction(() => typeof ChartView !== "undefined" && ChartView.chart && ChartView.chart.state.full === "ALGO|15m");
  await page.waitForFunction(() => document.querySelector("#cvTable").getAttribute("aria-busy") === "false");
}

test("the table names the coin, the timeframe and the moment it was read for, and is not busy once its rows are in", async ({ page }) => {
  await open(page);
  expect(await tableFor(page)).toEqual({ for: "ALGO|15m|live", busy: "false", rows: 8 });
  await page.locator('#cvTfs [data-tf="1h"]').click();
  await page.waitForFunction(() => ChartView.chart.state.full === "ALGO|1h");
  await expect.poll(() => tableFor(page)).toEqual({ for: "ALGO|1h|live", busy: "false", rows: 8 });
});
