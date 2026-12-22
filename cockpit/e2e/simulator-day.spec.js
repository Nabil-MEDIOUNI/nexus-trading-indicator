// A day of a simulation (docs/simulator-design.md, web/simulator-day.js) on the Chart page's own chart (ChartView.openDay): a
// real ALGO day, blind. The replay's Back is free and never moves the day, Forward and Play past the day's moment move it on
// the server, Now and the sessions go where they say. A long drawn on the chart is placed in one click and Claude's stand-in
// opens its talk. The day's talk opens once something is drawn. Nothing on screen names the coin or the date. Leaving gives
// the Chart page back its own chart.
// Run: PW_CHANNEL=chrome npx playwright test cockpit/e2e/simulator-day.spec.js
const path = require("path");
const { test, expect, ASOF, expectNoViolations, hasHorizontalOverflow } = require("./fixtures");
const controlAudit = require("./control-audit");
const { api, oneDay, newCourse, openDay, day, createOnPage, writeIdea } = require("./simulator-helpers");
const { layoutProblems } = require("./layout-rules");
// the day's side held to the layout rules at a stage of the walk (the old plan (git 118643b9^), phase 10)
const held = async (page, at) => expect(await layoutProblems(page, "#simDetail"), at).toEqual([]);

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
  test.setTimeout(120000);
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.setViewportSize({ width: 1440, height: 900 });
  oneDay(app);
  await page.goto(`/simulator?asof=${ASOF}`);
  const { cid, rid, round } = await newCourse(page);
  await openDay(page, cid, rid);
  await expect(page.locator("#rpTime")).toHaveText(/^\w{3} 00:00$/);
  expect(await shown(page)).toBe(round.moment);
  // Forward at the edge: the day moves a candle on the server
  await page.locator("#rpStep").click();
  await expect.poll(() => day(page, cid, rid).then((d) => d.moment)).toBe(round.moment + Q);
  await expect(page.locator("#rpTime")).toHaveText(/00:15$/);
  await page.keyboard.press("Shift+ArrowRight");
  await expect(page.locator("#rpTime")).toHaveText(/00:30$/);
  // Back twice: earlier candles, the day stays where it was
  await page.locator("#rpBack").click();
  await page.locator("#rpBack").click();
  await expect(page.locator("#rpTime")).toHaveText(/00:00$/);
  await expect(page.locator("#sdWhen")).toHaveText(/looking back/);
  expect((await day(page, cid, rid)).moment).toBe(round.moment + 2 * Q);
  // Forward inside what was seen: free
  await page.locator("#rpStep").click();
  await expect(page.locator("#rpTime")).toHaveText(/00:15$/);
  expect((await day(page, cid, rid)).moment).toBe(round.moment + 2 * Q);
  // back to the latest candle: shown only while he looks back
  await expect(page.locator("#rpExit")).toBeVisible();
  await page.locator("#rpExit").click();
  await expect(page.locator("#rpExit")).toBeHidden();
  await expect(page.locator("#rpTime")).toHaveText(/00:30$/);
  await expect(page.locator("#sdWhen")).not.toHaveText(/looking back/);
  // the sessions: London moves the day there
  await page.locator("#rpMoments").click();
  await expect(page.locator("#rpMomentsMenu .menu-item")).toHaveText([/^Asia\s*02:00$/, /^London\s*08:00$/, /^After London\s*11:00$/, /^NY AM\s*15:30$/, /^NY midday\s*17:00$/, /^NY PM\s*19:30$/, /^After NY PM\s*22:00$/, /^The day's end\s*23:59$/]); // a course made without his sessions: all five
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
  // Play at 10 a second for two seconds: the day keeps up, the pause lands on its edge. From New York AM: ALGO had no
  // trade from 09:00 to 12:00 that day, and a quiet stretch has its own test (fix-002), so this one plays traded candles
  await page.locator("#rpMoments").click();
  await page.locator("#rpMomentsMenu .menu-item", { hasText: /^NY AM/ }).click();
  await expect(page.locator("#rpTime")).toHaveText(/15:30$/);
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
  test.setTimeout(120000);
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.setViewportSize({ width: 1440, height: 900 });
  oneDay(app);
  await page.goto(`/simulator?asof=${ASOF}`);
  const { cid, rid } = await newCourse(page);
  await openDay(page, cid, rid);
  await expect(page.locator("#sdDay")).toBeHidden(); // the talk starts once he has drawn something
  await expect(page.locator("#sdPos .review-nopos")).toContainText("Draw a long or a short on the chart where you would take it");
  await drawLong(page);
  await expect(page.locator("#sdGo")).toHaveText("Go");
  await expect(page.locator(".sd-pos.is-draft")).toContainText("It enters at the price now"); // drawn at the latest candle: no plan to wait for
  await page.locator(".sd-grade [data-grade=A]").click();
  await expect(page.locator(".sd-grade [data-grade=A]")).toHaveAttribute("aria-pressed", "true");
  await expect(page.locator("#sdDay")).toBeVisible();
  await expectNoViolations(page, "a day with a long drawn");
  expect(await controlAudit(page, "#simDetail")).toEqual([]);
  expect(await hasHorizontalOverflow(page)).toBe(false);
  await page.locator("#sdGo").click();
  await expect(page.locator(".sd-pos.is-open .sd-line")).toContainText(/^Buy/);
  await expect(page.locator(".sd-pos.is-open .sd-nums")).toContainText("Your grade");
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
  await expect(page.locator("#sdGo")).toHaveCount(0);
  expect(errors).toEqual([]);
});

