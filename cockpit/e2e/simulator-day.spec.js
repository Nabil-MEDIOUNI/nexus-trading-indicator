// A day of a simulation (docs/simulator.md, web/simulator-day.js) on the Chart page's own chart (ChartView.openDay): a
// real ALGO day, blind. The replay's Back is free and never moves the day, Forward and Play past the day's moment move it on
// the server, Now and the sessions go where they say. A long drawn on the chart is placed in one click and Claude's stand-in
// opens its talk. The day's talk opens once something is drawn. Nothing on screen names the coin or the date. Leaving gives
// the Chart page back its own chart. A trade's reasons are kept on his word, and from level 3 it is checked against a setup.
// Run: PW_CHANNEL=chrome npx playwright test cockpit/e2e/simulator-day.spec.js
const path = require("path");
const { test, expect, ASOF, expectNoViolations, hasHorizontalOverflow } = require("./fixtures");
const controlAudit = require("./control-audit");
const { api, oneDay, newCourse, openDay, day } = require("./simulator-helpers");

test.use({ system: false, serverEnv: { NEXUS_TODAY: "2027-12-01", NEXUS_CLAUDE_CMD: path.join(__dirname, "fake-claude.py") } });

const Q = 900000; // a 15m candle
const shown = (page) => page.evaluate(() => ChartView.chart.replay.state().moment);
const edge = (page) => page.evaluate(() => ChartView.day.edge);
// a long drawn with the mouse at the price now: its entry where clicked, its stop and target the tool's own
async function drawLong(page) {
  const box = await page.locator("#cvChart").boundingBox();
  const y = await page.evaluate(() => { const b = ChartView.chart.state.bars; return ChartView.chart.yOfPrice(b[b.length - 1].close); });
  await page.locator("#sdPos [data-tool='long']").click();
  await page.mouse.click(box.x + box.width * 0.7, box.y + y);
}

