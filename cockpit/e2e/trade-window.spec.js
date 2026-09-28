// The trade window: on wide screens the chart fills the height and never scrolls away, the details scroll on their own
// beside it; on narrow screens the chart comes first. A journal trade tells its story: the entry, the exit, what to learn.
const { test, expect, openApp, seedTrade, hasHorizontalOverflow } = require("./fixtures");

const layout = (page) => page.evaluate(() => {
  const r = (id) => document.getElementById(id).getBoundingClientRect();
  const body = document.getElementById("drawerBody"), side = document.getElementById("dSide");
  return { vh: innerHeight, vw: innerWidth, chart: r("chartWrap"), side: r("dSide"), bodyScrolls: body.scrollHeight > body.clientHeight + 1, sideScrolls: side.scrollHeight > side.clientHeight + 1 };
});

test.describe("the trade window", () => {
  test("wide screen: the chart fills the height beside the details, and only the details scroll", async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await openApp(page, { start: true });
    await page.locator("#enterTable .row-open").first().click();
    await page.waitForFunction(() => chart.lay);
    const l = await layout(page);
    expect(l.chart.height).toBeGreaterThan(l.vh * 0.6);
    expect(l.chart.width).toBeGreaterThan(l.vw * 0.55);
    expect(l.side.left).toBeGreaterThanOrEqual(l.chart.right); // side by side, never on top of each other
    expect(l.bodyScrolls).toBe(false);
    // scrolling the details leaves the chart where it is
    const before = (await page.locator("#chartWrap").boundingBox()).y;
    await page.locator("#dSide").evaluate((e) => { e.scrollTop = e.scrollHeight; });
    expect((await page.locator("#chartWrap").boundingBox()).y).toBe(before);
  });

  test("narrow screen: full screen, the chart first and tall enough to read, the details below, no sideways scroll", async ({ page }) => {
    await page.setViewportSize({ width: 820, height: 1000 });
    await openApp(page, { start: true });
    await page.locator("#enterTable .row-open").first().click();
    await page.waitForFunction(() => chart.lay);
    const l = await layout(page);
    expect(l.chart.height).toBeGreaterThanOrEqual(360);
    expect(l.side.top).toBeGreaterThanOrEqual(l.chart.bottom);
    expect(await page.locator("#drawer").evaluate((d) => d.scrollWidth > d.clientWidth + 1)).toBe(false);
    expect(await hasHorizontalOverflow(page)).toBe(false);
  });

  test("a journal trade tells why the Cockpit took it, how it closed and what to learn", async ({ page, app }) => {
    const id = await seedTrade(app, { id: "ALGO|story" }, "closed");
    await openApp(page, { hash: `#view=history&trade=${encodeURIComponent(id)}` });
    await expect(page.locator("#drawer")).toBeVisible();
    await expect(page.locator("#storyBox")).toBeVisible();
    await expect(page.locator("#storyEntry li").first()).toHaveText("Killzone sweep + CHoCH, grade A+, London.");
    await expect(page.locator("#storyExit")).toContainText("Closed at the take profit +2.52R.");
  });
});

test("How it works has the rules in words and in pictures, with arrow keys between the tabs", async ({ page }) => {
  await openApp(page);
  await page.locator("#helpBtn").click();
  await expect(page.locator("#helpWords")).toBeVisible();
  await page.locator("#helpTabWords").press("ArrowRight");
  await expect(page.locator("#helpPics")).toBeVisible();
  await expect(page.locator("#helpTabPics")).toHaveAttribute("aria-selected", "true");
  await expect(page.locator("#helpPics figure")).toHaveCount(4);
  await expect(page.locator("#helpPics svg[role=img]")).toHaveCount(4);
});
