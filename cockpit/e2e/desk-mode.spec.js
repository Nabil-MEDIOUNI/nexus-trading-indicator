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

// The trader, 22 Dec 2026: "the pause button in toolbar up is broken". A pill with a pause icon and the word Paused stood
// beside the real button. It opened the status panel, and after a resume it said Paused for up to 30 seconds more.
test("one thing in the top bar pauses: it says its word, and nothing else there looks like it", async ({ page, app }) => {
  // the test desk has no market map, his has: every row but the detector's is current
  let mapBuilt = true;
  await page.route(/\/api\/status$/, async (r) => {
    const res = await r.fetch(), j = await res.json();
    if (mapBuilt) for (const row of j.rows) if (row.key === "map") row.level = "current";
    await r.fulfill({ response: res, json: j });
  });
  await page.goto(app.url + "/");
  const pb = page.locator("#pauseBtn"), pill = page.locator("#deskStatus");
  await expect(page.locator("#liveStatus")).toHaveText("Paused");
  await expect(pb).toHaveText("Resume");
  await expect(pill).toBeHidden(); // no bare check, no second Paused
  await expect(page.locator(".topbar use[href='#i-pause']:visible")).toHaveCount(0);
  await expect(page.locator("#dayFoot, #liveTab").filter({ hasText: "Paused: nothing new is detected" }).first()).toBeVisible();
  await pb.click();
  await expect(pb).toHaveText("Pause");
  // the whole page follows the click at once, long before the next look of 30 seconds
  await expect(page.locator("#liveStatus")).not.toHaveText("Paused", { timeout: 4000 });
  await expect(page.locator("#deskStatusWord")).not.toHaveText("Paused", { timeout: 4000 });
  await expect(page.locator("#liveTab")).not.toContainText("Paused: nothing new is detected", { timeout: 4000 });
  await pb.click();
  await expect(pb).toHaveText("Resume");
  await expect(page.locator("#deskStatusWord")).toHaveText("Paused", { timeout: 4000 });
  await expect(pill).toBeHidden(); // no bare check, no second Paused
  // other news of the desk is never hidden behind the quiet check
  mapBuilt = false;
  await page.evaluate(() => DeskStatus.ask());
  await expect(pill).toBeVisible();
  await expect(page.locator("#deskStatusWord")).toHaveText("Market map"); // it names what needs a look, never a second Paused
  mapBuilt = true;
  await page.evaluate(() => DeskStatus.ask());
  await expect(pill).toBeHidden(); // no bare check, no second Paused
  // the state beside the clock opens the desk's status, by the mouse and by a key
  await page.click("#liveChip");
  await expect(page.locator("#statusPanel")).toBeVisible();
  await page.keyboard.press("Escape");
  await page.locator("#liveChip").focus();
  await page.keyboard.press("Enter");
  await expect(page.locator("#statusPanel")).toBeVisible();
  await page.keyboard.press("Escape");
  for (const w of [1440, 1024, 390]) {
    await page.setViewportSize({ width: w, height: 844 });
    const r = await page.evaluate(() => { const b = document.getElementById("pauseBtn").getBoundingClientRect(); return { left: b.left, right: b.right, w: innerWidth, over: document.documentElement.scrollWidth - innerWidth, cut: document.getElementById("pauseBtn").scrollWidth - document.getElementById("pauseBtn").clientWidth }; });
    expect(r.left, String(w)).toBeGreaterThanOrEqual(0);
    expect(r.right, String(w)).toBeLessThanOrEqual(r.w);
    expect(r.over, String(w)).toBeLessThanOrEqual(0);
    expect(r.cut, String(w)).toBeLessThanOrEqual(0);
  }
});

// "clicking trials broke the platform" (22 Dec 2026): Trials from every page of the desk, then on to the next
test("Trials opens from every page with its rail and top bar, and every page opens after it", async ({ page, app }) => {
  const errors = []; page.on("pageerror", (e) => errors.push(e.message));
  await page.goto(app.url + "/");
  for (const id of ["railLive", "railReviews", "railBacktest", "railForward", "railAccounts", "railStatistics", "railImprove", "railChart"]) {
    await page.click("#" + id);
    await page.click("#railTrials");
    await expect(page.locator("#trialsTab h2"), id).toHaveText("Trials");
    await expect(page.locator("section[role=tabpanel]:visible"), id).toHaveCount(1);
    await expect(page.locator(".topbar"), id).toBeVisible();
    await expect(page.locator("#railLive"), id).toBeVisible();
  }
  expect(errors).toEqual([]);
});
