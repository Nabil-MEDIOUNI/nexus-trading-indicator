// The trade chart: adjustable axes like a charting platform, hover, and accuracy of what is drawn.
const { test, expect, openApp } = require("./fixtures");

async function openChart(page) {
  await openApp(page, { start: true });
  await page.locator(".row-open").first().click();
  await expect(page.locator("#chartOv")).toBeVisible();
  await page.waitForFunction(() => chart.view && chart.lay);
  await page.locator("#chartWrap").evaluate((e) => e.scrollIntoView({ block: "center" })); // the panel scrolls, so bring the whole chart into view like a person would
}
const geo = (page) => page.evaluate(() => ({
  barPx: chart.lay.barPx, range: chart.cur.hi - chart.cur.lo, ph: chart.lay.ph, pw: chart.lay.pw, L: chart.lay.L, R: chart.lay.R, T: chart.lay.T, w: chart.w, h: chart.h,
  from: chart.view.from, to: chart.view.to, yv: !!chart.yv,
  // height in pixels of the tallest candle on screen
  tallest: Math.max(...chart.bars.slice(Math.max(0, Math.floor(chart.view.from)), Math.ceil(chart.view.to)).map((b) => ((b.high - b.low) / (chart.cur.hi - chart.cur.lo)) * chart.lay.ph)),
}));
async function drag(page, from, to) {
  const box = await page.locator("#chartOv").boundingBox();
  await page.mouse.move(box.x + from.x, box.y + from.y);
  await page.mouse.down();
  await page.mouse.move(box.x + (from.x + to.x) / 2, box.y + (from.y + to.y) / 2, { steps: 4 });
  await page.mouse.move(box.x + to.x, box.y + to.y, { steps: 4 });
  await page.mouse.up();
}

