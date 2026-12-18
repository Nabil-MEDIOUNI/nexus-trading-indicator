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
  // played backward over the quiet slots (2026-12-14): every step the last candle on its slot, the view only goes back
  // frame by frame, and the chart as a replay started there draws it
  const rewind = await page.evaluate(async () => {
    const C = ChartView.chart, ts = C.chart.timeScale(), seen = [], gaps = []; let on = true;
    const frame = () => { seen.push(ts.getVisibleLogicalRange().from); if (on) requestAnimationFrame(frame); };
    requestAnimationFrame(frame);
    for (let i = 0; i < 30; i++) {
      C.replay.stepBack(); await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
      const b = C.state.bars, last = b[b.length - 1]; gaps.push(Math.abs(ts.timeToCoordinate(Math.floor(last.time / 1000)) - C.xOf(last.time)));
    }
    on = false;
    return { on: seen.filter((v, i) => i && v > seen[i - 1] + 0.01).length, gap: Math.max(...gaps), moment: C.replay.state().moment, items: JSON.stringify(C.layer.items) };
  });
  expect(rewind.on).toBe(0);
  expect(rewind.gap).toBeLessThan(1);
  await page.evaluate((m) => ChartView.chart.replay.startAt(m), rewind.moment);
  await page.waitForFunction((m) => ChartView.chart.replay.state().moment === m, rewind.moment);
  expect(await page.evaluate(() => JSON.stringify(ChartView.chart.layer.items))).toBe(rewind.items);
});

