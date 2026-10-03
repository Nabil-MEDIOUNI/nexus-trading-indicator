// The page itself: the main tabs, the empty strategy tabs, the first frame, the keyboard, accessibility and every screen width.
const { test, expect, openApp, seedTrade, expectNoViolations, hasHorizontalOverflow } = require("./fixtures");

test.describe("the main tabs", () => {
  test("Chart first; Forward Testing, Backtesting and Evidence say there is no strategy yet", async ({ page }) => {
    await openApp(page, { hash: "#tab=chart" });
    await expect(page.getByRole("tab", { name: "Chart" })).toHaveAttribute("aria-selected", "true");
    for (const [name, hash] of [["Forward Testing", "tab=live"], ["Backtesting", "tab=backtest"], ["Evidence", "tab=progress"]]) {
      await page.getByRole("tab", { name }).click();
      await expect(page).toHaveURL(new RegExp(hash));
      await expect(page.getByRole("tabpanel", { name })).toContainText("No strategy yet");
    }
  });

  test("the arrow keys, Home and End move between the tabs with one tab stop", async ({ page }) => {
    await openApp(page, { hash: "#tab=chart" });
    await page.getByRole("tab", { name: "Chart" }).focus();
    await page.keyboard.press("ArrowRight");
    await expect(page.getByRole("tab", { name: "Journal" })).toBeFocused();
    await page.keyboard.press("End");
    await expect(page.getByRole("tab", { name: "Evidence" })).toHaveAttribute("aria-selected", "true");
    await page.keyboard.press("Home");
    await expect(page.getByRole("tab", { name: "Chart" })).toHaveAttribute("aria-selected", "true");
    await expect(page.locator("#mainTabs [role=tab][tabindex='0']")).toHaveCount(1);
  });

  test("the address bar decides the first frame, before the app scripts arrive", async ({ page }) => {
    await page.route(/journal-view\.js|chart-view\.js|main\.js/, (route) => route.abort());
    await page.goto("/#tab=progress");
    await expect(page.getByRole("tab", { name: "Evidence" })).toHaveAttribute("aria-selected", "true");
    await expect(page.locator("#progressTab")).toBeVisible();
    await expect(page.locator("#journalTab")).toBeHidden();
  });

  test("Back returns to the previous tab", async ({ page }) => {
    await openApp(page, { hash: "#tab=chart" });
    await page.getByRole("tab", { name: "Evidence" }).click();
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
    await page.getByRole("tab", { name: "Evidence" }).click();
    await expectNoViolations(page, `evidence, ${width}px`);
    expect(await hasHorizontalOverflow(page)).toBe(false);
    await page.getByRole("tab", { name: "Journal" }).click();
    await page.getByRole("button", { name: "Add trade" }).click();
    await expectNoViolations(page, `add trade, ${width}px`);
  });
}
