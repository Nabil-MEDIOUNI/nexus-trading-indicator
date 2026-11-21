// The Simulator (docs/simulator-plan.md, steps 1, 4 and 5): its home with the trader's games from the server, the path of
// nine levels and the career, a new game and its setup part by part, the summary and the lock, archiving, the top bar's game.
// Each test has its own server with no game. The drawing at its edges goes through SimulatorView.render, which draws a list
// of games without the server. Run: PW_CHANNEL=chrome npx playwright test cockpit/e2e/simulator.spec.js
const { test, expect, ASOF, expectNoViolations, hasHorizontalOverflow } = require("./fixtures");

// the Simulator's own home, with the trader's games only: no graduated test system on the server (fixtures.js, SYS)
test.use({ system: false });
const spacingAudit = require("./spacing-audit"); // nothing touching, no small text, nothing cut, room in every card
const seeThroughAudit = require("./see-through-audit"); // nothing shows through a see-through fill
const controlAudit = require("./control-audit"); // every control answers hover, press and keyboard focus

// the two audits on the page as it stands: the trader, 2026-11-20, two pictures (the path's line through the gold check, the
// practice card's line glued to its buttons): "make sure mistakes like these never happen again"
const audits = async (page) => {
  const sp = await page.evaluate(`(${spacingAudit.toString()})("#simulatorBody", 8, 12, ".sr")`);
  const see = await page.evaluate(`(${seeThroughAudit.toString()})("#simulatorBody")`);
  return [...sp.near, ...sp.small.map((x) => "small text " + x), ...sp.cut.map((x) => "cut " + x), ...sp.room.map((x) => "room " + x), ...see];
};
// a game the server would answer, with what later levels bring (units, measures, days) for the drawing
const at = (o) => ({ status: "locked", level: 1, version: 3, created_at: "2026-11-20T10:00:00+01:00", locked_at: "2026-11-20T10:05:00+01:00", archived_at: null, ...o });
const units = (n, now) => Array.from({ length: n }, (_, i) => [i < now ? "done" : i === now ? "now" : i % 5 === 4 ? "practice" : "next", `Unit ${i + 1} with a longer name to wrap`]).concat([["exam", "Exam: on unseen days"]]);
const READING = at({ id: "g_reading000", name: "Day trading v1", level: 2, days: 18, units: [["done", "The 07:00 preparation"], ["done", "London's open"], ["done", "After London"], ["now", "NY AM"], ["next", "NY midday"], ["practice", "Practice"], ["next", "NY PM"], ["exam", "Exam: your reads on unseen days"]], measures: { reading: [0.62, "on 18 days"] }, weak: 2 });
const EDGE = [
  at({ id: "g_edge000001", name: "Day trading London sweeps v1", level: 1, days: 0, units: units(1, 0) }),
  at({ id: "g_edge000002", name: "Many units", level: 3, days: 140, units: units(30, 12), measures: { reading: [0.81, "on 140 days"], consistency: [0.66, "on 22 repeats"] }, weak: 7 }),
  at({ id: "g_edge000003", name: "Last level", level: 9, days: 900, units: units(4, 4), measures: { reading: [1, "on 900 days"], consistency: [0.94, "on 80 repeats"], discipline: [0.97, "on 412 trades"], calibration: [0.88, "on 412 trades"], results: [0.71, "on 50 accounts"] } }),
  at({ id: "g_edge000004", name: "Career", level: 10, days: 1500 }),
  at({ id: "g_edge000005", name: "A draft", status: "draft", locked_at: null }),
];
const draw = (page, list, id) => page.evaluate(([l, i]) => SimulatorView.render(l, i), [list, id]);

// the server, from the page: a game made, a part set, locked, archived, as the API takes them
const api = (page, method, path, body, headers = {}) => page.evaluate(async ([m, p, b, h]) => {
  const r = await fetch(p, { method: m, headers: { "Content-Type": "application/json", ...h }, body: b === undefined ? undefined : JSON.stringify(b) });
  return { status: r.status, body: await r.json().catch(() => null) };
}, [method, path, body, headers]);
const make = async (page, name) => (await api(page, "POST", "/api/v1/games", { name, style: "day" }, { "Idempotency-Key": `make-${name}` })).body;
const lock = async (page, g) => (await api(page, "POST", `/api/v1/games/${g.id}/lock`, {}, { "Idempotency-Key": `lock-${g.id}`, "If-Match": `"${g.version}"` })).body;

