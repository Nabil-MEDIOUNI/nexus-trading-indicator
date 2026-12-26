// The day playground (web/day-playground.js, server/day_playground.py, the trader, 21 Dec 2026): Trials opens a random day of
// his markets with the chart alone on the screen. No side panel: every control is in the chart's replay bar (Start over at
// 01:00, Previous, Next and Random day, Leave). Every day is blind: no market and no date on it (23 Dec 2026). The skill's drawings
// (tools/playground.py) show only once the replay reaches their moment. The dealing, the marks, where he is and the drawings'
// store are in tests/test_day_playground.py. Run one file at a time: PW_CHANNEL=chrome npx playwright test cockpit/e2e/day-playground.spec.js
const { test, expect, seedBlind, blindUrl, BLIND_ID, ALGO } = require("./fixtures");
const fs = require("fs"), path = require("path");

test.use({ system: false });
const BERLIN0 = Date.parse("2024-03-04T23:00Z");
const DAY = blindUrl(60); // 5 Mar 2024, 01:00 Berlin in winter
const NINE = Date.parse("2024-03-05T08:00Z"); // 09:00 Berlin
// The test desk has no history: the saved ALGO candles of 18 Sep 2026 stand in for BTC on 5 Mar 2024, moved by whole days
const SHIFT = Date.parse("2024-03-05T00:00Z") - Date.parse("2026-09-18T00:00Z");
const TF_KEY = { "5m": "m5", "15m": "m15", "1h": "h1", "4h": "h4", "1d": "d" }, TF_MS = { m5: 300000, m15: 900000, h1: 3600000, h4: 14400000, d: 86400000 };
const feed = (pg) => pg.route(/\/api\/playground\/candles\?/, async (route) => {
    const u = new URL(route.request().url()), tf = u.searchParams.get("tf"), key = TF_KEY[tf];
    const from = Number(u.searchParams.get("from")), to = Number(u.searchParams.get("to"));
    const candles = key ? ALGO[key].map((b) => ({ ...b, time: b.time + SHIFT })).filter((b) => b.time >= from && b.time + TF_MS[key] <= to).map((b) => [b.time, b.open, b.high, b.low, b.close, b.volume || 0]) : [];
    return route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ candles, forming: null, holes: [], complete: true, gone: false, missing: false, closedOnly: true }) });
  });
test.beforeEach(async ({ page, app }) => { seedBlind(app); await feed(page); });

// the desk deals from its history, which a test desk has not: where /play leads is held by test_day_playground.py
test("Trials opens a random day, the chart alone, and nothing on it says a market or a date", async ({ page, app }) => {
  await page.goto(app.url + "/trials");
  await expect(page.locator("#trPlay")).toHaveAttribute("href", "/play");
  await page.goto(app.url + DAY);
  await expect(page.locator("#rail")).toBeHidden();
  await expect(page.locator(".topbar")).toBeHidden();
  await expect(page.locator("#cvSide")).toBeHidden();
  await expect(page.locator("#rpTime")).toHaveText("Tue 01:00");
  await expect(page.locator("#playDate")).toHaveCount(0); // no way to show a date
});

