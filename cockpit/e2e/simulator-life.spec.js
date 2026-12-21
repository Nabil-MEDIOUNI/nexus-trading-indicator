// A simulation's life from the page, by the keyboard only (PLAN.md Chapter 2, c2-001): copy, pause, resume, retire and
// bring back, from its row's menu. Every step is a key: Tab and Enter to the menu, the arrows inside it, Enter to choose.
// Run: PW_CHANNEL=chrome npx playwright test cockpit/e2e/simulator-life.spec.js
const H = require("./simulator-helpers");
const { test, expect, ASOF } = require("./fixtures");
const { post, writeIdea, oneDay, exampleKinds } = require("./simulator-helpers");
const { layoutProblems } = require("./layout-rules");

test.use({ system: false, serverEnv: { ...H.MACHINE_HISTORY, NEXUS_TODAY: "2027-12-01", NEXUS_CLAUDE_CMD: require("path").join(__dirname, "fake-claude.py") } });
test.skip(H.NO_HISTORY, H.NO_HISTORY_WHY);

// the row's menu opened and one item chosen, by keys only: focus walks to the row's More button with Tab
async function choose(page, name, item) {
  const more = page.getByRole("button", { name: `More for ${name}` });
  await page.locator("body").focus();
  for (let i = 0; i < 80 && !(await more.evaluate((b) => b === document.activeElement)); i++) await page.keyboard.press("Tab");
  await expect(more).toBeFocused();
  await page.keyboard.press("Enter");
  const menu = page.locator("#simRowMenu");
  const want = menu.getByRole("menuitem", { name: item, exact: true });
  await expect(want).toBeVisible();
  for (let i = 0; i < 8 && !(await want.evaluate((b) => b === document.activeElement)); i++) await page.keyboard.press("ArrowDown");
  await expect(want).toBeFocused();
  await page.keyboard.press("Enter");
}

test("copy, pause, resume, retire and bring back a simulation with the keyboard", async ({ page }) => {
  test.setTimeout(90000);
  await page.goto(`/simulator?asof=${ASOF}`);
  const made = await post(page, "/api/v1/courses", { name: "London mornings", style: "swing", sessions: ["london"] }, "life-new");
  expect(made.status).toBe(201);
  await page.goto(`/simulator?asof=${ASOF}`);
  const row = (name) => page.locator("#simList tbody tr", { has: page.getByRole("link", { name, exact: true }) });
  await expect(row("London mornings")).toHaveCount(1);

  // pause: the row says so, and its menu now offers Resume
  await choose(page, "London mornings", "Pause");
  await expect(row("London mornings").locator(".sim-stands")).toHaveText("Paused");
  await expect(row("London mornings").locator(".sim-act [data-deal]")).toHaveCount(0); // no day to trade while paused
  await expect(row("London mornings").locator(".sim-act")).toContainText("Resume");
  await choose(page, "London mornings", "Resume");
  await expect(row("London mornings").locator(".sim-stands")).toHaveText("Learning how you trade");

  // copy: the name dialog takes a name by keyboard, then the copy opens with the same style
  await choose(page, "London mornings", "Copy");
  const name = page.locator("#simRenameName");
  await expect(page.locator("#simRenameH")).toHaveText("Copy the simulation");
  await expect(name).toBeFocused();
  await expect(name).toHaveValue("London mornings copy");
  await page.keyboard.press("Control+A");
  await page.keyboard.type("Swing copy");
  await page.keyboard.press("Enter");
  await expect(page).toHaveURL(/\/simulator\/c_[a-z0-9]+$/);
  const list = await page.evaluate(() => fetch("/api/v1/courses").then((r) => r.json()));
  const copy = list.courses.find((x) => x.name === "Swing copy");
  expect(copy, "the copy is listed").toBeTruthy();
  const full = await page.evaluate((id) => fetch(`/api/v1/courses/${id}`).then((r) => r.json()), copy.id);
  expect([full.config.goal.style, full.config.windows.checkpoints, full.copied_from]).toEqual(["swing", ["london"], made.body.id]);

  // retire, then bring back from the Retired list
  await page.goto(`/simulator?asof=${ASOF}`);
  await choose(page, "London mornings", "Retire");
  await expect(row("London mornings")).toHaveCount(0);
  const retired = page.locator(".sim-archived summary");
  await expect(retired.locator("b")).toHaveText("Retired");
  await retired.focus();
  await page.keyboard.press("Enter");
  await choose(page, "London mornings", "Bring back");
  await expect(row("London mornings")).toHaveCount(1);
});

