// The Simulator's pages (docs/simulator-levels-proposal.md): one path. The first visit is the onboarding, four short steps
// whose answers the path uses, then the first day. After it /simulator is the path: the level he is on, what it teaches,
// his days, the levels to come. Settings holds the path's answers and Start over. Addresses of before lead to the path.
// The day itself is simulator-day.spec.js. Run: PW_CHANNEL=chrome npx playwright test cockpit/e2e/simulator.spec.js
const path = require("path");
const { test, expect, ASOF, expectNoViolations, hasHorizontalOverflow } = require("./fixtures");
const controlAudit = require("./control-audit");
const { api, oneDay, newCourse } = require("./simulator-helpers");

test.use({ system: false, serverEnv: { NEXUS_TODAY: "2027-12-01", NEXUS_CLAUDE_CMD: path.join(__dirname, "fake-claude.py") } });

const crumbs = (page) => page.locator(".crumbs li").allInnerTexts();
const pick = (page, text) => page.locator("#simulatorBody").getByText(text, { exact: true }).click();
// no text of the page has a dash as punctuation, a semicolon, a value that never came, or the word game
async function cleanText(page, root) {
  for (const t of await page.locator(root).allInnerTexts()) expect(t).not.toMatch(/undefined|null|NaN|[‒-―;]|\bgames?\b/i);
}