// everything he and Claude can see or read off the page: words, tips, names for a screen reader, the title, the address, what
// the browser keeps, what the page asks the desk, its menus, its messages, its links and its picture
test("no market and no date in any word, menu, message, link, picture, request or store of a blind day", async ({ page, app, context }) => {
  await context.grantPermissions(["clipboard-read", "clipboard-write"], { origin: new URL(app.url).origin });
  const asked = [], heard = [];
  page.on("request", (r) => { if (r.url().startsWith(app.url)) asked.push(r.url().slice(app.url.length) + " " + (r.postData() || "").replace(/"png":"[^"]*"/, "")); });
  page.on("console", (m) => heard.push(m.text()));
  await page.goto(app.url + DAY);
  await expect(page.locator("#rpTime")).toHaveText("Tue 01:00");
  await page.waitForFunction(() => NexusPlay.loaded && ChartView.chart.bars.length > 5);
  const NAME = /\b(BTC|ETH|SOL|XRP|DOGE|ADA|LTC|ALGO|Bitcoin|Ether\w*|BLIND)(USD)?\b/, DATE = /\b(19|20)\d\d\b|\b\d{1,2} (Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)\b/;
  const seen = async (what) => {
    const words = await page.evaluate(() => {
      const out = [document.title], shown = (e) => e.checkVisibility && e.checkVisibility({ visibilityProperty: true });
      const w = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
      while (w.nextNode()) { const e = w.currentNode.parentElement; if (e && !["SCRIPT", "STYLE", "OPTION"].includes(e.tagName) && shown(e)) out.push(w.currentNode.data); }
      for (const e of document.querySelectorAll("#chartTab [aria-label], #chartTab [title], #chartTab [data-tip]")) if (shown(e)) for (const a of ["aria-label", "title", "data-tip"]) out.push(e.getAttribute(a) || "");
      return out.filter((x) => x.trim()).join(" | ");
    });
    expect(words, what).not.toMatch(NAME); expect(words, what).not.toMatch(DATE);
  };
  await seen("at the start");
  for (const tf of ["1m", "15m", "1h", "4h", "1d", "1w", "5m"]) { await page.locator(`#cvTfs [data-tf="${tf}"]`).click(); await page.waitForTimeout(250); await seen(tf); }
  await expect(page.locator('#cvTfs [data-tf="1M"]')).toBeHidden();
  await page.waitForFunction(() => ChartView.chart.state.ready === "BLIND|5m");
  const box = await page.locator("#cvChart").boundingBox();
  await page.mouse.move(box.x + 300, box.y + 200); await seen("the crosshair");
  await page.locator('#dtBar [data-tool="long"]').click(); await page.mouse.click(box.x + 300, box.y + 200);
  await page.evaluate(() => { const c = ChartView.chart, t = ChartView.tools; t.select(null); return c; });
  for (const [x, y] of [[500, 330], [310, 205]]) { // on the chart, then on the position
    await page.mouse.click(box.x + x, box.y + y, { button: "right" }); await page.waitForTimeout(150); await seen(`the menu at ${x}`);
    expect(await page.locator("body").innerText()).not.toMatch(/Add alert|Price alerts|to Review/);
    await page.keyboard.press("Escape");
  }
  await page.keyboard.press("Alt+a"); await page.waitForTimeout(150); await expect(page.locator("dialog[open]")).toHaveCount(0);
  // the links and the picture
  await page.mouse.click(box.x + 500, box.y + 330, { button: "right" }); await page.getByText("Copy replay link").click(); await seen("the link's message");
  const link = await page.evaluate(() => window.__copiedLink); expect(link).not.toMatch(NAME.source.replace("|BLIND", "")); expect(link.replace(/:\d+\//, "/")).not.toMatch(DATE);
  expect(await page.evaluate(() => ChartView.pictureTitle())).toEqual({ name: "5m", when: "Replay, Tue 01:00 Berlin" });
  const kept = page.waitForResponse(/api\/chart\/shown/); await page.keyboard.press("Alt+s"); await kept; await seen("the picture's message");
  const dir = path.join(app.dir, "playground", "shown"), facts = fs.readFileSync(path.join(dir, fs.readdirSync(dir).find((f) => f.endsWith(".json"))), "utf8");
  expect(JSON.parse(facts)).toMatchObject({ coin: "", dateHidden: true, play: { id: BLIND_ID } }); expect(facts).not.toMatch(/BTC/);
  // Next with no day there: the desk's own words
  await page.route(/\/api\/playground\/day/, (r) => r.continue()); await page.locator("[data-play-go=next]").click(); await expect(page.locator("#playSaid")).toHaveText("No later day of this market can be dealt."); await seen("the message of Next");
  const store = await page.evaluate(() => JSON.stringify({ ...localStorage }) + JSON.stringify({ ...sessionStorage })); expect(store).not.toMatch(/BTC/);
  expect(heard.join("\n")).not.toMatch(NAME); // nor in the browser's console
  expect(asked.filter((u) => /BTC|candles\?coin/.test(u))).toEqual([]);
});

test("Start over is 01:00, Next goes to the next day, and Leave goes back to Trials", async ({ page, app }) => {
  await page.goto(app.url + DAY);
  await expect(page.locator("#rpTime")).toHaveText("Tue 01:00");
  await page.keyboard.press("Shift+ArrowRight");
  await expect(page.locator("#rpTime")).toHaveText("Tue 01:05");
  await page.locator("#rpRestart").click();
  await expect(page.locator("#rpTime")).toHaveText("Tue 01:00");
  const next = blindUrl(60, "5m", { id: seedBlind(app, { id: "bbbbbbbbbb", date: "2024-03-07" }), d: "gyrqc" });
  await page.route(/\/api\/playground\/day\?go=next&id=aaaaaaaaaa/, (r) => r.fulfill({ json: { id: "bbbbbbbbbb", weekday: "Thursday", href: next } }));
  await page.locator("[data-play-go=next]").click();
  await expect(page).toHaveURL(/b=bbbbbbbbbb&d=gyrqc&t=60/); // 7 Mar 2024
  await page.locator("#playLeave").click();
  await expect(page).toHaveURL(/\/trials$/);
});

// found by a fresh agent, 23 Dec 2026: the plus at the price scale opened real price alerts, a real alert named its market, and
// the replay went on to the present, so the way to the last candle was the day's date
test("no alert on a blind day, a real one that fires names nothing, and the replay ends 26 weeks after the day", async ({ page, app }) => {
  await page.goto(app.url + DAY); await page.waitForFunction(() => NexusPlay.loaded && ChartView.chart.bars.length > 5 && ChartView.chart.replay.limit);
  const b = await page.locator("#cvChart").boundingBox(); await page.mouse.move(b.x + 300, b.y + 200); await page.mouse.move(b.x + 320, b.y + 220); await page.waitForTimeout(200);
  await expect(page.locator("#cvPlus")).toBeHidden();
  expect(await page.evaluate(() => ChartView.chart.replay.limit)).toBe(BERLIN0 + 26 * 7 * 86400000);
  const alert = (x) => ({ json: { alerts: [{ id: "a1", coin: "BTC", price: 46291, at: 1, ...x }] } });
  // the desk says one fired: the page reads the alerts again after each look at the live trades
  let fired = {}; await page.route(/\/api\/alerts$/, (r) => (r.request().method() === "GET" ? r.fulfill(alert(fired)) : r.continue()));
  await page.reload(); await page.waitForFunction(() => NexusPlay.loaded && window.NexusAlerts && NexusAlerts.list.length === 1);
  fired = { firedAt: Date.now() }; await page.evaluate(() => { document.dispatchEvent(new Event("visibilitychange")); });
  await expect.poll(() => page.evaluate(() => JSON.stringify(NexusAlerts.inbox)), { timeout: 40000 }).toContain("BTC reached");
  await expect(page.locator("#toast")).not.toContainText("BTC"); expect(await page.evaluate(() => document.title)).not.toContain("BTC");
});

// Claude's command (tools/playground.py go): the page follows it, its timeframe, its moment and the candles in view
test("the page goes where Claude's command says, and a command of before is not followed", async ({ page, app }) => {
  const go = (o) => fs.writeFileSync(path.join(app.dir, "playground", "go.json"), JSON.stringify({ at: Date.now(), id: BLIND_ID, href: DAY, ...o }));
  go({ moment: NINE, tf: "1h", at: Date.now() - 60000 });
  await page.goto(app.url + DAY);
  await page.waitForFunction(() => NexusPlay.loaded); await page.waitForTimeout(1300);
  await expect(page.locator("#rpTime")).toHaveText("Tue 01:00"); // that one was before he opened the day
  await page.evaluate(() => ChartView.chart.chart.priceScale("right").setVisibleRange({ from: 1, to: 2 })); expect(await page.evaluate(() => ChartView.chart.priceAuto())).toBe(false); // he moved the price scale
  go({ moment: NINE, tf: "15m", fit: 40 * 900000 });
  await expect(page.locator("#rpTime")).toHaveText("Tue 09:00", { timeout: 12000 }); // it plays there (24 Dec 2026)
  await page.waitForFunction(() => NexusPlay.still);
  await expect(page.locator('#cvTfs [data-tf="15m"]')).toHaveAttribute("aria-selected", "true");
  await expect.poll(() => page.evaluate(() => { const v = ChartView.chart.viewSpan(), r = ChartView.chart.chart.timeScale().getVisibleLogicalRange(); return v && Math.round(r.to - r.from); })).toBeLessThan(62);
  const part = await page.evaluate(() => { const c = ChartView.chart; return c.xOf(c.bars.at(-1).time) / c.chart.timeScale().width(); });
  expect(part).toBeGreaterThan(0.63); expect(part).toBeLessThan(0.75); // the newest candle where he likes it, empty room beside it (23 Dec 2026)
  await expect.poll(() => page.evaluate(() => ChartView.chart.priceAuto())).toBe(true); // every candle asked is in sight, up and down
  await page.keyboard.press("Shift+ArrowRight"); await expect(page.locator("#rpTime")).toHaveText("Tue 09:15"); // his own hand again
  await page.waitForTimeout(1300); await expect(page.locator("#rpTime")).toHaveText("Tue 09:15");
  // another day: the page opens it at that moment
  seedBlind(app, { id: "bbbbbbbbbb" });
  go({ id: "bbbbbbbbbb", moment: NINE, tf: "1h", href: blindUrl(60, "5m", { id: "bbbbbbbbbb" }) });
  await expect(page).toHaveURL(/\/chart\/BLIND\/1h\?play=1&b=bbbbbbbbbb&d=gypic&t=540/, { timeout: 8000 });
});

// "the chart is lashing and lagging, there's no smooth experience ... as if we are watching a youtube video tutorial" (24 Dec 2026)
const told = (app) => {
  const dir = path.join(app.dir, "playground"); fs.mkdirSync(path.join(dir, "drawings"), { recursive: true });
  return {
    go: (o) => fs.writeFileSync(path.join(dir, "go.json"), JSON.stringify({ at: Date.now(), id: BLIND_ID, href: DAY, ...o })),
    say: (text) => fs.writeFileSync(path.join(dir, "say.json"), JSON.stringify({ at: Date.now(), id: BLIND_ID, text })),
    draw: (drawings) => fs.writeFileSync(path.join(dir, "drawings", `${BLIND_ID}.skill.json`), JSON.stringify({ at: Date.now(), drawings })),
    seen: () => { try { return JSON.parse(fs.readFileSync(path.join(dir, "page.json"), "utf8")); } catch (e) { return {}; } },
  };
};
const opened = async (page, app) => { await page.goto(app.url + DAY); await page.waitForFunction(() => NexusPlay.loaded && ChartView.chart.bars.length > 5); };
// every painted frame: the timeframe, the moment, the candles on the chart, whether the old picture lies over it
const watch = (page) => page.evaluate(() => {
  window.__frames = []; const c = () => ChartView.chart;
  (function look() { __frames.push({ tf: c().state.tf, m: c().moment(), n: c().bars.length, over: !!document.querySelector(".cv-curtain"), at: performance.now() }); requestAnimationFrame(look); })();
});
const box = (id, now, lo, hi, more = {}) => ({ id, tool: "rect", at: now, seen: now, locked: true, template: null, layer: "places", style: { text: `1H ${id}` }, points: [{ t: now - 3600000, p: hi }, { t: now + 3600000, p: lo }], ...more });

test("Claude moves on: every candle between is played, none is jumped, and it never goes back on the way", async ({ page, app }) => {
  const t = told(app); await opened(page, app); await watch(page);
  t.go({ moment: NINE, tf: "5m", fit: 100 * 300000 });
  await expect(page.locator("#rpTime")).toHaveText("Tue 09:00", { timeout: 15000 }); await page.waitForFunction(() => NexusPlay.still);
  const ms = (await page.evaluate(() => __frames.map((f) => f.m))).filter((m, i, l) => !i || m !== l[i - 1]);
  expect(ms.length).toBeGreaterThan(20); for (let i = 1; i < ms.length; i++) expect(ms[i]).toBeGreaterThan(ms[i - 1]);
});

test("another timeframe: the picture of before stays until the new one is whole, never an empty chart", async ({ page, app }) => {
  const t = told(app); await opened(page, app); const now = await page.evaluate(() => ChartView.chart.moment()); await watch(page);
  for (const tf of ["1h", "4h", "15m"]) {
    t.go({ moment: now, tf, fit: 60 * { "1h": 3600000, "4h": 14400000, "15m": 900000 }[tf] });
    await page.waitForFunction((x) => ChartView.chart.state.ready === `BLIND|${x}` && NexusPlay.still && !document.querySelector(".cv-curtain"), tf, { timeout: 8000 });
  }
  const bare = await page.evaluate(() => __frames.filter((f) => f.n < 5 && !f.over).length);
  expect(bare).toBe(0);
});

test("commands one after the other, faster than the page can play: it ends at the newest one, and says it is there", async ({ page, app }) => {
  const t = told(app); await opened(page, app); const from = await page.evaluate(() => ChartView.chart.moment());
  for (const [h, tf] of [[1, "15m"], [2, "1h"], [3, "15m"], [4, "15m"]]) { t.go({ moment: from + h * 3600000, tf }); await page.waitForTimeout(150); }
  t.say("We are at five."); const at = Date.now();
  await expect(page.locator("#rpTime")).toHaveText("Tue 05:00", { timeout: 15000 });
  await expect(page.locator('#cvTfs [data-tf="15m"]')).toHaveAttribute("aria-selected", "true");
  await expect(page.locator(".play-say")).toHaveText("We are at five."); await expect(page.locator(".play-say")).toHaveClass(/\bon\b/);
  await expect.poll(() => t.seen().shown || 0, { timeout: 5000 }).toBeGreaterThan(at - 1000); // the command waits for this
});

test("drawn and taken away again between two looks: the page says at once that it stands, the desk never waits for nothing", async ({ page, app }) => {
  // 26 Dec 2026: nothing was new to show, so the page kept silent and the command waited its whole 30 seconds, three times in ten minutes
  const t = told(app); await opened(page, app); const now = await page.evaluate(() => ChartView.chart.moment()), one = [box("a", now, 99, 101)];
  t.draw(one); let at = Date.now(); await expect.poll(() => t.seen().shown || 0, { timeout: 8000 }).toBeGreaterThan(at - 1000);
  await page.waitForTimeout(1200);
  at = Date.now(); t.draw([]); t.draw(one); await expect.poll(() => t.seen().shown || 0, { timeout: 5000 }).toBeGreaterThanOrEqual(at);
  expect(await page.evaluate(() => NexusPlay.still)).toBe(true);
});

test("no words on the way: the last chart's are gone before this one comes, and a line break stays", async ({ page, app }) => {
  // 25 Dec 2026, chart 23 of the levels: "Over price: PWL" of a daily chart stood under a 5m one until it had arrived
  const t = told(app); await opened(page, app); const words = page.locator(".play-say"); t.say("Over price: PWH.\nUnder price: PWL."); await expect(words).toHaveClass(/\bon\b/, { timeout: 4000 });
  expect(await words.evaluate((e) => { const r = document.createRange(); r.selectNodeContents(e); return new Set([...r.getClientRects()].map((x) => Math.round(x.top))).size; })).toBe(2);
  await page.evaluate(() => { const from = ChartView.chart.moment(); window.__late = 0; window.__moved = 0; const look = () => { if (ChartView.chart.moment() !== from) { __moved++; if (document.querySelector(".play-say.on")) __late++; } requestAnimationFrame(look); }; look(); });
  t.say(""); t.go({ moment: NINE, tf: "5m", fit: 100 * 300000 });
  await expect(page.locator("#rpTime")).toHaveText("Tue 09:00", { timeout: 15000 });
  const { late, moved } = await page.evaluate(() => ({ late: __late, moved: __moved })); expect(moved).toBeGreaterThan(10); expect(late).toBe(0);
});

for (const same of [false, true]) test(`words of ${same ? "the chart before on the same timeframe" : "another timeframe"} are gone on the way, when the new ones are already written`, async ({ page, app }) => {
  // 25 Dec 2026, chart 69 of the levels: the empty words, the way and the new words came within 5 ms, so the page never saw the empty ones
  const t = told(app); await opened(page, app); const words = page.locator(".play-say"); t.say("Over price: P4HL 97.96."); await expect(words).toHaveClass(/\bon\b/, { timeout: 4000 });
  await page.evaluate(() => { const from = ChartView.chart.moment(); window.__late = 0; window.__moved = 0; const look = () => { if (ChartView.chart.moment() !== from) { __moved++; const w = document.querySelector(".play-say.on"); if (w && w.textContent.startsWith("Over price")) __late++; } requestAnimationFrame(look); }; look(); });
  const tf = await page.evaluate(() => ChartView.view.tf), other = same ? tf : tf === "15m" ? "5m" : "15m"; // the same one: two daily charts of one day, 76 and 77 of the levels
  t.go({ moment: NINE, tf: other, fit: 100 * 900000 }); t.say("Chart 69. I look for the nearest level.");
  await expect(words).toHaveText("Chart 69. I look for the nearest level.", { timeout: 15000 });
  const { late, moved } = await page.evaluate(() => ({ late: __late, moved: __moved })); expect(moved).toBeGreaterThan(5); expect(late).toBe(0);
});

test("the words stand under the candles, and go when he moves the replay himself", async ({ page, app }) => {
  const t = told(app); await opened(page, app); await page.waitForTimeout(50);
  t.say("The 4H supply is near."); const words = page.locator(".play-say"); await expect(words).toHaveClass(/\bon\b/, { timeout: 4000 });
  for (const width of [1440, 1024, 390]) {
    await page.setViewportSize({ width, height: 800 }); await page.waitForTimeout(150);
    const [a, b] = await Promise.all([words.boundingBox(), page.locator("#cvChart").boundingBox()]);
    expect(a.x, `at ${width}`).toBeGreaterThanOrEqual(b.x); expect(a.x + a.width, `at ${width}`).toBeLessThanOrEqual(b.x + b.width + 1); expect(a.y + a.height, `at ${width}`).toBeLessThanOrEqual(b.y + b.height + 1);
  }
  await page.setViewportSize({ width: 1440, height: 800 });
  await page.keyboard.press("Shift+ArrowRight"); await expect(words).not.toHaveClass(/\bon\b/);
});

test("his own hand wins: a step of his while Claude's move plays stops it there, and it stays", async ({ page, app }) => {
  const t = told(app); await opened(page, app);
  t.go({ moment: NINE, tf: "5m" }); await page.waitForFunction(() => ChartView.chart.replay.state().playing || !NexusPlay.still, null, { timeout: 4000 }); await page.waitForTimeout(300);
  await page.keyboard.press("Shift+ArrowLeft"); await page.waitForTimeout(400);
  const there = await page.evaluate(() => ChartView.chart.moment()); expect(there).toBeLessThan(NINE);
  await page.waitForTimeout(2500); expect(await page.evaluate(() => ChartView.chart.moment())).toBe(there);
});

test("new drawings come one after the other, and calm motion shows all at once", async ({ page, app }) => {
  const t = told(app); await opened(page, app);
  const at = await page.evaluate(() => { const c = ChartView.chart; return { now: c.moment(), p: c.bars.at(-1).close }; });
  const first = box("skill-one", at.now, at.p * 1.001, at.p * 1.002); t.draw([first]);
  await page.waitForFunction(() => ChartView.tools.list.some((d) => d.id === "skill-one") && !ChartView.tools.showing, null, { timeout: 5000 });
  t.draw([first, box("skill-two", at.now, at.p * 0.998, at.p * 0.999), box("skill-three", at.now, at.p * 0.995, at.p * 0.996)]);
  await page.waitForFunction(() => ChartView.tools.showing, null, { timeout: 5000 });
  await page.waitForFunction(() => !ChartView.tools.showing && ChartView.tools.list.length === 3, null, { timeout: 5000 });
  await page.emulateMedia({ reducedMotion: "reduce" });
  t.draw([first]); await page.waitForFunction(() => ChartView.tools.list.length === 1, null, { timeout: 4000 }); expect(await page.evaluate(() => !!ChartView.tools.showing)).toBe(false);
});

// "have all supply and demand" (23 Dec 2026): the far zones of a map lay out of sight and were brought in by hand
test("a map: the zones and paths near price stand in the view, a far one never presses the candles flat", async ({ page, app }) => {
  await page.goto(app.url + DAY); await page.waitForFunction(() => NexusPlay.loaded && ChartView.chart.bars.length > 5);
  const T0 = NINE - 60 * 900000, END = NINE + 14 * 900000, dir = path.join(app.dir, "playground", "drawings");
  const go = () => fs.writeFileSync(path.join(app.dir, "playground", "go.json"), JSON.stringify({ at: Date.now(), id: BLIND_ID, href: DAY, moment: NINE, tf: "15m", fit: 60 * 900000, zones: true }));
  const draw = (l) => fs.writeFileSync(path.join(dir, `${BLIND_ID}.skill.json`), JSON.stringify({ at: Date.now(), drawings: l })); fs.mkdirSync(dir, { recursive: true });
  const seen = () => page.evaluate(([from, at]) => {
    const c = ChartView.chart, h = c.chart.paneSize().height, w = c.chart.timeScale().width(), b = c.bars.filter((x) => x.time >= from), y = (p) => c.series.priceToCoordinate(p), top = Math.max(...b.map((x) => x.high)), low = Math.min(...b.map((x) => x.low));
    if (c.state.tf !== "15m" || c.moment() !== at) return null;
    return { top, low, part: (y(low) - y(top)) / h, in: ChartView.tools.list.filter((d) => d.points.every((q) => y(q.p) > 0 && y(q.p) < h) && c.xOf(d.points.at(-1).t) < w - 5).map((d) => d.id).sort() };
  }, [T0, NINE]);
  draw([]); go(); await expect.poll(seen, { timeout: 15000 }).not.toBeNull(); // the replay plays the 32 candles there one by one, 4.4 s and more on a busy computer
  const { top, low } = await seen(), r = top - low, box = (id, a, b) => ({ id, tool: "rect", at: NINE, seen: NINE, locked: true, template: null, style: { text: id }, zone: { tf: "4h", side: a > top ? "supply" : "demand" }, points: [{ t: T0, p: b }, { t: END, p: a }] });
  const way = { id: "way", tool: "path", at: NINE, seen: NINE, locked: true, template: null, style: { text: "A. up first" }, way: "A", points: [{ t: NINE, p: low + r / 2 }, { t: END, p: top + r * 0.2 }] };
  draw([box("supply", top + r * 0.2, top + r * 0.25), box("demand", low - r * 0.25, low - r * 0.2), box("far supply", top + r * 9, top + r * 10), way]); go();
  await expect.poll(async () => (await seen()).in, { timeout: 6000 }).toEqual(["demand", "supply", "way"]);
  expect((await seen()).part).toBeGreaterThan(0.44); // the candles keep about half of the height
});

// "readable and clean" (23 Dec 2026): a name lay under the Nexus table, and one of a box half out of the view was not there
test("a box's name stands beside the Nexus table and in the part of the box that is seen, and a place of 1H is not on the 4H", async ({ page, app }) => {
  await page.goto(app.url + DAY); await page.waitForFunction(() => NexusPlay.loaded && ChartView.chart.bars.length > 5 && document.getElementById("cvTable").offsetWidth);
  const at = await page.evaluate(() => { const c = ChartView.chart, t = document.getElementById("cvTable").getBoundingClientRect(), o = document.getElementById("cvChart").getBoundingClientRect(), p = (y) => c.series.coordinateToPrice(y), h = c.chart.paneSize().height; return { t: c.bars.at(-20).time, now: c.moment(), a: p(t.top - o.top + 20), b: p(t.top - o.top + 50), c: p(h - 60), d: p(h + 200), left: t.left - o.left, h }; });
  const box = (id, hi, lo) => ({ id, tool: "rect", at: at.now, seen: at.now, locked: true, template: null, vis: { "4h": false }, style: { text: "1H supply" }, points: [{ t: at.t, p: hi }, { t: at.now + 86400000, p: lo }] });
  const dir = path.join(app.dir, "playground", "drawings"); fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(path.join(dir, `${BLIND_ID}.skill.json`), JSON.stringify({ at: 1, drawings: [box("under", at.a, at.b), box("low", at.c, at.d)] }));
  const spots = () => page.evaluate(() => Object.fromEntries(ChartView.tools.list.filter((d) => ChartView.tools.nameOf(d)).map((d) => [d.id, ChartView.tools.nameOf(d)])));
  await expect.poll(async () => Object.keys(await spots()).sort(), { timeout: 5000 }).toEqual(["low", "under"]);
  const s = await spots(); expect(s.under.x).toBeLessThan(at.left); expect(s.low.y).toBeGreaterThan(at.h - 60); expect(s.low.y).toBeLessThan(at.h);
  expect((await (await page.request.get(`${app.url}/api/playground/drawings?id=${BLIND_ID}`)).json()).skill[0].vis).toEqual({ "4h": false });
});

test("the names of A and B stand beside their last leg, off the target's edge, never on a candle", async ({ page, app }) => {
  await page.goto(app.url + DAY); await page.waitForFunction(() => NexusPlay.loaded && ChartView.chart.bars.length > 5);
  const at = await page.evaluate(() => { const c = ChartView.chart, b = c.bars.slice(-40); return { now: c.moment(), step: b.at(-1).time - b.at(-2).time, price: b.at(-1).close, high: Math.max(...b.map((x) => x.high)), low: Math.min(...b.map((x) => x.low)) }; });
  const way = (name, words, end) => ({ id: `skill-${name}`, tool: "path", at: at.now, seen: at.now, locked: true, template: null, way: name, style: { text: `${name}. ${words}` }, points: [[0, at.price], [8, (at.price + end) / 2], [12, at.price + (end - at.price) / 3], [24, end]].map(([n, p]) => ({ t: at.now + n * at.step, p })) });
  const dir = path.join(app.dir, "playground", "drawings"); fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(path.join(dir, `${BLIND_ID}.skill.json`), JSON.stringify({ at: 1, drawings: [way("A", "the place holds", at.high), way("B", "the place breaks", at.low)] }));
  await expect.poll(() => page.evaluate(() => ChartView.tools.list.filter((d) => d.way).length), { timeout: 5000 }).toBe(2);
  await page.waitForFunction(() => NexusPlay.still && !ChartView.tools.showing); // the last one is drawn to its end
  await page.evaluate(() => { window.__said = []; const f = CanvasRenderingContext2D.prototype.fillText; CanvasRenderingContext2D.prototype.fillText = function (s, x, y) { window.__said.push({ s: String(s), x, y, w: this.measureText(s).width }); return f.call(this, s, x, y); }; });
  const chart = await page.locator("#cvChart").boundingBox(); await page.mouse.move(chart.x + 200, chart.y + 300); await page.mouse.move(chart.x + 240, chart.y + 320); await page.waitForTimeout(200);
  if (process.env.NEXUS_SHOTS) await page.screenshot({ path: `${process.env.NEXUS_SHOTS}/two-ways.png` });
  const seen = await page.evaluate(() => { const c = ChartView.chart, all = window.__said, last = c.xFree(c.bars.at(-1).time, true); return ChartView.tools.list.filter((d) => d.way).map((d) => { const e = d.points.at(-1), n = all.findLast((q) => q.s === d.style.text); return { way: d.way, last, end: { x: c.xOf(e.t), y: c.series.priceToCoordinate(e.p) }, n, marks: all.filter((q) => q.s === "C").slice(-2) }; }); });
  for (const { way: name, last, end, n, marks } of seen) {
    expect(n, name).toBeTruthy(); expect(n.x).toBeGreaterThan(end.x); expect(name === "A" ? n.y - end.y : end.y - n.y).toBeGreaterThan(8);
    expect(marks).toEqual([]); expect(n.x).toBeGreaterThan(last);
  }
});

test("a way that leaves the view keeps its name, at the edge it leaves by", async ({ page, app }) => {
  await page.goto(app.url + DAY); await page.waitForFunction(() => NexusPlay.loaded && ChartView.chart.bars.length > 5);
  const at = await page.evaluate(() => { const c = ChartView.chart, b = c.bars; return { now: c.moment(), step: b.at(-1).time - b.at(-2).time, p: b.at(-1).close }; });
  const way = (name, k) => ({ id: `skill-${name}`, tool: "path", at: at.now, seen: at.now, locked: true, template: null, way: name, style: { text: `${name}. far away` }, points: [[0, 1], [6, 1 + 0.6 * k], [9, 1 + 0.3 * k], [16, 1 + k]].map(([n, f]) => ({ t: at.now + n * at.step, p: at.p * f })) });
  const dir = path.join(app.dir, "playground", "drawings"); fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(path.join(dir, `${BLIND_ID}.skill.json`), JSON.stringify({ at: 1, drawings: [way("A", 0.5), way("B", -0.5)] }));
  await expect.poll(() => page.evaluate(() => ChartView.tools.list.filter((d) => d.way).length), { timeout: 5000 }).toBe(2); await page.waitForFunction(() => NexusPlay.still && !ChartView.tools.showing);
  const spots = () => page.evaluate(() => { const c = ChartView.chart, h = document.getElementById("cvChart").clientHeight; return ChartView.tools.list.filter((d) => d.way).map((d) => ({ n: ChartView.tools.nameOf(d), end: c.series.priceToCoordinate(d.points.at(-1).p), h, last: c.xOf(c.bars.at(-1).time) })); });
  await expect.poll(async () => (await spots()).every((q) => q.n)).toBe(true);
  for (const { n, end, h, last } of await spots()) { expect(end < 0 || end > h - 60).toBe(true); expect(n.y).toBeGreaterThan(0); expect(n.y).toBeLessThan(h); expect(n.x).toBeGreaterThan(last); }
  // out of the view and back in for its step back: the name lies on none of its legs
  const on = await page.evaluate(() => { const c = ChartView.chart, h = document.getElementById("cvChart").clientHeight, p = c.bars.at(-1).close, d = ChartView.tools.list.find((x) => x.way === "A"), px = (y) => c.series.coordinateToPrice(y), q = d.points; q[1].p = px(-60); q[2].p = px(40); q[3].p = px(-h); q[0].p = p; return h; });
  expect(on).toBeGreaterThan(100); const box = await page.locator("#cvChart").boundingBox(); await page.mouse.move(box.x + 220, box.y + 300); await page.mouse.move(box.x + 260, box.y + 320); await page.waitForTimeout(200);
  const hits = await page.evaluate(() => { const c = ChartView.chart, d = ChartView.tools.list.find((x) => x.way === "A"), n = ChartView.tools.nameOf(d), P = d.points.map((p) => ({ x: c.xFree(p.t, true), y: c.series.priceToCoordinate(p.p) })); let k = 0; for (let i = 1; i < P.length; i++) for (let j = 0; j <= 600; j++) { const x = P[i - 1].x + ((P[i].x - P[i - 1].x) * j) / 600, y = P[i - 1].y + ((P[i].y - P[i - 1].y) * j) / 600; if (x > n.x - 2 && x < n.x + n.w + 2 && Math.abs(y - n.y) < 7) k++; } return k; });
  expect(hits).toBe(0);
});

for (const late of [0, 1500]) test(`a page opened again keeps the wide view Claude showed, its ways in it${late ? ", a slow start of the replay too" : ""}`, async ({ page, app }) => {
  // the page's own start of the replay came after the wide view and put the newest candle in the middle (24 Dec 2026)
  if (late) await page.addInitScript((ms) => { let real; Object.defineProperty(window, "NexusChart", { configurable: true, get: () => real, set(v) { const make = v.create; real = { ...v, create: (...a) => { const c = make(...a), was = c.replay.setLimit; c.replay.setLimit = (m) => { window.slowed = true; return Promise.resolve(was.call(c.replay, m)).then(() => new Promise((ok) => setTimeout(ok, ms))); }; return c; } }; } }); }, late);
  const at = Date.now() - 60000, end = NINE; // shown a minute ago, before this page opened
  fs.mkdirSync(path.join(app.dir, "playground", "drawings"), { recursive: true });
  fs.writeFileSync(path.join(app.dir, "playground", "go.json"), JSON.stringify({ at, id: BLIND_ID, href: DAY, moment: end, tf: "15m", fit: 190 * 900000, zones: true }));
  await page.goto(app.url + blindUrl(540).replace("/5m?", "/15m?")); // 09:00
  const off = () => page.evaluate(() => { const c = ChartView.chart; if (!NexusPlay.loaded || !c || c.bars.length < 60 || c.state.full !== c.state.ready) return 999; const r = c.chart.timeScale().getVisibleLogicalRange(), v = c.lastView(190 * 900000, 0.4); return Math.max(Math.abs(r.from - v.from), Math.abs(r.to - v.to)); });
  await expect.poll(off, { timeout: 9000 }).toBeLessThan(2); await page.waitForTimeout(late + 700); if (late) expect(await page.evaluate(() => window.slowed)).toBe(true); expect(await off()).toBeLessThan(2);
});

// 26 Dec 2026: a chart whose candles took longer than 8 seconds kept the narrow view of the close look before it
test("the wide view asked for comes, however late the candles are", async ({ page, app }) => {
  test.setTimeout(60000);
  await page.goto(app.url + DAY); await page.waitForFunction(() => NexusPlay.loaded && ChartView.chart.bars.length > 5 && NexusPlay.still);
  await page.route(/\/api\/playground\/candles/, async (r) => { await new Promise((ok) => setTimeout(ok, 9500)); await r.fallback().catch(() => {}); });
  fs.writeFileSync(path.join(app.dir, "playground", "go.json"), JSON.stringify({ at: Date.now(), id: BLIND_ID, href: DAY, moment: NINE, tf: "15m", fit: 60 * 900000 }));
  const off = () => page.evaluate((at) => { const c = ChartView.chart; if (c.tf !== "15m" || c.moment() !== at || c.state.ready !== "BLIND|15m") return 999; const r = c.chart.timeScale().getVisibleLogicalRange(), v = c.lastView(60 * 900000, 0.4); return Math.max(Math.abs(r.from - v.from), Math.abs(r.to - v.to)); }, NINE);
  await expect.poll(off, { timeout: 40000 }).toBeLessThan(2); await page.waitForTimeout(700); expect(await off()).toBeLessThan(2);
});

// the critic, 26 Dec 2026: the candles did not load, and the words sent with them came after 82 seconds
test("candles that do not load keep no words back", async ({ page, app }) => {
  await page.goto(app.url + DAY); await page.waitForFunction(() => NexusPlay.loaded && ChartView.chart.bars.length > 5 && NexusPlay.still);
  await page.route(/\/api\/playground\/candles/, (r) => r.fulfill({ status: 500, body: "{}" }));
  const at = Date.now(), put = (f, x) => fs.writeFileSync(path.join(app.dir, "playground", f), JSON.stringify(x));
  put("go.json", { at, id: BLIND_ID, href: DAY, moment: NINE, tf: "15m", fit: 60 * 900000 }); put("say.json", { at: at + 1, id: BLIND_ID, text: "The next step." });
  await expect(page.locator(".play-say.on")).toHaveText("The next step.", { timeout: 7000 });
});

// 24 Dec 2026, "the way you draw has to be flawless": a corner of A stood on the name P4HH
test("a level's name steps past a way that crosses it", async ({ page, app }) => {
  await page.goto(app.url + DAY); await page.waitForFunction(() => NexusPlay.loaded && ChartView.chart.bars.length > 5 && ChartView.chart.layer.labelLayout.some((l) => /^P(DH|DL|4HH|4HL|WH|WL)/.test(l.text)));
  const at = await page.evaluate(() => { const c = ChartView.chart, l = c.layer.labelLayout.find((x) => /^P(DH|DL|4HH|4HL|WH|WL)/.test(x.text)), b = c.bars, step = b.at(-1).time - b.at(-2).time, gap = c.xOf(b.at(-1).time) - c.xOf(b.at(-2).time); return { text: l.text, now: c.moment(), step, n: Math.round(((l.left + l.right) / 2 - c.xOf(b.at(-1).time)) / gap), p: c.series.coordinateToPrice((l.top + l.bottom) / 2), last: b.at(-1).close, hi: c.series.coordinateToPrice((l.top + l.bottom) / 2 - 60) }; });
  expect(at.n).toBeGreaterThan(4);
  const dir = path.join(app.dir, "playground", "drawings"); fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(path.join(dir, `${BLIND_ID}.skill.json`), JSON.stringify({ at: 1, drawings: [{ id: "skill-A", tool: "path", at: at.now, seen: at.now, locked: true, template: null, way: "A", style: { text: "A. up" }, points: [{ t: at.now, p: at.last }, { t: at.now + (at.n - 5) * at.step, p: at.hi }, { t: at.now + at.n * at.step, p: at.p }, { t: at.now + (at.n + 5) * at.step, p: at.hi }] }] }));
  await page.waitForFunction(() => NexusPlay.still && !ChartView.tools.showing && ChartView.tools.list.some((d) => d.way && ChartView.tools.nameOf(d)));
  const r = await page.evaluate(async (text) => { const c = ChartView.chart; c.layer.set(c.layer.items || []); await new Promise((ok) => requestAnimationFrame(() => requestAnimationFrame(ok))); const l = c.layer.labelLayout.find((x) => x.text === text), d = ChartView.tools.list.find((x) => x.way), P = d.points.map((p) => ({ x: c.xFree(p.t, true), y: c.series.priceToCoordinate(p.p) })); let on = 0; for (let i = 1; i < P.length; i++) for (let k = 0; k <= 400; k++) { const x = P[i - 1].x + ((P[i].x - P[i - 1].x) * k) / 400, y = P[i - 1].y + ((P[i].y - P[i - 1].y) * k) / 400; if (x > l.left && x < l.right && y > l.top && y < l.bottom) on++; } return on; }, at.text);
  expect(r).toBe(0);
});

test("a way's name pushed back by the Nexus table never lies on its own leg", async ({ page, app }) => {
  await page.goto(app.url + DAY); await page.waitForFunction(() => NexusPlay.loaded && ChartView.chart.bars.length > 5 && document.getElementById("cvTable").offsetWidth > 50);
  // the way leaves the view by the top, a little left of the table
  const at = await page.evaluate(() => { const c = ChartView.chart, b = c.bars, now = c.moment(), step = b.at(-1).time - b.at(-2).time, left = document.getElementById("cvTable").getBoundingClientRect().left - document.getElementById("cvChart").getBoundingClientRect().left; const n = Math.round((left - 60 - c.xOf(b.at(-1).time)) / (c.xOf(b.at(-1).time) - c.xOf(b.at(-2).time))); return { now, step, n, p: b.at(-1).close, top: c.series.coordinateToPrice(0) }; });
  expect(at.n).toBeGreaterThan(4);
  const dir = path.join(app.dir, "playground", "drawings"); fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(path.join(dir, `${BLIND_ID}.skill.json`), JSON.stringify({ at: 1, drawings: [{ id: "skill-A", tool: "path", at: at.now, seen: at.now, locked: true, template: null, way: "A", style: { text: "A. up if it holds, 1H supply" }, points: [{ t: at.now, p: at.p }, { t: at.now + at.n * at.step, p: at.top }, { t: at.now + (at.n + 1) * at.step, p: at.top + (at.top - at.p) }] }] }));
  await page.waitForFunction(() => NexusPlay.still && !ChartView.tools.showing && ChartView.tools.list.some((d) => d.way && ChartView.tools.nameOf(d)));
  const r = await page.evaluate(() => { const c = ChartView.chart, d = ChartView.tools.list.find((x) => x.way), n = ChartView.tools.nameOf(d), t = document.getElementById("cvTable").getBoundingClientRect(), o = document.getElementById("cvChart").getBoundingClientRect(); const P = d.points.map((p) => ({ x: c.xFree(p.t, true), y: c.series.priceToCoordinate(p.p) })); let on = 0; for (let i = 1; i < P.length; i++) for (let k = 0; k <= 400; k++) { const x = P[i - 1].x + ((P[i].x - P[i - 1].x) * k) / 400, y = P[i - 1].y + ((P[i].y - P[i - 1].y) * k) / 400; if (x > n.x - 2 && x < n.x + n.w + 2 && Math.abs(y - n.y) < 7) on++; } return { on, right: n.x + n.w, table: t.left - o.left }; });
  expect(r.on).toBe(0); expect(r.right).toBeLessThan(r.table);
});

test("the page says where he is, and his drawings stay with the day", async ({ page, app }) => {
  await page.goto(app.url + DAY);
  await expect(page.locator("#rpTime")).toHaveText("Tue 01:00");
  await page.keyboard.press("Shift+ArrowRight");
  await expect.poll(async () => (await (await page.request.get(app.url + "/api/playground/where")).json()).moment).toBe(Date.parse("2024-03-05T00:05Z"));
  await expect(page.locator("#playMark")).toHaveCount(0); // no flag: he says "this one" to Claude (21 Dec)
  await page.evaluate(() => ChartView.tools.setList([{ id: "horzray-x", tool: "horzray", points: [{ t: Date.parse("2024-03-05T00:00Z"), p: 100 }], style: {}, template: null }]));
  await page.evaluate(() => NexusPlay.memory.onChange(ChartView.tools.list));
  await expect.poll(async () => (await (await page.request.get(app.url + "/api/playground/drawings?id=" + BLIND_ID)).json()).mine.map((d) => d.id)).toEqual(["horzray-x"]);
});

// a day played and left without a rest was never known: where he is waited for the replay to stop (22 Dec 2026)
test("where he is is said while the day plays, and Leave has its word", async ({ page, app }) => {
  await page.goto(app.url + DAY);
  await expect(page.locator("#rpTime")).toHaveText("Tue 01:00");
  await expect(page.locator("#playLeave")).toHaveText("Leave");
  const where = async () => { const j = await (await page.request.get(app.url + "/api/playground/where")).json(); return (j && j.moment) || 0; };
  await page.locator("#rpPlay").click();
  await expect.poll(where, { timeout: 6000 }).toBeGreaterThan(Date.parse("2024-03-05T00:05Z"));
  await expect(page.locator("#rpPlay")).toHaveAttribute("aria-label", "Pause"); // it still plays
});

test("the skill's drawing shows only once the replay reaches its moment", async ({ page, app }) => {
  const skill = [{ id: "skill-1", tool: "horzray", points: [{ t: NINE, p: 100 }], style: {}, template: null, at: NINE, locked: true }];
  // the skill's file, as tools/playground.py writes it
  const fs = require("fs"), path = require("path");
  const dir = path.join(app.dir, "playground", "drawings");
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(path.join(dir, `${BLIND_ID}.skill.json`), JSON.stringify({ at: Date.now(), drawings: skill }));
  await page.goto(app.url + blindUrl(535));
  await expect(page.locator("#rpTime")).toHaveText("Tue 08:55");
  await page.waitForTimeout(1500);
  expect(await page.evaluate(() => ChartView.tools.list.map((d) => d.id))).toEqual([]);
  await page.keyboard.press("Shift+ArrowRight");
  await expect.poll(() => page.evaluate(() => ChartView.tools.list.map((d) => d.id))).toEqual(["skill-1"]);
  await page.keyboard.press("Shift+ArrowLeft");
  await expect.poll(() => page.evaluate(() => ChartView.tools.list.map((d) => d.id))).toEqual([]);
});

test("the replay has no edge: back before 00:00, forward past 23:59, and no way out of it", async ({ page, app }) => {
  await page.goto(app.url + DAY);
  await expect(page.locator("#rpTime")).toHaveText("Tue 01:00");
  const moment = () => page.evaluate(() => ChartView.chart.replay.state().moment);
  for (let i = 0; i < 18; i++) await page.keyboard.press("Shift+ArrowLeft");
  await expect(page.locator("#rpTime")).toHaveText("Mon 23:30"); // the evening before the day
  await expect(page.locator("#rpBack")).toBeEnabled();
  await page.evaluate(() => ChartView.chart.replay.startAt(Date.parse("2024-03-05T22:30Z"))); // 23:30 Berlin
  await expect(page.locator("#rpTime")).toHaveText("Tue 23:30");
  for (let i = 0; i < 12; i++) await page.keyboard.press("Shift+ArrowRight");
  await expect(page.locator("#rpTime")).toHaveText("Wed 00:30"); // the next morning: a swing trade plays on
  expect(await moment()).toBe(Date.parse("2024-03-05T23:30Z"));
  const last = await page.evaluate(() => { const b = ChartView.chart.bars; return b[b.length - 1].time; });
  expect(last).toBeLessThan(await moment()); // still nothing after the moment
  await expect(page.locator("#cvReplay")).toBeHidden(); // no Replay button: the day is always in its replay
  await page.keyboard.press("Escape");
  expect(await page.evaluate(() => ChartView.chart.replay.on)).toBe(true);
  await page.locator("#rpRestart").click();
  await expect(page.locator("#rpTime")).toHaveText("Tue 01:00");
});

test("Play at 30 candles/s plays 30 a second, and backward too", async ({ page, app }) => {
  await page.goto(app.url + DAY);
  await expect(page.locator("#rpTime")).toHaveText("Tue 01:00");
  const moment = () => page.evaluate(() => ChartView.chart.replay.state().moment);
  await page.locator("#rpSpeed").selectOption("30");
  const a = await moment();
  await page.locator("#rpPlay").click();
  await page.waitForTimeout(2000);
  await page.locator("#rpPlay").click();
  const ahead = ((await moment()) - a) / 300000;
  expect(ahead).toBeGreaterThanOrEqual(50); // 60 in 2 s, never the 40 a timer of 50 ms a candle gave
  expect(ahead).toBeLessThanOrEqual(70);
  const b = await moment();
  await page.locator("#rpRewind").click();
  await page.waitForTimeout(1000);
  await page.locator("#rpRewind").click();
  const back = (b - (await moment())) / 300000;
  expect(back).toBeGreaterThanOrEqual(24);
  expect(back).toBeLessThanOrEqual(36);
});

test("the address names no date and follows the moment, a reload comes back to it", async ({ page, app }) => {
  await page.goto(app.url + DAY);
  await expect(page.locator("#rpTime")).toHaveText("Tue 01:00");
  expect(new URL(page.url()).pathname + new URL(page.url()).search).not.toMatch(/20\d\d/); // never the port
  for (let i = 0; i < 3; i++) await page.keyboard.press("Shift+ArrowRight");
  await expect(page).toHaveURL(/&t=75$/);
  await page.reload();
  await expect(page.locator("#rpTime")).toHaveText("Tue 01:15");
});

test("Shift+arrows step the replay after a timeframe or the speed is picked", async ({ page, app }) => {
  await page.goto(app.url + DAY);
  await expect(page.locator("#rpTime")).toHaveText("Tue 01:00");
  await page.locator('#cvTfs [data-tf="15m"]').click();
  await expect(page.locator("#rpTime")).toHaveText("Tue 01:00");
  await page.keyboard.press("Shift+ArrowRight");
  await expect(page.locator("#rpTime")).toHaveText("Tue 01:15");
  await expect(page.locator('#cvTfs [data-tf="15m"]')).toHaveAttribute("aria-selected", "true"); // still 15m
  await page.locator("#rpSpeed").selectOption("3");
  await page.locator("#rpSpeed").focus();
  await page.keyboard.press("Shift+ArrowRight");
  await expect(page.locator("#rpTime")).toHaveText("Tue 01:30");
  await expect(page.locator("#rpSpeed")).toHaveValue("3"); // the speed untouched
});

test("two pages on one day: each keeps the other's drawing", async ({ page, app, context }) => {
  const other = await context.newPage();
  await feed(other);
  await page.goto(app.url + DAY); await other.goto(app.url + DAY);
  await expect(page.locator("#rpTime")).toHaveText("Tue 01:00"); await expect(other.locator("#rpTime")).toHaveText("Tue 01:00");
  await page.waitForTimeout(800); // both have read the day's drawings
  const add = (pg, id) => pg.evaluate((x) => { const l = ChartView.tools.list.concat([{ id: x, tool: "horzray", points: [{ t: Date.parse("2024-03-05T00:00Z"), p: 100 }], style: {}, template: null }]); ChartView.tools.setList(l); NexusPlay.memory.onChange(ChartView.tools.list); }, id);
  await add(page, "horzray-one");
  await page.waitForTimeout(1200);
  await add(other, "horzray-two");
  const kept = async () => (await (await page.request.get(app.url + "/api/playground/drawings?id=" + BLIND_ID)).json()).mine.map((d) => d.id).sort();
  await expect.poll(kept).toEqual(["horzray-one", "horzray-two"]);
  await expect.poll(() => page.evaluate(() => NexusPlay.mine.map((d) => d.id).sort()), { timeout: 8000 }).toEqual(["horzray-one", "horzray-two"]);
});

// a made up market with candles in any window
const anyWindow = (page) => {
  const MS = { "1m": 60000, "5m": 300000, "15m": 900000, "1h": 3600000, "4h": 14400000, "1d": 86400000, "1w": 604800000, "1M": 2592000000 };
  return page.route(/\/api\/playground\/candles\?/, (route) => {
    const u = new URL(route.request().url()), tf = u.searchParams.get("tf"), ms = MS[tf] || 300000;
    const from = Number(u.searchParams.get("from")), to = Math.min(Number(u.searchParams.get("to")), Date.parse("2024-04-01T00:00Z")), candles = [];
    for (let t = Math.ceil(from / ms) * ms; t + ms <= to && candles.length < 5000; t += ms) { const p = 100 + 5 * Math.sin(t / 3.6e6); candles.push([t, p, p + 0.5, p - 0.5, p + 0.1, 1]); }
    return route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ candles, forming: null, holes: [], complete: true, gone: false, missing: false, closedOnly: true }) });
  });
};

// the critic, 26 Dec 2026: a move back past the loaded candles showed the first ones there were, days after the moment
test("a move of Claude's far back shows no candle after the moment, and all the history before it", async ({ page, app }) => {
  await anyWindow(page);
  const go = (moment, tf) => fs.writeFileSync(path.join(app.dir, "playground", "go.json"), JSON.stringify({ at: Date.now(), id: BLIND_ID, href: DAY, fit: 60 * 300000, tf, moment }));
  await page.goto(app.url + DAY);
  await page.waitForFunction(() => NexusPlay.loaded && ChartView.settled);
  for (const [moment, tf] of [[NINE + 15 * 864e5, "1d"], [NINE, "5m"], [NINE - 3 * 864e5, "5m"]]) {
    go(moment, tf);
    await page.waitForFunction(([t, f]) => { const c = typeof ChartView !== "undefined" && ChartView.chart; return c && c.replay.on && ChartView.view.tf === f && c.moment() === t && ChartView.settled && c.state.ready === `BLIND|${f}`; }, [moment, tf], { timeout: 20000 });
    const got = await page.evaluate(() => ({ last: ChartView.chart.bars.at(-1).time, n: ChartView.chart.bars.length }));
    expect(got.last).toBeLessThan(moment);
    expect(moment - got.last).toBeLessThanOrEqual(864e5);
    if (tf === "5m") expect(got.n).toBeGreaterThan(1500);
  }
});

test("a replay asked before its first candle does not move: no chart shows the future", async ({ page, app }) => {
  await anyWindow(page);
  await page.goto(app.url + DAY);
  await page.waitForFunction(() => NexusPlay.loaded && ChartView.settled);
  const got = await page.evaluate(async () => { const c = ChartView.chart, was = c.moment(), ok = await c.replay.startAt(c.bars[0].time - 40 * 864e5); return { ok, same: c.moment() === was }; });
  expect(got).toEqual({ ok: false, same: true });
});

test("Start over from ten days away loads the day again, its own candles", async ({ page, app }) => {
  // candles for any window (a made up market): the day and ten days later are both there, far apart
  const MS = { "1m": 60000, "5m": 300000, "15m": 900000, "1h": 3600000, "4h": 14400000, "1d": 86400000, "1w": 604800000, "1M": 2592000000 };
  await page.route(/\/api\/playground\/candles\?/, (route) => {
    const u = new URL(route.request().url()), tf = u.searchParams.get("tf"), ms = MS[tf] || 300000;
    const from = Number(u.searchParams.get("from")), to = Math.min(Number(u.searchParams.get("to")), Date.parse("2024-04-01T00:00Z")), candles = [];
    for (let t = Math.ceil(from / ms) * ms; t + ms <= to && candles.length < 5000; t += ms) { const p = 100 + 5 * Math.sin(t / 3.6e6); candles.push([t, p, p + 0.5, p - 0.5, p + 0.1, 1]); }
    return route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ candles, forming: null, holes: [], complete: true, gone: false, missing: false, closedOnly: true }) });
  });
  await page.goto(app.url + DAY.replace("&t=60", `&t=${10 * 24 * 60 + 60}`)); // 01:00, ten days after the day
  await expect(page.locator("#rpTime")).toHaveText("Fri 01:00");
  await page.locator("#rpRestart").click();
  await expect(page.locator("#rpTime")).toHaveText("Tue 01:00");
  const last = () => page.evaluate(() => { const b = ChartView.chart.bars; return b[b.length - 1].time; });
  await expect.poll(last).toBeGreaterThanOrEqual(Date.parse("2024-03-04T23:50Z")); // the day's own candles, never the far ones
  expect(await last()).toBeLessThan(Date.parse("2024-03-05T00:00Z"));
  await page.keyboard.press("Shift+ArrowRight");
  await expect(page.locator("#rpTime")).toHaveText("Tue 01:05");
});

