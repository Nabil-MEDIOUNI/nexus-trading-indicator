// The lab's playground on a lab chart (lab-playground.js, research/lab/PLAYGROUND.md): one switch, off by default and the lab
// as it was. On, it reads the touch from the chart's own candles, asks the server only for days before this one, draws the
// cone from the touch and moves it with every step of the replay. On a deck day it never names the market, and shows its
// history only once the answer is saved.
const fs = require("fs");
const path = require("path");
const { test, expect, ALGO } = require("./fixtures");
const { chartStart } = require("./chart-helpers");

test.beforeEach(chartStart);
const MIN = 60000, M5 = 5 * MIN, H = 3600000;
const ASIA = Date.UTC(2026, 8, 19, 0, 0), TOUCH = Date.UTC(2026, 8, 19, 6, 20); // the saved ALGO day: the Asia low taken at 06:20 UTC
const iso = (ms) => new Date(ms).toISOString().slice(0, 16) + "Z";
const moment = (page) => page.evaluate(() => ChartView.chart.replay.state().moment);

// made up cases: 320 on 160 days, half of them went on and half came back, every path 190 steps of a gentle drift. The bias
// with the touch on three in four, against it on 80 cases (too few to read)
function data() {
  const cases = [];
  for (let i = 0; i < 320; i++) {
    const on = i % 2 === 0, d = new Date(Date.UTC(2024, 0, 1) + Math.floor(i / 2) * 86400000).toISOString().slice(0, 10);
    const path = Array.from({ length: 190 }, (_, k) => (on ? 1 : -1) * Math.min(k, 60) + (i % 7));
    cases.push({
      id: `c${i}`, coin: i % 4 === 0 ? "ALGO" : "BTC", date: d, year: 2024, weekend: false, side: "low", tags: [], start: 0, touch: -1, ny: 425, end: 940, rangePct: 2, ref: i % 7,
      facts: { bias: i % 4 === 0 ? "against" : "with", d1: [1, 1, 0], h4: [1, 1, 0], h1: [1, 1, 0], m15: [1, 1, 0], m5: [1, 1, 0], board: true, levels: { "15m": "none", "1h": "none", "4h": "none", prevDay: "far" } },
      before: 0.3, reach: { end: { beyond: 1, inside: 0.5 } }, path, raceLine: [on ? "on" : "back", 40], raceStart: [on ? "on" : "back", 45],
      // the Nexus table: the 4H swing with the touch on every other pair of days, against it on the rest
      table: { "1d": "w190 w190 w190", "4h": `w190 ${Math.floor(i / 2) % 2 ? "a" : "w"}190 w190`, "1h": "w190 w190 w190", "15m": "w190 w190 w190", "5m": "w190 w190 w190" },
      normal: [{ race: ["on", 30], ny: 400, end: 900, path: path.map((x) => x / 2) }], level: [], events: { close5: on ? null : 10, choch5: 30, choch15: null, brk5: on ? 5 : null, gapBack: null, gapOn: null, other: null }, plays: [[1, 1.5, 5, 60, 0.3, 1.6]],
    });
  }
  return { stamp: { made: "t", commit: "t", seed: 1, plays: ["back.alert.wick.mid"], codes: {}, distance: 0.25, menu: { back: { entries: ["alert"], stops: ["wick"], targets: ["mid"] }, on: { entries: ["alert"], stops: ["wick"], targets: ["mid"] } }, orderInMinutes: 3, maxStop: 0.03, markets: ["BTC", "ALGO"] }, cases };
}
function setUp(app, { deck = false } = {}) {
  const lab = path.join(app.dir, "lab");
  for (const f of ["sheets", "playground", "answers"]) fs.mkdirSync(path.join(lab, f), { recursive: true });
  const d = data();
  if (deck) d.cases.push(Object.assign({}, d.cases[1], { id: "deck-1", coin: "ALGO", date: "2026-09-19", start: TOUCH + M5 }));
  fs.writeFileSync(path.join(lab, "playground", "london.json"), JSON.stringify(d));
  const day = { n: 1, setup: "london", setupName: "London Sweep", asiaFrom: ASIA, dayStart: ASIA - 2 * H, dayEnd: ASIA + 22 * H };
  fs.writeFileSync(path.join(lab, "sheets", "t-pg.json"), JSON.stringify({ name: "t-pg", examples: [Object.assign({ id: "pg-1", coin: "ALGO", date: "2026-09-19", kind: "clear", kindN: 1, kindOf: 1, reading: "A test day." }, day)] }));
  if (deck) {
    fs.writeFileSync(path.join(lab, "playground", "deck-london.json"), JSON.stringify({ setup: "london", made: "t", secret: "s", days: [{ n: 1, id: "deck-1", coin: "ALGO", date: "2026-09-19", shift: 0 }] }));
    fs.writeFileSync(path.join(lab, "sheets", "pg-deck-london.json"), JSON.stringify({ name: "pg-deck-london", setup: "london", setupName: "London Sweep", made: "t", examples: [Object.assign({ id: "d1" }, day)] }));
  }
}
const open = (page, sheet, at, coin = "ALGO") => page.goto(`/chart/${coin}/5m?at=${iso(at)}&from=${iso(ASIA - 2 * H)}&cut=${iso(ASIA + 22 * H - MIN)}&lab=${sheet}&n=1`);
const ready = (page) => page.waitForFunction(() => typeof ChartView !== "undefined" && ChartView.chart && ChartView.chart.replay.on && document.getElementById("cvPanelPlay"));
// what the trader can read on a deck day: the panel, the chart's legend and title, the replay's clock and the tab's title
const seen = (page) => page.evaluate(() => [document.title, "cvPanelPlay", "cvLegend", "rpTime", "cvChart"].map((id, i) => (i ? (document.getElementById(id) || {}).innerText || "" : id)).join(" | ") + " | " + location.href);
const goTo = async (page, t) => { await page.evaluate((x) => ChartView.chart.replay.startAt(x), t); await expect.poll(() => moment(page)).toBe(t); };