// a script error anywhere on the page fails the test (2026-11-20, a fresh review: every button threw after its message was set)
const watch = (page) => { if (!page.__errs) { page.__errs = []; page.on("pageerror", (e) => page.__errs.push(e.message)); } };
const open = async (page, path = "/simulator") => {
  watch(page);
  await page.goto(`${path}?asof=${ASOF}`);
  await expect(page.locator("#simulatorTab")).toBeVisible();
  await expect(page.locator("#simulatorBody [aria-busy]")).toHaveCount(0);
};

test.describe("the Simulator's home with the trader's games", () => {
  test("with no game: the one empty state, its New game, the address and the rail", async ({ page }) => {
    await open(page);
    await expect(page.locator("#railSimulator")).toHaveAttribute("aria-current", "page");
    await expect(page).toHaveTitle(/^Simulator \| Nexus Cockpit$/);
    await expect(page.locator(".empty-state:visible")).toHaveCount(1);
    await expect(page.locator(".empty-state-title")).toHaveText("No game yet");
    await expect(page.locator("#simulatorBody").getByRole("link", { name: "New game" })).toHaveCount(1);
    await expect(page.locator(".sim-path")).toHaveCount(0);
    await expect(page.locator("#simWhere")).toBeHidden();
    await page.locator("#simulatorBody").getByRole("link", { name: "New game" }).click();
    await expect(page).toHaveURL(/\/simulator\/new$/);
    expect(page.__errs).toEqual([]);
  });

  test("a new game: a double click makes one, an empty name and a taken name are refused in words", async ({ page }) => {
    await open(page, "/simulator/new");
    await page.locator("#simNewGo").click();
    await expect(page.locator("#simNewName-err")).toHaveText("Give the game a name.");
    await expect(page.locator("#simNewName")).toHaveAttribute("aria-invalid", "true");
    await page.locator("#simNewName").fill("Day trading v1");
    await page.locator("#simNewGo").dblclick();
    await expect(page).toHaveURL(/\/simulator\/g_[a-z0-9]+\/setup\/goal$/);
    expect((await api(page, "GET", "/api/v1/games")).body.games.length).toBe(1);
    await page.goto(`/simulator/new?asof=${ASOF}`);
    await page.locator("#simNewName").fill("day trading V1");
    await page.locator("#simNewGo").click();
    await expect(page.locator("#simNewName-err")).toHaveText("Another game has this name. Pick another.");
    expect(page.__errs).toEqual([]);
  });

  test("setting up: each change is saved, survives a reload, the list shows it, a refused value says why", async ({ page }) => {
    await open(page);
    const g = await make(page, "Setup one");
    await open(page, `/simulator/${g.id}/setup/days`);
    await page.locator("#simf-days-readable_pct").fill("90");
    await expect(page.locator("#simSaveState")).toHaveText(/^Saved at \d\d:\d\d$/);
    await page.locator("#simf-days-weekends").check();
    await expect.poll(async () => (await api(page, "GET", `/api/v1/games/${g.id}`)).body.config.days).toMatchObject({ readable_pct: 90, weekends: true });
    await expect(page.locator('.sim-parts a[href$="/days"] .sim-part-t span')).toHaveText("90% readable, 12 months sealed, weekends too");
    await page.reload();
    await expect(page.locator("#simf-days-readable_pct")).toHaveValue("90");
    await expect(page.locator("#simf-days-weekends")).toBeChecked();
    await page.locator("#simf-days-sealed_months").fill("40");
    await expect(page.locator("#simf-days-sealed_months-err")).toContainText("Not saved");
    await expect(page.locator("#simf-days-sealed_months")).toHaveAttribute("aria-invalid", "true");
    expect((await api(page, "GET", `/api/v1/games/${g.id}`)).body.config.days.sealed_months).toBe(12);
    await page.locator("#simf-days-sealed_months").fill("18");
    await expect(page.locator("#simf-days-sealed_months-err")).toBeHidden();
    await expect.poll(async () => (await api(page, "GET", `/api/v1/games/${g.id}`)).body.config.days.sealed_months).toBe(18);
    expect(page.__errs).toEqual([]);
  });

  test("a learning market is never a test market, the style and Claude's choices save from their switches", async ({ page }) => {
    await open(page);
    const g = await make(page, "Markets one");
    await open(page, `/simulator/${g.id}/setup/markets`);
    await page.locator('label.set-chip:has(input[data-f=learning][value="AAVE"])').click();
    await expect(page.locator('input[data-f=test][value="AAVE"]')).toBeDisabled();
    await expect.poll(async () => (await api(page, "GET", `/api/v1/games/${g.id}`)).body.config.markets.learning).toContain("AAVE");
    const m = (await api(page, "GET", `/api/v1/games/${g.id}`)).body.config.markets;
    expect(m.test.filter((x) => m.learning.includes(x))).toEqual([]);
    await open(page, `/simulator/${g.id}/setup/goal`);
    await page.getByRole("button", { name: "Swing trading" }).click();
    await expect.poll(async () => (await api(page, "GET", `/api/v1/games/${g.id}`)).body.config.goal.style).toBe("swing");
    await open(page, `/simulator/${g.id}/setup/claude`);
    await page.getByRole("button", { name: "3", exact: true }).click();
    await expect.poll(async () => (await api(page, "GET", `/api/v1/games/${g.id}`)).body.config.claude.questions_before_reveal).toBe(3);
  });

  test("a change made in another tab is never overwritten: the newest is shown", async ({ page }) => {
    await open(page);
    const g = await make(page, "Two tabs");
    await open(page, `/simulator/${g.id}/setup/graduation`);
    await api(page, "PUT", `/api/v1/games/${g.id}/config/graduation`, { pass_within_days: 30 }, { "Idempotency-Key": "other-tab" });
    await page.locator("#simf-graduation-pass_within_days").fill("14");
    await expect(page.locator("#toast")).toHaveText("This game changed in another tab. The newest is shown.");
    await expect(page.locator("#simf-graduation-pass_within_days")).toHaveValue("30");
    expect((await api(page, "GET", `/api/v1/games/${g.id}`)).body.config.graduation.pass_within_days).toBe(30);
  });

  test("the summary says what the server holds, the lock is asked once and opens level 1, a locked setup leads to the game", async ({ page }) => {
    await open(page);
    const g = await make(page, "To lock");
    await api(page, "PUT", `/api/v1/games/${g.id}/config/account`, { size: 10000, pass_pct: 8, floor_pct: 5, day_loss_pct: 2, risk_pct: 0.5 }, { "Idempotency-Key": "acc" });
    await open(page, `/simulator/${g.id}/setup/summary`);
    const acct = page.locator(".sim-summary > div").filter({ has: page.locator("dt", { hasText: /^Account$/ }) });
    await expect(acct.locator("dd span")).toHaveText(["10,000 USD", "Passes at +8%", "Floor at -5%", "A day ends at -2%", "0.5% risk a trade"]);
    await page.locator("#simLock").click();
    await expect(page.locator("#simLockDlg")).toBeVisible();
    await page.locator("#simLockNo").click();
    await expect(page.locator("#simLockDlg")).toBeHidden();
    expect((await api(page, "GET", `/api/v1/games/${g.id}`)).body.status).toBe("draft");
    await page.locator("#simLock").click();
    await page.locator("#simLockYes").dblclick();
    await expect(page).toHaveURL(new RegExp(`/simulator/${g.id}$`));
    await expect(page.locator('.sim-level[data-state="current"] h3')).toContainText("Level 1. The tools");
    await expect(page.locator("#simWhere")).toHaveText("To lock, level 1");
    expect((await api(page, "GET", `/api/v1/games/${g.id}`)).body.status).toBe("locked");
    await page.goto(`/simulator/${g.id}/setup/days?asof=${ASOF}`);
    await expect(page).toHaveURL(new RegExp(`/simulator/${g.id}$`));
    expect(page.__errs).toEqual([]);
  });

  test("a draft shows what is left and its locked path, archiving is asked once, the picker switches and is remembered", async ({ page }) => {
    await open(page);
    const a = await make(page, "First");
    const b = await make(page, "Second");
    await lock(page, b);
    await open(page, `/simulator/${a.id}`);
    await expect(page.locator(".sim-draft h3")).toHaveText("Finish setting up First");
    await expect(page.locator('.sim-level[data-state="current"]')).toHaveCount(0);
    await expect(page.locator(".rp-says")).toHaveText("First: a draft. Set it up, then lock it to start.");
    await expect(page.locator("#simWhere")).toHaveText("First, draft");
    await page.locator("#simGame").selectOption({ label: "Second" });
    await expect(page).toHaveURL(new RegExp(`/simulator/${b.id}$`));
    await expect(page.locator(".rp-says")).toHaveText("Second: level 1 of 9, no day played yet.");
    await open(page, "/simulator");
    await expect(page.locator(".rp-says")).toHaveText("Second: level 1 of 9, no day played yet."); // remembered
    await page.getByRole("button", { name: "Archive this game" }).click();
    await page.locator("#simArchiveNo").click();
    expect((await api(page, "GET", `/api/v1/games/${b.id}`)).body.status).toBe("locked");
    await page.getByRole("button", { name: "Archive this game" }).click();
    await page.locator("#simArchiveYes").click();
    await expect(page).toHaveURL(/\/simulator$/);
    await expect(page.locator(".rp-says")).toHaveText("First: a draft. Set it up, then lock it to start.");
    await expect(page.locator(".sim-archived summary")).toHaveText("Archived games, 1");
    expect(page.__errs).toEqual([]);
  });

  test("every address reloads to its screen, one that leads nowhere says so, the server down says so", async ({ page }) => {
    await open(page);
    const g = await make(page, "Addresses");
    for (const [path, sel] of [["/simulator", ".sim-draft"], [`/simulator/${g.id}`, ".sim-draft"], ["/simulator/new", "#simNewName"], [`/simulator/${g.id}/setup/chart`, "#simForm"], [`/simulator/${g.id}/setup/summary`, "#simLock"]]) {
      await open(page, path);
      await expect(page.locator(sel), path).toBeVisible();
      await page.reload();
      await expect(page.locator(sel), `${path} reloaded`).toBeVisible();
    }
    await open(page, "/simulator/g_nothere000");
    await expect(page.locator(".empty-state-title")).toHaveText("Game not found");
    await open(page, "/simulator/nothing/here");
    await expect(page.locator(".empty-state-title")).toHaveText("Page not found");
    await page.route("**/api/v1/games", (r) => r.abort());
    await open(page, "/simulator");
    await expect(page.locator(".empty-state-title")).toHaveText("The server does not answer");
    await page.unroute("**/api/v1/games");
    await page.goto(`/chart?asof=${ASOF}`);
    await page.locator("#railSimulator").click();
    await expect(page).toHaveURL(/\/simulator$/);
    expect(page.__errs).toEqual([]);
  });

  test("the first frame, before the scripts run, is the Simulator's on its addresses", async ({ page }) => {
    await page.route("**/main.js", (r) => r.abort());
    for (const path of ["/simulator", "/simulator/new", "/simulator/g_abcdef0001/setup/goal"]) {
      await page.goto(`${path}?asof=${ASOF}`);
      expect(await page.evaluate(() => [document.documentElement.dataset.tab, document.documentElement.dataset.area, document.documentElement.classList.contains("review-on")]), path).toEqual(["simulator", "simulator", false]);
      await expect(page.locator("#railSimulator")).toHaveAttribute("aria-current", "page");
    }
  });
});

