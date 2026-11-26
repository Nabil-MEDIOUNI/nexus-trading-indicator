// The frame of the platform since the Simulator is home (docs/simulator.md): the rail holds the Simulator, the
// Chart, Settings and Help. A graduated system's pages answer under /systems/<id>/ and only there show the system's own
// controls (its rail group, Pause, the account). Their old addresses lead to the Simulator. The footer says how current the
// Kraken history is.
const { test, expect, SYS, ASOF } = require("./fixtures");

const visibleRail = (page) => page.locator("#rail .rail-btn:not(.rail-fold):visible").evaluateAll((els) => els.map((e) => e.getAttribute("aria-label")));

test.describe("the frame", () => {
  test("home is the Simulator, the rail holds five entries and no system's controls", async ({ page }) => {
    await page.goto(`/?asof=${ASOF}`);
    await expect(page.locator("#simulatorTab")).toBeVisible();
    await expect(page).toHaveTitle(/Simulator/);
    expect(await visibleRail(page)).toEqual(["Simulator", "Search", "Chart", "Help", "Settings"]); // Search: plan-additions A9
    await expect(page.locator("#pauseBtn")).toBeHidden();
    await expect(page.locator("#topAcct")).toBeHidden();
    await expect(page.locator("#railSimulator")).toHaveAttribute("aria-current", "page");
  });

  test("on a phone the bar holds the four entries, on a system's page Live, Reviews, Backtest and More join the Simulator", async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto(`/simulator?asof=${ASOF}`);
    expect(await visibleRail(page)).toEqual(["Simulator", "Chart", "Help", "Settings"]);
    await page.goto(`${SYS}/live?asof=${ASOF}`);
    expect(await visibleRail(page)).toEqual(["Simulator", "Live", "Reviews", "Backtest", "More areas"]);
    await page.locator("#railMore").click();
    expect(await visibleRail(page)).toEqual(["Simulator", "Chart", "Live", "Reviews", "Backtest", "Forward", "Accounts", "Statistics", "Improve", "Help", "Settings", "More areas"]);
  });

  test("every old address of a system page leads to the Simulator, as the server sends it and as a link inside the page", async ({ page }) => {
    for (const p of ["/live", "/forward", "/backtest", "/reviews", "/statistics", "/improve", "/accounts", "/stats", "/review", "/live/trade/x", "/trade/x", "/backtest/trade/x"]) {
      await page.goto(`${p}?asof=${ASOF}`);
      await expect(page, p).toHaveURL(new RegExp(`/simulator\\?asof=${ASOF}$`));
      await expect(page.locator("#simulatorTab")).toBeVisible();
    }
    // a link inside the page to a system's page (a setup's trades in Help, Add to Review on the Chart) opens it in a system:
    // here the first that graduated, none having been on screen in this tab
    await page.evaluate(() => { const a = document.createElement("a"); a.href = "/backtest"; a.id = "sysLink"; a.textContent = "Backtest"; document.body.append(a); });
    await page.locator("#sysLink").click();
    await expect(page).toHaveURL(new RegExp(`${SYS}/backtest(\\?|$)`));
    await expect(page.locator("#reviewsTab")).toBeVisible();
  });

  test("a system's pages work under its address, its links keep it, and Pause and the account show there only", async ({ page }) => {
    await page.goto(`${SYS}/?asof=${ASOF}`); // the system's address alone, with its slash: its Live
    await expect(page.locator("#liveTab")).toBeVisible();
    await page.goto(`${SYS}/live?asof=${ASOF}`);
    await expect(page.locator("#liveTab")).toBeVisible();
    await expect(page.locator("#pauseBtn")).toBeVisible();
    await expect(page.locator("#railLive")).toHaveAttribute("aria-current", "page");
    for (const [btn, path, panel] of [["#railBacktest", "/backtest", "#reviewsTab"], ["#railForward", "/forward", "#reviewsTab"], ["#railReviews", "/reviews", "#reviewsTab"], ["#railStatistics", "/statistics", "#statisticsTab"], ["#railImprove", "/improve", "#improveTab"], ["#railAccounts", "/accounts", "#accountsTab"], ["#railLive", "/live", "#liveTab"]]) {
      await expect(page.locator(btn)).toHaveAttribute("href", `${SYS}${path}`);
      await page.locator(btn).click();
      await expect(page, btn).toHaveURL(new RegExp(`${SYS}${path}(\\?|$)`));
      await expect(page.locator(panel)).toBeVisible();
    }
    await page.goBack();
    await expect(page).toHaveURL(new RegExp(`${SYS}/accounts(\\?|$)`));
    // a tool opened from the system (the Chart): its rail, Pause and the account stay (decision 57)
    await page.locator("#railChart").click();
    await expect(page).toHaveURL(/\/chart/);
    await expect(page.locator("#pauseBtn")).toBeVisible();
    await expect(page.locator("#railLive")).toBeVisible();
    await page.locator("#railReviews").click();
    await expect(page).toHaveURL(new RegExp(`${SYS}/reviews(\\?|$)`));
    await expect(page.locator("#pauseBtn")).toBeVisible();
    // the Simulator is home, outside every system: the system's rail goes
    await page.locator("#railSimulator").click();
    await expect(page.locator("#railLive")).toBeHidden();
    await expect(page.locator("#pauseBtn")).toBeHidden();
    await page.goBack();
    await expect(page).toHaveURL(new RegExp(`${SYS}/reviews(\\?|$)`));
    await expect(page.locator("#pauseBtn")).toBeVisible();
  });

  test("a system address that is no graduated course leads to the Simulator and says why", async ({ page }) => {
    await page.goto(`/systems/c_nosuchsys0/live?asof=${ASOF}`);
    await expect(page).toHaveURL(/\/simulator$/);
    await expect(page.locator("#toast")).toContainText("no system at this address");
    await expect(page.locator("#pauseBtn")).toBeHidden();
    // the dead id is forgotten (2026-11-21, a fresh review): a tool shows no rail of it, a page action opens the real system
    await page.goto(`/chart?asof=${ASOF}`);
    await expect(page.locator("#railLive")).toBeHidden();
    await page.evaluate(() => { const a = document.createElement("a"); a.href = "/backtest"; a.id = "sysLink"; a.textContent = "Backtest"; document.body.append(a); });
    await page.locator("#sysLink").click();
    await expect(page).toHaveURL(new RegExp(`${SYS}/backtest(\\?|$)`));
  });

  test("a tool opened from the Simulator's home is outside every system, one opened from a system keeps its rail", async ({ page }) => {
    await page.goto(`${SYS}/live?asof=${ASOF}`);
    await page.locator("#railSimulator").click();
    await expect(page.locator("#simulatorTab")).toBeVisible();
    await page.locator("#railChart").click();
    await expect(page.locator("#chartTab")).toBeVisible();
    await expect(page.locator("#railLive")).toBeHidden(); // opened from home: no system's rail
    await page.reload();
    await expect(page.locator("#railLive")).toBeHidden(); // nor after a reload (the first frame agrees)
    await page.goto(`${SYS}/reviews?asof=${ASOF}`);
    await page.locator("#railChart").click();
    await expect(page.locator("#railLive")).toBeVisible(); // opened from the system: its rail stays
  });

  test("a system address with no id or a malformed one leads to the Simulator", async ({ page }) => {
    for (const p of ["/systems", "/systems/", "/systems/ABC/live", "/systems/c_x/live"]) {
      await page.goto(`${p}?asof=${ASOF}`);
      await expect(page, p).toHaveURL(new RegExp(`/simulator\\?asof=${ASOF}$`));
    }
  });

  test("the footer says how current the history is, the markets catching up, and nothing without a history", async ({ page }) => {
    await page.goto(`/simulator?asof=${ASOF}`);
    await expect(page.locator("#footHistory")).toBeHidden(); // a test server has no history
    const until = Date.UTC(2026, 8, 19, 6, 0); // 08:00 in Berlin, the day the page replays
    await page.route("**/api/history/status", (r) => r.fulfill({ json: { available: true, until, behind: ["ALGO", "SUI"], markets: 73 } }));
    await page.reload();
    await expect(page.locator("#footHistoryText")).toHaveText("up to 08:00, 2 markets catching up");
    await page.route("**/api/history/status", (r) => r.fulfill({ json: { available: true, until: until - 86400000, behind: [], markets: 73 } }));
    await page.reload();
    await expect(page.locator("#footHistoryText")).toHaveText("up to 18 Sept, 08:00");
  });
});

test.describe("the frame with no system", () => {
  test.use({ system: false });
  test("a link to a system's page leads to the Simulator while no course has graduated", async ({ page }) => {
    await page.goto(`/chart?asof=${ASOF}`);
    await page.evaluate(() => { const a = document.createElement("a"); a.href = "/backtest"; a.id = "sysLink"; a.textContent = "Backtest"; document.body.append(a); });
    await page.locator("#sysLink").click();
    await expect(page).toHaveURL(/\/simulator(\?|$)/);
    await expect(page.locator("#simulatorTab")).toBeVisible();
    await expect(page.locator("#pauseBtn")).toBeHidden();
  });
});
