// The Cockpit's speed (the trader, 2026-11-12: "make sure the platform is great in speed ... changing pages, timeframes,
// coins and indicators"): every page of the rail opens fast, a page seen before opens faster, and the chart changes its
// timeframe and an indicator fast. The limits are wide enough for a busy laptop and narrow enough to catch a page that
// starts to wait on something.
const { test, expect, openApp, SYS, ASOF } = require("./fixtures");

// a system's pages, then the two pages of the frame around it (docs/simulator-plan.md step 6: the system's entries show only
// while a system is on screen, the Simulator and the Chart always)
const SYSTEM_PAGES = ["railReviews", "railBacktest", "railForward", "railAccounts", "railStatistics", "railImprove", "railLive"];
const FRAME_PAGES = ["railSimulator", "railChart"];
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
  // into the test system as a link inside the page does it, no reload: the chart stays loaded
  await page.evaluate((to) => { history.pushState({ nx: 1 }, "", to + location.search); readHash(); }, `${SYS}/live`);
  for (const id of SYSTEM_PAGES) first[id] = await openPage(page, id);
  for (const id of SYSTEM_PAGES) again[id] = await openPage(page, id);
  for (const id of FRAME_PAGES) first[id] = await openPage(page, id);
  for (const id of FRAME_PAGES) again[id] = await openPage(page, id);
  console.log("first visit (ms):", JSON.stringify(first), "second visit (ms):", JSON.stringify(again));
  for (const id of [...SYSTEM_PAGES, ...FRAME_PAGES]) {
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

// the goal sheet's check 8, the budgets written before the run (ledger, 2026-11-21): the Simulator's home drawn with its games
// within 1,500 ms of its address, a switch of game in the picker within 600 ms (a page's second visit above)
test("the Simulator's home draws within 1,500 ms, and a switch of game within 600 ms", async ({ page }) => {
  const made = [];
  await page.goto(`/settings?asof=${ASOF}`);
  for (const name of ["Speed one", "Speed two"]) made.push(await page.evaluate(async (n) => (await (await fetch("/api/v1/games", { method: "POST", headers: { "Content-Type": "application/json", "Idempotency-Key": "speed-" + n }, body: JSON.stringify({ name: n, style: "day" }) })).json()).id, name));
  const t0 = Date.now();
  await page.goto(`/simulator/${made[0]}?asof=${ASOF}`);
  await expect(page.locator("#simWhere")).toHaveText("Speed one, draft");
  await expect(page.locator(".sim-path")).toBeVisible();
  const first = Date.now() - t0;
  const t1 = Date.now();
  await page.locator("#simGame").selectOption(made[1]);
  await expect(page.locator("#simWhere")).toHaveText("Speed two, draft");
  const flip = Date.now() - t1;
  console.log(`the Simulator: home ${first} ms, a switch of game ${flip} ms`);
  expect(first, "the home, from its address").toBeLessThan(1500);
  expect(flip, "a switch of game").toBeLessThan(600);
});
