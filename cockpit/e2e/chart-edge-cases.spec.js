// The Chart under the candles that break indicators (2026-11-18, the trader: "stress test the indicators, and consider their
// edge cases"). Each case is a made up coin the page asks the server for: no candles, one candle, fewer than a pivot length,
// holes, a market listed a day ago, a futures market closed at the weekend, prices of 1e-8, flat candles, a weekly chart of
// a few weeks. For each the chart and the Nexus table show a clear state, nothing throws, every drawn price is the coin's own
// and nothing drawn lies after the chart's moment. The engine's side of the same cases: tests/chart-edge-cases.test.js.
const { test, expect, ASOF } = require("./fixtures");
const { chartStart, partsOn } = require("./chart-helpers");

test.beforeEach(chartStart);
test.beforeEach(({ page }) => partsOn(page)); // every drawing under the candles that break indicators

const { COINS, TF_MS, MIN, inRange, fakeCoins, show, errorsOf } = require("./fake-coins");

// what the chart drew (its own dump, nexus-chart.js snapshot) and the table, read in the page
const drawn = (page) => page.evaluate(() => {
  const s = ChartView.chart.snapshot(), prices = [], times = [];
  if (s) {
    for (const x of [...s.swingPoints, ...s.breaks, ...s.levels, ...s.equalHighsLows, ...s.liquidityLevels]) { prices.push(x.price); if (x.time) times.push(x.time); if (x.since) times.push(x.since); }
    for (const x of s.fvgs) { prices.push(x.top, x.bottom); if (x.since) times.push(x.since); }
  }
  const rows = [...document.querySelectorAll("#cvTable tbody tr")].map((tr) => [...tr.querySelectorAll("td")].map((td) => td.textContent.trim()));
  return { s, prices, times, rows, status: document.querySelector("#cvStatus").textContent.trim(), moment: ChartView.chart.moment() };
});

test("each made up coin on every timeframe: a clear state, no error, only the coin's own prices, nothing after its last candle", async ({ page }) => {
  test.setTimeout(240000);
  const errors = errorsOf(page);
  await fakeCoins(page);
  await page.goto(`/chart?asof=${ASOF}`);
  await page.waitForFunction(() => typeof ChartView !== "undefined" && ChartView.chart && ChartView.chart.state.ready);
  for (const coin of Object.keys(COINS)) for (const tf of ["1m", "15m", "1h", "1d", "1w"]) {
    await show(page, coin, tf);
    const d = await drawn(page), where = `${coin} ${tf}`;
    for (const p of d.prices) expect(inRange(coin, p), `${where}: the price ${p} is not ${coin}'s`).toBe(true);
    const last = d.s && d.s.lastCandles.length ? Date.parse(d.s.lastCandles[d.s.lastCandles.length - 1].open) : null;
    for (const t of d.times) expect(Date.parse(t), `${where}: ${t} is after the last candle`).toBeLessThanOrEqual(last + TF_MS[tf]);
    expect(d.rows.length, `${where}: the table has its seven rows and the killzone`).toBe(8);
    for (const r of d.rows.slice(0, 7)) for (const cell of r.slice(1)) expect(["▲", "▼", "◆", "-"], `${where}: a cell ${cell}`).toContain(cell);
    if (COINS[coin].empty) {
      expect(d.status, where).toBe(`No ${tf} candles for ${coin}.`);
      for (const r of d.rows.slice(0, 7)) expect(r.slice(1), `${where}: no value without candles`).toEqual(["-", "-", "-"]);
    }
  }
  // a coin with no candles: the legend of the coin before is gone (it named ZRO over KAITO's empty chart), the table is KAITO's
  await expect(page.locator("#cvLegend")).not.toContainText("ZRO");
  expect((await page.locator("#cvTable").getAttribute("data-for")).split("|")[0]).toBe("KAITO");
  await show(page, "ZRO", "1d");
  await expect(page.locator("#cvLegend .lg-sym b")).toContainText("ZRO / U.S. Dollar · 1D");
  expect(errors, errors.join("\n")).toEqual([]);
});

test("a coin far from the last one in price: no level, gap or swing of the coin before ever shows on the new one", async ({ page }) => {
  const errors = errorsOf(page);
  await fakeCoins(page);
  await page.goto(`/chart?asof=${ASOF}`);
  await page.waitForFunction(() => typeof ChartView !== "undefined" && ChartView.chart && ChartView.chart.state.ready);
  for (const [a, b] of [["GOLD", "PEPE"], ["PEPE", "GOLD"], ["BONK", "GOLD"], ["GOLD", "TIA"]]) for (const tf of ["5m", "4h"]) {
    await show(page, a, tf);
    await show(page, b, tf);
    const d = await drawn(page);
    expect(d.prices.length, `${b} ${tf}: something is drawn`).toBeGreaterThan(0);
    for (const p of d.prices) expect(inRange(b, p), `${a} then ${b} ${tf}: the price ${p}`).toBe(true);
  }
  expect(errors, errors.join("\n")).toEqual([]);
});

