// Reviews (web/reviews-view.js,): the page itself. Every trade the trader reviews has its own address, the chart is borrowed
// from the Chart tab, the list, the folds, the layout, the keyboard and the spacing as the eye sees it.
const { test, expect, ASOF } = require("./fixtures");
const { goReviews, AT, setup, seed, idOf, ready, trades, talk, finished, openReviews } = require("./reviews-helpers");
const spacingAudit = require("./spacing-audit"); // the Review's spacing, as the eye sees it
const fs = require("fs");
const path = require("path");

test.use({ serverEnv: { NEXUS_CLAUDE_CMD: path.join(__dirname, "fake-claude.py") } });


// the trader: "if they are going to use Claude, so be it. But it has to be clear that it's going to be using Claude": every
// button of a review that asks Claude names Claude on its face, through the steps of a review
test("every button that asks Claude says Claude on its face", async ({ page, app }) => {
  const CLAUDE = ["#reviewSend", "#reviewStart", "#reviewPropose", "#reviewStoryAsk", "#reviewRedo", "#reviewFill", "#reviewFinish", "#reviewCheck", "#reviewRetry", "[data-phrase]"];
  seed(app, 1);
  await finished(page, idOf(1)); // a review whose talk is done: the story, the verdict and the redo ask Claude
  await openReviews(page);
  const seen = new Set();
  const look = async () => {
    for (const sel of CLAUDE) {
      for (const b of await page.locator(sel).all()) {
        if (!(await b.isVisible())) continue;
        const words = ((await b.innerText()) + " " + ((await b.getAttribute("aria-label")) || "")).trim();
        expect(words, sel).toMatch(/Claude/);
        seen.add(sel);
      }
    }
  };
  await look();
  await talk(page);
  await look();
  expect(seen.size, [...seen].join(" ")).toBeGreaterThanOrEqual(3);
});

// one trade, two records linked: a review logs the ledger's trade, and Similar trades shows the setup's record
test.describe("the review and the journal", () => {
  test("Similar trades under the position; a review carries no journal link", async ({ page, app }) => {
    const mk = (t, name) => page.evaluate(async ([t, name]) => {
      const r = await fetch("/api/reviews/trades", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ coin: "ALGO", tf: "5m", side: 1, entryTime: t, entry: 0.0968, stop: 0.0955, target: 0.099 }) }).then((x) => x.json());
      await fetch("/api/reviews/trades/update", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ id: r.trade.id, changes: { name } }) });
      return r.trade.id;
    }, [t, name]);
    await page.goto(`/journal?asof=${ASOF}`); // any page: the trades are made through the API
    const other = await mk(AT - 3 * 3600000, "London Asia Sweep, 5m CHoCH 0.5");
    const id = await mk(AT, "London Asia Sweep, 5m CHoCH 0.5");
    await openReviews(page, "/" + encodeURIComponent(id));
    const sim = page.locator(".review-similar");
    await expect(sim).toContainText("Your other trades of this setup: 1");
    await expect(sim.locator(`a[href="/trade/${encodeURIComponent(other)}"]`)).toHaveCount(1);
    await expect(sim).toContainText("Not in Backtest under this name");
    await expect(page.locator("#reviewToJournal, .review-journal-row")).toHaveCount(0); // the journal is the forward test, no ledger link
  });
});