test.describe("the Simulator's drawing at its edges", () => {
  test("the path holds the nine levels and the career: mastered, current with its units, locked with what unlocks each", async ({ page }) => {
    await open(page);
    await draw(page, [READING]);
    const levels = page.locator(".sim-path > .sim-level");
    await expect(levels).toHaveCount(10);
    await expect(levels.locator("h3")).toContainText(["Level 1. The tools", "Level 2. Reading", "Level 3. Deciding", "Level 4. Concepts", "Level 5. The rules", "Level 6. The co-pilot", "Level 7. The backtest", "Level 8. The proof", "Level 9. Going live", "Career"]);
    await expect(page.locator('.sim-level[data-state="done"]')).toHaveCount(1);
    await expect(page.locator('.sim-level[data-state="current"]')).toHaveCount(1);
    await expect(page.locator('.sim-level[data-state="locked"]')).toHaveCount(8);
    for (const l of await page.locator('.sim-level[data-state="locked"]').all()) await expect(l.locator(".sim-unlock")).toContainText(/^Unlocks when: \S/);
    await expect(levels.nth(2).locator(".sim-unlock")).toHaveText("Unlocks when: it predicts your read before you give it, often enough");
    const current = page.locator('.sim-level[data-state="current"]');
    await expect(current.locator(".sim-unit")).toHaveCount(8);
    await expect(current.locator('[role="progressbar"]')).toHaveAttribute("aria-valuenow", "3");
    await expect(page.locator(".sim-weak")).toHaveText("2 units need work. They come back on your path.");
  });

  test("the last level and the career, and a draft's path all locked", async ({ page }) => {
    await open(page);
    await draw(page, EDGE, "g_edge000003");
    await expect(page.locator('.sim-level[data-state="done"]')).toHaveCount(8);
    await expect(page.locator(".sim-path > .sim-level").nth(9)).toHaveAttribute("data-state", "locked");
    await draw(page, EDGE, "g_edge000004");
    await expect(page.locator('.sim-level[data-state="done"]')).toHaveCount(9);
    await expect(page.locator(".sim-path > .sim-level").nth(9)).toHaveAttribute("data-state", "current");
    await expect(page.locator(".rp-says")).toHaveText("Career: every level mastered, 1500 days played.");
    await draw(page, EDGE, "g_edge000005");
    await expect(page.locator('.sim-level[data-state="locked"]')).toHaveCount(10);
    await expect(page.locator(".sim-path > .sim-level").first().locator(".sim-unlock")).toHaveText("Unlocks when: the game is set up and locked");
  });

  test("the path's line joins the nodes' middles and ends at the last node", async ({ page }) => {
    await open(page);
    for (const list of [[READING], [EDGE[3]], [EDGE[4]]]) {
      await draw(page, list);
      const gaps = await page.evaluate(() => {
        const lis = [...document.querySelectorAll(".sim-path > .sim-level")], mid = (li) => { const r = li.querySelector(".sim-node").getBoundingClientRect(); return r.top + r.height / 2; };
        return lis.map((li, i) => {
          const s = getComputedStyle(li, "::before"), drawn = s.content !== "none" && s.display !== "none";
          if (i === lis.length - 1) return drawn ? "the last node has a line after it" : null;
          if (!drawn) return `no line after node ${i + 1}`;
          const top = li.getBoundingClientRect().top + parseFloat(s.top), bottom = top + parseFloat(s.height);
          return Math.abs(top - mid(li)) > 1 || Math.abs(bottom - mid(lis[i + 1])) > 1 ? `line ${i + 1} runs ${top.toFixed(0)} to ${bottom.toFixed(0)}` : null;
        }).filter(Boolean);
      });
      expect(gaps, list[0].name).toEqual([]);
    }
  });

  test("a game's words, ids and numbers go into the page as text, never as markup", async ({ page }) => {
    await open(page);
    const bad = '<img src=x onerror="window.__hit=1">"';
    await draw(page, [at({ id: `x"><img src=x onerror="window.__hit=1">`, name: bad, level: bad, days: bad, units: [["weird", bad], ["done", bad]], weak: bad })]);
    expect(await page.evaluate(() => [document.querySelectorAll("#simulatorBody img").length, window.__hit || 0])).toEqual([0, 0]);
    await expect(page.locator(".rp-says")).toContainText("<img src=x");
  });

  for (const [w, h] of [[320, 640], [390, 844], [820, 1100], [1024, 768], [1440, 1000], [1920, 1080]]) {
    test(`at ${w}px: nothing touching, nothing seen through a fill, no sideways scroll, no accessibility fault`, async ({ page }) => {
      await page.setViewportSize({ width: w, height: h });
      await open(page);
      expect(await audits(page), `no game at ${w}px`).toEqual([]);
      for (const g of [READING, ...EDGE]) {
        await draw(page, [READING, ...EDGE], g.id);
        await expect(page.locator(".rp-says")).toContainText(g.name);
        expect(await hasHorizontalOverflow(page), `${g.name} at ${w}px`).toBe(false);
        expect(await audits(page), `${g.name} at ${w}px`).toEqual([]);
      }
      if (w === 390 || w === 1440) await expectNoViolations(page, `the Simulator at ${w}px`);
      const path = await page.locator(".sim-path").boundingBox(), side = await page.locator(".sim-side").boundingBox();
      if (w < 1024) expect(side.y).toBeGreaterThan(path.y + path.height - 1);
      else expect(side.x).toBeGreaterThan(path.x + path.width);
    });
  }
});

