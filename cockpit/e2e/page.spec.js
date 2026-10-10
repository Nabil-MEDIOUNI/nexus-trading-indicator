// The page itself: the main tabs (Journal, Playbook, Chart: D47), the first frame, the keyboard, accessibility and every screen width.
const { test, expect, openApp, seedTrade, expectNoViolations, hasHorizontalOverflow } = require("./fixtures");

test.describe("the main tabs", () => {
  test("the pages of a trading day in order, the Journal shown first; the empty strategy tabs are gone", async ({ page }) => {
    // D91: Today, Chart, Journal, Review, Setups, Reports, Research; the ones not built yet say Soon (hidden from the name)
    await page.goto("/");
    await expect(page.getByRole("tab", { name: "Journal" })).toHaveAttribute("aria-selected", "true");
    const names = await page.locator("#mainTabs [role=tab]").evaluateAll((els) => els.map((e) => e.childNodes[0].textContent.trim()));
    expect(names).toEqual(["Today", "Chart", "Journal", "Review", "Setups", "Reports", "Research"]);
    for (const name of ["Today", "Setups", "Research"]) await expect(page.getByRole("tab", { name, exact: true })).toHaveCount(1); // "Soon" is not in the name
    for (const name of ["Forward Testing", "Backtesting", "Evidence"]) await expect(page.getByRole("tab", { name })).toHaveCount(0);
  });

  test("the arrow keys, Home and End move between the tabs with one tab stop", async ({ page }) => {
    await openApp(page);
    await page.getByRole("tab", { name: "Journal" }).focus();
    await page.keyboard.press("ArrowRight");
    await expect(page.getByRole("tab", { name: "Review" })).toBeFocused();
    await page.keyboard.press("End");
    await expect(page.getByRole("tab", { name: "Research" })).toHaveAttribute("aria-selected", "true");
    await page.keyboard.press("Home");
    await expect(page.getByRole("tab", { name: "Today" })).toHaveAttribute("aria-selected", "true");
    await expect(page.locator("#mainTabs [role=tab][tabindex='0']")).toHaveCount(1);
  });

  test("every page has its address, the old ones forward, and the gear opens Settings", async ({ page }) => {
    // D91: /today /chart /journal /review /setups /reports /research /settings; / and /#tab=chart still open their page
    for (const [path, tab, panel] of [["/today", "Today", "#todayTab"], ["/chart", "Chart", "#chartTab"], ["/journal", "Journal", "#journalTab"], ["/setups", "Setups", "#setupsTab"], ["/reports", "Reports", "#reportsTab"], ["/research", "Research", "#researchTab"]]) {
      await page.goto(path + "?asof=1789806660000");
      await expect(page.getByRole("tab", { name: tab, exact: true })).toHaveAttribute("aria-selected", "true");
      await expect(page.locator(panel)).toBeVisible();
    }
    await expect(page.locator("#researchTab .soon-tag")).toHaveText("Coming soon");
    await page.goto("/#tab=chart");
    await expect(page).toHaveURL(/\/chart(\?[^#]*)?$/);
    await page.goto("/");
    await expect(page).toHaveURL(/\/journal/);
    await page.getByRole("tab", { name: "Reports", exact: true }).click();
    await expect(page).toHaveURL(/\/reports/);
    await page.goBack();
    await expect(page.getByRole("tab", { name: "Journal" })).toHaveAttribute("aria-selected", "true");
    await page.locator("#settingsBtn").click();
    await expect(page).toHaveURL(/\/settings/);
    await expect(page.locator("#settingsTab")).toBeVisible();
    await expect(page.locator("#settingsBtn")).toHaveAttribute("aria-current", "page");
    await expect(page.locator("#berlinClock")).toHaveText(/^\d\d:\d\d$/);
  });

  test("Settings: what is kept and where, export, clear the browser, delete only on the typed word; privacy, terms, credits", async ({ page }) => {
    // D91: the trader's data and the honest pages; the chart library's attribution (its logo is hidden on the chart)
    await page.goto("/settings?asof=1789806660000");
    await expect(page.locator(".set-nav a")).toHaveText(["Your data", "Privacy", "Terms", "About and credits"]);
    await expect(page.locator('.set-nav a[aria-current="page"]')).toHaveText("Your data");
    await expect(page.locator(".set-table tbody tr")).toHaveCount(6);
    await expect(page.getByRole("link", { name: "Export everything" })).toHaveAttribute("href", "/api/data/export");
    const del = page.locator("#setDelete");
    await expect(del).toBeDisabled();
    await page.locator("#setDeleteWord").fill("delete");
    await expect(del).toBeDisabled(); // the exact word only
    await page.locator("#setDeleteWord").fill("DELETE");
    await expect(del).toBeEnabled();
    await del.click();
    await expect(page.locator("#setNote")).toContainText("Deleted");
    await page.getByRole("link", { name: "Privacy" }).click();
    await expect(page).toHaveURL(/\/settings\/privacy/);
    await expect(page.locator(".set-body h2")).toHaveText("Privacy");
    await expect(page.locator(".set-body")).toContainText("no cookies");
    await page.getByRole("link", { name: "About and credits" }).click();
    await expect(page.locator(".set-body")).toContainText("TradingView Lightweight Charts");
    await expect(page.getByRole("link", { name: "TradingView" })).toHaveAttribute("href", "https://www.tradingview.com");
    await page.goBack();
    await expect(page.locator(".set-body h2")).toHaveText("Privacy");
    await expectNoViolations(page);
  });

  test("Reports: the evaluation in R, the equity curve, the spread, the setups and the trades, each with its count", async ({ page, app }) => {
    // D92: from the journal's closed trades here (the test server's reviewed trades have no result)
    for (const [k, r] of [[1, 2.52], [2, -1], [3, 1.5]]) await seedTrade(app, { id: `TRADE|ALGO|rp-${k}`, time: 1789806660000 - (10 - k) * 3600000, rMultiple: r, pattern: k === 2 ? "Sweep" : "Asia touch" }, "closed");
    await page.goto("/reports?asof=1789806660000");
    await expect(page.locator(".rp-head h2")).toHaveText("Reports");
    await expect(page.locator(".rp-empty")).toContainText("No reviewed trade with a result yet");
    await page.locator('.rp-src [data-src="journal"]').click();
    await expect(page.locator("#rpN")).toHaveText("3 trades: too few to judge (30 at least)");
    await expect(page.locator(".rp-tile .rp-k")).toHaveText(["Evaluation", "Above the floor", "Today", "Record"]);
    await expect(page.locator(".rp-tile").first().locator(".rp-v")).toContainText("of +10R");
    await expect(page.locator("#rpEquity svg circle")).toHaveCount(3);
    await expect(page.locator(".rp-trades tbody tr")).toHaveCount(3);
    await expect(page.locator(".rp-card").nth(2).locator("tbody th").first()).toContainText("Asia touch");
    // the readout on the curve: the nearest trade's numbers, values first
    const c = await page.locator("#rpEquity svg circle").nth(1).boundingBox();
    await page.mouse.move(c.x + c.width / 2, c.y + c.height / 2);
    await expect(page.locator("#rpTip")).toBeVisible();
    await expect(page.locator("#rpTip")).toContainText("Trade 2");
    // the bars are reachable by the keys, each says its count
    await page.locator("#rpHist rect[tabindex]").first().focus();
    await expect(page.locator("#rpTip")).toBeVisible();
    // the choice is kept
    await page.reload();
    await expect(page.locator('.rp-src [data-src="journal"]')).toHaveAttribute("aria-pressed", "true");
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
    await expectNoViolations(page);
  });

  test("the address bar decides the first frame, before the app scripts arrive", async ({ page }) => {
    await page.route(/journal-view\.js|chart-view\.js|lab-view\.js|main\.js/, (route) => route.abort());
    await page.goto("/#tab=chart");
    await expect(page.getByRole("tab", { name: "Chart" })).toHaveAttribute("aria-selected", "true");
    await expect(page.locator("#chartTab")).toBeVisible();
    await expect(page.locator("#journalTab")).toBeHidden();
    await page.goto("/review");
    await expect(page.getByRole("tab", { name: "Review" })).toHaveAttribute("aria-selected", "true");
    await expect(page.locator("#labTab")).toBeVisible();
    await expect(page.locator("#journalTab")).toBeHidden();
    await page.goto("/reports"); // a new page's own address, before the app scripts
    await expect(page.getByRole("tab", { name: "Reports", exact: true })).toHaveAttribute("aria-selected", "true");
    await expect(page.locator("#reportsTab")).toBeVisible();
  });

  test("Back returns to the previous tab", async ({ page }) => {
    await openApp(page, { hash: "#tab=chart" });
    await page.getByRole("tab", { name: "Journal" }).click();
    await page.goBack();
    await expect(page.getByRole("tab", { name: "Chart" })).toHaveAttribute("aria-selected", "true");
  });

  test("the killzone cards show the three killzones in Berlin time", async ({ page }) => {
    await openApp(page);
    await expect(page.locator("#kzBoard .kz")).toHaveCount(3);
    await expect(page.locator("#kzBoard")).toContainText("08:00 to 11:00");
    await expect(page.locator("#kzBoard")).toContainText("15:30 to 17:00");
    await expect(page.locator("#kzBoard")).toContainText("19:30 to 22:00");
  });
});

test.describe("keyboard shortcuts", () => {
  test("? opens the list, g h goes to History, n opens Add trade", async ({ page }) => {
    await openApp(page);
    await page.locator("body").press("?");
    await expect(page.locator("#shortcutsDialog")).toBeVisible();
    await page.keyboard.press("Escape");
    await page.locator("body").press("g");
    await page.locator("body").press("h");
    await expect(page.getByRole("tab", { name: /history/i })).toHaveAttribute("aria-selected", "true");
    await page.locator("body").press("n");
    await expect(page.locator("#addDialog")).toBeVisible();
  });

  test("shortcuts do nothing while typing in a field", async ({ page }) => {
    await openApp(page, { hash: "#view=history" });
    await page.locator("#fSearch").fill("");
    await page.locator("#fSearch").press("n");
    await expect(page.locator("#addDialog")).toBeHidden();
    await expect(page.locator("#fSearch")).toHaveValue("n");
  });
});

for (const width of [320, 768, 1440]) {
  test(`axe finds no violations and nothing scrolls sideways at ${width}px`, async ({ app, page }) => {
    await seedTrade(app, { id: "TRADE|ALGO|open" }, "open");
    await seedTrade(app, { id: "TRADE|ALGO|closed" }, "closed");
    await page.setViewportSize({ width, height: 900 });
    await openApp(page);
    await expect(page.locator("#openTable tbody tr[data-k]")).toHaveCount(1);
    await expectNoViolations(page, `journal, ${width}px`);
    expect(await hasHorizontalOverflow(page)).toBe(false);
    await page.getByRole("tab", { name: /history/i }).click();
    await expectNoViolations(page, `history, ${width}px`);
    await page.getByRole("tab", { name: "Review" }).click();
    await expect(page.locator("#labItems .lab-empty, #labItems button").first()).toBeVisible();
    await expectNoViolations(page, `playbook, ${width}px`);
    expect(await hasHorizontalOverflow(page)).toBe(false);
    await page.getByRole("tab", { name: "Journal" }).click();
    await page.getByRole("button", { name: "Add trade" }).click();
    await expectNoViolations(page, `add trade, ${width}px`);
  });
}

test.describe("every page loads, reloads and holds still", () => {
  // 2026-10-04: "things are seen before the full page is loaded", "layout shifts on reload", "reloading pages don't break the app"
  test("each address loads and reloads with no script error and no layout shift", async ({ page, app }) => {
    const fs = require("fs"), path = require("path");
    const AT = Date.UTC(2026, 8, 19, 4, 30);
    fs.mkdirSync(path.join(app.dir, "lab"), { recursive: true });
    fs.writeFileSync(path.join(app.dir, "lab", "review-sample.json"), JSON.stringify({ madeAt: "t", setups: [{ id: `sweep|ALGO|15m|${AT}`, set: "sweep", setTitle: "Sweep", coin: "ALGO", kz: "London", trigTf: "15m", t: AT, side: 1, entry: 0.0968, stop: 0.0955, target: 0.099, targetName: "PDH", plannedR: 1.7, outcome: { R: 1.6, exit: "target", mins: 60 }, level: "Asia low" }] }));
    const errors = [];
    page.on("pageerror", (e) => errors.push(e.message));
    await page.addInitScript(() => { window.__shift = 0; new PerformanceObserver((l) => { for (const e of l.getEntries()) if (!e.hadRecentInput) window.__shift += e.value; }).observe({ type: "layout-shift", buffered: true }); });
    for (const u of ["/", "/#tab=chart", "/review", `/review/${encodeURIComponent("rules|sweep|ALGO|15m|" + AT)}`, "/review/new"]) {
      for (const pass of ["load", "reload"]) {
        if (pass === "load") await page.goto(u); else await page.reload();
        await expect(page.locator("html")).not.toHaveClass(/booting/);
        await page.waitForTimeout(1200);
        const shift = await page.evaluate(() => window.__shift);
        expect(shift, `${u} ${pass}`).toBeLessThan(0.001);
      }
    }
    expect(errors).toEqual([]);
  });
});