// LAB.md Step 5, blind batch 1: the panel asks for his trade on a day, as live. It keeps the moment he answered and the
// furthest he had played, so the lab knows whether he said why before the result, and the day's drawings, which stay with
// the lab and never reach the coin's saved drawings.
test("a blind batch saves his trade with its moments and drawings, and his chart's drawings are untouched", async ({ page, app }) => {
  const DAY0 = CUT - 4 * 3600000, END = CUT + 3 * 3600000 - 60000;
  const day = (n) => ({ id: `london-b1-${n}`, n, setup: "london", setupName: "London Sweep", coin: "ALGO", date: "2026-09-19", tick: 0.0001, dayStart: DAY0, dayEnd: END + 60000, asiaFrom: DAY0 + 3600000, asiaFromBerlin: "02:00", touchAt: CUT, side: "low" });
  fs.mkdirSync(path.join(app.dir, "lab", "sheets"), { recursive: true });
  fs.writeFileSync(path.join(app.dir, "lab", "sheets", "5.1-batch1-t.json"), JSON.stringify({ examples: [day(1), day(2)] }));
  const posted = [];
  page.on("request", (r) => { if (r.method() !== "GET" && /\/api\/drawings/.test(r.url())) posted.push(r.url()); });
  // the day's end is a line, the replay plays past it (the e2e history ends an hour later: the cut stays inside it)
  await page.goto(`/chart/ALGO/5m?at=${iso(DAY0 + 3600000)}&from=${iso(DAY0)}&cut=${iso(END + 50 * 60000)}&end=${iso(END)}&lab=5.1-batch1-t&n=1`);
  const panel = page.locator("#cvPanelLab");
  await expect(panel.locator("h3").first()).toHaveText("Your trade on this day");
  await expect(panel.locator(".lab-kind")).toHaveText("London Sweep day");
  await expect(panel).toContainText("The replay opens at the Asia open, 02:00, and the day ends at 23:59, Berlin time, the dashed line.");
  await expect(panel).toContainText("Past 23:59 it plays on for up to a week, for a trade that runs longer.");
  await expect(panel).not.toContainText("0.0968"); // blind: never the line, the side or the time of the touch
  await page.waitForFunction(() => typeof ChartView !== "undefined" && ChartView.chart && ChartView.chart.replay.on);
  await expect(page.locator("#labSave")).toBeDisabled();
  // played on two steps, then back one: the furthest moment is kept
  await page.locator("#rpStep").click();
  await page.locator("#rpStep").click();
  await page.locator("#rpBack").click();
  await expect(page.locator("#labPlayed")).toHaveText(/^Played to \d\d:\d\d\.$/);
  // a trade needs its drawing first
  await panel.getByRole("button", { name: "Trade", exact: true }).click();
  await expect(page.locator("#labTrade")).toHaveText("Draw it on the chart with the Long or the Short tool first.");
  await expect(page.locator("#labSave")).toBeDisabled();
  // a level drawn with the real tool stays with the lab's day
  await page.locator('#dtBar [data-tool="horzray"]').click();
  const box = await page.locator("#cvChart").boundingBox();
  await page.mouse.click(box.x + box.width * 0.6, box.y + box.height * 0.4);
  await expect.poll(() => page.evaluate((k) => (JSON.parse(localStorage.getItem(k) || "[]")).length, `nexusLab:5.1-batch1-t:1:ALGO@${iso(DAY0)}:drawings`)).toBe(1);
  // his long, as the position tool saves it
  const t0 = DAY0 + 2 * 3600000;
  await page.evaluate((t) => { const l = NexusLab.memory.load().concat([{ id: "p1", tool: "long", points: [{ t, p: 0.1 }, { t, p: 0.098 }, { t, p: 0.105 }, { t: t + 3600000, p: 0.1 }], style: {} }]); ChartView.tools.setList(l); NexusLab.memory.onChange(l); }, t0);
  await expect(page.locator("#labTrade")).toHaveText(/^Long at 0\.1000, stop 0\.0980, target 0\.1050, 2\.5R, from \d\d:\d\d\.$/);
  await page.locator("#labWhy").fill("London took the low, 5m CHoCH up, stop under the sweep");
  const st = await page.evaluate(() => ChartView.chart.replay.state().moment);
  await page.locator("#labSave").click();
  await expect(page.locator("#labSaid")).toContainText("Play on to 23:59, the dashed line, to see how it went, and past it if the trade runs longer.");
  await expect(page.locator("#labNext")).toBeVisible();
  const a = JSON.parse(fs.readFileSync(path.join(app.dir, "lab", "answers", "5.1-batch1-t.json"), "utf8")).answers["london-b1-1"];
  expect(a).toMatchObject({ answer: "trade", why: "London took the low, 5m CHoCH up, stop under the sweep", trade: { side: "long", entry: 0.1, stop: 0.098, target: 0.105, time: t0 }, moment: st, seen: DAY0 + 3600000 + 2 * M5 });
  expect(a.drawings.map((d) => d.tool)).toEqual(["horzray", "long"]);
  expect(posted).toEqual([]);
  // the line at the day's end, on the chart's own drawings, and the view opened on the day, not on the week after it
  const line = await page.evaluate(() => ChartView.chart.layer.items.find((x) => x.type === "vline"));
  expect(line).toMatchObject({ t: END + 60000, text: "End of the day, 23:59" });
  // played on past the day's end to the cut, the answer kept as it was
  await page.evaluate((m) => ChartView.chart.replay.startAt(m), END - 10 * 60000);
  for (let k = 0; k < 6; k++) await page.locator("#rpStep").click();
  await expect.poll(() => moment(page)).toBeGreaterThan(END + 60000);
  await expect(page.locator("#labPlayed")).toHaveText(/^Played past the day, to \w{3}\s\d+\s\w{3,4}\s\d\d:\d\d\.$/);
  expect(await page.evaluate(() => ChartView.chart.layer.items.filter((x) => x.type === "vline").length)).toBe(1);
  const kept = JSON.parse(fs.readFileSync(path.join(app.dir, "lab", "answers", "5.1-batch1-t.json"), "utf8")).answers["london-b1-1"];
  expect(kept.moment).toBe(st);
  // the next day opens with its own empty drawings, its address with the day's end and a cut a week after it
  await page.locator("#labNext").click();
  await expect(page).toHaveURL(/lab=5\.1-batch1-t&n=2/);
  expect(page.url()).toContain(`&end=${iso(END)}`);
  expect(page.url()).toContain(`cut=${iso(END + 7 * 86400000)}`);
  await page.waitForFunction(() => typeof ChartView !== "undefined" && ChartView.tools);
  expect(await page.evaluate(() => ChartView.tools.list.length)).toBe(0);
});

