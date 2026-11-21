// The Backtest's and Live's trades on the shared trade page (web/reviews-view.js): the list in pages, its filters, a
// trade on the chart with what the system saw, and Live's forming trades with their alerts.
const { test, expect, ASOF, SYS } = require("./fixtures");
const { goReviews, AT, setup, trades } = require("./reviews-helpers");
const path = require("path");

test.use({ serverEnv: { NEXUS_CLAUDE_CMD: path.join(__dirname, "fake-claude.py") } });

test.describe("Reviews", () => {
  test("Backtest: a trade opens on the chart at its close with its position, what the system saw, and goes to review by its button", async ({ page, app }) => {
    // the system's trades go to review with Add to review (no Take, no Not my setup); the review waits for Go
    const at = AT - 8 * 3600000, mk = (k, side) => ({ id: `found|ALGO|${at + k * 900000}|${side}`, coin: "ALGO", tf: "15m", side, kz: "London", setup: `London: Asia high reversal, ${k ? "sell" : "buy"}, 5m entry, stop past the sweep, 1.5R`, orderAt: at + k * 900000, touchAt: at + k * 900000 - 600000, entry: 0.0968, stop: side === 1 ? 0.0958 : 0.0978, target: side === 1 ? 0.0983 : 0.0953, facts: [{ t: at + k * 900000 - 600000, text: "Price touched the Asia high (0.0975)" }, { t: at + k * 900000, text: "5m change of character down closed" }], result: k ? { exit: "stop", R: -1, at: at + k * 900000 + 3600000 } : { exit: "target", R: 1.5, at: at + 3600000 } });
    await page.goto(`${SYS}/review?asof=${ASOF}`); await expect(page.locator("h1")).toBeVisible(); // any page: the trades go in through the API
    await page.evaluate((list) => fetch("/api/backtest/trades/import", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ trades: list, source: "backtest" }) }), [mk(0, 1), mk(1, -1)]);
    const before = (await trades(page)).length;
    await page.goto(`${SYS}/backtest?asof=${ASOF}`);
    await expect(page.locator("#reviewItems button[data-backtest-id]")).toHaveCount(2);
    await expect(page.locator("#reviewBacktestRow")).toBeHidden();
    await expect(page.locator("#reviewStateRow")).toBeHidden();
    await expect(page.locator("#reviewCount")).toHaveText("2 trades");
    await expect(page.locator("#reviewCountSum")).toHaveText("50% won · +0.25R a trade · +1R");
    await expect(page.locator("#reviewItems .res.win")).toHaveText(["+1.5R"]);
    await expect(page.locator("#reviewItems .res.loss")).toHaveText(["-1.0R"]);
    await page.locator("#reviewItems button[data-backtest-id]", { hasText: "-1.0R" }).click();
    await page.waitForFunction(() => ChartView.review && String(ChartView.review.t.id).startsWith("found|") && ChartView.chart.state.ready);
    await expect(page.locator("#reviewDetail")).toContainText("What happened");
    await expect(page.locator("#reviewDetail .review-outcome .review-res")).toHaveText(/Stop hit, -1\.0R/);
    await expect(page.locator("#reviewDetail")).toContainText("Price touched the Asia high");
    await expect(page.locator("#reviewTalkOpen")).toHaveCount(0);
    await expect(page.locator("#reviewBacktestNot")).toHaveCount(0);
    expect(await page.evaluate(() => ChartView.tools.list.filter((d) => d.id === "trade-position").length)).toBe(1);
    // a closed trade opens at its entry (only a trade still open opens at the present)
    expect(await page.evaluate(() => ChartView.chart.moment())).toBe(at + 900000);
    const look = (sel) => page.locator(sel).first().evaluate((el) => { const c = getComputedStyle(el); return [c.height, c.fontSize, c.borderRadius, c.fontWeight]; });
    expect(await look("#reviewBacktestTake")).toEqual(await page.evaluate(() => { const b = document.createElement("button"); b.className = "btn sm"; document.querySelector("#reviewDetail .review-id").appendChild(b); const c = getComputedStyle(b), r = [c.height, c.fontSize, c.borderRadius, c.fontWeight]; b.remove(); return r; }));
    await page.locator("#reviewBacktestTake").click(); // added, the trade stays; its review one click away
    await page.locator("#reviewBacktestOpen").click();
    await expect(page).toHaveURL(/\/trade\/mine/);
    await expect(page.locator("#railReviews")).toHaveAttribute("aria-current", "page");
    const all = await trades(page);
    expect(all.length).toBe(before + 1);
    const mine = all.find((t) => t.name && t.name.startsWith("London: Asia high reversal"));
    expect(mine && [mine.source, mine.entry, mine.side]).toEqual(["mine", 0.0968, -1]);
    // the trader, 2026-10-19: "the trades that come from the system come by themselves: I should not press Go, the position is
    // locked": its review is read and locked by itself, no Go
    await expect.poll(async () => { const t = (await trades(page)).find((x) => x.id === mine.id); return [t.ready, t.locked]; }, { timeout: 20000 }).toEqual([true, true]);
    await expect(page.locator("#reviewGo")).toHaveCount(0);
  });

  test("Backtest holds thousands: the list in pages of 100, the setup filter and the others in the shared look, its numbers short", async ({ page, app }) => {
    // the program puts thousands in the Backtest; the program's trades only, each list with its own filters
    const at = AT - 8 * 3600000, mk = (k, setup) => ({ id: `found|ALGO|${at - k * 60000}|1|se${setup}`, coin: "ALGO", tf: "5m", side: 1, kz: "NYAM", setup: `Setup ${setup}`, orderAt: at - k * 60000, touchAt: at - k * 60000 - 600000, entry: 0.0968, stop: 0.0958, target: 0.0983, facts: [{ t: at - k * 60000, text: "Price reached the low (0.096)" }], result: { exit: "target", R: 1.5, at: at - k * 60000 + 3600000 } });
    const list = Array.from({ length: 450 }, (_, k) => mk(k, k % 3 ? "A" : "B"));
    await page.goto(`${SYS}/review?asof=${ASOF}`); await expect(page.locator("h1")).toBeVisible(); // any page: the trades go in through the API
    const post = (body) => page.evaluate((b) => fetch("/api/backtest/trades/import", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(b) }).then((r) => r.status), body);
    expect(await post({ trades: list, source: "backtest" })).toBe(200);
    await page.goto(`${SYS}/backtest?asof=${ASOF}`);
    await expect(page.locator("#reviewCount")).toHaveText("450 trades");
    await expect(page.locator("#reviewItems button[data-backtest-id]")).toHaveCount(100);
    await expect(page.locator(".review-pager span")).toHaveText("Page 1 of 5");
    await expect(page.locator('.review-pager [data-page="-1"]')).toBeDisabled();
    await page.locator('.review-pager [data-page="1"]').click();
    await expect(page.locator(".review-pager span")).toHaveText("Page 2 of 5");
    await expect(page.locator("#reviewItems button[data-backtest-id]")).toHaveCount(100);
    await page.locator(".review-more summary").click();
    await page.selectOption("#reviewSetup", "Setup B");
    await expect(page.locator("#reviewCount")).toHaveText("150 trades");
    await expect(page.locator(".review-pager span")).toHaveText("Page 1 of 2"); // a filter starts at the first page
    await expect(page.locator("#reviewFiltersOn")).toHaveText("1");
    const look = (sel) => page.locator(sel).first().evaluate((el) => { const c = getComputedStyle(el); return [c.height, c.fontSize, c.borderRadius, c.fontFamily, c.borderTopColor]; });
    expect(await look("#reviewSetup")).toEqual(await look("#reviewKz"));
    await page.selectOption("#reviewSetup", "");
    expect(await look('.review-pager [data-page="1"]')).toEqual(await page.evaluate(() => { const b = document.createElement("button"); b.className = "btn sm"; document.getElementById("reviewItems").appendChild(b); const c = getComputedStyle(b), r = [c.height, c.fontSize, c.borderRadius, c.fontFamily, c.borderTopColor]; b.remove(); return r; }));
    await page.selectOption("#reviewCoin", "ALGO");
    await page.selectOption("#reviewSide", "-1");
    await expect(page.locator("#reviewCount")).toHaveText("0 trades");
    await page.selectOption("#reviewSide", "1");
    await page.selectOption("#reviewResult", "lost");
    await expect(page.locator("#reviewCount")).toHaveText("0 of 450 trades");
    await page.selectOption("#reviewResult", "");
    await expect(page.locator("#reviewCountSum")).toHaveText("100% won · +1.50R a trade · +675R");
    for (const id of ["#reviewResult", "#reviewCoin", "#reviewSide", "#reviewDays"]) expect(await look(id)).toEqual(await look("#reviewKz"));
    expect((await look("#reviewWhen")).slice(0, 3)).toEqual((await look("#reviewSearch")).slice(0, 3)); // the date menu is the search box's twin
    // a window outside the killzones and a trade closed after 36 hours, as the list and the page say them
    expect(await post({ trades: [{ ...mk(1000, "D"), id: "found|ALGO|7|1|e2s1", kz: "Out2", result: { exit: "time", R: 0.42, at: at + 36 * 3600000 } }], source: "backtest" })).toBe(200);
    await page.goto(`${SYS}/backtest?asof=${ASOF}`);
    await page.locator(".review-more summary").click();
    await page.selectOption("#reviewKz", "none");
    await page.keyboard.press("Escape"); // the panel closes, the list is free to click
    await expect(page.locator("#reviewCount")).toHaveText("1 trade");
    await expect(page.locator("#reviewItems .review-src")).toHaveCount(0); // the window's name left the row (the trader: "I don't need the blue text")
    await expect(page.locator("#reviewItems .res.win")).toHaveText(["+0.4R"]);
    await page.locator("#reviewItems button[data-backtest-id]").first().click();
    await expect(page.locator("#reviewDetail .review-sub")).toContainText("Between New York AM and PM"); // it is on the trade's page
    await expect(page.locator("#reviewDetail .review-outcome .review-res")).toHaveText("Closed after 36 hours, +0.4R");
    // the trader's own reviews have none of these filters
    await goReviews(page);
    for (const id of ["#reviewSetup", "#reviewResult", "#reviewYear", "#reviewCoin", "#reviewSide", "#reviewDays", "#reviewCountSum"]) await expect(page.locator(id)).toBeHidden();
  });

  test("the pager stays on top of the list: no day row scrolls over it", async ({ page }) => {
    // 2026-11-12, the trader: "make sure Page 1 of 60 is top layered ... other content overflow over it": the sticky day rows
    // (one a day) painted over the pager as they scrolled past it, the pager had no layer of its own
    const at = AT - 8 * 3600000, mk = (k) => ({ id: `book|A|ALGO|${at - k * 86400000}`, coin: "ALGO", tf: "15m", side: 1, kz: "London", setup: "Setup A", orderAt: at - k * 86400000, touchAt: at - k * 86400000 - 600000, entry: 0.0968, stop: 0.0958, target: 0.0978, facts: [], result: { exit: "target", R: 1, at: at - k * 86400000 + 3600000 } });
    await page.goto(`${SYS}/review?asof=${ASOF}`); await expect(page.locator("h1")).toBeVisible();
    expect(await page.evaluate((b) => fetch("/api/backtest/trades/import", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(b) }).then((r) => r.status), { trades: Array.from({ length: 150 }, (_, k) => mk(k)), source: "backtest" })).toBe(200);
    await page.goto(`${SYS}/backtest?asof=${ASOF}`);
    await expect(page.locator(".review-pager span")).toHaveText("Page 1 of 2");
    await expect(page.locator("#reviewItems .review-day-row")).not.toHaveCount(0);
    // every scroll step: whatever sits at the pager's words and buttons is the pager
    const covered = await page.evaluate(async () => {
      const list = document.querySelector("#reviewItems"), scroller = (() => { for (let el = list; el; el = el.parentElement) { const o = getComputedStyle(el).overflowY; if ((o === "auto" || o === "scroll") && el.scrollHeight > el.clientHeight) return el; } return document.scrollingElement; })();
      let bad = 0;
      for (let y = 0; y <= scroller.scrollHeight; y += 23) {
        scroller.scrollTop = y; await new Promise((r) => requestAnimationFrame(r));
        for (const el of document.querySelectorAll(".review-pager span, .review-pager .btn")) { const b = el.getBoundingClientRect(), hit = document.elementFromPoint(b.left + b.width / 2, b.top + b.height / 2); if (hit && !hit.closest(".review-pager")) bad++; }
      }
      return bad;
    });
    expect(covered).toBe(0);
  });

  test("a Backtest trade's chart shows only the indicators its rules used, fixed, and the trader's own come back after", async ({ page }) => {
    // 2026-11-12, the trader: "the chart only shows what indicator it actually used ... hide the triggers so i won't be able to
    // add or remove ... only apply the indicators used in that specific trade"
    const at = AT - 8 * 3600000, mk = (id, k, extra) => ({ id: `${id}|ALGO|${at - k * 60000}`, coin: "ALGO", tf: "15m", side: 1, kz: "London", setup: `A setup of ${id}`, orderAt: at - k * 60000, touchAt: at - k * 60000 - 600000, entry: 0.0968, stop: 0.0958, target: 0.0978, facts: [], result: { exit: k === 1 ? "target" : "stop", R: k === 1 ? 1 : -1, at: at - k * 60000 + 3600000 }, ...extra });
    await page.goto(`${SYS}/review?asof=${ASOF}`); await expect(page.locator("h1")).toBeVisible();
    const list = [mk("book|A", 1, { uses: ["sessions", "breaks"] }), mk("found|plain", 2)];
    expect(await page.evaluate((b) => fetch("/api/backtest/trades/import", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(b) }).then((r) => r.status), { trades: list, source: "backtest" })).toBe(200);
    await page.goto(`${SYS}/backtest?asof=${ASOF}`);
    await page.locator("#reviewItems button[data-backtest-id]", { hasText: "+1.0R" }).click();
    await page.waitForFunction(() => typeof ChartView !== "undefined" && ChartView.chart && ChartView.chart.state.ready === "ALGO|15m");
    const shown = () => page.evaluate(() => { const s = ChartView.chart.shown(); return { sessions: s.sessions, breaks: s.breaks, swings: s.swings, fvg: s.fvg, table: s.table, rsi: s.rsi, volume: s.volume }; });
    // the trader, 2026-11-12: "nexus table should be drawn when using market structure": CHoCH / BOS brings the table
    expect(await shown()).toEqual({ sessions: true, breaks: true, swings: false, fvg: false, table: true, rsi: false, volume: false });
    await expect(page.locator("#cvLegend .lg-fixed")).toHaveText("This trade's indicators: Sessions, CHoCH / BOS, Market direction table");
    await expect(page.locator("#cvTable")).not.toBeEmpty();
    await expect(page.locator("#cvLegend button[data-lg-act]")).toHaveCount(0); // no eye, settings or remove
    await expect(page.locator("#cvLayersBtn")).toBeHidden();
    await page.locator("#cvWrap").click({ button: "right", position: { x: 200, y: 200 } });
    await expect(page.locator("#cvCtx")).toBeVisible();
    await expect(page.locator('#cvCtx [data-ctx="indicators"]')).toHaveCount(0); // no "Hide all indicators"
    await page.keyboard.press("Escape");
    // a trade that names no indicators shows the trader's own, with their buttons
    await page.locator("#reviewItems button[data-backtest-id]", { hasText: "-1.0R" }).click();
    await expect(page.locator("#cvLegend .lg-fixed")).toHaveCount(0);
    await expect(page.locator('#cvLegend .lg-row[data-lg="nexus"] button[data-lg-act]')).toHaveCount(3); // eye, settings, remove (they show on hover)
    expect((await shown()).swings).toBe(true);
    // leaving a fixed trade for the Chart tab gives the trader's own indicators back
    await page.locator("#reviewItems button[data-backtest-id]", { hasText: "+1.0R" }).click();
    await expect(page.locator("#cvLegend .lg-fixed")).toBeVisible();
    await page.locator('nav a[href="/chart"]').first().click();
    await expect.poll(() => page.evaluate(() => ChartView.chart.fixedLayers())).toBe(null);
    expect(await page.evaluate(() => document.body.classList.contains("review-fixed-ind"))).toBe(false);
    expect((await shown()).swings).toBe(true);
  });

  test("Backtest filters by the style label of a trade, worked out from how long it was held, with no switch in the top bar", async ({ page }) => {
    // the trader, 2026-11-17: the styles as names only. Scalping under 60 minutes, Day trading the same day or under 24
    // hours, Swing trading longer. A style an import names is dropped: only the holding time decides
    const at = AT - 8 * 24 * 3600000, M = 60000;
    const mk = (k, heldMin, style) => ({ id: `book|${k}|ALGO|${at - k * M}`, coin: "ALGO", tf: "15m", side: 1, kz: "London", setup: `Setup ${k}`, orderAt: at - k * M, touchAt: at - k * M - 600000, entry: 0.0968, stop: 0.0958, target: 0.0978, facts: [], result: { exit: "target", R: 1, at: at - k * M + heldMin * M }, ...(style ? { style } : {}) });
    await page.goto(`${SYS}/review?asof=${ASOF}`); await expect(page.locator("h1")).toBeVisible();
    const list = [mk(1, 20), mk(2, 59, "position"), mk(3, 60), mk(4, 300, "scalp"), mk(5, 3 * 24 * 60, "made up")];
    expect(await page.evaluate((b) => fetch("/api/backtest/trades/import", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(b) }).then((r) => r.status), { trades: list, source: "backtest" })).toBe(200);
    await page.goto(`${SYS}/backtest?asof=${ASOF}`);
    await expect(page.locator("#reviewCount")).toHaveText("5 trades"); // every trade until a style is picked
    await expect(page.locator("#styleSeg, #styleSelect, .style-switch, #reviewStyleBar")).toHaveCount(0); // no mode of the desk
    await expect(page.locator("#reviewStyle option")).toHaveText(["Any style", "Scalping", "Day trading", "Swing trading"]);
    const look = (sel) => page.locator(sel).evaluate((el) => { const c = getComputedStyle(el); return [c.fontSize, c.borderRadius, c.fontFamily, c.color, c.height]; });
    await page.locator("#reviewsTab .review-more summary").click();
    expect(await look("#reviewStyle")).toEqual(await look("#reviewKz")); // the shared menu
    for (const [k, n] of [["scalp", "2 trades"], ["day", "2 trades"], ["swing", "1 trade"]]) { await page.selectOption("#reviewStyle", k); await expect(page.locator("#reviewCount")).toHaveText(n); }
    await page.keyboard.press("Escape"); // the filters' menu closes
    // the trade's page says its label beside its result
    await page.locator("#reviewItems button[data-backtest-id]").first().click();
    await expect(page.locator("#reviewStyleOf")).toHaveText(", Swing trading");
    await page.locator("#reviewsTab .review-more summary").click();
    await page.selectOption("#reviewStyle", "");
    await expect(page.locator("#reviewCount")).toHaveText("5 trades");
    await goReviews(page);
    await expect(page.locator("#reviewStyle")).toBeHidden(); // the trader's own reviews have no style filter
  });

  test("a dozen trades forming in one check speak in one toast with one sound; the bell mutes", async ({ page }) => {
    // the trader: "dozens of setups occur, the beeping is annoying". "to have 30 notifications in a minute, there
    // has to be some kind of filtering": one toast and one sound a check. The account has no limit of the trader's own, so
    // every forming trade with its position is one of its trades
    const at = AT - 2 * 3600000;
    await page.goto(`${SYS}/review?asof=${ASOF}`); await expect(page.locator("h1")).toBeVisible();
    const post = (body) => page.evaluate((b) => fetch("/api/backtest/trades/import", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(b) }).then((r) => r.status), body);
    expect(await page.evaluate(() => fetch("/api/settings", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ riskPct: 0.5 }) }).then((r) => r.status))).toBe(200);
    const coins = ["BTC", "ETH", "SOL", "XRP", "DOGE", "LTC", "ADA", "ALGO", "BNB", "DOT", "LINK", "ATOM"];
    const mk = (c, k) => ({ id: `live|${c}|forming|${k}|1|London: Asia low break`, coin: c, tf: "5m", side: 1, kz: "London", setup: "London: Asia low break (forming)", orderAt: at + k, touchAt: at + k, entry: null, stop: null, target: null, facts: [], plan: { level: 1, need5: 1.01, entry: 1.01, stop: 0.99, target: 1.04, expected: true, key: "L1" }, live: { state: "forming", since: at + k } });
    await page.evaluate(() => NexusAlerts.pollLive()); // the first check is what was there already
    const before = await page.evaluate(() => NexusAlerts.sounded);
    expect(await post({ trades: coins.map((c, k) => mk(c, k)), source: "live" })).toBe(200);
    await page.evaluate(() => NexusAlerts.pollLive());
    const said = await page.evaluate(() => NexusAlerts.inbox.filter((x) => /: setting up$/.test(x.text)).map((x) => x.text));
    expect(said.length, "every forming trade is one of the account's: no day limit and no cap picks among them").toBe(12);
    expect(await page.evaluate(() => NexusAlerts.sounded)).toBe(before + 1);
    await expect(page.locator("#toast")).toHaveText(/^12 trades to take: /);
    // the next check: only the new forming trade speaks, inside the 30 seconds of quiet, so without a sound
    expect(await post({ trades: [...coins.map((c, k) => mk(c, k)), mk("JUP", 20)], source: "live" })).toBe(200);
    await page.evaluate(() => NexusAlerts.pollLive());
    expect(await page.evaluate(() => NexusAlerts.inbox.filter((x) => /JUP/.test(x.text)).length)).toBe(1);
    expect(await page.evaluate(() => NexusAlerts.sounded)).toBe(before + 1);
    // the bell's mute is the Settings' Sounds switch, saved
    await page.locator("#alertsBtn").click();
    await expect(page.locator("#inboxMute")).toHaveAttribute("aria-pressed", "false");
    await page.locator("#inboxMute").click();
    await expect(page.locator("#inboxMute")).toHaveAttribute("aria-pressed", "true");
    await expect.poll(() => page.evaluate(() => fetch("/api/settings").then((r) => r.json()).then((j) => j.settings.sounds))).toBe(false);
    await page.locator("#inboxMute").click();
    await expect.poll(() => page.evaluate(() => fetch("/api/settings").then((r) => r.json()).then((j) => j.settings.sounds))).toBe(true);
  });

  test("Live: a forming trade without a position waits for its turn, one waiting for entry has its position, only a trade to take alerts, once, with a link to it", async ({ page, app }) => {
    // the detector's steps; the page polls the live trades and says a new step out loud, in the notification centre too
    const at = AT - 2 * 3600000;
    await page.goto(`${SYS}/review?asof=${ASOF}`); await expect(page.locator("h1")).toBeVisible(); // any page: the trades go in through the API
    const post = (body) => page.evaluate((b) => fetch("/api/backtest/trades/import", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(b) }).then((r) => r.status), body);
    const forming = { id: "live|ALGO|f|1|-1", coin: "ALGO", tf: "5m", side: -1, kz: "London", setup: "London: Asia high reversal (forming)", orderAt: at, touchAt: at, entry: null, stop: null, target: null, facts: [{ t: at, text: "Price reached the high (0.0975) of Asia: 1 variant of this setup wait for the 5m or 15m turn" }], live: { state: "forming", since: at } };
    expect(await post({ trades: [forming], source: "live" })).toBe(200);
    await page.evaluate(() => NexusAlerts.pollLive()); // what is there when the page opens is not news
    await page.goto(`${SYS}/live/trade/${encodeURIComponent(forming.id)}?asof=${ASOF}`);
    await expect(page.locator("#railLive")).toHaveAttribute("aria-current", "page");
    await expect(page.locator(`#reviewItems button[data-backtest-id="${forming.id}"]`)).toHaveAttribute("aria-current", "true");
    await expect(page.locator("#reviewDetail .review-ticket-h")).toHaveText("Waiting for a 15m swing point to close past"); // the ticket
    await expect(page.locator("#reviewDetail .review-ticket")).toContainText("No position yet.");
    await expect(page.locator("#reviewBacktestTake")).toHaveCount(0); // nothing to review before the confirmation
    await page.evaluate(() => NexusAlerts.pollLive());
    // the detector's next run: the confirmation closed, the order stands; the poll says it once and the notification links to it
    const entry = { ...forming, id: "live|ALGO|e|2|-1", setup: "London: Asia high reversal, sell, 5m entry, stop past the sweep, 1.5R", orderAt: at + 600000, entry: 0.0968, stop: 0.0978, target: 0.0953, live: { state: "entry", since: at + 600000 } };
    expect(await post({ trades: [entry], source: "live" })).toBe(200);
    await page.evaluate(() => NexusAlerts.pollLive());
    await page.evaluate(() => NexusAlerts.pollLive());
    // the trader: only a trade forming alerts; its entry, fill, win or loss close quietly
    expect(await page.evaluate(() => NexusAlerts.inbox.filter((x) => /waiting for entry|in trade|won|lost/.test(x.text)).length)).toBe(0);
    const other = { ...forming, id: "live|ALGO|f2|3|1", side: 1, setup: "London: Asia low break (forming)", orderAt: at + 900000, touchAt: at + 900000, plan: { level: 0.0962, need5: 0.0965, entry: 0.0965, stop: 0.0955, target: 0.098, expected: true, key: "L1" }, live: { state: "forming", since: at + 900000 } }; // a trade to take: it forms with its position
    expect(await post({ trades: [forming, entry, other], source: "live" })).toBe(200);
    await page.evaluate(() => NexusAlerts.pollLive());
    await expect(page.getByText(/ALGO long: setting up: (When a (5m|15m) candle closes (above|below) [0-9.]+. )?London: Asia low break/).locator("visible=true").first()).toBeVisible();
    await page.evaluate(() => NexusAlerts.pollLive()); // once
    expect(await page.evaluate(() => NexusAlerts.inbox.filter((x) => x.text === "ALGO long: setting up").map((x) => x.href))).toEqual(["/live/trade/" + encodeURIComponent(other.id)]);
    await page.goto(`${SYS}/live/trade/${encodeURIComponent(entry.id)}?asof=${ASOF}`);
    await expect(page.locator("#reviewDetail .review-ticket-h")).toHaveText("Limit sell at 0.09680");
    await expect(page.locator("#reviewBacktestTake")).toBeVisible();
  });
});
