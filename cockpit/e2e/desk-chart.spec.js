// The desk of Live (home), Forward, Backtest, Reviews, Chart, Statistics, Settings and How it works. Every page, every
// link and every address. This file: the Chart page as part of the desk, its bar, its plus at the scale, its Live trades
// panel and its address.
const { test, expect, ASOF, SYS } = require("./fixtures");
const { OPEN_AT, FAM, live, SEED, seed, home, path } = require("./desk-helpers");

test.describe("the desk", () => {
  test("Chart: no Take, no date picker, Replay and Alert carry their icon, the alerts list says when it is empty, the plus at the scale sets an alert", async ({ page }) => {
    await page.addInitScript(() => { try { localStorage.setItem("nexusChartView", JSON.stringify({ coin: "ALGO", tf: "5m" })); } catch (e) { /* storage blocked */ } });
    await page.goto(`/chart?asof=${ASOF}`);
    await page.waitForFunction(() => typeof ChartView !== "undefined" && ChartView.chart && ChartView.chart.state.ready === "ALGO|5m");
    await expect(page.locator("#cvTake")).toHaveCount(0);
    await expect(page.locator("#cvGoto")).toHaveCount(0);
    for (const sel of ["#cvReplay svg", "#cvAlert svg", "#cvLayersBtn svg"]) expect((await page.locator(sel).boundingBox()).width).toBeGreaterThan(12);
    const ind = await page.locator("#cvLayersBtn span").boundingBox(), al = await page.locator("#cvAlert span").boundingBox();
    expect(Math.abs(ind.y + ind.height / 2 - (al.y + al.height / 2))).toBeLessThanOrEqual(1); // one baseline
    await page.locator('#cvRail [data-panel="alerts"]').click();
    await expect(page.locator("#cvPanelAlerts")).toBeVisible();
    await expect(page.locator("#cvAlertList .empty-state-title")).toHaveText("No price alert"); // the one empty state (ui-kit.js)
    await page.locator("#cvAlertAdd").click();
    await expect(page.locator("#alertsDlg")).toBeVisible();
    await page.locator("#alertPrice").fill("0.0999");
    await page.locator("#alertSave").click();
    await page.keyboard.press("Escape");
    await expect(page.locator("#cvAlertList .cv-alert")).toHaveCount(1);
    await page.locator("#cvAlertList [data-alert-drop]").click();
    await expect(page.locator("#cvAlertList .empty-state-title")).toHaveText("No price alert"); // the one empty state (ui-kit.js)
    // the plus rides the crosshair on the price scale's edge
    const box = await page.locator("#cvChart").boundingBox();
    await page.mouse.move(box.x + box.width / 2, box.y + 120);
    await expect(page.locator("#cvPlus")).toBeVisible();
    const plus = await page.locator("#cvPlus").boundingBox();
    expect(Math.abs(plus.y + plus.height / 2 - (box.y + 120))).toBeLessThanOrEqual(2);
    await page.locator("#cvPlus").click();
    await expect(page.locator("#alertsDlg")).toBeVisible();
    expect(+(await page.locator("#alertPrice").inputValue())).toBeGreaterThan(0);
    await expect(page.locator("#cvFoot")).not.toContainText("Go to date");
  });

  test("the Chart's Live trades: every coin, this coin's first, by step; a card opens its coin and timeframe with its position", async ({ page }) => {
    await home(page); await seed(page);
    await page.addInitScript(() => { try { localStorage.setItem("nexusChartView", JSON.stringify({ coin: "BTC", tf: "1h" })); } catch (e) { /* storage blocked */ } });
    await page.goto(`/chart?asof=${ASOF}`);
    await page.locator('#cvRail [data-panel="now"]').click();
    await expect(page.locator("#cvPanelNow")).toBeVisible();
    await expect(page.locator("#cvNowList .cv-now-item")).toHaveCount(2);
    await expect(page.locator("#cvNowScope")).toHaveCount(0);
    await expect(page.locator(`#cvNowList [data-id="${SEED.unknown.id}"]`)).toHaveCount(0);
    await page.selectOption("#cvNowStep", "forming");
    await expect(page.locator("#cvNowList .cv-now-item")).toHaveCount(1);
    await expect(page.locator("#cvNowList .cv-now-wait")).toHaveText("No position yet. It waits for the turn.");
    await page.selectOption("#cvNowStep", "intrade");
    await page.locator(`#cvNowList [data-id="${SEED.open.id}"] .r2`).click({ force: true }); // anywhere on the card
    await page.waitForFunction(() => ChartView.chart.state.ready === "ALGO|5m");
    expect(await page.evaluate(() => [ChartView.view.coin, ChartView.view.tf, ChartView.preview && ChartView.preview.id])).toEqual(["ALGO", "5m", SEED.open.id]);
    await expect(page.locator(`#cvNowList [data-id="${SEED.open.id}"]`)).toHaveClass(/on/);
    await expect(page.locator(`#cvNowList [data-id="${SEED.open.id}"] a`, { hasText: "Review" })).toHaveAttribute("href", "/live/trade/" + encodeURIComponent(SEED.open.id));
    // another coin clears the drawn position
    await page.evaluate(() => { document.getElementById("cvCoin").value = "BTC"; document.getElementById("cvCoin").dispatchEvent(new Event("change")); });
    expect(await page.evaluate(() => ChartView.preview)).toBe(null);
  });

  test("the plus at the scale knows the price: only the name is asked, the crosshair stays while the pointer is on the plus", async ({ page }) => {
    await page.addInitScript(() => { try { localStorage.setItem("nexusChartView", JSON.stringify({ coin: "ALGO", tf: "5m" })); } catch (e) { /* storage blocked */ } });
    await page.goto(`/chart?asof=${ASOF}`);
    await page.waitForFunction(() => typeof ChartView !== "undefined" && ChartView.chart && ChartView.chart.state.ready === "ALGO|5m");
    const box = await page.locator("#cvChart").boundingBox();
    await page.mouse.move(box.x + box.width / 2, box.y + 140);
    await page.mouse.move(box.x + box.width / 2 + 10, box.y + 140);
    const plus = await page.locator("#cvPlus").boundingBox();
    // the library sends no move event for a set crosshair: the hold is seen in its calls, at the plus's price and a candle's time
    await page.evaluate(() => { window.__held = []; const ch = ChartView.chart.chart, set = ch.setCrosshairPosition.bind(ch); ch.setCrosshairPosition = (price, time, series) => { window.__held.push([price, time]); return set(price, time, series); }; });
    await page.mouse.move(plus.x + plus.width / 2, plus.y + plus.height / 2);
    await page.waitForTimeout(200);
    const held = await page.evaluate(() => window.__held);
    expect(held.length).toBeGreaterThan(0);
    expect(held[0][0]).toBeGreaterThan(0);
    expect(await page.evaluate((t) => ChartView.chart.bars.some((b) => b.time === t || b.time / 1000 === t), held[0][1])).toBe(true);
    await page.mouse.click(plus.x + plus.width / 2, plus.y + plus.height / 2);
    await expect(page.locator("#alertsDlg")).toBeVisible();
    await expect(page.locator("#alertName")).toBeFocused();
    expect(+(await page.locator("#alertPrice").inputValue())).toBeGreaterThan(0);
  });

  test("the Chart's address says the coin, the timeframe and the replay moment, and its replay link opens exactly there", async ({ page }) => {
    // the trader, 2026-10-19: "the chart page should be smart in its path ... copy that candle replay as a path, open it in a new
    // browser, it opens the replay on that exact time frame and point on that coin"
    await page.goto(`/chart/ALGO/5m?asof=${ASOF}`);
    await page.waitForFunction(() => typeof ChartView !== "undefined" && ChartView.chart && ChartView.chart.state.ready === "ALGO|5m");
    await page.locator('[data-tf="15m"]').first().click();
    await page.waitForFunction(() => ChartView.chart.state.ready === "ALGO|15m");
    await expect.poll(() => path(page)).toBe("/chart/ALGO/15m");
    // the right click on a candle copies its replay link
    const box = await page.locator("#cvChart").boundingBox();
    await page.mouse.click(box.x + box.width * 0.5, box.y + box.height * 0.4, { button: "right" });
    await page.locator('.cv-ctx [data-ctx="link"]').click();
    const link = await page.evaluate(() => window.__copiedLink);
    expect(link).toMatch(/\/chart\/ALGO\/15m\?at=\d{4}-\d\d-\d\dT\d\d:\d\dZ$/);
    const at = Date.parse(new URL(link).searchParams.get("at"));
    // opened anew (the test's fake Kraken serves this tab only): that coin, that timeframe, the replay at that moment
    await page.goto("about:blank");
    const other = page;
    await other.goto(link + `&asof=${ASOF}`);
    await other.waitForFunction(() => typeof ChartView !== "undefined" && ChartView.chart && ChartView.chart.state.ready === "ALGO|15m" && ChartView.chart.replay.on);
    expect(await other.evaluate(() => ChartView.chart.replay.state().moment)).toBe(at);
    // the replay moves: the address follows
    await other.locator("#rpStep").click();
    await expect.poll(() => other.evaluate(() => new URL(location.href).searchParams.get("at"))).toBe(new Date(at + 900000).toISOString().slice(0, 16) + "Z");
  });

  test("on the price scale the price line and its label follow the pointer, as on TradingView, and the time line rests", async ({ page }) => {
    // the trader, 2026-12-09: "when i put my mouse on the price axe the price no longer appears and the shared axes are no
    // longer following me": the library drops its crosshair once the pointer leaves the pane for the scale
    await page.addInitScript(() => { try { localStorage.setItem("nexusChartView", JSON.stringify({ coin: "ALGO", tf: "5m" })); } catch (e) { /* storage blocked */ } });
    await page.goto(`/chart?asof=${ASOF}`);
    await page.waitForFunction(() => typeof ChartView !== "undefined" && ChartView.chart && ChartView.chart.state.ready === "ALGO|5m");
    const box = await page.locator("#cvChart").boundingBox();
    const scaleW = await page.evaluate(() => ChartView.chart.chart.priceScale("right").width());
    await page.mouse.move(box.x + box.width / 2, box.y + 140);
    await page.evaluate(() => { window.__held = []; const ch = ChartView.chart.chart, set = ch.setCrosshairPosition.bind(ch); ch.setCrosshairPosition = (price, time, series) => { window.__held.push(price); return set(price, time, series); }; });
    const x = box.x + box.width - scaleW / 2;
    for (let k = 0; k <= 10; k++) await page.mouse.move(x, box.y + 140 + 3 * k);
    await page.waitForTimeout(150);
    const want = await page.evaluate((y) => ChartView.chart.priceOf(y), 170);
    const last = await page.evaluate(() => window.__held[window.__held.length - 1]);
    expect(last, "the crosshair is held on the scale").toBeTruthy();
    expect(Math.abs(last - want) / want).toBeLessThan(0.0005);
    const vert = () => page.evaluate(() => ChartView.chart.chart.options().crosshair.vertLine.visible);
    expect(await vert(), "the time line rests while the pointer is on the price scale").toBe(false);
    await expect(page.locator("#cvPlus")).toBeVisible();
    // back on the chart: both lines again
    await page.mouse.move(box.x + box.width / 2, box.y + 160);
    expect(await vert()).toBe(true);
  });

  test("the plus follows the pointer while the pointer is on it, the crosshair sits at the pointer's price, the plus is dark", async ({ page }) => {
    // the trader, 2026-10-19: "the hover should be smoother, now the cursor changes from crosshair back to pointer ... the
    // crosshair should follow exactly where I am ... the plus should be black"
    await page.addInitScript(() => { try { localStorage.setItem("nexusChartView", JSON.stringify({ coin: "ALGO", tf: "5m" })); } catch (e) { /* storage blocked */ } });
    await page.goto(`/chart?asof=${ASOF}`);
    await page.waitForFunction(() => typeof ChartView !== "undefined" && ChartView.chart && ChartView.chart.state.ready === "ALGO|5m");
    const box = await page.locator("#cvChart").boundingBox();
    await page.mouse.move(box.x + box.width / 2, box.y + 140);
    await page.mouse.move(box.x + box.width / 2 + 10, box.y + 140);
    const p0 = await page.locator("#cvPlus").boundingBox();
    await page.evaluate(() => { window.__held = []; const ch = ChartView.chart.chart, set = ch.setCrosshairPosition.bind(ch); ch.setCrosshairPosition = (price, time, series) => { window.__held.push(price); return set(price, time, series); }; });
    const x = p0.x + p0.width / 2;
    await page.mouse.move(x, p0.y + p0.height / 2);
    // down 30 pixels while on the plus, in small steps as a hand moves: the plus comes along, the pointer never leaves it
    for (let k = 1; k <= 10; k++) await page.mouse.move(x, p0.y + p0.height / 2 + 3 * k);
    await page.waitForTimeout(150);
    const p1 = await page.locator("#cvPlus").boundingBox();
    expect(Math.round(p1.y - p0.y)).toBe(30);
    expect(await page.evaluate(() => document.querySelector("#cvPlus").matches(":hover"))).toBe(true);
    // the crosshair held at the price under the pointer now, not where the pointer first touched the plus
    const want = await page.evaluate((y) => ChartView.chart.priceOf(y), p0.y + p0.height / 2 + 30 - box.y);
    const last = await page.evaluate(() => window.__held[window.__held.length - 1]);
    expect(Math.abs(last - want) / want).toBeLessThan(0.0005);
    // dark, as on TradingView (the pointer back on the chart: the plus shown, not hovered)
    await page.mouse.move(box.x + box.width / 2, box.y + 160);
    await expect(page.locator("#cvPlus")).toBeVisible();
    expect(await page.locator("#cvPlus").evaluate((e) => getComputedStyle(e).backgroundColor)).toBe("rgb(19, 23, 34)");
  });

  test("a drawing's moment sits at its exact minute on any timeframe: a candle's own time on its centre, any other minute at its share of the candle; the position starts there too", async ({ page }) => {
    // the trader, 2026-10-24: "lines/boxes/entry of position that are not being drawn accurately in the chart at the exact candle
    // super pixel perfect accurate ... rely on 1min up to weekly"
    await page.setViewportSize({ width: 1440, height: 900 });
    await home(page); await seed(page);
    const at = OPEN_AT + 10 * 60000; // a 5m entry ten minutes into a 15m candle
    const t5 = live({ id: "live|ALGO|x5|1|-1", kz: "London", setup: `${FAM}, 5m entry, stop past the sweep, 1.5R`, orderAt: at, touchAt: at - 900000, entry: 0.0968, stop: 0.0978, target: 0.0953, live: { state: "active", since: at } });
    expect(await page.evaluate((x) => fetch("/api/backtest/trades/import", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(x) }).then((r) => r.status), { trades: [t5], source: "live" })).toBe(200);
    await page.goto(`${SYS}/live/trade/${encodeURIComponent(t5.id)}?asof=${ASOF}`);
    await page.waitForFunction((x) => ChartView.review && ChartView.review.t.id === x && ChartView.chart.state.ready, t5.id);
    await page.locator('#cvTfs [data-tf="15m"]').click();
    await page.waitForFunction(() => ChartView.chart.state.ready === "ALGO|15m");
    const g = await page.evaluate((t) => { const c = ChartView.chart, bar = c.barAt(t), x0 = c.xOf(bar.time), x1 = c.xOf(bar.time + 900000), w = x1 - x0; return { onOpen: c.xAt(bar.time) - x0, inside: c.xAt(t) - (x0 - w / 2), w, frac: (t - bar.time) / 900000 }; }, at);
    expect(Math.abs(g.onOpen)).toBeLessThan(0.5); // a candle's own time: its centre, as TradingView
    expect(Math.abs(g.inside - g.frac * g.w)).toBeLessThan(0.5); // ten minutes in: two thirds across the candle
    expect(g.frac).toBeCloseTo(2 / 3, 5);
    // one rule for every drawing: a trade drawn by the chart itself (its trade layer and its exit mark) sits on the
    // same pixel as the drawing tools' position, on every timeframe (the fixtures start at 5m; 1m is checked on the real server)
    for (const tf of ["5m", "15m", "1h", "4h"]) {
      await page.locator(`#cvTfs [data-tf="${tf}"]`).click();
      await page.waitForFunction((x) => ChartView.chart.state.ready === `ALGO|${x}`, tf);
      const d = await page.evaluate((t) => {
        const c = ChartView.chart, keep = c.state.trade;
        c.setTrade({ time: t, entry: 0.0968, stop: 0.0978, target: 0.0953, dir: -1, exitTime: t + 30 * 60000, exitKind: "target" });
        const it = c.layer.items.find((x) => x.type === "line" && x.t1 === t), ex = c.layer.items.find((x) => x.type === "label" && x.t === t + 30 * 60000);
        const r = { line: c.layer.xFor(it, t), tool: c.xAt(t), exit: c.layer.xFor(ex, ex.t), exitTool: c.xAt(t + 30 * 60000) };
        c.setTrade(keep); return r;
      }, at);
      expect(Math.abs(d.line - d.tool), tf).toBeLessThan(0.5);
      expect(Math.abs(d.exit - d.exitTool), tf).toBeLessThan(0.5);
    }
  });

  test("the Chart's Live trades: a picked trade draws its whole position, framed from its entry, and leaving the panel gives the chart back as it was", async ({ page }) => {
    // the trader, 2026-10-24: "live trades in the chart page has to be fixed and accurate and draw the position conditionally
    // based on the selected trade and not affect the real chart when i go out of live trades view"
    await home(page); await seed(page);
    await page.goto(`/chart/ALGO/1h?asof=${ASOF}`);
    await expect.poll(() => page.evaluate(() => typeof ChartView !== "undefined" && !!(ChartView.chart && ChartView.chart.state.bars.length))).toBe(true);
    await page.locator('#cvRail [data-panel="now"]').click();
    const pick = page.locator(`#cvNowList [data-now-show="${SEED.open.id}"]`);
    await expect(pick).toHaveCount(1);
    await pick.click();
    await expect.poll(() => page.evaluate(() => ChartView.chart.state.trade && ChartView.view.tf)).toBe("5m");
    const t = await page.evaluate(() => ({ trade: ChartView.chart.state.trade, from: ChartView.chart.chart.timeScale().getVisibleRange() }));
    expect(t.trade.markOnly, "the position is drawn, not only its exit mark").toBeFalsy();
    expect(t.trade.entry).toBe(SEED.open.entry);
    expect(t.from.from * 1000, "framed from before its entry").toBeLessThanOrEqual(SEED.open.orderAt);
    await expect(page.locator(`#cvNowList li[data-id="${SEED.open.id}"]`)).toHaveClass(/(^|\s)on(\s|$)/);
    // out of Live trades: no position, the coin and timeframe as before the pick
    await page.locator('#cvRail [data-panel="watchlist"]').click();
    await expect.poll(() => page.evaluate(() => [ChartView.view.coin, ChartView.view.tf, !!ChartView.chart.state.trade, ChartView.preview])).toEqual(["ALGO", "1h", false, null]);
    // the picked trade clicked again takes it off too
    await page.locator('#cvRail [data-panel="now"]').click();
    await pick.click();
    await expect.poll(() => page.evaluate(() => !!ChartView.chart.state.trade)).toBe(true);
    await pick.click();
    await expect.poll(() => page.evaluate(() => [ChartView.view.tf, !!ChartView.chart.state.trade])).toEqual(["1h", false]);
  });
});