test("the first visit is the onboarding, its answers make the path, then /simulator is the path with its level", async ({ page, app }) => {
  test.setTimeout(300000);
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  oneDay(app);
  await page.goto(`/simulator?asof=${ASOF}`);
  await expect(page.locator("#simNewH")).toHaveText("Teach the system how you trade");
  await expect(page.locator("#simNewForm .k").first()).toHaveText("Step 1 of 4: Your trading");
  await expect(page.locator("#simWhere")).toHaveCount(0); // the top bar names nothing of the Simulator
  await expect(page.locator("#kzPill")).toBeHidden(); // today's sessions: not a past day's
  await pick(page, "Scalping");
  await page.locator("#simNewGo").click();
  await pick(page, "NY PM");
  await page.locator("#simNewBack").click(); // Back keeps his answers
  await expect(page.locator("input[name=simStyle][value=scalp]")).toBeChecked();
  await page.locator("#simNewGo").click();
  await expect(page.locator("input[name=simSess][value=ny_pm]")).not.toBeChecked();
  for (const s of ["London", "NY AM"]) await pick(page, s);
  await page.locator("#simNewGo").click();
  await expect(page.locator("#simNewName-err")).toHaveText("Pick one session at least.");
  await pick(page, "London");
  await page.locator("#simNewGo").click();
  await expect(page.locator(".sim-steps li")).toHaveCount(3);
  // each step's title on its own line, its sentence under it, a number beside (a title glued to its text: 2026-11-22)
  expect(await page.locator(".sim-steps li").evaluateAll((l) => l.map((li) => { const b = li.querySelector("b").getBoundingClientRect(), t = li.querySelector("span").getBoundingClientRect(); return t.top >= b.bottom - 1 && Math.abs(t.left - b.left) < 1 && getComputedStyle(li, "::before").content !== "none"; }))).toEqual([true, true, true]);
  await page.locator("#simNewGo").click();
  await page.locator("#simNewGo").click();
  await expect(page.locator("#simNewName-err")).toHaveText("Give your playbook a name.");
  await page.locator("#simNewName").fill("My day trading");
  await expect(page.locator("#simNewGo")).toHaveText("Start the first day");
  await page.locator("#simNewGo").dblclick(); // a double click: one path, one first day
  await expect(page).toHaveURL(/\/simulator\/days\/r\d+/);
  await expect(page.locator("#sdWhen")).toHaveText(/07:00/);
  expect(await crumbs(page)).toEqual(["Simulator", "Day 1"]);
  const courses = (await api(page, "GET", "/api/v1/courses")).body.courses.filter((c) => c.status === "locked");
  expect(courses.map((c) => [c.name, c.rounds])).toEqual([["My day trading", 1]]);
  const c = (await api(page, "GET", `/api/v1/courses/${courses[0].id}`)).body; // every answer is the path's
  expect([c.config.goal.style, c.config.windows.checkpoints]).toEqual(["scalp", ["london"]]);
  await page.waitForFunction(() => typeof ChartView !== "undefined" && ChartView.day && ChartView.view.tf === "5m");
  await page.locator("#rpMoments").click(); // his one session, then the day's end
  await expect(page.locator("#rpMomentsMenu .menu-item")).toHaveText([/^London\s*08:00$/, /^The day's end\s*23:59$/]);
  await page.keyboard.press("Escape");
  // up by the breadcrumb: the levels at a glance, the one he is on open, the others waiting
  await page.locator(".crumbs a", { hasText: "Simulator" }).click();
  await expect(page).toHaveURL(/\/simulator(\?|$)/);
  await expect(page.locator(".sim-level-name")).toHaveText(["How you read", "When you act", "Your setups", "Unseen days", "The account"]);
  expect(await page.locator(".sim-level").evaluateAll((l) => l.map((x) => x.dataset.state))).toEqual(["now", "locked", "locked", "locked", "locked"]);
  await expect(page.locator(".sim-level[data-state='locked'] a")).toHaveCount(0); // a level not open is no link
  await page.locator(".sim-level[data-state='now'] a").click();
  await expect(page).toHaveURL(/\/simulator\/levels\/1/);
  expect(await crumbs(page)).toEqual(["Simulator", "Level 1"]);
  await expect(page.locator(".sim-head h2")).toHaveText("Level 1: How you read");
  // its skills in rows, then the review and the checkpoint: nothing known yet
  await expect(page.locator(".sim-skills .sim-skill-t")).toHaveText(["Market structure", "CHoCH and BOS", "EMA channel", "Fair value gaps", "Liquidity", "Sessions", "Review", "Checkpoint"]);
  await expect(page.locator("#simReview")).toHaveAttribute("aria-label", "Review: opens after 5 more answers");
  await page.locator(".sim-skill-in", { hasText: "Fair value gaps" }).click(); // its details beside the rings: nothing floats over the page
  await expect(page.locator("#simSkill h3")).toHaveText("Fair value gaps");
  await expect(page.locator("#simSkill")).toContainText("Not shown yet.");
  await expect(page.locator(".sim-skill-in", { hasText: "Fair value gaps" })).toHaveAttribute("aria-pressed", "true");
  await expect(page.locator("#simStart")).toHaveText("Continue your day");
  await page.locator("#simStart").click();
  await expect(page).toHaveURL(/\/simulator\/days\/r\d+/);
  // the rail's icon from a day: the levels, every time
  await page.locator("#railSimulator").click();
  await expect(page).toHaveURL(/\/simulator(\?|$)/);
  await expect(page.locator(".sim-levels")).toBeVisible();
  expect(errors).toEqual([]);
});

test("a day that ended shows on the path, the next one starts from it, and Settings starts over with the path kept", async ({ page, app }) => {
  test.setTimeout(300000);
  oneDay(app);
  await page.goto(`/settings?asof=${ASOF}`);
  const { cid, rid, round } = await newCourse(page, "Days");
  expect((await api(page, "POST", `/api/v1/courses/${cid}/rounds/${rid}/moves`, { to: round.end }, { "Idempotency-Key": "to-end" })).status).toBe(200);
  await page.goto(`/simulator?asof=${ASOF}`);
  await expect(page.locator("#simStart")).toHaveText("Start a day");
  await expect(page.locator(".sim-days summary")).toContainText("1 played");
  await page.locator(".sim-days summary").click();
  await expect(page.locator(".sim-days li")).toHaveText([/^Day 1\s*Read$/]);
  await page.locator("#simStart").click(); // the only readable day is taken: said in words, the path stays
  await expect(page.locator("#toast")).toBeVisible();
  await expect(page).toHaveURL(/\/simulator(\?|$)/);
  // Settings: the path's answers, then Start over
  await page.goto(`/settings/simulator?asof=${ASOF}`);
  await expect(page.locator("#setSim .set-card h3")).toHaveText(["Days", "A new playbook"]);
  await expect(page.locator("#setSim")).toContainText("Day trading");
  await page.locator("#setSim a", { hasText: "New playbook" }).click();
  await expect(page).toHaveURL(/\/simulator\/start/);
  expect(await crumbs(page)).toEqual(["Simulator", "New playbook"]);
  for (let k = 0; k < 3; k++) await page.locator("#simNewGo").click();
  await page.locator("#simNewName").fill("Again");
  await page.locator("#simNewGo").click();
  await expect(page).toHaveURL(/\/simulator(\/days\/r\d+)?(\?|$)/); // no readable day left for its first day: the path says so
  const all = (await api(page, "GET", "/api/v1/courses")).body.courses;
  expect(all.map((x) => [x.name, x.status]).sort()).toEqual([["Again", "locked"], ["Days", "locked"]]); // a new path keeps the one before
  await page.goto(`/simulator?asof=${ASOF}`);
  await expect(page.locator("#simPath option")).toHaveText(["Days", "Again"]); // both paths, one picker
  await page.locator("#simPath").selectOption({ label: "Days" });
  await expect(page.locator(".sim-head h2")).toHaveText("Days");
  await page.reload();
  await expect(page.locator(".sim-head h2")).toHaveText("Days"); // his pick is kept
});

test("an address of before or of no day leads to the path or says so, with the way back", async ({ page, app }) => {
  oneDay(app);
  await page.goto(`/simulator?asof=${ASOF}`);
  await newCourse(page, "Lost");
  for (const old of ["/simulator/c_nosuchone1", "/simulator/new", "/simulator/nothing/here"]) {
    await page.goto(`${old}?asof=${ASOF}`);
    await expect(page).toHaveURL(/\/simulator(\?|$)/);
    await expect(page.locator(".sim-levels")).toBeVisible();
  }
  await page.goto(`/simulator/days/r999?asof=${ASOF}`);
  await expect(page.locator(".empty-state")).toContainText("Day not found");
  await expect(page.locator(".empty-state a")).toHaveText("Back to your playbook");
});

for (const [w, h] of [[1440, 900], [390, 844], [320, 640]]) {
  test(`every Simulator page at ${w}px: axe clean, every control answers the hand, nothing overflows, no word game`, async ({ page, app }) => {
    test.setTimeout(400000);
    await page.setViewportSize({ width: w, height: h });
    oneDay(app);
    await page.goto(`/simulator?asof=${ASOF}`);
    for (let k = 1; k <= 4; k++) { // each step of the onboarding
      await expect(page.locator("#simNewForm .k").first()).toHaveText(new RegExp(`^Step ${k} of 4`));
      await expectNoViolations(page, `onboarding, step ${k}`);
      expect(await controlAudit(page, "#simulatorBody"), `step ${k}`).toEqual([]);
      expect(await hasHorizontalOverflow(page), `step ${k}`).toBe(false);
      await cleanText(page, "#simulatorBody");
      if (k < 4) await page.locator("#simNewGo").click();
    }
    await newCourse(page, "Wwwwwwwwwwwwwwwwwwwwwwwwwwww"); // 28 wide letters, the longest name
    for (const [url, root, ready] of [["/simulator", "#simulatorBody", ".sim-level"], ["/simulator/levels/1", "#simulatorBody", ".sim-skill"], ["/settings/simulator", "#setSim", "#setSim tbody tr"]]) {
      await page.goto(`${url}?asof=${ASOF}`);
      await expect(page.locator(ready).first()).toBeVisible();
      await expectNoViolations(page, url);
      expect(await controlAudit(page, root), url).toEqual([]);
      expect(await hasHorizontalOverflow(page), url).toBe(false);
      await cleanText(page, root);
    }
  });
}

test("the review: due after five answers, Claude's recap one block per skill, his word kept where it is wrong", async ({ page, app }) => {
  test.setTimeout(300000);
  oneDay(app);
  await page.goto(`/simulator?asof=${ASOF}`);
  const { cid } = await newCourse(page, "Reviewed");
  // the test's server has no history behind the facts: the map and the review are given as the server sends them
  const items = [{ item: "fvg", name: "Fair value gaps", says: "You mark the 15m gap left by the London push.", asks: "Do you mark it when the 4H goes up?", correction: null }];
  let written = null; const sent = [];
  await page.route(new RegExp(`/api/v1/courses/${cid}/knowledge$`), async (route) => { const r = await route.fetch(); const j = await r.json(); route.fulfill({ response: r, json: { ...j, review: { due: !written, answered_since: written ? 0 : 5, every: 5, last: written ? { id: "rv_1", written_at: "2026-11-22 18:00" } : null } } }); });
  await page.route(new RegExp(`/api/v1/courses/${cid}/reviews$`), async (route) => {
    if (route.request().method() === "POST") { written = { id: "rv_1", written_at: "2026-11-22 18:00", items }; return route.fulfill({ status: 201, json: written }); }
    route.fulfill({ status: 200, json: { reviews: written ? [written] : [] } });
  });
  await page.route(new RegExp(`/api/v1/courses/${cid}/reviews/rv_1/corrections$`), async (route) => { const b = route.request().postDataJSON(); sent.push(b); written = { ...written, items: written.items.map((x) => (x.item === b.item ? { ...x, correction: { words: b.words, written_at: "now" } } : x)) }; route.fulfill({ status: 201, json: written }); });
  await page.goto(`/simulator/levels/1?asof=${ASOF}`);
  await expect(page.locator(".sim-book")).toHaveAttribute("data-state", "due");
  await page.locator("#simReview").click();
  await expect(page.locator("#simRvDlg")).toBeVisible();
  await expect(page.locator(".sim-rv-item h4")).toHaveText(["Fair value gaps"]);
  await expect(page.locator(".sim-rv-item")).toContainText("Do you mark it when the 4H goes up?");
  await expectNoViolations(page, "the review");
  expect(await controlAudit(page, "#simRvDlg")).toEqual([]);
  await page.locator("#rv-fvg").fill("Only when the 4H goes down");
  await page.locator('.sim-rv-fix button[type="submit"]').click();
  await expect(page.locator(".sim-rv-his")).toHaveText("You said Only when the 4H goes down");
  expect(sent).toEqual([{ item: "fvg", words: "Only when the 4H goes down" }]);
  await page.locator("#simRvClose").click();
  await expect(page.locator(".sim-book")).toHaveAttribute("data-state", "known"); // the last recap, there to read again
});

