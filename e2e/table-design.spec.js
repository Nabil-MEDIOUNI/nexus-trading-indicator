// The trade table: trades grouped by day, a Source column, one badge style for A and A+, and a roomy trade panel.
const { test, expect, openApp, seedTrade, ASOF } = require("./fixtures");

const HOUR = 3600000;
async function seedDays(app) {
  await seedTrade(app, { id: "ALGO|today", time: ASOF - 2 * HOUR, source: "manual", grade: "A+" }, "closed");
  await seedTrade(app, { id: "ALGO|yesterday", time: ASOF - 26 * HOUR, source: "auto", grade: "A" }, "closed");
  await seedTrade(app, { id: "ALGO|older", time: ASOF - 50 * HOUR, origin: "missed", taken: false, source: "manual", grade: "A" }, "closed");
}

test.describe("trades grouped by day", () => {
  test("Journaled shows Today, Yesterday and a dated header, each with its trade count and result", async ({ page, app }) => {
    await seedDays(app);
    await openApp(page, { hash: "#view=journaled" });
    const heads = page.locator("#mainTable tbody tr.grp");
    await expect(heads).toHaveCount(3);
    await expect(heads.nth(0)).toContainText("Today");
    await expect(heads.nth(1)).toContainText("Yesterday");
    await expect(heads.nth(2)).toContainText(/(Mon|Tue|Wed|Thu|Fri|Sat|Sun) \d{1,2} [A-Z][a-z]{2}/);
    await expect(heads.nth(0)).toContainText("1 trade");
    await expect(heads.nth(0)).toContainText("+2.52R closed");
    await expect(heads.nth(0)).toContainText("+$126");
    // the header comes before its own trade
    const order = await page.locator("#mainTable tbody tr").evaluateAll((rows) => rows.map((r) => (r.classList.contains("grp") ? "H" : "R")).join(""));
    expect(order).toBe("HRHRHR");
  });

  test("a group folds with its button and stays folded after a reload", async ({ page, app }) => {
    await seedDays(app);
    await openApp(page, { hash: "#view=journaled" });
    const toggle = page.locator("#mainTable tbody tr.grp").first().locator(".grp-toggle");
    await expect(toggle).toHaveAttribute("aria-expanded", "true");
    await toggle.click();
    await expect(toggle).toHaveAttribute("aria-expanded", "false");
    await expect(page.locator("#mainTable tbody tr[data-k]:visible")).toHaveCount(2);
    await page.reload();
    await expect(page.locator("#mainTable tbody tr.grp").first().locator(".grp-toggle")).toHaveAttribute("aria-expanded", "false");
    await expect(page.locator("#mainTable tbody tr[data-k]:visible")).toHaveCount(2);
    await page.locator("#mainTable tbody tr.grp").first().locator(".grp-toggle").click();
    await expect(page.locator("#mainTable tbody tr[data-k]:visible")).toHaveCount(3);
  });

  test("sorting by another column drops the day headers and says why", async ({ page, app }) => {
    await seedDays(app);
    await openApp(page, { hash: "#view=journaled" });
    await page.locator('#mainTable th[data-sort="grade"] button').click();
    await expect(page.locator("#mainTable tbody tr.grp")).toHaveCount(0);
    await expect(page.locator("#groupNote")).toContainText("sorted by grade");
    await page.locator('#mainTable th[data-sort="time"] button').click();
    await page.locator('#mainTable th[data-sort="time"] button').click();
    await expect(page.locator("#mainTable tbody tr.grp").first()).toBeVisible();
    await expect(page.locator("#groupNote")).toBeHidden();
  });

  test("the Live list shows no day header when it holds a single day", async ({ page, app }) => {
    await seedTrade(app, { id: "ALGO|running", time: ASOF - 20 * 60000, source: "manual" }, "open");
    await openApp(page);
    await expect(page.locator("#mainTable tbody tr[data-k]")).toHaveCount(1);
    await expect(page.locator("#mainTable tbody tr.grp")).toHaveCount(0);
  });
});

test.describe("source column and grade badges", () => {
  test("every trade says where it came from, in its own column", async ({ page, app }) => {
    await seedDays(app);
    await openApp(page, { hash: "#view=journaled" });
    await expect(page.locator("#mainTable thead th").filter({ hasText: "Source" })).toBeVisible();
    await expect(page.locator("#mainTable tbody .src.taken")).toHaveText("Taken");
    await expect(page.locator("#mainTable tbody .src.auto")).toHaveText("Auto");
    await expect(page.locator("#mainTable tbody .src.missed")).toHaveText("Missed");
    await expect(page.locator("#mainTable tbody .style-cell .src, #mainTable tbody td.style-cell .source-badge")).toHaveCount(0); // not inside the style cell any more
  });

  test("A and A+ share one badge shape and differ only in emphasis", async ({ page, app }) => {
    await seedDays(app);
    await openApp(page, { hash: "#view=journaled" });
    const read = (sel) => page.locator(sel).first().evaluate((e) => { const c = getComputedStyle(e), r = e.getBoundingClientRect(); return { h: Math.round(r.height), bw: c.borderTopWidth, br: c.borderTopLeftRadius, style: c.borderTopStyle, color: c.borderTopColor }; });
    const ap = await read(".grade.grade-ap"), a = await read(".grade.grade-a");
    expect(ap.h).toBe(a.h);
    expect(ap.bw).toBe(a.bw);
    expect(ap.br).toBe(a.br);
    expect(ap.style).toBe("solid");
    expect(a.style).toBe("solid");
    expect(ap.color).not.toBe(a.color);
  });
});

test.describe("the trade panel", () => {
  test("it is wide and takes the full height on a desktop screen", async ({ page, app }) => {
    await seedDays(app);
    await page.setViewportSize({ width: 1440, height: 900 });
    await openApp(page, { hash: "#view=journaled" });
    await page.locator(".row-open").first().click();
    const box = await page.locator("#drawer").boundingBox();
    expect(box.width).toBeGreaterThanOrEqual(760);
    expect(box.width).toBeLessThanOrEqual(0.62 * 1440);
    expect(Math.round(box.height)).toBe(900);
    await expect(page.locator("#dStatus")).toContainText(/Take profit reached|Stop loss reached/);
    await expect(page.locator("#dPrices .p")).toHaveCount(3);
    await expect(page.locator("#drawerFoot")).toBeVisible();
  });

  test("it fills the screen on a phone", async ({ page, app }) => {
    await seedDays(app);
    await page.setViewportSize({ width: 390, height: 844 });
    await openApp(page, { hash: "#view=journaled" });
    await page.locator(".row-open").first().click();
    const box = await page.locator("#drawer").boundingBox();
    expect(Math.round(box.width)).toBe(390);
    expect(Math.round(box.height)).toBe(844);
  });

  test("the rule checks are a numbered list with a pass mark for every step", async ({ page }) => {
    await openApp(page, { start: true }); // the detected ALGO London setup carries its sweep and confirmation
    await page.locator(".row-open").first().click();
    await page.locator("#whyBox summary").click();
    const items = page.locator("#ruleChecks li");
    expect(await items.count()).toBeGreaterThanOrEqual(5);
    await expect(page.locator("#ruleChecks li.fail")).toHaveCount(0);
    await expect(items.first()).toContainText("killzone");
  });
});
