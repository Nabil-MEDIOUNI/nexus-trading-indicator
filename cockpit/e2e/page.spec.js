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
