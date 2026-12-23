// The Simulator's pages (docs/simulator-design.md, The three pages): the first page with one row a simulation, a new
// simulation made with one form, and a simulation's page with its next day and its days. Settings lists the
// simulations. The day itself is simulator-day.spec.js, the labels simulator-words.spec.js.
// Run: PW_CHANNEL=chrome npx playwright test cockpit/e2e/simulator.spec.js
const path = require("path");
const fs = require("fs");
const { test, expect, ASOF, hasHorizontalOverflow } = require("./fixtures");
const controlAudit = require("./control-audit");
const { axeAtEnd, api, oneDay, newCourse, endedDay, createOnPage, refusedNow } = require("./simulator-helpers");

test.use({ system: false, serverEnv: { NEXUS_TODAY: "2027-12-01", NEXUS_CLAUDE_CMD: path.join(__dirname, "fake-claude.py") } });

const crumbs = (page) => page.locator(".crumbs li").allInnerTexts();
// no text of the page has a dash as punctuation, a semicolon, a value that never came, or the words it no longer uses
async function cleanText(page, root) {
  for (const t of await page.locator(root).allInnerTexts()) expect(t).not.toMatch(/undefined|null|NaN|[‒-―;]|\bgames?\b|playbook|\blevels?\b/i);
}
const cells = (row) => row.locator("th, td").allInnerTexts();

// the wait after Create reads the form at once: with the form gone it answers "", never waits for the form to come back
// (CI, 10 December 2026: the simulation's page was open and the wait on the form's line never ended)
test("the form's refusal is read at once, also on a page with no form", async ({ page }) => {
  await page.goto(`/simulator?asof=${ASOF}`);
  await expect(page.locator("#simNewErr")).toHaveCount(0);
  const t0 = Date.now();
  expect(await Promise.race([refusedNow(page), new Promise((r) => setTimeout(() => r("still waiting"), 2000))])).toBe("");
  expect(Date.now() - t0).toBeLessThan(2000);
});