for (const width of [1440, 1024, 390]) {
  test(`every control of the bar stays inside the window at ${width}px`, async ({ page, app }) => {
      await page.setViewportSize({ width, height: 900 });
    await page.goto(app.url + DAY);
    await expect(page.locator("#playPrev")).toBeVisible();
    const chart = await page.locator("#cvRoot").boundingBox();
    expect(chart.width).toBeGreaterThan(width - 40); // the chart has the whole width: no side
    for (const id of ["#rpRestart", "#rpPlay", "#playPrev", "#playNext", "#playRandom", "#playLeave"]) {
      const r = await page.locator(id).boundingBox();
      expect(r.x, id).toBeGreaterThanOrEqual(0);
      expect(r.x + r.width, id).toBeLessThanOrEqual(width);
    }
  });
}

test("a day keeps every kind of drawing whole: a ruler, one in the RSI pane, one hidden on 1H, a template on one, and the one drawn just before leaving", async ({ page, app }) => {
  await page.goto(app.url + DAY);
  await expect(page.locator("#rpTime")).toHaveText("Tue 01:00");
  seedBlind(app, { id: "bbbbbbbbbb", date: "2024-03-07" });
  const kept = async (d = BLIND_ID) => (await (await page.request.get(`${app.url}/api/playground/drawings?id=${d}`)).json()).mine;
  await expect.poll(() => page.evaluate(() => ChartView.chart.bars.length)).toBeGreaterThan(5);
  await page.waitForTimeout(800);
  const box = await page.locator("#cvChart").boundingBox(), two = async (tool, x, y) => { await page.locator(`#dtBar [data-tool="${tool}"]`).click(); await page.mouse.click(box.x + x, box.y + y); await page.mouse.click(box.x + x + 90, box.y + y + 40); };
  await two("rect", 120, 120); await two("rect", 120, 220);
  await page.locator("#dtTpl").selectOption("Demand Zone"); // the ruler was refused by the desk, and with it every later save of the day
  await two("measure", 320, 120);
  await expect.poll(async () => (await kept()).map((d) => [d.tool, d.template])).toEqual([["rect", null], ["rect", "Demand Zone"], ["measure", null]]);
  // the pane and the timeframes a drawing shows on stay with it
  await page.evaluate(() => { const l = ChartView.tools.list; l[0].pane = "rsi"; l[1].vis = { "1h": false }; });
  await two("rect", 320, 220);
  await expect.poll(async () => (await kept()).map((d) => [d.pane || null, d.vis || null])).toEqual([["rsi", null], [null, { "1h": false }], [null, null], [null, null]]);
  // drawn, then away at once: kept. The next day has none of it
  await page.locator('#dtBar [data-tool="horzray"]').click(); await page.mouse.click(box.x + 200, box.y + 330);
  expect(await page.evaluate(() => ChartView.tools.list.length)).toBe(5);
  await page.goto(app.url + "/trials");
  await expect.poll(async () => (await kept()).length).toBe(5);
  expect(await kept("bbbbbbbbbb")).toEqual([]);
  expect((await (await page.request.get(`${app.url}/api/drawings?coin=BTC`)).json()).drawings).toEqual([]); // never the coin's own
});