test("a replay at the first and at the last candle: the chart and the table stop at the moment", async ({ page }) => {
  const errors = errorsOf(page);
  await fakeCoins(page);
  await page.goto(`/chart?asof=${ASOF}`);
  await page.waitForFunction(() => typeof ChartView !== "undefined" && ChartView.chart && ChartView.chart.state.ready);
  for (const coin of ["ENA", "ARB", "ZRO"]) {
    await show(page, coin, "15m");
    const bars = await page.evaluate(() => ChartView.chart.bars.map((b) => b.time));
    for (const at of [bars[1] + 15 * MIN, bars[bars.length - 1] + 15 * MIN]) {
      await page.evaluate((m) => ChartView.chart.replay.startAt(m), at);
      await page.waitForFunction((m) => { const el = document.querySelector("#cvTable"); return ChartView.chart.replay.on && el.getAttribute("aria-busy") === "false" && (el.dataset.for || "").endsWith("|" + m); }, at);
      const d = await drawn(page);
      expect(d.moment, coin).toBe(at);
      for (const t of d.times) expect(Date.parse(t), `${coin} at ${new Date(at).toISOString()}: ${t} is after the moment`).toBeLessThan(at);
      const last = Date.parse(d.s.lastCandles[d.s.lastCandles.length - 1].open);
      expect(last + 15 * MIN, `${coin}: the last candle closed by the moment`).toBeLessThanOrEqual(at);
      for (const p of d.prices) expect(inRange(coin, p), `${coin}: the price ${p}`).toBe(true);
      // a step at the last candle stays at the end, a step at the first moves on (by the replay's step, never back)
      const was = await page.evaluate(() => ChartView.chart.replay.state().moment), atLast = at > bars[1] + 15 * MIN;
      if (!(await page.locator("#rpStep").isDisabled())) await page.locator("#rpStep").click();
      const now = await page.evaluate(() => ChartView.chart.replay.state().moment);
      if (atLast) expect(now, `${coin}: a step at the last candle stays`).toBe(was);
      else expect(now, `${coin}: the step from the first candle moves on`).toBeGreaterThan(was);
      await page.evaluate(() => ChartView.chart.replay.stop());
    }
  }
  expect(errors, errors.join("\n")).toEqual([]);
});

// 2026-12-09, the walk of a fresh clone: a market the first load has not reached has no stored candles, so the chart's
// first answer (fetch=0) is empty and Kraken's full answer brings them. The chart read the time of a last candle that was
// not there, threw, and stayed blank
test("a market with no stored candle yet: the chart draws Kraken's candles when they come, and nothing throws", async ({ page }) => {
  const errors = [];
  page.on("pageerror", (e) => errors.push(String(e.message || e))); // the fixtures answer other coins with a 400: only what throws counts
  await page.route(/\/api\/candles\?/, async (route) => {
    const u = new URL(route.request().url());
    if (u.searchParams.get("coin") === "ALGO" && u.searchParams.get("tf") === "1h" && u.searchParams.get("fetch") === "0") {
      return route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ coin: "ALGO", tf: "1h", candles: [], forming: null, holes: [], complete: true, gone: false, missing: false, closedOnly: true }) });
    }
    return route.fallback();
  });
  const { openChart } = require("./chart-helpers");
  await openChart(page);
  await page.evaluate(() => document.querySelector('#cvTfs [data-tf="1h"]').click());
  await page.waitForFunction(() => ChartView.chart.state.ready === "ALGO|1h" && ChartView.chart.bars.length > 50, null, { timeout: 15000 });
  expect(await page.locator("#cvStatus").textContent()).not.toContain("No 1h candles");
  await page.waitForTimeout(500);
  expect(errors).toEqual([]);
});

test("the price scale is as wide before the candles as after, for every coin, and the Nexus table stays 8 px clear of it", async ({ page }) => {
  // CI on Linux, 10 December 2026: the scale grew from 56 to 70 px when ALGO's candles came in and moved the chart (page.spec.js
  // measured the shift). It is 80 px from the first paint now, and the table, placed by the stylesheet, kept off its labels
  test.setTimeout(180000);
  await fakeCoins(page);
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto(`/chart?asof=${ASOF}`);
  await page.waitForFunction(() => typeof ChartView !== "undefined" && ChartView.chart && ChartView.chart.state.ready);
  const measure = () => page.evaluate(() => {
    const t = document.querySelector("#cvTable"), q = t && t.getBoundingClientRect(), box = document.querySelector("#cvChart").getBoundingClientRect();
    return { scale: ChartView.chart.priceScaleWidth(), gap: q && q.width ? box.right - ChartView.chart.priceScaleWidth() - q.right : null };
  });
  const first = await measure();
  expect(first.scale, "the scale's width at the first paint").toBe(80);
  for (const coin of Object.keys(COINS)) for (const tf of ["15m", "1d"]) {
    await show(page, coin, tf);
    const m = await measure();
    expect(m.scale, `${coin} ${tf}: the scale's width`).toBe(80);
    if (m.gap !== null) expect(m.gap, `${coin} ${tf}: the table's gap to the scale`).toBeGreaterThanOrEqual(8);
  }
});