test.describe("adjusting the axes", () => {
  // The directions are TradingView's (the trader's report of 2026-09-24): up on the price axis stretches the candles, down
  // squeezes them; left on the time axis stretches them, right squeezes them.
  test("dragging the price axis up makes the candles taller, down makes them shorter", async ({ page }) => {
    await openChart(page);
    const g0 = await geo(page);
    await drag(page, { x: g0.w - g0.R / 2, y: g0.T + g0.ph / 2 }, { x: g0.w - g0.R / 2, y: g0.T + g0.ph / 2 - 70 });
    const g1 = await geo(page);
    expect(g1.yv).toBe(true);
    expect(g1.range).toBeLessThan(g0.range);
    expect(g1.tallest).toBeGreaterThan(g0.tallest * 1.2);
    expect(g1.barPx).toBeCloseTo(g0.barPx, 5); // the width did not change
    await drag(page, { x: g0.w - g0.R / 2, y: g0.T + g0.ph / 2 }, { x: g0.w - g0.R / 2, y: g0.T + g0.ph / 2 + 140 });
    const g2 = await geo(page);
    expect(g2.tallest).toBeLessThan(g1.tallest);
  });

  test("dragging the time axis left makes the candles wider, right makes them narrower, the newest candle stays put", async ({ page }) => {
    await openChart(page);
    const g0 = await geo(page);
    await drag(page, { x: g0.L + g0.pw / 2, y: g0.h - 8 }, { x: g0.L + g0.pw / 2 - 90, y: g0.h - 8 });
    const g1 = await geo(page);
    expect(g1.barPx).toBeGreaterThan(g0.barPx * 1.3);
    expect(g1.yv).toBe(false); // the price scale stays automatic and fits the candles on screen, like TradingView
    expect(g1.to).toBeCloseTo(g0.to, 6); // the right edge is the anchor, like TradingView
    await drag(page, { x: g0.L + g0.pw / 2, y: g0.h - 8 }, { x: g0.L + g0.pw / 2 + 200, y: g0.h - 8 });
    expect((await geo(page)).barPx).toBeLessThan(g1.barPx);
  });

  test("dragging inside the chart pans time and price", async ({ page }) => {
    await openChart(page);
    const g0 = await geo(page);
    await drag(page, { x: g0.L + g0.pw / 2, y: g0.T + g0.ph / 2 }, { x: g0.L + g0.pw / 2 - 120, y: g0.T + g0.ph / 2 + 40 });
    const g1 = await geo(page);
    expect(g1.from).toBeGreaterThan(g0.from);
    expect(g1.yv).toBe(true);
  });

  test("the wheel zooms time, Ctrl and wheel zooms price", async ({ page }) => {
    await openChart(page);
    const g0 = await geo(page), box = await page.locator("#chartOv").boundingBox();
    await page.mouse.move(box.x + g0.L + g0.pw / 2, box.y + g0.T + g0.ph / 2);
    await page.mouse.wheel(0, -400);
    const g1 = await geo(page);
    expect(g1.barPx).toBeGreaterThan(g0.barPx);
    expect(g1.yv).toBe(false);
    await page.keyboard.down("Control");
    await page.mouse.wheel(0, -400);
    await page.keyboard.up("Control");
    expect((await geo(page)).range).toBeLessThan(g1.range);
  });

  test("double clicks reset one axis or both, and the buttons do the same", async ({ page }) => {
    await openChart(page);
    const g0 = await geo(page), box = await page.locator("#chartOv").boundingBox();
    await drag(page, { x: g0.w - g0.R / 2, y: g0.T + g0.ph / 2 }, { x: g0.w - g0.R / 2, y: g0.T + g0.ph / 2 + 70 });
    await drag(page, { x: g0.L + g0.pw / 2, y: g0.h - 8 }, { x: g0.L + g0.pw / 2 - 90, y: g0.h - 8 });
    expect((await geo(page)).yv).toBe(true);
    await page.mouse.dblclick(box.x + g0.w - g0.R / 2, box.y + g0.T + g0.ph / 2);
    expect((await geo(page)).yv).toBe(false);
    expect((await geo(page)).barPx).toBeGreaterThan(g0.barPx); // the time stretch stays
    await page.mouse.dblclick(box.x + g0.L + g0.pw / 2, box.y + g0.h - 8);
    expect((await geo(page)).barPx).toBeCloseTo(g0.barPx, 5);
    await drag(page, { x: g0.w - g0.R / 2, y: g0.T + g0.ph / 2 }, { x: g0.w - g0.R / 2, y: g0.T + g0.ph / 2 + 70 });
    await page.locator("#chartFit").click();
    expect((await geo(page)).yv).toBe(false);
    await drag(page, { x: g0.L + g0.pw / 2, y: g0.T + g0.ph / 2 }, { x: g0.L + g0.pw / 2 - 150, y: g0.T + g0.ph / 2 });
    await page.locator("#chartReset").click();
    const g3 = await geo(page);
    expect(g3.from).toBeCloseTo(g0.from, 5);
    expect(g3.barPx).toBeCloseTo(g0.barPx, 5);
  });

  test("the view is remembered per timeframe", async ({ page }) => {
    await openChart(page);
    const g0 = await geo(page);
    await drag(page, { x: g0.L + g0.pw / 2, y: g0.h - 8 }, { x: g0.L + g0.pw / 2 - 90, y: g0.h - 8 });
    const stretched = (await geo(page)).barPx;
    await page.locator('#tfTabs [data-tf="1h"]').click();
    await expect(page).toHaveURL(/tf=1h/);
    await page.locator('#tfTabs [data-tf="15m"]').click();
    expect((await geo(page)).barPx).toBeCloseTo(stretched, 5);
  });
});

