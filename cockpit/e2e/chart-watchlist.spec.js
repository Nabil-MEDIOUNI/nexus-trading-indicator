// The watchlist opens a coin from anywhere on its row, as TradingView does (2026-11-18, the trader: the chart stayed on BTC
// after he picked another pair. Measured on his desk: a click on the price, the change or the volume did nothing, only the
// coin's name switched). Each cell is clicked and then the title, the candles, the legend and the Nexus table all name the
// new coin. Enter on the row's button and the arrow keys still work, and the row shows it can be clicked.
const { test, expect } = require("./fixtures");
const { chartStart, openChart } = require("./chart-helpers");
const { fakeCoins, inRange, COINS } = require("./fake-coins");

test.beforeEach(chartStart);

// the chart, the legend, the title and the table all on the coin, its candles priced like the coin
async function onCoin(page, coin) {
  await page.waitForFunction((c) => { const ch = ChartView.chart, el = document.querySelector("#cvTable"); return ch.state.ready === `${c}|15m` && ch.onChart.coin === c && (el.dataset.for || "").startsWith(`${c}|15m|`) && el.getAttribute("aria-busy") === "false"; }, coin, { timeout: 10000 });
  const got = await page.evaluate(() => ({ title: document.title, sym: document.querySelector("#cvSymText").textContent, legend: (document.querySelector("#cvLegend .lg-sym b") || {}).textContent || "", table: document.querySelector("#cvTable").dataset.for, close: ChartView.chart.bars[ChartView.chart.bars.length - 1].close, current: (document.querySelector('#wlTable tr[aria-current="true"]') || {}).dataset }));
  expect(got.title).toContain(`${coin}USD`);
  expect(got.sym).toBe(`${coin}USD`);
  expect(got.legend).toContain(`${coin} / U.S. Dollar`);
  expect(got.table.split("|")[0]).toBe(coin);
  if (COINS[coin]) expect(inRange(coin, got.close), `${coin}'s candles, not another coin's (close ${got.close})`).toBe(true); // ALGO: the saved candles
  expect(got.current.coin).toBe(coin);
}

test("a click on any cell of a watchlist row opens that coin: the title, the candles, the legend and the table follow", async ({ page }) => {
  await fakeCoins(page);
  await page.addInitScript(() => { try { localStorage.setItem("nexusWatchlist", JSON.stringify({ open: true, w: 480 })); } catch (e) { /* storage blocked */ } }); // wide enough to show the volume
  await openChart(page);
  await onCoin(page, "ALGO");
  // the name, the last price, the 24h change and the 24h volume, each on another coin: once with the mouse, once with a
  // click made on the cell itself (a screen reader's click, which no element laid over the row receives)
  const cells = [["PEPE", "th", "JTO"], ["BONK", '[data-k="last"]', "ENA"], ["TIA", '[data-k="change"]', "ARB"], ["ZRO", '[data-k="volume"]', "ASTER"]];
  for (const [coin, cell, other] of cells) {
    await page.locator(`#wlTable tr[data-coin="${coin}"] ${cell}`).click();
    await onCoin(page, coin);
    await page.locator(`#wlTable tr[data-coin="${other}"] ${cell}`).evaluate((e) => e.click());
    await onCoin(page, other);
  }
  await page.locator('#wlTable tr[data-coin="ZRO"] [data-k="volume"]').click();
  await onCoin(page, "ZRO");
  // the row says it can be clicked, on every cell
  for (const k of ["last", "change", "volume"]) expect(await page.locator(`#wlTable tr[data-coin="BONK"] [data-k="${k}"]`).evaluate((e) => getComputedStyle(e).cursor)).toBe("pointer");
  // the keyboard: the row's button takes the focus after a click, Enter on another row's button opens it, Down the next row
  await expect(page.locator('#wlTable .wl-coin[data-coin="ZRO"]')).toBeFocused();
  await page.locator('#wlTable .wl-coin[data-coin="PEPE"]').focus();
  await page.keyboard.press("Enter");
  await onCoin(page, "PEPE");
  await expect(page.locator('#wlTable .wl-coin[data-coin="PEPE"]')).toBeFocused();
  await page.keyboard.press("ArrowDown");
  const next = await page.evaluate(() => { const all = [...document.querySelectorAll("#wlTable .wl-coin")]; return all[all.findIndex((b) => b.dataset.coin === "PEPE") + 1].dataset.coin; });
  await expect(page.locator("#cvCoin")).toHaveValue(next);
  // a click on a group's title or a header opens nothing
  const before = await page.locator("#cvCoin").inputValue();
  await page.locator("#wlTable .wl-sec").first().click();
  await expect(page.locator("#cvCoin")).toHaveValue(before);
});
