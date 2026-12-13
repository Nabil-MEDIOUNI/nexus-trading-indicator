// The lab's quick page on the Chart (lab-view.js, LAB.md): a chart cut at an example's moment opens on that moment, the
// panel asks the sheet's question, saves the answer with its why in the test server's own lab folder and opens the next
// example. And a chart cut at a moment, lab or not, opens there (2026-12-13: it asked the present first, the cut answered
// a 400 and the chart said "Did not load").
const fs = require("fs");
const path = require("path");
const { test, expect, ASOF, ALGO } = require("./fixtures");
const { chartStart } = require("./chart-helpers");

test.beforeEach(chartStart);
const M5 = 300000, CUT = ASOF - (ASOF % M5) - 4 * 3600000; // a 5m close four hours before the saved candles end
const iso = (ms) => new Date(ms).toISOString().slice(0, 16) + "Z";
const moment = (page) => page.evaluate(() => ChartView.chart.replay.state().moment);

test("a chart cut at a moment opens on that moment, and the present is never asked", async ({ page }) => {
  await page.goto(`/chart/ALGO/5m?at=${iso(CUT - 60000)}&cut=1`);
  await page.waitForFunction(() => typeof ChartView !== "undefined" && ChartView.chart && ChartView.chart.replay.on);
  expect(await moment(page)).toBe(CUT - 60000);
  await expect(page.locator("#cvStatus")).not.toContainText("Did not load");
  const last = await page.evaluate(() => { const b = ChartView.chart.state.bars; return b[b.length - 1].time; });
  expect(last).toBeLessThan(CUT);
});

test("the lab's panel asks, saves the answer with its why, and opens the next example", async ({ page, app }) => {
  const ex = (n) => ({ id: `london-${n}`, n, setup: "london", setupName: "London Sweep", kind: n === 1 ? "clear" : "near miss", coin: "ALGO", date: "2026-09-19", cut: CUT - (n - 1) * M5, cutBerlin: "06:20", kindN: n, kindOf: 3, reading: "The map says: the Asia low at 0.0968 was first taken at 06:16, between 06:00 and 08:00. A London Sweep.", ...(n === 1 ? { asiaFrom: CUT - 3 * 3600000, asiaFromBerlin: "03:20", dayStart: CUT - 4 * 3600000, dayEnd: CUT + 3 * 3600000 } : {}) });
  fs.mkdirSync(path.join(app.dir, "lab", "sheets"), { recursive: true });
  fs.writeFileSync(path.join(app.dir, "lab", "sheets", "t-examples.json"), JSON.stringify({ examples: [ex(1), ex(2)] }));
  const before = await page.evaluate(() => localStorage.getItem("nexusChartView")).catch(() => null);
  const DAY0 = CUT - 4 * 3600000, END = CUT + 3 * 3600000 - 60000; // the example's day, as the sheet says (made short here)
  await page.goto(`/chart/ALGO/5m?at=${iso(CUT - 3 * 3600000)}&from=${iso(DAY0)}&cut=${iso(END)}&lab=t-examples&n=1`);
  const panel = page.locator("#cvPanelLab");
  await expect(panel).toBeVisible();
  await expect(panel.locator("h3").first()).toHaveText("Is this a London Sweep?");
  await expect(page.locator("#labSave")).toBeDisabled();
  await expect(panel).toContainText("The replay opens at the Asia open, 03:20, and moves forward and back inside the day, 00:00 to 23:59, Berlin time.");
  // what the example is and what the map read, said before the answer (2026-12-13: a hidden kind felt like a trap)
  await expect(panel.locator(".lab-kind")).toHaveText("Clear case 1 of 3");
  await expect(panel.locator(".lab-reading")).toHaveText("The map says: the Asia low at 0.0968 was first taken at 06:16, between 06:00 and 08:00. A London Sweep.");
  await expect(panel.locator(".lab-list li").nth(1)).toContainText("2. London Sweep, Near miss 2 of 3, ALGO");
  // the replay opens at the Asia open, and moves forward and back inside the day only (2026-12-13, the trader)
  await page.waitForFunction(() => typeof ChartView !== "undefined" && ChartView.chart && ChartView.chart.replay.on);
  expect(await moment(page)).toBe(CUT - 3 * 3600000);
  // zoomed on its own day: the day's first candle at the chart's left edge, the day before out of view
  const xs = await page.evaluate(([a, b]) => ({ first: ChartView.chart.xOf(a), before: ChartView.chart.xOf(b), w: document.getElementById("cvChart").clientWidth }), [DAY0, DAY0 - 2 * 3600000]);
  expect(xs.first).toBeGreaterThanOrEqual(0);
  expect(xs.first).toBeLessThan(40);
  expect(xs.before == null || xs.before < 0).toBe(true);
  // then the zoom is the trader's: a step never moves a view he set (2026-12-13: a forced zoom at every step)
  await page.waitForTimeout(300);
  const mine = await page.evaluate(() => { const ts = ChartView.chart.chart.timeScale(), r = ts.getVisibleLogicalRange(); const v = { from: r.from - 30, to: r.to - 10 }; ts.setVisibleLogicalRange(v); return v; });
  await page.locator("#rpStep").click();
  expect(await moment(page)).toBe(CUT - 3 * 3600000 + M5);
  await page.waitForTimeout(300);
  const after = await page.evaluate(() => ChartView.chart.chart.timeScale().getVisibleLogicalRange());
  expect(Math.abs(after.from - mine.from)).toBeLessThan(1.5);
  await page.locator("#rpBack").click();
  await expect.poll(() => moment(page)).toBe(CUT - 3 * 3600000);
  // past the example's moment: forward is free up to the day's end
  await page.evaluate((t) => ChartView.chart.replay.startAt(t), CUT + M5);
  await expect.poll(() => moment(page)).toBe(CUT + M5);
  await page.evaluate((t) => ChartView.chart.replay.startAt(t), END + 3600000);
  await expect.poll(() => moment(page)).toBeLessThanOrEqual(END);
  await expect(page.locator("#rpStep")).toBeDisabled();
  // and back no further than the day's 00:00
  await page.evaluate((t) => ChartView.chart.replay.startAt(t), DAY0 - 3600000);
  await expect.poll(() => moment(page)).toBeGreaterThanOrEqual(DAY0);
  await expect(page.locator("#rpBack")).toBeDisabled();
  // the bridge: the chart and the question only, none of the desk around them
  for (const sel of [".topbar", "#rail", "#cvStrip", "#cvSymBtn", "#cvRail", "#cvFoot", "#wlScroll"]) await expect(page.locator(sel)).toBeHidden();
  await expect(page.locator("#cvTfs")).toBeVisible();
  expect(await page.evaluate(() => document.getElementById("main").getBoundingClientRect().left)).toBe(0);
  await panel.getByRole("button", { name: "Yes", exact: true }).click();
  await page.locator("#labWhy").fill("The low of Asia taken at London's open");
  await page.locator("#labSave").click();
  await expect(page).toHaveURL(/lab=t-examples&n=2/);
  await page.waitForFunction(() => typeof ChartView !== "undefined" && ChartView.chart && ChartView.chart.replay.on);
  expect(await moment(page)).toBe(CUT - M5 - 60000);
  const saved = JSON.parse(fs.readFileSync(path.join(app.dir, "lab", "answers", "t-examples.json"), "utf8"));
  expect(saved.answers["london-1"]).toMatchObject({ answer: "yes", why: "The low of Asia taken at London's open" });
  await expect(panel.locator(".lab-list li").first()).toContainText("yes");
  // an answered example opened again from the list: its own chart, its own day and its saved answer
  await panel.locator(".lab-list a").first().click();
  await expect(page).toHaveURL(/lab=t-examples&n=1/);
  await expect(panel.locator(".lab-kind")).toHaveText("Clear case 1 of 3");
  await expect(panel.getByRole("button", { name: "Yes", exact: true })).toHaveAttribute("aria-pressed", "true");
  await expect(page.locator("#labWhy")).toHaveValue("The low of Asia taken at London's open");
  await page.waitForFunction(() => typeof ChartView !== "undefined" && ChartView.chart && ChartView.chart.replay.on);
  expect(await moment(page)).toBe(CUT - 3 * 3600000);
  // a lab example never becomes the chart the Chart page opens on next time
  expect(await page.evaluate(() => localStorage.getItem("nexusChartView"))).toBe(before || JSON.stringify({ coin: "ALGO", tf: "15m" }));
});