test("a whole window by the keys: step, a short then a long at the price now, a grade, and Go", async ({ page, app }) => {
  test.setTimeout(150000);
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.setViewportSize({ width: 1440, height: 900 });
  oneDay(app);
  await page.goto(`/simulator?asof=${ASOF}`);
  const { cid, rid, round } = await newCourse(page);
  await openDay(page, cid, rid);
  await page.locator("body").click({ position: { x: 2, y: 2 } }).catch(() => {}); // the keys from the page, no field holding them
  await page.keyboard.press("Shift+ArrowRight"); // step
  await expect.poll(() => day(page, cid, rid).then((d) => d.moment)).toBe(round.moment + Q);
  await page.keyboard.press("s");
  await expect(page.locator(".sd-pos.is-draft .sd-line")).toContainText(/^Sell/);
  await page.keyboard.press("l"); // takes the short's place: one draft, a long
  await expect(page.locator(".sd-pos.is-draft .sd-line")).toContainText(/^Buy/);
  await expect(page.locator(".sd-pos.is-draft")).toHaveCount(1);
  await expect(page.locator(".sd-pos.is-draft")).toContainText("It enters at the price now");
  await page.keyboard.press("b");
  await expect(page.locator(".sd-grade [data-grade=B]")).toHaveAttribute("aria-pressed", "true");
  await page.keyboard.press("Enter"); // Go
  await expect(page.locator(".sd-pos.is-open .sd-line")).toContainText(/^Buy/);
  await expect.poll(() => day(page, cid, rid).then((d) => d.positions.map((x) => [x.side, x.grade]))).toEqual([["long", "B"]]);
  expect(errors).toEqual([]);
});

test("a window of his idea from its card, blind at its open, played by the keys, and Next asks for the next window", async ({ page, app }) => {
  test.setTimeout(150000);
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.setViewportSize({ width: 1440, height: 900 });
  oneDay(app);
  await page.goto(`/simulator?asof=${ASOF}`);
  const made = await api(page, "POST", "/api/v1/courses", { name: "Windows", style: "day", markets: ["ALGO"] }, { "Idempotency-Key": "windows-new" });
  expect(made.status).toBe(201);
  const cid = made.body.id, at = Date.UTC(2024, 0, 8, 7, 15); // 08:15 Berlin on the one readable day, a stretch ALGO traded in
  writeIdea(app, cid, { confirmed: true, counted: [["ALGO", at]] });
  await page.goto(`/simulator/${cid}?asof=${ASOF}`);
  await page.locator("#simIdeas [data-window]").click();
  await expect(page).toHaveURL(new RegExp(`/simulator/${cid}/days/r[0-9]+`));
  const rid = page.url().split("/days/")[1].split("?")[0];
  await openDay(page, cid, rid); // the same day, on the test's clock
  await expect(page.locator("#rpTime")).toHaveText(/08:15$/); // opened at the window, not at the day's start
  const shown = await day(page, cid, rid);
  expect([shown.kind, shown.idea]).toEqual(["window", "i1"]);
  expect(JSON.stringify(shown)).not.toContain("ALGO"); // blind
  await page.locator("body").click({ position: { x: 2, y: 2 } }).catch(() => {});
  await page.keyboard.press("Shift+ArrowRight");
  await expect.poll(() => day(page, cid, rid).then((d) => d.moment)).toBe(shown.moment + Q);
  await page.keyboard.press("s");
  await expect(page.locator(".sd-pos.is-draft .sd-line")).toContainText(/^Sell/);
  await page.keyboard.press("a");
  await expect(page.locator(".sd-grade [data-grade=A]")).toHaveAttribute("aria-pressed", "true");
  await page.keyboard.press("Enter");
  await expect.poll(() => day(page, cid, rid).then((d) => d.positions.map((x) => [x.side, x.grade]))).toEqual([["short", "A"]]);
  // the day ended, Next asks for the next window of the idea: this one had one, so none is left, and it says so
  const d0 = await day(page, cid, rid);
  expect((await api(page, "POST", `/api/v1/courses/${cid}/rounds/${rid}/moves`, { to: d0.end }, { "Idempotency-Key": "windows-move" })).status).toBe(200);
  expect((await api(page, "POST", `/api/v1/courses/${cid}/rounds/${rid}/positions/${d0.positions[0].id}/submit`, {}, { "Idempotency-Key": "windows-submit" })).status).toBe(200);
  const ended = await api(page, "POST", `/api/v1/courses/${cid}/rounds/${rid}/end`, {}, { "Idempotency-Key": "windows-end" });
  expect(ended.status, JSON.stringify(ended.body)).toBe(200);
  const next = await api(page, "POST", `/api/v1/courses/${cid}/rounds`, { kind: "window", idea: "i1" }, { "Idempotency-Key": "windows-next" });
  expect([next.status, next.body.detail]).toEqual([409, "This idea has no window left on a day you have not seen. Trade a blind day, or count another idea."]);
  expect(errors).toEqual([]);
});

