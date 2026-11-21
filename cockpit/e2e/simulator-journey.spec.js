// The deciding test of the Simulator's foundation (the goal sheet of the until-done task simulator-foundation): the hardest
// real use, start to end, on a fresh Cockpit with no game, every answer of the games API slowed. The trader opens /, lands on
// the Simulator, double clicks Create, sets every part of a game, reloads in the middle, reads the summary, locks it with a
// double click, then tries to change it by the page and by three requests made by hand. He makes two more games, archives
// one, switches between the others, reloads every address, and does it again on a phone. Nothing is doubled, nothing locked
// changes, every screen comes back where he was, axe finds nothing, nothing touches or shows through, and every control
// answers hover, press and keyboard focus. Ten stages: the score is how many pass.
// Run: PW_CHANNEL=chrome npx playwright test cockpit/e2e/simulator-journey.spec.js
const { test, expect, ASOF, expectNoViolations, hasHorizontalOverflow } = require("./fixtures");
const spacingAudit = require("./spacing-audit");
const seeThroughAudit = require("./see-through-audit");
const controlAudit = require("./control-audit");

test.use({ system: false }); // a fresh Cockpit: no game, no system

const SLOW_MS = 250; // every answer of /api/v1 waits this long: a busy laptop
const api = (page, method, path, body, headers = {}) => page.evaluate(async ([m, p, b, h]) => {
  const r = await fetch(p, { method: m, headers: { "Content-Type": "application/json", ...h }, body: b === undefined ? undefined : JSON.stringify(b) });
  return { status: r.status, body: await r.json().catch(() => null) };
}, [method, path, body, headers]);
const server = async (page, id) => (await api(page, "GET", `/api/v1/games/${id}`)).body;
const audits = async (page) => {
  const sp = await page.evaluate(`(${spacingAudit.toString()})("#simulatorBody", 8, 12, ".sr")`);
  const see = await page.evaluate(`(${seeThroughAudit.toString()})("#simulatorBody")`);
  return [...sp.near, ...sp.small.map((x) => "small text " + x), ...sp.cut.map((x) => "cut " + x), ...sp.room.map((x) => "room " + x), ...see];
};
const saved = (page) => expect(page.locator("#simSaveState")).toHaveText(/^Saved at/, { timeout: 8000 });
const part = async (page, id, p) => { await page.goto(`/simulator/${id}/setup/${p}?asof=${ASOF}`); await expect(page.locator("#simForm")).toBeVisible(); };
const chip = (page, f, v) => page.locator(`label.set-chip:has(input[data-f="${f}"][value="${v}"])`).click();
const toggle = (page, p, f) => page.locator(`label.set-toggle[for="simf-${p}-${f}"]`).click();
const seg = (page, text) => page.locator("#simForm .review-seg button", { hasText: text }).click();
const num = async (page, p, f, v) => { await page.locator(`#simf-${p}-${f}`).fill(String(v)); await page.locator(`#simf-${p}-${f}`).blur(); };

