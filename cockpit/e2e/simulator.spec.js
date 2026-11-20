// The Simulator's home, step 1 of docs/simulator-plan.md: a preview with made up games to look at, nothing stored. The path
// of seven levels and the career (a mastered level, the current one with its units, the locked ones with what unlocks each),
// the game picker, the practice corner, the five measures, the system's stage, the empty state with no game.
// Run: PW_CHANNEL=chrome npx playwright test cockpit/e2e/simulator.spec.js
const { test, expect, ASOF, expectNoViolations, hasHorizontalOverflow } = require("./fixtures");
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
// made up games at their edges: a long name, many units, the last level, the career, nothing measured, everything done
const units = (n, now) => Array.from({ length: n }, (_, i) => [i < now ? "done" : i === now ? "now" : i % 5 === 4 ? "practice" : "next", `Unit ${i + 1} with a longer name to wrap`]).concat([["exam", "Exam: on unseen days"]]);
const EDGE = [
  { id: "e1", name: "Day trading London sweeps v1", level: 1, days: 0, units: units(1, 0), measures: {}, weak: 0 },
  { id: "e2", name: "Many units", level: 3, days: 140, units: units(30, 12), measures: { reading: [0.81, "on 140 days"], consistency: [0.66, "on 22 repeats"] }, weak: 7 },
  { id: "e3", name: "Last level", level: 9, days: 900, units: units(4, 4), measures: { reading: [1, "on 900 days"], consistency: [0.94, "on 80 repeats"], discipline: [0.97, "on 412 trades"], calibration: [0.88, "on 412 trades"], results: [0.71, "on 50 accounts"] }, weak: 0 },
  { id: "e4", name: "Career", level: 10, days: 1500, units: [], measures: {}, weak: 0 },
];

// a script error anywhere on the page fails the test (2026-11-20, a fresh review: every button threw after its message was set)
const open = async (page) => {
  if (!page.__errs) { page.__errs = []; page.on("pageerror", (e) => page.__errs.push(e.message)); }
  await page.goto(`/simulator?asof=${ASOF}`);
  await expect(page.locator("#simulatorTab")).toBeVisible();
  await expect(page.locator(".sim-path")).toBeVisible();
};