// the Retired fold keeps its state across a redraw, and focus stays on the row it acted on (found 2026-11-25)
test("an action on a retired row keeps the Retired fold open and its own menu button focused, Escape stays in the menu", async ({ page }) => {
  test.setTimeout(90000);
  await page.goto(`/simulator?asof=${ASOF}`);
  for (const [name, key] of [["Kept one", "fold-a"], ["Old one", "fold-b"], ["Older one", "fold-c"]]) {
    expect((await post(page, "/api/v1/courses", { name, style: "swing", sessions: ["london"] }, key)).status).toBe(201);
  }
  await page.goto(`/simulator?asof=${ASOF}`);
  await choose(page, "Old one", "Retire");
  await choose(page, "Older one", "Retire");
  const fold = page.locator(".sim-archived");
  // retiring a row leaves it closed, and focus goes to the fold's own line, where the row now is
  await expect(fold).not.toHaveAttribute("open", "");
  await expect(fold.locator("summary")).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(fold).toHaveAttribute("open", "");
  await choose(page, "Old one", "Rename");
  await expect(page.locator("#simRename")).toBeVisible();
  await page.locator("#simRenameName").fill("Old one renamed");
  await page.keyboard.press("Enter");
  await expect(page.locator("#simArchived").getByRole("link", { name: "Old one renamed", exact: true })).toBeVisible();
  await expect(fold, "the fold is still open after the redraw").toHaveAttribute("open", "");
  await expect(page.getByRole("button", { name: "More for Old one renamed" })).toBeFocused();
  // Escape closes the menu and reaches nothing else: the page stays where it is
  let other = 0;
  await page.exposeFunction("otherEscape", () => { other++; });
  await page.evaluate(() => document.addEventListener("keydown", (e) => { if (e.key === "Escape") window.otherEscape(); }));
  await page.keyboard.press("Enter");
  await expect(page.locator("#simRowMenu")).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(page.locator("#simRowMenu")).toBeHidden();
  await expect(page.getByRole("button", { name: "More for Old one renamed" })).toBeFocused();
  await page.waitForTimeout(100);
  expect(other, "no other Escape handler of the page acts").toBe(0);
  await expect(page).toHaveURL(/\/simulator\?/);
});

// focus walks forward with Tab to the element, then Enter or Space acts on it
async function tabTo(page, locator, key = "Enter") {
  for (let i = 0; i < 120 && !(await locator.evaluate((b) => b === document.activeElement)); i++) await page.keyboard.press("Tab");
  await expect(locator).toBeFocused();
  if (key) await page.keyboard.press(key);
}

test("create a simulation in four steps and a summary with the keyboard, filled in from the last one", async ({ page }) => {
  test.setTimeout(90000);
  await page.goto(`/simulator?asof=${ASOF}`);
  expect((await post(page, "/api/v1/courses", { name: "Before", style: "swing", sessions: ["london", "ny_am"], markets: ["BTC", "ETH"] }, "fill-src")).status).toBe(201);
  await page.goto(`/simulator/new?asof=${ASOF}`);
  const name = page.locator("#simNewName"), go = page.locator("#simNewGo"), step = page.locator("#simStepH");
  await expect(page.locator("#simNewForm")).toContainText("start as in Before");
  await tabTo(page, name, null);
  await page.keyboard.type("Keyed in");
  await page.keyboard.press("Enter"); // Enter in the name is Next
  await expect(step).toHaveText("Step 2 of 5: Windows");
  await expect(step).toBeFocused();
  expect(await page.locator("input[name=simWin]:checked").evaluateAll((l) => l.map((x) => x.value))).toEqual(["london", "ny_am"]);
  await tabTo(page, page.locator("input[name=simWin][value=asia]"), "Space"); // Asia on as well
  await tabTo(page, go);
  await expect(step).toHaveText("Step 3 of 5: Style");
  await expect(page.locator("input[name=simStyle]:checked")).toHaveValue("swing");
  await tabTo(page, go);
  await expect(step).toHaveText("Step 4 of 5: Markets");
  expect(await page.locator("input[name=simMkt]:checked").evaluateAll((l) => l.map((x) => x.value))).toEqual(["BTC", "ETH"]);
  // Back by keyboard keeps the windows as picked, then on again
  await tabTo(page, page.locator("#simNewBack"));
  await expect(step).toHaveText("Step 3 of 5: Style");
  await tabTo(page, page.locator("#simNewBack"));
  expect(await page.locator("input[name=simWin]:checked").evaluateAll((l) => l.map((x) => x.value))).toEqual(["asia", "london", "ny_am"]);
  for (const s of ["Step 3 of 5: Style", "Step 4 of 5: Markets", "Step 5 of 5: Summary"]) { await tabTo(page, go); await expect(step).toHaveText(s); }
  await expect(page.locator(".sim-sum")).toContainText("BTC, ETH");
  await expect(go).toHaveText("Create");
  await tabTo(page, go);
  await expect(page).toHaveURL(/\/simulator\/c_[a-z0-9]+/);
  const list = await page.evaluate(() => fetch("/api/v1/courses").then((r) => r.json()));
  const made = list.courses.find((x) => x.name === "Keyed in");
  const full = await page.evaluate((id) => fetch(`/api/v1/courses/${id}`).then((r) => r.json()), made.id);
  expect([full.config.goal.style, full.config.windows.checkpoints, full.markets]).toEqual(["swing", ["asia", "london", "ny_am"], ["BTC", "ETH"]]);
});