test("the hardest real use of the Simulator, start to end", async ({ page }) => {
  test.setTimeout(600000);
  const errors = [], posts = { create: 0, lock: 0 };
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("request", (r) => {
    if (r.method() === "POST" && /\/api\/v1\/games$/.test(r.url())) posts.create++;
    if (r.method() === "POST" && /\/lock$/.test(r.url())) posts.lock++;
  });
  await page.route("**/api/v1/**", async (r) => { await new Promise((ok) => setTimeout(ok, SLOW_MS)); await r.continue(); });
  await page.setViewportSize({ width: 1440, height: 900 });
  let id = "";

  await test.step("1. / is the Simulator's home: one empty state, its New game, no fault", async () => {
    await page.goto(`/?asof=${ASOF}`);
    await expect(page.locator("#simulatorTab")).toBeVisible();
    await expect(page.locator("#simulatorBody .empty-state")).toHaveCount(1);
    await expectNoViolations(page, "the empty home");
    expect(await audits(page)).toEqual([]);
  });

  await test.step("2. a double click on Create makes one game, and its setup opens", async () => {
    await page.locator("#simulatorBody").getByRole("link", { name: "New game" }).click();
    await page.locator("#simNewName").fill("Journey one");
    await page.locator("#simNewGo").dblclick();
    await expect(page).toHaveURL(/\/simulator\/g_[a-z0-9]+\/setup\/goal/);
    id = page.url().match(/\/simulator\/(g_[a-z0-9]+)\//)[1];
    expect(posts.create).toBeLessThanOrEqual(2); // a retry sends the same key
    expect((await api(page, "GET", "/api/v1/games")).body.games.length).toBe(1);
  });

  await test.step("3. the first half of the parts, each change saved as it is made", async () => {
    await part(page, id, "goal");
    await page.locator("#simf-goal-name").fill("Journey 1"); await saved(page);
    await seg(page, "Swing trading"); await saved(page);
    await part(page, id, "markets");
    await chip(page, "learning", "AAVE"); await saved(page);
    await part(page, id, "days");
    await num(page, "days", "readable_pct", 85); await saved(page);
    await toggle(page, "days", "weekends"); await saved(page);
    await part(page, id, "windows");
    await chip(page, "checkpoints", "ny_pm"); await saved(page);
    await part(page, id, "chart");
    await chip(page, "timeframes", "1w"); await saved(page);
    await chip(page, "indicators", "rsi"); await saved(page);
  });

  await test.step("4. a reload in the middle: every part comes back as it was set", async () => {
    await page.reload();
    await expect(page.locator("#simForm")).toBeVisible();
    await expect(page.locator('input[data-f="timeframes"][value="1w"]')).not.toBeChecked();
    const c = (await server(page, id)).config;
    expect(c.goal).toEqual({ name: "Journey 1", style: "swing" });
    expect(c.markets.learning).toContain("AAVE");
    expect(c.markets.test).not.toContain("AAVE");
    expect([c.days.readable_pct, c.days.weekends]).toEqual([85, true]);
    expect(c.windows.checkpoints).not.toContain("ny_pm");
    expect(c.chart.timeframes).not.toContain("1w");
    expect(c.chart.indicators).toContain("rsi");
  });

  await test.step("5. the second half of the parts, then the summary says what the server holds", async () => {
    await part(page, id, "blindness");
    await toggle(page, "blindness", "coin_hidden"); await saved(page);
    await num(page, "blindness", "repeat_pct", 20); await saved(page);
    await part(page, id, "account");
    await page.locator("#simf-account-size").selectOption("10000"); await saved(page);
    await num(page, "account", "risk_pct", 0.5); await saved(page);
    await part(page, id, "claude");
    await seg(page, "Short"); await saved(page);
    await part(page, id, "mastery");
    await num(page, "mastery", "facts_pct", 95); await saved(page);
    await seg(page, "5 steps"); await saved(page);
    await part(page, id, "graduation");
    await num(page, "graduation", "pass_within_days", 30); await saved(page);
    const c = (await server(page, id)).config;
    expect([c.blindness.coin_hidden, c.blindness.repeat_pct]).toEqual([false, 20]);
    expect([c.account.size, c.account.risk_pct]).toEqual([10000, 0.5]);
    expect(c.claude.talk).toBe("short");
    expect([c.mastery.facts_pct, c.mastery.confidence_steps]).toEqual([95, 5]);
    expect(c.graduation.pass_within_days).toBe(30);
    await page.goto(`/simulator/${id}/setup/summary?asof=${ASOF}`);
    const sum = page.locator(".sim-summary");
    for (const t of ["Journey 1", "0.5% risk a trade", "10,000 USD"]) await expect(sum).toContainText(t);
  });

  await test.step("6. the lock, asked once and sent once for a double click, opens level 1", async () => {
    await page.locator("#simLock").click();
    await expect(page.locator("#simLockDlg")).toBeVisible();
    await page.locator("#simLockYes").dblclick();
    await expect(page).toHaveURL(new RegExp(`/simulator/${id}$`));
    await expect(page.locator('.sim-level[data-state="current"]')).toHaveCount(1);
    expect(posts.lock).toBe(1);
    expect((await server(page, id)).status).toBe("locked");
  });

  await test.step("7. a locked game changes by no way: the page, a change, a change without its version, a second lock", async () => {
    const before = await server(page, id);
    await page.goto(`/simulator/${id}/setup/account?asof=${ASOF}`);
    await expect(page).toHaveURL(new RegExp(`/simulator/${id}(\\?|$)`));
    await expect(page.locator("#simForm")).toHaveCount(0);
    const v = `"${before.version}"`;
    for (const [m, p, b, h] of [
      ["PUT", `/api/v1/games/${id}/config/account`, { ...before.config.account, risk_pct: 5 }, { "Idempotency-Key": "hand-1", "If-Match": v }],
      ["PUT", `/api/v1/games/${id}/config/graduation`, { pass_within_days: 7 }, { "Idempotency-Key": "hand-2" }],
      ["POST", `/api/v1/games/${id}/lock`, {}, { "Idempotency-Key": "hand-3", "If-Match": v }],
    ]) {
      const r = await api(page, m, p, b, h);
      expect(r.status, `${m} ${p}`).toBe(409);
      expect(r.body.type, `${m} ${p}`).toMatch(/game-locked$/);
    }
    const after = await server(page, id);
    expect(after.config).toEqual(before.config);
    expect(after.version).toBe(before.version);
  });

  await test.step("8. two more games, one archived, the picker switches and is remembered after a reload", async () => {
    for (const name of ["Journey 2", "Journey 3"]) {
      await page.goto(`/simulator/new?asof=${ASOF}`);
      await page.locator("#simNewName").fill(name);
      await page.locator("#simNewGo").click();
      await expect(page).toHaveURL(/\/setup\/goal/);
    }
    const games = (await api(page, "GET", "/api/v1/games")).body.games;
    expect(games.map((g) => g.name)).toEqual(["Journey 1", "Journey 2", "Journey 3"]);
    const two = games[1].id, three = games[2].id;
    await page.goto(`/simulator/${two}?asof=${ASOF}`);
    await page.locator('#simulatorBody [data-sim="archive"]').first().click();
    await page.locator("#simArchiveYes").click();
    await expect(page.locator(".sim-archived summary")).toHaveText("Archived games, 1");
    await page.locator("#simGame").selectOption(three);
    await expect(page.locator("#simWhere")).toHaveText("Journey 3, draft");
    await page.reload();
    await expect(page.locator("#simWhere")).toHaveText("Journey 3, draft");
    expect((await server(page, two)).status).toBe("archived");
  });

  await test.step("9. every address reloads to its own screen, with no script error", async () => {
    const three = (await api(page, "GET", "/api/v1/games")).body.games[2].id;
    for (const [addr, sel] of [["/", "#simulatorTab"], ["/simulator", "#simulatorTab"], [`/simulator/${id}`, ".sim-path"], [`/simulator/${three}/setup/windows`, "#simForm"], [`/simulator/${three}/setup/summary`, ".sim-summary"], ["/simulator/new", "#simNewForm"], ["/settings/games", "#setGames table"], ["/help/simulator", '[data-help-pane="simulator"]']]) {
      await page.goto(`${addr}?asof=${ASOF}`);
      await expect(page.locator(sel), addr).toBeVisible();
      await page.reload();
      await expect(page.locator(sel), `${addr}, reloaded`).toBeVisible();
    }
    expect(errors).toEqual([]);
  });

  await test.step("10. at 390px and at 1440px: nothing touches, shows through or scrolls sideways, axe finds nothing, every control answers", async () => {
    const three = (await api(page, "GET", "/api/v1/games")).body.games[2].id;
    await page.unroute("**/api/v1/**"); // the audits measure the screens, not the waits
    for (const w of [390, 1440]) {
      await page.setViewportSize({ width: w, height: w === 390 ? 844 : 900 });
      for (const addr of [`/simulator/${id}`, `/simulator/${three}/setup/account`, `/simulator/${three}/setup/summary`]) {
        await page.goto(`${addr}?asof=${ASOF}`);
        await expect(page.locator("#simulatorBody > *").first()).toBeVisible();
        expect(await audits(page), `${addr} at ${w}`).toEqual([]);
        expect(await hasHorizontalOverflow(page), `${addr} at ${w}`).toBe(false);
        await expectNoViolations(page, `${addr} at ${w}`);
      }
    }
    await page.goto(`/simulator/${three}/setup/account?asof=${ASOF}`);
    expect(await controlAudit(page, "#simulatorBody")).toEqual([]);
    expect(errors).toEqual([]);
  });
});