test("a drawing of the skill that comes in while he draws never takes his from his hand", async ({ page, app }) => {
  await page.goto(app.url + DAY);
  await expect(page.locator("#rpTime")).toHaveText("Tue 01:00");
  await page.waitForTimeout(800);
  const dir = path.join(app.dir, "playground", "drawings"), at = Date.parse("2024-03-05T00:00Z");
  const box = await page.locator("#cvChart").boundingBox();
  await page.locator('#dtBar [data-tool="rect"]').click(); await page.mouse.click(box.x + 150, box.y + 150);
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(path.join(dir, `${BLIND_ID}.skill.json`), JSON.stringify({ at: 1, drawings: [{ id: "skill-1", tool: "horzray", points: [{ t: at, p: 0.1 }], at }] }));
  await expect.poll(() => page.evaluate(() => NexusPlay.skill.length), { timeout: 8000 }).toBe(1);
  expect(await page.evaluate(() => ChartView.tools.list.length)).toBe(0); // it waits
  await page.mouse.click(box.x + 260, box.y + 220);
  await expect.poll(() => page.evaluate(() => ChartView.tools.list.map((d) => d.tool).sort())).toEqual(["horzray", "rect"]);
  // undo takes his own away, the skill's stays
  await page.evaluate(() => ChartView.tools.undo());
  expect(await page.evaluate(() => ChartView.tools.list.map((d) => d.id))).toEqual(["skill-1"]);
});