test("its settings change on its page until day 1, then they are frozen", async ({ page, app }) => {
  test.setTimeout(90000);
  const { oneDay } = require("./simulator-helpers");
  oneDay(app);
  await page.goto(`/simulator?asof=${ASOF}`);
  const made = await post(page, "/api/v1/courses", { name: "Change me", style: "day" }, "set-new");
  await page.goto(`/simulator/${made.body.id}?asof=${ASOF}`);
  const card = page.locator(".sim-settings");
  await expect(card).toContainText("Day trading");
  await tabTo(page, card.getByRole("link", { name: "Change settings" }));
  await expect(page).toHaveURL(new RegExp(`/simulator/${made.body.id}/settings$`));
  await expect(page.locator("#simSetFormH")).toHaveText("Settings of Change me");
  // a radio group is one Tab stop, its checked choice: the arrows move the choice, as a keyboard user does
  await tabTo(page, page.locator("input[name=simStyle]:checked"), "ArrowDown");
  await expect(page.locator("input[name=simStyle]:checked")).toHaveValue("swing");
  await tabTo(page, page.locator("[data-mkt=none]"));
  await tabTo(page, page.locator("input[name=simMkt][value=ALGO]"), "Space");
  await tabTo(page, page.locator("#simSetGo"));
  await expect(page).toHaveURL(new RegExp(`/simulator/${made.body.id}$`));
  await expect(card).toContainText("Swing trading");
  await expect(card).toContainText("ALGO");
  // day 1 dealt: frozen, the card says so and offers no change, its settings page neither
  await page.locator("#simulatorBody .sim-head [data-deal]").click();
  await expect(page).toHaveURL(/\/days\/r\d+/);
  await page.goto(`/simulator/${made.body.id}?asof=${ASOF}`);
  await expect(card).toContainText("Frozen since day 1 was dealt");
  await expect(card.getByRole("link", { name: "Change settings" })).toHaveCount(0);
  // a market can still be added: the ones it trades stay ticked and fixed, the one added is marked added later
  await tabTo(page, card.getByRole("link", { name: "Add markets" }));
  await expect(page.locator("#simSetFormH")).toHaveText("Add markets to Change me");
  await expect(page.locator("input[name=simMkt][value=ALGO]")).toBeDisabled();
  await expect(page.locator("input[name=simMkt][value=ALGO]")).toBeChecked();
  await tabTo(page, page.locator("input[name=simMkt][value=BTC]"), "Space");
  await tabTo(page, page.locator("#simSetGo"));
  await expect(page).toHaveURL(new RegExp(`/simulator/${made.body.id}$`));
  await expect(card).toContainText("ALGO, BTC");
  await expect(card).toContainText("Added later: BTC on");
});

