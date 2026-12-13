// The lab's quick page on the Chart (lab-view.js, LAB.md): a chart cut at an example's moment opens on that moment, the
// panel asks the sheet's question, saves the answer with its why in the test server's own lab folder and opens the next
// example. And a chart cut at a moment, lab or not, opens there (2026-12-13: it asked the present first, the cut answered
// a 400 and the chart said "Did not load").
const fs = require("fs");
const path = require("path");
const { test, expect, ASOF } = require("./fixtures");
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
  const ex = (n) => ({ id: `london-${n}`, n, setup: "london", setupName: "London Sweep", kind: n === 1 ? "clear" : "near miss", coin: "ALGO", date: "2026-09-19", cut: CUT - (n - 1) * M5, cutBerlin: "06:20", kindN: n, kindOf: 3, reading: "The map says: the Asia low at 0.0968 was first taken at 06:16, between 06:00 and 08:00. A London Sweep.", ...(n === 1 ? { asiaFrom: CUT - 3 * 3600000, asiaFromBerlin: "03:20" } : {}) });
  fs.mkdirSync(path.join(app.dir, "lab", "sheets"), { recursive: true });
  fs.writeFileSync(path.join(app.dir, "lab", "sheets", "t-examples.json"), JSON.stringify({ examples: [ex(1), ex(2)] }));
  const before = await page.evaluate(() => localStorage.getItem("nexusChartView")).catch(() => null);
  await page.goto(`/chart/ALGO/5m?at=${iso(CUT - 3 * 3600000)}&cut=${iso(CUT - 60000)}&lab=t-examples&n=1`);
  const panel = page.locator("#cvPanelLab");
  await expect(panel).toBeVisible();
  await expect(panel.locator("h3").first()).toHaveText("Is this a London Sweep?");
  await expect(page.locator("#labSave")).toBeDisabled();
  await expect(panel).toContainText("Play the replay forward from the Asia open at 03:20. It stops at 06:20, Berlin time.");
  // what the example is and what the map read, said before the answer (2026-12-13: a hidden kind felt like a trap)
  await expect(panel.locator(".lab-kind")).toHaveText("Clear case 1 of 3");
  await expect(panel.locator(".lab-reading")).toHaveText("The map says: the Asia low at 0.0968 was first taken at 06:16, between 06:00 and 08:00. A London Sweep.");
  await expect(panel.locator(".lab-list li").nth(1)).toContainText("2. London Sweep, Near miss 2 of 3, ALGO");
  // the replay starts at the Asia open and plays forward, never past the example's moment
  await page.waitForFunction(() => typeof ChartView !== "undefined" && ChartView.chart && ChartView.chart.replay.on);
  expect(await moment(page)).toBe(CUT - 3 * 3600000);
  await page.locator("#rpStep").click();
  expect(await moment(page)).toBeGreaterThan(CUT - 3 * 3600000);
  await page.evaluate((t) => ChartView.chart.replay.startAt(t), CUT - 2 * M5);
  for (let i = 0; i < 4; i++) await page.locator("#rpStep").click({ force: true });
  expect(await moment(page)).toBeLessThanOrEqual(CUT - 60000);
  expect(await page.evaluate(() => ChartView.chart.replay.state().atEnd)).toBe(true);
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
  // a lab example never becomes the chart the Chart page opens on next time
  expect(await page.evaluate(() => localStorage.getItem("nexusChartView"))).toBe(before || JSON.stringify({ coin: "ALGO", tf: "15m" }));
});