// 22 Dec 2026, the trader: "why i don't see previous daily and 4H levels?". A day's higher timeframes were asked up to today, and
// the replay cut them all as the future: no level, no 1H swing, no higher timeframe's gap. Checked against the saved candles
test("the previous 4H and daily levels are the day's own on every timeframe, through steps, a jump and far on", async ({ page }) => {
  await page.goto(DAY);
  const at = (key, span, t) => { const to = Math.floor(t / span) * span, l = ALGO[key].map((b) => ({ ...b, time: b.time + SHIFT })).filter((b) => b.time < to); return l[l.length - 1]; };
  const check = async (tf) => {
    await page.waitForFunction((k) => ChartView.chart && ChartView.chart.replay.on && ChartView.chart.state.full === k, `BLIND|${tf}`);
    const g = await page.evaluate(() => { const c = ChartView.chart; return { t: c.bars.at(-1).time, lv: Object.fromEntries(c.state.overlay.levels.map((x) => [x.text, x.y])), late: Object.values(c.state.ctx).some((l) => l.length && l.at(-1).time > c.bars.at(-1).time), h1: (c.state.ctx.h1 || []).length }; });
    const d = at("d", 86400000, g.t), h = at("h4", 14400000, g.t);
    expect(g.lv, tf).toEqual(Object.assign({ PDH: d.high, PDL: d.low }, tf === "4h" ? {} : { P4HH: h.high, P4HL: h.low }));
    expect(g.late, `${tf}: nothing later than the moment`).toBe(false);
    if (tf === "5m" || tf === "15m") expect(g.h1).toBeGreaterThan(300); // the 1H swings have their candles
  };
  await check("5m");
  await page.evaluate((t) => ChartView.chart.replay.startAt(t), NINE); await expect.poll(() => page.evaluate(() => ChartView.chart.moment())).toBe(NINE); await check("5m");
  await page.evaluate(() => { for (let i = 0; i < 60; i++) ChartView.chart.replay.step(1); }); await check("5m");
  await page.evaluate(() => { for (let i = 0; i < 90; i++) ChartView.chart.replay.back(1); }); await check("5m");
  for (const tf of ["15m", "1h", "4h"]) { await page.locator(`#cvTfs [data-tf="${tf}"]`).click(); await check(tf); }
});