test("the replay: Back is free, Forward and Play past the day's moment move it on the server, Now and London go where they say", async ({ page, app }) => {
  test.setTimeout(400000);
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.setViewportSize({ width: 1440, height: 900 });
  oneDay(app);
  await page.goto(`/simulator?asof=${ASOF}`);
  const { cid, rid, round } = await newCourse(page);
  await openDay(page, cid, rid);
  await expect(page.locator("#rpTime")).toHaveText(/^\w{3} 07:00$/);
  expect(await shown(page)).toBe(round.moment);
  // Forward at the edge: the day moves a candle on the server
  await page.locator("#rpStep").click();
  await expect.poll(() => day(page, cid, rid).then((d) => d.moment)).toBe(round.moment + Q);
  await expect(page.locator("#rpTime")).toHaveText(/07:15$/);
  await page.keyboard.press("Shift+ArrowRight");
  await expect(page.locator("#rpTime")).toHaveText(/07:30$/);
  // Back twice: earlier candles, the day stays where it was
  await page.locator("#rpBack").click();
  await page.locator("#rpBack").click();
  await expect(page.locator("#rpTime")).toHaveText(/07:00$/);
  await expect(page.locator("#sdWhen")).toHaveText(/looking back/);
  expect((await day(page, cid, rid)).moment).toBe(round.moment + 2 * Q);
  // Forward inside what was seen: free
  await page.locator("#rpStep").click();
  await expect(page.locator("#rpTime")).toHaveText(/07:15$/);
  expect((await day(page, cid, rid)).moment).toBe(round.moment + 2 * Q);
  // back to the latest candle: shown only while he looks back
  await expect(page.locator("#rpExit")).toBeVisible();
  await page.locator("#rpExit").click();
  await expect(page.locator("#rpExit")).toBeHidden();
  await expect(page.locator("#rpTime")).toHaveText(/07:30$/);
  await expect(page.locator("#sdWhen")).not.toHaveText(/looking back/);
  // the sessions: London moves the day there
  await page.locator("#rpMoments").click();
  await expect(page.locator("#rpMomentsMenu .menu-item")).toHaveText([/^London\s*08:00$/, /^After London\s*11:00$/, /^NY AM\s*15:30$/, /^NY midday\s*17:00$/, /^NY PM\s*19:30$/, /^The day's end\s*23:59$/]); // a course made without his sessions: all five
  await page.locator("#rpMomentsMenu .menu-item", { hasText: /^London/ }).click();
  await expect(page.locator("#rpTime")).toHaveText(/08:00$/);
  await expect(page.locator("#sdWhen")).toHaveText(/08:00, London/);
  // Play at 1 a second: each candle reaches the day's edge before the day moves, and the play goes on past it
  await page.locator("#rpSpeed").selectOption("1");
  const slow = await shown(page);
  await page.locator("#rpPlay").click();
  await page.waitForTimeout(3500);
  expect(await page.evaluate(() => ChartView.chart.replay.state().on)).toBe(true);
  expect((await shown(page)) - slow).toBeGreaterThanOrEqual(2 * Q);
  await page.locator("#rpPlay").click();
  // Play at 10 a second for two seconds: the day keeps up, the pause lands on its edge
  await page.locator("#rpSpeed").selectOption("10");
  const before = await shown(page);
  await page.locator("#rpPlay").click();
  await page.waitForTimeout(2000);
  await page.locator("#rpPlay").click();
  await expect.poll(async () => (await shown(page)) === (await edge(page))).toBe(true);
  expect((await shown(page)) - before).toBeGreaterThanOrEqual(8 * Q);
  expect((await day(page, cid, rid)).moment).toBe(await edge(page));
  expect(errors).toEqual([]);
});

test("a long drawn at the price now is placed in one click, Claude opens its talk, and a reload never offers it again", async ({ page, app }) => {
  test.setTimeout(400000);
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.setViewportSize({ width: 1440, height: 900 });
  oneDay(app);
  await page.goto(`/simulator?asof=${ASOF}`);
  const { cid, rid } = await newCourse(page);
  await openDay(page, cid, rid);
  await expect(page.locator("#sdDay")).toBeHidden(); // the talk starts once he has drawn something
  await expect(page.locator("#sdPos .review-nopos")).toContainText("Draw a long or a short on the chart where you enter.");
  await drawLong(page);
  await expect(page.locator("#sdPlace")).toHaveText("Place it");
  await expect(page.locator("#sdDay")).toBeVisible();
  await expectNoViolations(page, "a day with a long drawn");
  expect(await controlAudit(page, "#simDetail")).toEqual([]);
  expect(await hasHorizontalOverflow(page)).toBe(false);
  await page.locator("#sdPlace").click();
  await expect(page.locator(".sd-pos.is-open .sd-line")).toContainText(/^Long from /);
  await expect(page.locator(".sd-pos.is-open .review-msg .who")).toHaveText(["Claude"]); // Claude spoke first
  await expect.poll(() => day(page, cid, rid).then((d) => d.drawings.filter((x) => x.tool === "long" && x.locked).length)).toBe(1); // placed: locked on the chart
  await page.locator(".sd-pos.is-open textarea").fill("Why is my stop there?");
  await page.locator(".sd-pos.is-open button[type='submit']").click();
  await expect(page.locator(".sd-pos.is-open .review-msg .who")).toHaveText(["Claude", "You", "Claude"]);
  expect((await day(page, cid, rid)).positions.length).toBe(1);
  await page.reload();
  await openDay(page, cid, rid);
  await expect(page.locator(".sd-pos.is-open")).toHaveCount(1);
  await expect(page.locator(".sd-pos.is-draft")).toHaveCount(0);
  await expect(page.locator("#sdPlace")).toHaveCount(0);
  expect(errors).toEqual([]);
});

test("looking back, a drawn long waits for Now, the day's talk opens with Claude, unsent words stay through a candle", async ({ page, app }) => {
  test.setTimeout(400000);
  await page.setViewportSize({ width: 1440, height: 900 });
  oneDay(app);
  await page.goto(`/simulator?asof=${ASOF}`);
  const { cid, rid } = await newCourse(page);
  await openDay(page, cid, rid);
  await page.locator("#rpStep").click();
  await expect(page.locator("#rpTime")).toHaveText(/07:15$/);
  await page.locator("#rpBack").click();
  await expect(page.locator("#sdWhen")).toHaveText(/looking back/);
  await drawLong(page);
  await expect(page.locator(".sd-pos.is-draft")).toContainText("You are looking back at 07:00.");
  await expect(page.locator("#sdPlace")).toHaveCount(0);
  await page.locator("#sdNow").click();
  await expect(page.locator("#rpTime")).toHaveText(/07:15$/);
  await expect(page.locator(".sd-pos.is-draft")).not.toContainText("looking back");
  // the day's talk: Claude starts it, his unsent words stay through a step
  await page.locator('#sdDay [data-talk-start="day"]').click();
  await expect(page.locator("#sdDay .review-msg .who")).toHaveText(["Claude"]);
  await page.locator("#sdTalk-day").fill("half typed");
  await page.locator("#rpStep").click();
  await expect(page.locator("#rpTime")).toHaveText(/07:30$/);
  await expect(page.locator("#sdTalk-day")).toHaveValue("half typed");
  expect((await day(page, cid, rid)).positions).toEqual([]);
});

test("a day names no coin and no date anywhere, and leaving it gives the Chart page its own chart back", async ({ page, app }) => {
  test.setTimeout(400000);
  await page.setViewportSize({ width: 1440, height: 900 });
  oneDay(app);
  await page.goto(`/simulator?asof=${ASOF}`);
  await page.evaluate(() => localStorage.setItem("nexusChartView", JSON.stringify({ coin: "BTC", tf: "1h" }))); // the Chart page's own view
  const { cid, rid } = await newCourse(page);
  await openDay(page, cid, rid);
  expect(await page.locator("body").innerText()).not.toMatch(/ALGO|2024|Jan|round:|Kraken/);
  await expect(page.locator(".lg-sym b")).toHaveText("15m"); // the day's own chart: the timeframe alone
  // while a timeframe loads, its status says nothing of the market either
  const said = [];
  await page.exposeFunction("sawStatus", (t) => said.push(t));
  await page.evaluate(() => new MutationObserver(() => window.sawStatus(document.getElementById("cvStatus").textContent)).observe(document.getElementById("cvStatus"), { childList: true, characterData: true, subtree: true }));
  await page.locator("#cvTfs .tf[data-tf='1h']").click();
  await page.waitForFunction(() => ChartView.view.tf === "1h" && ChartView.chart.state.bars.length > 0);
  expect(said.length).toBeGreaterThan(0);
  expect(said.join(" ")).not.toMatch(/round:|ALGO/);
  for (const sel of ["#cvLayersBtn", ".lg-btns"]) await expect(page.locator(sel).first()).toBeHidden(); // no indicator toggles in a day
  for (const sel of [".mk-strip", ".sym-pick", ".cv-foot", "#cvReplay", "#rpEntry"]) await expect(page.locator(sel).first()).toBeHidden();
  expect(await page.evaluate(() => location.pathname)).toMatch(/\/simulator\//); // the chart never wrote its own address
  await page.locator("#railChart").click();
  await expect(page).toHaveURL(/\/chart\/BTC\/1h/);
  expect(await page.evaluate(() => [ChartView.view.coin, ChartView.view.tf, ChartView.chart.replay.limit])).toEqual(["BTC", "1h", null]);
  await expect(page.locator("body")).not.toHaveClass(/sim-mode/);
  expect(await page.evaluate(() => ChartView.day)).toBeNull();
  expect(await page.evaluate(() => { try { return JSON.parse(localStorage.getItem("nexusChartView") || "{}").coin || ""; } catch (e) { return ""; } })).toBe("BTC");
});

test("browser Back from a day to a Chart address keeps that address, and the Chart page names no day", async ({ page, app }) => {
  test.setTimeout(400000);
  await page.setViewportSize({ width: 1440, height: 900 });
  oneDay(app);
  await page.goto(`/simulator?asof=${ASOF}`);
  const { cid, rid } = await newCourse(page);
  await page.goto(`/chart/ETH/1h?asof=${ASOF}`);
  await page.waitForFunction(() => typeof ChartView !== "undefined" && ChartView.view.coin === "ETH");
  const chartUrl = page.url();
  await page.evaluate(([c, r]) => { history.pushState({ nx: 1 }, "", `/simulator/${c}/days/${r}`); readHash(); }, [cid, rid]);
  await page.waitForFunction(() => ChartView.day && ChartView.chart.replay.state().on && ChartView.chart.state.bars.length > 0, null, { timeout: 30000 });
  const urls = [];
  page.on("framenavigated", (f) => { if (f === page.mainFrame()) urls.push(f.url()); });
  await page.evaluate(() => { const o = history.replaceState.bind(history); window.__written = []; history.replaceState = (s, t, u) => { window.__written.push(String(u)); return o(s, t, u); }; });
  await page.goBack();
  await expect(page).toHaveURL(chartUrl);
  await page.waitForFunction(() => ChartView.view.coin === "ETH" && !ChartView.day);
  expect(await page.evaluate(() => window.__written.filter((u) => /round:|20\d\d-/.test(u)))).toEqual([]);
  expect(await page.evaluate(() => [ChartView.view.coin, ChartView.view.tf])).toEqual(["ETH", "1h"]);
});

test("from level 3 a trade's setup is named while it is open, its reasons are kept on his word once it has its result", async ({ page, app }) => {
  test.setTimeout(400000);
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.setViewportSize({ width: 1440, height: 900 });
  oneDay(app);
  await page.goto(`/simulator?asof=${ASOF}`);
  const { cid, rid, round } = await newCourse(page);
  const s = await api(page, "POST", `/api/v1/courses/${cid}/setups`, { name: "London sweep", parts: { entry: "The 15m gap holds" }, trades: [] }, { "Idempotency-Key": "s1" });
  expect(s.status, JSON.stringify(s.body)).toBe(201);
  await api(page, "POST", `/api/v1/courses/${cid}/setups`, { name: "NY reversal", parts: { entry: "The NY open sweeps London" }, trades: [] }, { "Idempotency-Key": "s2" });
  // level 3 (the path given as open there)
  await page.route(new RegExp(`/api/v1/courses/${cid}/path$`), async (route) => { const r = await route.fetch(); const j = await r.json(); route.fulfill({ response: r, json: { ...j, done: [true, true, false, false], level: 3 } }); });
  await openDay(page, cid, rid);
  await drawLong(page);
  // from level 3 the setup is named before the trade is placed: never after its result can be seen
  await expect(page.locator("#sdName option")).toHaveText(["Pick one", "London sweep", "NY reversal", "None of them"]);
  await page.locator("#sdPlace").click(); // nothing picked: never placed with a setup he did not choose
  await expect(page.locator("#sdPlaceErr")).toHaveText("Pick its setup first, or None of them.");
  await page.locator("#sdName").selectOption({ label: "NY reversal" });
  await page.evaluate(() => ChartView.dayGo(ChartView.day.edge)); // a repaint: his pick stays
  expect(await page.locator("#sdName option:checked").innerText()).toBe("NY reversal");
  await page.locator("#sdName").selectOption({ label: "London sweep" });
  await page.locator("#sdPlace").click();
  await expect(page.locator(".sd-pos.is-open .review-msg .who")).toHaveText(["Claude"]);
  await expect(page.locator(".sd-pos.is-open [data-why-read]")).toHaveCount(0); // an open trade: its reasons wait for its result
  await expect(page.locator(".sd-pos.is-open .sd-why .sd-line")).toHaveText("London sweep, not checked yet.");
  await page.locator("[data-chk-run]").click();
  await expect(page.locator(".sd-pos.is-open .sd-why .sd-line")).toHaveText("Follows London sweep.");
  await expect(page.locator(".sd-pos.is-open .sd-why")).toContainText("The entry came after the sweep, as you wrote.");
  await expectNoViolations(page, "an open trade's setup");
  expect(await controlAudit(page, "#simDetail")).toEqual([]);
  await page.locator(".sd-pos.is-open textarea").fill("London swept the Asia low and the 15m gap held.");
  await page.locator(".sd-pos.is-open button[type='submit']").click();
  await expect(page.locator(".sd-pos.is-open .review-msg .who")).toHaveText(["Claude", "You", "Claude"]);
  expect((await api(page, "POST", `/api/v1/courses/${cid}/rounds/${rid}/moves`, { to: round.end }, { "Idempotency-Key": "to-end" })).status).toBe(200);
  await openDay(page, cid, rid);
  await expect(page.locator("#sdDone")).toContainText("Keep your reasons for each trade below");
  await expect(page.locator("details.sd-pos")).toHaveAttribute("open", ""); // a trade to explain stays open
  // its result is in: the setup is locked, whether it follows is still his word
  await expect(page.locator("[data-chk-again]")).toHaveCount(0);
  await page.locator("[data-chk-flip]").click();
  await expect(page.locator(".sd-why .sd-line").last()).toHaveText("Does not follow London sweep.");
  const pos = (await day(page, cid, rid)).positions[0];
  expect([pos.check.setup, pos.check.follows, pos.check.by]).toEqual([s.body.setups[0].id, false, "him"]);
  // his reasons: Claude lists them from his words, nothing kept until he keeps them
  await page.locator("[data-why-read]").click(); // List my reasons with Claude
  await expect(page.locator(".sd-why-form textarea")).toHaveCount(2);
  await expect(page.locator(".sd-why-form textarea").first()).toHaveValue("London swept the Asia low");
  expect((await api(page, "GET", `/api/v1/courses/${cid}/path`)).body.explained).toBe(0);
  await expectNoViolations(page, "his reasons to keep");
  expect(await controlAudit(page, "#simDetail")).toEqual([]);
  await page.locator(".sd-why-form textarea").nth(1).fill("The 15m FVG held on the retest");
  await page.locator(".sd-why-add").click();
  await page.locator(".sd-why-form textarea").nth(2).fill("The 4H was up");
  await page.locator(".sd-why-del").nth(0).click(); // one taken out
  await page.locator(".sd-why-form button[type='submit']").dblclick(); // a double click keeps them once
  await expect(page.locator(".sd-why-kept li")).toHaveText(["The 15m FVG held on the retest", "The 4H was up"]);
  const p1 = (await api(page, "GET", `/api/v1/courses/${cid}/path`)).body;
  expect([p1.explained, p1.reasons.map((x) => x.words).sort()]).toEqual([1, ["The 15m FVG held on the retest", "The 4H was up"]]);
  expect(errors).toEqual([]);
});

test("two tabs of one day: the one left behind is told the day moved on and reloads it, nothing placed twice", async ({ page, app, context }) => {
  test.setTimeout(400000);
  await page.setViewportSize({ width: 1440, height: 900 });
  oneDay(app);
  await page.goto(`/simulator?asof=${ASOF}`);
  const { cid, rid, round } = await newCourse(page);
  await openDay(page, cid, rid);
  const other = await context.newPage();
  await other.setViewportSize({ width: 1440, height: 900 });
  await openDay(other, cid, rid);
  expect((await api(other, "POST", `/api/v1/courses/${cid}/rounds/${rid}/moves`, { to: round.moment + 30 * 60000 }, { "Idempotency-Key": "tab-b" })).status).toBe(200);
  await drawLong(page); // the first tab still stands at 07:00
  await page.locator("#sdPlace").click();
  await expect(page.locator("#sdPlaceErr")).toContainText("Another tab moved this day on.");
  expect((await day(page, cid, rid)).positions).toEqual([]);
  await page.locator("#sdReload").click();
  await expect(page.locator("#sdWhen")).toHaveText(/07:30/);
  await other.close();
});

test("a reload while Claude answers keeps his words and shows the reply when it comes", async ({ page, app }) => {
  test.setTimeout(400000);
  await page.setViewportSize({ width: 1440, height: 900 });
  oneDay(app);
  await page.goto(`/simulator?asof=${ASOF}`);
  const { cid, rid } = await newCourse(page);
  await openDay(page, cid, rid);
  await drawLong(page);
  await page.locator("#sdPlace").click();
  await expect(page.locator(".sd-pos.is-open .review-msg .who")).toHaveText(["Claude"]);
  await page.locator(".sd-pos.is-open textarea").fill("Please wait long, why is my stop there?"); // the stand-in takes 30 s
  await page.locator(".sd-pos.is-open button[type='submit']").click();
  await expect(page.locator(".sd-pos.is-open .review-msg.thinking")).toBeVisible();
  await page.waitForTimeout(1500); // his words are on the server, Claude still answers
  await page.reload();
  await openDay(page, cid, rid);
  await expect(page.locator(".sd-pos.is-open .review-msg.trader .txt")).toContainText(["Please wait long, why is my stop there?"]);
  await expect(page.locator(".sd-pos.is-open .review-msg.thinking")).toBeVisible(); // the reply is still coming
  await expect(page.locator(".sd-pos.is-open .review-msg.thinking .review-stop")).toHaveCount(0);
  await expect(page.locator(".sd-pos.is-open .review-msg:not(.thinking) .who")).toHaveText(["Claude", "You"]); // no reply yet
  await expect(page.locator(".sd-pos.is-open .review-msg:not(.thinking) .who")).toHaveText(["Claude", "You", "Claude"], { timeout: 60000 });
  await expect(page.locator(".sd-pos.is-open .review-msg.thinking")).toHaveCount(0); // the reply in, the waiting line gone
});