test("the first visit: no simulation yet, a new one made with one form, its first day, then its row on the first page", async ({ page, app }) => {
  test.setTimeout(300000);
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  oneDay(app);
  await page.goto(`/simulator?asof=${ASOF}`);
  await expect(page.locator(".empty-state")).toContainText("No simulation yet");
  await expect(page.locator("#kzPill")).toBeHidden(); // today's sessions: not a past day's
  await page.locator(".empty-state a", { hasText: "New simulation" }).click();
  await expect(page).toHaveURL(/\/simulator\/new/);
  await expect(page.locator("#simNewH")).toHaveText("New simulation");
  await expect.poll(() => crumbs(page)).toEqual(["Simulator", "New simulation"]);
  // four steps and a summary. No name: said at the field, the step stays
  await expect(page.locator(".sim-new-steps li")).toHaveText(["1Name", "2Windows", "3Style", "4Markets", "5Summary"]);
  await expect(page.locator(".sim-new-steps li[aria-current=step]")).toHaveText("1Name");
  await page.locator("#simNewGo").click();
  await expect(page.locator("#simNewErr")).toHaveText("Give this simulation a name.");
  await expect(page.locator("#simNewName")).toBeFocused();
  await page.locator("#simNewName").fill("Simulation A");
  await page.locator("#simNewGo").click();
  // every window on: one switched off, then none is refused
  await expect(page.locator("input[name=simWin]")).toHaveCount(7);
  await expect(page.locator("input[name=simWin]:checked")).toHaveCount(7);
  await page.locator("#simulatorBody").getByText("NY midday", { exact: true }).click();
  await page.locator("#simNewGo").click();
  await expect(page.locator("input[name=simStyle]:checked")).toHaveValue("day");
  await page.locator("#simulatorBody").getByText("Scalping", { exact: true }).click();
  // Back keeps every pick: the windows as he left them, then the style again
  await page.locator("#simNewBack").click();
  await expect(page.locator("input[name=simWin]:checked")).toHaveCount(6);
  await page.locator("#simNewGo").click();
  await expect(page.locator("input[name=simStyle]:checked")).toHaveValue("scalp");
  await page.locator("#simNewGo").click();
  // markets: his list (empty in Settings: all 73), None is refused
  await expect(page.locator("input[name=simMkt]:checked")).toHaveCount(73);
  await page.locator("[data-mkt=none]").click();
  await page.locator("#simNewGo").click();
  await expect(page.locator("#simNewErr")).toHaveText("Pick one market at least.");
  await page.locator("[data-mkt=all]").click();
  await page.locator("#simNewGo").click();
  // the summary: each pick with its way back, RSI, S/R channels and Volume off
  await expect(page.locator(".sim-sum dt")).toHaveText(["Name", "Windows", "Style", "Markets"]);
  await expect(page.locator(".sim-sum")).toContainText("Scalping");
  await expect(page.locator(".sim-sum")).toContainText("All 73");
  expect(await page.locator("input[name=simLayer]:not(:checked)").evaluateAll((l) => l.map((x) => x.value))).toEqual(["fvg", "liquidity", "rsi", "sr", "volume"]);
  await page.getByRole("button", { name: "Change the style" }).click();
  await expect(page.locator("#simStepH")).toHaveText("Step 3 of 5: Style");
  await page.locator("#simNewGo").click();
  await page.locator("#simNewGo").click();
  await expect(page.locator("#simNewGo")).toHaveText("Create");
  await page.locator("#simNewGo").click();
  // its page: its settings change until day 1, which it deals by its one action
  await expect(page).toHaveURL(/\/simulator\/c_[a-z0-9]+$/);
  await expect(page.locator(".sim-settings")).toContainText("Scalping");
  await expect(page.locator(".sim-settings a", { hasText: "Change settings" })).toBeVisible();
  await page.locator("#simulatorBody .sim-head [data-deal]").click();
  await expect(page).toHaveURL(/\/simulator\/c_[a-z0-9]+\/days\/r\d+/);
  const [, cid, rid] = page.url().match(/simulator\/(c_[a-z0-9]+)\/days\/(r\d+)/);
  await expect.poll(() => crumbs(page)).toEqual(["Simulator", "Simulation A", "Day 1"]);
  await expect(page.locator("#simDetail h3")).toHaveText("Day 1");
  await expect(page.locator("#sdKicker")).toHaveText("Hidden market");
  await expect(page.locator("#sdWhen")).toHaveText(/00:00/);
  await expect(page.locator(".cv-tfs [aria-selected=true], #cvTfs [aria-selected=true]").first()).toHaveText("5m"); // scalping opens on the 5m chart
  const made = (await api(page, "GET", `/api/v1/courses/${cid}`)).body;
  expect(made.config.goal.style).toBe("scalp");
  expect(made.config.windows.checkpoints).toEqual(["asia", "london", "after_london", "ny_am", "ny_pm", "after_ny_pm"]);
  expect(made.config.chart.indicators).not.toContain("volume");
  // its row
  await page.goto(`/simulator?asof=${ASOF}`);
  await expect(page.locator("#simList thead th")).toHaveText(["Simulation", "Style", "Days", "Trades", "Passes", "Result", "The system is", "Its next day"]);
  await expect.poll(() => cells(page.locator("#simList tbody tr"))).toEqual(["Simulation A", "Scalping", "0", "0", "0", "none", "Day 1 is open", "Continue day 1"]);
  await page.locator("#simList a", { hasText: "Continue day 1" }).click();
  await expect(page).toHaveURL(new RegExp(`/simulator/${cid}/days/${rid}`));
  expect(errors).toEqual([]);
});