test("off by default: the lab's own panel as it was, no cone", async ({ page, app }) => {
  setUp(app);
  await open(page, "t-pg", TOUCH + H);
  await ready(page);
  await expect(page.locator("#cvPanelLab")).toBeVisible();
  await expect(page.locator("#cvPanelPlay")).toContainText("The playground is off");
  await expect(page.locator("#pgSwitch")).toHaveAttribute("aria-checked", "false");
  expect(await page.evaluate(() => NexusPlayground.page.drawn)).toBe(false);
});

test("on: nothing before the touch, then the history of earlier days only, and the cone moves with the replay", async ({ page, app }) => {
  setUp(app);
  const asked = [];
  page.on("request", (r) => { if (r.url().includes("/api/lab/playground?")) asked.push(new URL(r.url())); });
  await page.addInitScript(() => localStorage.setItem("nexusLabPlayground", "on"));
  await open(page, "t-pg", TOUCH - 30 * MIN);
  await ready(page);
  const panel = page.locator("#cvPanelPlay");
  await expect(page.locator("#cvPanelLab")).toBeHidden();
  await expect(panel).toContainText("No Asia line taken yet");
  expect(await page.evaluate(() => NexusPlayground.page.drawn)).toBe(false);
  expect(asked.length).toBe(0); // no case is asked before the chart shows a touch
  // the touch candle closes at 06:25: from then on it is a London Sweep of the low
  await goTo(page, TOUCH + M5 - MIN);
  await expect(panel).toContainText("London Sweep, the Asia low taken.");
  expect(asked.length).toBe(1);
  expect(asked[0].searchParams.get("before")).toBe(String(ASIA)); // the day's own Asia open: only days before it
  expect(asked[0].searchParams.get("coin")).toBe("ALGO");
  await expect.poll(() => page.evaluate(() => NexusPlayground.page.drawn)).toBe(true);
  // from now: the cone starts at the last closed 5m candle and moves with every step, at once
  await goTo(page, TOUCH + 4 * M5);
  const a = await page.evaluate(() => NexusPlayground.page.cone);
  expect(a.kind).toBe("now");
  expect(a.x0).toBe(TOUCH + 4 * M5);
  await page.locator("#rpStep").click();
  await expect.poll(() => page.evaluate(() => NexusPlayground.page.cone.x0)).toBe(TOUCH + 5 * M5);
  // the switch off takes the cone away and gives the lab's panel back
  await page.locator("#pgSwitch").click();
  await expect(page.locator("#cvPanelLab")).toBeVisible();
  expect(await page.evaluate(() => NexusPlayground.page.drawn)).toBe(false);
  await page.locator("#pgSwitch").click();
  await expect.poll(() => page.evaluate(() => NexusPlayground.page.drawn)).toBe(true);
  // played back before the touch: no cone of a touch the chart no longer shows
  await goTo(page, TOUCH - 10 * MIN);
  await expect(panel).toContainText("No Asia line taken yet");
  expect(await page.evaluate(() => NexusPlayground.page.drawn)).toBe(false);
});