test.describe("the setup at every width", () => {
  for (const [w, h] of [[320, 640], [390, 844], [1440, 1000]]) {
    test(`at ${w}px every part: nothing touching, nothing seen through, no sideways scroll`, async ({ page }) => {
      await page.setViewportSize({ width: w, height: h });
      await open(page);
      const g = await make(page, `Width ${w}`);
      for (const part of ["goal", "markets", "days", "windows", "chart", "blindness", "account", "orders", "claude", "mastery", "graduation", "summary"]) {
        await open(page, `/simulator/${g.id}/setup/${part}`);
        await expect(page.locator(".sim-editor")).toBeVisible();
        expect(await hasHorizontalOverflow(page), `${part} at ${w}px`).toBe(false);
        expect(await audits(page), `${part} at ${w}px`).toEqual([]);
      }
      if (w < 1024) {
        await expect(page.locator(".sim-parts li:visible")).toHaveCount(1);
        await page.locator("#simPartsAll").click();
        await expect(page.locator(".sim-parts li:visible")).toHaveCount(12);
      }
      await expectNoViolations(page, `the setup at ${w}px`);
      expect(page.__errs).toEqual([]);
    });
  }
});

// 2026-11-20, the trader: "clickable elements and their hover/click effects etc. and a11y"
test.describe("every control of the Simulator answers the hand and the keyboard", () => {
  for (const [w, h] of [[390, 844], [1440, 1000]]) {
    test(`at ${w}px: hover, press, a keyboard focus ring, a hand pointer, 24 px at least`, async ({ page }) => {
      test.setTimeout(240000); // a real hover, press and focus on every control of five screens, about 0.6 s each
      await page.setViewportSize({ width: w, height: h });
      await open(page);
      expect(await controlAudit(page, "#simulatorBody"), `no game at ${w}px`).toEqual([]);
      await draw(page, [READING, EDGE[4]]);
      expect(await controlAudit(page, "#simulatorBody"), `a game at ${w}px`).toEqual([]);
      const g = await make(page, `Controls ${w}`);
      for (const part of ["goal", "days", "windows", "summary"]) {
        await open(page, `/simulator/${g.id}/setup/${part}`);
        expect(await controlAudit(page, "#simulatorBody"), `${part} at ${w}px`).toEqual([]);
      }
      await open(page, `/simulator/${g.id}`);
      expect(await controlAudit(page, "#simulatorBody"), `a draft at ${w}px`).toEqual([]);
      if (w >= 768) expect(await controlAudit(page, ".topbar-in", { skip: ":not(#simWhere)" }), "the top bar's game").toEqual([]);
    });
  }
});