test.describe("Reviews", () => {
  test("its own addresses: /review opens the newest trade at its entry, each trade has its address, Back and Forward walk them", async ({ page, app }) => {
    seed(app);
    await openReviews(page);
    await expect(page).toHaveURL(new RegExp(`/trade/${encodeURIComponent(idOf(1)).replace(/[|]/g, "\\|")}`));
    expect(await page.evaluate(() => ChartView.chart.replay.state().moment)).toBe(AT - 900000); // blind at the entry
    await page.locator("#reviewItems button[data-trade]").nth(1).click();
    await ready(page);
    await expect(page).toHaveURL(new RegExp(encodeURIComponent(idOf(2)).replace(/[|]/g, "\\|")));
    await page.waitForFunction((m) => ChartView.chart.replay.state().moment === m, AT - 2 * 900000);
    await page.goBack();
    await page.waitForFunction((id) => ChartView.review && ChartView.review.t.id === id, idOf(1));
    // a trade's address opens that trade directly
    await openReviews(page, "/" + encodeURIComponent(idOf(3)));
    expect(await page.evaluate(() => ChartView.review.t.id)).toBe(idOf(3));
  });

  test("the chart goes back to the Chart tab as the trader left it, and Reviews gets it again", async ({ page, app }) => {
    seed(app);
    await page.addInitScript(() => { try { localStorage.setItem("nexusChartView", JSON.stringify({ coin: "ALGO", tf: "5m" })); } catch (e) { /* storage blocked */ } });
    await openReviews(page);
    await page.locator("#railChart").click();
    await page.waitForFunction(() => document.getElementById("chartTab").contains(document.getElementById("cvRoot")) && !ChartView.review && ChartView.chart.state.ready === "ALGO|5m");
    expect(await page.evaluate(() => ({ replay: ChartView.chart.replay.on, review: document.body.classList.contains("review-mode") }))).toEqual({ replay: false, review: false });
    await expect(page).toHaveURL(/\/chart(\?[^#]*)?(#.*)?$/); // the Chart's own address
    await goReviews(page);
    await ready(page);
    expect(await page.evaluate(() => document.getElementById("reviewChart").contains(document.getElementById("cvRoot")))).toBe(true);
  });

  test("the waits and the questions breathe too: Claude filling the review with its Stop, and the confirm dialog", async ({ page, app }) => {
    // the trader, 2026-10-11, on the talk card while Claude filled the review: "look on how text is broken ... no spacing being
    // applied at the bottom, no breathing space" (the wait line ran out of its card, the Stop sat on 28px of empty room)
    seed(app, 1);
    const audit = async (sel, label) => { const r = await page.evaluate(`(${spacingAudit.toString()})(${JSON.stringify(sel)})`); expect([...r.near, ...r.small.map((x) => "small text " + x), ...r.cut.map((x) => "cut off " + x), ...r.room.map((x) => "room " + x)], label).toEqual([]); };
    await openReviews(page, "/" + encodeURIComponent(idOf(1)));
    await talk(page);
    await page.locator("#reviewAsk").fill("that is all, slow story"); await page.locator("#reviewSend").click(); // the story takes its time: the wait shows
    await page.locator("#reviewWrap").click({ timeout: 15000 }); // the fill starts by itself
    await expect(page.locator(".review-fillbar .review-stop")).toBeVisible({ timeout: 5000 });
    for (const [w, h] of [[1280, 800], [1440, 900], [1100, 760]]) {
      await page.setViewportSize({ width: w, height: h });
      await audit(".review-fillbar", `the fill's bar at ${w}`);
      await audit('[data-part="talk"]', `the talk's card while Claude fills the review, at ${w}`);
    }
    await page.locator(".review-fillbar .review-stop").click();
    await expect(page.locator('[data-part="talk"] #reviewFill')).toBeVisible(); // stopped: the trader can fill it again
    for (const [w, h] of [[1280, 800], [1440, 900], [1100, 760]]) {
      await page.setViewportSize({ width: w, height: h });
      await audit('[data-part="talk"]', `the talk's card, done, at ${w}`);
    }
    // the confirm dialog
    await page.locator("#reviewDelete").click();
    await expect(page.locator("#reviewConfirm")).toBeVisible();
    await audit("#reviewConfirm", "the confirm dialog");
    await page.locator("#reviewConfirmNo").click();
  });

  test("the Review breathes in every state: no two things closer than 6px, no text under 11px, nothing cut off", async ({ page, app }) => {
    // 2026-10-11, the trader: "all elements and text in review page has to have good spacing between other elements and good
    // font size, don't let buttons or text etc. be touching or almost touching ... make sure the full experience in reviewing
    // has a solid good ui". The audit (e2e/spacing-audit.js) measures what the eye sees: a painted box by its box, any
    // other element by its text.
    seed(app, 2);
    const audit = async (sel, label) => {
      const all = [];
      const n = await page.evaluate((s) => { const el = document.querySelector(s); return el ? Math.max(1, Math.ceil(el.scrollHeight / Math.max(1, el.clientHeight))) : 0; }, sel);
      for (let k = 0; k < n; k++) {
        await page.evaluate(([s, k]) => { const el = document.querySelector(s); if (el) el.scrollTop = k * el.clientHeight * 0.8; }, [sel, k]);
        const r = await page.evaluate(`(${spacingAudit.toString()})(${JSON.stringify(sel)})`);
        all.push(...r.near, ...r.small.map((x) => "small text " + x), ...r.cut.map((x) => "cut off " + x), ...r.room.map((x) => "room " + x));
      }
      expect([...new Set(all)], `${label}: ${sel}`).toEqual([]);
    };
    for (const [w, h] of [[1280, 800], [1440, 900]]) {
      await page.setViewportSize({ width: w, height: h });
      // a whole review: the talk done, filled from it, a name, the script drafted and taken, a version in the history
      await openReviews(page, "/" + encodeURIComponent(idOf(1)));
      if (w === 1280) {
        await talk(page);
        await page.locator("#reviewAsk").fill("London took the Asia low and closed back above it, flag it"); await page.locator("#reviewSend").click();
        await expect(page.locator(".review-msg.claude:not(.thinking)")).toHaveCount(1, { timeout: 15000 });
        await page.locator("#reviewAsk").fill("that is all"); await page.locator("#reviewSend").click();
        await page.locator("#reviewWrap").click({ timeout: 15000 }); // the fill starts by itself
        await expect(page.locator("#reviewToScript")).toBeVisible({ timeout: 30000 });
        await page.keyboard.press("Escape");
        await expect(page.locator("#reviewHint")).toContainText("Claude filled the review", { timeout: 30000 }); // named, graded and scripted by Claude
        await expect.poll(async () => (await trades(page)).find((x) => x.id === idOf(1)).name).toBe("London Asia low sweep");
        await expect(page.locator(".review-step").first()).toBeVisible();
        await page.locator("#reviewSubmit").click();
        await expect(page.locator(".review-ver")).toHaveCount(1);
        await openReviews(page, "/" + encodeURIComponent(idOf(1)));
      }
      await page.evaluate(() => document.querySelectorAll(".review details:not(.review-more)").forEach((d) => (d.open = true)));
      await audit("#reviewDetail", `the review at ${w}`);
      await audit(".review-side", `the list at ${w}`);
      // the filters drop down over the list: the panel is audited on its own
      await page.evaluate(() => { document.querySelector(".review-more").open = true; });
      await audit(".review-tools .review-filters", `the filters at ${w}`);
      await page.evaluate(() => { document.querySelector(".review-more").open = false; });
      await audit("#reviewBar", `the bar at ${w}`);
      // the path: five columns on one row, nothing of a step spills into the next
      const path = await page.evaluate(() => { const bs = [...document.querySelectorAll(".review-path button")]; const tops = new Set(bs.map((b) => Math.round(b.getBoundingClientRect().top))); const spill = bs.filter((b) => [...b.querySelectorAll(".nm, .st")].some((x) => x.scrollWidth > x.clientWidth + 1 || x.getBoundingClientRect().right > b.getBoundingClientRect().right + 1)).map((b) => b.dataset.go); return { rows: tops.size, spill }; });
      expect(path, `the path at ${w}`).toEqual({ rows: 1, spill: [] });
      // the talk window with its answers and offers
      await talk(page);
      await audit("#reviewConv", `the talk at ${w}`);
      await audit(".review-talk-head", `the talk's head at ${w}`);
      await audit(".review-compose", `the box to write in at ${w}`);
      await audit("#reviewTalkBody", `the whole talk window at ${w}`); // the open points, the conversation's end and the box together
      await page.keyboard.press("Escape");
      // a version opened from the history
      await page.locator(".review-ver").first().click();
      await audit("#reviewVersion", `a version at ${w}`);
      await page.locator("#reviewVersionClose").click();
      // Claude's new review beside the trader's
      if (w === 1280) { await page.locator("#reviewRedo").click(); await page.locator("#reviewConfirmYes").click(); await expect(page.locator("#reviewRedoNew")).toBeVisible({ timeout: 30000 }); }
      await audit("#reviewRedoNew", `Claude's new review at ${w}`);
      // a trade that waits for Go
      await openReviews(page, "/" + encodeURIComponent(idOf(2)));
      await audit("#reviewDetail", `another trade at ${w}`);
    }
  });

  test("the trade's page folds: each part closes and opens, the path at the top shows where the review stands, and the list of trades hides", async ({ page, app }) => {
    // 2026-10-06: "make sure collapsible and sidebar closable, improve the ux of the application, things has to be fun and
    // easy to use"
    seed(app, 2);
    await finished(page, idOf(2)); // the talk first
    await finished(page, idOf(1)); // the talk first; this test starts after it
    await openReviews(page);
    // the path: the four parts of a review in their order, each one click away, each saying where it stands
    await expect(page.locator(".review-path button .nm")).toHaveText(["Talk", "Story", "Verdict", "Script"]); // the talk first, then the story
    // 9.60: the path is one row of five steps, and Redo with Claude stands in the title row, not as a block above it
    const tops = await page.locator(".review-path button").evaluateAll((els) => els.map((e) => Math.round(e.getBoundingClientRect().top)));
    expect(new Set(tops).size).toBe(1);
    const head = await page.locator(".review-top").boundingBox(), redo = await page.locator("#reviewRedo").boundingBox();
    expect(redo.y).toBeGreaterThanOrEqual(head.y - 1);
    expect(redo.y + redo.height).toBeLessThanOrEqual(head.y + head.height + 1);
    expect(await page.evaluate(() => [...document.querySelectorAll(".review-path *")].filter((e) => e.scrollWidth > e.clientWidth + 1).map((e) => e.textContent))).toEqual([]); // no word of it is cut off
    await expect(page.locator('.review-path button[data-done="true"]')).toHaveCount(1); // the talk (seeded done)
    await page.locator('[data-grade="A"]').click();
    await page.locator("#reviewName").fill("London Asia sweep");
    await expect(page.locator('.review-path button[data-go="verdict"]')).toHaveAttribute("data-done", "true"); // graded and named
    // a part folds from its heading and stays folded, on this trade and the next, after a reload too
    const part = page.locator('.review-sec[data-part="verdict"]');
    await part.locator(".review-fold").click();
    await expect(page.locator("#reviewName")).toBeHidden();
    await expect(part.locator(".review-fold")).toHaveAttribute("aria-expanded", "false");
    await page.locator("#reviewItems button[data-trade]").nth(1).click();
    await expect(page.locator("#reviewName")).toBeHidden();
    await page.reload(); await ready(page);
    await expect(page.locator("#reviewName")).toBeHidden();
    // the path opens a folded part and brings it into view
    await page.locator('.review-path button[data-go="verdict"]').click();
    await expect(page.locator("#reviewName")).toBeVisible();
    // the list of trades hides: the chart gets its room; Previous and Next still walk the trades
    const width = () => page.evaluate(() => Math.round(document.querySelector("#reviewChart").getBoundingClientRect().width));
    const before = await width();
    await page.locator("#reviewListToggle").click();
    await expect(page.locator(".review-side")).toBeHidden();
    expect(await width()).toBeGreaterThan(before + 200);
    await expect(page.locator("#reviewListToggle")).toHaveAttribute("aria-expanded", "false");
    await page.reload(); await ready(page);
    await expect(page.locator(".review-side")).toBeHidden(); // kept
    await page.locator("#reviewNext").click();
    await page.waitForFunction((id) => ChartView.review && ChartView.review.t.id === id, idOf(2));
    await page.locator("#reviewListToggle").click();
    await expect(page.locator(".review-side")).toBeVisible();
  });

  test("the page says when the server runs older code than the files, and says nothing when it does not", async ({ page, app }) => {
    // 2026-10-06: a fix was in the files but the trader's server had not been restarted, so the page showed the old line
    seed(app, 1);
    await openReviews(page);
    await expect(page.locator("#staleNote")).toBeHidden();
    await page.route("**/api/version", (route) => route.fulfill({ json: { started: 1, changed: 2, stale: true } }));
    await page.reload(); await ready(page);
    // 2026-11-12: the server starts itself again within seconds of a change, so the note waits: nothing at first, the
    // note only when the code is still old 20 seconds later
    await expect(page.locator("#staleNote")).toBeHidden();
    await expect(page.locator("#staleNote")).toBeVisible({ timeout: 30000 });
    await expect(page.locator("#staleNote")).toContainText("It restarts itself in a few seconds");
    // a server from before this notice has no such address: that is older code too
    await page.unroute("**/api/version");
    await page.route("**/api/version", (route) => route.fulfill({ status: 404, json: { error: "not_found" } }));
    await page.reload(); await ready(page);
    await expect(page.locator("#staleNote")).toBeVisible({ timeout: 30000 });
  });

  test("the trade's page is as wide as the trader drags it, and the chart always keeps its room", async ({ page, app }) => {
    // 2026-10-06: "sidebar shall be adjustable in width where i can drag but chart should have a min width of course so
    // it's visible in a nice way"
    seed(app, 1);
    // the rail open, as the trader opens it (it starts with its icons since 2026-11-18): 1600 of room right of its 232px
    await page.addInitScript(() => { try { localStorage.setItem("nexusRail", "full"); } catch (e) { /* storage blocked */ } });
    await page.setViewportSize({ width: 1832, height: 900 });
    await openReviews(page);
    const w = (sel) => page.locator(sel).evaluate((el) => Math.round(el.getBoundingClientRect().width));
    const grip = async () => { const r = await page.locator("#reviewResize").boundingBox(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 }; };
    const drag = async (dx) => { const g = await grip(); await page.mouse.move(g.x, g.y); await page.mouse.down(); await page.mouse.move(g.x + dx / 2, g.y, { steps: 4 }); await page.mouse.move(g.x + dx, g.y, { steps: 4 }); await page.mouse.up(); };
    const panel0 = await w(".review-panel"), chart0 = await w("#reviewChart");
    expect(panel0).toBe(400);
    // the grip sits on the line between the trade's page and the chart
    const edge = await page.locator(".review-panel").evaluate((el) => el.getBoundingClientRect().right);
    expect(Math.abs((await grip()).x - edge)).toBeLessThanOrEqual(4);
    await drag(150);
    expect(await w(".review-panel")).toBe(550);
    expect(await w("#reviewChart")).toBe(chart0 - 150);
    await expect(page.locator("#reviewResize")).toHaveAttribute("aria-valuenow", "550");
    // the chart was drawn again in its new room: its canvas fills it, nothing is cut
    await expect.poll(() => page.evaluate(() => { const c = document.querySelector("#cvChart"), k = c.querySelector("canvas"); return Math.abs(c.getBoundingClientRect().right - Math.max(...[...c.querySelectorAll("canvas")].map((x) => x.getBoundingClientRect().right))) < 3 && !!k; })).toBe(true);
    // kept: after a reload it is as the trader left it
    await page.reload(); await ready(page);
    expect(await w(".review-panel")).toBe(550);
    // dragged as far as it goes, the chart keeps at least 720px (its replay bar and the Nexus table fit); dragged the other way, the page keeps its smallest width
    await drag(900);
    expect(await w("#reviewChart")).toBe(720);
    expect(await page.evaluate(() => { const bar = document.querySelector("#cvReplayBar"), kids = [...bar.children].filter((k) => !k.hidden && k.getBoundingClientRect().width > 0), r = bar.getBoundingClientRect(); return kids.every((k) => k.getBoundingClientRect().left >= r.left - 1 && k.getBoundingClientRect().right <= r.right + 1); })).toBe(true); // nothing of the replay bar is cut off
    await drag(-1400);
    expect(await w(".review-panel")).toBe(340);
    // the talk's window follows the width
    await drag(160);
    await page.locator("#reviewTalkOpen").click();
    const win = await page.locator("#reviewTalk").evaluate((el) => el.getBoundingClientRect()), chart = await page.locator("#reviewChart").evaluate((el) => el.getBoundingClientRect());
    expect(Math.round(chart.left - win.right)).toBe(16);
    await page.keyboard.press("Escape");
    // by the keys too, and a double click puts it back
    await page.locator("#reviewResize").focus();
    await page.keyboard.press("ArrowRight");
    expect(await w(".review-panel")).toBe(516);
    await page.locator("#reviewResize").dblclick();
    expect(await w(".review-panel")).toBe(400);
    // a smaller window: the page gives way to the chart, down to its own smallest width
    await drag(300);
    await page.setViewportSize({ width: 1344, height: 800 }); // the rail stays open, no width folds it: 1112 of room
    await expect.poll(() => w(".review-panel")).toBe(340);
    await page.setViewportSize({ width: 1832, height: 900 });
    await expect.poll(() => w("#reviewChart")).toBe(720); // the room is back: the page takes the width the trader chose, as far as the chart allows
    expect(await w(".review-panel")).toBeGreaterThan(500);
  });

  test("the review by keyboard: grade, next and previous, play, back to the entry, the fields; never while typing", async ({ page, app }) => {
    // 2026-10-05: "an easier approach": 1 2 3 grade, j k walk the trades, Space plays, e goes back to the entry, n w m the fields
    seed(app, 3);
    await finished(page, idOf(1)); // the talk first; this test starts after it
    await openReviews(page);
    const id = idOf(1), saved = async (k = id) => (await trades(page)).find((t) => t.id === k);
    await page.locator("#reviewDetail h3").click(); // the page has the focus, no field
    await page.keyboard.press("2");
    await expect.poll(async () => (await saved()).grade).toBe("A");
    await page.keyboard.press("1");
    await expect.poll(async () => (await saved()).grade).toBe("A+");
    await page.keyboard.press("j");
    await page.waitForFunction((x) => ChartView.review && ChartView.review.t.id === x, idOf(2));
    await page.keyboard.press("3");
    await expect.poll(async () => (await saved(idOf(2))).grade).toBe("Skip");
    await page.keyboard.press("k");
    await page.waitForFunction((x) => ChartView.review && ChartView.review.t.id === x, id);
    await ready(page);
    // Space plays and pauses; e goes back to the entry
    const at = await page.evaluate(() => ChartView.chart.replay.state().moment);
    await page.keyboard.press("Space");
    await page.waitForFunction((m) => ChartView.chart.replay.state().moment > m, at);
    await page.keyboard.press("Space");
    expect(await page.evaluate(() => ChartView.chart.replay.state().playing)).toBe(false);
    await page.keyboard.press("e");
    await page.waitForFunction((m) => ChartView.chart.replay.state().moment === m, at);
    // n: the name (and the page stays on Review: n was the Journal's Add trade); typing there grades nothing
    await page.keyboard.press("n");
    await expect(page.locator("#reviewName")).toBeFocused();
    await expect(page.locator("#reviewsTab")).toBeVisible();
    await page.keyboard.type("3 taps of the 1H low");
    await expect.poll(async () => (await saved()).name).toBe("3 taps of the 1H low");
    expect((await saved()).grade).toBe("A+");
    await page.keyboard.press("Escape"); // out of the field
    await expect(page.locator("#reviewName")).not.toBeFocused();
    await page.keyboard.press("w");
    await expect(page.locator("#reviewWhy")).toBeFocused();
    await page.keyboard.press("Escape");
    await page.keyboard.press("m");
    await talk(page);
    await expect(page.locator("#reviewAsk")).toBeFocused();
    // the list of shortcuts names them
    await page.keyboard.press("Escape");
    await page.keyboard.press("?");
    await expect(page.locator("#shortcutsDialog")).toContainText("Grade A+, A or Skip");
  });

  test("a change of tab never shows one chart dressed as the other, and the review is where the trader left it", async ({ page, app }) => {
    // 2026-10-05: "changing tabs from chart to review is making the charts look weird the first second": for about 300 ms the
    // Chart tab's candles stood in the review with the trade's lines and name on them (the price scale stretched to fit both)
    seed(app, 2);
    await page.setViewportSize({ width: 1600, height: 900 });
    await page.addInitScript(() => { try { localStorage.setItem("nexusChartView", JSON.stringify({ coin: "ALGO", tf: "5m" })); } catch (e) { /* storage blocked */ } });
    await openReviews(page);
    // every frame from the click on: the chart is covered, or it is wholly the chart of the tab shown
    const watch = (want) => page.evaluate((want) => { window.__bad = []; window.__seen = 0; const t0 = performance.now(); const tick = () => {
      const c = ChartView.chart, review = !!ChartView.review, covered = !!document.querySelector("#cvChart .cv-cover, #cvChart .cv-freeze");
      const whole = want === "reviews" ? review && c.state.ready === `ALGO|${c.tf}` && c.replay.on : !review && c.state.ready === "ALGO|5m" && !c.replay.on;
      if (document.documentElement.dataset.tab === want) { window.__seen++; if (!covered && !whole) window.__bad.push(Math.round(performance.now() - t0)); }
      if (performance.now() - t0 < 1500) requestAnimationFrame(tick); }; requestAnimationFrame(tick); }, want);
    const result = async () => { await page.waitForTimeout(1600); return page.evaluate(() => ({ bad: window.__bad, seen: window.__seen > 10 })); };
    await watch("chart"); await page.locator("#railChart").click();
    expect(await result()).toEqual({ bad: [], seen: true });
    await watch("reviews"); await goReviews(page);
    expect(await result()).toEqual({ bad: [], seen: true });
    // the trader looks at 5m, three candles on, then visits the Chart tab: back in Review, the same timeframe and moment
    await page.locator('#cvTfs [data-tf="5m"]').click();
    await page.waitForFunction(() => ChartView.chart.tf === "5m" && ChartView.chart.state.ready && ChartView.chart.replay.on);
    await page.evaluate(() => ChartView.chart.replay.step(3));
    const left = await page.evaluate(() => ({ tf: ChartView.chart.tf, moment: ChartView.chart.replay.state().moment }));
    expect(left.moment).toBe(AT - 900000 + 3 * 300000);
    await page.locator("#railChart").click();
    await page.waitForFunction(() => !ChartView.review && ChartView.chart.state.ready === "ALGO|5m");
    await watch("reviews"); await goReviews(page);
    expect(await result()).toEqual({ bad: [], seen: true });
    expect(await page.evaluate(() => ({ tf: ChartView.chart.tf, moment: ChartView.chart.replay.state().moment }))).toEqual(left);
    // another trade opens at its own entry and timeframe, as always; and from one setup to the next the chart is never the
    // old candles with the new trade's lines ("changing from setups to setups makes the chart looks weird in the review")
    await watch("reviews");
    await page.locator("#reviewItems button[data-trade]").nth(1).click();
    expect(await result()).toEqual({ bad: [], seen: true });
    await page.waitForFunction((id) => ChartView.review && ChartView.review.t.id === id && ChartView.chart.state.ready && ChartView.chart.replay.on, idOf(2));
    expect(await page.evaluate(() => ({ tf: ChartView.chart.tf, moment: ChartView.chart.replay.state().moment }))).toEqual({ tf: "15m", moment: AT - 2 * 900000 });
  });

  test("the Nexus table's timeframes have the columns' font size and colour, on the Review as on the Chart", async ({ page, app }) => {
    // the trader, 2026-10-11: "make the nexus table timeframes use the same font size as the columns and the same color"
    seed(app, 1);
    await finished(page, idOf(1));
    await openReviews(page, "/" + encodeURIComponent(idOf(1)));
    await expect(page.locator("#cvTable td.tf").first()).toBeVisible({ timeout: 15000 });
    const look = () => page.evaluate(() => { const st = (el) => { const s = getComputedStyle(el); return [s.fontSize, s.color, s.fontWeight]; }; return { th: st(document.querySelector("#cvTable th")), tf: [...document.querySelectorAll("#cvTable td.tf")].map(st) }; });
    const r = await look();
    for (const x of r.tf) expect(x).toEqual(r.th);
  });

  test("the top bar is the same on every tab, and the Chart tab fills the window like Review", async ({ page, app }) => {
    // 2026-10-05: "changing page tabs make the chart look weird ... no weird layouts": the top bar was 52px and full width on
    // Review, 64px and centred on the others; the Chart tab kept its chart in a narrow column on a page that scrolled
    seed(app, 1);
    await page.setViewportSize({ width: 1600, height: 900 });
    await page.addInitScript(() => { try { localStorage.setItem("nexusChartView", JSON.stringify({ coin: "ALGO", tf: "5m" })); } catch (e) { /* storage blocked */ } });
    await openReviews(page);
    const bar = () => page.evaluate(() => ["brand", "top-right"].map((c) => { const r = document.querySelector(".topbar ." + c).getBoundingClientRect(); return [Math.round(r.left), Math.round(r.top), Math.round(r.right)]; }).concat([Math.round(document.querySelector(".topbar").getBoundingClientRect().height)]));
    const review = await bar();
    const frame = await page.evaluate(() => { const r = document.querySelector(".review").getBoundingClientRect(); return { left: Math.round(r.left), right: Math.round(r.right), bottom: Math.round(r.bottom) }; });
    await page.locator("#railChart").click();
    await page.waitForFunction(() => !ChartView.review && ChartView.chart.state.ready === "ALGO|5m");
    expect(await bar()).toEqual(review);
    // under the chart the bottom bar of ranges and the clock, then the card's border
    const chart = await page.evaluate(() => { const r = document.querySelector(".cv-wrap").getBoundingClientRect(), f = document.querySelector(".cv-foot").getBoundingClientRect(); return { left: Math.round(r.left), right: Math.round(r.right), bottom: Math.round(f.bottom) }; });
    // the same frame as Review's, edge to edge and down to the bottom: the chart and, on its right, the watchlist
    const side = await page.evaluate(() => { const r = document.querySelector("#cvSide").getBoundingClientRect(); return { right: Math.round(r.right), bottom: Math.round(r.bottom) }; });
    // since then the Chart tab is a card like Review's: card for card, the same edges; inside it the chart and the
    // watchlist fill it to its border (an early rule left a 12px empty strip under the time axis, inside the border)
    const card = await page.evaluate(() => { const r = document.querySelector("#chartTab").getBoundingClientRect(); return { left: Math.round(r.left), right: Math.round(r.right), bottom: Math.round(r.bottom) }; });
    expect(card).toEqual(frame);
    expect(Math.abs(chart.left - card.left)).toBeLessThanOrEqual(1);
    expect(Math.abs(chart.bottom - card.bottom)).toBeLessThanOrEqual(1);
    const rail = await page.evaluate(() => { const r = document.querySelector("#cvRail").getBoundingClientRect(); return { left: Math.round(r.left), right: Math.round(r.right), bottom: Math.round(r.bottom) }; });
    expect(Math.abs(side.right - rail.left)).toBeLessThanOrEqual(1); // the panel rail on the far right
    expect(Math.abs(rail.right - card.right)).toBeLessThanOrEqual(1);
    expect(Math.abs(side.bottom - card.bottom)).toBeLessThanOrEqual(1);
    expect(await page.evaluate(() => document.documentElement.scrollHeight > innerHeight)).toBe(false);
    await page.locator("#railLive").click();
    expect(await bar()).toEqual(review);
  });

  test("one layout: the top bar lines up with the content, every control has one height, name and why are matching rows", async ({ page, app }) => {
    // 2026-10-05: "i want a better layout, the content of the sidebar, the way inputs should match and buttons, and toolbar is
    // adjusted with the content of the page"
    seed(app, 2);
    await finished(page, idOf(1)); // the talk first; this test starts after it
    await page.setViewportSize({ width: 1600, height: 900 });
    await openReviews(page);
    await expect(page.locator("#reviewsTab")).toBeVisible();
    await page.locator('[data-grade="A"]').click();
    await expect(page.locator("#reviewWhy")).toBeVisible();
    const box = (sel) => page.locator(sel).first().evaluate((el) => { const r = el.getBoundingClientRect(); return { x: Math.round(r.left), r: Math.round(r.right), h: Math.round(r.height), w: Math.round(r.width) }; });
    // the top bar: the brand over the sidebar's content, the right end over the chart's right edge
    const brand = await box(".topbar .brand"), search = await box("#reviewSearch"), right = await box(".topbar .top-right"), review = await box(".review");
    const railR = await box("#rail");
    const railIcon = await box("#railLive svg"); // 2026-11-08: the rail shows its names beside the icons, the logo sits over the icons
    expect(Math.abs(brand.x + 12 - (railIcon.x + railIcon.w / 2))).toBeLessThanOrEqual(1); // the 24px logo over the rail's icons
    expect(search.x).toBeGreaterThan(railR.r); // the sidebar's content right of the rail
    expect(Math.abs(right.r - review.r)).toBeLessThanOrEqual(12);
    // one height for every control of the sidebar and the panel
    const heights = {};
    for (const sel of ["#reviewSearch", "#reviewNewBtn", ".review-state-seg", "#reviewName", "#reviewWhy", ".review-verdict", "#reviewPrev", "#reviewNext", "#reviewSubmit"]) heights[sel] = (await box(sel)).h;
    expect([...new Set(Object.values(heights))], JSON.stringify(heights)).toEqual([32]);
    await page.locator(".review-more summary").click();
    expect((await box("#reviewGrade")).h).toBe(32);
    // no word of a switch or a dropdown is cut off
    const cut = await page.evaluate(() => [...document.querySelectorAll(".review-seg button")].filter((b) => b.scrollWidth > b.clientWidth).map((b) => b.textContent));
    expect(cut).toEqual([]);
    // no text of the sidebar or the panel is cut off, a long name and a long why included (2026-10-05: "don't like text
    // truncating like that Sun, 4 Oct 2026, 09:35, London, your trade etc.")
    await page.locator("#reviewName").fill("London previous 4H high sweep short after the Asia range");
    await page.locator("#reviewName").blur();
    await expect(page.locator("#reviewItems button[aria-current='true'] .nm")).toContainText("Asia range");
    const clipped = await page.evaluate(() => [...document.querySelectorAll(".review-side *, .review-panel *")].filter((el) => !/^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName) && !el.classList.contains("sr") && el.children.length === 0 && el.textContent.trim() && el.scrollWidth > el.clientWidth + 1 && getComputedStyle(el).overflowX !== "visible").map((el) => `${el.className}: ${el.textContent.trim().slice(0, 50)}`));
    expect(clipped).toEqual([]);
    await talk(page);
    await expect(page.locator(".review-compose")).not.toContainText("Ctrl+Enter"); // "i don't need Ctrl+Enter"
    await page.keyboard.press("Escape");
    await expect(page.locator("#reviewTalk")).toBeHidden(); //
    // name and why: the same row, label, input, button, edges in line
    const name = await box("#reviewName"), why = await box("#reviewWhy"), sn = await box("#reviewSuggest"), sw = await box("#reviewSuggestWhy");
    expect([name.x, name.r]).toEqual([why.x, why.r]);
    // the full width of its section (the trader's edit of 2026-10-10: the sections sit inside the panel's padding, no longer
    // bleeding to its edges): a paragraph is not a narrow column
    const detail = await page.locator('[data-part="verdict"]').evaluate((el) => { const r = el.getBoundingClientRect(), c = getComputedStyle(el); return { x: Math.round(r.left + parseFloat(c.paddingLeft)), w: Math.round(el.clientWidth - parseFloat(c.paddingLeft) - parseFloat(c.paddingRight)) }; });
    expect([name.x, name.w]).toEqual([detail.x, detail.w]);
    expect([sn.x, sn.r]).toEqual([sw.x, sw.r]);
  });

  test("the page never scrolls as a whole, at the trader's zoom too", async ({ page, app }) => {
    const long = "The 15m drew a CHoCH and most of the bias agreed, but the 1H and 4H had just made a low. ".repeat(6);
    seed(app, 30, { [setup(1).id]: { decision: "skip", notes: long, dialog: [1, 2, 3, 4].map((k) => ({ from: k % 2 ? "trader" : "claude", text: long, at: k })) } });
    for (const [w, h] of [[1600, 745], [1280, 650]]) {
      await page.setViewportSize({ width: w, height: h });
      await openReviews(page, "/" + encodeURIComponent(idOf(1)));
      await talk(page);
      await expect(page.locator(".review-msg").first()).toBeVisible();
      const m = await page.evaluate(() => ({ doc: document.scrollingElement.scrollHeight, inner: innerHeight, wide: document.scrollingElement.scrollWidth > innerWidth }));
      expect(m.doc, `${w}x${h}`).toBeLessThanOrEqual(m.inner);
      expect(m.wide).toBe(false);
    }
  });
});

test("the Review row: To review splits into To draw (not locked) and Ready (locked) on the Lock row, Submitted and All", async ({ page, app }) => {
  // 2026-11-07, the trader: "to review shows new 2 tabs below it to filter the locked and not locked yet ... all shows all".
  // A trade with no position at all, one drawn and loose, one locked, one submitted.
  const at = AT - 8 * 3600000, base = { source: "mine", name: "", coin: "ALGO", tf: "15m", side: 1, entry: 0.0968, stop: 0.0955, target: 0.099, grade: null, tags: [], dialog: [], submitted: false, submittedAt: null, entryChart: null, drawings: [], rules: null, createdAt: at, updatedAt: at, deletedAt: null, ready: true };
  const list = [
    { ...base, id: "mine|bare", entryTime: at, side: null, entry: null, stop: null, target: null, positionOff: true },
    { ...base, id: "mine|drawn", entryTime: at - 3600000 },
    { ...base, id: "mine|locked", entryTime: at - 2 * 3600000, locked: true },
    { ...base, id: "mine|sent", entryTime: at - 3 * 3600000, locked: true, submitted: true, submittedAt: at },
  ];
  fs.mkdirSync(path.join(app.dir, "reviews"), { recursive: true });
  fs.writeFileSync(path.join(app.dir, "reviews", "trades.json"), JSON.stringify(list));
  await openReviews(page);
  const shown = () => page.locator("#reviewItems [data-trade]").evaluateAll((b) => b.map((x) => x.dataset.trade).sort());
  await expect(page.locator("#reviewLockRow")).toBeHidden(); // the Lock row belongs to To review
  await page.locator('.review-state-seg [data-state="todo"]').click();
  await expect(page.locator("#reviewLockRow")).toBeVisible();
  await expect(page.locator('.review-lock-seg [data-lock="open"]')).toHaveAttribute("aria-pressed", "true"); // To draw first: that is where the work waits
  await expect.poll(shown).toEqual(["mine|bare", "mine|drawn"]);
  await expect(page.locator("#reviewCount")).toContainText("2 of 4 trades");
  await page.locator('.review-lock-seg [data-lock="locked"]').click();
  await expect.poll(shown).toEqual(["mine|locked"]);
  await page.locator('.review-lock-seg [data-lock=""]').click();
  await expect.poll(shown).toEqual(["mine|bare", "mine|drawn", "mine|locked"]);
  await page.locator('.review-state-seg [data-state="done"]').click();
  await expect(page.locator("#reviewLockRow")).toBeHidden();
  await expect.poll(shown).toEqual(["mine|sent"]);
  await page.locator('.review-state-seg [data-state=""]').click();
  await expect.poll(shown).toEqual(["mine|bare", "mine|drawn", "mine|locked", "mine|sent"]);
  await expect(page.locator("#reviewCount")).toContainText("4 trades");
});