test.describe("hover", () => {
  test("shows the candle time in Berlin and its prices", async ({ page }) => {
    await openChart(page);
    const g = await geo(page), box = await page.locator("#chartOv").boundingBox();
    await page.mouse.move(box.x + g.L + g.pw * 0.6, box.y + g.T + g.ph * 0.5);
    const tip = page.locator("#chartTip");
    await expect(tip).toBeVisible();
    await expect(tip).toContainText("Berlin");
    await expect(tip).toContainText(/O \d/);
    await expect(tip).toContainText(/H \d/);
    await expect(tip).toContainText(/At cursor .*R/);
    await page.mouse.move(box.x + 5, box.y + 5);
    await expect(tip).toBeHidden();
  });
});

test.describe("what is drawn is accurate", () => {
  test("the entry marker sits on the confirmation candle: 08:15 UTC, close 0.09711", async ({ page }) => {
    await openChart(page);
    const c = await page.evaluate(() => { const i = findBarIdxByTime(chart.bars, markTime(chart.row)); return { time: chart.bars[i].time, close: chart.bars[i].close }; });
    expect(new Date(c.time).toISOString()).toBe("2026-09-19T08:15:00.000Z");
    expect(c.close).toBe(0.09711);
  });

  test("the level band is the Asia low, and London starts at 06:00 UTC (08:00 Berlin)", async ({ page }) => {
    await openChart(page);
    const z = await page.evaluate(() => ({ hi: chart.row.zone.hi, lo: chart.row.zone.lo, london: sessionOf(Date.UTC(2026, 8, 19, 6, 0)), asia: sessionOf(Date.UTC(2026, 8, 19, 3, 0)), late: sessionOf(Date.UTC(2026, 8, 19, 9, 0)) }));
    expect(z.hi).toBeCloseTo(0.09622, 5); // the previous killzone low that London took
    expect(z.lo).toBeCloseTo(0.09562, 5); // how far it went
    expect(z.london).toBe("London");
    expect(z.asia).toBe("Asia");
    expect(z.late).not.toBe("London");
  });

  test("the price flags sit on the pixel rows of the entry, stop and take profit", async ({ page }) => {
    await openChart(page);
    const px = await page.evaluate(() => {
      const c = document.getElementById("chartBase"), ctx = c.getContext("2d"), dpr = chart.dpr, { y } = chart.lay, r = chart.row, x = Math.round((chart.w - chart.lay.R + 6) * dpr);
      const at = (price) => { const d = ctx.getImageData(x, Math.round(y(price) * dpr) - 2, 1, 1).data; return [d[0], d[1], d[2]]; };
      return { entry: at(r.entry), stop: at(r.stop), target: at(r.target) };
    });
    const near = (a, b) => a.every((v, i) => Math.abs(v - b[i]) < 40);
    expect(near(px.stop, [179, 55, 47])).toBe(true);   // red flag
    expect(near(px.target, [27, 127, 75])).toBe(true); // green flag
    expect(near(px.entry, [21, 24, 31])).toBe(true);   // dark flag
  });

  test("the stop, entry and take profit lines match the ticket numbers", async ({ page }) => {
    await openChart(page);
    const ok = await page.evaluate(() => {
      const r = chart.row, ticket = [...document.querySelectorAll("#dPrices .v")].map((e) => parseFloat(e.textContent));
      return [r.entry, r.stop, r.target].map((p, i) => Math.abs(p - ticket[i]) / p < 2e-5); // the ticket rounds to the price's decimals
    });
    expect(ok).toEqual([true, true, true]);
  });

  test("the time axis labels are in Berlin time on round hours", async ({ page }) => {
    await openChart(page);
    const hours = await page.evaluate(() => { const l = chart.lay, out = []; for (let i = Math.floor(l.from); i < Math.ceil(l.to); i++) { const b = chart.bars[i]; if (b) { const v = bp(b.time); if (v.m === 0 && v.h % 4 === 0) out.push(`${v.h}`); } } return out; });
    expect(hours.length).toBeGreaterThan(0);
    // 08:00 Berlin is the London open, which is 06:00 UTC in summer
    const berlin8 = await page.evaluate(() => bp(Date.UTC(2026, 8, 19, 6, 0)).h);
    expect(berlin8).toBe(8);
  });
});