// 2026-12-14, a screenshot at 1024 px: the lab's panel, which has no way to fold, lay over the chart's right side (the price
// scale, the latest candles, the replay's clock). From 768 to 1279 px it stands beside the chart
test("on a tablet the lab's panel stands beside the chart, never over it", async ({ page }) => {
  await page.setViewportSize({ width: 1024, height: 800 });
  await page.goto(`/chart/ALGO/5m?at=${iso(CUT - 3 * 3600000)}&from=${iso(CUT - 4 * 3600000)}&cut=${iso(CUT + 3 * 3600000 - 60000)}&lab=t-none&n=1`);
  await page.waitForFunction(() => typeof ChartView !== "undefined" && ChartView.chart && ChartView.chart.replay.on);
  const r = await page.evaluate(() => Object.fromEntries(["cvWrap", "cvSide", "rpTime", "rpRewind", "rpStep"].map((id) => { const b = document.getElementById(id).getBoundingClientRect(); return [id, { left: b.left, right: b.right }]; })));
  expect(r.cvSide.left).toBeGreaterThanOrEqual(r.cvWrap.right);
  for (const id of ["rpTime", "rpRewind", "rpStep"]) expect(r[id].right, id).toBeLessThanOrEqual(r.cvWrap.right);
});

// 2026-12-14, the trader: "i still can't go beyond 23:59", on a batch day opened at its address of before (cut at 23:59, no
// day's end). It opens again at its address of now, on his timeframe and moment, and plays past 23:59
test("a batch day at its address of before opens at its address of now, and plays past the day's end", async ({ page, app }) => {
  const DAY0 = CUT - 4 * 3600000, END = CUT + 3 * 3600000 - 60000;
  const day = { id: "london-b1-1", n: 1, setup: "london", setupName: "London Sweep", coin: "ALGO", date: "2026-09-19", tick: 0.0001, dayStart: DAY0, dayEnd: END + 60000, asiaFrom: DAY0 + 3600000, asiaFromBerlin: "02:00", touchAt: CUT, side: "low" };
  fs.mkdirSync(path.join(app.dir, "lab", "sheets"), { recursive: true });
  fs.writeFileSync(path.join(app.dir, "lab", "sheets", "5.1-batch1-t.json"), JSON.stringify({ examples: [day] }));
  await page.goto(`/chart/ALGO/15m?from=${iso(DAY0)}&cut=${iso(END)}&lab=5.1-batch1-t&n=1&at=${iso(END)}`);
  await expect(page).toHaveURL(new RegExp(`/chart/ALGO/15m\\?.*end=${iso(END)}`));
  const u = new URL(page.url());
  expect(u.searchParams.get("at")).toBe(iso(END));
  expect(Date.parse(u.searchParams.get("cut"))).toBe(END + 7 * 86400000);
  await page.waitForFunction(() => typeof ChartView !== "undefined" && ChartView.chart && ChartView.chart.replay.on);
  await expect.poll(() => moment(page)).toBe(END);
  for (let k = 0; k < 3; k++) await page.locator("#rpStep").click();
  await expect.poll(() => moment(page)).toBeGreaterThan(END + 60000);
  // Start over: the day's Asia open, though the address opened at 23:59
  await page.locator("#rpRestart").click();
  await expect.poll(() => moment(page)).toBe(DAY0 + 3600000);
});

