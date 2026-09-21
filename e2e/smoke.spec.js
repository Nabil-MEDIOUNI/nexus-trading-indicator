// The basics: the page, the scan toggle, the killzone cards, the detected ALGO setup and the settings.
const { test, expect, openApp, startScan } = require("./fixtures");

const numbers = async (loc) => (await loc.allInnerTexts()).map((t) => parseFloat(t.replace(/,/g, "")));

test.describe("page", () => {
  test("has a title, landmarks, one h1 and a language", async ({ page }) => {
    await openApp(page);
    await expect(page).toHaveTitle("Nexus Scanner");
    await expect(page.locator("html")).toHaveAttribute("lang", "en");
    await expect(page.getByRole("banner")).toHaveCount(1);
    await expect(page.getByRole("main")).toHaveCount(1);
    await expect(page.getByRole("contentinfo")).toHaveCount(1);
    await expect(page.getByRole("navigation", { name: "Sections" })).toHaveCount(1);
    await expect(page.locator("h1")).toHaveCount(1);
  });

  test("the skip link moves focus to the main content", async ({ page }) => {
    await openApp(page);
    await page.keyboard.press("Tab");
    const skip = page.getByRole("link", { name: /skip to main/i });
    await expect(skip).toBeFocused();
    await expect(skip).toBeVisible();
    await page.keyboard.press("Enter");
    await expect(page.locator("#main")).toBeFocused();
  });

  test("uses the self-hosted fonts, with no request to a font CDN", async ({ page }) => {
    const external = [];
    page.on("request", (r) => { if (/fonts\.(googleapis|gstatic)\.com/.test(r.url())) external.push(r.url()); });
    await openApp(page);
    const families = await page.evaluate(() => ({ text: getComputedStyle(document.body).fontFamily, mono: getComputedStyle(document.querySelector(".budget b")).fontFamily }));
    expect(families.text).toContain("Geist");
    expect(families.mono).toContain("Geist Mono");
    expect(external).toEqual([]);
  });
});

test.describe("scan", () => {
  test("Start and Stop are one toggle button", async ({ page }) => {
    await openApp(page);
    const toggle = page.locator("#liveToggleBtn");
    await expect(toggle).toHaveText(/Start/);
    await expect(toggle).toHaveAttribute("aria-label", "Start the scan");
    await toggle.click();
    await expect(page.locator("#liveStatus")).toContainText(/checked/i, { timeout: 30000 });
    await expect(toggle).toHaveText(/Stop/);
    await expect(toggle).toHaveAttribute("aria-label", "Stop the scan");
    await toggle.click();
    await expect(toggle).toHaveText(/Start/);
    await expect(page.locator("#liveStatus")).toHaveText("Stopped");
  });

  test("shows a loading state before the first result, then the count", async ({ page }) => {
    await openApp(page);
    await expect(page.locator("#mainTable tbody tr.empty")).toContainText(/Press Start/i);
    await startScan(page);
    await expect(page.locator("#tab-live .count")).toHaveText("1");
    await expect(page.locator("#liveStatus")).toContainText(/1 of 1 coins/);
  });

  test("the three killzone cards are a clock and hold no trades", async ({ page }) => {
    await openApp(page, { start: true });
    const cards = page.locator("#kzBoard .kz");
    await expect(cards).toHaveCount(3);
    await expect(cards.nth(0)).toContainText("London");
    await expect(cards.nth(1)).toContainText("NY AM");
    await expect(cards.nth(2)).toContainText("NY PM");
    await expect(cards.nth(0)).toHaveClass(/active/);
    await expect(cards.nth(0)).toContainText(/Active, ends in/);
    await expect(cards.nth(1)).toContainText(/Starts in/);
    await expect(page.locator("#kzBoard table, #kzBoard .row-open")).toHaveCount(0);
  });
});

test.describe("the detected ALGO London setup", () => {
  test("appears as a fresh A+ long in the Live table", async ({ page }) => {
    await openApp(page, { start: true });
    const row = page.locator("#mainTable tbody tr[data-k]").first();
    await expect(row).toContainText("ALGO");
    await expect(row).toContainText("Long");
    await expect(row).toContainText("A+");
    await expect(row).toContainText("London");
    await expect(row).toContainText(/Fresh, \d+ min left/);
    await expect(row.locator("td.num").nth(0)).toHaveText("0.097110");
  });

  test("the ticket shows entry 0.09711, stop 0.09557 and take profit 0.09942 at 1.5R", async ({ page }) => {
    await openApp(page, { start: true });
    await page.locator(".row-open").first().click();
    const [entry, stop, target] = await numbers(page.locator("#dPrices .v"));
    expect(entry).toBeCloseTo(0.09711, 5);
    expect(stop).toBeCloseTo(0.09557, 4);
    expect(target).toBeCloseTo(0.09942, 4);
    expect(Math.abs(target - entry) / Math.abs(entry - stop)).toBeCloseTo(1.5, 1);
    await expect(page.locator("#dPrices")).toContainText("below entry");
    await expect(page.locator("#dPrices")).toContainText("above entry, 1.5R");
    await expect(page.locator("#dMeta")).toContainText("Risk $50");
    await expect(page.locator("#drawer")).toContainText("Killzone sweep + CHoCH");
  });

  test("the confirmation is the 15m candle that closed at 08:30 UTC", async ({ page }) => {
    await openApp(page, { start: true });
    await page.locator(".row-open").first().click();
    await expect(page.locator("#dSub")).toContainText("10:30 Berlin");
    const info = await page.evaluate(() => ({ entryTime: detailRow.entryTime, tf: detailRow.tf }));
    expect(new Date(info.entryTime).toISOString()).toBe("2026-09-19T08:15:00.000Z");
    expect(info.tf).toBe("15m");
  });
});

test.describe("account and risk settings", () => {
  test("are open by default and update the risk budget", async ({ page }) => {
    await openApp(page);
    for (const id of ["#accountSize", "#riskPctA", "#riskPctAPlus"]) await expect(page.locator(id)).toBeVisible();
    await expect(page.locator("#budgetText")).toHaveText("$0 of $50");
    await page.locator("#accountSize").fill("10000");
    await expect(page.locator("#budgetText")).toHaveText("$0 of $100");
  });

  test("are remembered after a reload", async ({ page }) => {
    await openApp(page);
    await page.locator("#riskPctAPlus").fill("0.8");
    await page.reload();
    await expect(page.locator("#riskPctAPlus")).toHaveValue("0.8");
  });

  test("the risk size follows the grade", async ({ page }) => {
    await openApp(page);
    await page.locator("#riskPctAPlus").fill("0.4");
    await page.locator("#toggleNothing").count();
    await startScan(page);
    await expect(page.locator("#mainTable tbody tr[data-k]").first().locator("td.num").last()).toHaveText("$20");
  });
});