// the see-through audit itself: each case it must see, wherever it sits on the page, and a clean page it must pass
test.describe("the see-through audit", () => {
  const CASES = `<style>
    body { margin: 0; background: #fff; font: 14px sans-serif; } .far { height: 2400px; }
    .box { position: relative; width: 120px; height: 60px; margin: 20px; }
    .soft { background: rgba(200, 150, 0, .2); }
    .solid { background: #f8efd9; }
    .lined { position: relative; } .lined::before { content: ""; position: absolute; left: 50px; top: 0; width: 2px; height: 400px; background: #ccc; }
    .moved { position: relative; } .moved::before { content: ""; position: absolute; left: 50%; top: 0; width: 2px; height: 400px; background: #ccc; transform: translateX(-50%); }
    .under { position: absolute; inset: 0; background: #08f; } .ghost { pointer-events: none; }
    .sib { position: relative; height: 0; } .sib::before { content: ""; position: absolute; left: 0; top: 0; width: 200px; height: 2px; background: #000; }
  </style>`;
  const run = (page) => page.evaluate(`(${seeThroughAudit.toString()})("body")`);
  test("it sees what shows through below the fold, under a pointer-events none layer, from an ancestor's moved line and a sibling's line", async ({ page }) => {
    await page.setViewportSize({ width: 400, height: 300 });
    await page.setContent(`${CASES}<div class="far"></div>
      <div class="box"><div class="under ghost"></div><div class="box soft" id="a" style="margin:0"></div></div>
      <div class="lined"><div class="box soft" id="b"></div></div>
      <div class="moved" style="width:200px"><div class="box soft" id="c" style="margin:20px 40px"></div></div>
      <div class="sib"></div><div class="box soft" id="d" style="margin-top:-10px"></div>`);
    const found = (await run(page)).join("\n");
    for (const id of ["#a", "#b", "#c", "#d"]) expect(found, id).toContain(`div${id}`);
  });
  test("it passes solid fills over lines and see-through fills over nothing", async ({ page }) => {
    await page.setContent(`${CASES}<div class="lined"><div class="box solid"></div></div><div class="far"></div><div class="box soft"></div><div class="box soft"></div>`); // the line (400px) ends inside the spacer
    expect(await run(page)).toEqual([]);
  });
});