// 2026-12-18: batch 1 was dealt again under the same name. Its new day 3 showed the old day 3's "played to 25 Sep 2018",
// kept in the browser under the sheet and the day's number alone, and could have shown its drawings. What a day keeps is
// now under the day itself. A value kept before under the number alone is taken over only when it lies inside this day
test("a sheet dealt again never hands one day's played moment or drawings to another day of the same number", async ({ page, app }) => {
  const DAY0 = CUT - 4 * 3600000, END = CUT + 3 * 3600000 - 60000;
  const day = (n) => ({ id: `london-b1-${n}`, n, setup: "london", setupName: "London Sweep", coin: "ALGO", date: "2026-09-19", tick: 0.0001, dayStart: DAY0, dayEnd: END + 60000, asiaFrom: DAY0 + 3600000, asiaFromBerlin: "02:00", touchAt: CUT, side: "low" });
  fs.mkdirSync(path.join(app.dir, "lab", "sheets"), { recursive: true });
  fs.writeFileSync(path.join(app.dir, "lab", "sheets", "5.1-batch1-t.json"), JSON.stringify({ examples: [day(1), day(2)] }));
  const far = Date.UTC(2018, 8, 25, 17, 40), inside = DAY0 + 2 * 3600000;
  const url = (n) => `/chart/ALGO/5m?at=${iso(DAY0 + 3600000)}&from=${iso(DAY0)}&cut=${iso(END + 50 * 60000)}&end=${iso(END)}&lab=5.1-batch1-t&n=${n}`;
  await page.goto("/help");
  await page.evaluate(({ far, inside }) => {
    // day 1: what the old day 1 of the same number kept, another market's day seven years before
    localStorage.setItem("nexusLab:5.1-batch1-t:1:seen", JSON.stringify(far));
    localStorage.setItem("nexusLab:5.1-batch1-t:1:drawings", JSON.stringify([{ id: "old", tool: "horzray", points: [{ t: far, p: 1 }], style: {} }]));
    // day 2: kept before the change, inside its own day: taken over
    localStorage.setItem("nexusLab:5.1-batch1-t:2:seen", JSON.stringify(inside));
    localStorage.setItem("nexusLab:5.1-batch1-t:2:drawings", JSON.stringify([{ id: "mine", tool: "horzray", points: [{ t: inside, p: 0.1 }], style: {} }]));
  }, { far, inside });
  await page.goto(url(1));
  await page.waitForFunction(() => typeof ChartView !== "undefined" && ChartView.tools && ChartView.chart && ChartView.chart.replay.on);
  expect(await page.evaluate(() => ChartView.tools.list.length)).toBe(0);
  await expect(page.locator("#labPlayed")).not.toContainText("Sep");
  await page.locator("#rpStep").click();
  await expect(page.locator("#labPlayed")).toHaveText(/^Played to \d\d:\d\d\.$/);
  await page.goto(url(2));
  await page.waitForFunction(() => typeof ChartView !== "undefined" && ChartView.tools && ChartView.chart && ChartView.chart.replay.on);
  await expect.poll(() => page.evaluate(() => ChartView.tools.list.map((d) => d.id))).toEqual(["mine"]);
});

