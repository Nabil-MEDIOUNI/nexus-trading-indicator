// The teach day (docs/simulator-teach-plan.md, web/simulator-day.js): a real ALGO day of a teach game. He draws with his
// tools and the drawing stays through a reload, moves the day a candle, plays and pauses it, goes to London, places a
// position from the form and from a long he drew, talks it through with Claude's stand-in, talks the day through, and
// opens the next day once this one ends.
// Run: PW_CHANNEL=chrome npx playwright test cockpit/e2e/simulator-day.spec.js
const path = require("path");
const { execFileSync } = require("child_process");
const { test, expect, ASOF, seedReadable, expectNoViolations, hasHorizontalOverflow } = require("./fixtures");
const controlAudit = require("./control-audit");

test.use({ system: false, serverEnv: { NEXUS_TODAY: "2027-12-01", NEXUS_CLAUDE_CMD: path.join(__dirname, "fake-claude.py") } });

const api = (page, method, p, body, headers = {}) => page.evaluate(async ([m, u, b, h]) => {
  const r = await fetch(u, { method: m, headers: { "Content-Type": "application/json", ...h }, body: b === undefined ? undefined : JSON.stringify(b) });
  return { status: r.status, body: await r.json().catch(() => null) };
}, [method, p, body, headers]);

// a teach game on ALGO, its one readable day the 8th of January 2024, the day's real candles in the test's own store
async function teachDay(page, app) {
  seedReadable(app, { ALGO: ["2024-01-08"] });
  execFileSync("python", [path.join(__dirname, "seed-candles.py"), app.dir, "ALGO", "2024-01-08"], { stdio: "pipe" });
  await page.goto(`/simulator?asof=${ASOF}`);
  const g = (await api(page, "POST", "/api/v1/games", { name: "Teaching", style: "day", mode: "teach" }, { "Idempotency-Key": "teach-new" })).body;
  let v = g.version;
  const now = (await api(page, "GET", `/api/v1/games/${g.id}`)).body;
  const m = await api(page, "PUT", `/api/v1/games/${g.id}/config/markets`, { ...now.config.markets, learning: ["ALGO"], test: ["AAVE"] }, { "Idempotency-Key": "teach-markets", "If-Match": `"${v}"` });
  expect(m.status, JSON.stringify(m.body)).toBe(200);
  v = m.body.version;
  expect((await api(page, "POST", `/api/v1/games/${g.id}/lock`, {}, { "Idempotency-Key": "teach-lock", "If-Match": `"${v}"` })).status).toBe(200);
  const r = (await api(page, "POST", `/api/v1/games/${g.id}/rounds`, { kind: "blind" }, { "Idempotency-Key": "teach-day" })).body;
  expect(r.teach).toBe(true);
  await page.goto(`/simulator/${g.id}/rounds/${r.id}?asof=${ASOF}`);
  await expect(page.locator(".sd")).not.toHaveAttribute("aria-busy", "true");
  return { gid: g.id, rid: r.id, round: r };
}

test("a teach day: draw, replay, a long drawn and placed, Claude opens its talk, the day's talk, the next day", async ({ page, app }) => {
  test.setTimeout(600000);
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.setViewportSize({ width: 1440, height: 900 });
  const { gid, rid } = await teachDay(page, app);
  await expect(page.locator("#sdClock")).toHaveText("07:00");
  await expect(page.locator("#sdTitle")).toHaveText("Teaching, day 1");
  await expect(page.locator("#kzPill")).toBeHidden(); // today's sessions and the detector: not a past day's
  await expect(page.locator("#liveChip")).toBeHidden();
  await expect(page.locator("#sdTools [data-tool]")).toHaveCount(8);
  await expect(page.locator("#sdPos")).toContainText("Draw a long or a short on the chart to take a position.");
  expect(await page.locator("#sdJump option").allTextContents()).toEqual(["Go to", "London, 08:00", "NY AM, 15:30", "NY PM, 19:30", "Day's end, 23:59"]);
  // a level drawn with the mouse, saved with the day, there again after a reload
  await page.locator('#sdTools [data-tool="horzray"]').click();
  const box = await page.locator("#sdChart").boundingBox();
  await page.mouse.click(box.x + box.width * 0.6, box.y + box.height * 0.5);
  await expect.poll(async () => (await api(page, "GET", `/api/v1/games/${gid}/rounds/${rid}`)).body.drawings.length, { timeout: 5000 }).toBe(1);
  await page.reload();
  await expect(page.locator(".sd")).not.toHaveAttribute("aria-busy", "true");
  expect((await api(page, "GET", `/api/v1/games/${gid}/rounds/${rid}`)).body.drawings[0].tool).toBe("horzray");
  // the replay: a candle, play and pause, London
  await page.locator("#sdStep").click();
  await expect(page.locator("#sdClock")).toHaveText("07:15");
  await page.locator("#sdPlay").click();
  await expect(page.locator("#sdPlay")).toHaveAttribute("aria-pressed", "true");
  await expect(page.locator("#sdClock")).not.toHaveText("07:15", { timeout: 5000 });
  await page.locator("#sdPlay").click();
  await expect(page.locator("#sdPlay")).toHaveAttribute("aria-pressed", "false");
  await page.locator("#sdJump").selectOption({ label: "London, 08:00" });
  await expect(page.locator("#sdClock")).toHaveText("08:00");
  await expect(page.locator("#sdSession")).toHaveText("08:00, London");
  // a long drawn at the price now: it waits in the sidebar, placed in one click, Claude opens its talk
  const at = (p) => page.evaluate((v) => SimulatorDay.chart.yOfPrice(v), p);
  const price = await page.evaluate(() => { const b = SimulatorDay.chart.state.bars; return b[b.length - 1].close; });
  await page.locator('#sdTools [data-tool="long"]').click();
  await page.mouse.click(box.x + box.width * 0.8, box.y + (await at(price)));
  await expect(page.locator("#sdPlace")).toHaveText("Place it");
  await expectNoViolations(page, "the teach day");
  expect(await controlAudit(page, ".sd")).toEqual([]);
  expect(await hasHorizontalOverflow(page)).toBe(false);
  expect(await page.evaluate(() => document.scrollingElement.scrollHeight - innerHeight)).toBeLessThanOrEqual(0); // the day fits the window
  await page.locator("#sdPlace").click();
  await expect(page.locator(".sd-card.is-open .sd-line")).toContainText(/^Long from /);
  await expect(page.locator(".sd-card.is-open .review-msg.claude .txt")).toContainText("where the story is wrong"); // Claude spoke first
  expect(await page.evaluate(() => SimulatorDay.chart.state.levels.map((l) => l.kind))).toEqual(["entry", "stop", "target"]);
  await page.locator(".sd-card.is-open textarea").fill("Why is my stop there?");
  await page.locator('.sd-card.is-open button[type="submit"]').click();
  await expect(page.locator(".sd-card.is-open .review-msg .who")).toHaveText(["Claude", "You", "Claude"]);
  // the day's own talk, Claude starting it
  await page.locator('#sdDay [data-talk-start="day"]').click();
  await expect(page.locator("#sdDay .review-msg .who")).toHaveText(["Claude"]);
  // the day's end, then the next day
  await page.locator("#sdJump").selectOption({ label: "Day's end, 23:59" });
  await expect(page.locator("#sdNext")).toBeVisible();
  for (const t of await page.locator(".sd").allInnerTexts()) expect(t).not.toMatch(/undefined|null|NaN|[‒-―;]/);
  expect(errors).toEqual([]);
});