test("an idea from a window and his words: the card, its question asked, his answer writes the next card", async ({ page }) => {
  test.setTimeout(90000);
  await page.goto(`/simulator?asof=${ASOF}`);
  const made = await post(page, "/api/v1/courses", { name: "Ideas here", style: "day" }, "idea-new");
  await page.goto(`/simulator/${made.body.id}?asof=${ASOF}`);
  const box = page.locator("#simIdeas");
  await expect(box.locator("#simIdeaForm")).toBeVisible();
  // by keys: the window, his words, Write the card
  await tabTo(page, page.locator("#simIdeaWin"), null);
  await page.keyboard.press("ArrowDown"); // London, after Asia
  await expect(page.locator("#simIdeaWin")).toHaveValue("london");
  await tabTo(page, page.locator("#simIdeaWords"), null);
  await page.keyboard.type("London takes the Asia high or low, untouched since Asia");
  await tabTo(page, page.locator("#simIdeaGo"));
  const card = box.locator(".sim-idea");
  await expect(card.locator("h4")).toHaveText("London takes Asia");
  await expect(card).toContainText("untouched since Asia closed");
  // the choice his words leave open is asked, never picked
  const q = card.locator(".sim-idea-q");
  await expect(q.locator("label")).toHaveText(["Untouched by a wick, or by a close?"]);
  await tabTo(page, q.locator("input"), null);
  await page.keyboard.type("By a 1m wick");
  await page.keyboard.press("Enter");
  await expect(card).toContainText("untouched by a 1m wick since Asia closed");
  await expect(card.locator(".sim-idea-q")).toHaveCount(0);
  // read into a condition: each part said back as the system checks it
  await tabTo(page, card.locator("[data-cond]"));
  await expect(card.locator(".sim-idea-said")).toContainText(/First, the window is London.*Then/);
  await expect(card.locator("[data-cond]")).toHaveCount(0);
  // read back (UPDATE-1.md Chapter 16, Part 1): nothing runs until he says it is what he means
  await expect(card).toContainText("Nothing runs until you say this is what you mean");
  await expect(card.locator("[data-ex]")).toHaveCount(0);
  await expect(card.locator("[data-readback]")).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(card.locator("[data-readback]")).toHaveCount(0);
  await expect(card.locator("[data-ex]")).toBeFocused();
});

test("its examples judged by keys: each opens on the chart cut at its moment, the agreement and each disagreement said", async ({ page, app }) => {
  test.setTimeout(90000);
  await page.goto(`/simulator?asof=${ASOF}`);
  const made = await post(page, "/api/v1/courses", { name: "Judge them", style: "day" }, "judge-new");
  writeIdea(app, made.body.id);
  await page.goto(`/simulator/${made.body.id}?asof=${ASOF}`);
  const form = page.locator("form.sim-idea-ex");
  await expect(form.locator("fieldset.sim-ex")).toHaveCount(3);
  await expect(form).toContainText("Only 3 examples found on its markets. 8 of 8 needs 8.");
  await expect(form.locator("fieldset.sim-ex").first().locator("a")).toHaveAttribute("href", "/chart/ALGO/5m?at=2024-01-09T08:05Z&cut=1");
  await expect(form).not.toContainText("near"); // what the system says stays hidden until he answered
  // a gap is said at its example: nothing sent
  await tabTo(page, form.locator("button[type=submit]"));
  await expect(form.locator(".sim-err")).toHaveText("Example 1: say yes or no, and why.");
  // by keys: yes on the first, no on the second (the near miss), yes on the third, each with why
  const answer = async (k, key, why) => {
    const f = form.locator("fieldset.sim-ex").nth(k);
    await tabTo(page, f.locator("input[type=radio]").first(), key === "yes" ? "Space" : "ArrowDown");
    await tabTo(page, f.locator("input[type=text]"), null);
    await page.keyboard.type(why);
  };
  await answer(0, "yes", "London took it");
  await answer(1, "no", "the low held");
  await answer(2, "no", "too late in London");
  await page.keyboard.press("Enter");
  const box = page.locator("#simIdeas .sim-idea-ex");
  await expect(box).toContainText("You and the system agree on 2 of 3");
  await expect(box.locator("li")).toHaveCount(1);
  await expect(box.locator("li")).toContainText("ETH");
  await expect(box.locator("li")).toContainText("the system says it is one, at the edge of its window. You said no: too late in London");
  await expect(page.locator("#simIdeas [data-ex]")).toHaveText("Show a fresh set");
});