test.describe("the Simulator's home", () => {
  test("its address opens it, the rail marks it and the title names it", async ({ page }) => {
    await open(page);
    await expect(page.locator("#railSimulator")).toHaveAttribute("aria-current", "page");
    await expect(page).toHaveTitle(/^Simulator \| Nexus Cockpit$/);
    await page.reload();
    await expect(page.locator("#simulatorTab")).toBeVisible(); // a reload lands on the same page
    await page.goto(`/chart?asof=${ASOF}`);
    await page.locator("#railSimulator").click();
    await expect(page).toHaveURL(/\/simulator$/);
    await expect(page.locator("#simulatorTab")).toBeVisible();
  });

  test("the path holds the nine levels and the career: mastered, current, locked with what unlocks each", async ({ page }) => {
    await open(page);
    const levels = page.locator(".sim-path > .sim-level");
    await expect(levels).toHaveCount(10);
    await expect(levels.locator("h3")).toContainText(["Level 1. The tools", "Level 2. Reading", "Level 3. Deciding", "Level 4. Concepts", "Level 5. The rules", "Level 6. The co-pilot", "Level 7. The backtest", "Level 8. The proof", "Level 9. Going live", "Career"]);
    await expect(page.locator('.sim-level[data-state="done"]')).toHaveCount(1);
    await expect(page.locator('.sim-level[data-state="current"]')).toHaveCount(1);
    await expect(page.locator('.sim-level[data-state="locked"]')).toHaveCount(8);
    for (const l of await page.locator('.sim-level[data-state="locked"]').all()) await expect(l.locator(".sim-unlock")).toContainText(/^Unlocks when: \S/);
    // level 3 unlocks by level 2's exit test
    await expect(levels.nth(2).locator(".sim-unlock")).toHaveText("Unlocks when: it predicts your read before you give it, often enough");
    const current = page.locator('.sim-level[data-state="current"]');
    await expect(current.locator(".sim-unit")).toHaveCount(8);
    await expect(current.locator('.sim-unit[data-state="exam"]')).toHaveCount(1);
    await expect(current.locator('[role="progressbar"]')).toHaveAttribute("aria-valuenow", "3");
    await expect(current.getByRole("button", { name: "Continue" })).toBeVisible();
  });

  test("the picker switches the game, its path and its line", async ({ page }) => {
    await open(page);
    await page.locator("#simGame").selectOption({ label: "Scalping v1" });
    await expect(page.locator(".rp-says")).toHaveText("Scalping v1: level 1 of 9, no day played yet.");
    await expect(page.locator('.sim-level[data-state="done"]')).toHaveCount(0);
    await expect(page.locator(".sim-path > .sim-level").first()).toHaveAttribute("data-state", "current");
    await expect(page.locator("#simGame")).toBeFocused();
  });

  test("with no game it shows the one empty state, its one New game button and no path", async ({ page }) => {
    await open(page);
    await page.locator('[data-preview="none"]').click();
    await expect(page.locator(".empty-state:visible")).toHaveCount(1);
    await expect(page.locator(".empty-state-title")).toHaveText("No game yet");
    await expect(page.locator("#simulatorBody").getByRole("button", { name: "New game" })).toHaveCount(1);
    await expect(page.locator(".sim-path")).toHaveCount(0);
    await expect(page.locator('[data-preview="none"]')).toHaveAttribute("aria-pressed", "true");
  });

  test("each button of what is not built yet says so in the toast and to a screen reader, keeps the focus, and throws nothing", async ({ page }) => {
    await open(page);
    for (const [name, words] of [["Continue", "Playing a day comes with level 1."], ["New game", "Setting up a game comes next."], ["Pick a day", "Practice comes with level 1."], ["Pick a trade", "Practice comes with level 1."]]) {
      await page.locator("#simulatorBody").getByRole("button", { name }).click();
      await expect(page.locator("#toast")).toHaveText(words);
      await expect(page.locator("#announcer")).toHaveText(words);
      await expect(page.locator("#simulatorBody").getByRole("button", { name })).toBeFocused();
    }
    await page.locator('[data-preview="none"]').click();
    await page.locator(".empty-state").getByRole("button", { name: "New game" }).click();
    await expect(page.locator("#toast")).toHaveText("Setting up a game comes next.");
    expect(page.__errs).toEqual([]);
  });

  for (const [w, h] of [[320, 640], [390, 844], [820, 1100], [1024, 768], [1440, 1000], [1920, 1080]]) {
    test(`at ${w}px: nothing touching, nothing shows through a fill, with the preview's games and with games at their edges`, async ({ page }) => {
      await page.setViewportSize({ width: w, height: h });
      await open(page);
      expect(await audits(page), `the preview at ${w}px`).toEqual([]);
      await page.locator('[data-preview="none"]').click();
      expect(await audits(page), `no game at ${w}px`).toEqual([]);
      await page.locator('[data-preview="games"]').click();
      await page.evaluate((g) => SimulatorView.preview(g), EDGE);
      for (const g of EDGE) {
        await page.locator("#simGame").selectOption(g.id);
        await expect(page.locator(".rp-says")).toContainText(g.name);
        expect(await hasHorizontalOverflow(page), `${g.name} at ${w}px`).toBe(false);
        expect(await audits(page), `${g.name} at ${w}px`).toEqual([]);
      }
    });
  }

  test("the last level and the career: level 9 current shows the career locked, a game past level 9 shows the career current", async ({ page }) => {
    await open(page);
    await page.evaluate((g) => SimulatorView.preview(g), EDGE);
    await page.locator("#simGame").selectOption("e3");
    await expect(page.locator('.sim-level[data-state="done"]')).toHaveCount(8);
    await expect(page.locator(".sim-path > .sim-level").nth(8)).toHaveAttribute("data-state", "current");
    await expect(page.locator(".sim-path > .sim-level").nth(9)).toHaveAttribute("data-state", "locked");
    await page.locator("#simGame").selectOption("e4");
    await expect(page.locator('.sim-level[data-state="done"]')).toHaveCount(9);
    await expect(page.locator(".sim-path > .sim-level").nth(9)).toHaveAttribute("data-state", "current");
    await expect(page.locator('.sim-level[data-state="locked"]')).toHaveCount(0);
    await expect(page.locator(".rp-says")).toHaveText("Career: every level mastered, 1500 days played.");
  });

  for (const [w, h] of [[390, 844], [820, 1100], [1440, 1000]]) {
    test(`at ${w}px: no sideways scroll, the side under the path below 1024px, no accessibility fault`, async ({ page }) => {
      await page.setViewportSize({ width: w, height: h });
      await open(page);
      expect(await hasHorizontalOverflow(page)).toBe(false);
      const path = await page.locator(".sim-path").boundingBox(), side = await page.locator(".sim-side").boundingBox();
      if (w < 1024) expect(side.y).toBeGreaterThan(path.y + path.height - 1);
      else expect(side.x).toBeGreaterThan(path.x + path.width);
      await expectNoViolations(page, `the Simulator at ${w}px`);
    });
  }
});