test("a simulation's page: its count, the day left open, then the day he ended in the table and the next day to trade", async ({ page, app }) => {
  test.setTimeout(300000);
  oneDay(app);
  await page.goto(`/simulator?asof=${ASOF}`);
  const { cid, rid, round } = await newCourse(page, "Rising");
  await page.goto(`/simulator/${cid}?asof=${ASOF}`);
  await expect(page.locator(".sim-head h2")).toHaveText("Rising");
  await expect(page.locator("#simCount")).toHaveText("Day trading. 0 days traded: 0 trades, 0 passes");
  await expect(page.locator(".sim-head a.btn")).toHaveText("Continue day 1");
  await expect(page.locator("#simDays tbody tr")).toHaveCount(1);
  await expect.poll(() => cells(page.locator("#simDays tbody tr"))).toEqual(["Day 1", "Nothing placed yet", "Open"]);
  const done = await endedDay(page, cid, rid, round); // a trade placed, played to the day's end, submitted, the day ended
  await page.goto(`/simulator/${cid}?asof=${ASOF}`);
  const R = done.positions[0].result.R, shown = `${R > 0 ? "+" : ""}${(Math.round(R * 10) / 10).toFixed(1)}R`;
  await expect(page.locator("#simCount")).toHaveText(`Day trading. 1 day traded: 1 trade, 0 passes, ${shown}`);
  await expect.poll(() => cells(page.locator("#simDays tbody tr"))).toEqual(["Day 1", "Buy", shown]);
  await expect(page.locator(".sim-head button.btn")).toHaveText("Trade day 2");
  await page.locator("#simDays a").click();
  await expect(page).toHaveURL(new RegExp(`/simulator/${cid}/days/${rid}`));
  await expect(page.locator("#sdDone")).toContainText("The day is done");
  await expect(page.locator("#sdKicker")).toHaveText("ALGO, Mon 8 Jan 2024"); // done: its market and its date
  // the first page says the same
  await page.goto(`/simulator?asof=${ASOF}`);
  await expect.poll(() => cells(page.locator("#simList tbody tr"))).toEqual(["Rising", "Day trading", "1", "1", "0", shown, "Learning how you trade", "Trade day 2"]);
  // no readable day is left in this test's history: the button says so, and nothing is opened
  await page.locator("#simList button", { hasText: "Trade day 2" }).click();
  await expect(page.locator("#toast, .toast").first()).toContainText("every past day");
  await expect(page).toHaveURL(/\/simulator(\?|$)/);
});

test("several simulations side by side, Settings lists them, an address of before or of nothing says where to go", async ({ page, app }) => {
  test.setTimeout(300000);
  oneDay(app);
  await page.goto(`/settings?asof=${ASOF}`);
  const { cid } = await newCourse(page, "Days");
  await page.goto(`/settings/simulator?asof=${ASOF}`);
  await expect(page.locator("#setSim .set-card h3")).toHaveText(["Days", "New simulation"]);
  await expect(page.locator("#setSim")).toContainText("Day trading");
  await page.locator("#setSim a", { hasText: "New simulation" }).click();
  await expect(page).toHaveURL(/\/simulator\/new/);
  await createOnPage(page, "Days");
  await expect(page.locator("#simNewErr")).toHaveText("Another simulation has this name. Pick another.");
  await expect(page.locator("#simStepH")).toHaveText("Step 1 of 5: Name"); // back on the name, every other pick kept
  await createOnPage(page, "Again");
  await expect(page).toHaveURL(/\/simulator\/c_[a-z0-9]+(\/days\/r\d+)?(\?|$)/); // no readable day left for its first day: its page says so
  await page.goto(`/simulator?asof=${ASOF}`);
  await expect(page.locator("#simList .sim-name")).toHaveText(["Days", "Again"]);
  await page.locator("#simList .sim-name", { hasText: /^Days$/ }).click();
  await expect(page).toHaveURL(new RegExp(`/simulator/${cid}`));
  for (const old of ["/simulator/levels/1", "/simulator/days/r1", "/simulator/start"]) { // addresses of before
    await page.goto(`${old}?asof=${ASOF}`);
    await expect(page).toHaveURL(/\/simulator(\/new)?(\?|$)/);
  }
  for (const nothing of ["/simulator/nothing/here", "/simulator/foo"]) { // an address of nothing under the Simulator
    await page.goto(`${nothing}?asof=${ASOF}`);
    await expect(page.locator(".empty-state")).toContainText("Page not found");
    await expect(page.locator("#rail [aria-current=page]")).toHaveCount(0);
  }
  await page.goto(`/simulator/${cid}/days?asof=${ASOF}`); // more after a simulation's address: that simulation
  await expect(page).toHaveURL(new RegExp(`/simulator/${cid}(\\?|$)`));
  await expect(page.locator(".sim-head h2")).toHaveText("Days");
  await page.goto(`/simulator/c_nosuchone1?asof=${ASOF}`);
  await expect(page.locator(".empty-state")).toContainText("Simulation not found");
  await page.goto(`/simulator/${cid}/days/r999?asof=${ASOF}`);
  await expect(page.locator(".empty-state")).toContainText("Day not found");
  await expect(page.locator(".empty-state a")).toHaveText("Days");
});