test("a step into a quiet stretch stands at the day's latest candle, so the keys still take a trade", async ({ page, app }) => {
  test.setTimeout(120000);
  await page.setViewportSize({ width: 1440, height: 900 });
  oneDay(app);
  await page.goto(`/simulator?asof=${ASOF}`);
  const { cid, rid, round } = await newCourse(page, "Quiet");
  // ALGO had no trade from 09:00 to 11:00 Berlin on its day: the day moved to 09:30, inside that stretch
  expect((await api(page, "POST", `/api/v1/courses/${cid}/rounds/${rid}/moves`, { to: round.moment + 9.5 * 3600000 }, { "Idempotency-Key": "quiet-move" })).status).toBe(200);
  await openDay(page, cid, rid);
  await page.locator("body").click({ position: { x: 2, y: 2 } }).catch(() => {});
  await page.keyboard.press("Shift+ArrowRight");
  await expect.poll(() => day(page, cid, rid).then((d) => d.moment)).toBe(round.moment + 9.5 * 3600000 + Q);
  await expect.poll(() => page.evaluate(() => ChartView.chart.replay.state().atEnd)).toBe(true); // at its latest candle, not looking back
  await expect(page.locator("#sdWhen")).not.toHaveText(/looking back/);
  await page.keyboard.press("l");
  await expect(page.locator(".sd-pos.is-draft .sd-line")).toContainText(/^Buy/);
});

test("his why before Go is read as claims beside the chart's values, and a disagreement is settled one of three ways", async ({ page, app }) => {
  test.setTimeout(120000);
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.setViewportSize({ width: 1440, height: 900 });
  oneDay(app);
  await page.goto(`/simulator?asof=${ASOF}`);
  const { cid, rid } = await newCourse(page, "Why");
  await openDay(page, cid, rid);
  await drawLong(page); // the tool's own long: its target 1.5R
  await page.locator(".sd-grade [data-grade=A]").click();
  await page.locator("#sdWhy").fill("Target 3R. I felt good about it.");
  await page.locator("#sdGo").click();
  const claims = page.locator("#sdPos .sd-claims > li");
  await expect(claims).toHaveCount(2);
  await expect(claims.nth(0)).toContainText("Read as a target.");
  await expect(claims.nth(0)).toContainText("The chart differs: target 1.5R.");
  await expect(claims.nth(1)).toContainText("Not read as a claim.");
  await expect(page.locator("#sdPos .sd-claims [data-outcome]")).toHaveText(["I misread", "The engine is wrong", "We mean different things"]);
  await held(page, "the claims with their outcome buttons");
  if (process.env.SHOT) await page.locator("#simDetail").screenshot({ path: process.env.SHOT });
  await page.locator("#sdPos [data-outcome=meaning]").click();
  await expect(page.locator("#sdAsk")).toBeFocused();
  await page.locator("#sdAsk").fill("a target past the next level, not an R");
  await page.locator("#sdPos .sd-claims button[type=submit]").click();
  await expect(claims.nth(0)).toContainText("You said: We mean different things, a target past the next level, not an R.");
  await expect(page.locator("#sdPos .sd-claims [data-outcome]")).toHaveCount(0);
  const d = await day(page, cid, rid);
  expect([d.whys.length, d.whys[0].outcomes["0"].outcome, d.positions.length]).toEqual([1, "meaning", 1]);
  expect(errors).toEqual([]);
});

test("with Claude off a whole day is done: claims picked from lists, checked, no talk, the trade submitted, the day ended", async ({ page, app }) => {
  test.setTimeout(150000);
  const errors = [], talks = [];
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("request", (r) => { if (/\/talk$/.test(new URL(r.url()).pathname)) talks.push(r.url()); });
  await page.setViewportSize({ width: 1440, height: 900 });
  oneDay(app);
  await page.goto(`/simulator?asof=${ASOF}`);
  expect((await api(page, "POST", "/api/settings", { claude: false })).status).toBe(200);
  const { cid, rid } = await newCourse(page, "No AI");
  await openDay(page, cid, rid);
  await drawLong(page);
  await expect(page.locator("#sdWhy")).toHaveCount(0);
  await expect(page.locator(".sd-pick legend")).toHaveText("Your claims");
  await page.locator("#sdPickAdd").click(); // a bias, as the lists stand: 5m swing is bullish
  await page.locator("#sdPickType").selectOption("target");
  await page.locator(".sd-pick [data-pick=R]").selectOption("1.5R");
  await page.locator("#sdPickAdd").click();
  await expect(page.locator(".sd-pick .sd-claims > li p:first-child")).toHaveText(["5m swing is bullish.", "Target 1.5R."]);
  await held(page, "the claims picked from lists");
  await page.locator(".sd-grade [data-grade=B]").click();
  await page.locator("#sdGo").click();
  await expect(page.locator(".sd-pos.is-open")).toHaveCount(1);
  const claims = page.locator("#sdPos .sd-whys .sd-claims > li");
  await expect(claims).toHaveCount(2);
  await expect(claims.nth(0)).toContainText("Read as a bias. The chart cannot check this."); // no history on a test server
  await expect(claims.nth(1)).toContainText("Read as a target. The chart agrees: target 1.5R.");
  await expect(page.locator(".sd-pos.is-open")).toContainText("Claude is off in Settings.");
  expect(talks).toEqual([]); // the page asked Claude nothing
  const off = await api(page, "POST", `/api/v1/courses/${cid}/rounds/${rid}/talk`, { start: true, id: (await day(page, cid, rid)).positions[0].id }, { "Idempotency-Key": "noai-talk" });
  expect([off.status, off.body.type]).toEqual([409, "/api/v1/problems/claude-off"]);
  // the rest of the day by the API, as a batch plays it: to its last minute, submitted, ended
  const d = await day(page, cid, rid);
  expect((await api(page, "POST", `/api/v1/courses/${cid}/rounds/${rid}/moves`, { to: d.end }, { "Idempotency-Key": "noai-move" })).status).toBe(200);
  expect((await api(page, "POST", `/api/v1/courses/${cid}/rounds/${rid}/positions/${d.positions[0].id}/submit`, {}, { "Idempotency-Key": "noai-submit" })).status).toBe(200);
  expect((await api(page, "POST", `/api/v1/courses/${cid}/rounds/${rid}/end`, {}, { "Idempotency-Key": "noai-end" })).status).toBe(200);
  expect((await day(page, cid, rid)).status).toBe("done");
  expect(errors).toEqual([]);
});

