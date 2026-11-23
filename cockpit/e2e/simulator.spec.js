// The Simulator's pages (docs/simulator.md, The path): his simulations, each a path of four levels then its system. The
// first visit is the onboarding, four short steps whose answers the simulation uses, then the first day. A level opens only
// on its evidence and has its own page: his reasons, his setups, his checks, the measure. Settings lists the simulations.
// The day itself is simulator-day.spec.js. Run: PW_CHANNEL=chrome npx playwright test cockpit/e2e/simulator.spec.js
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
// the path as the server answers it, with its levels set as a test needs them
async function pathAs(page, cid, patch) {
  await page.route(new RegExp(`/api/v1/courses/${cid}/path$`), async (route) => { const r = await route.fetch(); const j = await r.json(); route.fulfill({ response: r, json: { ...j, ...patch(j) } }); });
}
// a trade placed on the day at its moment, played to the day's end, its reasons kept: the way the path fills
async function explainedTrade(page, cid, rid, round, words) {
  const base = `/api/v1/courses/${cid}/rounds/${rid}`, k = (s) => ({ "Idempotency-Key": `${rid}-${s}` });
  const c = (await api(page, "GET", `${base}/candles?tf=15m&from=${round.moment - 7200000}&to=${round.moment}`)).body;
  const last = c.candles.length ? c.candles[c.candles.length - 1][4] : c.forming[4];
  const p = await api(page, "POST", `${base}/positions`, { side: "long", stop: last * 0.995, target: last * 1.01, at: round.moment }, k("p"));
  expect(p.status, JSON.stringify(p.body)).toBe(201);
  expect((await api(page, "POST", `${base}/moves`, { to: round.end }, k("end"))).status).toBe(200);
  const w = await api(page, "POST", `${base}/reasons`, { at: round.moment, reasons: words.map((x) => ({ words: x })) }, k("w"));
  expect(w.status, JSON.stringify(w.body)).toBe(201);
}