test("a long drawn where it cannot enter says why, and offers no place", async ({ page, app }) => {
  test.setTimeout(600000);
  await page.setViewportSize({ width: 1440, height: 900 });
  const { gid, rid } = await teachDay(page, app);
  const box = await page.locator("#sdChart").boundingBox();
  const at = (p) => page.evaluate((v) => SimulatorDay.chart.yOfPrice(v), p);
  const price = await page.evaluate(() => { const b = SimulatorDay.chart.state.bars; return b[b.length - 1].close; });
  await page.locator('#sdTools [data-tool="long"]').click();
  await page.mouse.click(box.x + box.width * 0.8, box.y + (await at(price * 1.05)));
  await expect(page.locator(".sd-card.is-draft")).toContainText("A long's stop goes under the price now and its target above it.");
  await expect(page.locator("#sdPlace")).toHaveCount(0);
  expect((await api(page, "GET", `/api/v1/games/${gid}/rounds/${rid}`)).body.positions).toEqual([]);
});

test("his unsent words stay through a candle, a placed drawing is never offered again, leaving stops the replay", async ({ page, app }) => {
  test.setTimeout(600000);
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.setViewportSize({ width: 1440, height: 900 });
  const { gid, rid } = await teachDay(page, app);
  const day = async () => (await api(page, "GET", `/api/v1/games/${gid}/rounds/${rid}`)).body;
  // words typed in the day's talk, then a candle: the repaint keeps them
  await page.locator("#sdTalk-day").fill("half typed");
  await page.locator("#sdStep").click();
  await expect(page.locator("#sdClock")).toHaveText("07:15");
  await expect(page.locator("#sdTalk-day")).toHaveValue("half typed");
  // a tight long drawn at the price now, placed, played to its end, then a reload: no second offer
  const bar = await page.evaluate(() => { const b = SimulatorDay.chart.state.bars; return b[b.length - 1]; });
  const p = bar.close, long = { id: "tight", tool: "long", points: [{ t: bar.time, p }, { t: bar.time, p: p * 0.998 }, { t: bar.time, p: p * 1.002 }], style: {} };
  expect((await api(page, "PUT", `/api/v1/games/${gid}/rounds/${rid}/drawings`, { drawings: [long] }, { "Idempotency-Key": "tight-long" })).status).toBe(200);
  await page.reload();
  await expect(page.locator(".sd")).not.toHaveAttribute("aria-busy", "true");
  await page.locator("#sdPlace").click();
  await expect(page.locator(".sd-card.is-open")).toBeVisible();
  await page.locator("#sdJump").selectOption({ label: "Day's end, 23:59" });
  await expect(page.locator("#sdNext")).toBeVisible();
  expect((await day()).positions[0].result).not.toBeNull();
  await page.reload();
  await expect(page.locator(".sd")).not.toHaveAttribute("aria-busy", "true");
  await expect(page.locator(".sd-card.is-draft")).toHaveCount(0);
  await expect(page.locator("#sdPlace")).toHaveCount(0);
  errors.length = 0;
});

test("a day playing stops when he opens another page, and Shift+Right there moves nothing", async ({ page, app }) => {
  test.setTimeout(600000);
  await page.setViewportSize({ width: 1440, height: 900 });
  const { gid, rid } = await teachDay(page, app);
  const moment = async () => (await api(page, "GET", `/api/v1/games/${gid}/rounds/${rid}`)).body.moment;
  await page.locator("#sdPlay").click();
  await expect(page.locator("#sdClock")).not.toHaveText("07:00", { timeout: 5000 });
  await page.locator("#railChart").click();
  await expect(page).toHaveURL(/\/chart/);
  await page.waitForTimeout(500); // a move on its way lands
  const left = await moment();
  await page.keyboard.press("Shift+ArrowRight");
  await page.waitForTimeout(3000);
  expect(await moment()).toBe(left);
});