// 2026-12-18, the trader: "from now on I'll be talking to you here, and you fill the description". Claude writes a day's
// why into a sheet of drafts beside the batch. The panel puts it in an empty box, says who wrote it, and saves nothing
test("a day's why drafted by Claude fills the empty box with a note, and a saved answer keeps its own words", async ({ page, app }) => {
  const DAY0 = CUT - 4 * 3600000, END = CUT + 3 * 3600000 - 60000;
  const day = (n) => ({ id: `london-b1-${n}`, n, setup: "london", setupName: "London Sweep", coin: "ALGO", date: "2026-09-19", tick: 0.0001, dayStart: DAY0, dayEnd: END + 60000, asiaFrom: DAY0 + 3600000, asiaFromBerlin: "02:00", touchAt: CUT, side: "low" });
  const dir = path.join(app.dir, "lab");
  fs.mkdirSync(path.join(dir, "sheets"), { recursive: true });
  fs.mkdirSync(path.join(dir, "answers"), { recursive: true });
  fs.writeFileSync(path.join(dir, "sheets", "5.1-batch1-t.json"), JSON.stringify({ examples: [day(1), day(2)] }));
  fs.writeFileSync(path.join(dir, "sheets", "5.1-batch1-t-drafts.json"), JSON.stringify({ drafts: { "london-b1-1": { answer: "trade", why: "Short. The 5m swing turned down after the London box." }, "london-b1-2": { answer: "trade", why: "A draft for a day already saved" } } }));
  fs.writeFileSync(path.join(dir, "answers", "5.1-batch1-t.json"), JSON.stringify({ sheet: "5.1-batch1-t", answers: { "london-b1-2": { answer: "no trade", why: "His own words", at: Date.now() } } }));
  const url = (n) => `/chart/ALGO/5m?at=${iso(DAY0 + 3600000)}&from=${iso(DAY0)}&cut=${iso(END + 50 * 60000)}&end=${iso(END)}&lab=5.1-batch1-t&n=${n}`;
  await page.goto(url(1));
  await expect(page.locator("#labWhy")).toHaveValue("Short. The 5m swing turned down after the London box.");
  await expect(page.locator("#labDraft")).toHaveText("Written by Claude from what you told it. Read it, change anything, then save.");
  await expect(page.locator('[data-lab-answer="trade"]')).toHaveAttribute("aria-pressed", "true");
  await expect(page.locator("#labSave")).toBeDisabled(); // a trade still needs its drawing: nothing is saved for him
  expect(fs.existsSync(path.join(dir, "answers", "5.1-batch1-t.json")) && JSON.parse(fs.readFileSync(path.join(dir, "answers", "5.1-batch1-t.json"), "utf8")).answers["london-b1-1"]).toBeFalsy();
  await page.goto(url(2));
  await expect(page.locator("#labWhy")).toHaveValue("His own words");
  await expect(page.locator("#labDraft")).toHaveCount(0);
});

// 2026-12-18, the trader: "can't you just fill in, click trade, save my answer from code". A draft marked to be saved is
// saved once by the open day itself, with the day's own drawing, as his Save would. A draft written while the day is open
// reaches its box within seconds
test("a draft marked to be saved is saved with the day's drawing, and a draft written while the day is open reaches it", async ({ page, app }) => {
  const DAY0 = CUT - 4 * 3600000, END = CUT + 3 * 3600000 - 60000;
  const day = (n) => ({ id: `london-b1-${n}`, n, setup: "london", setupName: "London Sweep", coin: "ALGO", date: "2026-09-19", tick: 0.0001, dayStart: DAY0, dayEnd: END + 60000, asiaFrom: DAY0 + 3600000, asiaFromBerlin: "02:00", touchAt: CUT, side: "low" });
  const dir = path.join(app.dir, "lab"), drafts = path.join(dir, "sheets", "5.1-batch1-t-drafts.json"), saved = path.join(dir, "answers", "5.1-batch1-t.json");
  fs.mkdirSync(path.join(dir, "sheets"), { recursive: true });
  fs.writeFileSync(path.join(dir, "sheets", "5.1-batch1-t.json"), JSON.stringify({ examples: [day(1), day(2)] }));
  const url = (n) => `/chart/ALGO/5m?at=${iso(DAY0 + 3600000)}&from=${iso(DAY0)}&cut=${iso(END + 50 * 60000)}&end=${iso(END)}&lab=5.1-batch1-t&n=${n}`;
  const t0 = DAY0 + 2 * 3600000;
  await page.goto("/help");
  await page.evaluate(({ k, t }) => localStorage.setItem(k, JSON.stringify([{ id: "p1", tool: "short", points: [{ t, p: 0.1 }, { t, p: 0.102 }, { t, p: 0.096 }, { t: t + 3600000, p: 0.1 }], style: {} }])), { k: `nexusLab:5.1-batch1-t:1:ALGO@${iso(DAY0)}:drawings`, t: t0 });
  // the day is open with its drawing, no draft yet: nothing is saved
  await page.goto(url(1));
  await page.waitForFunction(() => typeof ChartView !== "undefined" && ChartView.chart && ChartView.chart.replay.on);
  await expect(page.locator("#labWhy")).toHaveValue("");
  // the draft is written while the day is open
  fs.writeFileSync(drafts, JSON.stringify({ drafts: { "london-b1-1": { answer: "trade", why: "Short after the 5m swing turned down.", save: true } } }));
  await expect.poll(() => fs.existsSync(saved) && JSON.parse(fs.readFileSync(saved, "utf8")).answers["london-b1-1"], { timeout: 15000 }).toBeTruthy();
  const a = JSON.parse(fs.readFileSync(saved, "utf8")).answers["london-b1-1"];
  expect(a).toMatchObject({ answer: "trade", why: "Short after the 5m swing turned down.", trade: { side: "short", entry: 0.1, stop: 0.102, target: 0.096, time: t0 } });
  await expect(page.locator("#labSaid")).toContainText("Saved at");
  expect(a.moment).toBe(a.seen); // told after he played: the moment is how far he had played, not where the replay stood
  // a trade drafted for a day with no drawing waits: nothing is saved without it
  fs.writeFileSync(drafts, JSON.stringify({ drafts: { "london-b1-2": { answer: "trade", why: "A trade with no drawing yet.", save: true } } }));
  await page.goto(url(2));
  await expect(page.locator("#labWhy")).toHaveValue("A trade with no drawing yet.");
  await page.waitForTimeout(1500);
  expect(JSON.parse(fs.readFileSync(saved, "utf8")).answers["london-b1-2"]).toBeUndefined();
});