test("the first visit is the onboarding, its answers make the simulation, then its path and its first level", async ({ page, app }) => {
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
  await expect(page.locator(".sim-steps li b")).toHaveText(["Trade past days", "Explain each trade", "Turn them into setups"]);
  // each step's title on its own line, its sentence under it, a number beside (a title glued to its text: 2026-11-22)
  expect(await page.locator(".sim-steps li").evaluateAll((l) => l.map((li) => { const b = li.querySelector("b").getBoundingClientRect(), t = li.querySelector("span").getBoundingClientRect(); return t.top >= b.bottom - 1 && Math.abs(t.left - b.left) < 1 && getComputedStyle(li, "::before").content !== "none"; }))).toEqual([true, true, true]);
  await page.locator("#simNewGo").click();
  await page.locator("#simNewGo").click();
  await expect(page.locator("#simNewName-err")).toHaveText("Give this simulation a name.");
  await page.locator("#simNewName").fill("My day trading");
  await expect(page.locator("#simNewGo")).toHaveText("Start the first day");
  await page.locator("#simNewGo").dblclick(); // a double click: one simulation, one first day
  await expect(page).toHaveURL(/\/simulator\/c_[a-z0-9]+\/days\/r\d+/);
  await expect(page.locator("#sdWhen")).toHaveText(/07:00/);
  expect(await crumbs(page)).toEqual(["Simulator", "My day trading", "Monday"]); // the day by its weekday, never a count
  await expect(page.locator(".review-top .sim-kicker")).toHaveText("Level 1: Trade and explain");
  const courses = (await api(page, "GET", "/api/v1/courses")).body.courses;
  expect(courses.map((c) => [c.name, c.rounds])).toEqual([["My day trading", 1]]);
  const c = (await api(page, "GET", `/api/v1/courses/${courses[0].id}`)).body; // every answer is the simulation's
  expect([c.config.goal.style, c.config.windows.checkpoints]).toEqual(["scalp", ["london"]]);
  await page.waitForFunction(() => typeof ChartView !== "undefined" && ChartView.day && ChartView.view.tf === "5m");
  await page.locator("#rpMoments").click(); // his one session, then the day's end
  await expect(page.locator("#rpMomentsMenu .menu-item")).toHaveText([/^London\s*08:00$/, /^The day's end\s*23:59$/]);
  await page.keyboard.press("Escape");
  // up by the breadcrumb: the path, the level he is on open, the others and the system waiting
  await page.locator(".crumbs a", { hasText: "My day trading" }).click();
  await expect(page).toHaveURL(new RegExp(`/simulator/${courses[0].id}(\\?|$)`));
  await expect(page.locator(".sim-level-name")).toHaveText(["Trade and explain", "Write your setups", "Trade by your setups", "Measure", "Your rules", "Backtest", "Forward test", "Live"]);
  expect(await page.locator(".sim-level").evaluateAll((l) => l.map((x) => x.dataset.state))).toEqual(["now", "locked", "locked", "locked", "locked", "locked", "locked", "locked"]);
  await expect(page.locator(".sim-level[data-state='locked'] a")).toHaveCount(0); // a level not open is no link
  await expect(page.locator(".sim-go")).toHaveText("Continue your day"); // one way on: the open day
  await page.locator(".sim-level[data-state='now'] a").click();
  await expect(page).toHaveURL(/\/levels\/1/);
  expect(await crumbs(page)).toEqual(["Simulator", "My day trading", "Level 1"]);
  await expect(page.locator(".sim-head h2")).toHaveText("Level 1: Trade and explain");
  await expect(page.locator("#simRsH + p")).toHaveText("No reason kept yet. Trade a day, then tell Claude why you took each trade.");
  await page.goto(`/simulator/${courses[0].id}/levels/3?asof=${ASOF}`); // a level not open: its path
  await expect(page).toHaveURL(new RegExp(`/simulator/${courses[0].id}(\\?|$)`));
  // the rail's icon: the list of his simulations, every time
  await page.locator("#railSimulator").click();
  await expect(page).toHaveURL(/\/simulator(\?|$)/);
  await expect(page.locator(".sim-sims .sim-level-name")).toHaveText(["My day trading"]);
  await expect(page.locator(".sim-sims .sim-level-n")).toHaveText(["Level 1: Trade and explain"]);
  expect(errors).toEqual([]);
});

test("his reasons fill level 1, then the next step leads him on: explain a trade, write setups, graduate", async ({ page, app }) => {
  test.setTimeout(300000);
  oneDay(app);
  await page.goto(`/simulator?asof=${ASOF}`);
  const { cid, rid, round } = await newCourse(page, "Sweeps");
  // a trade with its result and no reasons: the one way on is to explain it
  const base = `/api/v1/courses/${cid}/rounds/${rid}`;
  const c = (await api(page, "GET", `${base}/candles?tf=15m&from=${round.moment - 7200000}&to=${round.moment}`)).body;
  const last = c.candles.length ? c.candles[c.candles.length - 1][4] : c.forming[4];
  expect((await api(page, "POST", `${base}/positions`, { side: "long", stop: last * 0.995, target: last * 1.01, at: round.moment }, { "Idempotency-Key": "p" })).status).toBe(201);
  expect((await api(page, "POST", `${base}/moves`, { to: round.end }, { "Idempotency-Key": "end" })).status).toBe(200);
  await page.goto(`/simulator/${cid}?asof=${ASOF}`);
  await expect(page.locator("#simGoH")).toHaveText("Explain your trade");
  await expect(page.locator(".sim-go")).toHaveAttribute("href", `/simulator/${cid}/days/${rid}`);
  expect((await api(page, "POST", `${base}/reasons`, { at: round.moment, reasons: [{ words: "London swept the Asia low" }, { words: "The 4H was up" }] }, { "Idempotency-Key": "w" })).status).toBe(201);
  await page.goto(`/simulator/${cid}/levels/1?asof=${ASOF}`);
  await expect(page.locator(".sim-rows li")).toHaveText([/^London swept the Asia low\s*1 trade$/, /^The 4H was up\s*1 trade$/]);
  await expect(page.locator(".sim-main .sim-card .k").first()).toHaveText("1 trade explained. Your last trade brought a new reason. It ends after 15 trades, once 8 in a row bring nothing new.");
  // level 1 passed (the path given so): write your setups is the way on, Claude drafts, he keeps one in his words
  await pathAs(page, cid, (j) => ({ done: [true, j.done[1], false, false], level: j.done[1] ? 3 : 2 }));
  await page.goto(`/simulator/${cid}?asof=${ASOF}`);
  await expect(page.locator("#simGoH")).toHaveText("Write your setups");
  await page.locator(".sim-go").click();
  await expect(page).toHaveURL(/\/levels\/2/);
  await expect(page.locator(".sim-main")).toContainText("No setup yet.");
  await page.locator("#simDraft").click();
  await expect(page.locator("#simDrafts .sim-setup h4")).toHaveText(["London sweep"]);
  await expect(page.locator("#simDrafts .sim-parts")).toContainText("The 15m gap holds after the sweep");
  expect((await api(page, "GET", `/api/v1/courses/${cid}/path`)).body.setups).toEqual([]); // a draft is never kept
  await expectNoViolations(page, "a draft of his setups");
  expect(await controlAudit(page, "#simulatorBody")).toEqual([]);
  await page.locator("[data-keep='0']").click();
  await expect(page.locator("#simSetDlg")).toBeVisible();
  await expect(page.locator("#simSetName")).toHaveValue("London sweep");
  await expect(page.locator("#simSetTrades input")).toBeChecked();
  await page.locator("#simSet-pass").fill("No sweep before 10:00, or the 4H going down");
  await expectNoViolations(page, "his setup in the dialog");
  await page.locator("#simSetForm button[type='submit']").click();
  await expect(page.locator("#simSetDlg")).toBeHidden();
  await expect(page.locator(".sim-main > .sim-group .sim-setup h4")).toHaveText(["London sweep"]);
  const kept = (await api(page, "GET", `/api/v1/courses/${cid}/path`)).body;
  expect([kept.setups.length, kept.setups[0].parts.pass, kept.setups[0].trades, kept.loose]).toEqual([1, "No sweep before 10:00, or the 4H going down", [`${rid}#0`], []]);
  // retired on his word only
  await page.locator("[data-retire]").click();
  await page.locator("#reviewConfirmYes").click();
  await expect(page.locator(".sim-retired summary")).toContainText("Retired");
  // every level done: graduate is the way on, refused by the server until it really passed
  await pathAs(page, cid, () => ({ done: [true, true, true, true], level: 4, can_graduate: true }));
  await page.goto(`/simulator/${cid}?asof=${ASOF}`);
  await expect(page.locator("#simGoH")).toHaveText("Ready to graduate");
  await page.locator("#simNext").click();
  await page.locator("#reviewConfirmYes").click(); // graduating asks first
  await expect(page.locator("#toast")).toContainText("A simulation graduates once level 4 has passed");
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
  await page.locator(".sim-sims a", { hasText: "Days" }).click();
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
    await explainedTrade(page, cid, rid, round, ["Wwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwww", "The 4H was up"]);
    await api(page, "POST", `/api/v1/courses/${cid}/setups`, { name: "Wwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwww", parts: { context: "Wwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwww", entry: "The 15m gap holds" }, trades: [`${rid}#0`] }, { "Idempotency-Key": "s" });
    await pathAs(page, cid, () => ({ done: [true, true, true, false], level: 4 }));
    for (const [url, root, ready] of [["/simulator", "#simulatorBody", ".sim-sims a"], [`/simulator/${cid}`, "#simulatorBody", ".sim-level"], ...[1, 2, 3, 4].map((n) => [`/simulator/${cid}/levels/${n}`, "#simulatorBody", ".sim-main .sim-card"]), ["/settings/simulator", "#setSim", "#setSim tbody tr"]]) {
      await page.goto(`${url}?asof=${ASOF}`);
      await expect(page.locator(ready).first()).toBeVisible();
      await expectNoViolations(page, url);
      expect(await controlAudit(page, root), url).toEqual([]);
      expect(await hasHorizontalOverflow(page), url).toBe(false);
      await cleanText(page, root);
    }
  });
}
