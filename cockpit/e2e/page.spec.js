// The page itself: the main tabs (Journal, Playbook, Chart: D47), the first frame, the keyboard, accessibility and every screen width.
const { test, expect, openApp, seedTrade, expectNoViolations, hasHorizontalOverflow } = require("./fixtures");

test.describe("the main tabs", () => {
  test("Journal first, then the Playbook and the Chart; the empty strategy tabs are gone", async ({ page }) => {
    await page.goto("/");
    await expect(page.getByRole("tab", { name: "Journal" })).toHaveAttribute("aria-selected", "true");
    expect(await page.getByRole("tab").filter({ has: page.locator("xpath=self::*[ancestor::*[@id='mainTabs']]") }).allInnerTexts()).toEqual(["Journal", "Playbook", "Chart"]);
    for (const name of ["Forward Testing", "Backtesting", "Evidence"]) await expect(page.getByRole("tab", { name })).toHaveCount(0);
  });

  test("the arrow keys, Home and End move between the tabs with one tab stop", async ({ page }) => {
    await openApp(page);
    await page.getByRole("tab", { name: "Journal" }).focus();
    await page.keyboard.press("ArrowRight");
    await expect(page.getByRole("tab", { name: "Playbook" })).toBeFocused();
    await page.keyboard.press("End");
    await expect(page.getByRole("tab", { name: "Chart" })).toHaveAttribute("aria-selected", "true");
    await page.keyboard.press("Home");
    await expect(page.getByRole("tab", { name: "Journal" })).toHaveAttribute("aria-selected", "true");
    await expect(page.locator("#mainTabs [role=tab][tabindex='0']")).toHaveCount(1);
  });

  test("the address bar decides the first frame, before the app scripts arrive", async ({ page }) => {
    await page.route(/journal-view\.js|chart-view\.js|lab-view\.js|main\.js/, (route) => route.abort());
    await page.goto("/#tab=chart");
    await expect(page.getByRole("tab", { name: "Chart" })).toHaveAttribute("aria-selected", "true");
    await expect(page.locator("#chartTab")).toBeVisible();
    await expect(page.locator("#journalTab")).toBeHidden();
    await page.goto("/playbook");
    await expect(page.getByRole("tab", { name: "Playbook" })).toHaveAttribute("aria-selected", "true");
    await expect(page.locator("#labTab")).toBeVisible();
    await expect(page.locator("#journalTab")).toBeHidden();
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
    await page.getByRole("tab", { name: "Playbook" }).click();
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
    for (const u of ["/", "/#tab=chart", "/playbook", `/playbook/${encodeURIComponent("rules|sweep|ALGO|15m|" + AT)}`, "/playbook/new"]) {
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