// 2026-11-21, a fresh review of steps 4 and 5: each finding with its test (none of them waits for "Saved" between actions)
test.describe("the setup's saves, after their review", () => {
  const puts = (page) => { const out = []; page.on("request", (r) => { if (r.method() === "PUT") out.push(r.url().split("/config/")[1]); }); return out; };

  test("a change made just before leaving the part, the page or the tab is saved, and only to its own part", async ({ page }) => {
    await open(page);
    const g = await make(page, "Leaving");
    const sent = puts(page);
    await open(page, `/simulator/${g.id}/setup/goal`);
    await page.locator("#simf-goal-name").fill("Renamed");
    await page.getByRole("link", { name: "Next" }).click(); // within the half second the typing waits
    await expect.poll(async () => (await api(page, "GET", `/api/v1/games/${g.id}`)).body.config.goal.name).toBe("Renamed");
    await expect(page.locator("#simForm")).toBeVisible();
    await page.waitForTimeout(900);
    expect(sent.filter((p) => p !== "goal")).toEqual([]); // nothing written to the part he moved to
    await page.locator('label.set-chip:has(input[data-f=learning][value="AAVE"])').waitFor();
    await open(page, `/simulator/${g.id}/setup/days`);
    await page.locator("#simf-days-readable_pct").fill("95");
    await page.locator("#railChart").click(); // another page at once
    await expect.poll(async () => (await api(page, "GET", `/api/v1/games/${g.id}`)).body.config.days.readable_pct).toBe(95);
    // the tab leaves at once: in a context of its own, without the harness's request routing (a request started while a page
    // unloads is dropped when Playwright routes requests, and a browser with no routing sends it: probed 2026-11-21)
    const clean = await page.context().browser().newContext();
    const tab = await clean.newPage();
    await tab.goto(new URL(`/simulator/${g.id}/setup/days?asof=${ASOF}`, page.url()).href);
    await tab.locator("#simForm").waitFor();
    await tab.locator("#simf-days-sealed_months").fill("18");
    await tab.reload();
    await expect.poll(async () => (await api(page, "GET", `/api/v1/games/${g.id}`)).body.config.days.sealed_months).toBe(18);
    await clean.close();
    expect(page.__errs).toEqual([]);
  });

  test("two quick changes while a save is on its way are both kept, never taken for another tab", async ({ page }) => {
    await open(page);
    const g = await make(page, "Quick");
    await page.route("**/config/**", async (r) => { await new Promise((ok) => setTimeout(ok, 400)); await r.continue(); });
    await open(page, `/simulator/${g.id}/setup/windows`);
    await page.locator('label.set-chip:has(input[value="ny_pm"])').click();
    await page.waitForTimeout(100);
    await page.locator('label.set-chip:has(input[value="ny_midday"])').click();
    await expect.poll(async () => (await api(page, "GET", `/api/v1/games/${g.id}`)).body.config.windows.checkpoints, { timeout: 8000 }).toEqual(["london", "after_london", "ny_am"]);
    await expect(page.locator("#toast")).not.toHaveText(/another tab/);
    await expect(page.locator('input[value="ny_midday"]')).not.toBeChecked();
    await page.locator('label.set-chip:has(input[value="ny_am"])').click();
    await page.getByRole("link", { name: "Next" }).click(); // in the app, its save still on its way
    await page.locator('.sim-parts a[href$="/summary"]').click();
    await page.locator("#simLock").click();
    await page.locator("#simLockYes").click();
    await expect(page).toHaveURL(new RegExp(`/simulator/${g.id}$`));
    expect((await api(page, "GET", `/api/v1/games/${g.id}`)).body.config.windows.checkpoints).toEqual(["london", "after_london"]);
  });

  test("a part reopened while its save is still on its way shows what was chosen, and the next change keeps it", async ({ page }) => {
    await open(page);
    const g = await make(page, "Reopened");
    await page.route("**/config/**", async (r) => { await new Promise((ok) => setTimeout(ok, 600)); await r.continue(); });
    await open(page, `/simulator/${g.id}/setup/windows`);
    await page.locator('label.set-chip:has(input[value="london"])').click();
    await page.getByRole("link", { name: "Next" }).click();
    await page.getByRole("link", { name: "Back", exact: true }).click();
    await expect(page.locator('input[value="london"]')).not.toBeChecked();
    await page.locator('label.set-chip:has(input[value="after_london"])').click();
    await expect.poll(async () => (await api(page, "GET", `/api/v1/games/${g.id}`)).body.config.windows.checkpoints, { timeout: 8000 }).toEqual(["ny_am", "ny_midday", "ny_pm"]);
  });

  // 2026-11-21, a third fresh review: the lock is for good, so it never seals what the screen did not show
  test("a value refused on the way to the summary is never shown there, and the lock waits until it is read", async ({ page }) => {
    await open(page);
    const g = await make(page, "Refused");
    await page.route("**/config/**", async (r) => { await new Promise((ok) => setTimeout(ok, 600)); await r.continue(); });
    await open(page, `/simulator/${g.id}/setup/account`);
    await page.locator("#simf-account-risk_pct").fill("9");
    await page.locator('.sim-parts a[href$="/summary"]').click();
    await page.locator("#simLock").click(); // at once, the refused save still on its way
    await expect(page.locator("#toast")).toContainText(/not saved/i);
    await expect(page.locator("#simLockDlg")).not.toBeVisible();
    await expect(page.locator(".sim-summary")).toContainText("1% risk a trade");
    await expect(page.locator(".sim-summary")).not.toContainText("9% risk a trade");
    await page.locator("#simLock").click(); // read now: the lock is asked
    await expect(page.locator("#simLockDlg")).toBeVisible();
  });

  test("a change from another tab found while the lock waits stops the lock, and the newest is shown", async ({ page }) => {
    await open(page);
    const g = await make(page, "Other on lock");
    await page.route("**/config/**", async (r) => { await new Promise((ok) => setTimeout(ok, 600)); await r.continue(); });
    await open(page, `/simulator/${g.id}/setup/graduation`);
    await page.locator("#simForm").waitFor();
    // the other tab changes the game after this page read it: this page's next save is refused
    await api(page, "PUT", `/api/v1/games/${g.id}/config/account`, { size: 5000, pass_pct: 10, floor_pct: 6, day_loss_pct: 3, risk_pct: 2 }, { "Idempotency-Key": "other-tab-lock" });
    await page.locator("#simf-graduation-pass_within_days").fill("40");
    await page.locator('.sim-parts a[href$="/summary"]').click();
    await page.locator("#simLock").click(); // at once, the refused save still on its way
    await expect(page.locator("#toast")).toContainText(/another tab|not saved/i);
    await expect(page.locator("#simLockDlg")).not.toBeVisible();
    await expect(page.locator(".sim-summary")).toContainText("2% risk a trade");
    expect((await api(page, "GET", `/api/v1/games/${g.id}`)).body.status).toBe("draft");
  });

  test("once Lock and start is pressed, Escape and Keep setting it up wait for it: what the dialog says is what happens", async ({ page }) => {
    await open(page);
    const g = await make(page, "Escape on lock");
    await page.route("**/config/**", async (r) => { await new Promise((ok) => setTimeout(ok, 800)); await r.continue(); });
    await open(page, `/simulator/${g.id}/setup/account`);
    await page.locator("#simf-account-risk_pct").fill("2");
    await page.locator('.sim-parts a[href$="/summary"]').click();
    await page.locator("#simLock").click(); // waits for the save of 2
    await page.locator('.sim-parts a[href$="/account"]').click(); // he changes his mind while it waits
    await page.locator("#simf-account-risk_pct").fill("3");
    await page.locator('.sim-parts a[href$="/summary"]').click();
    await expect(page.locator("#simLockDlg")).toBeVisible();
    await expect(page.locator(".sim-summary")).toContainText("3% risk a trade");
    await page.locator("#simLockYes").click(); // waits for the save of 3
    await page.keyboard.press("Escape");
    await expect(page.locator("#simLockDlg")).toBeVisible(); // never closed while the lock it said goes on
    await expect(page).toHaveURL(new RegExp(`/simulator/${g.id}$`));
    const after = (await api(page, "GET", `/api/v1/games/${g.id}`)).body;
    expect([after.status, after.config.account.risk_pct]).toEqual(["locked", 3]);
  });

  test("after the lock, Back never opens a setup to edit, and one lock request is sent for a double click", async ({ page }) => {
    await open(page);
    const g = await make(page, "Back after lock");
    const locks = [];
    page.on("request", (r) => { if (r.url().endsWith("/lock")) locks.push(r.method()); });
    await open(page, `/simulator/${g.id}/setup/summary`);
    await page.locator("#simLock").click();
    await page.locator("#simLockYes").dblclick();
    await expect(page).toHaveURL(new RegExp(`/simulator/${g.id}$`));
    expect(locks).toEqual(["POST"]);
    await page.goBack(); // to the summary's address: it gives way to the game, in place of the summary
    await expect(page).toHaveURL(new RegExp(`/simulator/${g.id}$`));
    await expect(page.locator("#simLock")).toHaveCount(0);
    await expect(page.locator('.sim-level[data-state="current"]')).toHaveCount(1);
    // a second Back leaves: never a trap (2026-11-21, a second fresh review: each Back pushed the game again)
    await page.goBack();
    await expect(page).not.toHaveURL(new RegExp(`/simulator/${g.id}$`));
  });

  test("the top bar names the game of the setup on screen, and a new name shows at once", async ({ page }) => {
    await open(page);
    const a = await make(page, "Game A");
    const b = await make(page, "Game B");
    await open(page, `/simulator/${a.id}`);
    await expect(page.locator("#simWhere")).toHaveText("Game A, draft");
    await open(page, `/simulator/${b.id}/setup/goal`);
    await expect(page.locator("#simWhere")).toHaveText("Game B, draft");
    await page.locator("#simf-goal-name").fill("Game C");
    await expect(page.locator("#simSaveState")).toHaveText(/^Saved at/);
    await expect(page.locator(".sim-head h2")).toHaveText("Set up Game C");
    await expect(page.locator("#simLockH")).toHaveText("Lock Game C?");
    await expect(page.locator("#simWhere")).toHaveText("Game C, draft");
  });
});