test("the words' room is right when they come while the window grows", async ({ page, app }) => {
  // 26 Dec 2026, liquidity chart 48: the box had its new height, the chart in it still the old one. The room came out 55 px short and stayed so
  await page.addInitScript(() => { const Real = window.ResizeObserver; window.__late = 0; window.ResizeObserver = class extends Real { constructor(f) { super((...a) => (window.__late ? setTimeout(() => f(...a), window.__late) : f(...a))); } }; });
  await page.setViewportSize({ width: 1280, height: 520 });
  const t = told(app); await opened(page, app); await page.evaluate(() => { window.__late = 2500; });
  await page.setViewportSize({ width: 1280, height: 575 });
  expect(await page.evaluate(() => document.getElementById("cvChart").clientHeight - ChartView.chart.mainPaneHeight()), "the chart is still the old one").toBeGreaterThan(70);
  t.say("Over price, untouched: PDH 101.20.\nUnder price, untouched: PDL 98.40. I press play."); const words = page.locator(".play-say"); await expect(words).toHaveClass(/\bon\b/, { timeout: 2000 });
  expect(await page.evaluate(() => document.getElementById("cvChart").clientHeight - ChartView.chart.mainPaneHeight()), "and still when the words came").toBeGreaterThan(70);
  await expect.poll(() => page.evaluate(() => document.getElementById("cvChart").clientHeight - ChartView.chart.mainPaneHeight()), { timeout: 6000 }).toBeLessThan(40); await page.waitForTimeout(300);
  const gap = await page.evaluate(() => { const c = ChartView.chart, w = c.chart.timeScale().width(), top = document.getElementById("cvChart").getBoundingClientRect().top; const ys = c.bars.filter((b) => { const x = c.xOf(b.time); return x != null && x >= 0 && x <= w; }).map((b) => top + c.yOfPrice(b.low)); return document.querySelector(".play-say.on").getBoundingClientRect().top - Math.max(...ys); });
  expect(gap).toBeGreaterThanOrEqual(36);
});