// 2026-12-13, the trader ("the drawing of indicators are way behind the speed of the replay"): on a quiet market (ETC, 31
// August 2021) many 5m slots have no trade. The empty slots ahead of the last candle stayed in the chart's time axis when a
// step's candle skipped them, so the candles moved right of the drawings a little more at every step. A drawing's x and the
// candle's own x must stay one after any number of steps.
test("on a quiet market the drawings stay on their candles while the replay steps", async ({ page }) => {
  // the saved ALGO candles, a third of the 5m slots left without a trade (the fixture's own route, made quiet)
  await page.route(/\/api\/candles\?/, async (route) => {
    const u = new URL(route.request().url()), tf = u.searchParams.get("tf"), key = { "5m": "m5", "15m": "m15", "1h": "h1", "4h": "h4", "1d": "d" }[tf];
    const from = Number(u.searchParams.get("from")), to = Number(u.searchParams.get("to")), cut = Number(u.searchParams.get("cut")) || Infinity;
    const ms = { m5: M5, m15: 3 * M5, h1: 12 * M5, h4: 48 * M5, d: 288 * M5 }[key];
    const list = key ? ALGO[key].filter((b) => b.time >= from && b.time + ms <= Math.min(to + ms, cut) && !(tf === "5m" && Math.floor(b.time / M5) % 3 === 1)) : [];
    await route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ coin: "ALGO", tf, candles: list.map((b) => [b.time, b.open, b.high, b.low, b.close, b.volume || 0]), forming: null, complete: true, gone: false, missing: false, closedOnly: true }) });
  });
  await page.goto(`/chart/ALGO/5m?at=${iso(CUT - 3 * 3600000)}&cut=${iso(CUT - 60000)}`);
  await page.waitForFunction(() => typeof ChartView !== "undefined" && ChartView.chart && ChartView.chart.replay.on);
  for (let i = 0; i < 20; i++) await page.locator("#rpStep").click();
  const gap = await page.evaluate(() => {
    const C = ChartView.chart, b = C.state.bars, last = b[b.length - 1];
    return Math.abs(C.chart.timeScale().timeToCoordinate(Math.floor(last.time / 1000)) - C.xOf(last.time));
  });
  expect(gap).toBeLessThan(1);
  // and while it plays the view only goes on, frame by frame: never a few candles back and on again (the trader: "not stable")
  const back = await page.evaluate(async () => {
    const C = ChartView.chart, ts = C.chart.timeScale(), seen = []; let on = true;
    const frame = () => { seen.push(ts.getVisibleLogicalRange().from); if (on) requestAnimationFrame(frame); };
    requestAnimationFrame(frame);
    for (let i = 0; i < 20; i++) { C.replay.step(1); await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))); }
    on = false;
    return seen.filter((v, i) => i && v < seen[i - 1] - 0.01).length;
  });
  expect(back).toBe(0);
});
