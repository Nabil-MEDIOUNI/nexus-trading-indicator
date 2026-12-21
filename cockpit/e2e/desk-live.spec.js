// The desk of Live (home), Forward, Backtest, Reviews, Chart, Statistics, Settings and How it works. Every page, every
// link and every address. This file: the Live page, its account, its windows, its rows, its footer and Today's log.
const { test, expect, ASOF, expectNoViolations, SYS } = require("./fixtures");
const { AT, OPEN_AT, FAM, live, SEED, seed, shownFirst, home, path, current, setAcct } = require("./desk-helpers");
const { near7Rows } = require("./near7-helpers");

test.describe("the desk", () => {
  test("Live lists only the open trades, grouped by family, each step in words; a row opens its own trade at its own address", async ({ page }) => {
    await home(page); await seed(page); await home(page);
    await expect(current(page)).toHaveText("Live");
    const rows = page.locator("#dayTable tbody tr[data-id]");
    await expect(rows).toHaveCount(2); // the closed trades left for the forward test
    await expect(page.locator("#dayTable tr.grp")).toHaveCount(2);
    await expect(page.locator("#dayTable .grp-name", { hasText: FAM })).toHaveCount(1);
    await expect(page.locator("#dayTable .grp-name", { hasText: "London: Asia high or low break" })).toHaveCount(1);
    await expect(page.locator(`#dayTable tr[data-id="${SEED.unknown.id}"]`)).toHaveCount(0);
    // the switch filters by step, the menu by coin
    await page.locator('#dayFilter [data-step="forming"]').click();
    await expect(rows).toHaveCount(1);
    await expect(page.locator('#dayFilter [data-step="forming"]')).toHaveAttribute("aria-pressed", "true");
    await page.locator('#dayFilter [data-step=""]').click();
    await expect(rows).toHaveCount(2);
    await expect(page.locator(`#dayTable tr[data-id="${SEED.open.id}"] .day-st`)).toHaveText("In trade");
    await expect(page.locator(`#dayTable tr[data-id="${SEED.forming.id}"] .day-st`)).toHaveText("Setting up");
    // the trader: "why 4 and not 3?": near the level, level taken, in trade (the turn's close is the entry)
    await expect(page.locator(`#dayTable tr[data-id="${SEED.forming.id}"] .day-steps i`)).toHaveCount(3);
    await expect(page.locator(`#dayTable tr[data-id="${SEED.forming.id}"] .day-steps-k`)).toHaveText("2 of 3");
    await expect(page.locator(`#dayTable tr[data-id="${SEED.open.id}"]`)).toContainText("Short");
    await expect(page.locator('#dayFilter [data-step="forming"]')).toHaveText("Setting up 1");
    await expect(page.locator('#dayFilter [data-step="intrade"]')).toHaveText("In trade 1");
    await expect(page.locator('#dayFilter [data-step=""]')).toHaveText("All 2");
    // a family folds and opens from its row
    // the whole family row folds and opens, its empty middle too; its rank stands before its name
    await page.locator("#dayTable tr.grp").first().evaluate((e) => e.scrollIntoView({ block: "center" })); // the table scrolls under the footer
    const grp = page.locator("#dayTable tr.grp").first(), box = await grp.boundingBox();
    await page.mouse.click(box.x + box.width * 0.55, box.y + box.height / 2); await expect(rows).toHaveCount(1);
    const box2 = await grp.boundingBox(); // folded, the table is shorter: the row stands elsewhere
    await page.mouse.click(box2.x + box2.width * 0.55, box2.y + box2.height / 2); await expect(rows).toHaveCount(2);
    await expect(page.locator("#dayTable tr.grp").first().locator(".grp-toggle > *").nth(1)).toHaveClass(/day-rank/);
    await page.locator(`#dayTable tr[data-id="${SEED.open.id}"]`).click();
    await expect.poll(() => path(page)).toBe("/live/trade/" + SEED.open.id);
    await expect(page.locator(`#reviewItems button[data-backtest-id="${SEED.open.id}"]`)).toHaveAttribute("aria-current", "true");
    await expect(current(page)).toHaveText("Live");
    await expect.poll(() => page.evaluate(() => ChartView.view.coin)).toBe("ALGO");
    await expect(page.locator("#reviewItems button[data-backtest-id]")).toHaveCount(2); // the live list: the open trades beside the chart
    await expect(page.locator("#reviewItems .review-stage-row .d")).toHaveText(["In trade", "Setting up"]); // in two sections, In trade first
    await expect(page.locator(".review-sidelinks")).toBeHidden(); // no System fixes on Live
    // the keyboard opens a row too
    await page.goBack();
    await expect.poll(() => path(page)).toBe("/live");
    await page.locator(`#dayTable tr[data-id="${SEED.forming.id}"]`).focus();
    await page.keyboard.press("Enter");
    await expect.poll(() => path(page)).toBe("/live/trade/" + SEED.forming.id);
    await expect(page.locator("#reviewDetail .review-ticket-h")).toHaveText(/^(Buy on a (5m|15m) close above|Waiting for a)/); // the ticket, one line
    await expect(page.locator("#reviewDetail")).toContainText(/no position yet/i);
  });

  test("Live passes the accessibility check", async ({ page }) => {
    await home(page); await seed(page); await home(page);
    await expect(page.locator("#dayTable tbody tr[data-id]")).toHaveCount(2);
    await expectNoViolations(page, "Live");
  });

  for (const w of [1440, 390]) test(`Live's skeleton is the page's layout at ${w}px: every piece where it will be, nothing moves when the data comes`, async ({ page }) => {
    // the trader: "the skeletons shown in the main page on loading are horribly broken and awful"
    await page.setViewportSize({ width: w, height: 900 });
    let release; const held = new Promise((r) => (release = r));
    await page.route(/\/api\/(backtest\/trades|setups\/records|live\/status)/, async (route) => { await held; await route.continue(); });
    await page.goto(`${SYS}/live?asof=${ASOF}`);
    const box = () => page.evaluate(() => Object.fromEntries(["#dayKz .kz", "#dayKz .kz .bar", "#dayFilter", "#dayCoin", "#dayTable thead", "#dayFoot"].map((q) => { const b = document.querySelector(q).getBoundingClientRect(); return [q, [Math.round(b.top), Math.round(b.height)]]; })));
    await expect(page.locator("#dayTable .skel-row")).toHaveCount(6); // the skeleton at once, before any answer
    await expect(page.locator("#dayFilter button")).toHaveText(["All", "Setting up", "In trade"]);
    await expect(page.locator("#dayCoin")).toHaveValue("");
    await expect(page.locator("#dayFoot .day-foot-i .skel-bar")).toHaveCount(6);
    const before = await box();
    release();
    await expect(page.locator("#dayTable .skel-row")).toHaveCount(0);
    const after = await box();
    for (const q of Object.keys(before)) {
      // the footer stands on the page's foot: its optional items (carried over, waiting) may add a line above, never move its foot
      // 2026-11-08, round 2: on a phone Live scrolls with the page and the footer is its last part, under the detections: it
      // follows the table, whose rows the data decides (six grey rows, then the trades or one line), and nothing stands under it
      if (q === "#dayFoot" && w < 768) continue;
      if (q === "#dayFoot") { expect(Math.abs(before[q][0] + before[q][1] - after[q][0] - after[q][1]), "the footer's foot").toBeLessThanOrEqual(2); continue; }
      expect(Math.abs(before[q][0] - after[q][0]), `${q} top`).toBeLessThanOrEqual(2);
      if (q !== "#dayFoot") expect(Math.abs(before[q][1] - after[q][1]), `${q} height`).toBeLessThanOrEqual(2);
    }
  });

  test("a live trade's ticket: its numbers sit inside the box, no line under them, a clear gap before the lines", async ({ page }) => {
    // the trader: "fix the line and spacing above Backtest: 63% of 320 trades won"
    await home(page); await seed(page);
    await page.goto(`${SYS}/live/trade/${encodeURIComponent(SEED.open.id)}?asof=${ASOF}`);
    const nums = page.locator(".review-ticket .review-ticket-nums");
    await expect(nums).toBeVisible();
    const m = await page.evaluate(() => {
      const t = document.querySelector(".review-ticket").getBoundingClientRect(), n = document.querySelector(".review-ticket-nums"), r = n.getBoundingClientRect(), next = n.nextElementSibling;
      return { inside: r.left >= t.left && r.right <= t.right, line: parseFloat(getComputedStyle(n).borderBottomWidth), gap: next ? Math.round(next.getBoundingClientRect().top - r.bottom) : 99 };
    });
    expect(m.inside).toBe(true);
    expect(m.line).toBe(0);
    expect(m.gap).toBeGreaterThanOrEqual(8);
  });

  test("Live: the account in tiles, your trade and what comes next as rows, the detector's table under it without your trade, one word a row, every section folds and Setting up shut by default", async ({ page }) => {
    // the trader: "I want it to be a table looking. And I also like the indicator where it shows how much profit I made
    // today ... the forming trades should be collapsed, like closed by default ... I need to know what to enter, what to wait
    // for, when to not enter"
    await page.addInitScript(() => { sessionStorage.setItem("nx-default-forming", "1"); localStorage.removeItem("nexus-day-forming"); });
    await home(page); await seed(page);
    const set = (b) => page.evaluate((x) => fetch("/api/settings", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(x) }).then((r) => r.status), b);
    expect(await set({ riskPct: 0.5, account: { startAt: new Date(OPEN_AT - 86400000).toISOString().slice(0, 10) } })).toBe(200);
    const first = live({ id: `live|ALGO|L1|${OPEN_AT}|-1`, setup: `${FAM}, 5m entry, stop past the sweep, 1.5R`, kz: "London", orderAt: OPEN_AT, touchAt: OPEN_AT - 600000, entry: 0.0968, stop: 0.0978, target: 0.0953, live: { state: "active", since: OPEN_AT } });
    const busy = live({ id: `live|ALGO|L2|${OPEN_AT + 900000}|-1`, setup: `${FAM}, 15m entry, stop past the sweep, 1.5R`, kz: "London", orderAt: OPEN_AT + 900000, touchAt: OPEN_AT + 300000, entry: 0.0965, stop: 0.0978, target: 0.0945, live: { state: "active", since: OPEN_AT + 900000 } });
    await shownFirst(page, [...Object.values(SEED), first, busy], [first.id, busy.id]); // Live showed both setting up
    // the trader, 20 Dec 2026: a trade counts as his only once he confirms it. This test confirms the first one itself
    expect(await page.evaluate((id) => fetch("/api/live/choices", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ id, choice: "take", reason: "Clean setup" }) }).then((r) => r.status), first.id)).toBe(200);
    await home(page);
    // the panel (the trader: "use the same rows style instead of text ... in a minified way", the account "better than just
    // text"): the account in tiles, the book's one trade as a row of the table's look, with what to do in its header
    const acct = page.locator("#dayAcct");
    // the head as a dashboard: the account with its path, today's result, the forward test
    await expect(acct.locator(".acct-dash .l")).toHaveText([/^Account 1/, "Today", "Forward test", "Your choices"]);
    // the firm's numbers and the risk a trade, and no limit of the trader's own
    await expect(acct.locator(".acct-main .dash-figs .k")).toHaveText(["To the target", "Above the floor", "Risk a trade"]);
    await expect(acct).not.toContainText(/one at a time|limit|halved|Stopped/);
    await expect(acct.locator(".meter")).toHaveCount(0);
    const mine = page.locator(`#dayMine tr[data-id="${first.id}"]`);
    await expect(mine).toContainText("0.0978");
    await expect(page.locator("#dayMine tr.sec").first()).toContainText("It runs until its stop or its target is touched.");
    await expect(page.locator("#liveTab .day-call")).toHaveCount(0); // no Take, Wait or Skip pill: a trade shows its facts only
    await expect(page.locator("#liveTab")).not.toContainText(/Enter now|Leave it|Take it/);
    await expect(page.locator("#dayMine thead th")).toHaveText(["Market", "Side", "Since", "Entry", "Stop", "Target", "Price", "Open R", "Progress"]);
    // the trader: "a clear separation between the top section and the bottom section": a band of the page's grey between them
    expect(await page.evaluate(() => { const a = document.getElementById("dayAcct"), sp = a.nextElementSibling, bar = sp && sp.nextElementSibling, cs = sp && getComputedStyle(sp), tab = getComputedStyle(document.getElementById("liveTab"));
      return !!sp && sp.classList.contains("day-split") && bar.classList.contains("day-bar") && sp.getBoundingClientRect().height >= 20 && cs.backgroundColor !== tab.backgroundColor && cs.borderTopWidth === "1px" && cs.borderBottomWidth === "1px"; })).toBe(true);
    // the trader: "I'm already in it and I see it in the top section": the trade you are in is not in the detector's table again
    await expect(page.locator(`#dayTable tr[data-id="${first.id}"]`)).toHaveCount(0);
    // the second ALGO trade, which the system does not take (one trade per coin at a time), is not on Live, as Forward
    // leaves it out; Setting up shut
    // since 20 Dec 2026 it is a proposal he did not confirm: shown among the detections, never in Your trade
    await expect(page.locator(`#dayMine tr[data-id="${busy.id}"]`)).toHaveCount(0);
    const tog = page.locator('#dayTable [data-sec-toggle="forming"]');
    await expect(tog).toHaveAttribute("aria-expanded", "false");
    await expect(page.locator(`#dayTable tr[data-id="${SEED.forming.id}"]`)).toHaveCount(0);
    await tog.click();
    await expect(page.locator('#dayTable [data-sec-toggle="forming"]')).toHaveAttribute("aria-expanded", "true");
    await expect(page.locator(`#dayTable tr[data-id="${SEED.forming.id}"]`)).toHaveCount(1);
    // the trader: "in trade today also can be collapsed": every section folds, open by default but Setting up
    // a section folds again from its row
    await page.locator('#dayTable [data-sec-toggle="forming"]').click();
    await expect(page.locator('#dayTable [data-sec-toggle="forming"]')).toHaveAttribute("aria-expanded", "false");
    await expect(page.locator(`#dayTable tr[data-id="${SEED.forming.id}"]`)).toHaveCount(0);
    // the panel's row opens its trade
    await mine.click();
    await expect.poll(() => path(page)).toBe("/live/trade/" + first.id);
  });

  test("every fold row folds wherever it is clicked, to its far end, and its count sits on its name's line: Live's sections and families, the list's days", async ({ page }) => {
    // the trader (2026-10-22): "make sure those row collapsing are fully clickable, not only just on the text. Please make sure
    // that this kind of bug doesn't reoccur ever again. Also make sure the text next to it, there's a number, make sure they're
    // well aligned"
    await page.setViewportSize({ width: 1440, height: 900 });
    await home(page); await seed(page); await home(page);
    // clicks the row at 12 pixels from its right end and its left padding, each time the fold turns
    const farClick = async (rowSel, btnSel) => {
      const n = await page.locator(rowSel).count();
      expect(n, rowSel).toBeGreaterThan(0);
      const btnOf = (row) => (btnSel ? row.locator(btnSel) : row);
      for (let i = 0; i < n; i++) {
        for (const at of ["right", "left"]) {
          // scrolled and measured in one call inside the page: a list may paint again between two steps of the test (the
          // Forward list repaints when the setups' records answer, later on a slow machine: CI on Linux, 10 December 2026)
          const m = await page.evaluate(([sel, k, bs]) => {
            const row = document.querySelectorAll(sel)[k];
            row.scrollIntoView({ block: "center" }); // Live's head is taller, a row may start below the fold
            const r = row.getBoundingClientRect(), btn = bs ? row.querySelector(bs) : row;
            return { x: r.x, y: r.y, width: r.width, height: r.height, was: btn.getAttribute("aria-expanded") };
          }, [rowSel, i, btnSel]);
          await page.mouse.click(at === "right" ? m.x + m.width - 12 : m.x + 3, m.y + m.height / 2);
          await expect(btnOf(page.locator(rowSel).nth(i)), `${rowSel} ${i} at its ${at}`).toHaveAttribute("aria-expanded", m.was === "true" ? "false" : "true");
        }
      }
    };
    await farClick("#dayTable tr.sec:has([data-sec-toggle])", "[data-sec-toggle]");
    await farClick("#dayTable tr.grp", "[data-group]");
    // the count beside each section's name, on one line with it
    for (const r of await page.locator("#dayTable tr.sec").all()) {
      const [a, b] = await Promise.all([r.locator(".sec-name").boundingBox(), r.locator(".sec-n").boundingBox()]);
      expect(Math.abs(a.y + a.height / 2 - (b.y + b.height / 2)), "the count's middle on the name's").toBeLessThanOrEqual(1);
    }
    // the list's day rows, with the list painting itself again every 100 ms while they are clicked (as a late answer does)
    await page.goto(`${SYS}/forward?asof=${ASOF}`);
    await page.locator("#reviewItems .review-day-btn").first().waitFor();
    await page.evaluate(() => setInterval(() => ReviewsParts.paintList(), 100));
    await farClick("#reviewItems .review-day-btn", null);
  });

  test("Live's footer opens Today's log: every moment at its minute, the checks counted", async ({ page }) => {
    // the trader: "a couple of them was forming and then they disappeared all of a sudden ... no assurance"
    const t = Date.now();
    await page.route(/\/api\/live\/log/, (r) => r.fulfill({ json: { day: "2026-10-20", checks: { n: 140, ok: 139, failed: 1, first: t - 9 * 3600000, last: t }, events: [
      { t: t - 60000, kind: "ended", coin: "JUP", side: 1, family: "After London: Asia high or low break", text: "The 5m turn up closed at 13:30 Berlin, but the conditions of its 2 variants did not hold: no trade" },
      { t: t - 3600000, kind: "forming", coin: "JUP", side: 1, family: "After London: Asia high or low break", text: "Price reached the high (0.29939) of Asia" },
      { t: t - 7200000, kind: "error", text: "A check failed: the candles could not be read" } ] } }));
    await home(page);
    await page.locator("#dayLogBtn").click();
    await expect(page.locator("#dayLog")).toBeVisible();
    await expect(page.locator("#dayLogSum")).toContainText("140 checks today");
    await expect(page.locator("#dayLogSum")).toContainText("1 failed");
    await expect(page.locator("#dayLogBody li .day-log-k")).toHaveText(["No trade", "Setting up", "Check failed"]);
    await expect(page.locator("#dayLogBody li").first()).toContainText("did not hold: no trade");
    await page.locator("#dayLogClose").click();
    await expect(page.locator("#dayLog")).toBeHidden();
  });

  test("Live's empty state is plain text: the text cursor, no hover colour", async ({ page }) => {
    // the trader: "No trade open. The system checks the closed 5m candles every five minutes. still hoverable, why?"
    await home(page);
    const empty = page.locator("#dayTable tbody tr.empty-row");
    await expect(empty).toHaveCount(1);
    const before = await empty.evaluate((r) => getComputedStyle(r).backgroundColor);
    await empty.hover();
    expect(await empty.evaluate((r) => getComputedStyle(r).cursor)).toBe("auto"); // text, the text cursor
    expect(await empty.evaluate((r) => getComputedStyle(r).backgroundColor)).toBe(before);
  });

  test("Live's footer counts today's entries that closed exactly as Forward counts them: won, lost, their R; a second reading of one take is counted too", async ({ page }) => {
    // the trader, 2026-10-19: "in the footer I need the total trades, how many won, how many lost ... only today"., the
    // trader: "why footer says 8 wins and in forward says 5, make sure to keep footer only talking about today entry that closed"
    await home(page); await seed(page);
    const lostToday = live({ id: "live|ALGO|lt|4|-1", setup: `${FAM}, 5m entry, stop past the sweep, 1.5R`, orderAt: AT - 3600000, touchAt: AT - 4000000, entry: 0.0968, stop: 0.0978, target: 0.0953, result: { exit: "stop", R: -1, at: AT - 1800000 }, live: { state: "closed", since: AT - 3600000 } });
    const wonToday = live({ id: "live|ALGO|wt|4|-1", setup: `${FAM}, 15m entry, stop past the sweep, 1.5R`, orderAt: AT - 7200000, touchAt: AT - 7500000, entry: 0.097, stop: 0.098, target: 0.0955, result: { exit: "target", R: 1.5, at: AT - 5400000 }, live: { state: "closed", since: AT - 7200000 } });
    const sameTake = live({ id: "live|ALGO|st|5|-1", setup: "London: Asia high or low break, 15m entry, stop past the sweep, 1.5R", orderAt: AT - 7200000, touchAt: AT - 7500000, entry: 0.097, stop: 0.098, target: 0.0955, result: { exit: "target", R: 1.5, at: AT - 5400000 }, live: { state: "closed", since: AT - 7200000 } });
    expect(await page.evaluate((x) => fetch("/api/backtest/trades/import", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(x) }).then((r) => r.status), { trades: [...Object.values(SEED), lostToday, wonToday, sameTake], source: "live" })).toBe(200);
    // what Forward counts: today's entries that closed, every one
    const want = await page.evaluate(async (ids) => { const j = await (await fetch("/api/backtest/trades?live=1")).json(); const today = new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Berlin" }).format(new Date()); const c = j.trades.filter((f) => ids.includes(f.id) && new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Berlin" }).format(new Date(f.orderAt)) === today); return { n: c.length, won: c.filter((f) => f.result.R > 0).length, lost: c.filter((f) => f.result.R < 0).length, folded: j.trades.filter((f) => ids.includes(f.id) && f.folded).length }; }, [lostToday.id, wonToday.id, sameTake.id, SEED.won.id]);
    await home(page);
    const foot = page.locator("#dayFoot");
    await expect(foot).toContainText(`Forward test today ${want.n} closed`);
    await expect(foot).toContainText(`${want.won} won`);
    await expect(foot).toContainText(`${want.lost} lost`);
    expect(want).toEqual({ n: 3, won: 2, lost: 1, folded: 0 }); // no reading is left out
    await expect(foot).toContainText("+2.00R");
  });

  test("every count of the day agrees: the window cards, the footer, the Setting up section and Forward's Today, with a trade entered after midnight in yesterday's last window, a second reading of one take and a setup whose level was taken the evening before", async ({ page }) => {
    // the trader: "they still don't match, what's going on here? are you confused with the overlapping? ... make sure
    // everything is stress tested and handled"
    await home(page); await seed(page);
    const B = (d, h, m) => Date.UTC(2026, 8, d, h - 2, m); // Berlin summer time
    const mk = (id, o) => live(Object.assign({ id, setup: `${FAM}, 5m entry, stop past the sweep, 1.5R`, entry: 0.0968, stop: 0.0978, target: 0.0953 }, o));
    const afterMidnight = mk("live|SOL|am|1|-1", { coin: "SOL", kz: "Out3", orderAt: B(19, 0, 45), touchAt: B(19, 0, 30), result: { exit: "target", R: 1.5, at: B(19, 1, 40) }, live: { state: "closed", since: B(19, 0, 45) } });
    const london = mk("live|BTC|ld|2|-1", { coin: "BTC", kz: "London", orderAt: B(19, 8, 30), touchAt: B(19, 8, 15), result: { exit: "stop", R: -1, at: B(19, 9, 0) }, live: { state: "closed", since: B(19, 8, 30) } });
    const sameTake = mk("live|BTC|ld2|3|-1", { coin: "BTC", kz: "London", setup: "London: Asia high or low break, 15m entry, stop past the sweep, 1.5R", orderAt: B(19, 8, 30), touchAt: B(19, 8, 15), result: { exit: "target", R: 1.5, at: B(19, 9, 30) }, live: { state: "closed", since: B(19, 8, 30) } });
    const before = live({ id: "live|ADA|bf|4|-1", coin: "ADA", kz: "London", setup: `${FAM} (forming)`, orderAt: B(18, 20, 0), touchAt: B(18, 20, 0), entry: null, stop: null, target: null, plan: { level: 0.0975, need5: 0.0962 }, live: { state: "forming", since: B(19, 8, 0) } });
    expect(await page.evaluate((x) => fetch("/api/backtest/trades/import", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(x) }).then((r) => r.status), { trades: [...Object.values(SEED), afterMidnight, london, sameTake, before], source: "live" })).toBe(200);
    await home(page);
    await expect(page.locator("#dayFoot")).toContainText("Forward test today");
    const read = () => page.evaluate(() => {
      const cards = [...document.querySelectorAll("#dayKz article.kz")].map((a) => ({ name: a.querySelector("h3").innerText, t: a.querySelector(".t").innerText, c: a.querySelector(".c").innerText }));
      const sum = (re) => cards.reduce((n, c) => n + (+(re.exec(c.c) || [0, 0])[1]), 0);
      const foot = document.getElementById("dayFoot").innerText.replace(/\s+/g, " ");
      const sec = [...document.querySelectorAll("#dayTable tr.sec")].map((r) => r.innerText.replace(/\s+/g, " "));
      return { cards, closed: sum(/(\d+) closed/), settingUp: sum(/(\d+) setting up/), foot: +((/Forward test today (\d+) closed/.exec(foot) || [0, 0])[1]), secSetting: +((/Setting up (\d+)/i.exec(sec.join(" | ")) || [0, 0])[1]) };
    });
    const r = await read();
    expect(r.cards[0].t).toMatch(/^00:00 to 02:00/); // the part of yesterday's last window after midnight is today's first card
    expect(r.cards[0].c).toContain("1 closed");
    expect(r.closed).toBe(r.foot); // the cards and the footer count the same trades
    expect(r.foot).toBe(3); // after midnight, London, and the other reading of London's take: every trade counts
    expect(r.settingUp).toBe(r.secSetting); // a setup is on the card of the window it waits in
    expect(r.settingUp).toBeGreaterThanOrEqual(1);
    await page.goto(`${SYS}/forward?asof=${ASOF}`);
    const day = page.locator(".review-day-row").first();
    await expect(day).toContainText("Today");
    const t = await day.innerText(), won = +((/(\d+) won/.exec(t) || [0, 0])[1]), lost = +((/(\d+) lost/.exec(t) || [0, 0])[1]);
    expect(won + lost).toBe(r.foot); // Forward's Today: the same trades
  });

  test("a setup near its level shows before the take: in the Forming section as Near the level, counted on the card and the footer, its page says so, no alert", async ({ page }) => {
    // the trader: "I need forming trades to form way before ... it's meant for anticipating the trades"
    await home(page); await seed(page);
    const T = ASOF - 1800000; // inside London's window today
    const near = live({ id: "live|ALGO|near|9|1|London: Asia high or low break", setup: "London: Asia high or low break (near)", side: 1, kz: "London", orderAt: T, touchAt: null, entry: null, stop: null, target: null, plan: { level: 0.0975 }, facts: [{ t: T, text: "Price is 0.12 percent from the high (0.0975), not taken yet" }], live: { state: "near", since: T } });
    expect(await page.evaluate((x) => fetch("/api/backtest/trades/import", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(x) }).then((r) => r.status), { trades: [...Object.values(SEED), near], source: "live" })).toBe(200);
    await home(page);
    const row = page.locator(`#dayTable tr[data-id="${near.id}"]`);
    await expect(row).toBeVisible();
    await expect(row).toContainText("Near the level");
    // under the Forming section, never among the trades in play
    const order = await page.locator("#dayTable tr.sec, #dayTable tr[data-id]").evaluateAll((rs) => rs.map((r) => r.dataset.id || r.textContent.trim().split(/\s/)[0]));
    expect(order.indexOf(near.id)).toBeGreaterThan(order.findIndex((x) => /^Setting up/i.test(x)));
    await expect(page.locator("#dayFoot")).toContainText("1 near a level");
    await expect(page.locator("article.kz", { hasText: "London" }).first()).toContainText("1 near");
    expect(await page.evaluate(() => [...document.querySelectorAll(".toast, .nx-toast")].some((el) => /near|Asia high or low break/i.test(el.textContent)))).toBe(false); // a near row never alerts
    await row.click();
    await expect(page.locator("#reviewDetail .review-ticket-h")).toHaveText("Near 0.09750. Nothing to do yet."); // the ticket
    await expect(page.locator("#reviewDetail")).toContainText("not taken yet");
    await page.waitForFunction((id) => ChartView.review && ChartView.review.t.id === id && ChartView.chart.state.ready, near.id);
    const d = await page.evaluate(() => ChartView.tools.list.map((x) => [x.id, +x.points[0].p.toFixed(4)]));
    expect(d).toEqual(expect.arrayContaining([["plan-level", 0.0975]]));
    expect(d.some((x) => x[0] === "trade-position")).toBe(false);
  });

  test("a setting up row that ended stays on Live for 30 minutes in its own section, shut by default, with its reason; then it leaves", async ({ page }) => {
    // the trader: "some forming trades appear and disappear in the live table"
    await home(page); await seed(page);
    const T = ASOF - 40 * 60000, why = "The 5m turn down closed at 13:10 Berlin, but the conditions of this setup did not hold: no trade.";
    const gone = (id, at) => live({ id, setup: `${FAM} (forming)`, orderAt: T, touchAt: T, entry: null, stop: null, target: null, plan: { level: 0.0975, need5: 0.0962 }, live: { state: "expired", since: T, expiredAt: at, why } });
    const fresh = gone("live|ALGO|e1|9|-1", ASOF - 10 * 60000), old = gone("live|ALGO|e2|10|-1", ASOF - 50 * 60000);
    expect(await page.evaluate((b) => fetch("/api/backtest/trades/import", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(b) }).then((r) => r.status), { trades: [...Object.values(SEED), fresh, old], source: "live" })).toBe(200);
    await home(page);
    const sec = page.locator('#dayTable tr.sec[data-sec="ended"]');
    await expect(sec).toContainText("Ended without a trade");
    await expect(sec.locator(".sec-n")).toHaveText("1"); // the one from 10 minutes ago, not the one from 50
    await expect(page.locator(`#dayTable tr[data-id="${fresh.id}"]`)).toHaveCount(0); // shut by default
    await sec.click();
    const row = page.locator(`#dayTable tr[data-id="${fresh.id}"]`);
    await expect(row).toBeVisible();
    await expect(row.locator(".day-st")).toHaveText("Ended");
    await expect(row.locator(".day-st")).toHaveAttribute("data-tip", why);
    await expect(page.locator(`#dayTable tr[data-id="${old.id}"]`)).toHaveCount(0);
  });

  test("a setting up alert leaves the bell when its row no longer sets up, so an alert never opens a page that shows nothing", async ({ page }) => {
    // the trader: "it shows a forming and then the forming disappears then I'm left with nothing ... get rid of the alert"
    await home(page); await seed(page);
    const T = AT + 1800000;
    const on = live({ id: "live|ALGO|al|9|-1", setup: `${FAM} (forming)`, orderAt: T, touchAt: T, entry: null, stop: null, target: null, plan: { level: 0.0975, need5: 0.0962 }, live: { state: "forming", since: T } });
    expect(await page.evaluate((b) => fetch("/api/backtest/trades/import", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(b) }).then((r) => r.status), { trades: [...Object.values(SEED), on], source: "live" })).toBe(200);
    await home(page);
    const left = await page.evaluate(async (id) => {
      NexusAlerts.pushInbox("forming", "ALGO short: setting up", "/live/trade/" + encodeURIComponent(id), "still setting up");
      NexusAlerts.pushInbox("forming", "ALGO long: setting up", "/live/trade/" + encodeURIComponent("live|ALGO|gone|9|1"), "its row ended");
      NexusAlerts.pushInbox("won", "ALGO short: won +1.50R", "/forward/trade/x", "a close stays");
      await NexusAlerts.pollLive();
      return NexusAlerts.inbox.filter((x) => x.detail === "still setting up" || x.detail === "its row ended" || x.detail === "a close stays").map((x) => x.detail).sort();
    }, on.id);
    expect(left).toEqual(["a close stays", "still setting up"]);
  });

  test("a one-order card rings in the page with its level, stop and target, then once more when the price comes near, and never for a market plan", async ({ page }) => {
    // the trader (19 Dec 2026): about 5 minutes before a trade enters, warned with the level, the stop and the target
    await home(page); await seed(page); await home(page);
    await page.evaluate(() => NexusAlerts.pollLive()); // what is there when the page opens is not news
    const T = AT + 1800000, plan = { key: "limit", expected: true, level: 0.0975, entry: 0.0975, stop: 0.0965, target: 0.0995, formedAt: T, readAt: T, endsBy: T + 3600000 };
    const card = live({ id: "live|ALGO|card|9|1", setup: "Pullback limit", side: 1, orderAt: T, touchAt: null, entry: null, stop: null, target: null, plan, live: { state: "forming", since: T } });
    const atMarket = live({ id: "live|ALGO|mkt|9|1", setup: "Pullback limit", side: 1, orderAt: T, touchAt: null, entry: null, stop: null, target: null, plan: { ...plan, atMarket: true }, live: { state: "forming", since: T } });
    const put = (rows) => page.evaluate((x) => fetch("/api/backtest/trades/import", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(x) }).then((r) => r.status), { trades: [...Object.values(SEED), ...rows], source: "live" });
    const said = () => page.evaluate(async () => { await NexusAlerts.pollLive(); return NexusAlerts.inbox.filter((x) => /ALGO long/.test(x.text)).map((x) => [x.text, x.detail]); });
    expect(await put([card, atMarket])).toBe(200);
    const want = (await page.evaluate((f) => [NexusFormingText.title(f, "next"), NexusFormingText.detail(f, "next", "Pullback limit")], { ...card, plan }));
    expect(want[0]).toBe("ALGO long: set a buy limit at 0.0975");
    expect(want[1]).toMatch(/^Stop 0\.0965, target 0\.0995, 2R to target\. Plan formed at \d\d:\d\d Berlin, stands until \d\d:\d\d( on \d+ \w+)? at the latest\. Pullback limit$/);
    expect(await said()).toEqual([want]);
    expect(await put([{ ...card, plan: { ...plan, nearAt: T + 600000, nearMin: 4, nearAtr: 0.5, nearPrice: 0.0977 } }, atMarket])).toBe(200);
    const got = await said();
    expect(got.length).toBe(2);
    expect(got[0][0]).toBe("ALGO long: price near the buy limit at 0.0975");
    expect(got[0][1]).toMatch(/^Price 0\.0977 is about 4 minutes away, 0\.5 ATR of the 5m\. Stop 0\.0965/);
    expect(await said()).toEqual(got); // once
  });

  test("NEAR7: at the range close one alert names every candidate with its prices and says the coin is not decided yet, then its stop order stands", async ({ page }) => {
    // the trader: the alert about 5 minutes before entry with level, stop and target, so he places the order himself
    await home(page); await seed(page);
    const T = AT + 1800000, closes = { BTC: 100.1, ETH: 99.85 };
    expect(await setAcct(page, { account: { startAt: new Date(AT - 86400000).toISOString().slice(0, 10) } })).toBe(200); // the account runs that day
    // Live lists the setups the program knows (a family with a record): one NEAR7 trade closed the day before gives it one
    const known = live({ id: "live|ADA|near7|W|2026-09-18|-1", coin: "ADA", setup: "NEAR7", kz: "London", orderAt: T - 864e5, touchAt: null, entry: 0.5, stop: 0.51, target: 0.48, result: { exit: "target", R: 2, at: T - 864e5 + 3600000 }, live: { state: "closed", since: T - 864e5 } });
    const put = (rows) => page.evaluate((x) => fetch("/api/backtest/trades/import", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(x) }).then((r) => r.status), { trades: [...Object.values(SEED), known, ...rows], source: "live" });
    const said = () => page.evaluate(async () => { await NexusAlerts.pollLive(); return NexusAlerts.inbox.filter((x) => /^((ETH|BTC|SOL|XRP|DOGE|ADA|LTC) (long|short)|\d coins? for one stop order)/.test(x.text)).map((x) => [x.text, x.detail]); });
    expect(await put([])).toBe(200);
    await home(page);
    await page.evaluate(() => NexusAlerts.pollLive()); // what is there when the page opens is not news
    const forming = near7Rows(T, closes, T);
    expect(forming.length).toBe(7); // every coin of the seven is eligible here
    expect(await put(forming)).toBe(200);
    const first = await said();
    expect(first.length).toBe(1); // one alert a session
    // the coin is decided at the order minute (the nearest now was the coin ordered about 1 time in 5 on the facts half):
    // the alert says so and names every candidate nearest first, with both its prices
    expect(first[0][0]).toMatch(/^7 coins for one stop order at \d\d:\d\d Berlin, the coin not decided yet$/);
    expect(first[0][1]).toMatch(/^Nearest its edge now: ETH sell 99\.7501 or buy 100\.25, BTC buy 100\.25 or sell 99\.7501, SOL sell 99\.7501 or buy 100\.25, (\w+ sell 99\.7501 or buy 100\.25, ){3}LTC sell 99\.7501 or buy 100\.25\. The stop is the coin's other price, the target 2R from the fill\. Plan formed at \d\d:\d\d Berlin, stands until \d\d:\d\d at the latest\. NEAR7$/);
    await home(page);
    await expect(page.locator('#dayFilter [data-step="forming"]')).toHaveText("Setting up 8"); // the seed's one and the seven
    // three minutes later the order stands on the coin nearest then, the others end with that reason
    const order = near7Rows(T, closes, T + 3 * 60000);
    expect(await put(order)).toBe(200);
    const after = await said();
    // the forming alert left the bell with its forming row (an alert never opens a page that shows nothing), the order rings
    expect(after).toEqual([["ETH short: a stop order stands at 99.7501", expect.stringMatching(/^Stop 100\.25, target 98\.7501\./)]]);
    await home(page);
    await expect(page.locator('#dayFilter [data-step="forming"]')).toHaveText("Setting up 1");
  });

  test("Live's cards hold the windows between the killzones too, in the day's order", async ({ page }) => {
    // the trader: "what about the timing in between? we have trades that are open then"
    await home(page); await seed(page);
    // a running system: a fresh start is paused (CLAUDE.md), the trader started it
    await page.evaluate(() => fetch("/api/settings", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ paused: false }) }));
    await home(page);
    // the day from midnight: yesterday's After NY PM up to 02:00 is the first card
    await expect(page.locator("#dayKz .kz h3")).toHaveText(["After NY PM", "Asia", "London", "After London", "NY AM", "NY midday", "NY PM", "After NY PM"]); // Asia traded
    await expect(page.locator("#dayKz .kz .t").first()).toHaveText(/^00:00 to 02:00/);
    await expect(page.locator("#dayKz .kz.gap")).toHaveCount(4);
    await expect(page.locator('#dayKz .kz[aria-label="London"] .c')).toContainText("1 in trade"); // the seed's trade, in London's window today ("open means they entered")
    await expect(page.locator('#dayKz .kz[aria-label="London"] .c')).toContainText("1 setting up"); // the seed's forming one, apart
    // the trades in play on top, the setups forming under them
    await expect(page.locator("#dayTable tr.sec .sec-name")).toHaveText(["In trade today", "Setting up"]); // the today cohort (2026-10-19 21:46): today's entries first, carried over apart
    // a section row folds (the trader, 2026-10-22: "in trade today also can be collapsed"): a pointer, a click folds it and
    // opens no trade, a second click opens it again
    expect(await page.locator("#dayTable tr.sec").first().evaluate((r) => getComputedStyle(r).cursor)).toBe("pointer");
    const at = await path(page); await page.locator("#dayTable tr.sec").first().click(); expect(await path(page)).toBe(at);
    await page.locator("#dayTable tr.sec").first().click();
    const order = await page.locator("#dayTable tbody tr").evaluateAll((rs) => rs.map((r) => (r.classList.contains("sec") ? r.dataset.sec : r.dataset.id ? r.querySelector(".day-st").textContent.trim() : null)).filter(Boolean));
    expect(order.indexOf("forming")).toBeGreaterThan(order.lastIndexOf("In trade"));
    // the trader: "they're not aligned ... no need to say finished": every card's rows on one line, no Finished
    const rows = await page.locator("#dayKz .kz").evaluateAll((ks) => ks.map((k) => ["h3", ".t", ".c", ".bar"].map((q) => Math.round(k.querySelector(q).getBoundingClientRect().top))));
    for (const r of rows) expect(r).toEqual(rows[0]);
    await expect(page.locator("#dayKz")).not.toContainText("Finished");
    await expect(page.locator("#dayKz .kz .s")).toHaveCount(0); // "I don't need the now in the cards"
    // a trade of today's London window that closed is said on its card; a setup that ended without a trade is not on Live
    const ldn = await page.evaluate(() => NexusKillzones.day(Date.now()).find((w) => w.sess === "London").start);
    const closed = live({ id: "live|SOL|k|9|-1", coin: "SOL", kz: "London", setup: `${FAM}, 5m entry, stop past the sweep, 1.5R`, orderAt: ldn + 1800000, entry: 0.097, stop: 0.098, target: 0.0955, result: { exit: "target", R: 1.5, at: ldn + 3600000 }, live: { state: "closed", since: ldn + 1800000 } });
    const ended = live({ id: "live|ALGO|x|10|-1", setup: `${FAM} (forming)`, orderAt: AT, touchAt: AT + 120000, entry: null, stop: null, target: null, live: { state: "forming", since: AT } });
    const post = (b) => page.evaluate((x) => fetch("/api/backtest/trades/import", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(x) }).then((r) => r.status), b);
    expect(await post({ trades: [...Object.values(SEED), closed, ended], source: "live" })).toBe(200);
    expect(await post({ trades: [...Object.values(SEED), closed], source: "live" })).toBe(200); // the detector's next run: it ended without a trade
    await home(page);
    await expect(page.locator('#dayKz .kz[aria-label="London"] .c')).toContainText("1 closed");
    await expect(page.locator('#dayKz .kz[aria-label="London"] .c .info-i')).toHaveAttribute("data-tip", "1 won, 0 lost, +1.5R"); // how they did
    // one colour scheme: every card's name in the same grey, only a running window's in the accent
    const colors = await page.locator("#dayKz .kz:not(.active) h3").evaluateAll((hs) => [...new Set(hs.map((h) => getComputedStyle(h).color))]);
    expect(colors.length).toBe(1);
    await expect(page.locator(`#dayTable tr[data-id="${ended.id}"]`)).toHaveCount(0);
    await expect(page.locator("#dayFoot")).not.toContainText("Updated"); // only the next check
    // the footer's clock ticks every second
    const first = await page.locator("#dayNext").textContent();
    await expect.poll(() => page.locator("#dayNext").textContent(), { timeout: 8000 }).not.toBe(first); // a busy computer (a search running) can hold a tick
  });

  test("Live never waits for a catch up: its rows show and refresh while the server catches up, the status chip is the one indication; a detector behind says so", async ({ page }) => {
    // the trader: "it shows trades that already closed as still in trade ... no stale information"., the trader: "the
    // catching up is so buggy and not smooth and blocks me and I just want one indication of it"
    await home(page); await seed(page);
    let st = { detector: true, catchingUp: true, lastRunAt: null };
    await page.route(/\/api\/backtest\/trades\?live=1/, async (route) => { const r = await route.fetch(); const j = await r.json(); await route.fulfill({ response: r, json: { ...j, status: st } }); });
    await home(page);
    await expect(page.locator(`#dayTable tr[data-id="${SEED.open.id}"]`)).toHaveCount(1); // never blocked
    await expect(page.locator("#dayTable .day-catch, #dayTable .skel-row")).toHaveCount(0);
    await expect(page.locator("#dayFoot")).not.toContainText("Catching up");
    await expect(page.locator("#dayFoot")).not.toContainText("Checking for trades missed");
    st = { detector: true, catchingUp: true, phase: "detecting", lastRunAt: null };
    await expect(page.locator(`#dayTable tr[data-id="${SEED.open.id}"]`)).toHaveCount(1, { timeout: 8000 });
    // the server caught up: the rows come, within the 5 second re-ask
    const pnow = await page.evaluate(() => Date.now()); // the page's clock (the fixture's moment)
    st = { detector: true, catchingUp: false, lastRunAt: pnow };
    await expect(page.locator(`#dayTable tr[data-id="${SEED.open.id}"]`)).toHaveCount(1, { timeout: 8000 });
    // the trader: "every time I get out of the page it runs": leaving and coming back only asks again, no Catching up
    await page.evaluate(() => document.dispatchEvent(new Event("visibilitychange")));
    await page.waitForTimeout(500);
    await expect(page.locator("#dayTable .day-catch")).toHaveCount(0);
    await expect(page.locator(`#dayTable tr[data-id="${SEED.open.id}"]`)).toHaveCount(1);
    // a detector that fell behind keeps the rows and says so in the footer, with its last check
    st = { detector: true, catchingUp: false, behind: true, lastRunAt: pnow - 20 * 60000 };
    await page.evaluate(() => LiveView.show());
    await expect(page.locator("#dayFoot .day-behind")).toContainText("Last check");
    await expect(page.locator(`#dayTable tr[data-id="${SEED.open.id}"]`)).toHaveCount(1);
  });

  test("Live's head is a dashboard: the account with its path from the floor to the target, today's result, the forward test; the top bar's account shows off Live only", async ({ page }) => {
    await home(page); await seed(page);
    expect(await setAcct(page, { account: { startAt: new Date(AT - 3 * 86400000).toISOString().slice(0, 10) } })).toBe(200);
    await home(page);
    const acct = page.locator("#dayAcct .acct-dash");
    await expect(acct.locator(".l")).toHaveText([/^Account 1/, "Today", "Forward test", "Your choices"]);
    await expect(acct.locator("#dayAcctChart svg path")).toHaveCount(1); // the path
    await expect(acct.locator("#dayAcctChart svg line")).toHaveCount(4); // the target, zero, the floor, the pointer's line
    await expect(acct.locator(".meter, .dash-meter")).toHaveCount(0); // no day limit of the trader's own
    await expect(acct.locator(".acct-s").nth(1).locator("dt")).toHaveText(["Entered today", "Closed of them", "The day ends"]);
    await expect(acct.locator(".acct-s").nth(2).locator(".dash-strip i")).toHaveCount(20); // the last 20 forward results
    await expect(acct.locator(".acct-s").nth(2).locator("dd").last()).toHaveText("every detection, taken or not");
    // every value of a cell on one right edge
    const edges = await acct.locator(".dash-kv dd").evaluateAll((dds) => [...new Set(dds.map((d) => `${d.closest(".acct-s").className}|${Math.round(d.getBoundingClientRect().right)}`))].length);
    expect(edges).toBe(3); // today, the forward test and your choices
    // a window not open yet says "-", not No trades (the trader)
    const cards = await page.locator("#dayKz .kz").evaluateAll((ks) => ks.map((k) => [k.className, k.querySelector(".c").textContent.trim()]));
    for (const [cls, txt] of cards) if (/upcoming/.test(cls)) expect(txt).toBe("-");
    await expect(page.locator("#topAcct")).toBeHidden(); // Live says it in its own head
    await page.goto(`${SYS}/statistics?asof=${ASOF}`);
    await expect(page.locator("#topAcct")).toBeVisible();
    await expect(page.locator("#topAcctEq")).toHaveText(/%$/);
  });

  test("Pause beside Live: a fresh start is paused (CLAUDE.md: the trader starts the detector), pressed it resumes, pressed again the chip says Paused and the detector looks for nothing new; Settings shows it", async ({ page }) => {
    await home(page);
    const pb = page.locator("#pauseBtn");
    await expect(pb).toHaveAttribute("aria-pressed", "true");
    expect(await page.evaluate(() => fetch("/api/live/status").then((r) => r.json()).then((j) => j.paused))).toBe(true);
    await pb.click();
    await expect(pb).toHaveAttribute("aria-pressed", "false");
    expect(await page.evaluate(() => fetch("/api/settings").then((r) => r.json()).then((j) => j.settings.paused))).toBe(false);
    await pb.click();
    await expect(pb).toHaveAttribute("aria-pressed", "true");
    await expect(page.locator("#liveStatus")).toHaveText("Paused");
    expect(await page.evaluate(() => fetch("/api/settings").then((r) => r.json()).then((j) => j.settings.paused))).toBe(true);
    expect(await page.evaluate(() => fetch("/api/live/status").then((r) => r.json()).then((j) => j.paused))).toBe(true);
    await page.goto(`/settings?asof=${ASOF}`);
    await expect(page.locator("#stPaused")).toBeChecked();
  });

  test("Today's log: the day's arrows, filters by what happened with their counts, by coin and by words; your own trades marked", async ({ page }) => {
    const t = Date.now();
    await page.route(/\/api\/live\/log/, (r) => r.fulfill({ json: { day: "2026-09-19", checks: { n: 12, ok: 12, failed: 0, first: t - 3600000, last: t }, events: [
      { t: t - 60000, kind: "entry", id: "live|ALGO|x|1|1", coin: "ALGO", side: 1, kz: "London", family: "London: Asia high or low break", text: "Entered at 0.097", mine: true },
      { t: t - 120000, kind: "forming", coin: "JUP", side: -1, family: "After London: Asia high or low reversal", text: "Price reached the high (0.29939) of Asia" },
      { t: t - 180000, kind: "won", id: "live|SOL|y|2|1", coin: "SOL", side: 1, family: "NY AM: London high or low break", text: "Won +1.5R at its target" },
      { t: t - 240000, kind: "check", text: "A check found 3 new rows" } ] } }));
    await home(page);
    await page.locator("#dayLogBtn").click();
    await expect(page.locator("#dayLogKinds button")).toHaveText(["All 4", "Your trades 1", "Setting up 1", "Entered 1", "Closed 1", "No trade 0", "Checks 1"]);
    await expect(page.locator("#dayLogBody li.mine")).toHaveCount(1);
    await page.locator('[data-log-kind="closed"]').click();
    await expect(page.locator("#dayLogBody li")).toHaveCount(1);
    await expect(page.locator("#dayLogBody li")).toContainText("SOL");
    await page.locator('[data-log-kind=""]').click();
    await page.locator("#dayLogCoin").selectOption("JUP");
    await expect(page.locator("#dayLogBody li")).toHaveCount(1);
    await page.locator("#dayLogCoin").selectOption("");
    await page.locator("#dayLogQ").fill("check found");
    await expect(page.locator("#dayLogBody li")).toHaveCount(1);
    const day = await page.locator("#dayLogDay").textContent();
    await expect(page.locator("#dayLogNext")).toBeDisabled(); // no day after today
    await page.locator("#dayLogPrev").click();
    await expect(page.locator("#dayLogDay")).not.toHaveText(day);
    await expect(page.locator("#dayLogTitle")).toHaveText("The day's log");
  });

  test("Live: the header of Your trade and Next stays at the top while its rows scroll", async ({ page }) => {
    // the trader, 2026-10-24: "Market Side Since Entry Stop Target Price .. has to be sticky for the your trades and next trades"
    await page.setViewportSize({ width: 1440, height: 700 });
    await home(page); await seed(page);
    await home(page);
    await expect(page.locator("#dayMine thead th").first()).toBeVisible();
    const g = await page.evaluate(async () => {
      const views = document.querySelector("#liveTab .views"), th = document.querySelector("#dayMine thead th"), table = document.querySelector("#dayMine");
      views.scrollTop += th.getBoundingClientRect().top - views.getBoundingClientRect().top + 12; // 12px past the header
      await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
      return { th: th.getBoundingClientRect().top, views: views.getBoundingClientRect().top, bottom: table.getBoundingClientRect().bottom };
    });
    expect(g.bottom).toBeGreaterThan(g.views + 60); // its rows are still in view
    expect(Math.abs(g.th - g.views), JSON.stringify(g)).toBeLessThanOrEqual(1);
  });

  test.describe("at 125 percent scaling", () => {
  test.use({ deviceScaleFactor: 1.25, viewport: { width: 1440, height: 900 } });
  test("Live's footer: every icon on the middle of its words, measured on the drawn pixels at 125 percent", async ({ page }) => {
    // the trader, 2026-10-24: "these all should be well align centered" (Today, Checked at, Prices, carried over, Today's log,
    // Next check in). The boxes were centred (the audit above passed), the letters' ink was not: the ink is compared here.
    await home(page); await seed(page);
    await page.goto(`${SYS}/live?asof=${ASOF}`);
    await expect(page.locator("#dayLogBtn")).toBeVisible();
    await page.waitForTimeout(800);
    const offs = {};
    for (const it of await page.locator("#dayFoot .day-foot-i").all()) {
      if (!(await it.isVisible())) continue;
      const box = await it.evaluate((e) => { const r = e.getBoundingClientRect(), i = e.querySelector(":scope > svg").getBoundingClientRect(); return { ix: [i.left - r.left, i.right - r.left], text: e.textContent.trim().replace(/\s+/g, " ").slice(0, 20) }; });
      const b64 = (await it.screenshot()).toString("base64");
      offs[box.text] = await page.evaluate(async ({ b64, ix }) => {
        const img = new Image(); img.src = "data:image/png;base64," + b64; await img.decode();
        const c = document.createElement("canvas"); c.width = img.width; c.height = img.height; const g = c.getContext("2d"); g.drawImage(img, 0, 0);
        const d = g.getImageData(0, 0, c.width, c.height).data, S = 1.25;
        const ink = (x0, x1) => { let top = 1e9, bot = -1; for (let y = 0; y < c.height; y++) for (let x = Math.max(0, Math.round(x0 * S)); x < Math.min(c.width, Math.round(x1 * S)); x++) { const k = (y * c.width + x) * 4; if (Math.abs(d[k] - d[0]) + Math.abs(d[k + 1] - d[1]) + Math.abs(d[k + 2] - d[2]) > 150) { top = Math.min(top, y); bot = Math.max(bot, y); } } return (top + bot + 1) / 2 / S; };
        return Math.round((ink(ix[0], ix[1]) - ink(ix[1] + 5, ix[1] + 11)) * 100) / 100; // the icon against the first letter
      }, { b64, ix: box.ix });
    }
    expect(Object.keys(offs).length).toBeGreaterThanOrEqual(4);
    for (const [k, v] of Object.entries(offs)) expect(Math.abs(v), `${k}: ${v}px`).toBeLessThanOrEqual(0.6);
  });
  });

  test("Live on a phone: one column that scrolls with the page, the account first, the killzones two to a row, nothing cut", async ({ page }) => {
    // 2026-11-08, round 2: at 390px Live was a box of the window's height with its own scrollbars, the killzones scrolled
    // sideways in a strip and the account's figures were cut
    await page.setViewportSize({ width: 390, height: 844 });
    await home(page); await seed(page);
    await page.goto(`${SYS}/live?asof=${ASOF}`);
    await expect(page.locator("#dayAcct .acct-dash:not([aria-busy])")).toBeVisible();
    await expect(page.locator("#dayKz .kz:not(.skel)").first()).toBeVisible();
    const r = await page.evaluate(() => {
      const top = (q) => document.querySelector(q).getBoundingClientRect().top;
      const kz = [...document.querySelectorAll("#dayKz .kz")].map((k) => k.getBoundingClientRect());
      // a box that scrolls up and down by itself inside the page
      const inner = [...document.querySelectorAll("#liveTab, #liveTab *")].filter((el) => { const s = getComputedStyle(el); return /auto|scroll/.test(s.overflowY) && el.scrollHeight > el.clientHeight + 1; }).map((el) => el.id || el.className);
      const cut = [...document.querySelectorAll("#dayAcct .dash-figs b, #dayKz .kz .t, #dayKz .kz h3")].filter((el) => el.scrollWidth > el.clientWidth + 1).map((el) => el.textContent);
      return { acct: top("#dayAcct"), kz: top("#dayKz"), table: top("#dayTable"), pageScrolls: document.documentElement.scrollHeight > innerHeight, inner, cut, row: kz.length > 2 && Math.abs(kz[0].top - kz[1].top) < 1 && kz[2].top > kz[0].bottom - 1, kzSideways: document.querySelector("#dayKz").scrollWidth > document.querySelector("#dayKz").clientWidth };
    });
    expect(r.acct).toBeLessThan(r.kz); // the account and today first
    expect(r.kz).toBeLessThan(r.table); // the killzones before all the detections
    expect(r.pageScrolls).toBe(true);
    expect(r.inner).toEqual([]);
    expect(r.cut).toEqual([]);
    expect(r.row).toBe(true); // two to a row
    expect(r.kzSideways).toBe(false);
    await expect(page.locator("#dayAcct .dash-figs")).toContainText("Risk a trade");
  });

  for (const [w, h] of [[768, 1024], [1024, 768]]) test(`Live on a tablet at ${w}px: the killzones four to a row, each time on one line`, async ({ page }) => {
    await page.setViewportSize({ width: w, height: h });
    await home(page); await seed(page);
    await page.goto(`${SYS}/live?asof=${ASOF}`);
    await expect(page.locator("#dayKz .kz:not(.skel)").first()).toBeVisible();
    const r = await page.evaluate(() => {
      const kz = [...document.querySelectorAll("#dayKz .kz")];
      const tops = [...new Set(kz.map((k) => Math.round(k.getBoundingClientRect().top)))];
      const lines = kz.map((k) => { const t = k.querySelector(".t"); return Math.round(t.getBoundingClientRect().height / parseFloat(getComputedStyle(t).lineHeight)); });
      return { perRow: kz.filter((k) => Math.round(k.getBoundingClientRect().top) === tops[0]).length, lines: Math.max(...lines) };
    });
    expect(r.perRow).toBe(4);
    expect(r.lines).toBe(1);
  });
});