test("steps made while the day is still loading stay: the replay never goes back to 01:00 by itself", async ({ page }) => {
  await page.route(/\/api\/playground\/candles\?.*tf=(1h|4h|1d|15m)/, async (route) => { await new Promise((ok) => setTimeout(ok, 600)); return route.fallback(); }); // the higher timeframes come late
  await page.addInitScript(() => { const go = setInterval(() => { try { if (ChartView.chart && ChartView.chart.replay.on) { clearInterval(go); for (let i = 0; i < 12; i++) ChartView.chart.replay.step(1); window.__at = ChartView.chart.moment(); } } catch (e) { /* not there yet */ } }, 1); });
  await page.goto(DAY);
  await page.waitForFunction(() => window.__at && ChartView.chart.state.full);
  await page.waitForTimeout(1500);
  expect(await page.evaluate(() => ChartView.chart.moment() - window.__at)).toBe(0);
});

test("a line of words stands clear under the lowest candle and its name", async ({ page, app }) => {
  // 24 Dec 2026: the words hid the name "Low" of a low at the chart's foot
  const t = told(app); await opened(page, app); t.say("I read it by eye first."); const words = page.locator(".play-say"); await expect(words).toHaveClass(/\bon\b/, { timeout: 4000 });
  const gap = () => page.evaluate(() => { const c = ChartView.chart, w = c.chart.timeScale().width(), top = document.getElementById("cvChart").getBoundingClientRect().top; const ys = c.bars.filter((b) => { const x = c.xOf(b.time); return x != null && x >= 0 && x <= w; }).map((b) => top + c.yOfPrice(b.low)); return document.querySelector(".play-say.on").getBoundingClientRect().top - Math.max(...ys); });
  await expect.poll(gap).toBeGreaterThanOrEqual(16);
  t.say("Over price, untouched: PDH 101.20.\nUnder price, untouched: PDL 98.40. I press play."); await expect(words).toContainText("Under price", { timeout: 4000 }); await expect(words).toHaveClass(/\bon\b/);
  await expect.poll(gap).toBeGreaterThanOrEqual(36); // two lines too, with room for a name (26 Dec 2026)
  await page.setViewportSize({ width: 1280, height: 575 }); await page.waitForTimeout(500); expect(await gap(), "in a low window").toBeGreaterThanOrEqual(36);
});