test("a split and a tool read together are a try: named with a reason first, then read", async ({ page, app }) => {
  setUp(app);
  await page.addInitScript(() => localStorage.setItem("nexusLabPlayground", "on"));
  await open(page, "t-pg", TOUCH + 6 * M5 - MIN);
  await ready(page);
  const panel = page.locator("#cvPanelPlay");
  await expect(panel).toContainText("London Sweep, the Asia low taken.");
  // the made up paths sit far from today's price: read by the table only, not by the price near today's
  await panel.locator('[data-pg-near="off"]').click();
  await expect(panel.locator('[data-pg-near="off"]')).toHaveAttribute("aria-pressed", "true");
  await page.locator("#pgSplit").selectOption("bias");
  await expect(page.locator("#pgGroup")).toBeVisible();
  await page.locator("#pgTool").selectOption("choch5:1");
  await expect(page.locator("#pgSplit")).toHaveValue("bias");
  await expect(panel).toContainText("2 conditions together are a try");
  await expect(panel).toContainText("Name the try above to read these.");
  expect(await page.evaluate(() => NexusPlayground.page.drawn)).toBe(false); // no cone of an unnamed try
  await expect.poll(() => page.evaluate(() => NexusPlayground.page.legend)).toBe("No cone: name the try in the panel."); // said where he looks
  await page.locator("#pgMixReason").fill("The bias with a 5m turn back inside.");
  await page.locator("#pgMixName").click();
  await expect(panel).not.toContainText("2 conditions together are a try");
  expect(await page.evaluate(() => NexusPlayground.page.cone.named)).toBe(true);
  await page.locator("#pgTool").selectOption("");
  // ALGO is not one of the 8: its own scope cannot be picked
  await expect(panel.getByRole("button", { name: "ALGO only" })).toBeDisabled();
  // one group of 80 cases on 80 days, under the plan's 100 on 50 days
  await page.locator("#pgGroup").selectOption("against");
  await expect(panel).toContainText("Too few to read");
  // the trade waits for the first blind batch of the setup
  await expect(panel).toContainText("Locked until batch 1 of London Sweep");
});

test("a deck day never names its market, and shows its history only once answered", async ({ page, app }) => {
  setUp(app, { deck: true });
  // the deck's candles: the saved ALGO candles as the server would scale them, the Asia open at 100
  const base = ALGO.m5.find((b) => b.time === ASIA).open;
  await page.route(/\/api\/lab\/deck\/candles\?/, async (route) => {
    const u = new URL(route.request().url()), tf = u.searchParams.get("tf"), key = { "5m": "m5", "15m": "m15", "1h": "h1", "4h": "h4", "1d": "d" }[tf];
    const from = Number(u.searchParams.get("from")), to = Number(u.searchParams.get("to"));
    const k = 100 / base, list = key ? ALGO[key].filter((b) => b.time >= from && b.time <= to) : [];
    await route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ candles: list.map((b) => [b.time, +(b.open * k).toFixed(3), +(b.high * k).toFixed(3), +(b.low * k).toFixed(3), +(b.close * k).toFixed(3), 0]) }) });
  });
  await page.addInitScript(() => localStorage.setItem("nexusLabPlayground", "on"));
  await open(page, "pg-deck-london", TOUCH + 3 * M5, "DECK");
  await ready(page);
  const panel = page.locator("#cvPanelPlay");
  await expect(panel).toContainText("The Asia low is taken. What do your tools say?");
  expect(await page.evaluate(() => NexusPlayground.page.drawn)).toBe(false);
  expect(await seen(page)).not.toContain("ALGO");
  await expect(page.locator("#rpTime")).not.toContainText("2026"); // weekday and clock only
  const asked = await page.evaluate(() => fetch("/api/lab/playground?setup=london&deck=pg-deck-london&n=1").then((r) => r.status));
  expect(asked).toBe(403);
  await page.locator("#pgRbias").selectOption("with");
  await page.locator("#pgWhy").fill("The low taken into the morning.");
  await page.locator("#pgSave").click();
  await expect(panel).toContainText("Saved: Back inside (reversal).");
  await expect(panel).toContainText("Your trade ended at the target, 1.50R");
  await expect(panel.locator("tr.pg-same")).toHaveCount(1); // he read the bias as the lab did
  await expect.poll(() => page.evaluate(() => NexusPlayground.page.drawn)).toBe(true);
  expect(await seen(page)).not.toContain("ALGO");
  const saved = JSON.parse(fs.readFileSync(path.join(app.dir, "lab", "answers", "pg-deck-london.json"), "utf8"));
  expect(saved.answers.d1).toMatchObject({ answer: "trade", reading: { bias: "with" }, why: "The low taken into the morning." });
});