// day 5: he drew the trade he would have taken, then a second one after the result. A draft names the first
test("a draft that names the first position saves that one, not the one drawn after it", async ({ page, app }) => {
  const DAY0 = CUT - 4 * 3600000, END = CUT + 3 * 3600000 - 60000;
  const day = { id: "london-b1-1", n: 1, setup: "london", setupName: "London Sweep", coin: "ALGO", date: "2026-09-19", tick: 0.0001, dayStart: DAY0, dayEnd: END + 60000, asiaFrom: DAY0 + 3600000, asiaFromBerlin: "02:00", touchAt: CUT, side: "low" };
  const dir = path.join(app.dir, "lab"), saved = path.join(dir, "answers", "5.1-batch1-t.json");
  fs.mkdirSync(path.join(dir, "sheets"), { recursive: true });
  fs.writeFileSync(path.join(dir, "sheets", "5.1-batch1-t.json"), JSON.stringify({ examples: [day] }));
  fs.writeFileSync(path.join(dir, "sheets", "5.1-batch1-t-drafts.json"), JSON.stringify({ drafts: { "london-b1-1": { answer: "trade", why: "Long, the first position.", save: true, position: "first" } } }));
  const t0 = DAY0 + 2 * 3600000, pos = (id, stop, target, t) => ({ id, tool: "long", points: [{ t, p: 0.1 }, { t, p: stop }, { t, p: target }, { t: t + 3600000, p: 0.1 }], style: {} });
  await page.goto("/help");
  await page.evaluate(({ k, l }) => localStorage.setItem(k, JSON.stringify(l)), { k: `nexusLab:5.1-batch1-t:1:ALGO@${iso(DAY0)}:drawings`, l: [pos("first", 0.095, 0.11, t0), pos("second", 0.099, 0.102, t0 + 600000)] });
  await page.goto(`/chart/ALGO/5m?at=${iso(DAY0 + 3600000)}&from=${iso(DAY0)}&cut=${iso(END + 50 * 60000)}&end=${iso(END)}&lab=5.1-batch1-t&n=1`);
  await expect.poll(() => fs.existsSync(saved) && JSON.parse(fs.readFileSync(saved, "utf8")).answers["london-b1-1"], { timeout: 15000 }).toBeTruthy();
  const a = JSON.parse(fs.readFileSync(saved, "utf8")).answers["london-b1-1"];
  expect(a.trade).toMatchObject({ stop: 0.095, target: 0.11, time: t0 });
  expect(a.drawings.map((d) => d.id)).toEqual(["first", "second"]);
});
