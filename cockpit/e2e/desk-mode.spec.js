// The desk without the Simulator (server/desk_mode.py, the trader, 21 Dec 2026): with the Simulator off in Settings, home
// opens the desk system's Live, the rail holds Trials, the Chart and every page of a system, and the Simulator and Search
// are gone from it at every width. Help starts its cycle with Trials. The switch in Settings brings the Simulator back.
// Run one file at a time: PW_CHANNEL=chrome npx playwright test cockpit/e2e/desk-mode.spec.js
const { test, expect } = require("./fixtures");

test.use({ system: false, serverEnv: { NEXUS_SIMULATOR: "0" } });
const DESK = "/systems/c_nexusdesk";
const shown = (page) => page.$$eval(".rail .rail-btn", (bs) => bs.filter((b) => b.offsetParent && getComputedStyle(b).display !== "none").map((b) => b.id));

test("home opens Live in the desk system, and the rail has no Simulator", async ({ page, app }) => {
  await page.goto(app.url + "/");
  await expect(page).toHaveURL(new RegExp(DESK + "/live$"));
  await expect(page.locator("#liveTab")).toBeVisible();
  const ids = await shown(page);
  for (const id of ["railTrials", "railChart", "railLive", "railReviews", "railBacktest", "railForward", "railAccounts", "railStatistics", "railImprove"]) expect(ids).toContain(id);
  expect(ids).not.toContain("railSimulator");
  expect(ids).not.toContain("railSearch");
});

test("the brand link, the Simulator's and an old address open the desk system", async ({ page, app }) => {
  await page.goto(app.url + "/statistics");
  await expect(page).toHaveURL(new RegExp(DESK + "/statistics$"));
  await page.click(".brand");
  await expect(page).toHaveURL(new RegExp(DESK + "/live$"));
  await page.goto(app.url + "/simulator/new");
  await expect(page).toHaveURL(new RegExp(DESK + "/live$"));
});

test("Trials, the Chart and Help keep the system's pages on the rail", async ({ page, app }) => {
  for (const p of ["/trials", "/chart", "/help"]) {
    await page.goto(app.url + p);
    const ids = await shown(page);
    expect(ids, p).toContain("railLive");
    expect(ids, p).not.toContain("railSimulator");
    expect(await page.getAttribute("#railLive", "href"), p).toBe(DESK + "/live");
  }
  await expect(page.locator("#helpTab .hc-steps li:visible").first()).toContainText("Trials");
  await expect(page.locator("#helpNav")).not.toContainText("The Simulator");
});

test("a phone's bar holds the Chart, Live, Reviews, Backtest and More, and More holds Trials", async ({ page, app }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(app.url + "/");
  await expect(page.locator("#liveTab")).toBeVisible();
  expect(await shown(page)).toEqual(["railChart", "railLive", "railReviews", "railBacktest", "railMore"]);
  await page.click("#railMore");
  await expect(page.locator("#railTrials")).toBeVisible();
  const r = await page.locator("#railTrials").boundingBox();
  expect(r.x).toBeGreaterThanOrEqual(0);
  expect(r.x + r.width).toBeLessThanOrEqual(390);
});

test("the switch in Settings brings the Simulator back, and turns it off again", async ({ page, app }) => {
  await page.goto(app.url + "/settings/trading");
  await expect(page.locator("#stSim")).not.toBeChecked();
  await expect(page.locator(".set-nav a", { hasText: "Simulator" })).toHaveCount(0);
  await page.locator("label[for=stSim]").click();
  await expect(page).toHaveURL(/\/simulator$/);
  expect(await shown(page)).toContain("railSimulator");
  await page.goto(app.url + "/settings/simulator");
  await expect(page.locator("#stSim")).toBeChecked();
  await page.locator("label[for=stSim]").click();
  await expect(page).toHaveURL(new RegExp("/settings/trading$"));
  expect(await shown(page)).not.toContain("railSimulator");
});