// the trader, 26 Dec 2026: "i would prefer candles breath more sideways, they feel crushed a little when u zoom out like that"
test("a day opened by its address stands as wide as every view of Claude's", async ({ page, app }) => {
  // the critic, 26 Dec 2026: on all of 50 charts it opened at 6 pixels a candle, and only a move of Claude's brought the 7 of the wide view
  await page.setViewportSize({ width: 1280, height: 575 });
  for (const tf of ["15m", "1h"]) {
    await page.goto(app.url + blindUrl(600, tf)); await page.waitForFunction((tf) => NexusPlay.loaded && ChartView.chart.state.full === `BLIND|${tf}` && NexusPlay.still, tf); await page.waitForTimeout(500);
    const s = await page.evaluate(() => { const c = ChartView.chart, t = c.chart.timeScale(); return { px: t.options().barSpacing, last: t.logicalToCoordinate(c.bars.length - 1) / t.width() }; });
    expect(s.px, tf).toBeGreaterThan(6.8); expect(s.last, tf).toBeGreaterThan(0.6); expect(s.last, tf).toBeLessThan(0.76);
  }
});

test("a wide view never crushes its candles, on any screen, and its names stand free of the table", async ({ page, app }) => {
  for (const [w, h, least, from] of [[1280, 575, 6.9, 0.64], [1920, 950, 6.9, 0.64], [1024, 700, 6.9, 0.57], [390, 800, 3, 0.64]]) { // on a tablet the names and the table take more of the width
    await page.setViewportSize({ width: w, height: h }); await page.goto(app.url + DAY);
    await page.waitForFunction(() => NexusPlay.loaded && ChartView.chart.bars.length > 5 && NexusPlay.still);
    fs.writeFileSync(path.join(app.dir, "playground", "go.json"), JSON.stringify({ at: Date.now(), id: BLIND_ID, href: DAY, moment: NINE, tf: "15m", fit: 190 * 900000 }));
    const seen = () => page.evaluate((at) => { const c = ChartView.chart; if (c.tf !== "15m" || c.moment() !== at || c.state.full !== "BLIND|15m") return null; const t = c.chart.timeScale(), x = t.logicalToCoordinate(c.bars.length - 1), table = document.getElementById("cvTable").getBoundingClientRect(), box = document.getElementById("cvChart").getBoundingClientRect();
      return { px: t.options().barSpacing, last: x / t.width(), under: c.layer.labelLayout.filter((l) => l.right > table.left - box.left && l.left < table.right - box.left && l.bottom > table.top - box.top && l.top < table.bottom - box.top && table.width).length }; }, NINE);
    await expect.poll(async () => { const s = await seen(); return s && s.last > from && s.last < 0.76 && s.px >= least; }, { timeout: 15000 }).toBe(true);
    await page.waitForTimeout(600); const s = await seen(); expect(s.px).toBeGreaterThanOrEqual(least); expect(s.under).toBe(0);
    // two level names joined at the end of their line of 20 candles still end before the table
    if (w > 640) expect(await page.evaluate(() => { const c = ChartView.chart, t = c.chart.timeScale(), table = document.getElementById("cvTable").getBoundingClientRect(), box = document.getElementById("cvChart").getBoundingClientRect(); return table.left - box.left - (t.logicalToCoordinate(c.bars.length - 1) + 20 * t.options().barSpacing + 66); })).toBeGreaterThanOrEqual(0);
  }
});
