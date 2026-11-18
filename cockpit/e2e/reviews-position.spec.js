// Reviews: the trade on the chart. A new trade of the trader's own drawn on the chart, the position and its dots, lessons
// on a setup, the block of a trade in play, the ruler, deleting only after a yes and the bin.
const { test, expect, ASOF } = require("./fixtures");
const { AT, setup, seed, idOf, ready, trades, talk, openReviews } = require("./reviews-helpers");
const fs = require("fs");
const path = require("path");

test.use({ serverEnv: { NEXUS_CLAUDE_CMD: path.join(__dirname, "fake-claude.py") } });

test.describe("Reviews", () => {
  test("a new trade's coin is the chart's coin: candles that do not come never leave the last trade's chart under its name", async ({ page, app }) => {
    // the trader, 2026-10-13: "when i'm trying to create a new trade, i set the coin and then open it, the coin isn't reflecting
    // on the chart, i asked for ETH but i'm getting JTO" (the candles failed to load and the last chart stayed, named ETHUSD)
    seed(app, 1);
    await openReviews(page, "/" + encodeURIComponent(idOf(1))); // an ALGO trade on the chart first
    await expect.poll(() => page.evaluate(() => ChartView.chart.onChart.coin)).toBe("ALGO");
    // ETH's candles do not come (here the test server has none: the same as the trader's server not answering)
    await page.getByRole("button", { name: "New trade" }).click();
    await page.locator('[data-pick-coin="ETH"]').click();
    await page.locator('[data-pick-tf="5m"]').click();
    await page.locator('[data-pick-at]').first().click();
    await page.getByRole("button", { name: "Open the chart" }).click();
    await expect(page.locator("#cvStatus")).toContainText("Did not load", { timeout: 10000 });
    await expect(page.locator("#cvStatus")).toHaveAttribute("title", /^ETH 5m: /);
    await expect(page.locator("#cvStatus")).toHaveClass(/err/);
    expect(await page.evaluate(() => ({ bars: ChartView.chart.bars.length, coin: ChartView.chart.onChart.coin }))).toEqual({ bars: 0, coin: "ETH" }); // nothing of ALGO left
    await expect(page.locator(".cv-legend")).not.toContainText("ALGO");
    await expect(page.getByRole("button", { name: "Draw a long" })).toBeDisabled(); // no position on another coin's prices
    await expect(page.getByRole("button", { name: "Draw a short" })).toBeDisabled();
    // candles that fail once and then come: one click loads them, and the position can be drawn
    await page.getByRole("button", { name: "Cancel" }).click();
    await page.route(/\/api\/candles\?coin=ALGO&tf=5m/, (r) => r.abort());
    await page.getByRole("button", { name: "New trade" }).click();
    await page.locator('[data-pick-coin="ALGO"]').click();
    await page.locator('[data-pick-tf="5m"]').click();
    const local = await page.evaluate((t) => new Intl.DateTimeFormat("sv-SE", { timeZone: "Europe/Berlin", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit" }).format(new Date(t)).replace(" ", "T"), AT - 8 * 3600000);
    await page.locator("#reviewNewAt").fill(local);
    await page.getByRole("button", { name: "Open the chart" }).click();
    await expect(page.locator("#cvStatus")).toContainText("Did not load", { timeout: 10000 });
    await expect(page.locator("#cvStatus")).toHaveAttribute("title", /^ALGO 5m: /);
    await expect(page.getByRole("button", { name: "Draw a long" })).toBeDisabled();
    await page.unroute(/\/api\/candles\?coin=ALGO&tf=5m/);
    await page.getByRole("button", { name: "Try again" }).click();
    await expect.poll(() => page.evaluate(() => ({ bars: ChartView.chart.bars.length > 0, coin: ChartView.chart.onChart.coin, tf: ChartView.chart.onChart.tf })), { timeout: 15000 }).toEqual({ bars: true, coin: "ALGO", tf: "5m" });
    await expect(page.locator(".cv-legend")).toContainText("ALGO / U.S. Dollar · 5 ·");
    await expect(page.locator("#cvStatus")).not.toHaveClass(/err/);
    await expect(page.locator("#cvStatus")).not.toHaveClass(/err/);
    await expect(page.getByRole("button", { name: "Draw a long" })).toBeEnabled();
  });

  test("a new trade under stress: a coin changed before opening, a second trade before the first loads, a timeframe switch, no candles, the address alone", async ({ page, app }) => {
    seed(app, 1);
    const at = (t) => page.evaluate((t) => new Intl.DateTimeFormat("sv-SE", { timeZone: "Europe/Berlin", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit" }).format(new Date(t)).replace(" ", "T"), t);
    const chartIs = () => page.evaluate(() => ({ coin: ChartView.chart.onChart.coin, tf: ChartView.chart.onChart.tf, bars: ChartView.chart.bars.length > 0 }));
    const open = async (coin, tf, moment) => {
      await page.getByRole("button", { name: "New trade" }).click();
      await page.locator(`[data-pick-coin="${coin}"]`).click();
      await page.locator(`[data-pick-tf="${tf}"]`).click();
      await page.locator("#reviewNewAt").fill(await at(moment));
      await page.getByRole("button", { name: "Open the chart" }).click();
    };
    await openReviews(page, "/" + encodeURIComponent(idOf(1)));
    // a coin changed in the picker before opening: the last pick is the chart's
    await page.getByRole("button", { name: "New trade" }).click();
    await page.locator('[data-pick-coin="ETH"]').click();
    await page.locator('[data-pick-coin="ALGO"]').click();
    await expect(page.locator('[data-pick-coin="ALGO"]')).toHaveAttribute("aria-pressed", "true");
    await expect(page.locator('[data-pick-coin="ETH"]')).toHaveAttribute("aria-pressed", "false");
    await page.locator('[data-pick-tf="5m"]').click();
    await page.locator("#reviewNewAt").fill(await at(AT - 8 * 3600000));
    await page.getByRole("button", { name: "Open the chart" }).click();
    await expect.poll(chartIs, { timeout: 15000 }).toEqual({ coin: "ALGO", tf: "5m", bars: true });
    await expect(page.locator("#reviewDetail .review-sub")).toContainText("ALGO, 5m");
    // a second new trade before the first one's candles are in: only the last one is on the chart
    await page.getByRole("button", { name: "Cancel" }).click();
    await open("ETH", "15m", AT - 8 * 3600000);
    await page.getByRole("button", { name: "Cancel" }).click();
    await open("ALGO", "15m", AT - 6 * 3600000);
    await expect.poll(chartIs, { timeout: 15000 }).toEqual({ coin: "ALGO", tf: "15m", bars: true });
    await expect(page.locator("#cvStatus")).not.toHaveClass(/err/);
    await expect(page.locator("#reviewDetail .review-sub")).toContainText("ALGO, 15m");
    // a timeframe switched while placing it: the position is still drawn on the coin's candles, and the trade is the coin's
    await page.locator('.chart-bar .tf[data-tf="5m"]:visible').click();
    await expect.poll(chartIs, { timeout: 15000 }).toEqual({ coin: "ALGO", tf: "5m", bars: true });
    await expect(page.getByRole("button", { name: "Draw a long" })).toBeEnabled();
    await page.getByRole("button", { name: "Draw a long" }).click();
    const p = await page.evaluate(() => { const c = ChartView.chart, b = c.bars[c.bars.length - 3], r = document.getElementById("cvChart").getBoundingClientRect(); return { x: r.left + c.xOf(b.time), y: r.top + c.series.priceToCoordinate(b.close) }; });
    await page.mouse.click(p.x, p.y);
    await expect(page).toHaveURL(/\/trade\/mine/, { timeout: 10000 });
    const mine = (await trades(page)).find((t) => t.source === "mine");
    expect(mine.coin).toBe("ALGO");
    const bar = await page.evaluate(() => ChartView.chart.bars.length);
    expect(bar).toBeGreaterThan(0);
    // a moment with no candles: said, and nothing to draw on
    await open("ALGO", "5m", Date.UTC(2012, 0, 2, 9, 0));
    await expect(page.locator("#cvStatus")).toContainText(/No 5m candles for ALGO|Did not load/, { timeout: 15000 });
    await expect(page.getByRole("button", { name: "Draw a long" })).toBeDisabled();
    // the address alone opens the picker, not a chart of nothing
    await page.goto("/review/new?asof=" + ASOF);
    await expect(page.locator('[data-pick-coin="ALGO"]')).toBeVisible({ timeout: 15000 });
  });

  test("a new trade: pick the moment, draw a long, the panel fills; moving it updates it; deleting asks, Keep it keeps it, Delete bins it, Restore brings it back", async ({ page, app }) => {
    seed(app, 1);
    await openReviews(page);
    await page.getByRole("button", { name: "New trade" }).click();
    await page.locator('[data-pick-coin="ALGO"]').click();
    await page.locator('[data-pick-tf="15m"]').click();
    const local = await page.evaluate((t) => new Intl.DateTimeFormat("sv-SE", { timeZone: "Europe/Berlin", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit" }).format(new Date(t)).replace(" ", "T"), AT - 8 * 3600000);
    await page.locator("#reviewNewAt").fill(local);
    await page.getByRole("button", { name: "Open the chart" }).click();
    await expect(page).toHaveURL(/\/trade\/new/);
    await ready(page);
    expect(await page.evaluate(() => ChartView.chart.replay.state().moment)).toBe(AT - 8 * 3600000);
    await page.getByRole("button", { name: "Draw a long" }).click();
    const p = await page.evaluate(() => { const c = ChartView.chart, b = c.bars[c.bars.length - 3], r = document.getElementById("cvChart").getBoundingClientRect(); return { x: r.left + c.xOf(b.time), y: r.top + c.series.priceToCoordinate(b.close) }; });
    await page.mouse.click(p.x, p.y);
    await expect(page.locator("#reviewDetail .review-sub")).toContainText("your trade", { timeout: 10000 });
    await expect(page).toHaveURL(/\/trade\/mine/);
    let mine = (await trades(page)).find((t) => t.source === "mine");
    expect(mine.side).toBe(1);
    // (2026-10-08: "i'm just playing around the chart i need the system to wait for my confirmation go"): saved, not read
    expect([mine.ready, mine.entryChart]).toEqual([false, null]);
    await expect(page.locator("#reviewGo")).toBeVisible();
    for (const sel of ["#reviewEntry", '[data-part="talk"]', "#reviewStory", "#reviewLock", "#reviewPath"]) await expect(page.locator(sel)).toHaveCount(0);
    // the replay bar's status keeps its words while the bar has room (2026-10-08: "Entry price not r..." with room to spare)
    await expect(page.locator("#rpResult")).toHaveText("Entry price not reached");
    expect(await page.locator("#rpResult").evaluate((el) => el.scrollWidth <= el.clientWidth + 1)).toBe(true);
    // the drawing's settings bar never lies on the drawing it belongs to (2026-10-05: the position opens in the middle of the
    // chart, where the bar used to sit: the target could not be grabbed)
    const clear = await page.evaluate(() => { const c = ChartView.chart, d = ChartView.tools.list.find((x) => x.id === "trade-position"), r = document.getElementById("cvChart").getBoundingClientRect(), m = document.getElementById("dtMenu").getBoundingClientRect();
      const pts = [0, 1, 2].map((i) => ({ x: r.left + c.xOf(d.points[0].t), y: r.top + c.series.priceToCoordinate(d.points[i].p) }));
      return { shown: !document.getElementById("dtMenu").hidden && m.width > 0, covered: pts.filter((q) => q.x >= m.left - 4 && q.x <= m.right + 4 && q.y >= m.top - 4 && q.y <= m.bottom + 4).length }; });
    expect(clear.covered).toBe(0);
    // the position just drawn is on the chart whole: its stop and its target inside the price scale (2026-10-05: with the entry
    // in the middle fewer candles set the scale, and the target of a new trade lay above the chart, out of reach)
    const inView = () => page.evaluate(() => { const c = ChartView.chart, h = document.getElementById("cvChart").clientHeight; return ChartView.tools.list.filter((x) => x.tool === "long" || x.tool === "short").flatMap((d) => d.points.slice(0, 3).map((q) => c.series.priceToCoordinate(q.p))).every((y) => y > 20 && y < h - 40); });
    await expect.poll(inView).toBe(true);
    // move the target up: the trade follows
    const g = await page.evaluate(() => { const c = ChartView.chart, d = ChartView.tools.list.find((x) => x.id === "trade-position"), r = document.getElementById("cvChart").getBoundingClientRect(); return { x: r.left + c.xOf(d.points[2].t), y: r.top + c.series.priceToCoordinate(d.points[2].p) }; });
    await page.mouse.move(g.x, g.y); await page.mouse.down(); await page.mouse.move(g.x, g.y - 40, { steps: 6 }); await page.mouse.up();
    await expect.poll(async () => (await trades(page)).find((t) => t.id === mine.id).target).toBeGreaterThan(mine.target);
    await expect(page.locator("#reviewEntry")).toHaveCount(0); // moved before Go: still nothing read
    // Go: the snapshot at the entry, ready, the read; then the review and the lock are there
    await page.locator("#reviewGo").click();
    await expect.poll(async () => { const t = (await trades(page)).find((x) => x.id === mine.id); return [t.ready, !!t.entryChart]; }).toEqual([true, true]);
    await expect(page.locator('[data-part="talk"]')).toBeVisible({ timeout: 10000 });
    await expect(page.locator("#reviewLock")).toBeVisible();
    await expect(page.locator("#reviewGo")).toHaveCount(0);
    // moved after Go: the page says so and offers Go again, nothing is read behind the trader's back
    const g2 = await page.evaluate(() => { const c = ChartView.chart, d = ChartView.tools.list.find((x) => x.id === "trade-position"), r = document.getElementById("cvChart").getBoundingClientRect(); return { x: r.left + c.xOf(d.points[2].t), y: r.top + c.series.priceToCoordinate(d.points[2].p) }; });
    await page.mouse.move(g2.x, g2.y); await page.mouse.down(); await page.mouse.move(g2.x, g2.y - 20, { steps: 4 }); await page.mouse.up();
    await expect(page.locator(".review-go.again")).toBeVisible();
    await page.getByRole("button", { name: "Go again" }).click();
    await expect(page.locator(".review-go.again")).toHaveCount(0);
    // removing the position asks; Keep it keeps everything
    await page.evaluate(() => { const tl = ChartView.tools; tl.setList(tl.list); }); // nothing selected
    await page.locator("#reviewDelete").click();
    await expect(page.locator("#reviewConfirm")).toBeVisible();
    await page.getByRole("button", { name: "Keep it" }).click();
    expect((await trades(page)).find((t) => t.id === mine.id).deletedAt).toBeNull();
    // The Delete key on the selected position removes the POSITION, never the trade (2026-10-06: "the position can be deleted
    // if isn't locked yet and not cause the full trade to get deleted by it ... handle all possible scenarios")
    const mid = () => page.evaluate(() => { const c = ChartView.chart, d = ChartView.tools.list.find((x) => x.id === "trade-position"), r = document.getElementById("cvChart").getBoundingClientRect(); return { x: r.left + (c.xOf(d.points[0].t) + c.xOf(d.points[3].t)) / 2, y: r.top + c.series.priceToCoordinate((d.points[0].p + d.points[2].p) / 2) }; });
    const onChart = () => page.evaluate(() => ChartView.tools.list.some((d) => d.id === "trade-position"));
    const kept = async () => (await trades(page)).find((t) => t.id === mine.id);
    await talk(page); await page.locator("#reviewAsk").fill("that is all"); await page.locator("#reviewSend").click(); await page.locator("#reviewWrap").click({ timeout: 15000 }); await expect(page.locator("#reviewHint")).toContainText("Claude filled the review", { timeout: 30000 }); // filled by itself, then the trader works on // the fields show once the talk is done
    await page.locator("#reviewName").fill("My setup"); // a review in progress
    await expect.poll(async () => (await kept()).name).toBe("My setup");
    let m = await mid();
    await page.mouse.click(m.x, m.y); // the middle of its profit zone selects it
    await expect(page.locator("#dtMenu")).toBeVisible();
    await page.keyboard.press("Delete");
    await expect(page.locator("#reviewConfirmTitle")).toHaveText("Delete the position?"); await page.locator("#reviewConfirmYes").click();
    await expect.poll(onChart).toBe(false);
    await expect(page.locator("#reviewConfirm")).toBeHidden(); // nothing is asked: nothing is lost
    await expect.poll(async () => { const t = await kept(); return [t.positionOff, t.deletedAt, t.name, t.side, t.grade, t.dialog.length]; }).toEqual([true, null, "My setup", null, null, 0]); // 2026-11-07: the review goes with the position, the name stays
    await expect(page.locator(".review-nopos")).toContainText("no position");
    await expect(page.locator(".review-msg")).toHaveCount(0);
    await expect(page.locator("#reviewSubmit")).toBeDisabled();
    await expect(page.locator("#reviewLock")).toHaveCount(0);
    // it is still there after a reload, without a position on the chart
    await page.reload(); await ready(page);
    expect(await onChart()).toBe(false);
    await expect(page.locator(".review-nopos")).toBeVisible();
    // a short drawn now is the trade's new position (the other side, too)
    await page.locator('.review-nopos [data-tool="short"]').click();
    const p2 = await page.evaluate(() => { const c = ChartView.chart, b = c.bars[c.bars.length - 4], r = document.getElementById("cvChart").getBoundingClientRect(); return { x: r.left + c.xOf(b.time), y: r.top + c.series.priceToCoordinate(b.close) }; });
    await page.mouse.click(p2.x, p2.y);
    await expect.poll(async () => { const t = await kept(); return [t.positionOff, t.side]; }).toEqual([false, -1]);
    await expect.poll(onChart).toBe(true);
    await expect(page.locator(".review-nopos")).toHaveCount(0);
    expect((await trades(page)).filter((t) => t.source === "mine").length).toBe(1); // still one trade, not two
    // a new position is read with Go before it is locked
    await expect(page.locator(".review-go")).toBeVisible();
    await page.locator("#reviewGo").click();
    // locked: the position stays, and the page says why
    await page.locator("#reviewLock").click();
    await expect.poll(async () => (await kept()).locked).toBe(true);
    m = await mid(); await page.mouse.click(m.x, m.y); await page.keyboard.press("Delete");
    await expect(page.locator("#reviewHint")).toContainText("locked");
    expect(await onChart()).toBe(true);
    await page.locator("#reviewUnlock").click();
    await expect.poll(async () => (await kept()).locked).toBe(false);
    // submitted: the position stays too. The fill went with the old position, so the talk and the fill run again
    await talk(page); await page.locator("#reviewAsk").fill("that is all"); await page.locator("#reviewSend").click(); await page.locator("#reviewWrap").click({ timeout: 15000 }); await expect(page.locator("#reviewHint")).toContainText("Claude filled the review", { timeout: 30000 });
    await expect(page.locator('[data-grade="A"]')).toHaveAttribute("aria-pressed", "true");
    await page.locator("#reviewSubmit").click();
    await expect.poll(async () => (await kept()).submitted).toBe(true);
    m = await mid(); await page.mouse.click(m.x, m.y); await page.keyboard.press("Delete");
    await expect(page.locator("#reviewHint")).toContainText("submitted");
    expect(await onChart()).toBe(true);
    expect((await kept()).positionOff).toBeFalsy();
    // the whole trade goes only by Delete this trade, after a yes
    await page.locator("#reviewDelete").click();
    await page.locator("#reviewConfirmYes").click();
    await expect.poll(async () => (await kept()).deletedAt).not.toBeNull();
    // the bin, and back
    await page.locator("#reviewBinLink").click();
    await page.locator("#reviewItems button[data-trade]").first().click();
    await page.getByRole("button", { name: "Restore this trade" }).click();
    await expect.poll(async () => (await trades(page)).find((t) => t.id === mine.id).deletedAt).toBeNull();
  });

  test("on a setup, the trader's positions are lessons: dragging the rules' position keeps it and adds your version, a drawn long is another, deleting asks, nothing overrides", async ({ page, app }) => {
    // 2026-10-04: "I couldn't move the position, adding a new position overrides the old and I couldn't delete the new and go
    // back to the old; the position I drew shouldn't override, it shall be a lesson to that review"
    seed(app, 2);
    await openReviews(page);
    const id = idOf(1), saved = async () => (await trades(page)).find((t) => t.id === id);
    const posXY = (which, k) => page.evaluate(([which, k]) => { const c = ChartView.chart, d = which === "rules" ? ChartView.tools.list.find((x) => x.id === "trade-position") : ChartView.tools.list.filter((x) => x.id !== "trade-position" && (x.tool === "long" || x.tool === "short"))[which], r = document.getElementById("cvChart").getBoundingClientRect(); return { x: r.left + (c.xOf(d.points[0].t) + c.xOf(d.points[3].t)) / 2, y: r.top + c.series.priceToCoordinate((d.points[0].p + d.points[k].p) / 2), entry: d.points[0].p }; }, [which, k]);
    // drag the rules' position up: it springs back, your version stays where you dropped it
    const a = await posXY("rules", 2);
    await page.mouse.move(a.x, a.y); await page.mouse.down(); await page.mouse.move(a.x, a.y - 50, { steps: 6 }); await page.mouse.up();
    await expect.poll(async () => (await saved()).drawings.filter((d) => d.tool === "long").length).toBe(1);
    const rules = await page.evaluate(() => ChartView.tools.list.find((x) => x.id === "trade-position").points[0].p);
    expect(rules).toBeCloseTo(0.0968, 10); // the rules' entry, where it was
    const lesson = (await saved()).drawings[0];
    expect(lesson.points[0].p).toBeGreaterThan(0.0968);
    await expect(page.locator("#reviewLessons li")).toHaveCount(1);
    // a long drawn: a second lesson on the same setup, no new trade
    await page.locator('#dtBar [data-tool="long"]').click();
    const p = await page.evaluate(() => { const c = ChartView.chart, b = c.bars[c.bars.length - 8], r = document.getElementById("cvChart").getBoundingClientRect(); return { x: r.left + c.xOf(b.time), y: r.top + c.series.priceToCoordinate(b.low) }; });
    await page.mouse.click(p.x, p.y);
    await expect(page.locator("#reviewLessons li")).toHaveCount(2);
    expect((await trades(page)).filter((t) => t.source === "mine")).toHaveLength(0);
    expect(await page.evaluate(() => ChartView.review.t.id)).toBe(id); // still the same setup
    // deleting a lesson asks: Keep it keeps it, Delete removes it
    await page.locator("#reviewLessons [data-lesson-del]").first().click();
    await expect(page.locator("#reviewConfirm")).toBeVisible();
    await page.getByRole("button", { name: "Keep it" }).click();
    await expect(page.locator("#reviewLessons li")).toHaveCount(2);
    const b = await posXY(1, 2);
    await page.mouse.click(b.x, b.y); await expect(page.locator("#dtMenu")).toBeVisible();
    await page.keyboard.press("Delete");
    await expect(page.locator("#reviewConfirm")).toBeVisible();
    await page.getByRole("button", { name: "Delete lesson" }).click();
    await expect(page.locator("#reviewLessons li")).toHaveCount(1);
    await expect.poll(async () => (await saved()).drawings.filter((d) => d.tool === "long").length).toBe(1);
    // the rules' position cannot be deleted from the chart
    const c = await page.evaluate(() => { const ch = ChartView.chart, d = ChartView.tools.list.find((x) => x.id === "trade-position"), r = document.getElementById("cvChart").getBoundingClientRect(); return { x: r.left + (ch.xOf(d.points[0].t) + ch.xOf(d.points[3].t)) / 2, y: r.top + ch.series.priceToCoordinate(d.points[1].p) - 3 }; }); // the bottom of its stop zone, clear of the lesson
    await page.mouse.click(c.x, c.y); await expect(page.locator("#dtMenu")).toBeVisible();
    await page.keyboard.press("Delete");
    await expect(page.locator("#reviewConfirmTitle")).toHaveText("Delete the position?"); await page.locator("#reviewConfirmYes").click();
    expect(await page.evaluate(() => ChartView.tools.list.some((x) => x.id === "trade-position"))).toBe(true);
    // the lessons stay with the setup after leaving it and coming back
    await page.locator("#reviewItems button[data-trade]").nth(1).click(); await ready(page);
    await page.locator("#reviewItems button[data-trade]").nth(0).click(); await ready(page);
    await expect(page.locator("#reviewLessons li")).toHaveCount(1);
    expect(await page.evaluate(() => ChartView.tools.list.filter((x) => x.tool === "long").length)).toBe(2);
  });

  test("the setup's position reaches to where it hit the stop or the target", async ({ page, app }) => {
    // 2026-10-04: "the position of the review should get its width wider to the level where it hit the SL/TP"
    seed(app, 1); // the setup's outcome: 60 minutes after its entry
    await openReviews(page);
    const end = await page.evaluate(() => { const d = ChartView.tools.list.find((x) => x.id === "trade-position"); return d.points[3].t - d.points[0].t; });
    expect(end).toBe(60 * 60000);
  });

  test("a locked trade of the trader's own opens without an error and shows its result in R, no fees, reaching to its exit", async ({ page, app }) => {
    // 2026-10-05: "there's inconsistancy in the take profit": the panel said +0.7R (after fees), the replay +1.5R, and the
    // hint "Cannot read properties of null (reading 'outcome')"
    const errors = [];
    page.on("pageerror", (e) => errors.push(e.message));
    const at = AT - 8 * 3600000, mine = { id: "mine|1|1", source: "mine", name: "", coin: "ALGO", tf: "15m", side: 1, entryTime: at, entry: 0.0968, stop: 0.0955, target: 0.099, grade: null, tags: [], dialog: [], submitted: false, submittedAt: null, entryChart: null, drawings: [], rules: null, createdAt: at, updatedAt: at, deletedAt: null, locked: true, result: { exit: "target", R: 1.617, at: at + 62 * 60000, mins: 62 } }; // R as it was stored, after fees
    fs.mkdirSync(path.join(app.dir, "reviews"), { recursive: true });
    fs.writeFileSync(path.join(app.dir, "reviews", "trades.json"), JSON.stringify([mine]));
    await openReviews(page);
    await expect(page.locator(".review-outcome .review-res")).toHaveText("Target hit, +1.7R"); // 0.0022 / 0.0013, as the replay counts it
    await expect(page.locator("#reviewHint")).not.toContainText("Cannot read");
    const end = await page.evaluate(() => { const d = ChartView.tools.list.find((x) => x.id === "trade-position"); return d.points[3].t - d.points[0].t; });
    expect(end).toBe(62 * 60000);
    expect(errors).toEqual([]);
  });

  test("a rules setup is in at its entry moment, and its result is the one under the trader's rule", async ({ page, app }) => {
    // 2026-10-05: the replay waited for the entry price on a rules setup too (a market entry at the trigger's close): when
    // price left at once it "entered" hours or days later, another trade. And 4 setups the study closed at the day's end
    // showed that result where the trader's rule lets the trade run to its stop or target.
    const at = AT - 8 * 3600000, far = { id: "rules|far", source: "rules", name: "", coin: "ALGO", tf: "15m", side: 1, entryTime: at, entry: 0.09, stop: 0.089, target: 0.0915, grade: null, tags: [], dialog: [], submitted: false, submittedAt: null, entryChart: null, drawings: [],
      rules: { set: "sweep", kz: "London", level: "Asia low", targetName: "PDH", plannedR: 1.5, outcome: { R: 0.49, exit: "time", mins: 755, noFees: true } }, result: { exit: "target", R: 1.5, at: at + 975 * 60000, mins: 975, noFees: true }, createdAt: at, updatedAt: at, deletedAt: null };
    fs.mkdirSync(path.join(app.dir, "reviews"), { recursive: true });
    fs.writeFileSync(path.join(app.dir, "reviews", "trades.json"), JSON.stringify([far]));
    await openReviews(page);
    // the panel and the list: the result under the trader's rule, and what the study did, said once
    await expect(page.locator(".review-outcome .review-res")).toHaveText("Target hit, +1.5R");
    await expect(page.locator(".review-outcome")).toContainText("The study closed it at the day's end at +0.5R");
    await expect(page.locator("#reviewItems button[aria-current='true'] .res")).toHaveText("+1.5R");
    // the position reaches to that exit, and its trade starts at the entry moment although the price (0.09) is far from the candles
    const pos = await page.evaluate(() => { const d = ChartView.tools.list.find((x) => x.id === "trade-position"); return { width: d.points[3].t - d.points[0].t, market: d.market }; });
    expect(pos).toEqual({ width: 975 * 60000, market: true });
    await page.evaluate(() => ChartView.chart.replay.step(4));
    await expect.poll(() => page.evaluate(() => { const d = ChartView.tools.list.find((x) => x.id === "trade-position"), tr = ChartView.tools.tradeOf(d); return tr.entered === ChartView.chart.barAt(ChartView.review.t.entryTime).time; })).toBe(true);
    // a position the trader draws on it (a lesson) waits for its price, as before
    const moved = await page.evaluate(() => { const c = ChartView.chart, d = ChartView.tools.list.find((x) => x.id === "trade-position"), r = document.getElementById("cvChart").getBoundingClientRect(); return { x: r.left + (c.xOf(d.points[0].t) + c.xOf(d.points[3].t)) / 2, y: r.top + c.series.priceToCoordinate(0.0902) }; });
    await page.mouse.move(moved.x, moved.y); await page.mouse.down(); await page.mouse.move(moved.x, moved.y - 30, { steps: 5 }); await page.mouse.up();
    await expect.poll(() => page.evaluate(() => ChartView.tools.list.filter((x) => x.id !== "trade-position" && x.tool === "long").map((x) => !!x.market))).toEqual([false]);
  });

  test("a position that runs long stays clear of the Nexus table", async ({ page, app }) => {
    // 2026-10-05, the walk through all 42 trades: 3 positions that ran for hours reached under the table in the corner. The
    // price scale then leaves the table's height free at the top, so the position's top edge sits below it.
    const at = AT - 20 * 3600000, long = { id: "rules|long", source: "rules", name: "", coin: "ALGO", tf: "15m", side: 1, entryTime: at, entry: 0.0968, stop: 0.0955, target: 0.099, grade: null, tags: [], dialog: [], submitted: false, submittedAt: null, entryChart: null, drawings: [],
      rules: { set: "sweep", kz: "London", level: "Asia low", targetName: "PDH", plannedR: 1.7, outcome: { R: 1.69, exit: "target", mins: 900, noFees: true } }, result: { exit: "target", R: 1.69, at: at + 900 * 60000, mins: 900, noFees: true }, createdAt: at, updatedAt: at, deletedAt: null };
    fs.mkdirSync(path.join(app.dir, "reviews"), { recursive: true });
    fs.writeFileSync(path.join(app.dir, "reviews", "trades.json"), JSON.stringify([long]));
    await page.setViewportSize({ width: 1600, height: 900 });
    await openReviews(page);
    const where = () => page.evaluate(() => { const c = ChartView.chart, d = ChartView.tools.list.find((x) => x.id === "trade-position"), r = document.getElementById("cvChart").getBoundingClientRect(), t = document.querySelector(".nx-table").getBoundingClientRect();
      const top = r.top + Math.min(...d.points.slice(0, 3).map((q) => c.series.priceToCoordinate(q.p))), x1 = r.left + c.xOf(d.points[0].t), x2 = r.left + c.xOf(d.points[3].t);
      return { reachesUnder: t.width > 0 && x2 >= t.left && x1 <= t.right, clear: top >= t.bottom }; });
    await expect.poll(where).toEqual({ reachesUnder: true, clear: true });
  });

  test("the position is drawn above every other drawing, its left dot moves the entry between the stop and the target, its right dot sets its width", async ({ page, app }) => {
    // 2026-10-05: "make sure the position drawing is always top layered above everything tools and indicators. and the left
    // side of the position circle should also be able to adjust the height of the position vertically like in tradingview
    // and the right dot to adjust the width, i'm talking about the dots on the entry level"
    const at = AT - 8 * 3600000, mine = { id: "mine|1|1", source: "mine", name: "", coin: "ALGO", tf: "15m", side: 1, entryTime: at, entry: 0.0968, stop: 0.0958, target: 0.0983, grade: null, tags: [], dialog: [], submitted: false, submittedAt: null, entryChart: null, drawings: [], rules: null, createdAt: at, updatedAt: at, deletedAt: null };
    fs.mkdirSync(path.join(app.dir, "reviews"), { recursive: true });
    fs.writeFileSync(path.join(app.dir, "reviews", "trades.json"), JSON.stringify([mine]));
    await page.setViewportSize({ width: 1664, height: 900 }); // 1600 right of the rail
    await openReviews(page);
    const saved = async () => (await trades(page))[0];
    // a line drawn after the position is still painted under it, and a click where both lie takes the position
    expect(await page.evaluate(() => ChartView.mark({ label: "a level", price: 0.0968 }))).toBe(true);
    expect(await page.evaluate(() => ChartView.tools.paintOrder())).toEqual(["horzray", "long"]);
    const dot = (i) => page.evaluate((i) => { const c = ChartView.chart, d = ChartView.tools.list.find((x) => x.id === "trade-position"), r = document.getElementById("cvChart").getBoundingClientRect(); return { x: r.left + c.xOf(d.points[i === 3 ? 3 : 0].t), y: r.top + c.series.priceToCoordinate(d.points[0].p) }; }, i);
    // the left dot on the entry line is the position's anchor, as in TradingView (2026-10-13: "why the position draw dot that
    // exist on the entry line on the left doesn't allow the position drawing to adjust width/height as it does in tradingview"):
    // it moves the entry up and down and the start left and right; the stop and the target keep their prices, the right edge
    // stays, so the zones change their height and the position its width (2026-10-05: never the whole position)
    const right0 = await page.evaluate(() => ChartView.tools.list.find((x) => x.id === "trade-position").points[3].t);
    const left = await dot(0);
    await page.mouse.move(left.x, left.y);
    expect(await page.evaluate(() => document.getElementById("cvChart").style.cursor)).toBe("move");
    await page.mouse.down(); await page.mouse.move(left.x + 60, left.y - 40, { steps: 6 }); await page.mouse.up();
    await expect.poll(async () => (await saved()).entry).toBeGreaterThan(0.0968);
    let t = await saved();
    expect(t.entryTime).toBeGreaterThan(at); // the start moved right with the dot
    expect([t.stop, t.target]).toEqual([0.0958, 0.0983]); // where they were
    expect(t.target - t.entry).toBeLessThan(0.0015); // the target zone is lower now, the stop zone higher
    let pos = await page.evaluate(() => ChartView.tools.list.find((x) => x.id === "trade-position").points);
    expect(pos[3].t).toBe(right0); // the right edge stays: the position is narrower
    expect(new Set(pos.slice(0, 3).map((q) => q.t)).size).toBe(1); // the stop and the target dots stand at the new start
    // dragged left, the position grows wider from the left
    const back = await dot(0);
    await page.mouse.move(back.x, back.y); await page.mouse.down(); await page.mouse.move(back.x - 150, back.y, { steps: 8 }); await page.mouse.up();
    await expect.poll(async () => (await saved()).entryTime).toBeLessThan(t.entryTime);
    t = await saved();
    pos = await page.evaluate(() => ChartView.tools.list.find((x) => x.id === "trade-position").points);
    expect(pos[3].t).toBe(right0);
    t = await saved();
    // and it never crosses the target: dragged far above, the entry stops short of it
    const again = await dot(0);
    await page.mouse.move(again.x, again.y); await page.mouse.down(); await page.mouse.move(again.x, again.y - 400, { steps: 8 }); await page.mouse.up();
    await expect.poll(async () => (await saved()).entry).toBeGreaterThan(t.entry);
    t = await saved();
    expect(t.entry).toBeLessThan(0.0983);
    expect([t.stop, t.target]).toEqual([0.0958, 0.0983]);
    // the right dot on the entry line: the width, nothing else
    const width0 = await page.evaluate(() => { const d = ChartView.tools.list.find((x) => x.id === "trade-position"); return d.points[3].t - d.points[0].t; });
    const right = await dot(3);
    await page.mouse.move(right.x, right.y);
    expect(await page.evaluate(() => document.getElementById("cvChart").style.cursor)).toBe("ew-resize");
    await page.mouse.down(); await page.mouse.move(right.x + 90, right.y - 25, { steps: 6 }); await page.mouse.up();
    expect(await page.evaluate(() => { const d = ChartView.tools.list.find((x) => x.id === "trade-position"); return d.points[3].t - d.points[0].t; })).toBeGreaterThan(width0);
    const after = await page.evaluate(() => { const d = ChartView.tools.list.find((x) => x.id === "trade-position"); return d.points.slice(0, 3).map((q) => q.p); });
    expect(after[0]).toBeCloseTo(t.entry, 9);
    expect(after[1]).toBeCloseTo(t.stop, 9);
    expect(after[2]).toBeCloseTo(t.target, 9);
    // the start never passes the right edge: dragged far right it stops a candle short of it
    const far = await dot(0);
    await page.mouse.move(far.x, far.y); await page.mouse.down(); await page.mouse.move(far.x + 2000, far.y, { steps: 10 }); await page.mouse.up();
    const pos2 = await page.evaluate(() => ChartView.tools.list.find((x) => x.id === "trade-position").points);
    expect(pos2[0].t).toBeLessThan(pos2[3].t);
    
  });

  test("the crosshair stays while a position is dragged, pinned to the point in hand", async ({ page, app }) => {
    // 2026-10-10: "when i drag the position vertically or horizontally it has to still appear ... stuck to the point where i'm
    // dragging, like in tradingview". The layer captures the pointer for a drag, so the chart got no mouse move and dropped
    // its crosshair; now the layer tells the chart where the crosshair stands: on the dragged point (a line's price, snapped
    // when the magnet took it), or on the pointer when the whole drawing moves.
    const at = AT - 8 * 3600000, mine = { id: "mine|1|1", source: "mine", name: "", coin: "ALGO", tf: "15m", side: 1, entryTime: at, entry: 0.0968, stop: 0.0958, target: 0.0983, grade: null, tags: [], dialog: [], submitted: false, submittedAt: null, entryChart: null, drawings: [], rules: null, createdAt: at, updatedAt: at, deletedAt: null };
    fs.mkdirSync(path.join(app.dir, "reviews"), { recursive: true });
    fs.writeFileSync(path.join(app.dir, "reviews", "trades.json"), JSON.stringify([mine]));
    await page.setViewportSize({ width: 1832, height: 900 }); // 1600 right of the rail, the rail 232px wide since 2026-11-08
    await openReviews(page);
    const where = (i, mid) => page.evaluate(([i, mid]) => { const c = ChartView.chart, d = ChartView.tools.list.find((x) => x.id === "trade-position"), r = document.getElementById("cvChart").getBoundingClientRect(); const x = mid ? r.left + (c.xOf(d.points[0].t) + c.xOf(d.points[3].t)) / 2 : r.left + c.xOf(d.points[0].t); return { x, y: r.top + c.series.priceToCoordinate(d.points[i].p) }; }, [i, mid]);
    // the crosshair on the chart's top canvas, by its own grey (#9C9C9C): the share of the column near x (the vertical line sits on a candle) and of the row at y painted in that grey
    const lines = (x, y) => page.evaluate(([x, y]) => { const top = [...document.querySelectorAll("#cvChart canvas")][1]; const r = top.getBoundingClientRect(), k = top.width / r.width, ctx = top.getContext("2d"); const cx = Math.round((x - r.left) * k), cy = Math.round((y - r.top) * k), half = Math.ceil((ChartView.chart.chart.timeScale().options().barSpacing / 2 + 2) * k); const d = ctx.getImageData(0, 0, top.width, top.height).data; const grey = (i) => d[i + 3] > 200 && Math.abs(d[i] - 156) <= 3 && Math.abs(d[i + 1] - 156) <= 3 && Math.abs(d[i + 2] - 156) <= 3; let col = 0, row = 0; for (let x2 = Math.max(0, cx - half); x2 <= Math.min(top.width - 1, cx + half); x2++) { let n = 0; for (let y2 = 0; y2 < top.height; y2++) if (grey((y2 * top.width + x2) * 4)) n++; col = Math.max(col, n); } for (let y2 = Math.max(0, cy - 3); y2 <= Math.min(top.height - 1, cy + 3); y2++) { let n = 0; for (let x2 = 0; x2 < top.width; x2++) if (grey((y2 * top.width + x2) * 4)) n++; row = Math.max(row, n); } return { col: col / top.height, row: row / top.width }; }, [x, y]);
    // the whole position dragged: the crosshair follows the pointer
    const body = await where(0, true);
    await page.mouse.move(body.x, body.y + 4); await page.waitForTimeout(150);
    expect(await page.evaluate(() => document.getElementById("cvChart").style.cursor)).toBe("pointer"); // a drawing under the pointer
    await page.mouse.down(); await page.mouse.move(body.x - 70, body.y + 40, { steps: 6 }); await page.waitForTimeout(200);
    expect(await page.evaluate(() => document.getElementById("cvChart").style.cursor)).toBe("grabbing"); // held and dragged // into the candles: the replay stands at the entry, the right is empty
    const moving = await lines(body.x - 70, body.y + 40);
    await page.mouse.up();
    // the dashed lines run half the way in open space (about 0.5); through the position's own box less of the grey shows
    expect(moving.col, JSON.stringify(moving)).toBeGreaterThan(0.2);
    expect(moving.row, JSON.stringify(moving)).toBeGreaterThan(0.2);
    // the stop's dot dragged, the mouse wandering to the right: the crosshair stays on the dot, its candle and its price
    const stop = await where(1, false);
    await page.mouse.move(stop.x, stop.y); await page.waitForTimeout(150);
    expect(await page.evaluate(() => document.getElementById("cvChart").style.cursor)).toBe("ns-resize");
    await page.mouse.down(); await page.mouse.move(stop.x + 45, stop.y + 30, { steps: 6 }); await page.waitForTimeout(200);
    const stopY = await page.evaluate(() => { const c = ChartView.chart, d = ChartView.tools.list.find((x) => x.id === "trade-position"), r = document.getElementById("cvChart").getBoundingClientRect(); return r.top + c.series.priceToCoordinate(d.points[1].p); });
    const spacing = await page.evaluate(() => ChartView.chart.chart.timeScale().options().barSpacing);
    const pinned = await lines(stop.x, stopY), atMouse = await lines(stop.x + 45, stopY);
    await page.mouse.up();
    expect(pinned.row, JSON.stringify(pinned)).toBeGreaterThan(0.2);
    expect(pinned.col, JSON.stringify(pinned)).toBeGreaterThan(0.2); // on the dot's candle
    if (spacing * 1.5 < 45) expect(atMouse.col, JSON.stringify(atMouse)).toBeLessThan(0.1); // not on the mouse's candle (when the mouse is on another one)
  });

  test("a position says nothing on its entry line; once a candle is in, the trade is one solid block with its state beside the line", async ({ page, app }) => {
    // 2026-10-05: "i don't like how the dialog hiding the entry line of the not triggered in the position drawing ... better
    // none ... once it touches a candle the position starts to draw. also the background should not just fill with the
    // candles but the full background of red/green to be filled like in tradingview"
    seed(app, 1);
    await openReviews(page);
    const look = () => page.evaluate(() => { const c = ChartView.chart, d = ChartView.tools.list.find((x) => x.id === "trade-position"), L = ChartView.tools.lookOf(d), ye = c.series.priceToCoordinate(d.points[0].p); return { fill: L.fill, labels: L.labels.map((x) => ({ text: x.text, kind: x.kind, y: x.y, off: Math.round(Math.abs(x.y - ye)) })), ye, entryBar: c.barAt(d.points[0].t).time, prices: d.points.slice(0, 3).map((q) => q.p) }; });
    // at the entry moment no candle is in yet: the two zones, no block, and nothing written on the entry line. Only the ratio
    // beside it (2026-10-31, the trader: "i just need the risk to reward", as TradingView's middle label)
    let L = await look();
    expect(L.fill).toBeNull();
    expect(L.labels.map((x) => x.kind)).toEqual(["target", "stop", "rr"]);
    expect(L.labels.find((x) => x.kind === "rr").text).toBe(`Risk/reward ratio: ${(Math.abs(L.prices[2] - L.prices[0]) / Math.abs(L.prices[1] - L.prices[0])).toFixed(2)}`);
    expect(L.labels.every((x) => x.off >= 12)).toBe(true);
    // the replay goes on: the trade is ONE block from the entry candle and price to where the price stands
    await page.evaluate(() => ChartView.chart.replay.step(3));
    await expect.poll(async () => (await look()).fill !== null).toBe(true);
    L = await look();
    expect(L.fill.t1).toBe(L.entryBar);
    expect(L.fill.t2).toBeGreaterThan(L.fill.t1);
    expect(L.fill.p1).toBe(L.prices[0]);
    const state = L.labels.find((x) => x.kind === "state");
    expect(state.text).toMatch(/^(Open|Closed) [+-]\d+\.\d\dR$/);
    expect(state.off).toBeGreaterThanOrEqual(12); // beside the entry line, never on it
    expect(L.labels.filter((x) => x.kind === "rr").length).toBe(1); // the ratio stays once the trade is in
    const rrBox = L.labels.find((x) => x.kind === "rr");
    if (Math.sign(state.y - L.ye) === Math.sign(rrBox.y - L.ye)) expect(Math.abs(state.y - rrBox.y)).toBeGreaterThanOrEqual(24); // never over the ratio
    if (/^Closed/.test(state.text)) expect([L.prices[1], L.prices[2]]).toContain(L.fill.p2); // ended: the block reaches the stop or the target exactly
    // A trade has no time exit: it runs until its stop or its target, however narrow the position was drawn, and the drawing
    // says what the result badge says ("has to be smarter and accurate": a narrow position said Open +0.36R under Stop hit -1R)
    await page.evaluate(() => { const d = ChartView.tools.list.find((x) => x.id === "trade-position"); d.points[3].t = d.points[0].t + 900000; });
    await page.evaluate(() => ChartView.chart.replay.step(5));
    const both = () => page.evaluate(() => { const d = ChartView.tools.list.find((x) => x.id === "trade-position"), L = ChartView.tools.lookOf(d), st = L.labels.find((x) => x.kind === "state"); return { drawn: st ? st.text.split(" ")[0] : "none", badge: /hit/.test(document.getElementById("rpResult").textContent) ? "Closed" : "Open", t2: L.fill && L.fill.t2, end: L.end, width: d.points[3].t, p2: L.fill && L.fill.p2 }; });
    await expect.poll(async () => { const b = await both(); return b.drawn === b.badge && b.t2 > b.width; }).toBe(true);
    const B = await both();
    expect(B.end).toBeGreaterThanOrEqual(B.t2); // the zones reach as far as the trade went
    if (B.drawn === "Closed") expect([L.prices[1], L.prices[2]]).toContain(B.p2);
  });

  test("minutes the history does not hold yet are never read as a quiet market: the block comes once they are in", async ({ page, app }) => {
    // 2026-10-31, the trader: "the position tool did not draw green background ... and the review doesn't show it won". The
    // drawing read the minutes while the history was catching up, took the missing ones for no trade, and kept that answer.
    seed(app, 1);
    let cut = true, served = 0;
    // the drawing's own reads (draw-tools.js minutesFor: from one candle before the entry to 1, 4 or 16 days after it), on 1m
    // and on the 5m it falls back to: none of those candles is stored yet, the whole read is a hole
    const TF = { "1m": 60000, "5m": 300000 };
    await page.route(/\/api\/candles\?coin=ALGO&tf=(1m|5m)&/, async (route) => {
      const u = new URL(route.request().url()), tf = u.searchParams.get("tf"), from = +u.searchParams.get("from"), to = +u.searchParams.get("to"), ms = TF[tf];
      if (!cut || (to - from - ms) % 86400000 !== 0) return route.fallback(); // to the saved candles (fixtures.js)
      await route.fulfill({ json: { coin: "ALGO", tf, candles: [], forming: null, holes: [[from, to - (to % ms)]], complete: false, gone: false, missing: false, closedOnly: true } });
      served++;
    });
    await openReviews(page);
    await page.evaluate(() => ChartView.chart.replay.step(3));
    const look = () => page.evaluate(() => { const d = ChartView.tools.list.find((x) => x.id === "trade-position"), L = d && ChartView.tools.lookOf(d); return L ? { fill: !!L.fill, color: L.fill && L.fill.color, state: (L.labels.find((x) => x.kind === "state") || {}).text || null } : null; });
    // the drawing has its answer with the holes (on 1m, then the 5m it falls back to): no block, no state, nothing is known past
    // the hole (before the answer the chart's own candles stand in as a first guess, as always)
    await expect.poll(() => served, { timeout: 15000 }).toBeGreaterThanOrEqual(2);
    await expect.poll(look, { timeout: 10000 }).toEqual({ fill: false, color: null, state: null });
    await page.waitForTimeout(1500);
    expect(await look()).toEqual({ fill: false, color: null, state: null });
    cut = false; // the history has caught up: the drawing asks again by itself, no reload
    await expect.poll(async () => (await look()).fill, { timeout: 40000 }).toBe(true);
    const L = await look();
    expect(L.state).toMatch(/^(Open|Closed) [+-]\d+\.\d\dR$/);
    const zone = await page.evaluate(() => ChartView.tools.list.find((x) => x.id === "trade-position").style), a = (c) => +/,\s*([\d.]+)\)$/.exec(c)[1];
    expect(+(1 - Math.pow(1 - a(/Closed -|Open -/.test(L.state) ? zone.stop : zone.profit), 3)).toFixed(3)).toBe(a(L.color)); // TradingView's block: the zone's colour, its transparency cubed
  });

  test("on a locked trade a new long or short is drawn beside the trade's position, kept with the trade, never the trade nor a lesson", async ({ page, app }) => {
    // the trader, 2026-10-13: "there's a bug where i can't draw new positions when there's a locked position in the trade review"
    const at = AT - 8 * 3600000, mine = { id: "mine|1|1", source: "mine", name: "", coin: "ALGO", tf: "15m", side: 1, entryTime: at, entry: 0.0968, stop: 0.0955, target: 0.099, grade: null, tags: [], dialog: [], submitted: false, submittedAt: null, entryChart: null, drawings: [], rules: null, locked: true, ready: true, createdAt: at, updatedAt: at, deletedAt: null };
    fs.mkdirSync(path.join(app.dir, "reviews"), { recursive: true });
    fs.writeFileSync(path.join(app.dir, "reviews", "trades.json"), JSON.stringify([mine]));
    await openReviews(page);
    await page.locator('#dtBar [data-tool="short"]').click();
    const p = await page.evaluate(() => { const c = ChartView.chart, b = c.bars[c.bars.length - 6], r = document.getElementById("cvChart").getBoundingClientRect(); return { x: r.left + c.xOf(b.time), y: r.top + c.series.priceToCoordinate(b.close) }; });
    await page.mouse.click(p.x, p.y);
    await expect.poll(() => page.evaluate(() => ChartView.tools.list.filter((d) => d.tool === "short").length)).toBe(1); // drawn and staying
    await expect.poll(async () => ((await trades(page))[0].drawings || []).filter((d) => d.tool === "short").length).toBe(1); // kept with the trade
    const t = (await trades(page))[0];
    expect([t.side, t.entry, t.stop, t.target, t.entryTime]).toEqual([1, 0.0968, 0.0955, 0.099, at]); // the trade is untouched
    await expect(page.locator("#reviewLessons")).toHaveCount(0); // no lessons on the trader's own trade
    // it is a drawing like any: Delete asks, and it goes
    await page.mouse.click(p.x + 8, p.y + 3);
    await page.keyboard.press("Delete");
    await expect(page.locator("#reviewConfirmTitle")).toHaveText("Delete this drawing?"); await page.locator("#reviewConfirmYes").click();
    await expect.poll(() => page.evaluate(() => ChartView.tools.list.filter((d) => d.tool === "short").length)).toBe(0);
    expect(await page.evaluate(() => ChartView.tools.list.some((d) => d.id === "trade-position"))).toBe(true); // the trade's own stays
  });

  test("Measure: a ruler between two points reads the move in price, percent, candles, time and R of the trade", async ({ page, app }) => {
    // 2026-10-05: "advanced drawing and tooling": how deep was the sweep, how far the leg, in R of this trade
    seed(app, 1);
    await openReviews(page);
    await page.locator('#dtBar [data-tool="measure"]').click();
    const pts = await page.evaluate(() => { const c = ChartView.chart, b = c.bars, r = document.getElementById("cvChart").getBoundingClientRect(), a = b[b.length - 20], z = b[b.length - 8];
      return { a: { x: r.left + c.xOf(a.time), y: r.top + c.series.priceToCoordinate(a.low), t: a.time, p: a.low }, z: { x: r.left + c.xOf(z.time), y: r.top + c.series.priceToCoordinate(z.high), t: z.time, p: z.high } }; });
    await page.mouse.click(pts.a.x, pts.a.y);
    await page.mouse.click(pts.z.x, pts.z.y);
    const got = await page.evaluate(() => { const d = ChartView.tools.list.find((x) => x.tool === "measure"); return d && Object.assign({ points: d.points.length }, ChartView.tools.measureOf(d)); });
    expect(got.points).toBe(2);
    expect(got.bars).toBe(12);
    expect(got.mins).toBe(12 * 15);
    expect(got.price).toBeGreaterThan(0);
    expect(got.R).toBeCloseTo(got.price / 0.0013, 1); // the setup risks 0.0968 - 0.0955
    expect(got.lines[0]).toMatch(/^\+0\.\d+ \(\+\d+\.\d\d%\)$/);
    expect(got.lines[1]).toBe("12 candles, 3 h");
    expect(got.lines[2]).toMatch(/^\d+\.\d\dR of the trade's risk$/);
    // it is kept with the trade, as a drawing of it (not a lesson)
    await expect.poll(async () => (await trades(page))[0].drawings.map((d) => d.tool)).toEqual(["measure"]);
    await expect(page.locator("#reviewLessons li")).toHaveCount(0);
  });
});