test("a confirmed idea's windows counted by keys: by part, and the weeks an account takes on them", async ({ page, app }) => {
  test.setTimeout(120000);
  oneDay(app);
  await page.goto(`/simulator?asof=${ASOF}`);
  const made = await post(page, "/api/v1/courses", { name: "Count them", style: "day", markets: ["ALGO"] }, "count-new");
  writeIdea(app, made.body.id, { confirmed: true });
  await page.goto(`/simulator/${made.body.id}?asof=${ASOF}`);
  await expect(page.locator("#simIdeas")).toContainText("The condition is confirmed.");
  await tabTo(page, page.locator("[data-count]"));
  const n = page.locator(".sim-idea-count");
  await expect(n).toBeVisible({ timeout: 60000 });
  await expect(n.locator(".sim-sum").first().locator("dt")).toHaveText(["Study", "Check", "Exam", "By year", "By market", "By weekday", "On a day with one"]);
  await expect(n.locator(".sim-sum").first().locator("dd").first()).toHaveText(/^[0-9]+\swindows on [0-9]+\sdays, about [0-9.]+\sa week$/); // every London day of its history
  await expect(n).toContainText("Passing your account takes about 50 trades at +0.20R a trade");
  // years in order, weekdays Monday first, one window said as one
  await expect(n.locator(".sim-sum").first().locator("dd").nth(3)).toHaveText(/^2024\s\d+\son\s\d+\sdays, 2025\s\d+\son\s\d+\sdays/);
  await expect(n.locator(".sim-sum").first().locator("dd").nth(5)).toHaveText(/^Monday\s\d+\son\s\d+\sdays, Tuesday\s\d+\son\s\d+\sdays/);
  await expect(n.locator(".sim-sum").first().locator("dd").nth(6)).toHaveText("1 window across your markets");
  // what price usually does: each time with its windows and a random minute beside, each with its count and days
  const facts = n.locator(".sim-sum").nth(1);
  await expect(facts.locator("dt")).toHaveText(["After 30 minutes", "After 1 hour", "After 3 hours", "After the window's end"]);
  await expect(facts.locator("dd").first().locator(".sim-fact")).toHaveCount(2);
  await expect(facts.locator("dd").first()).toContainText(/Its windows: higher in\s\d+%\sof\s\d+\scases on\s\d+\sdays/);
  await expect(facts.locator("dd").first()).toContainText(/A random minute: higher in\s\d+%\sof\s\d+\scases on\s\d+\sdays/);
  // Paths (Update 1, Chapter 16 Part 2): what price did next, its cases and days, the fan or why none, which came first
  const paths = n.locator(".sim-paths");
  await expect(paths).toContainText("What price did next");
  await expect(paths).toContainText(/\d+\scases? on\s\d+\sdays?/);
  await expect(paths.locator(".sim-first tbody tr")).toHaveCount(4);
  // the year check: one word, then each year left out and whether the others predicted it
  await expect(paths).toContainText(/The year check: (Confirmed|Unstable|Too few to say)/);
  await expect(paths).toContainText(/Each year left out/);
  // this idea names no level: two comparisons, no moved level (tests/idea-paths.test.js holds the third)
  await expect(paths.locator(".sim-first caption")).toContainText('stands apart from both.');
  await expect(paths.locator(".sim-first")).not.toContainText("moved level");
  await expect(paths).toContainText(/The plain version.*in at the next 1m open, stop and target one yardstick away, out at the window's end\.\s\d+\strades? on\s\d+\sdays?: a middle of [+-]\d\.\d\dR/);
  await expect(paths.locator(".sim-first thead th")).toHaveText(["Target, stop", "Stop 0.5", "Stop 1", "Stop 1.5", "Stop 2"]);
  expect(await layoutProblems(page, ".sim-paths")).toEqual([]);
  if (process.env.SHOT) await paths.screenshot({ path: process.env.SHOT });
});

test("a case it missed, asked by keys: the part that failed, what it found, by how much, the change; outside its window said so", async ({ page, app }) => {
  test.setTimeout(120000);
  oneDay(app);
  await page.goto(`/simulator?asof=${ASOF}`);
  const made = await post(page, "/api/v1/courses", { name: "Missed ones", style: "day", markets: ["ALGO"] }, "missed-new");
  writeIdea(app, made.body.id, { condition: { steps: [{ checks: [{ ref: { tf: "1h", fact: "leg", field: "size" }, op: ">=", than: 999 }] }] } });
  await page.goto(`/simulator/${made.body.id}?asof=${ASOF}`);
  const form = page.locator("form.sim-idea-missed");
  await expect(form.locator("select")).toHaveValue("ALGO");
  // nothing said: asked to say when
  await tabTo(page, form.locator("button[type=submit]"));
  await expect(form.locator(".sim-err")).toHaveText("Say when, in Berlin time.");
  // 10:00 Berlin on 9 January 2024: London, where the idea reads
  await tabTo(page, form.locator("input[type=datetime-local]"), null);
  await form.locator("input[type=datetime-local]").fill("2024-01-09T10:00");
  await tabTo(page, form.locator("button[type=submit]"));
  const said = page.locator(".sim-missed-said");
  await expect(said).toContainText("ALGO on Tue, 9 Jan 2024, 10:00");
  await expect(said).toContainText("It waited on part 1 of the card. What failed:");
  await expect(said.locator("li")).toHaveCount(1);
  await expect(said.locator("li")).toContainText(/^The 1h last leg, its size is at or above 999: it found [0-9.]+, it wanted >= 999, off by [0-9.]+\. To let this case in: >= [0-9.]+\./);
  // 03:00 Berlin: Asia, outside the window it reads
  await page.locator("form.sim-idea-missed input[type=datetime-local]").fill("2024-01-09T03:00");
  await page.locator("form.sim-idea-missed button[type=submit]").click();
  await expect(page.locator(".sim-missed-said")).toContainText("That moment is in Asia. The idea reads London only.");
});

test("an idea from his drawing to a confirmed condition, no sentence typed, by keys (a3-001)", async ({ page, app }) => {
  test.setTimeout(240000);
  oneDay(app);
  await page.goto(`/simulator?asof=${ASOF}`);
  const made = await post(page, "/api/v1/courses", { name: "Drawn", style: "day", markets: ["ALGO"] }, "drawn-new");
  // his line on ALGO's chart, an hour before the moment he picks: 10:00 Berlin on 9 January 2024 (09:00 UTC)
  const at = Date.UTC(2024, 0, 9, 9, 0);
  const saved = await page.evaluate((d) => fetch("/api/drawings", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(d) }).then((r) => r.status), { coin: "ALGO", drawings: [{ id: "l1", tool: "horzray", points: [{ t: at - 3600000, p: 0.07 }], style: {} }] });
  expect(saved).toBe(200);
  await page.goto(`/simulator/${made.body.id}?asof=${ASOF}`);
  await tabTo(page, page.locator("#simDrawnAt"), null);
  await page.locator("#simDrawnAt").fill("2024-01-09T10:00");
  await tabTo(page, page.locator("#simDrawnGo"));
  const card = page.locator(".sim-idea").first();
  await expect(card.locator(".sim-readings")).toBeVisible({ timeout: 30000 });
  await expect(card).toContainText("From your drawing on ALGO");
  await expect(card.locator(".sim-readings a")).toHaveAttribute("href", "/chart/ALGO/5m?at=2024-01-09T09:00Z&cut=1");
  await expect(card.locator(".sim-readings label.sim-choice")).toHaveCount(2);
  // the first reading, by keys
  await tabTo(page, card.locator(".sim-readings input[type=radio]").first(), "Space");
  await tabTo(page, card.locator(".sim-readings button[type=submit]"));
  await expect(card.locator("h4")).toHaveText("London takes the Asia low, the swing up");
  await tabTo(page, card.locator("[data-cond]"));
  await expect(card.locator(".sim-idea-said")).toBeVisible();
  await tabTo(page, card.locator("[data-readback]")); // read back, then it may run
  await tabTo(page, card.locator("[data-ex]"));
  const form = card.locator("form.sim-idea-ex");
  await expect(form).toBeVisible({ timeout: 60000 });
  // what the system says of each, read from its answer: he agrees with each, as he would after looking
  const kinds = exampleKinds(app, made.body.id);
  expect(kinds.length, "eight examples on four years of ALGO").toBe(8);
  for (const [n, kind] of kinds.entries()) {
    const f = form.locator("fieldset.sim-ex").nth(n);
    await f.locator("label.sim-choice", { hasText: kind === "near" ? /^No$/ : "Yes, that is it" }).click();
    await f.locator("input[type=text]").fill(kind === "near" ? "not what I drew" : "what I drew");
  }
  await form.locator("button[type=submit]").click();
  await expect(card.locator(".sim-idea-ex")).toContainText("You and the system agree on 8 of 8");
  await expect(card).toContainText("The condition is confirmed.");
});