// 2026-11-20, a fresh review of step 1: each finding with its test
test.describe("the Simulator's home, after its review", () => {
  test("the first frame, before the scripts run, is the Simulator's: its panel and its mark on the rail", async ({ page }) => {
    await page.route("**/main.js", (r) => r.abort());
    await page.goto(`/simulator?asof=${ASOF}`);
    expect(await page.evaluate(() => [document.documentElement.dataset.tab, document.documentElement.dataset.area, document.documentElement.classList.contains("review-on")])).toEqual(["simulator", "simulator", false]);
    await expect(page.locator("#railSimulator")).toHaveAttribute("aria-current", "page");
    await expect(page.locator("#railReviews")).not.toHaveAttribute("aria-current", "page");
  });

  test("an address under /simulator/ that leads nowhere is not served", async ({ page }) => {
    expect((await page.request.get("/simulator/anything")).status()).toBe(404);
  });

  test("the path's line joins the nodes' middles and ends at the last node", async ({ page }) => {
    await open(page);
    for (const id of ["g1", "g2"]) {
      await page.locator("#simGame").selectOption(id);
      const gaps = await page.evaluate(() => {
        const lis = [...document.querySelectorAll(".sim-path > .sim-level")], mid = (li) => { const r = li.querySelector(".sim-node").getBoundingClientRect(); return r.top + r.height / 2; };
        return lis.map((li, i) => {
          const s = getComputedStyle(li, "::before"), drawn = s.content !== "none" && s.display !== "none";
          if (i === lis.length - 1) return drawn ? "the last node has a line after it" : null;
          if (!drawn) return `no line after node ${i + 1}`;
          const top = li.getBoundingClientRect().top + parseFloat(s.top), bottom = top + parseFloat(s.height);
          return Math.abs(top - mid(li)) > 1 || Math.abs(bottom - mid(lis[i + 1])) > 1 ? `line ${i + 1} runs ${top.toFixed(0)} to ${bottom.toFixed(0)}, nodes at ${mid(li).toFixed(0)} and ${mid(lis[i + 1]).toFixed(0)}` : null;
        }).filter(Boolean);
      });
      expect(gaps, id).toEqual([]);
    }
    // the career taller than its node: still no line below it
    await page.evaluate(() => SimulatorView.preview([{ id: "c", name: "Career", level: 10, days: 3, units: [["now", "A unit"], ["exam", "Exam"]], measures: {}, weak: 0 }]));
    expect(await page.evaluate(() => getComputedStyle([...document.querySelectorAll(".sim-path > .sim-level")].pop(), "::before").content)).toBe("none");
  });


  test("a game's words and ids go into the page as text, never as markup", async ({ page }) => {
    await open(page);
    const bad = '<img src=x onerror="window.__hit=1">"';
    await page.evaluate((b) => SimulatorView.preview([{ id: `x"><img src=x onerror="window.__hit=1">`, name: b, level: b, days: b, units: [["weird", b], ["done", b]], measures: {}, weak: b }]), bad);
    expect(await page.evaluate(() => [document.querySelectorAll("#simulatorBody img").length, window.__hit || 0])).toEqual([0, 0]);
    await expect(page.locator(".rp-says")).toContainText("<img src=x");
    expect(await page.evaluate(() => [...document.querySelectorAll(".sim-unit .sr")].map((e) => e.textContent).filter((t) => /undefined/.test(t)))).toEqual([]);
  });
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

// 2026-11-20, the trader: "clickable elements and their hover/click effects etc. and a11y"
test.describe("every control of the Simulator answers the hand and the keyboard", () => {
  for (const [w, h] of [[390, 844], [1440, 1000]]) {
    test(`at ${w}px: hover, press, a keyboard focus ring, a hand pointer, 24 px at least`, async ({ page }) => {
      await page.setViewportSize({ width: w, height: h });
      await open(page);
      expect(await controlAudit(page, "#simulatorBody"), `with games at ${w}px`).toEqual([]);
      await page.locator('[data-preview="none"]').click();
      expect(await controlAudit(page, "#simulatorBody"), `no game at ${w}px`).toEqual([]);
    });
  }
});
