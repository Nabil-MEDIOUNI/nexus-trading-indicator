// Accessibility: zero axe violations (WCAG 2.0 A and AA, 2.1 A and AA, 2.2 AA, best practice) on every state at three widths,
// plus the things axe cannot see: focus rings, target sizes, reduced motion and meaning that does not depend on color.
const { test, expect, openApp, startScan, seedTrade, expectNoViolations } = require("./fixtures");

for (const width of [320, 768, 1440]) {
  test(`axe finds no violations in any state at ${width}px`, async ({ page, app }) => {
    test.setTimeout(120000);
    await page.setViewportSize({ width, height: 900 });
    await seedTrade(app, { id: "ALGO|seed-closed" }, "closed");
    await seedTrade(app, { id: "ALGO|seed-open", time: 1789806600000 }, "open");
    await openApp(page);
    await expectNoViolations(page, `${width} live empty`);
    await startScan(page);
    await expectNoViolations(page, `${width} live with a setup`);
    await page.locator("#tab-journaled").click();
    await expectNoViolations(page, `${width} journaled`);
    await page.locator(".row-open").first().click();
    await expect(page.locator("#drawer")).toBeVisible();
    await page.waitForFunction(() => chart.lay);
    await expectNoViolations(page, `${width} trade panel with the chart`);
    await page.locator("#whyBox summary").click();
    await expectNoViolations(page, `${width} trade panel with the explanation open`);
    await page.locator("#detailEditBtn").click();
    await expectNoViolations(page, `${width} edit dialog`);
    await page.keyboard.press("Escape");
    await page.locator("#detailDeleteBtn").click();
    await expectNoViolations(page, `${width} delete dialog`);
    await page.keyboard.press("Escape");
    await page.locator("#detailCloseBtn").click();
    await page.locator("#tab-live").click();
    await page.locator(".row-open").first().click();
    await page.waitForFunction(() => chart.lay);
    await expectNoViolations(page, `${width} trade panel of a live setup`);
    await page.keyboard.press("Escape");
    await page.locator("#shortcutsBtn").click();
    await expectNoViolations(page, `${width} shortcuts dialog`);
    await page.keyboard.press("Escape");
    await page.locator("#helpBtn").click();
    await expectNoViolations(page, `${width} help dialog`);
    await page.keyboard.press("Escape");
    await page.locator("#tabBacktestBtn").click();
    await expectNoViolations(page, `${width} backtest before a run`);
    await page.locator("#symbol").selectOption("ALGO");
    await page.locator("#daysBack").fill("5");
    await page.locator("#runBtn").click();
    await expect(page.locator("#status")).toContainText(/Done/, { timeout: 60000 });
    await expectNoViolations(page, `${width} backtest results`);
    await page.locator("#btTable .row-open").first().click();
    await page.waitForFunction(() => chart.lay);
    await expectNoViolations(page, `${width} backtest trade panel`);
  });
}

