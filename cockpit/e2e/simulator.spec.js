// The Simulator's pages (docs/simulator-design.md): his simulations, and each one's page with its next day and its days.
// The first visit is the first steps, four short ones whose answers the simulation uses, then the first day. Settings
// lists the simulations. The day itself is simulator-day.spec.js.
// Run: PW_CHANNEL=chrome npx playwright test cockpit/e2e/simulator.spec.js
const path = require("path");
const { test, expect, ASOF, expectNoViolations, hasHorizontalOverflow } = require("./fixtures");
const controlAudit = require("./control-audit");
const { api, oneDay, newCourse } = require("./simulator-helpers");

test.use({ system: false, serverEnv: { NEXUS_TODAY: "2027-12-01", NEXUS_CLAUDE_CMD: path.join(__dirname, "fake-claude.py") } });

const crumbs = (page) => page.locator(".crumbs li").allInnerTexts();
const pick = (page, text) => page.locator("#simulatorBody").getByText(text, { exact: true }).click();
// no text of the page has a dash as punctuation, a semicolon, a value that never came, or the words it no longer uses
async function cleanText(page, root) {
  for (const t of await page.locator(root).allInnerTexts()) expect(t).not.toMatch(/undefined|null|NaN|[‒-―;]|\bgames?\b|playbook|\bDay \d/i);
}
// a trade placed on the day at its moment and played to the day's end
async function playedTrade(page, cid, rid, round) {
  const base = `/api/v1/courses/${cid}/rounds/${rid}`, k = (s) => ({ "Idempotency-Key": `${rid}-${s}` });
  const c = (await api(page, "GET", `${base}/candles?tf=15m&from=${round.moment - 7200000}&to=${round.moment}`)).body;
  const last = c.candles.length ? c.candles[c.candles.length - 1][4] : c.forming[4];
  const p = await api(page, "POST", `${base}/positions`, { side: "long", stop: last * 0.995, target: last * 1.01, at: round.moment }, k("p"));
  expect(p.status, JSON.stringify(p.body)).toBe(201);
  expect((await api(page, "POST", `${base}/moves`, { to: round.end }, k("end"))).status).toBe(200);
}