test("a day skipped by the keys: x is No trade today, its reason typed, Tab to its button, Enter", async ({ page, app }) => {
  test.setTimeout(120000);
  await page.setViewportSize({ width: 1440, height: 900 });
  oneDay(app);
  await page.goto(`/simulator?asof=${ASOF}`);
  const { cid, rid } = await newCourse(page, "Keys");
  await openDay(page, cid, rid);
  await page.locator("body").click({ position: { x: 2, y: 2 } }).catch(() => {});
  await page.keyboard.press("x");
  await expect(page.locator("#sdAsk")).toBeFocused();
  await page.keyboard.press("l"); // typed into his reason, never a long
  await expect(page.locator(".sd-pos.is-draft")).toHaveCount(0);
  await page.keyboard.type("othing clean");
  await page.keyboard.press("Tab");
  await page.keyboard.press("Enter");
  await expect.poll(() => day(page, cid, rid).then((d) => [d.status, d.pass])).toEqual(["done", true]);
  await expect(page.locator(".sd-done-h")).toHaveText("No trade today");
});

test("looking back, a drawn long waits for Now, the day's talk opens with Claude, unsent words stay through a candle", async ({ page, app }) => {
  test.setTimeout(120000);
  await page.setViewportSize({ width: 1440, height: 900 });
  oneDay(app);
  await page.goto(`/simulator?asof=${ASOF}`);
  const { cid, rid } = await newCourse(page);
  await openDay(page, cid, rid);
  await page.locator("#rpStep").click();
  await expect(page.locator("#rpTime")).toHaveText(/00:15$/);
  await page.locator("#rpBack").click();
  await expect(page.locator("#sdWhen")).toHaveText(/looking back/);
  await drawLong(page);
  await expect(page.locator(".sd-pos.is-draft")).toContainText("You are looking back at 00:00.");
  await expect(page.locator("#sdGo")).toHaveCount(0);
  await page.locator("#sdNow").click();
  await expect(page.locator("#rpTime")).toHaveText(/00:15$/);
  await expect(page.locator(".sd-pos.is-draft")).not.toContainText("looking back");
  // the day's talk: Claude starts it, his unsent words stay through a step
  await page.locator('#sdDay [data-talk-start="day"]').click();
  await expect(page.locator("#sdDay .review-msg .who")).toHaveText(["Claude"]);
  await page.locator("#sdTalk-day").fill("half typed");
  await page.locator("#rpStep").click();
  await expect(page.locator("#rpTime")).toHaveText(/00:30$/);
  await expect(page.locator("#sdTalk-day")).toHaveValue("half typed");
  expect((await day(page, cid, rid)).positions).toEqual([]);
});