test("a cell of the Nexus table keeps only the cases that read the same, and two cells are a try", async ({ page, app }) => {
  setUp(app);
  await page.addInitScript(() => localStorage.setItem("nexusLabPlayground", "on"));
  await open(page, "t-pg", TOUCH + 6 * M5 - MIN);
  await ready(page);
  const panel = page.locator("#cvPanelPlay");
  await expect(panel.locator(".pg-nx")).toBeVisible();
  await expect.poll(() => page.evaluate(() => NexusPlayground.page.drawn)).toBe(true);
  const all = await page.evaluate(() => NexusPlayground.page.cone.like);
  const cell = panel.locator('[data-pg-cell="4h.swing"]');
  const flat = /flat/.test(await cell.getAttribute("aria-label"));
  await cell.focus();
  await page.keyboard.press("Enter");
  await expect(cell).toHaveAttribute("aria-pressed", "true");
  expect(await page.evaluate(() => document.activeElement.id)).toBe("pgc-4h-swing"); // the keyboard stays on the cell
  const some = await page.evaluate(() => NexusPlayground.page.cone.like);
  if (flat) expect(some).toBe(0); // no case of these was flat on the 4H swing
  else { expect(some).toBeGreaterThan(0); expect(some).toBeLessThan(all); }
  await expect(panel).toContainText(`${some} cases like this.`);
  // a second cell, one that reads with the touch today as every made up case does: a try, nothing read until it is named
  const second = await page.evaluate(() => [...document.querySelectorAll("[data-pg-cell]")].map((b) => [b.dataset.pgCell, b.getAttribute("aria-label")]).find(([id, l]) => id !== "4h.swing" && / with the touch/.test(l))[0]);
  await panel.locator(`[data-pg-cell="${second}"]`).click();
  await expect(panel).toContainText("2 conditions together are a try");
  expect(await page.evaluate(() => NexusPlayground.page.drawn)).toBe(false);
  // his reason stays while the replay moves and the panel is painted again
  await page.locator("#pgMixReason").fill("The 4H swing against, the 1H turning");
  const line = () => page.evaluate(() => document.getElementById("pgNowLine").textContent);
  await page.locator("#pgMixReason").blur(); // he clicks away: the panel may be painted again
  const before = await line();
  await goTo(page, TOUCH + 8 * M5);
  await expect.poll(line).not.toBe(before);
  await expect(page.locator("#pgMixReason")).toHaveValue("The 4H swing against, the 1H turning");
  // cleared: every case again
  await panel.getByRole("button", { name: "Clear the cells" }).click();
  await expect.poll(() => page.evaluate(() => NexusPlayground.page.cone.like)).toBe(all);
  expect(await page.evaluate(() => NexusPlayground.page.cells)).toEqual([]);
});

test("an address edited to another market reads nothing: the playground needs the sheet's own day on the chart", async ({ page, app }) => {
  setUp(app);
  const asked = [];
  page.on("request", (r) => { if (r.url().includes("/api/lab/playground?")) asked.push(r.url()); });
  await page.addInitScript(() => localStorage.setItem("nexusLabPlayground", "on"));
  await open(page, "t-pg", TOUCH + 6 * M5 - MIN, "BTC");
  await page.waitForFunction(() => document.getElementById("cvPanelPlay"));
  await expect(page.locator("#cvPanelPlay")).toContainText("This chart is not day 1 of the sheet.");
  await page.waitForTimeout(500);
  expect(asked).toEqual([]);
  expect(await page.evaluate(() => NexusPlayground.page.drawn)).toBe(false);
});

test("a mix too small to read cannot be named: it would spend a try for nothing", async ({ page, app }) => {
  setUp(app);
  await page.addInitScript(() => localStorage.setItem("nexusLabPlayground", "on"));
  await open(page, "t-pg", TOUCH + 6 * M5 - MIN);
  await ready(page);
  const panel = page.locator("#cvPanelPlay");
  await expect(panel.locator(".pg-nx")).toBeVisible();
  await panel.locator('[data-pg-near="off"]').click();
  // the bias against the touch: 80 cases, under the plan's 100, with a cell
  await page.locator("#pgSplit").selectOption("bias");
  await page.locator("#pgGroup").selectOption("against");
  await panel.locator('[data-pg-cell="4h.ema"]').click();
  await expect(panel).toContainText("Naming it would spend a try for nothing.");
  await expect(panel.locator("#pgMixName")).toHaveCount(0);
  await expect(panel.locator("#pgMixReason")).toHaveCount(0);
  await expect.poll(() => page.evaluate(() => NexusPlayground.page.legend)).toMatch(/^No cone: \d+\scases?\. It needs 100 on 50\sdays\.$/);
});
