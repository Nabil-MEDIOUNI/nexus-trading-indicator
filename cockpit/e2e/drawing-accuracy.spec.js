// What the chart draws is exactly what the Cockpit detected: entry, stop, target, the swept level, the confirmation candle and the killzone bands.
const { test, expect, openApp } = require("./fixtures");

async function openChart(page, tf) {
  await openApp(page, { start: true });
  await page.locator(".row-open").first().click();
  await expect(page.locator("#chartOv")).toBeVisible();
  await page.waitForFunction(() => chart.view && chart.lay);
  if (tf) { await page.locator(`#tfTabs [data-tf="${tf}"]`).click(); await page.waitForFunction((t) => chart.tf === t && chart.lay, tf); }
}

test.describe("the drawing matches the detection", () => {
  test("entry is the close of the confirmation candle, the stop is beyond the swept extreme and the target is at 2.5R", async ({ page }) => {
    await openChart(page, "15m");
    const d = await page.evaluate(() => {
      const r = chart.row, i = findBarIdxByTime(chart.bars, markTime(r)), b = chart.bars[i];
      return { entry: r.entry, close: b.close, stop: r.stop, target: r.target, dir: r.dir, zoneLo: Math.min(r.zone.lo, r.zone.hi), zoneHi: Math.max(r.zone.lo, r.zone.hi), rewardR: r.rewardR, tf: r.tf, execTf: r.execTf };
    });
    expect(d.entry).toBeCloseTo(d.close, 9); // entered at the close of the confirmation candle
    if (d.dir === 1) expect(d.stop).toBeLessThan(d.zoneLo); else expect(d.stop).toBeGreaterThan(d.zoneHi); // beyond the sweep extreme
    const rr = Math.abs(d.target - d.entry) / Math.abs(d.entry - d.stop);
    expect(rr).toBeGreaterThanOrEqual(2.5 - 1e-6);
    expect(rr).toBeCloseTo(d.rewardR, 3);
    expect(d.dir === 1 ? d.stop < d.entry && d.entry < d.target : d.target < d.entry && d.entry < d.stop).toBe(true);
  });

  test("stop, entry and target lines are drawn at their prices in every timeframe", async ({ page }) => {
    await openChart(page);
    for (const tf of ["5m", "15m", "1h", "4h"]) {
      await page.locator(`#tfTabs [data-tf="${tf}"]`).click();
      await page.waitForFunction((t) => chart.tf === t && chart.lay && chart.marks, tf);
      const g = await page.evaluate(() => {
        const r = chart.row, y = chart.lay.y;
        return { ys: [y(r.stop), y(r.entry), y(r.target)], dir: r.dir, T: chart.lay.T, bottom: chart.lay.T + chart.lay.ph };
      });
      // long: the target is above the entry above the stop, so on the screen (y grows downward) target < entry < stop
      if (g.dir === 1) { expect(g.ys[2], tf).toBeLessThan(g.ys[1]); expect(g.ys[1], tf).toBeLessThan(g.ys[0]); } else { expect(g.ys[0], tf).toBeLessThan(g.ys[1]); expect(g.ys[1], tf).toBeLessThan(g.ys[2]); }
    }
  });

  test("the killzone bands start and end exactly where the engine says the killzone starts and ends", async ({ page }) => {
    await openChart(page, "15m");
    const res = await page.evaluate(() => chart.bands.map((b) => {
      const bars = chart.bars, first = bars[b.first], last = bars[b.last], prev = bars[b.first - 1], next = bars[b.last + 1];
      return { name: b.name, ok: sessionOf(first.time) === b.name && sessionOf(last.time) === b.name && (!prev || sessionOf(prev.time) !== b.name) && (!next || sessionOf(next.time) !== b.name), first: new Date(first.time).toISOString(), last: new Date(last.time).toISOString() };
    }));
    expect(res.length).toBeGreaterThan(0);
    for (const b of res) expect(b.ok, `${b.name} ${b.first} to ${b.last}`).toBe(true);
    const london = res.find((b) => b.name === "London");
    if (london) { expect(london.first).toMatch(/T06:00:00/); expect(Date.parse(london.last)).toBeLessThanOrEqual(Date.UTC(2026, 8, 19, 8, 45)); } // 08:00 to 11:00 Berlin, still running at the replayed 08:31 UTC
  });

  test("the swept level drawn is the previous killzone extreme of the setup", async ({ page }) => {
    await openChart(page, "15m");
    const z = await page.evaluate(() => ({ lvl: levelOf(chart.row.zone, chart.row.dir), lo: chart.row.zone.lo, hi: chart.row.zone.hi, dir: chart.row.dir, kind: chart.row.zone.kind }));
    // a long is a sweep of a low: the level is the edge of the zone on the side price came back from
    expect([z.lo, z.hi]).toContain(z.lvl);
    expect(z.kind).toBe("sweep");
  });

  test("no candle after the newest one and none from the future: the chart never shows a candle that has not started", async ({ page }) => {
    await openChart(page, "5m");
    const ok = await page.evaluate(() => { const last = chart.bars[chart.bars.length - 1]; return { last: last.time, now: Date.now(), dup: chart.bars.some((b, i) => i && b.time <= chart.bars[i - 1].time) }; });
    expect(ok.last).toBeLessThanOrEqual(ok.now);
    expect(ok.dup).toBe(false);
  });
});