test("a day names no coin and no date anywhere, and leaving it gives the Chart page its own chart back", async ({ page, app }) => {
  test.setTimeout(120000);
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
  test.setTimeout(120000);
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

test("two tabs of one day: the one left behind is told the day moved on and reloads it, nothing placed twice", async ({ page, app, context }) => {
  test.setTimeout(120000);
  await page.setViewportSize({ width: 1440, height: 900 });
  oneDay(app);
  await page.goto(`/simulator?asof=${ASOF}`);
  const { cid, rid, round } = await newCourse(page);
  await openDay(page, cid, rid);
  const other = await context.newPage();
  await other.setViewportSize({ width: 1440, height: 900 });
  await openDay(other, cid, rid);
  expect((await api(other, "POST", `/api/v1/courses/${cid}/rounds/${rid}/moves`, { to: round.moment + 30 * 60000 }, { "Idempotency-Key": "tab-b" })).status).toBe(200);
  await drawLong(page); // the first tab still stands at 00:00
  await page.locator("#sdGo").click();
  await expect(page.locator("#sdErr")).toContainText("Another tab moved this day on.");
  expect((await day(page, cid, rid)).positions).toEqual([]);
  await page.locator("#sdReload").click();
  await expect(page.locator("#sdWhen")).toHaveText(/00:30/);
  await other.close();
});

test("a reload while Claude answers keeps his words and shows the reply when it comes", async ({ page, app }) => {
  test.setTimeout(120000);
  await page.setViewportSize({ width: 1440, height: 900 });
  oneDay(app);
  await page.goto(`/simulator?asof=${ASOF}`);
  const { cid, rid } = await newCourse(page);
  await openDay(page, cid, rid);
  await drawLong(page);
  await page.locator("#sdGo").click();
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

test("a trade is finished before the next: a cancelled plan says why, Submit the trade ends it, then the next can be drawn", async ({ page, app }) => {
  test.setTimeout(300000);
  oneDay(app);
  await page.goto(`/simulator?asof=${ASOF}`);
  const { cid, rid, round } = await newCourse(page, "One at a time");
  const base = `/api/v1/courses/${cid}/rounds/${rid}`, k = (s) => ({ "Idempotency-Key": `oat-${s}` });
  // a plan far under the price, then withdrawn: the page has no way to plan with an entry yet, so the request is made by hand
  const p = await api(page, "POST", `${base}/positions`, { side: "long", entry: 90, stop: 85, target: 110, at: round.moment, grade: "B" }, k("p"));
  expect(p.status, JSON.stringify(p.body)).toBe(201);
  const x = await api(page, "POST", `${base}/positions/${p.body.positions[0].id}/cancel`, { why: "The level broke before the price came.", at: round.moment }, k("x"));
  expect(x.status, JSON.stringify(x.body)).toBe(200);
  await openDay(page, cid, rid);
  const pos = page.locator("#sdPos .sd-pos");
  await expect(pos.locator("summary")).toContainText("cancelled before the fill");
  await expect(pos).toContainText("What broke it: The level broke before the price came.");
  await expect(page.locator("#sdPos [data-tool]")).toHaveCount(0); // the next trade is not offered yet
  await pos.getByRole("button", { name: "Submit the trade" }).click();
  await expect(page.locator("#sdPos [data-submit]")).toHaveCount(0);
  await expect(page.locator("#sdPos [data-tool]")).toHaveCount(2); // Draw a long, Draw a short
  expect((await day(page, cid, rid)).positions[0].submitted).toBe(true);
});

// a long drawn with the mouse under the price now: its entry where clicked, a plan that waits for the price to come down
async function drawLongUnder(page, part) {
  const box = await page.locator("#cvChart").boundingBox();
  const y = await page.evaluate((k) => { const b = ChartView.chart.state.bars; return ChartView.chart.yOfPrice(b[b.length - 1].close * k); }, part);
  await page.locator("#sdPos [data-tool='long']").click();
  await page.mouse.click(box.x + box.width * 0.7, box.y + y);
}

test("from New simulation through a day of several trades to the saved day: a plan changed and cancelled, a trade taken, a note, the day ended and edited", async ({ page, app }) => {
  test.setTimeout(240000);
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.setViewportSize({ width: 1440, height: 900 });
  oneDay(app);
  await page.goto(`/simulator/new?asof=${ASOF}`);
  await createOnPage(page, "Simulation A");
  await expect(page).toHaveURL(/\/simulator\/c_[a-z0-9]+\/days\/r\d+/);
  const [, cid, rid] = page.url().match(/simulator\/(c_[a-z0-9]+)\/days\/(r\d+)/);
  await openDay(page, cid, rid);
  const pos = page.locator("#sdPos");
  await expect(pos.getByRole("button", { name: "No trade today" })).toBeVisible();
  await expect(pos.getByRole("button", { name: "I know this day" })).toBeVisible();

  // 1. a plan under the price: it waits, with his grade
  await drawLongUnder(page, 0.996);
  await expect(pos.locator(".is-draft")).toContainText("The entry waits for it to come down to");
  await pos.locator("[data-grade=B]").click();
  await pos.locator("#sdGo").click();
  const open = pos.locator(".sd-pos.is-open");
  await expect(open.locator(".sd-line")).toContainText(/^Buy\s*Order placed 00:00/);
  await expect(open.locator(".sd-nums")).toContainText("Your grade");
  await expect(open.locator(".review-msg .who")).toHaveText(["Claude"]); // Claude opens the story
  await held(page, "a plan placed");
  const first = (await day(page, cid, rid)).positions[0];
  expect([first.plan, first.grade, first.fill]).toEqual([true, "B", null]);
  // a reload after Go: the plan is there, nothing is offered twice
  await page.reload();
  await openDay(page, cid, rid);
  await expect(open).toHaveCount(1);
  await expect(pos.locator(".is-draft, [data-tool]")).toHaveCount(0);

  // 2. the plan changed: the earlier one is kept
  await open.getByRole("button", { name: "Change the plan" }).click();
  const entry = open.locator(".sd-change input[name=entry]");
  await entry.fill(String(Math.round(first.entry * 0.999 * 1e4) / 1e4));
  await open.locator(".sd-change button[type=submit]").click();
  await expect(open).toContainText("An earlier one: entry");
  await held(page, "a plan changed");
  expect((await day(page, cid, rid)).positions[0].earlier.length).toBe(1);

  // 3. the plan cancelled with what broke it, then submitted: only then is another trade offered
  await open.getByRole("button", { name: "Cancel the plan" }).click();
  await page.locator("#sdAsk").fill("The 15m closed under the level I wanted to hold.");
  await page.locator(".sd-ask button[type=submit]").click();
  const trades = pos.locator(".sd-trades > li");
  await expect(trades).toHaveCount(1);
  await expect(trades.nth(0).locator("summary")).toContainText("cancelled before the fill");
  await expect(trades.nth(0)).toContainText("What broke it: The 15m closed under the level I wanted to hold.");
  await expect(pos.locator("[data-tool]")).toHaveCount(0);
  await trades.nth(0).getByRole("button", { name: "Submit the trade" }).click();
  await expect(pos.locator(".review-nopos")).toContainText("Another trade this day.");
  await expect(pos.getByRole("button", { name: "End the day" })).toBeVisible();
  await expect(pos.getByRole("button", { name: "No trade today" })).toHaveCount(0); // a day with a plan made is not a pass
  await held(page, "a trade submitted");

  // 4. a second trade at the price now, its own story, which knows the first
  await drawLong(page);
  await expect(pos.locator(".is-draft")).toContainText("It enters at the price now");
  await pos.locator("#sdGo").click();
  await expect(open.locator(".review-msg .who")).toHaveText(["Claude"]);
  await open.locator("textarea").fill("Same idea, entered at the market.");
  await open.locator(".sd-talk button[type=submit]").click();
  await expect(open.locator(".review-msg .who")).toHaveText(["Claude", "You", "Claude"]);
  // the day played to its last minute: the trade has its outcome
  await page.locator("#rpMoments").click();
  await page.locator("#rpMomentsMenu .menu-item", { hasText: /^The day's end/ }).click();
  await expect(trades).toHaveCount(2);
  await expect(trades.nth(1)).toContainText("Earlier today, Claude has these: 1 Buy, cancelled before the fill.");
  await held(page, "two trades");
  await expect(pos.getByRole("button", { name: "End the day" })).toBeDisabled(); // a trade is not submitted yet

  // 5. a trade seen afterwards: kept, never counted
  await page.locator("#sdHind [data-ask=note]").click();
  await page.locator("#sdAsk").fill("11:00 looked like a buy too, I saw it after.");
  await page.locator(".sd-ask button[type=submit]").click();
  await expect(page.locator("#sdHind .sd-notes li")).toContainText("11:00 looked like a buy too, I saw it after.");
  await held(page, "a note kept");
  await expect(trades).toHaveCount(2);

  // 6. the trade submitted, the day ended: saved, with its market and its date
  await trades.nth(1).getByRole("button", { name: "Submit the trade" }).click();
  await pos.getByRole("button", { name: "End the day" }).click();
  await expect(page.locator("#sdDone")).toContainText("The day is done");
  await expect(page.locator("#sdKicker")).toHaveText("ALGO, Mon 8 Jan 2024");
  await expect(page.locator("#sdBlind")).toBeHidden();
  await expect(page.locator("#sdDone .sd-figs li b")).toHaveText(["2", "1", /R$/]);
  await expect(page.locator("#sdNext")).toHaveText("Trade day 2");
  await expect(pos.locator("[data-tool], [data-ask], [data-submit], #sdEnd, .sd-ask")).toHaveCount(0); // nothing more is placed on it
  await expect(pos.locator("form.sd-talk")).toHaveCount(2); // each trade's talk can still be finished
  const saved = await day(page, cid, rid);
  expect([saved.status, saved.pass, saved.positions.map((p) => p.submitted), saved.notes.length]).toEqual(["done", false, [true, true], 1]);

  // 7. the saved day edited: the earlier one is kept
  await page.locator("#sdDone [data-ask=edit]").click();
  await page.locator("#sdAsk").fill("Two tries at the same low.");
  await page.locator(".sd-ask button[type=submit]").click();
  await expect(page.locator("#sdDone .sd-reason")).toHaveText("Two tries at the same low.");
  await page.locator("#sdDone [data-ask=edit]").click();
  await page.locator("#sdAsk").fill("Two tries at the same low, the second at the market.");
  await page.locator(".sd-ask button[type=submit]").click();
  await expect(page.locator("#sdDone")).toContainText("An earlier one: Two tries at the same low.");
  await expectNoViolations(page, "a saved day");
  expect(await controlAudit(page, "#simDetail")).toEqual([]);
  expect(await hasHorizontalOverflow(page)).toBe(false);

  await held(page, "the saved day");
  // 8. its simulation's page and the first page say the same
  await page.locator("#sdDone a", { hasText: "Simulation A" }).click();
  await expect(page.locator("#simDays tbody tr th")).toHaveText("Day 1");
  await expect(page.locator("#simDays tbody tr td").first()).toHaveText("Buy"); // one trade: its side. The cancelled plan is a plan, not a trade
  await expect(page.locator("#simCount")).toContainText("1 day traded: 1 trade, 0 passes");
  expect(await layoutProblems(page, "#simulatorBody"), "its simulation's page").toEqual([]);
  expect(errors).toEqual([]);
});

test("no trade today: a pass needs its reason, and a day he knows is set aside and counted nowhere", async ({ page, app }) => {
  test.setTimeout(120000);
  await page.setViewportSize({ width: 1440, height: 900 });
  oneDay(app);
  await page.goto(`/simulator?asof=${ASOF}`);
  const { cid, rid } = await newCourse(page, "Passing");
  await openDay(page, cid, rid);
  const pos = page.locator("#sdPos");
  await pos.getByRole("button", { name: "No trade today" }).click();
  await page.locator(".sd-ask button[type=submit]").click(); // no reason given
  await expect(page.locator("#sdErr")).toHaveText("Say why you made no plan this day.");
  await expect(page.locator("#sdAsk")).toBeVisible(); // the form stays, with his words
  await page.locator("#sdAsk").fill("Half a reason");
  await page.evaluate(() => window.dispatchEvent(new Event("resize"))); // any repaint
  await page.locator("#rpBack, [aria-label='One candle back']").first().click().catch(() => {});
  await expect(page.locator("#sdAsk")).toHaveValue("Half a reason"); // a repaint never wipes what he typed
  await page.locator("#sdAsk").fill("");
  expect((await day(page, cid, rid)).status).toBe("open");
  await pos.getByRole("button", { name: "Back to the chart" }).click();
  await expect(pos.getByRole("button", { name: "No trade today" })).toBeVisible();
  await pos.getByRole("button", { name: "No trade today" }).click();
  await page.locator("#sdAsk").fill("London never took the Asia low, so there was nothing to trade against.");
  await page.locator(".sd-ask button[type=submit]").click();
  await expect(page.locator("#sdDone h4")).toHaveText("No trade today");
  await expect(page.locator("#sdDone .sd-reason")).toHaveText("London never took the Asia low, so there was nothing to trade against.");
  const saved = await day(page, cid, rid);
  expect([saved.status, saved.pass]).toEqual(["done", true]);
  await page.goto(`/simulator/${cid}?asof=${ASOF}`);
  await expect(page.locator("#simCount")).toHaveText("Day trading. 1 day traded: 0 trades, 1 pass");
  expect(await page.locator("#simDays tbody tr").locator("th, td").allInnerTexts()).toEqual(["Day 1", "No trade", "pass"]);
});

test("I know this day: the day is set aside, counted nowhere, and its number goes to the next one", async ({ page, app }) => {
  test.setTimeout(120000);
  await page.setViewportSize({ width: 1440, height: 900 });
  oneDay(app);
  await page.goto(`/simulator?asof=${ASOF}`);
  const { cid, rid } = await newCourse(page, "Known");
  await openDay(page, cid, rid);
  await page.locator("#sdPos").getByRole("button", { name: "I know this day" }).click();
  await expect(page.locator("#sdDone h4")).toHaveText("I know this day");
  await expect(page.locator("#sdKicker")).toHaveText("Hidden market"); // a day set aside never names its market
  await expect(page.locator("#sdPos [data-tool], #sdPos [data-ask], #sdKnown")).toHaveCount(0);
  expect((await day(page, cid, rid)).status).toBe("set aside");
  await page.goto(`/simulator/${cid}?asof=${ASOF}`);
  await expect(page.locator("#simCount")).toHaveText("Day trading. 0 days traded: 0 trades, 0 passes");
  await expect(page.locator("#simDays")).toHaveCount(0);
  await expect(page.locator(".empty-state")).toContainText("No day ended yet");
  await expect(page.locator(".sim-head button.btn")).toHaveText("Trade day 1");
});

test("a day left open is continued as it was: a plan waiting, a reload after Go and during a submit, and the title never names the market", async ({ page, app }) => {
  test.setTimeout(240000);
  await page.setViewportSize({ width: 1440, height: 900 });
  oneDay(app);
  await page.goto(`/simulator?asof=${ASOF}`);
  const { cid, rid, round } = await newCourse(page, "Left open");
  await openDay(page, cid, rid);
  const titles = [await page.title()];
  // Go, and a reload at once: one plan, shown waiting, nothing offered twice
  await drawLongUnder(page, 0.996);
  await page.locator("#sdGo").click();
  await page.reload();
  await openDay(page, cid, rid);
  titles.push(await page.title());
  await expect(page.locator("#sdPos .sd-pos.is-open")).toHaveCount(1);
  await expect(page.locator("#sdPos .is-draft, #sdPos [data-tool]")).toHaveCount(0);
  expect((await day(page, cid, rid)).positions.length).toBe(1);
  // the first page and the simulation's page say where it stands, and Continue opens it as it was
  await page.goto(`/simulator?asof=${ASOF}`);
  await expect(page.locator("#simList .sim-stands")).toHaveText("Day 1 is open, its position placed");
  await page.locator("#simList a", { hasText: "Continue day 1" }).click();
  await expect(page).toHaveURL(new RegExp(`/simulator/${cid}/days/${rid}`));
  await openDay(page, cid, rid);
  await expect(page.locator("#sdPos .sd-pos.is-open .sd-line")).toContainText("Order placed");
  // cancelled, then a reload while its submit is on its way: submitted once, the panel agrees with the server
  await page.locator("#sdPos [data-ask=cancel]").click();
  await page.locator("#sdAsk").fill("The level broke.");
  await page.locator(".sd-ask button[type=submit]").click();
  await expect(page.locator("#sdPos [data-submit]")).toBeVisible();
  await page.locator("#sdPos [data-submit]").click();
  await page.reload();
  await openDay(page, cid, rid);
  titles.push(await page.title());
  const after = await day(page, cid, rid);
  await expect(page.locator("#sdPos [data-submit]")).toHaveCount(after.positions[0].submitted ? 0 : 1);
  expect(after.positions.length).toBe(1);
  // blind all along: no title names the market or the date
  for (const t of titles) expect(t).not.toMatch(/ALGO|2024|Jan/);
  await expect(page.locator("#sdKicker")).toHaveText("Hidden market");
});

test("a drawing made on the day while the server is away is kept through a reload and saved, and one deleted elsewhere never comes back", async ({ page, app }) => {
  test.setTimeout(120000);
  await page.setViewportSize({ width: 1440, height: 900 });
  oneDay(app);
  await page.goto(`/simulator?asof=${ASOF}`);
  const { cid, rid } = await newCourse(page);
  await openDay(page, cid, rid);
  const url = `/api/v1/courses/${cid}/rounds/${rid}/drawings`, rays = async () => (await day(page, cid, rid)).drawings.filter((d) => d.tool === "horzray").map((d) => d.id);
  const own = () => page.evaluate(() => ChartView.tools.list.filter((d) => d.tool === "horzray").map((d) => d.id));
  await page.evaluate(() => { const f = window.fetch; window.fetch = (u, o) => (/\/drawings$/.test(String(u)) && o && o.method && o.method !== "GET" ? Promise.reject(new TypeError("Failed to fetch")) : f.call(window, u, o)); });
  const b = await page.locator("#cvChart").boundingBox();
  await page.locator('#dtBar [data-tool="horzray"]').click(); await page.mouse.click(b.x + b.width * 0.5, b.y + b.height * 0.4);
  await expect.poll(async () => (await own()).length).toBe(1); const [id] = await own();
  await page.waitForTimeout(900); expect(await rays()).toEqual([]);
  await page.goto("about:blank"); await openDay(page, cid, rid);
  await expect.poll(rays).toEqual([id]); expect(await own()).toEqual([id]);
  await expect.poll(() => page.evaluate(() => Object.keys(localStorage).filter((k) => k.startsWith("nexusUnsavedDrawings")).length)).toBe(0);
  // deleted on another device, then an old change of it arrives from a third
  expect((await api(page, "PUT", url, { put: [], drop: [id], ages: { [id]: 0 } }, { "Idempotency-Key": "gone-1" })).status).toBe(200);
  const old = await page.evaluate(() => JSON.parse(JSON.stringify(ChartView.tools.list.find((d) => d.tool === "horzray"))));
  expect((await api(page, "PUT", url, { put: [old], drop: [], ages: { [id]: 3600000 } }, { "Idempotency-Key": "late-1" })).status).toBe(200);
  expect(await rays()).toEqual([]);
});

test("a Simulator day keeps a shape and selected candles with what they hold, and their words and picture name no market and no date", async ({ page, app }) => {
  test.setTimeout(120000);
  await page.setViewportSize({ width: 1440, height: 900 });
  oneDay(app);
  await page.goto(`/simulator?asof=${ASOF}`);
  const { cid, rid } = await newCourse(page);
  await openDay(page, cid, rid);
  const b = await page.locator("#cvChart").boundingBox(), drag = async (t, y1, y2) => { await page.evaluate((t) => ChartView.tools.select(t), t); await page.mouse.move(b.x + b.width * 0.35, b.y + b.height * y1); await page.mouse.down(); await page.mouse.move(b.x + b.width * 0.45, b.y + b.height * y2, { steps: 5 }); await page.mouse.up(); };
  await drag("ellipse", 0.3, 0.4); await drag("select", 0.5, 0.5);
  const l = await page.evaluate(() => JSON.parse(JSON.stringify(ChartView.tools.list.filter((d) => /^(ellipse|select)$/.test(d.tool))))); expect(l.map((d) => d.tool)).toEqual(["ellipse", "select"]);
  await expect.poll(async () => (await day(page, cid, rid)).drawings.filter((d) => d.tool === "select").map((d) => d.run)).toEqual([l[1].run]);
  await page.evaluate(() => { window.__words = []; const f = CanvasRenderingContext2D.prototype.fillText; CanvasRenderingContext2D.prototype.fillText = function (s, ...a) { window.__words.push(String(s)); return f.call(this, s, ...a); }; });
  const said = await page.evaluate(async () => { const d = ChartView.tools.list.find((x) => x.tool === "select"); await ChartShare.make(d); return [ChartShare.textOf(d), window.__words.join(" "), JSON.stringify(ChartShare.facts(d))].join(" "); });
  expect(said).toContain("candles"); expect(said).not.toMatch(/ALGO|2024|\bJan\b/);
  await openDay(page, cid, rid); await expect.poll(() => page.evaluate(() => ChartView.tools.list.filter((d) => /^(ellipse|select)$/.test(d.tool)).map((d) => d.id))).toEqual(l.map((d) => d.id));
});