test("one path: from his sentence to a confirmed condition and a count, by keys (c3-001, the review's M5)", async ({ page, app }) => {
  test.setTimeout(240000);
  oneDay(app);
  await page.goto(`/simulator?asof=${ASOF}`);
  const made = await post(page, "/api/v1/courses", { name: "One path", style: "day", markets: ["ALGO"] }, "path-new");
  await page.goto(`/simulator/${made.body.id}?asof=${ASOF}`);
  await tabTo(page, page.locator("#simIdeaWin"), null);
  await page.keyboard.press("ArrowDown");
  await tabTo(page, page.locator("#simIdeaWords"), null);
  await page.keyboard.type("London takes the Asia high or low, untouched since Asia");
  await tabTo(page, page.locator("#simIdeaGo"));
  const card = page.locator(".sim-idea").first();
  await tabTo(page, card.locator(".sim-idea-q input"), null);
  await page.keyboard.type("By a 1m wick");
  await page.keyboard.press("Enter");
  // focus lands on the next action: read the condition
  await expect(card.locator("[data-cond]")).toBeFocused();
  await page.keyboard.press("Enter");
  // then its read-back: nothing runs until he says it is what he means
  await expect(card.locator("[data-readback]")).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(card.locator("[data-ex]")).toBeFocused();
  await page.keyboard.press("Enter");
  const form = card.locator("form.sim-idea-ex");
  await expect(form).toBeVisible({ timeout: 60000 });
  await expect(form).not.toContainText("near");
  const kinds = exampleKinds(app, made.body.id);
  expect(kinds.length).toBe(8);
  for (const [n, kind] of kinds.entries()) {
    const f = form.locator("fieldset.sim-ex").nth(n);
    await tabTo(page, f.locator("input[type=radio]").first(), kind === "near" ? "ArrowDown" : "Space");
    await tabTo(page, f.locator("input[type=text]"), null);
    await page.keyboard.type(kind === "near" ? "not mine" : "mine");
  }
  await page.keyboard.press("Enter");
  await expect(card).toContainText("You and the system agree on 8 of 8");
  await expect(card.locator("[data-count]")).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(card.locator(".sim-idea-count")).toBeVisible({ timeout: 90000 });
  await expect(card.locator(".sim-idea-count .sim-sum").first().locator("dd").first()).toHaveText(/^[0-9]+\swindows on [0-9]+\sdays/);
});

