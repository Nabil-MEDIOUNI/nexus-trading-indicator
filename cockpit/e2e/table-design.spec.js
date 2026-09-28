// The trade table: trades grouped by day, a Source column, one badge style for A and A+, and a roomy trade panel.
const { test, expect, openApp, seedTrade, ASOF } = require("./fixtures");

const HOUR = 3600000;
async function seedDays(app) {
  await seedTrade(app, { id: "ALGO|today", time: ASOF - 2 * HOUR, source: "manual", grade: "A+" }, "closed");
  await seedTrade(app, { id: "ALGO|yesterday", time: ASOF - 26 * HOUR, source: "auto", grade: "A" }, "closed");
  await seedTrade(app, { id: "ALGO|older", time: ASOF - 50 * HOUR, origin: "missed", taken: false, source: "manual", grade: "A" }, "closed");
}

test.describe("trades grouped by day", () => {
  test("History has one group per day, with the Cockpit's trades and yours as sub-groups, each with its count and result", async ({ page, app }) => {
    await seedDays(app);
    await openApp(page, { hash: "#view=history" });
    const heads = page.locator("#historyTable tbody tr.grp");
    await expect(heads).toHaveCount(3);
    await expect(heads.nth(0)).toContainText("Today");
    await expect(heads.nth(1)).toContainText("Yesterday");
    await expect(heads.nth(2)).toContainText(/(Mon|Tue|Wed|Thu|Fri|Sat|Sun) \d{1,2} [A-Z][a-z]{2}/);
    await expect(heads.nth(0)).toContainText("1 trade");
    await expect(heads.nth(0)).toContainText("+2.52R closed");
    const subs = page.locator("#historyTable tbody tr.grp-sub");
    await expect(subs).toHaveText([/Your trades/, /Found by the Cockpit/, /Your trades/]);
    // each day header, then its sub-group, then its trade
    const order = await page.locator("#historyTable tbody tr").evaluateAll((rows) => rows.map((r) => (r.classList.contains("grp") ? "H" : r.classList.contains("grp-sub") ? "S" : "R")).join(""));
    expect(order).toBe("HSRHSRHSR");
  });

  test("a group folds with its button and stays folded after a reload", async ({ page, app }) => {
    await seedDays(app);
    await openApp(page, { hash: "#view=history" });
    const toggle = page.locator("#historyTable tbody tr.grp").first().locator(".grp-toggle");
    await expect(toggle).toHaveAttribute("aria-expanded", "true");
    await toggle.click();
    await expect(toggle).toHaveAttribute("aria-expanded", "false");
    await expect(page.locator("#historyTable tbody tr[data-k]:visible")).toHaveCount(2);
    await page.reload();
    await expect(page.locator("#historyTable tbody tr.grp").first().locator(".grp-toggle")).toHaveAttribute("aria-expanded", "false");
    await expect(page.locator("#historyTable tbody tr[data-k]:visible")).toHaveCount(2);
    await page.locator("#historyTable tbody tr.grp").first().locator(".grp-toggle").click();
    await expect(page.locator("#historyTable tbody tr[data-k]:visible")).toHaveCount(3);
  });

  test("sorting by another column drops the day headers and says why", async ({ page, app }) => {
    await seedDays(app);
    await openApp(page, { hash: "#view=history" });
    await page.locator('#historyTable th[data-sort="setup"] button').click();
    await expect(page.locator("#historyTable tbody tr.grp")).toHaveCount(0);
    await expect(page.locator("#groupNote")).toContainText("sorted by setup");
    await page.locator('#historyTable th[data-sort="time"] button').click();
    await page.locator('#historyTable th[data-sort="time"] button').click();
    await expect(page.locator("#historyTable tbody tr.grp").first()).toBeVisible();
    await expect(page.locator("#groupNote")).toBeHidden();
  });

  test("the Open list shows no day header when it holds a single day", async ({ page, app }) => {
    await seedTrade(app, { id: "ALGO|running", time: ASOF - 20 * 60000, source: "manual" }, "open");
    await openApp(page, { hash: "#view=open" });
    await expect(page.locator("#openTable tbody tr[data-k]")).toHaveCount(1);
    await expect(page.locator("#openTable tbody tr.grp")).toHaveCount(0);
  });
});

test.describe("source column and grade badges", () => {
  test("every trade says where it came from, in its own column", async ({ page, app }) => {
    await seedDays(app);
    await openApp(page, { hash: "#view=history" });
    await expect(page.locator("#historyTable thead th").filter({ hasText: "Source" })).toBeVisible();
    await expect(page.locator("#historyTable tbody .src.taken")).toHaveText("Taken");
    await expect(page.locator("#historyTable tbody .src.auto")).toHaveText("Auto");
    await expect(page.locator("#historyTable tbody .src.missed")).toHaveText("Missed");
    await expect(page.locator("#historyTable tbody td.col-setup .src")).toHaveCount(0); // not inside the setup cell
  });

  test("A and A+ share one badge shape and differ only in emphasis", async ({ page, app }) => {
    await seedDays(app);
    await openApp(page, { hash: "#view=history" });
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
  test("it opens as a large window in the middle of a desktop screen, the chart beside the details", async ({ page, app }) => {
    await seedDays(app);
    await page.setViewportSize({ width: 1440, height: 900 });
    await openApp(page, { hash: "#view=history" });
    await page.locator(".row-open").first().click();
    const box = await page.locator("#drawer").boundingBox();
    expect(box.width).toBeGreaterThanOrEqual(1440 - 32 - 16);
    expect(Math.round(box.height)).toBe(900 - 32);
    expect(box.x).toBeGreaterThanOrEqual(4); expect(box.x).toBeLessThanOrEqual(24); // centred (the page scrollbar takes a few pixels)
    const chartBox = await page.locator("#chartWrap").boundingBox(), statusBox = await page.locator("#dStatus").boundingBox();
    expect(chartBox.x + chartBox.width).toBeLessThanOrEqual(statusBox.x); // the chart on the left, the details on the right
    expect(chartBox.width).toBeGreaterThan(800);
    await expect(page.locator("#dStatus")).toContainText(/Take profit hit|Stop loss hit/);
    await expect(page.locator("#dPrices .p")).toHaveCount(3);
    await expect(page.locator("#drawerFoot")).toBeVisible();
  });

  test("it fills the screen on a phone", async ({ page, app }) => {
    await seedDays(app);
    await page.setViewportSize({ width: 390, height: 844 });
    await openApp(page, { hash: "#view=history" });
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
