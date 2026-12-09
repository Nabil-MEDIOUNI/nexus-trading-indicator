// The Search page (docs/simulator/plan-additions.md A9): ask the history with no simulation open, carry an idea into one.
// Its server reads a split of its own, Study and Check by turns each week, so the page's Study only rule meets real Check
// days of the test history. Run: PW_CHANNEL=chrome npx playwright test cockpit/e2e/search.spec.js
const H = require("./simulator-helpers");
const fs = require("fs");
const os = require("os");
const path = require("path");
const { test, expect, ASOF } = require("./fixtures");
const { post, oneDay, exampleKinds } = require("./simulator-helpers");

// whole UTC weeks from Monday 25 December 2023 to the end of 2027, Study and Check by turns
const DAY = 86400000, WEEK = 7 * DAY, FROM = Date.UTC(2023, 11, 25), iso = (t) => new Date(t).toISOString().slice(0, 10);
const weeks = [];
for (let w = FROM; w < Date.UTC(2028, 0, 3); w += WEEK) weeks.push(w);
const split = { seed: 1, from: iso(FROM), exam: { from: "2030-01-07", to: "2030-07-01" }, buildDay: "2030-07-01", forwardFrom: "2030-07-02", weeks: { study: weeks.filter((_, i) => i % 2 === 0).map(iso), check: weeks.filter((_, i) => i % 2 === 1).map(iso) } };
const file = path.join(fs.mkdtempSync(path.join(os.tmpdir(), "nexus-search-split-")), "split.json");
fs.writeFileSync(file, JSON.stringify(split));
const study = new Set(split.weeks.study), weekOf = (t) => iso(t - ((new Date(t).getUTCDay() + 6) % 7) * DAY - (t % DAY));

test.use({ system: false, serverEnv: { ...H.MACHINE_HISTORY, NEXUS_TODAY: "2027-12-01", NEXUS_SPLIT_FILE: file, NEXUS_CLAUDE_CMD: path.join(__dirname, "fake-claude.py") } });
test.skip(H.NO_HISTORY, H.NO_HISTORY_WHY);