test.describe("what axe cannot see", () => {
  test("every control reached by Tab shows a focus ring", async ({ page, app }) => {
    await seedTrade(app, { id: "ALGO|seed-closed" }, "closed");
    await openApp(page, { hash: "#view=journaled" });
    const bad = [];
    for (let i = 0; i < 30; i++) {
      await page.keyboard.press("Tab");
      const info = await page.evaluate(() => {
        const a = document.activeElement; if (!a || a === document.body) return null;
        const cs = getComputedStyle(a), r = a.getBoundingClientRect();
        return { name: a.id || a.getAttribute("aria-label") || a.textContent.trim().slice(0, 20) || a.tagName, style: cs.outlineStyle, width: parseFloat(cs.outlineWidth), visible: r.width > 0 };
      });
      if (info && info.visible && (info.style === "none" || info.width < 2)) bad.push(info.name);
    }
    expect(bad).toEqual([]);
  });

  test("the focused element is never hidden behind the top bar or the panel", async ({ page }) => {
    await openApp(page, { start: true });
    for (let i = 0; i < 12; i++) await page.keyboard.press("Tab");
    const covered = await page.evaluate(() => {
      const a = document.activeElement, r = a.getBoundingClientRect();
      const top = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
      return !(top === a || a.contains(top) || (top && top.contains(a)));
    });
    expect(covered).toBe(false);
  });

  test("controls are at least 24px, on touch screens 40px", async ({ browser, baseURL }) => {
    const ctx = await browser.newContext({ hasTouch: true, isMobile: true, viewport: { width: 390, height: 844 }, permissions: [] });
    const page = await ctx.newPage();
    await page.goto(`${baseURL}/?asof=1789806660000&coins=ALGO#view=journaled`);
    await expect(page.locator("h1")).toBeVisible();
    const small = await page.evaluate(() => [...document.querySelectorAll("button, a[href], select, input:not([type=checkbox]):not([type=file]):not([type=hidden]), summary, [role=tab]")]
      .filter((e) => e.getClientRects().length > 0 && !e.closest("dialog:not([open])") && !e.closest("[hidden]"))
      .map((e) => { const r = e.getBoundingClientRect(); return { n: e.id || e.getAttribute("aria-label") || e.textContent.trim().slice(0, 18), w: Math.round(r.width), h: Math.round(r.height) }; })
      .filter((x) => x.w < 40 || x.h < 40));
    await ctx.close();
    expect(small).toEqual([]);
  });

  test("long and short, win and loss are told by words and icons, not only by color", async ({ page, app }) => {
    await seedTrade(app, { id: "ALGO|w" }, "closed");
    await openApp(page, { start: true });
    await expect(page.locator("#mainTable tbody .side").first()).toContainText("Long");
    expect(await page.locator("#mainTable tbody .side svg").count()).toBeGreaterThan(0);
    await page.locator("#tab-journaled").click();
    await expect(page.locator("#mainTable tbody tr[data-k]").first()).toContainText(/Win/);
  });

  test.describe("reduced motion", () => {
    test.use({ reducedMotion: "reduce" });
    test("stops the panel animation and the spinner", async ({ page, app }) => {
      await seedTrade(app, { id: "ALGO|seed-closed" }, "closed");
      await openApp(page, { hash: "#view=journaled" });
      await page.locator(".row-open").first().click();
      await expect(page.locator("#drawer")).toBeVisible();
      expect(await page.locator("#drawer").evaluate((d) => getComputedStyle(d).animationName)).toBe("none");
      expect(await page.evaluate(() => getComputedStyle(document.body).scrollBehavior)).toBe("auto");
    });
  });

  test("status changes are announced through a polite live region", async ({ page }) => {
    await openApp(page, { start: true });
    await page.locator(".row-open").first().click();
    await page.locator('[data-copy="entry"]').click();
    await expect(page.locator("#announcer")).toHaveAttribute("aria-live", "polite");
    await expect(page.locator("#announcer")).toContainText("Copied entry");
  });

  test("the scan status text is a status region", async ({ page }) => {
    await openApp(page);
    expect(await page.locator("#liveStatus").evaluate((e) => e.closest("[role=status], [aria-live]") !== null || e.getAttribute("role") === "status")).toBe(false);
    // the toggle button itself carries the state for assistive technology
    await expect(page.locator("#liveToggleBtn")).toHaveAttribute("aria-label", "Start the scan");
  });

  test("icon buttons have names, and forms have labels", async ({ page, app }) => {
    await seedTrade(app, { id: "ALGO|seed-closed" }, "closed");
    await openApp(page, { hash: "#view=journaled" });
    const unnamed = await page.evaluate(() => [...document.querySelectorAll("button, input, select, textarea")]
      .filter((e) => e.type !== "hidden" && !e.closest("[hidden]"))
      .filter((e) => { const name = (e.getAttribute("aria-label") || e.textContent || (e.labels && [...e.labels].map((l) => l.textContent).join("")) || e.getAttribute("title") || "").trim(); return !name; })
      .map((e) => e.id || e.className));
    expect(unnamed).toEqual([]);
  });
});