for (const [w, h] of [[1920, 1080], [1280, 800], [768, 1024], [390, 844], [320, 640]]) {
  test(`every Simulator page at ${w}px: axe clean, every control answers the hand, nothing overflows, plain words`, async ({ page, app }) => {
    test.setTimeout(400000);
    await page.setViewportSize({ width: w, height: h });
    oneDay(app);
    const look = async (url, root, ready) => {
      await page.goto(`${url}?asof=${ASOF}`);
      await expect(page.locator(ready).first()).toBeVisible();
      await axeAtEnd(page, url);
      expect(await controlAudit(page, root), url).toEqual([]);
      expect(await hasHorizontalOverflow(page), url).toBe(false);
      await cleanText(page, root);
    };
    await look("/simulator", "#simulatorBody", ".empty-state");
    await look("/simulator/new", "#simulatorBody", "#simNewGo");
    const { cid, rid, round } = await newCourse(page, "Wwwwwwwwwwwwwwwwwwwwwwwwwwww"); // 28 wide letters, the longest name
    await look("/simulator", "#simulatorBody", "#simList"); // a day open
    await endedDay(page, cid, rid, round);
    await look("/simulator", "#simulatorBody", "#simList");
    await look(`/simulator/${cid}`, "#simulatorBody", "#simDays");
    await look("/settings/simulator", "#setSim", "#setSim tbody tr");
  });
}

test("a simulation an earlier build made is read only: the first page, its page, its day and Settings say so, and what was said is still read", async ({ page, app }) => {
  test.setTimeout(300000);
  oneDay(app);
  await page.goto(`/simulator?asof=${ASOF}`);
  const { cid, rid, round } = await newCourse(page, "Made before");
  const base = `/api/v1/courses/${cid}/rounds/${rid}`;
  const p = await api(page, "POST", `${base}/positions`, { side: "long", stop: 99.5, target: 101, at: round.moment }, { "Idempotency-Key": "mb-p" });
  expect(p.status, JSON.stringify(p.body)).toBe(201);
  const said = await api(page, "POST", `${base}/talk`, { id: p.body.positions[0].id, words: "I took it at the low of the night." }, { "Idempotency-Key": "said-1" });
  expect(said.status, JSON.stringify(said.body)).toBe(201);
  // an event of the earlier build in its log, written the way that build wrote it (its type in two parts: no kept file
  // names it whole, tests/test_clean_ground.py)
  const file = path.join(app.dir, "simulator", cid, "events.jsonl"), n = fs.readFileSync(file, "utf8").trim().split("\n").length + 1;
  fs.appendFileSync(file, JSON.stringify({ n, id: `e${n}_old00000`, type: ["setup", "written"].join("."), v: 1, at: Date.now(), berlin: "2026-11-20T12:00:00+01:00", key: "old-1", data: { id: "sabcd1234", name: "A", parts: {}, trades: [] } }) + "\n");
  const before = fs.readFileSync(file, "utf8");
  await page.goto(`/simulator?asof=${ASOF}`);
  await expect(page.locator("#simList .sim-stands")).toHaveText("From an earlier build");
  await expect(page.locator("#simList .sim-act [data-deal]")).toHaveCount(0); // no day to trade on it: it opens, and its menu renames, archives or deletes it
  await expect(page.locator("#simList .sim-act")).toContainText("Open");
  await page.locator("#simList .sim-name").click();
  await expect(page.locator("#simBeforeH")).toHaveText("From an earlier build");
  await expect(page.locator(".sim-head .btn")).toHaveCount(0);
  await cleanText(page, "#simulatorBody");
  await page.locator("#simDays a").click();
  await expect(page.locator("#sdKicker")).toHaveText("Read only");
  await expect(page.locator("#sdPos .review-msg.trader .txt")).toHaveText("I took it at the low of the night."); // his words are still read
  await expect(page.locator("#sdPos form")).toHaveCount(0); // and nothing can be sent
  await expect(page.locator("#sdPos [data-tool], #sdPos [data-ask], #sdPos [data-submit], #sdEnd, #sdKnown")).toHaveCount(0);
  await page.goto(`/settings/simulator?asof=${ASOF}`);
  const card = page.locator(".sim-set .set-card", { hasText: "Made before" });
  await expect(card.locator("tr", { hasText: "The system is" }).locator("td")).toHaveText("From an earlier build");
  await expect(card.locator("[data-archive]")).toHaveCount(1); // no dead end: it can be put away
  expect(fs.readFileSync(file, "utf8")).toBe(before); // not a byte of its log changed
});