test("the Search page: an idea asked with no simulation, its examples of Study only, a Check moment never charted, carried into a simulation", async ({ page, app }) => {
  test.setTimeout(240000);
  oneDay(app);
  await page.goto(`/simulator?asof=${ASOF}`);
  const target = await post(page, "/api/v1/courses", { name: "Carried here", style: "day", markets: ["ALGO"] }, "carry-new");
  // the rail's Search
  await page.locator("#railSearch").click();
  await expect(page).toHaveURL(/\/search$/);
  await expect(page.locator("#simulatorBody h2").first()).toHaveText("Search");
  await expect(page.locator("#searchSeen")).toContainText("It reads Study only");
  await expect(page.locator("#railSearch")).toHaveAttribute("aria-current", "page");
  // never on his list
  const list = await page.evaluate(() => fetch("/api/v1/courses").then((r) => r.json()));
  expect(list.courses.map((x) => x.name)).toEqual(["Carried here"]);
  // an idea: his words, the card's question, the condition, the examples
  await page.locator("#simIdeaWin").selectOption("london");
  await page.locator("#simIdeaWords").fill("London takes the Asia high or low, untouched since Asia");
  await page.locator("#simIdeaGo").click();
  const card = page.locator(".sim-idea").first();
  await card.locator(".sim-idea-q input").fill("By a 1m wick");
  await card.locator(".sim-idea-q button").click();
  await card.locator("[data-cond]").click();
  // a reading from his words runs nothing until he reads it back and says it is what he means (UPDATE-1.md Chapter 16)
  await card.locator("[data-readback]").click();
  await expect(card.locator("[data-readback]")).toHaveCount(0);
  await card.locator("[data-ex]").click();
  const links = card.locator("fieldset.sim-ex a");
  await expect(links.first()).toBeVisible({ timeout: 60000 });
  // every chart it draws is of a Study week
  for (const href of await links.evaluateAll((l) => l.map((a) => a.getAttribute("href")))) {
    const t = Date.parse(new URL(href, "http://x").searchParams.get("at"));
    expect(study.has(weekOf(t)), `${href}: a Study week`).toBe(true);
  }
  // a moment of a Check week asked as a missed case: refused, no chart drawn for it
  const check = Date.parse(`${split.weeks.check[2]}T09:00:00Z`) + DAY; // a Tuesday 10:00 Berlin of a Check week
  await card.locator("form.sim-idea-missed input[type=datetime-local]").fill(new Date(check + 3600000).toISOString().slice(0, 16));
  await card.locator("form.sim-idea-missed button[type=submit]").click();
  await expect(card.locator("form.sim-idea-missed .sim-err")).toContainText("a moment of Study");
  await expect(card.locator(".sim-missed-said a")).toHaveCount(0);
  // its examples judged as he means them, then carried into his simulation
  const sp = (await page.evaluate(() => fetch("/api/v1/search", { method: "POST", headers: { "Idempotency-Key": "search-space" } }).then((r) => r.json()))).id;
  const kinds = exampleKinds(app, sp);
  const form = card.locator("form.sim-idea-ex");
  for (const [n, kind] of kinds.entries()) {
    const f = form.locator("fieldset.sim-ex").nth(n);
    await f.locator("label.sim-choice", { hasText: kind === "near" ? /^No$/ : "Yes, that is it" }).click();
    await f.locator("input[type=text]").fill("as I mean it");
  }
  await form.locator("button[type=submit]").click();
  await expect(card.locator(".sim-idea-ex")).toContainText("You and the system agree on");
  const before = (await page.evaluate((id) => fetch(`/api/v1/courses/${id}/ideas`).then((r) => r.json()), sp)).ideas[0];
  await card.locator("form.sim-idea-carry select").selectOption(target.body.id);
  await card.locator("form.sim-idea-carry button[type=submit]").click();
  await expect(page).toHaveURL(new RegExp(`/simulator/${target.body.id}$`));
  await expect(page.locator(".sim-idea h4")).toHaveText(before.card.name);
  const after = (await page.evaluate((id) => fetch(`/api/v1/courses/${id}/ideas`).then((r) => r.json()), target.body.id)).ideas[0];
  expect(after.condition.fingerprint).toBe(before.condition.fingerprint);
  expect(after.condition.setup).toEqual(before.condition.setup);
  expect(after.fixtures).toBe(before.fixtures);
  expect(after.from.course).toBe(sp);
});

test("charts like this one, on the Search page: each of a Study week, a Check moment refused (A10)", async ({ page, app }) => {
  test.setTimeout(120000);
  oneDay(app);
  await page.goto(`/search?asof=${ASOF}`);
  const study0 = Date.parse(`${split.weeks.study[3]}T00:00:00Z`) + 2 * DAY + 9 * 3600000; // a Wednesday 10:00 Berlin of a Study week
  await page.locator("#simShapeCoin").selectOption("ALGO");
  await page.locator("#simShapeAt").fill(new Date(study0 + 3600000).toISOString().slice(0, 16));
  await page.locator("#simShapeGo").click();
  const links = page.locator("#simShapeList a");
  await expect(links.first()).toBeVisible({ timeout: 60000 });
  for (const href of await links.evaluateAll((l) => l.map((a) => a.getAttribute("href")))) {
    const t = Date.parse(new URL(href, "http://x").searchParams.get("at")) - 1;
    expect(study.has(weekOf(t)), `${href}: a Study week`).toBe(true);
  }
  const check = Date.parse(`${split.weeks.check[3]}T00:00:00Z`) + 2 * DAY + 9 * 3600000;
  await page.locator("#simShapeAt").fill(new Date(check + 3600000).toISOString().slice(0, 16));
  await page.locator("#simShapeGo").click();
  await expect(page.locator("#simShapeErr")).toContainText("a moment of Study");
});