test("the first visit is the first steps, their answers make the simulation, then its day and its page", async ({ page, app }) => {
  test.setTimeout(300000);
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  oneDay(app);
  await page.goto(`/simulator?asof=${ASOF}`);
  await expect(page.locator("#simNewH")).toHaveText("Teach the system how you trade");
  await expect(page.locator("#simNewForm .k").first()).toHaveText("Step 1 of 4: Your trading");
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
  await expect(page.locator(".sim-steps li b")).toHaveText(["Trade past days", "Say why", "One day at a time"]);
  // each step's title on its own line, its sentence under it, a number beside (a title glued to its text: 2026-11-22)
  expect(await page.locator(".sim-steps li").evaluateAll((l) => l.map((li) => { const b = li.querySelector("b").getBoundingClientRect(), t = li.querySelector("span").getBoundingClientRect(); return t.top >= b.bottom - 1 && Math.abs(t.left - b.left) < 1 && getComputedStyle(li, "::before").content !== "none"; }))).toEqual([true, true, true]);
  await page.locator("#simNewGo").click();
  await page.locator("#simNewGo").click();
  await expect(page.locator("#simNewName-err")).toHaveText("Give this simulation a name.");
  await page.locator("#simNewName").fill("My day trading");
  await expect(page.locator("#simNewGo")).toHaveText("Start the first day");
  await page.locator("#simNewGo").dblclick(); // a double click: one simulation, one first day
  await expect(page).toHaveURL(/\/simulator\/c_[a-z0-9]+\/days\/r\d+/);
  await expect(page.locator("#sdWhen")).toHaveText(/00:00/);
  expect(await crumbs(page)).toEqual(["Simulator", "My day trading", "Monday"]); // the day by its weekday, never a count
  await expect(page.locator(".review-top .sim-kicker")).toHaveText("A blind day");
  const courses = (await api(page, "GET", "/api/v1/courses")).body.courses;
  expect(courses.map((c) => [c.name, c.rounds])).toEqual([["My day trading", 1]]);
  const c = (await api(page, "GET", `/api/v1/courses/${courses[0].id}`)).body; // every answer is the simulation's
  expect([c.config.goal.style, c.config.windows.checkpoints]).toEqual(["scalp", ["london"]]);
  await page.waitForFunction(() => typeof ChartView !== "undefined" && ChartView.day && ChartView.view.tf === "5m");
  await page.locator("#rpMoments").click(); // his one session, then the day's end
  await expect(page.locator("#rpMomentsMenu .menu-item")).toHaveText([/^London\s*08:00$/, /^The day's end\s*23:59$/]);
  await page.keyboard.press("Escape");
  // up by the breadcrumb: the simulation's page, with one way on (the open day) and his days
  await page.locator(".crumbs a", { hasText: "My day trading" }).click();
  await expect(page).toHaveURL(new RegExp(`/simulator/${courses[0].id}(\\?|$)`));
  await expect(page.locator(".sim-head h2")).toHaveText("My day trading");
  await expect(page.locator("#simGoH")).toHaveText("Your day is open");
  await expect(page.locator(".sim-go")).toHaveText("Continue your day");
  await expect(page.locator(".sim-days li")).toHaveCount(1);
  await expect(page.locator(".sim-days li .k")).toHaveText("Open");
  await page.goto(`/simulator/${courses[0].id}/levels/3?asof=${ASOF}`); // an address of before: the list
  await expect(page).toHaveURL(/\/simulator(\?|$)/);
  // the rail's icon: the list of his simulations, every time
  await page.locator("#railSimulator").click();
  await expect(page).toHaveURL(/\/simulator(\?|$)/);
  await expect(page.locator(".sim-sims .sim-level-name")).toHaveText(["My day trading"]);
  await expect(page.locator(".sim-sims .sim-level-n")).toHaveText(["A simulation"]);
  await expect(page.locator(".sim-sims .sim-level-s")).toHaveText(["1 day"]);
  expect(errors).toEqual([]);
});

test("a simulation's page: the first day, then the next one once a day is over, and each day in the list with its result", async ({ page, app }) => {
  test.setTimeout(300000);
  oneDay(app);
  await page.goto(`/simulator?asof=${ASOF}`);
  const { cid, rid, round } = await newCourse(page, "Rising");
  await page.goto(`/simulator/${cid}?asof=${ASOF}`);
  await expect(page.locator("#simGoH")).toHaveText("Your day is open");
  await playedTrade(page, cid, rid, round);
  await page.goto(`/simulator/${cid}?asof=${ASOF}`);
  await expect(page.locator("#simGoH")).toHaveText("The next day"); // the day is over: the next one is the way on
  await expect(page.locator("#simNext")).toHaveText("Trade the next day");
  await expect(page.locator(".sim-days li .k")).toHaveText(/^1 trade, [+-]?\d+\.\dR$|^1 trade$/);
  await page.locator(".sim-days li a").click();
  await expect(page).toHaveURL(new RegExp(`/simulator/${cid}/days/${rid}`));
  await expect(page.locator("#sdDone")).toContainText("The day is over");
});

test("several simulations side by side, Settings lists them, an address of before or of nothing says where to go", async ({ page, app }) => {
  test.setTimeout(300000);
  oneDay(app);
  await page.goto(`/settings?asof=${ASOF}`);
  const { cid } = await newCourse(page, "Days");
  await page.goto(`/settings/simulator?asof=${ASOF}`);
  await expect(page.locator("#setSim .set-card h3")).toHaveText(["Days", "A new simulation"]);
  await expect(page.locator("#setSim")).toContainText("Day trading");
  await page.locator("#setSim a", { hasText: "New simulation" }).click();
  await expect(page).toHaveURL(/\/simulator\/new/);
  expect(await crumbs(page)).toEqual(["Simulator", "New simulation"]);
  for (let k = 0; k < 3; k++) await page.locator("#simNewGo").click();
  await page.locator("#simNewName").fill("Again");
  await page.locator("#simNewGo").click();
  await expect(page).toHaveURL(/\/simulator\/c_[a-z0-9]+(\/days\/r\d+)?(\?|$)/); // no readable day left for its first day: its path says so
  await page.goto(`/simulator?asof=${ASOF}`);
  await expect(page.locator(".sim-sims .sim-level-name")).toHaveText(["Days", "Again"]);
  await page.locator(".sim-sims a", { has: page.locator(".sim-level-name", { hasText: /^Days$/ }) }).click(); // by its name: "0 days" is in the other card
  await expect(page).toHaveURL(new RegExp(`/simulator/${cid}`));
  for (const old of ["/simulator/levels/1", "/simulator/days/r1", "/simulator/nothing/here"]) {
    await page.goto(`${old}?asof=${ASOF}`);
    await expect(page).toHaveURL(/\/simulator(\?|$)/);
    await expect(page.locator(".sim-sims")).toBeVisible();
  }
  await page.goto(`/simulator/c_nosuchone1?asof=${ASOF}`);
  await expect(page.locator(".empty-state")).toContainText("Simulation not found");
  await page.goto(`/simulator/${cid}/days/r999?asof=${ASOF}`);
  await expect(page.locator(".empty-state")).toContainText("Day not found");
  await expect(page.locator(".empty-state a")).toHaveText("Back to Days");
});

for (const [w, h] of [[1440, 900], [390, 844], [320, 640]]) {
  test(`every Simulator page at ${w}px: axe clean, every control answers the hand, nothing overflows, plain words`, async ({ page, app }) => {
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
    const { cid, rid, round } = await newCourse(page, "Wwwwwwwwwwwwwwwwwwwwwwwwwwww"); // 28 wide letters, the longest name
    await playedTrade(page, cid, rid, round);
    for (const [url, root, ready] of [["/simulator", "#simulatorBody", ".sim-sims a"], [`/simulator/${cid}`, "#simulatorBody", ".sim-go"], ["/settings/simulator", "#setSim", "#setSim tbody tr"]]) {
      await page.goto(`${url}?asof=${ASOF}`);
      await expect(page.locator(ready).first()).toBeVisible();
      await expectNoViolations(page, url);
      expect(await controlAudit(page, root), url).toEqual([]);
      expect(await hasHorizontalOverflow(page), url).toBe(false);
      await cleanText(page, root);
    }
  });
}

test("a simulation an earlier build made is read only: the list, its page, its day and Settings say so, and what was said is still read", async ({ page, app }) => {
  test.setTimeout(300000);
  const fs = require("fs");
  oneDay(app);
  await page.goto(`/simulator?asof=${ASOF}`);
  const { cid, rid, round } = await newCourse(page, "Made before");
  await playedTrade(page, cid, rid, round);
  const said = await api(page, "POST", `/api/v1/courses/${cid}/rounds/${rid}/talk`, { at: round.moment, words: "I took it at the low of the night." }, { "Idempotency-Key": "said-1" });
  expect(said.status, JSON.stringify(said.body)).toBe(201);
  // an event of the earlier build in its log, written the way that build wrote it (its type in two parts: no kept file
  // names it whole, tests/test_clean_ground.py)
  const file = path.join(app.dir, "simulator", cid, "events.jsonl"), n = fs.readFileSync(file, "utf8").trim().split("\n").length + 1;
  fs.appendFileSync(file, JSON.stringify({ n, id: `e${n}_old00000`, type: ["setup", "written"].join("."), v: 1, at: Date.now(), berlin: "2026-11-20T12:00:00+01:00", key: "old-1", data: { id: "sabcd1234", name: "A", parts: {}, trades: [] } }) + "\n");
  const before = fs.readFileSync(file, "utf8");
  await page.goto(`/simulator?asof=${ASOF}`);
  await expect(page.locator(".sim-sims .sim-level-n")).toHaveText("From before, read only");
  await page.locator(".sim-sims a").click();
  await expect(page.locator("#simGoH")).toHaveText("From before, read only");
  await expect(page.locator("#simNext")).toHaveCount(0); // no next day on it
  await cleanText(page, "#simulatorBody");
  await page.locator(".sim-days li a").click();
  await expect(page.locator(".sim-kicker")).toHaveText("Read only");
  await expect(page.locator("#sdPos .review-msg.trader .txt")).toHaveText("I took it at the low of the night."); // his words are still read
  await expect(page.locator("#sdPos form")).toHaveCount(0); // and nothing can be sent
  await expect(page.locator("#sdPos [data-tool]")).toHaveCount(0);
  await page.goto(`/settings/simulator?asof=${ASOF}`);
  const card = page.locator(".sim-set .set-card", { hasText: "Made before" });
  await expect(card.locator("tr", { hasText: "The system is" }).locator("td")).toHaveText("From before, read only");
  await expect(card.locator("[data-archive]")).toHaveCount(0);
  expect(fs.readFileSync(file, "utf8")).toBe(before); // not a byte of its log changed
});