test("with Claude off an idea is built from the form: checks picked from the engine's facts, read back in its words", async ({ page, app }) => {
  test.setTimeout(120000);
  const errors = [], claude = [];
  page.on("pageerror", (e) => errors.push(e.message));
  oneDay(app);
  await page.goto(`/simulator?asof=${ASOF}`);
  expect((await post(page, "/api/settings", { claude: false }, "no-ai")).status).toBe(200);
  const made = await post(page, "/api/v1/courses", { name: "No AI ideas", style: "day", markets: ["ALGO"] }, "noai-new");
  page.on("request", (r) => { if (/\/ideas$/.test(new URL(r.url()).pathname) && r.method() === "POST") claude.push(r.url()); });
  await page.goto(`/simulator/${made.body.id}?asof=${ASOF}`);
  await expect(page.locator("#simIdeaFormAI")).toBeVisible();
  await expect(page.locator("#simIdeaForm")).toHaveCount(0); // no "In your words" while Claude is off
  await page.locator("#simFName").fill("London, 1H up");
  await page.locator("#simFAdd").click();
  await expect(page.locator("#simFF-1")).toBeFocused();
  await page.locator("#simFT-1").selectOption("4h");
  await expect(page.locator("#simFName")).toHaveValue("London, 1H up"); // a repaint keeps his name
  expect(await layoutProblems(page, "#simIdeaFormAI")).toEqual([]);
  await page.locator("#simIdeaGo").click();
  const card = page.locator(".sim-idea").first();
  await expect(card.locator("h4")).toHaveText("London, 1H up");
  await expect(card).toContainText(/London/);
  expect(claude).toEqual([]); // the words route, which asks Claude, is never called
  expect(errors).toEqual([]);
});

test("hindsight words leave the search: the part known only later is an outcome, said with its word (c16-s07)", async ({ page }) => {
  await page.goto(`/simulator?asof=${ASOF}`);
  const made = await post(page, "/api/v1/courses", { name: "Hindsight", style: "day" }, "hs-new");
  const said = await post(page, `/api/v1/courses/${made.body.id}/ideas`, { window: "london", words: "The sweep of the Asia low that reverses" }, "hs-idea");
  expect(said.status).toBe(201);
  await page.goto(`/simulator/${made.body.id}?asof=${ASOF}`);
  const card = page.locator("article.sim-idea").first();
  const rows = card.locator(".sim-sum-row");
  await expect(rows.filter({ hasText: "Context" })).toHaveCount(1);
  await expect(rows.filter({ hasText: "Context" })).toContainText("London takes the Asia low");
  await expect(rows.filter({ hasText: "Known only later" })).toContainText("the sweep reverses");
  await expect(card).toContainText('"reverses" is known only later, so that part is an outcome to measure after the moment, never part of the search.');
  expect(await layoutProblems(page, "article.sim-idea")).toEqual([]);
});

