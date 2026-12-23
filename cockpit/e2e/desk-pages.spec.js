// The desk of Live (home), Forward, Backtest, Reviews, Chart, Statistics, Settings and How it works. Every page, every
// link and every address. This file: Statistics, Accounts, Improve, Help and Settings.
const { test, expect, ASOF, SYS } = require("./fixtures");
const { AT, FAM, live, BACK, SEED, seed, shownFirst, home, path, current, IMPROVE_FULL, setAcct } = require("./desk-helpers");

test.describe("the desk", () => {
  test("Settings: every coin shows checked when none is picked, the setups list is gone, a save keeps what is checked", async ({ page }) => {
    await page.goto(`${SYS}/live?asof=${ASOF}`); // a system's part of Settings: opened from inside it (decision 57)
    await page.goto(`/settings?asof=${ASOF}`);
    const boxes = page.locator('#stCoins input[name="coin"]');
    await expect(boxes.first()).toBeVisible();
    const n = await boxes.count();
    expect(await page.locator('#stCoins input[name="coin"]:checked').count()).toBe(n);
    await expect(page.locator("#stSetups")).toHaveCount(0);
    await boxes.first().uncheck();
    await expect(page.locator("#stNote")).toHaveText("Saved.");
    const saved = await page.evaluate(() => fetch("/api/settings").then((r) => r.json()).then((j) => j.settings.coins.length));
    expect(saved).toBe(n - 1);
    await boxes.first().check();
    await expect.poll(() => page.evaluate(() => fetch("/api/settings").then((r) => r.json()).then((j) => j.settings.coins.length))).toBe(0); // all of them: every coin
    for (const b of await boxes.all()) await b.uncheck();
    await expect(page.locator("#stNote")).toHaveText("Pick one coin at least.");
  });

  test("Statistics reads the system first, then the forward test, and sets each family's forward record beside its backtest", async ({ page }) => {
    await home(page); await seed(page);
    await page.goto(`${SYS}/statistics?asof=${ASOF}`);
    await expect(page.locator('.rp-src [data-src="system"]')).toHaveAttribute("aria-pressed", "true"); // the system first
    await page.locator('.rp-src [data-src="forward"]').click();
    await expect(page.locator("#rpN")).toHaveText(/^1 trade/); // the twin is the same trade
    // the families of the running system are ranked from their four year records too: the seed's family is among them
    if (await page.locator(".rp-records [data-records-all]").count()) await page.locator(".rp-records [data-records-all]").click();
    await expect(page.locator(".rp-records")).toContainText(FAM);
    await expect(page.locator(".rp-tiles")).not.toContainText("The target is reached");
    await page.locator('.rp-src [data-src="backtest"]').click();
    await expect(page.locator("#rpN")).toHaveText(/^2 trades/);
    await page.locator('.rp-src [data-src="system"]').click();
    await expect(page.locator("#rpN")).toHaveText(/^3 trades/); // the two backtest trades and the forward one
  });

  test("How it works shows the loop as a ring of five steps with the criteria inside, one plain sentence a step; nothing overflows at 390 or 1440", async ({ page }) => {
    // the trader: "I want a diagram, make sure it's not buggy, the layout of making sure to understand how the system works"
    await home(page);
    await page.locator("#helpBtn").click();
    await expect(page.locator("#helpPage .help-cycle .hc-node")).toHaveCount(5);
    await expect(page.locator("#helpPage .help-cycle .hc-steps li")).toHaveCount(5);
    await expect(page.locator("#helpPage .help-cycle .hc-steps li").first()).toContainText("Simulator"); // the loop starts in the Simulator (2026-11-22)
    for (const w of [1440, 390]) {
      await page.setViewportSize({ width: w, height: 900 });
      const got = await page.evaluate(() => { const b = document.querySelector("#helpBody"), svg = document.querySelector("#helpPage .hc"), r = svg.getBoundingClientRect(); const out = [...svg.querySelectorAll(".hc-node, .hc-labels text, .hc-mid")].filter((n) => { const x = n.getBoundingClientRect(); return x.left < r.left - 1 || x.right > r.right + 1 || x.top < r.top - 1 || x.bottom > r.bottom + 1; }).length; const boxes = [...svg.querySelectorAll(".hc-node rect, .hc-labels text, .hc-mid text")].map((n) => n.getBoundingClientRect()); const overlap = boxes.some((a, i) => boxes.slice(i + 1).some((c) => a.left < c.right - 1 && c.left < a.right - 1 && a.top < c.bottom - 1 && c.top < a.bottom - 1)); return { over: b.scrollWidth > b.clientWidth + 1, cut: out, arrows: svg.querySelectorAll(".hc-arrows path").length, overlap }; });
      expect(got, `${w}px`).toEqual({ over: false, cut: 0, arrows: 5, overlap: false });
    }
    await page.setViewportSize({ width: 1440, height: 900 });
    await expect(page.locator("#helpPage .help-pages:not(.help-kz) li")).toHaveCount(11); // 4 on the rail, 7 a system's (Improve and Accounts too)
    await expect(page.locator("#helpPage .help-kz li")).toHaveCount(4); // Asia, London, NY AM, NY PM
    await expect.poll(() => page.evaluate(() => location.pathname)).toBe("/help"); // Help is a page
  });

  for (const w of [1440, 390]) test(`Statistics' skeleton is its layout at ${w}px: the tiles with their labels, where and as tall as they will be`, async ({ page }) => {
    // the trader: "make sure all skeletons apply to what the page layout has. In all pages, in all elements"
    await page.setViewportSize({ width: w, height: 900 });
    await home(page); await seed(page);
    let release; const held = new Promise((r) => (release = r));
    await page.route(/\/api\/(backtest\/trades|setups\/records|reviews\/trades)/, async (route) => { await held; await route.continue(); });
    await page.goto(`${SYS}/statistics?asof=${ASOF}`);
    await expect(page.locator(".rp-tiles[aria-busy] .rp-tile")).toHaveCount(7);
    await expect(page.locator(".rp-tiles[aria-busy] .rp-k")).toHaveText(["Total", "Won", "Average", "Profit factor", "Drawdown", "Losing run", "Quality"]);
    const box = () => page.evaluate(() => { const b = document.querySelector(".rp-tiles").getBoundingClientRect(), t = document.querySelector(".rp-tiles .rp-tile").getBoundingClientRect(); return [Math.round(b.top), Math.round(t.height)]; });
    const before = await box();
    release();
    await expect(page.locator(".rp-tiles[aria-busy]")).toHaveCount(0);
    const after = await box();
    expect(Math.abs(before[0] - after[0]), "the tiles' top").toBeLessThanOrEqual(2);
    expect(Math.abs(before[1] - after[1]), "a tile's height").toBeLessThanOrEqual(2);
  });

  test("Improve lists every setup's record by rank, with no state of its own; with no setup a clean empty state", async ({ page }) => {
    await page.goto(`${SYS}/improve?asof=${ASOF}`);
    await expect(page.locator("#improveBody .empty-state-title")).toHaveText("No setup runs yet");
    await expect(page.locator("#improveBody table")).toHaveCount(0);
    await page.route(/\/api\/setups\/records$/, (r) => r.fulfill({ json: IMPROVE_FULL }));
    await page.goto(`${SYS}/improve?asof=${ASOF}`);
    const rows = page.locator("#improveBody tbody tr");
    await expect(rows).toHaveCount(3);
    await expect(rows.first().locator("th")).toHaveText("London: Asia high reversal");
    await expect(rows.first().locator("td")).toHaveText(["412", "61%", "34", "35%"]);
    await expect(page.locator("#improveBody .pill")).toHaveCount(0); // the records only, no verdict on a setup
    await expect(page.locator("#improveBody button")).toHaveCount(0); // it reads, it never changes a setup
  });

  test("Help is a page: How it works in its parts, then every setup by rank, each with its record and its words at its own address; the page never scrolls, its two columns do", async ({ page }) => {
    // the trader: "i need an explanation of each family/setup ... help is becoming a page ... its diagram and its own
    // explanation sorted ... no infinite scrolling or broken layouts", then "the sidebar has to be fixed or sticky, scrolling is
    // flaky ... it need bottom margin"
    await page.setViewportSize({ width: 1440, height: 900 });
    // the setups and their records as the server gives them once a setup runs
    await page.route(/\/api\/setups\/records$/, (r) => r.fulfill({ json: IMPROVE_FULL }));
    await page.route(/\/api\/backtest\/setups$/, (r) => r.fulfill({ json: { setups: [{ key: "s1", name: "London: Asia high reversal", what: "London takes the Asia high and turns back. A short on the 5m close back under it." }] } }));
    await home(page); await seed(page);
    await page.locator("#helpBtn").click();
    await expect.poll(() => page.evaluate(() => location.pathname)).toBe("/help");
    await expect(page.locator('#helpNav [data-help-part="simulator"]')).toHaveAttribute("aria-current", "page"); // /help is the Simulator (the trader, 2026-11-22)
    const fams = await page.evaluate(() => fetch("/api/setups/records").then((r) => r.json()).then((j) => j.families.slice().sort((a, b) => a.rank - b.rank).map((f) => f.family)));
    expect(fams.length).toBeGreaterThan(0);
    await expect(page.locator("#helpList a")).toHaveCount(fams.length);
    await expect(page.locator("#helpList a .help-fam").first()).toHaveText(fams[0]); // best ranked first
    // a family: its own address, its numbers, its picture beside its steps, its variants
    await page.locator("#helpList a").first().click();
    await expect.poll(() => page.evaluate(() => location.pathname)).toMatch(/^\/help\/setup\/[a-z0-9-]+$/);
    await expect(page.locator("#helpSetup h2")).toHaveText(fams[0]);
    await expect(page.locator("#helpSetup .rp-tile")).toHaveCount(4);
    await expect(page.locator("#helpSetup")).toContainText("London takes the Asia high and turns back"); // its own words
    await expect(page.locator("#helpSetup svg")).toHaveCount(0); // no picture of an old rule format
    const addr = await page.evaluate(() => location.pathname);
    await page.reload();
    await expect(page.locator("#helpSetup h2")).toHaveText(fams[0]); // the address opens the same part
    // the filter: words narrow the list
    await page.locator("#helpQ").fill("zzzz no such setup");
    await expect(page.locator("#helpList a")).toHaveCount(0);
    await page.locator("#helpQ").fill("");
    await expect(page.locator("#helpList a")).toHaveCount(fams.length);
    // the layout: the page itself never scrolls; the contents and the part stand still, each scrolls on its own, a margin under both
    const g = await page.evaluate(() => { const n = document.getElementById("helpNav").getBoundingClientRect(), b = document.getElementById("helpBody").getBoundingClientRect(); return { doc: document.scrollingElement.scrollHeight - innerHeight, navTop: n.top, bodyTop: b.top, navGap: innerHeight - n.bottom, bodyGap: innerHeight - b.bottom }; });
    expect(g.doc).toBeLessThanOrEqual(0);
    expect(Math.abs(g.navTop - g.bodyTop)).toBeLessThan(1);
    expect(g.navGap).toBeGreaterThanOrEqual(16);
    expect(g.bodyGap).toBeGreaterThanOrEqual(16);
    await page.mouse.move(900, 600); await page.mouse.wheel(0, 900); await page.waitForTimeout(400);
    const after = await page.evaluate(() => ({ y: scrollY, nav: document.getElementById("helpNav").getBoundingClientRect().top }));
    expect(after).toEqual({ y: 0, nav: g.navTop }); // the contents column never moves
    expect(addr).toMatch(/^\/help\/setup\//);
  });

  test("How it works, What to do: who does what as a picture, five steps each a sentence and a real part of the page, no button in the text", async ({ page }) => {
    // the trader: "a second tab that describes exactly what I should do, and it has pictures on what buttons I should click".
    // "I expected diagrams or images, like real images. At least not a lot of text ... and not buttons overlapping over text"
    await home(page);
    await page.locator("#helpBtn").click();
    await page.locator('#helpNav [data-help-part="do"]').click();
    await expect(page.locator('[data-help-pane="do"]')).toBeVisible();
    await expect(page.locator('[data-help-pane="cycle"]')).toBeHidden();
    await expect(page.locator(".help-flow svg")).toBeVisible();
    await expect(page.locator(".help-flow .hc-node .hc-t")).toHaveText(["Live", "Forward", "Reviews", "Improve"]);
    for (const w of [1440, 390]) { // the picture of who does what: nothing cut, no box or word on another, at both widths
      await page.setViewportSize({ width: w, height: 900 });
      const got = await page.evaluate(() => { const b = document.querySelector("#helpBody"), svg = document.querySelector(".help-flow svg"), r = svg.getBoundingClientRect(); const cut = [...svg.querySelectorAll(".hc-node, .hc-labels text, .hf-lane text")].filter((n) => { const x = n.getBoundingClientRect(); return x.left < r.left - 1 || x.right > r.right + 1 || x.top < r.top - 1 || x.bottom > r.bottom + 1; }).length; const boxes = [...svg.querySelectorAll(".hc-node rect, .hc-labels text, .hf-lane text")].map((n) => n.getBoundingClientRect()); const overlap = boxes.some((a, i) => boxes.slice(i + 1).some((c) => a.left < c.right - 1 && c.left < a.right - 1 && a.top < c.bottom - 1 && c.top < a.bottom - 1)); return { over: b.scrollWidth > b.clientWidth + 1, cut, overlap }; });
      expect(got, `${w}px`).toEqual({ over: false, cut: 0, overlap: false });
    }
    await page.setViewportSize({ width: 1440, height: 900 });
    await expect(page.locator(".help-path > li h3")).toHaveText(["Play a day", "Talk it through", "Look at Live", "A trade closed", "Learn from a trade", "Read Improve"]);
    expect(await page.locator('[data-help-pane="do"] .btn').count(), "no button drawn inside the text").toBe(0);
    for (const p of await page.locator(".help-path > li p").all()) expect((await p.innerText()).split(/\s+/).length, "one short sentence a step").toBeLessThanOrEqual(22);
    // 2026-11-06: the trader wants no pictures in the repo, the steps are words beside the one drawn picture
    await expect(page.locator("#helpTab img")).toHaveCount(0);
    await expect(page.locator(".help-path")).toContainText("uses Claude");
    await page.locator('#helpNav [data-help-part="cycle"]').click();
    await expect(page.locator('[data-help-pane="cycle"]')).toBeVisible();
    await expect(page.locator('[data-help-pane="cycle"] .hc-steps')).not.toContainText("every night"); // nothing runs by itself
    await expect(page.locator(".help-cycle svg.hc-ring")).not.toContainText("every night");
  });

  test("Statistics' System view counts each day once: the backtest before the forward test's first day, the forward test from it", async ({ page }) => {
    // the backtest's four years reach the forward test's days, the same trades: never counted twice
    await home(page); await seed(page);
    // a backtest trade on the forward test's own days (the backtest rebuilt to today holds them)
    const late = { ...BACK[0], id: `found|ALGO|${AT - 3600000}|bt9`, orderAt: AT - 3600000, touchAt: AT - 3600000, result: { exit: "target", R: 1.5, at: AT - 1800000 } };
    expect(await page.evaluate((b) => fetch("/api/backtest/trades/import", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(b) }).then((r) => r.status), { trades: [...BACK, late], source: "backtest" })).toBe(200);
    const all = await page.evaluate(() => fetch("/api/statistics/trades").then((r) => r.json()).then((j) => j.trades));
    const fw = all.filter((t) => t.source === "forward"), from = Math.min(...fw.map((t) => t.entryTime));
    const want = fw.length + all.filter((t) => t.source === "backtest" && t.entryTime < from).length;
    expect(all.filter((t) => t.source === "backtest" && t.entryTime >= from).length).toBeGreaterThan(0); // the seed has such days
    await page.goto(`${SYS}/statistics?asof=${ASOF}`);
    await page.locator('.rp-src [data-src="system"]').click();
    await expect(page.locator(".rp-tiles-vs .rp-tile").first()).toContainText("Backtest");
    await expect(page.locator("#rpN")).toContainText(String(want));
    await expect(page.locator("#rpSays")).toContainText("the backtest until the forward test began, then the live forward test");
  });

  test("Statistics' System view sets the backtest beside the forward test in every tile, the families grouped", async ({ page }) => {
    // the trader: "you're not separating backtesting and forward testing efficiently for the system page"
    await home(page); await seed(page);
    await page.goto(`${SYS}/statistics?asof=${ASOF}`);
    await page.locator('.rp-src [data-src="system"]').click();
    await expect(page.locator(".rp-tiles-vs .rp-tile")).toHaveCount(7);
    await expect(page.locator(".rp-tiles-vs .rp-tile").first().locator(".rp-vs i")).toHaveText(["Backtest", "Forward"]);
    await expect(page.locator(".rp-records-t .rp-groups th.grp")).toHaveText(["Backtest", "Forward", /Difference/]);
    await page.locator('.rp-src [data-src="forward"]').click();
    await expect(page.locator(".rp-tiles-vs")).toHaveCount(0); // one source: one value a tile
  });

  test("Statistics filters by the style label of a trade (how long it was held), and Help says the scout, the bodyguard and the firm's three limits", async ({ page }) => {
    // the trader, 2026-11-17: the styles as names only, worked out from the holding time. No switch in the top bar
    await home(page); await seed(page);
    await page.goto(`${SYS}/statistics?asof=${ASOF}`);
    await page.locator('.rp-src [data-src="system"]').click();
    const all = await page.evaluate(() => fetch("/api/statistics/trades").then((r) => r.json()).then((j) => j.trades.map((t) => ({ source: t.source, entryTime: t.entryTime, style: NexusHoldingStyle.of(t.entryTime, t.exitAt) }))));
    const from = Math.min(...all.filter((t) => t.source === "forward").map((t) => t.entryTime));
    const counted = all.filter((t) => t.source === "forward" || !(t.entryTime >= from));
    expect(counted.length).toBeGreaterThan(0);
    await expect(page.locator("#rpStyle option")).toHaveText(["Any style", "Scalping", "Day trading", "Swing trading"]);
    await expect(page.locator("#rpN")).toContainText(String(counted.length));
    for (const k of ["scalp", "day", "swing"]) {
      const n = counted.filter((t) => t.style === k).length;
      await page.selectOption("#rpStyle", k);
      if (n) await expect(page.locator("#rpN")).toContainText(String(n)); else await expect(page.locator("#statisticsBody .empty-state-title")).toHaveText("No trade of this style");
      await expect(page.locator("#rpStyle")).toHaveValue(k); // the choice stays through the repaint
    }
    expect(counted.filter((t) => t.style).length).toBe(counted.length); // every counted trade has a label
    await page.selectOption("#rpStyle", "");
    await expect(page.locator("#rpN")).toContainText(String(counted.length));
    await expect(page.locator("#styleSeg, #styleSelect, .style-switch")).toHaveCount(0);
    // Help: the scout and the bodyguard, in words, with the three limits and no limit of the trader's own
    await page.goto(`/help/scout-and-bodyguard?asof=${ASOF}`);
    const pane = page.locator('#helpBody [data-help-pane="parts"]');
    await expect(pane.locator("h2")).toHaveText("Scout and bodyguard");
    await expect(pane.locator(".hc-steps li b")).toHaveText(["The scout.", "The bodyguard.", "The firm's limits.", "One way."]);
    await expect(pane).toContainText("passes at +10%");
    await expect(pane).toContainText("floor of -6%");
    await expect(pane).toContainText("loses 3% of the balance that day started with");
    await expect(pane.locator("svg")).toHaveCount(0);
    for (const gone of [/one trade at a time/i, /1% a day/i, /take, wait/i, /brake/i]) await expect(pane).not.toContainText(gone);
    await expect(page.locator('#helpNav [data-help-part="parts"]')).toHaveAttribute("aria-current", "page");
  });

  test("a setup family can be retired on its page and brought back; retired, it never alerts", async ({ page }) => {
    // the trader: "remove the losing setups from detection"
    await page.goto(`${SYS}/backtest/setups?asof=${ASOF}`);
    const first = page.locator('.rs-nav a[data-setup^="a|"]').first();
    test.skip(!(await first.count()), "no setup in this checkout's setups.json");
    const name = (await first.getAttribute("data-setup")).slice(2);
    await first.click();
    await expect(page.locator(".set-retire")).toContainText("Detected live");
    await page.locator("#setRetire").click();
    await expect(page.locator(".set-retire")).toContainText("Retired: no new trades, no alerts");
    await expect(page.locator("#setRetire")).toHaveAttribute("aria-pressed", "true");
    expect(await page.evaluate(() => fetch("/api/settings").then((r) => r.json()).then((j) => j.settings.retired))).toEqual([name]);
    await expect.poll(() => page.evaluate((n) => NexusAlerts.watched({ coin: "ALGO", setup: `${n} (forming)` }), name)).toBe(false);
    await page.locator("#setRetire").click();
    await expect(page.locator(".set-retire")).toContainText("Detected live");
    expect(await page.evaluate((n) => NexusAlerts.watched({ coin: "ALGO", setup: `${n} (forming)` }), name)).toBe(true);
  });

  test("the Accounts page: the running account's tiles and path, every account, a row folds open to its trades under their own header, from the rail", async ({ page }) => {
    await home(page); await seed(page);
    expect(await setAcct(page, { account: { startAt: new Date(AT - 3 * 86400000).toISOString().slice(0, 10) } })).toBe(200);
    // a trade counts in his account only once he confirms it (20 Dec 2026): the test confirms the trade in progress itself,
    // shown to him first as a proposal
    await shownFirst(page, Object.values(SEED), [SEED.open.id]);
    expect(await page.evaluate((id) => fetch("/api/live/choices", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ id, choice: "take", reason: "Other" }) }).then((r) => r.status), SEED.open.id)).toBe(200);
    await home(page);
    await page.locator("#railAccounts").click();
    await expect.poll(() => path(page)).toBe("/accounts");
    await expect(current(page)).toHaveText("Accounts");
    await expect(page.locator("#accountsBody h2")).toHaveText("Accounts");
    await expect(page.locator("#accountsBody .rp-tile .rp-k").first()).toHaveText(/^Account 1/i);
    await expect(page.locator("#acChart svg path")).toHaveCount(1);
    const row = page.locator("#accountsBody tr.ac-row").first();
    await expect(row.locator(".ac-name")).toHaveAttribute("aria-expanded", "true"); // the running account opens
    await expect(page.locator("#accountsBody .ac-trades thead th")).toHaveText(["Market", "Side", "Setup", "Entered", "Closed", "Held", "Result", "Account"]);
    // every trade row's side sits on its text's middle line, in its colour (the trader: "icons are well aligned next to its text")
    const sides = await page.locator("#accountsBody .ac-trades .side").evaluateAll((els) => els.map((e) => { const i = e.querySelector(".ic").getBoundingClientRect(), r = document.createRange(); r.selectNodeContents(e.lastChild); const t = r.getBoundingClientRect(); return [Math.abs((i.top + i.bottom) / 2 - (t.top + t.bottom) / 2), getComputedStyle(e).color]; }));
    expect(sides.length).toBeGreaterThan(0);
    for (const [gap, colour] of sides) { expect(gap).toBeLessThanOrEqual(1.5); expect(["rgb(23, 107, 61)", "rgb(179, 38, 30)"]).toContain(colour); }
    // the trader, 2026-10-24: "the rows should be fully clickable, remove the link style on the coins names": no link in a trade's
    // row, and a click at its far end opens the trade
    await expect(page.locator("#accountsBody .ac-trades a")).toHaveCount(0);
    const tradeRow = page.locator("#accountsBody .ac-trades tr.ac-trade").first(), href = await tradeRow.getAttribute("data-href");
    // it looks clickable: the pointer, a hover that changes the row and the coin, a chevron at its end
    const look = () => tradeRow.evaluate((e) => [getComputedStyle(e).cursor, getComputedStyle(e.cells[0]).backgroundColor, getComputedStyle(e.querySelector(".ac-mkt b")).color, getComputedStyle(e.cells[e.cells.length - 1], "::after").borderTopStyle]);
    const [cur0, bg0, coin0, chev] = await look();
    expect(cur0).toBe("pointer");
    expect(chev).toBe("solid");
    await tradeRow.hover();
    await expect.poll(async () => { const [, bg1, coin1] = await look(); return bg1 !== bg0 && coin1 !== coin0; }).toBe(true);
    const tb = await tradeRow.boundingBox();
    await page.mouse.click(tb.x + tb.width - 8, tb.y + tb.height / 2);
    await expect.poll(() => page.evaluate(() => SystemPath.path())).toBe(decodeURIComponent(href).replace(/%7C/g, "|") === href ? href : href);
    await page.goBack();
    await expect.poll(() => path(page)).toBe("/accounts");
    await expect(page.locator("#accountsBody tr.ac-row .ac-name").first()).toHaveAttribute("aria-expanded", "true");
    // the whole row folds, at its far end too (the trader's rule for fold rows). In view first: the way back restores the
    // scroll, which may leave the row below the window, where a mouse click lands on nothing
    await row.scrollIntoViewIfNeeded();
    const box = await row.boundingBox();
    await page.mouse.click(box.x + box.width - 12, box.y + box.height / 2);
    await expect(page.locator("#accountsBody tr.ac-row .ac-name").first()).toHaveAttribute("aria-expanded", "false");
    await expect(page.locator("#accountsBody .ac-trades")).toHaveCount(0);
  });

  // 2026-12-08: a late answer of the accounts opened the running account again just after the trader folded it (one run
  // in eight of the test above failed so). The running account opens on the page's first answer only
  test("the Accounts page: a running account folded before the next answer stays folded", async ({ page }) => {
    await home(page); await seed(page);
    expect(await setAcct(page, { account: { startAt: new Date(AT - 3 * 86400000).toISOString().slice(0, 10) } })).toBe(200);
    await home(page);
    await page.locator("#railAccounts").click();
    const row = page.locator("#accountsBody tr.ac-row").first();
    await expect(row.locator(".ac-name")).toHaveAttribute("aria-expanded", "true"); // the running account opens
    let release, asked; const held = new Promise((r) => { release = r; }), seen = new Promise((r) => { asked = r; });
    await page.route(/\/api\/accounts$/, async (route) => { asked(); await held; await route.continue(); });
    await page.evaluate(() => { window.__acDone = false; AccountsView.load().then(() => { window.__acDone = true; }); }); // the next answer
    await seen; // on its way, held back
    await row.click(); // he folds it while the answer is on its way
    await expect(row.locator(".ac-name")).toHaveAttribute("aria-expanded", "false");
    release();
    await expect.poll(() => page.evaluate(() => window.__acDone)).toBe(true); // the answer is painted
    await expect(page.locator("#accountsBody tr.ac-row .ac-name").first()).toHaveAttribute("aria-expanded", "false");
    await expect(page.locator("#accountsBody .ac-trades")).toHaveCount(0);
  });

  test("Start fresh in Settings: the typed words unlock it, the forward test and the reviews go, the backtest stays, a new account starts", async ({ page }) => {
    await home(page); await seed(page);
    const counts = () => page.evaluate(() => fetch("/api/backtest/trades?archived=1").then((r) => r.json()).then((j) => ({ live: j.trades.filter((f) => f.source === "live").length, other: j.trades.filter((f) => f.source !== "live").length })));
    const before = await counts();
    expect(before.live).toBeGreaterThan(0);
    await page.goto(`${SYS}/live?asof=${ASOF}`); // Start fresh is a system's: its part of Settings, opened from inside it (decision 57)
    await page.goto(`/settings/trading?asof=${ASOF}`);
    const btn = page.locator("#setFresh");
    await expect(btn).toBeDisabled();
    await page.locator("#setFreshWord").fill("start fresh");
    await expect(btn).toBeEnabled();
    await btn.click();
    await expect(page.locator("#setFreshNote")).toContainText("Started fresh");
    const after = await counts();
    expect(after).toEqual({ live: 0, other: before.other });
    const start = await page.evaluate(() => fetch("/api/settings").then((r) => r.json()).then((j) => j.settings.account.startAt));
    expect(start).toBeGreaterThan(AT); // a new account from now (the server's clock)
  });

  test("Settings, Trading: his bodyguard rules offered from his plan, saved only on his word, changed and turned off", async ({ page }) => {
    const guard = () => page.evaluate(() => fetch("/api/settings").then((r) => r.json()).then((j) => j.settings.guard));
    await page.goto(`${SYS}/live?asof=${ASOF}`);
    await page.goto(`/settings/trading?asof=${ASOF}`);
    const card = page.locator("#setGuard");
    // his plan's numbers are offered, and nothing is written to his settings
    await expect(card.locator("#gdDayStop")).toHaveValue("1");
    await expect(card.locator("#gdMaxDay")).toHaveValue("5");
    await expect(card.locator("#gdMaxSide")).toHaveValue("3");
    await expect(card.locator("#gdHalf")).toHaveValue("3");
    await expect(card.locator("#gdStop")).toHaveValue("3");
    await expect(card.locator("#gdOne")).toBeChecked();
    await expect(card.locator("#gdHoursOn")).toBeChecked();
    await expect(card.locator("#gdFrom")).toHaveValue("08:00");
    await expect(card.locator("#gdTo")).toHaveValue("22:00");
    await expect(card.locator("#gdNote")).toContainText("Not saved yet");
    await expect(card.locator("#gdOff")).toBeHidden(); // nothing to turn off
    // a change elsewhere on the page saves by itself, and never his rules
    await page.locator("#stSounds").click();
    await expect(page.locator("#stNote")).toHaveText("Saved.");
    expect(await guard()).toBeNull();
    // he changes one number and saves
    await card.locator("#gdMaxDay").fill("4");
    await card.locator("#gdMaxDay").blur();
    expect(await guard()).toBeNull();
    await card.locator("#gdSave").click();
    await expect(card.locator("#gdNote")).toHaveText("Saved. Live proposes only what these rules allow.");
    expect(await guard()).toEqual({ oneAtATime: true, dayStopR: 1, maxDay: 4, maxSide: 3, halfAtPct: -3, maxStopPct: 3, hours: { from: "08:00", to: "22:00" }, sizeFit: true, fitLimits: true });
    await expect(page.locator("#setGuard #gdSave")).toBeHidden(); // saved and unchanged: no action
    // an empty number is no limit
    await page.locator("#gdMaxSide").fill("");
    await page.locator("#gdSave").click();
    await expect(page.locator("#gdNote")).toHaveText("Saved. Live proposes only what these rules allow.");
    expect((await guard()).maxSide).toBeNull();
    // a bad number is refused by the server with its reason, and his rules stay
    await page.locator("#gdMaxDay").fill("0");
    await page.locator("#gdSave").click();
    await expect(page.locator("#gdNote")).toContainText("Not saved: maxDay: a whole number from 1 to 100.");
    expect((await guard()).maxDay).toBe(4);
    await page.goto(`/settings/trading?asof=${ASOF}`);
    await page.locator("#gdOff").click();
    await expect(page.locator("#gdNote")).toContainText("Your rules are off");
    expect(await guard()).toBeNull();
  });

  for (const w of [1440, 1024, 390]) test(`Settings, Trading: the bodyguard card fits at ${w}px`, async ({ page }) => {
    await page.setViewportSize({ width: w, height: 1000 });
    await page.goto(`${SYS}/live?asof=${ASOF}`);
    await page.goto(`/settings/trading?asof=${ASOF}`);
    const card = page.locator("#setGuard");
    await expect(card.locator("#gdDayStop")).toHaveValue("1");
    const out = await page.evaluate(() => { const o = document.querySelector("#setGuard").getBoundingClientRect(); return [...document.querySelectorAll("#setGuard input, #setGuard select, #setGuard .btn, #setGuard label, #setGuard p")].filter((e) => e.offsetParent).filter((e) => { const r = e.getBoundingClientRect(); return r.left < o.left - 0.5 || r.right > o.right + 0.5; }).map((e) => e.id || e.className); });
    expect(out).toEqual([]);
    await card.scrollIntoViewIfNeeded();
    if (process.env.SHOTS_DIR) await card.screenshot({ path: `${process.env.SHOTS_DIR}/guard-${w}.png` }); // to be read and judged
  });

  test("Settings, Your data: the Backups card is its facts one a line, the extra copy's folder chosen, changed or stopped on its line", async ({ page }) => {
    // 2026-12-09, the trader: "where shall backups live? ... a professional clean backup", "the backup should stay static and
    // that should be an extra backup ... to the location of my choosing", "input has to get emptied", "I don't like much the design"
    await page.goto(`/settings/data?asof=${ASOF}`);
    const card = page.locator(".set-backup-card");
    // a server that makes no backups says so, and offers nothing
    await expect(card.locator("#setBackupFacts")).toHaveText("BackupsNone here. Only the desk that keeps the history makes backups.");
    await expect(card.locator("button:visible")).toHaveCount(0);
    // the desk that makes them (its facts from a stand-in answer, the folder through the real settings and their checks)
    let copyTo = null;
    const DRIVE = process.platform === "win32" ? "G:\\My Drive\\Nexus backups" : "/mnt/g/My Drive/Nexus backups";
    const facts = () => ({ makes: true, canMake: false, copyTo, rows: [
      { key: "last", name: "Last backup", text: "21:04. Every market to 21:02. 16.8 GB.", level: "current" },
      { key: "where", name: "Kept in", text: "C:\\Users\\me\\backups", level: "current" },
      { key: "next", name: "Next backup", text: "16 Dec 21:04.", level: "current" },
      { key: "copy", name: "Extra copy", text: copyTo ? `${copyTo}: the last backup is copied there next.` : "None. A copy in your Google Drive folder survives a lost laptop.", level: "current" },
    ] });
    await page.route("**/api/status/backup", (r) => r.fulfill({ json: facts() }));
    await page.route("**/api/settings", async (r) => { const res = await r.fetch(); const j = await res.json(); if (r.request().method() === "POST" && res.ok()) copyTo = j.settings.backupCopyTo; await r.fulfill({ response: res, json: j }); });
    await page.reload();
    // two groups: this computer, then the extra copy
    await expect(card.locator(".set-facts-h")).toHaveText(["On this computer", "Extra copy"]);
    await expect(card.locator(".set-fact dt")).toHaveText(["Last backup", "Next backup", "Folder", "Folder"]);
    // a backup that cannot be made now (a desk not ready, one under way) offers no button. The one action is on the copy's line
    await expect(card.locator("button:visible")).toHaveText(["Choose a folder"]);
    await expect(page.locator("#setCopyEdit")).toBeHidden();
    await card.locator("#setCopyChoose").click();
    const input = page.locator("#setCopyTo"), use = page.locator("#setCopySave"), note = page.locator("#setCopyNote");
    await expect(input).toBeFocused();
    await expect(input).toHaveValue("");
    await expect(use).toBeDisabled(); // nothing typed: nothing to use
    // not a full path: the reason under the field, what was typed stays
    await input.fill("backups");
    await use.click();
    await expect(note).toContainText("This folder cannot be used: a folder's full path");
    await expect(input).toHaveValue("backups");
    // used: the field closes and empties, the line says the folder, its actions are Change and Stop
    // a full path of the system the server runs on: CI runs on Linux, where G:\ is no full path
    await input.fill(DRIVE);
    await input.press("Enter");
    await expect(page.locator("#setCopyEdit")).toBeHidden();
    await expect(note).toBeHidden();
    // the folder as a path, the state of its last copy on the line under it
    await expect(card.locator('.set-fact[data-key="copy"] dd .set-fact-path')).toHaveText(DRIVE);
    await expect(card.locator('.set-fact[data-key="copystate"] dd')).toHaveText("The last backup is copied there next.");
    await expect(card.locator("button:visible")).toHaveText(["Change", "Stop"]);
    // Change opens an empty field, Escape closes it with nothing changed
    await card.locator("#setCopyChange").click();
    await expect(input).toHaveValue("");
    await input.press("Escape");
    await expect(page.locator("#setCopyEdit")).toBeHidden();
    expect(copyTo).toBe(DRIVE);
    // Stop: said, what is there stays
    await card.locator("#setCopyStop").click();
    await expect(note).toHaveText(`No extra copy from now on. What is already in ${DRIVE} stays there.`);
    await expect(card.locator("button:visible")).toHaveText(["Choose a folder"]);
    expect(copyTo).toBeNull();
    // every control inside the card, and the card inside the page, at each width
    await card.locator("#setCopyChoose").click();
    for (const width of [1440, 1024, 390]) {
      await page.setViewportSize({ width, height: 900 });
      const c = await card.boundingBox();
      for (const el of await card.locator("input:visible, button:visible").all()) {
        const b = await el.boundingBox();
        expect(b.x, `${width}`).toBeGreaterThanOrEqual(c.x);
        expect(b.x + b.width, `${width}`).toBeLessThanOrEqual(c.x + c.width + 0.5);
      }
      expect(c.x + c.width).toBeLessThanOrEqual(width);
    }
  });

  test("Settings, Your data: Make a backup now in the card's head does both steps, and says which one runs", async ({ page }) => {
    // 2026-12-11, the trader: "in settings page i want to be able to create a backup immediately", "button with no loader,
    // nothing visually shows it happened", "the button is for the main backup or both?"
    let canMake = true, step = null, copied = "today 21:58", posts = 0, refuse = null;
    const DRIVE = process.platform === "win32" ? "G:\\My Drive\\Nexus backups" : "/mnt/g/My Drive/Nexus backups";
    const facts = () => ({ makes: true, canMake, copyTo: DRIVE, rows: [
      step === "make" ? { key: "last", name: "Last backup", text: "Making one now: the history, started today 21:10.", level: "working" }
        : { key: "last", name: "Last backup", text: step === "due" || step === "copy" || step === "done" ? "Today 21:12. Every market to today 21:09. 16.8 GB." : "Wed 21:04. Every market to Wed 21:02. 16.8 GB.", level: "current" },
      { key: "where", name: "Kept in", text: "C:\\Users\\me\\backups", level: "current" },
      { key: "next", name: "Next backup", text: "Wed 16 Dec 21:04.", level: "current" },
      step === "copy" ? { key: "copy", name: "Extra copy", text: `${DRIVE}: copying the newest backup now, started today 21:12.`, level: "working" }
        : step === "due" ? { key: "copy", name: "Extra copy", text: `${DRIVE}: the last backup is copied there next.`, level: "current" }
        : { key: "copy", name: "Extra copy", text: `${DRIVE}. The last backup is there, checked file by file ${copied}.`, level: "current" },
    ] });
    await page.route("**/api/status/backup", (r) => {
      if (r.request().method() !== "POST") return r.fulfill({ json: facts() });
      posts++;
      if (refuse) return r.fulfill({ status: 409, json: { error: refuse, code: "not_ready" } });
      return r.fulfill({ json: { running: false } }); // the keeper starts it a moment later
    });
    await page.goto(`/settings/data?asof=${ASOF}`);
    const card = page.locator(".set-backup-card"), now = card.locator(".set-card-h #setBackupNow"), note = page.locator("#setCopyNote");
    const copyState = card.locator('.set-fact[data-key="copystate"] dd');
    await expect(now).toHaveText("Make a backup now");
    await expect(card.locator("#setBackupLead")).toHaveText("Each week a backup is made here, then copied to your extra folder.");
    await expect(copyState).toHaveText("The last backup is there, checked file by file today 21:58.");
    // at the click: busy at once, a spinning loader, step 1 of 2, before the keeper says anything
    await now.click();
    await expect(now).toHaveText("Making the backup (1 of 2)");
    await expect(now).toBeDisabled();
    await expect(now).toHaveAttribute("aria-busy", "true");
    await expect(now.locator("svg use")).toHaveAttribute("href", "#i-loader");
    expect(await now.locator("svg").evaluate((el) => getComputedStyle(el).animationName)).toBe("spin");
    expect(posts).toBe(1);
    // step 1: the backup here, the copy waits for it. Read again within seconds, no click, no reload
    step = "make"; canMake = false;
    await expect(card.locator('.set-fact[data-key="last"] dd')).toHaveText("Making one now: the history, started today 21:10.", { timeout: 5000 });
    await expect(copyState).toHaveText("Waits for the new backup.");
    await expect(now).toHaveText("Making the backup (1 of 2)");
    // between the two steps (made, the copy due): still busy, on step 2
    step = "due";
    await expect(now).toHaveText("Copying it (2 of 2)", { timeout: 5000 });
    await expect(now).toBeDisabled();
    // step 2: the copy
    step = "copy";
    await expect(copyState).toHaveText("Copying the newest backup now, started today 21:12.", { timeout: 5000 });
    await expect(now).toHaveText("Copying it (2 of 2)");
    // both done: the button is back, each group says when
    step = "done"; copied = "today 21:13"; canMake = true;
    await expect(now).toHaveText("Make a backup now", { timeout: 5000 });
    await expect(now).toBeEnabled();
    await expect(card.locator('.set-fact[data-key="last"] dd')).toHaveText("Today 21:12. Every market to today 21:09. 16.8 GB.");
    await expect(copyState).toHaveText("The last backup is there, checked file by file today 21:13.");
    // refused by the server: its reason under the card, the button back
    refuse = "A backup is made when every market is ready.";
    await now.click();
    await expect(note).toHaveText("No backup was started: A backup is made when every market is ready.");
    await expect(note).toHaveAttribute("data-bad", "1");
    await expect(now).toHaveText("Make a backup now");
    // the head's button and every control inside the card at each width
    for (const width of [1440, 1024, 390]) {
      await page.setViewportSize({ width, height: 900 });
      const c = await card.boundingBox();
      for (const el of await card.locator("button:visible").all()) {
        const b = await el.boundingBox();
        expect(b.x, `${width}`).toBeGreaterThanOrEqual(c.x);
        expect(b.x + b.width, `${width}`).toBeLessThanOrEqual(c.x + c.width + 0.5);
      }
    }
  });

  test("Settings: every card on one left line (its description and its controls), every row of the account's fields aligned", async ({ page }) => {
    // the trader, 2026-10-24: "in settings page elements are not well aligned, inputs and content"
    for (const width of [1440, 1024, 390]) {
      await page.setViewportSize({ width, height: 900 });
      await page.goto(`${SYS}/live?asof=${ASOF}`); // the account's fields: a system's part of Settings (decision 57)
      await page.goto(`/settings?asof=${ASOF}`);
      await expect(page.locator("#stSize")).toBeVisible();
      const r = await page.evaluate(() => {
        const left = (el) => Math.round(el.getBoundingClientRect().left);
        // in each card the description starts where its first control starts (an empty state is centred, not a control)
        const cards = [...document.querySelectorAll("#setTrading .set-card")].map((c) => { const p = c.querySelector(".set-card-h p"), ctl = c.querySelector(".set-toggle, .set-chips, .set-grid, .set-retired"); return ctl ? left(p) - left(ctl) : 0; });
        // the fields that share a row of a grid share their top (each grid on its own: two cards side by side are not one row)
        const spread = [];
        for (const g of document.querySelectorAll(".set-grid")) {
          const tops = [...g.querySelectorAll(".set-num :is(input, select)")].map((i) => Math.round(i.getBoundingClientRect().top));
          const rows = {}; for (const t of tops) { const k = Object.keys(rows).find((y) => Math.abs(y - t) < 30); (rows[k || t] = rows[k || t] || []).push(t); }
          spread.push(...Object.values(rows).map((r) => Math.max(...r) - Math.min(...r)));
        }
        return { cards, spread, over: document.documentElement.scrollWidth - innerWidth };
      });
      expect(r.cards, `${width}px`).toEqual(r.cards.map(() => 0));
      // the date field shows its whole date with the calendar icon at its right edge (it had the number fields' room for a unit)
      const date = await page.locator("#stStart").evaluate((i) => ({ pad: parseFloat(getComputedStyle(i).paddingRight) }));
      expect(date.pad, `${width}px`).toBeLessThanOrEqual(12);
      // the whole date fits: the field is as wide as two columns allow (one column cut the year), the icon inside it
      const box = await page.locator("#stStart").evaluate((i) => i.getBoundingClientRect().width);
      expect(box, `${width}px`).toBeGreaterThanOrEqual(170);
      expect(Math.max(...r.spread), `${width}px`).toBeLessThanOrEqual(1);
      expect(r.over, `${width}px`).toBeLessThanOrEqual(0);
    }
  });

  test("How it works: one height for every tab, and in every diagram each arrow starts and ends just off a box and no label sits on a line or a box", async ({ page }) => {
    // the trader, 2026-10-24: "fix and improve the how it works dialog layout, all three tabs content and especially the
    // diagrams, the arrows and boxes and alignement of text"
    await home(page);
    await page.locator("#helpBtn").click();
    const heights = [], bad = {};
    for (const tab of ["cycle", "do"]) {
      await page.locator(`#helpNav [data-help-part="${tab}"]`).click();
      await expect(page.locator(`[data-help-pane="${tab}"]`)).toBeVisible();
      heights.push(await page.locator("#helpPage").evaluate((d) => Math.round(d.getBoundingClientRect().height)));
      const found = await page.locator(`[data-help-pane="${tab}"] svg.hc:visible`).evaluate((svg) => {
        const out = [], rects = [...svg.querySelectorAll(".hc-node rect")].map((r) => { const b = r.getBBox(), m = r.parentNode.transform.baseVal.consolidate(); const e = m ? m.matrix : { e: 0, f: 0 }; return { x0: b.x + e.e, y0: b.y + e.f, x1: b.x + b.width + e.e, y1: b.y + b.height + e.f }; });
        const gapTo = (p) => Math.min(...rects.map((r) => Math.hypot(Math.max(r.x0 - p.x, 0, p.x - r.x1), Math.max(r.y0 - p.y, 0, p.y - r.y1))));
        const inBox = (p) => rects.some((r) => p.x > r.x0 && p.x < r.x1 && p.y > r.y0 && p.y < r.y1);
        const paths = [...svg.querySelectorAll(".hc-arrows path")];
        paths.forEach((path, i) => {
          const L = path.getTotalLength(), a = path.getPointAtLength(0), b = path.getPointAtLength(L);
          for (const [w, p] of [["starts", a], ["ends", b]]) { const g = gapTo(p); if (g < 4 || g > 12) out.push(`arrow ${i + 1} ${w} ${g.toFixed(1)} from a box`); }
          for (let k = 1; k < 40; k++) { const p = path.getPointAtLength((L * k) / 40); if (inBox(p)) { out.push(`arrow ${i + 1} runs through a box`); break; } }
        });
        // a label's box: no line of an arrow through it, no box under it
        for (const t of svg.querySelectorAll(".hc-labels text")) {
          const b = t.getBBox(), hit = paths.some((path) => { const L = path.getTotalLength(); for (let k = 0; k <= 80; k++) { const p = path.getPointAtLength((L * k) / 80); if (p.x > b.x - 2 && p.x < b.x + b.width + 2 && p.y > b.y - 2 && p.y < b.y + b.height + 2) return true; } return false; });
          if (hit) out.push(`"${t.textContent}" sits on a line`);
          if (rects.some((r) => b.x < r.x1 && b.x + b.width > r.x0 && b.y < r.y1 && b.y + b.height > r.y0)) out.push(`"${t.textContent}" sits on a box`);
        }
        return out;
      });
      if (found.length) bad[tab] = found;
    }
    expect(bad).toEqual({});
    expect(new Set(heights).size, `the dialog's height by tab: ${heights.join(", ")}`).toBe(1);
  });

  test("Help: a family's page is the generic setup page and fits at any width", async ({ page }) => {
    // a family the Backtest page lists gets the generic setup page, with no code of its own
    await page.route("**/api/setups/records", (r) => r.fulfill({ json: { families: [{ family: "Setup A", backtest: { n: 1567, won: 814, R: 158.56, win: 0.5195 }, forward: { n: 0, won: 0, R: 0, win: null } }] } }));
    for (const [w, h] of [[1440, 900], [390, 844]]) {
      await page.setViewportSize({ width: w, height: h });
      await page.goto(`${SYS}/live?asof=${ASOF}`); // a setup's page: a system's part of Help (decision 57)
      await page.goto("/help/setup/setup-a");
      await expect(page.locator("#helpSetup")).toBeVisible();
      await expect(page.locator("#helpSetup .ix-code")).toHaveCount(0);
      expect(await page.evaluate(() => document.scrollingElement.scrollWidth > innerWidth), `${w}px`).toBe(false);
    }
  });

  test("Statistics' tiles: a long backtest total never runs into the forward one", async ({ page }) => {
    await home(page); await seed(page);
    for (const width of [390, 1440]) {
      await page.setViewportSize({ width, height: 900 });
      await page.goto(`${SYS}/statistics?asof=${ASOF}`);
      await expect(page.locator(".rp-vs").first()).toBeVisible();
      // the text itself is measured (a grid cell keeps its width while its text runs out of it)
      const overlap = await page.evaluate(() => { const vs = document.querySelector(".rp-vs"), [a, b] = vs.children; a.lastChild.textContent = "+7548.88R"; b.lastChild.textContent = "+29.5R"; const box = (n) => { const r = document.createRange(); r.selectNodeContents(n); return r.getBoundingClientRect(); }; const ra = box(a.lastChild), rb = box(b.lastChild); return ra.right > rb.left + 0.5 && ra.top < rb.bottom - 0.5 && rb.top < ra.bottom - 0.5; });
      expect(overlap, `${width}px`).toBe(false);
    }
  });

  // 2026-11-08, device round 4: Forward, Accounts, Statistics and Improve on every device
  // a grid's rows are full when each row runs from the grid's left edge to its right edge
  const rowsOf = (page, q) => page.evaluate((sel) => {
    const g = document.querySelector(sel), gr = g.getBoundingClientRect(), rows = new Map();
    for (const c of g.children) { const r = c.getBoundingClientRect(), k = Math.round(r.top); if (!rows.has(k)) rows.set(k, []); rows.get(k).push(r); }
    return [...rows.values()].map((rs) => ({ n: rs.length, left: Math.round(Math.min(...rs.map((r) => r.left)) - gr.left), right: Math.round(gr.right - Math.max(...rs.map((r) => r.right))) }));
  }, q);

  // what sticks out to the right of its own card or the window, and any box that scrolls sideways
  const cutIn = (page, q) => page.evaluate((sel) => {
    const vw = document.documentElement.clientWidth, out = [];
    for (const el of document.querySelectorAll(`${sel} *`)) {
      const r = el.getBoundingClientRect(); if (!r.width) continue;
      const box = (el.closest(".rp-card, .rp-tile") || document.querySelector(sel)).getBoundingClientRect();
      if (r.right > Math.min(vw, box.right) + 1) out.push(`${el.tagName}.${el.className}: ${el.textContent.trim().slice(0, 20)}`);
    }
    const sideways = [...document.querySelectorAll(`${sel} *`)].filter((el) => el.scrollWidth > el.clientWidth + 1 && /auto|scroll/.test(getComputedStyle(el).overflowX)).map((el) => el.className);
    return { out: out.slice(0, 5), sideways, page: document.documentElement.scrollWidth > vw };
  }, q);

  for (const width of [390, 740]) test(`Statistics on a phone at ${width}px: the tiles in full rows, every table inside its card at its full width, the days Monday first`, async ({ page }) => {
    // what the round found: Quality alone in its row, the families' table cut on the right, By weekday cut at "Tota" and in
    // the order of its counts, the tables as narrow as their words inside a card
    await page.setViewportSize({ width, height: 900 });
    await home(page); await seed(page);
    await page.goto(`${SYS}/statistics?asof=${ASOF}`);
    await page.locator('.rp-src [data-src="system"]').click();
    await expect(page.locator(".rp-tiles-vs .rp-tile")).toHaveCount(7);
    await expect(page.locator("#rpEquity svg")).toBeVisible();
    const rows = await rowsOf(page, "#statisticsBody > .rp-tiles");
    for (const r of rows) { expect(r.left, JSON.stringify(rows)).toBeLessThanOrEqual(1); expect(r.right, JSON.stringify(rows)).toBeLessThanOrEqual(1); }
    expect(rows.length).toBeLessThanOrEqual(width < 480 ? 4 : 3);
    const cut = await cutIn(page, "#statisticsBody");
    expect(cut.out).toEqual([]);
    expect(cut.sideways).toEqual([]);
    expect(cut.page).toBe(false);
    // every table as wide as its card's inside
    const narrow = await page.evaluate(() => [...document.querySelectorAll("#statisticsBody .rp-card .rp-table")].filter((t) => { const c = t.closest(".rp-card"), cs = getComputedStyle(c); return t.getBoundingClientRect().width < c.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight) - 1; }).length);
    expect(narrow).toBe(0);
    // the families: every number reachable, the forward test's beside the backtest's
    await expect(page.locator(".rp-records-t tbody tr").first()).toBeVisible();
    const days = await page.evaluate(() => { const card = [...document.querySelectorAll("#statisticsBody .rp-card")].find((c) => c.querySelector("h3").textContent === "By weekday"); return [...card.querySelectorAll("tbody th")].map((th) => th.textContent.trim()); });
    const WEEK = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];
    expect(days.length).toBeGreaterThan(0);
    expect(days).toEqual([...days].sort((a, b) => WEEK.indexOf(a) - WEEK.indexOf(b)));
  });

  test("Statistics on every width: the seven tiles fill their rows, each tile's two values side by side", async ({ page }) => {
    await home(page); await seed(page);
    for (const [w, h] of [[768, 1024], [1024, 768], [1280, 800], [1440, 900], [1920, 1080]]) {
      await page.setViewportSize({ width: w, height: h });
      await page.goto(`${SYS}/statistics?asof=${ASOF}`);
      await page.locator('.rp-src [data-src="system"]').click();
      await expect(page.locator(".rp-tiles-vs .rp-tile")).toHaveCount(7);
      const rows = await rowsOf(page, "#statisticsBody > .rp-tiles");
      for (const r of rows) { expect(r.left, `${w}: ${JSON.stringify(rows)}`).toBeLessThanOrEqual(1); expect(r.right, `${w}: ${JSON.stringify(rows)}`).toBeLessThanOrEqual(1); }
      // each tile's backtest and forward side by side, none stacked
      const stacked = await page.evaluate(() => [...document.querySelectorAll("#statisticsBody .rp-tile .rp-vs")].filter((vs) => { const [a, b] = vs.children; return Math.abs(a.getBoundingClientRect().top - b.getBoundingClientRect().top) > 1; }).length);
      expect(stacked, `${w}px`).toBe(0);
      const cut = await cutIn(page, "#statisticsBody");
      expect(cut.out, `${w}px`).toEqual([]);
      expect(cut.page).toBe(false);
    }
  });

  // three accounts, the running one with an open trade, made up in the browser (nothing is written)
  const ACCOUNTS = (() => {
    const H = 3600000, t0 = ASOF - 20 * 24 * H;
    const tr = (k, coin, side, R, family) => ({ id: "x" + k, coin, tf: "5m", side, family, orderAt: t0 + k * 30 * H, exitAt: R == null ? null : t0 + k * 30 * H + 3 * H, R, pnlPct: R });
    return {
      state: { targetPct: 10, floorPct: -6, dayLossPct: 3, today: { dayStart: ASOF - 5 * H } },
      accounts: [
        { n: 3, start: ASOF - 6 * 24 * H, end: null, result: null, equityPct: 2.35, peakPct: 3.1, lowPct: -1.2, trades: [tr(14, "BTC", 1, 1.5, "London Asia sweep, wick fill"), tr(15, "ETH", -1, -1, "London Asia sweep"), tr(16, "SOL", 1, null, "London Asia sweep")] },
        { n: 2, start: t0, end: ASOF - 6 * 24 * H, result: "passed", equityPct: 10.2, peakPct: 10.2, lowPct: -2.4, trades: [tr(1, "XRP", 1, 1.5, "Setup A")] },
        { n: 1, start: t0 - 30 * 24 * H, end: t0, result: "failed", endedBy: "dayLoss", equityPct: -3.1, peakPct: 1.5, lowPct: -3.1, trades: [] },
      ],
    };
  })();

  for (const [w, h] of [[390, 844], [768, 1024], [1024, 768], [1440, 900]]) test(`Accounts at ${w}px: a side gutter, the tiles in full rows, every account and every trade whole, every number on screen`, async ({ page }) => {
    // what the round found: on a phone the title touched the screen's edge (the page kept the review list's frame), Trades sat
    // alone in its row, Every account and its trades were cut on the right
    await page.setViewportSize({ width: w, height: h });
    await page.route(/\/api\/accounts$/, (r) => r.fulfill({ json: ACCOUNTS }));
    await page.goto(`${SYS}/accounts?asof=${ASOF}`);
    await expect(page.locator("#accountsBody tr.ac-trade").first()).toBeVisible();
    // the firm's three limits: the target and the floor in their tiles, the daily loss limit under Today, and an account
    // that a day's loss ended says so
    await expect(page.locator("#accountsBody > .rp-tiles")).toContainText("target +10%");
    await expect(page.locator("#accountsBody > .rp-tiles")).toContainText("floor -6%");
    await expect(page.locator("#accountsBody > .rp-tiles")).toContainText("daily loss limit 3%");
    await expect(page.locator("#accountsBody tr.ac-row .pill")).toHaveText(["Running", "Passed", "Daily loss limit"]);
    // by style: the closed trades by how long they were held (each of these three hours: Day trading)
    await expect(page.locator("#acByStyle tbody tr th")).toHaveText(["Day trading"]);
    await expect(page.locator('#acByStyle tr[data-style="day"] td').first()).toHaveText("3");
    await expect(page.locator("#accountsBody tr.ac-trade .ac-sty").first()).toHaveText("Day trading");
    expect(await page.evaluate(() => document.documentElement.classList.contains("review-on"))).toBe(false);
    const left = await page.locator("#accountsBody h2").evaluate((e) => e.getBoundingClientRect().left);
    expect(left).toBeGreaterThanOrEqual(12);
    const rows = await rowsOf(page, "#accountsBody > .rp-tiles");
    for (const r of rows) { expect(r.left, JSON.stringify(rows)).toBeLessThanOrEqual(1); expect(r.right, JSON.stringify(rows)).toBeLessThanOrEqual(1); }
    if (w < 768) expect(rows.map((r) => r.n)).toEqual([1, 2, 2]);
    const cut = await cutIn(page, "#accountsBody");
    expect(cut.out).toEqual([]);
    expect(cut.sideways).toEqual([]);
    expect(cut.page).toBe(false);
    // every number of an account and of a trade is on screen (no column hidden), each with its name
    const row = page.locator('#accountsBody tr.ac-row[data-acc="3"]');
    for (const want of ["+2.35%", "+3.1%", "-1.2%", "Running"]) await expect(row).toContainText(want);
    const hidden = await page.evaluate(() => [...document.querySelectorAll("#accountsBody tr.ac-row td, #accountsBody tr.ac-trade td")].filter((td) => !td.getBoundingClientRect().width).length);
    expect(hidden).toBe(0);
    if (w < 860) {
      const label = await page.locator("#accountsBody tr.ac-trade td[data-l]").first().evaluate((e) => getComputedStyle(e, "::before").content);
      expect(label).toBe('"Setup"');
    }
    // a trade still opens from anywhere on it
    await page.locator("#accountsBody tr.ac-trade").first().click();
    await expect.poll(() => page.evaluate(() => SystemPath.path())).toMatch(/^\/(live|forward)\/trade\//);
  });
});