// the trader, 20 Dec 2026: "When you say no, the no is back tested. When you say yes, it is also back tested." He places
// every order himself: Live keeps his take or skip of each alert with its reason, shows the setup's record while he
// chooses, and scores his choices in R against the setup's whole list once they play (live-choices.js, server/live_choices.py)
test.describe("his choices on the alerts", () => {
  test("he skips an alert with its record in view, the row says so, and the skip is scored in R once the trade plays", async ({ page }) => {
    await home(page); await seed(page); await home(page);
    const cell = page.locator("#dayAcct .acct-choices");
    await expect(cell.locator(".big")).toHaveText("No choice yet");
    await expect(cell.locator(".k").first()).toHaveText("1 alert to choose"); // the forming row, not the one in trade
    await cell.locator("#dayChoicesBtn").click();
    const dlg = page.locator("#dayChoices");
    await expect(dlg).toBeVisible();
    await expect(page.locator("#dayChoicesTitle")).toBeFocused();
    await expect(dlg.locator(".empty-state-title")).toHaveText("No choice yet");
    await expect(dlg.locator("#dayChoicesBtns .btn")).toHaveCount(0); // nothing to save yet: no action
    await expect(dlg.locator("[data-choose]")).toHaveCount(1);
    await dlg.locator(`[data-choose="${SEED.forming.id}"]`).click();
    // the record read from the backtest: two trades of the family, +1.5R and -1R
    const rec = dlg.locator(".day-choices-rec");
    await expect(rec.locator("b")).toHaveText("Its family's record (no backtest trade carries this setup's key)");
    await expect(rec.locator("p")).toHaveText(["Backtest: 2 trades, 1 won, mean +0.25R. The mean stands between -1.81R and +2.31R 90 times in 100.", "Forward test: no closed trade yet."]);
    await expect(dlg.locator(".day-choices-form dd").first()).toHaveText("London: Asia high or low break (forming)");
    await dlg.locator('[data-choice="skip"]').click();
    await expect(dlg.locator("#dayChoicesBtns .btn")).toHaveCount(0); // a reason first
    await dlg.locator('[data-reason="Level in the way"]').click();
    await dlg.locator("#dayChoicesNote").fill("The Asia high sits right above");
    await dlg.locator("#dayChoicesSave").click();
    await expect(dlg.locator(".day-choices-past li")).toHaveCount(1);
    await expect(dlg.locator(".day-choices-past li")).toContainText("Level in the way. The Asia high sits right above");
    await expect(dlg.locator(".day-choices-past .day-choices-r")).toHaveText("Open");
    await expect(dlg.locator('.day-choices-score tr[data-group="skipped"] td').first()).toHaveText("1");
    await expect(dlg.locator(".empty-state")).toHaveCount(0); // one state at a time
    await page.keyboard.press("Escape");
    await expect(page.locator("#liveTab .day-call")).toHaveCount(0); // the table's rows show facts only: his choice is in the dialog
    await expect(cell.locator(".big")).toHaveText("1 choice");
    await expect(cell.locator("dd").nth(1)).toHaveText("1, none closed yet");
    // kept with the alert's facts from the server's own row
    const ans = await page.evaluate(() => fetch("/api/live/choices").then((r) => r.json()));
    expect([ans.calls[0].choice, ans.calls[0].facts.coin, ans.calls[0].facts.side, ans.calls[0].record.backtest.n]).toEqual(["skip", "ALGO", 1, 2]);
    // an alert already in trade is past the choice
    const late = await page.evaluate((id) => fetch("/api/live/choices", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ id, choice: "take", reason: "Other" }) }).then((r) => r.status), SEED.open.id);
    expect(late).toBe(409);
    // the trade plays without him and loses: his skip kept a full R out
    const lost = { ...SEED.forming, entry: 0.095, stop: 0.094, target: 0.0965, result: { exit: "stop", R: -1, at: ASOF - 600000 }, live: { state: "closed", since: SEED.forming.orderAt } };
    expect(await page.evaluate((b) => fetch("/api/backtest/trades/import", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(b) }).then((r) => r.status), { trades: [SEED.open, lost], source: "live" })).toBe(200);
    await home(page);
    await expect(cell.locator("dd").nth(1)).toHaveText("1, -1.00R");
    await expect(cell.locator("dd").nth(1)).toHaveClass(/down/);
    await expect(cell.locator("dd").nth(2)).toHaveText("1, -1.00R"); // every alert of the family since: this one
    await expect(cell.locator(".k").first()).toHaveText("No alert waits");
    await cell.locator("#dayChoicesBtn").click();
    await expect(dlg.locator(".day-choices-past .day-choices-r")).toHaveText("-1.00R");
    await expect(dlg.locator('.day-choices-score tr[data-group="skipped"] td').nth(4)).toHaveText("-1.00R");
    await expectNoViolations(page, "Your choices");
  });

  test("he takes the bodyguard's proposal, it counts as his trade only then, and an order no longer valid is cancelled after the warning", async ({ page }) => {
    await home(page); await seed(page);
    expect(await setAcct(page, { account: { startAt: new Date(AT - 86400000).toISOString().slice(0, 10) } })).toBe(200);
    // a setup forming with its expected position: the bodyguard proposes it (Next)
    const plan = { level: 0.0952, entry: 0.0955, stop: 0.0945, target: 0.097, expected: true };
    const next = live({ id: "live|ALGO|p|9|1", side: 1, kz: "London", setup: "London: Asia high or low break (forming)", orderAt: OPEN_AT + 600000, touchAt: OPEN_AT + 600000, entry: null, stop: null, target: null, plan, live: { state: "forming", since: OPEN_AT + 600000 } });
    const imp = (trades) => page.evaluate((b) => fetch("/api/backtest/trades/import", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(b) }).then((r) => r.status), { trades, source: "live" });
    // the trade now in progress set up first, so Live showed it to him as a proposal
    const setUp = { ...SEED.open, entry: null, stop: null, target: null, plan: { level: 0.0965, entry: 0.0968, stop: 0.0978, target: 0.0953, expected: true }, live: { state: "forming", since: OPEN_AT - 600000 } };
    expect(await imp([setUp, next])).toBe(200);
    await home(page);
    await expect(page.locator(`#dayMine tr[data-id="${SEED.open.id}"]`)).toHaveCount(1); // in Next
    expect(await imp([SEED.open, next])).toBe(200);
    await home(page);
    // the trade in progress was never confirmed: it is not his
    await expect(page.locator(`#dayMine tr[data-id="${SEED.open.id}"]`)).toHaveCount(0);
    const cell = page.locator("#dayAcct .acct-choices");
    await cell.locator("#dayChoicesBtn").click();
    const dlg = page.locator("#dayChoices");
    await dlg.locator(`[data-choose="${next.id}"]`).click();
    await expect(dlg.locator("[data-choice]")).toHaveText(["Take", "Skip"]);
    await dlg.locator('[data-choice="take"]').click();
    await dlg.locator('[data-reason="Level holds"]').click();
    // a double click saves it once
    await dlg.locator("#dayChoicesSave").dblclick();
    await expect(dlg.locator(".day-choices-past li")).toHaveCount(1);
    const ans = await page.evaluate(() => fetch("/api/live/choices").then((r) => r.json()));
    expect(ans.calls.map((c) => [c.id, c.choice, c.was || null])).toEqual([[next.id, "take", null]]);
    await page.keyboard.press("Escape");
    // the setup ends without a trade: the platform warns him to cancel his order
    expect(await imp([SEED.open, { ...next, live: { state: "expired", since: next.orderAt, why: "The window ended" } }])).toBe(200);
    await home(page);
    await expect(cell.locator(".k .down")).toHaveText("1 order to cancel");
    await cell.locator("#dayChoicesBtn").click();
    await expect(dlg.locator("[data-cancel]")).toContainText("The setup ended without a trade: The window ended. Cancel your order.");
    await expect(dlg.locator("#dayChoicesCancelled")).toHaveCount(0); // the action shows once he picks the order
    await dlg.locator(`[data-cancel="${next.id}"]`).click();
    await dlg.locator("#dayChoicesCancelled").click();
    await expect(dlg.locator("[data-cancel]")).toHaveCount(0);
    await expect(dlg.locator('.day-choices-score tr[data-group="cancelled"] td').first()).toHaveText("1");
    await page.keyboard.press("Escape");
    await expect(cell.locator(".k").first()).not.toContainText("to cancel");
    // a trade he takes late, after it filled, counts from then on: Your trade shows it
    expect(await page.evaluate((id) => fetch("/api/live/choices", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ id, choice: "take", reason: "Other" }) }).then((r) => r.json()), SEED.open.id)).toMatchObject({ call: { late: true } });
    await home(page);
    await expect(page.locator(`#dayMine tr[data-id="${SEED.open.id}"]`)).toHaveCount(1);
    // a trade that entered while Live never showed it (a restart, a detector catching up) is never his to take late
    const unseen = live({ id: "live|ALGO|u|7|-1", kz: "London", setup: SEED.open.setup, orderAt: OPEN_AT + 60000, touchAt: OPEN_AT + 60000, entry: 0.0968, stop: 0.0978, target: 0.0953, live: { state: "active", since: OPEN_AT + 60000 } });
    expect(await imp([SEED.open, next, unseen])).toBe(200);
    const no = await page.evaluate((id) => fetch("/api/live/choices", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ id, choice: "take", reason: "Other" }) }).then(async (r) => [r.status, (await r.json()).code]), unseen.id);
    expect(no).toEqual([409, "not_proposed"]);
  });

  test("a trade his rules leave out shows under Left out with the reason in words, and is never proposed", async ({ page }) => {
    await home(page); await seed(page);
    expect(await setAcct(page, { account: { startAt: new Date(AT - 86400000).toISOString().slice(0, 10) } })).toBe(200);
    const st = await page.evaluate(() => fetch("/api/settings", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ guard: { maxStopPct: 3 } }) }).then((r) => r.status));
    expect(st).toBe(200);
    const plan = (stop) => ({ level: 0.0952, entry: 0.0955, stop, target: 0.097, expected: true });
    const wide = live({ id: "live|ALGO|w|8|1", side: 1, kz: "London", setup: "London: Asia high or low break (forming)", orderAt: OPEN_AT + 600000, touchAt: OPEN_AT + 600000, entry: null, stop: null, target: null, plan: plan(0.09), live: { state: "forming", since: OPEN_AT + 600000 } });
    const fine = live({ id: "live|ALGO|f|9|1", side: 1, kz: "London", setup: "London: Asia high or low break (forming)", orderAt: OPEN_AT + 700000, touchAt: OPEN_AT + 700000, entry: null, stop: null, target: null, plan: plan(0.0945), live: { state: "forming", since: OPEN_AT + 700000 } });
    const imp = (trades) => page.evaluate((b) => fetch("/api/backtest/trades/import", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(b) }).then((r) => r.status), { trades, source: "live" });
    expect(await imp([wide, fine])).toBe(200);
    await home(page);
    const mine = page.locator("#dayMine");
    await expect(mine.locator(`tr[data-id="${fine.id}"]:not(.mine-left)`)).toHaveCount(1); // in Next
    const left = mine.locator(`tr.mine-left[data-id="${wide.id}"]`);
    await expect(left.locator("td.mine-why")).toHaveText("Its stop is further from the entry than your widest stop.");
    await expect(mine.locator("tr.sec").last()).toContainText("Left out");
    // the bodyguard does not propose it, so it cannot be taken
    const no = await page.evaluate((id) => fetch("/api/live/choices", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ id, choice: "take", reason: "Other" }) }).then((r) => r.status), wide.id);
    expect(no).toBe(409);
    for (const w of [1440, 1024, 390]) {
      await page.setViewportSize({ width: w, height: 900 });
      await left.scrollIntoViewIfNeeded();
      // the reason in words is on screen at every width: its own cell, or under the market on a phone
      const reason = w < 768 ? left.locator("xpath=following-sibling::tr[1]").locator("td > span") : left.locator("td.mine-why");
      await expect(reason).toBeVisible();
      await expect(reason).toHaveText("Its stop is further from the entry than your widest stop.");
      const why = await reason.boundingBox(), wrap = await page.locator("#dayAcct .tbl-wrap").boundingBox();
      expect(why.x).toBeGreaterThanOrEqual(0);
      expect(why.x + why.width).toBeLessThanOrEqual(w + 0.5);
      expect(why.y + why.height).toBeLessThanOrEqual(wrap.y + wrap.height + 0.5);
      if (process.env.SHOTS_DIR) await page.locator("#dayAcct").screenshot({ path: `${process.env.SHOTS_DIR}/live-left-${w}.png` }); // to be read and judged
    }
  });

  test("a proposal he skipped shows under Left out with his own reason, as his skip and never the rules'", async ({ page }) => {
    await home(page); await seed(page);
    expect(await setAcct(page, { account: { startAt: new Date(AT - 86400000).toISOString().slice(0, 10) } })).toBe(200);
    const st = await page.evaluate(() => fetch("/api/settings", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ guard: { maxStopPct: 3 } }) }).then((r) => r.status));
    expect(st).toBe(200);
    const plan = (stop) => ({ level: 0.0952, entry: 0.0955, stop, target: 0.097, expected: true });
    const wide = live({ id: "live|ALGO|w|8|1", side: 1, kz: "London", setup: "London: Asia high or low break (forming)", orderAt: OPEN_AT + 600000, touchAt: OPEN_AT + 600000, entry: null, stop: null, target: null, plan: plan(0.09), live: { state: "forming", since: OPEN_AT + 600000 } });
    const fine = live({ id: "live|ALGO|f|9|1", side: 1, kz: "London", setup: "London: Asia high or low break (forming)", orderAt: OPEN_AT + 700000, touchAt: OPEN_AT + 700000, entry: null, stop: null, target: null, plan: plan(0.0945), live: { state: "forming", since: OPEN_AT + 700000 } });
    const imp = (trades) => page.evaluate((b) => fetch("/api/backtest/trades/import", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(b) }).then((r) => r.status), { trades, source: "live" });
    expect(await imp([wide, fine])).toBe(200);
    await home(page);
    const mine = page.locator("#dayMine");
    await expect(mine.locator(`tr[data-id="${fine.id}"]:not(.mine-left)`)).toHaveCount(1); // proposed, in Next
    const said = await page.evaluate((id) => fetch("/api/live/choices", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ id, choice: "skip", reason: "News ahead", note: "CPI at 14:30; stay out" }) }).then((r) => r.status), fine.id);
    expect(said).toBe(200);
    await home(page);
    // out of Next, under Left out with his reason and his note, marked as his skip. The rules' own row keeps its reason
    await expect(mine.locator(`tr[data-id="${fine.id}"]:not(.mine-left)`)).toHaveCount(0);
    const skipped = mine.locator(`tr.mine-left[data-id="${fine.id}"]`);
    await expect(skipped).toHaveAttribute("data-by", "skip");
    await expect(skipped.locator("td.mine-why")).toHaveText("Your skip: News ahead. CPI at 14:30. Stay out");
    const ruled = mine.locator(`tr.mine-left[data-id="${wide.id}"]`);
    await expect(ruled).toHaveAttribute("data-by", "rules");
    await expect(ruled.locator("td.mine-why")).toHaveText("Its stop is further from the entry than your widest stop.");
    await expect(mine.locator("tr.sec").last()).toContainText("Left out");
    await expect(mine.locator("tr.sec").last().locator(".sec-note")).toHaveText("Some by your rules, the others skipped by you");
    expect(await page.locator("#dayAcct").evaluate((el) => el.textContent.includes(";"))).toBe(false);
    for (const w of [1440, 1024, 390]) {
      await page.setViewportSize({ width: w, height: 900 });
      await skipped.scrollIntoViewIfNeeded();
      const reason = w < 768 ? skipped.locator("xpath=following-sibling::tr[1]").locator("td > span") : skipped.locator("td.mine-why");
      await expect(reason).toBeVisible();
      await expect(reason).toHaveText("Your skip: News ahead. CPI at 14:30. Stay out");
      const why = await reason.boundingBox(), wrap = await page.locator("#dayAcct .tbl-wrap").boundingBox();
      expect(why.x).toBeGreaterThanOrEqual(0);
      expect(why.x + why.width).toBeLessThanOrEqual(w + 0.5);
      expect(why.y + why.height).toBeLessThanOrEqual(wrap.y + wrap.height + 0.5);
      if (process.env.SHOTS_DIR) await page.locator("#dayAcct").screenshot({ path: `${process.env.SHOTS_DIR}/live-skip-${w}.png` }); // to be read and judged
      // the section's note sits inside the table and clear of the section's name
      const sec = mine.locator("tr.sec").last(), nm = await sec.locator(".sec-name").boundingBox(), nt = await sec.locator(".sec-note").boundingBox();
      expect(nt.x + nt.width).toBeLessThanOrEqual(w + 0.5);
      expect(nt.y >= nm.y + nm.height - 0.5 || nt.x >= nm.x + nm.width + 7.5).toBe(true);
    }
  });

  for (const w of [1440, 1024, 390]) test(`the choices cell and dialog fit at ${w}px`, async ({ page }) => {
    await page.setViewportSize({ width: w, height: 900 });
    await home(page); await seed(page); await home(page);
    const cell = page.locator("#dayAcct .acct-choices");
    await expect(cell.locator(".big")).toHaveText("No choice yet");
    const inside = (sel, box) => page.evaluate(([s, b]) => { const o = document.querySelector(b).getBoundingClientRect(); return [...document.querySelectorAll(s)].filter((e) => e.offsetParent).every((e) => { const r = e.getBoundingClientRect(); return r.left >= o.left - 0.5 && r.right <= o.right + 0.5; }); }, [sel, box]);
    expect(await inside("#dayAcct .acct-choices *", "#dayAcct .acct-choices")).toBe(true);
    if (process.env.SHOTS_DIR) await page.screenshot({ path: `${process.env.SHOTS_DIR}/live-${w}.png` });
    await cell.locator("#dayChoicesBtn").click();
    await page.locator(`#dayChoices [data-choose="${SEED.forming.id}"]`).click();
    await page.locator('#dayChoices [data-choice="skip"]').click(); // the longer list of reasons
    await page.locator('#dayChoices [data-reason="Already in a trade"]').click();
    await expect(page.locator("#dayChoicesSave")).toBeVisible();
    expect(await inside("#dayChoices button, #dayChoices input, #dayChoices dd", "#dayChoices")).toBe(true);
    if (process.env.SHOTS_DIR) await page.screenshot({ path: `${process.env.SHOTS_DIR}/choices-${w}.png` }); // to be read and judged
  });
});