test("two readings of his words: the days they disagree on, each opening on the chart cut there (c16-s08)", async ({ page, app }) => {
  test.setTimeout(120000);
  oneDay(app);
  await page.goto(`/simulator?asof=${ASOF}`);
  const made = await post(page, "/api/v1/courses", { name: "Readings", style: "day", markets: ["ALGO"] }, "rd-new");
  expect((await post(page, `/api/v1/courses/${made.body.id}/ideas`, { window: "london", words: "London takes either side of Asia" }, "rd-idea")).status).toBe(201);
  await page.goto(`/simulator/${made.body.id}?asof=${ASOF}`);
  const form = page.locator("form.sim-readings");
  await expect(form).toContainText("More than one reading fits your words. Which is yours?");
  await tabTo(page, form.locator("[data-differ]"));
  const list = form.locator(".sim-differ li");
  await expect(list.first()).toBeVisible({ timeout: 60000 });
  await expect(list.first()).toHaveText(/^ALGO, .+: The Asia (low|high) opens, The Asia (high|low) does not\. Open on the chart$/);
  await expect(list.first().locator("a")).toHaveAttribute("href", /^\/chart\/ALGO\/5m\?at=.+Z&cut=1$/);
  await expect(form.locator("[data-differ]")).toHaveCount(0);
  expect(await layoutProblems(page, "form.sim-readings")).toEqual([]);
});

test("a concept the engine cannot check is named as missing, on a list, and nothing near it runs (c16-s09)", async ({ page }) => {
  await page.goto(`/simulator?asof=${ASOF}`);
  const made = await post(page, "/api/v1/courses", { name: "Missing", style: "day" }, "ms-new");
  expect((await post(page, `/api/v1/courses/${made.body.id}/ideas`, { window: "london", words: "London takes the Asia low at a well tested level" }, "ms-idea")).status).toBe(201);
  expect((await post(page, `/api/v1/courses/${made.body.id}/ideas/i1/condition`, {}, "ms-cond")).status).toBe(200);
  await page.goto(`/simulator/${made.body.id}?asof=${ASOF}`);
  const list = page.locator(".sim-missing");
  await expect(list).toContainText("What the engine cannot check yet");
  await expect(list.locator("li")).toHaveCount(1);
  await expect(list.locator("li")).toHaveText("at a well tested level: a well tested level is not a fact the engine gives. The idea Asia low at a tested level waits for it.");
  // nothing near it runs: no examples to ask for while a part is missing
  await expect(page.locator("[data-ex]")).toHaveCount(0);
  expect(await layoutProblems(page, "#simIdeas")).toEqual([]);
});

test("an idea from three marked moments: the facts they share read in words, ticked into an idea, no AI", async ({ page, app }) => {
  test.setTimeout(150000);
  const errors = [], claude = [];
  page.on("pageerror", (e) => errors.push(e.message));
  oneDay(app);
  await page.goto(`/simulator?asof=${ASOF}`);
  const made = await post(page, "/api/v1/courses", { name: "Like these", style: "day", markets: ["ALGO"] }, "marked-new");
  page.on("request", (r) => { if (/\/ideas$/.test(new URL(r.url()).pathname) && r.method() === "POST") claude.push(r.url()); });
  await page.goto(`/simulator/${made.body.id}?asof=${ASOF}`);
  const form = page.locator("#simMarkForm");
  await form.locator("button[type=submit]").click(); // nothing marked: asked to mark
  await expect(page.locator("#simMkErr")).toHaveText("Mark one moment at least, in Berlin time.");
  await expect(page.locator("#simMkT-0")).toBeFocused();
  for (const [n, day] of [[0, "2024-01-08"], [1, "2024-01-09"], [2, "2024-01-10"]]) await page.locator(`#simMkT-${n}`).fill(`${day}T09:30`);
  await page.locator("#simMkGo").click();
  const ticks = page.locator("#simMarkForm .sim-tick");
  await expect(ticks.first()).toBeVisible({ timeout: 60000 });
  await expect(ticks.first()).toHaveText("The session is London"); // three London mornings share London
  await expect(page.locator("#simMkBuild")).toBeFocused();
  expect(await layoutProblems(page, "#simMarkForm")).toEqual([]);
  await page.locator("#simMkName").fill("Like these mornings");
  await page.locator("#simMkBuild").click();
  await expect(page.locator(".sim-idea h4").first()).toHaveText("Like these mornings");
  expect(claude).toEqual([]);
  expect(errors).toEqual([]);
});
