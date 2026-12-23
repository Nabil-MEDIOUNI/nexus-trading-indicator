// The desk of Live (home), Forward, Backtest, Reviews, Chart, Statistics, Settings and How it works. Every page, every
// link and every address. This file: the lists of Forward and Backtest and a trade's page. A row opens its own trade on
// the shared review page, the list keeps the trade beside the chart, the browser's back goes where it was.
const { test, expect, ASOF, SYS, sysUrl } = require("./fixtures");
const { AT, OPEN_AT, FAM, live, SEED, BACK, seed, home, path, current } = require("./desk-helpers");

test.describe("the desk", () => {
  test("Forward holds the closed trades once each, opens with no chart until a pick, every pick has its address, a review opens at once", async ({ page }) => {
    await home(page); await seed(page); await home(page);
    await page.locator("#railForward").click();
    await expect(current(page)).toHaveText("Forward");
    await expect(page.locator("#reviewItems button[data-backtest-id]")).toHaveCount(1); // the twin folds into its trade
    // the trader: "I cannot have an empty chart. Just don't show a chart at all": nothing picked, no chart
    await expect(page.locator(".review")).toHaveClass(/review-nochart/);
    await expect(page.locator(".review-chart")).toBeHidden();
    await page.locator("#reviewItems button[data-backtest-id]").first().click();
    await expect(page.locator(".review")).not.toHaveClass(/review-nochart/);
    await expect.poll(() => path(page)).toMatch(/^\/forward\/trade\/live\|ALGO\|[cd]\|3\|-1$/);
    await expect(page.locator("#reviewCount")).toHaveText("1 trade");
    await expect(page.locator("#reviewDetail")).not.toContainText("Not my setup");
    await expect(page.locator("#reviewBacktestNot")).toHaveCount(0);
    await expect(page.locator(".review-sidelinks")).toBeHidden();
    // Add to review keeps the trade in its list, a link goes to its review
    const here = await path(page);
    await page.locator("#reviewBacktestTake").click();
    await expect(page.locator("#reviewBacktestOpen")).toHaveText("In review");
    expect(await path(page)).toBe(here);
    await expect(page.locator("#reviewItems button[data-backtest-id]")).toHaveCount(1);
    await page.locator("#reviewBacktestOpen").click();
    await expect.poll(() => path(page)).toMatch(/^\/trade\/mine\|/);
    await expect(current(page)).toHaveText("Reviews");
  });

  test("Backtest lists the program's trades, opens with no chart until a pick, a pick writes its address and back returns", async ({ page }) => {
    await home(page); await seed(page); await home(page);
    await page.locator("#railBacktest").click();
    await expect(current(page)).toHaveText("Backtest");
    await expect(page.locator("#reviewItems button[data-backtest-id]")).toHaveCount(2);
    await expect(page.locator(".review")).toHaveClass(/review-nochart/);
    await page.locator("#reviewItems button[data-backtest-id]").first().click();
    await expect.poll(() => path(page)).toMatch(/^\/backtest\/trade\/found\|ALGO\|/);
    const first = await path(page);
    await page.locator(`#reviewItems button[data-backtest-id="${BACK[1].id}"]`).click();
    await expect.poll(() => path(page)).toBe("/backtest/trade/" + BACK[1].id);
    await page.goBack();
    await expect.poll(() => path(page)).toBe(first);
    // its filters are its own: the forward list does not inherit them
    await page.locator(".review-more summary").click();
    await page.selectOption("#reviewResult", "lost");
    await expect(page.locator("#reviewItems button[data-backtest-id]")).toHaveCount(1);
    await page.keyboard.press("Escape");
    await page.locator("#railForward").click();
    await expect(page.locator("#reviewItems button[data-backtest-id]")).toHaveCount(1);
    await expect(page.locator("#reviewResult")).toHaveValue("");
    await page.locator("#railBacktest").click();
    await expect(page.locator("#reviewResult")).toHaveValue("lost");
  });

  test("a running trade opens on the chart at the present", async ({ page }) => {
    await home(page); await seed(page);
    const post = (b) => page.evaluate((x) => fetch("/api/backtest/trades/import", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(x) }).then((r) => r.status), b);
    const running = { ...SEED.open, id: "live|ALGO|r|7|-1", setup: "London: Asia high reversal, 5m entry", side: -1 };
    expect(await post({ trades: [running], source: "live" })).toBe(200);
    await page.goto(`${SYS}/live/trade/${encodeURIComponent(running.id)}?asof=${ASOF}`);
    await page.waitForFunction((id) => ChartView.review && ChartView.review.t.id === id && ChartView.chart.state.ready, running.id);
    const now = await page.evaluate(() => Date.now()), m = await page.evaluate(() => ChartView.chart.moment());
    expect(now - m).toBeLessThan(15 * 60000); // at the present: the newest candles
  });

  test("the lists filter by date: quick choices, a month, a year, a range of days and one day; each list keeps its own; pages of 100", async ({ page }) => {
    await home(page);
    const day = 86400000, base = Date.UTC(2026, 2, 2, 12); // 2 March 2026, midday Berlin
    const rows = [];
    for (let k = 0; k < 230; k++) rows.push({ id: `found|ALGO|${base - k * day}|1|d${k}`, coin: "ALGO", tf: "5m", side: 1, kz: "London", setup: "London: Asia high or low break, 5m entry", orderAt: base - k * day, touchAt: base - k * day, entry: 0.095, stop: 0.094, target: 0.0965, facts: [], result: { exit: "target", R: 1.5, at: base - k * day + 3600000 } });
    expect(await page.evaluate((b) => fetch("/api/backtest/trades/import", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(b) }).then((r) => r.status), { trades: rows, source: "backtest" })).toBe(200);
    await page.goto(`${SYS}/backtest?asof=${ASOF}`);
    await expect(page.locator("#reviewCount")).toHaveText("230 trades");
    await expect(page.locator(".review-pager span")).toHaveText("Page 1 of 3");
    // a month: March 2026 holds 2 days of these, February 28
    await page.selectOption("#reviewWhen", "m:2026-03");
    await expect(page.locator("#reviewCount")).toHaveText("2 trades");
    await expect(page.locator(".review-pager")).toHaveCount(0);
    await page.selectOption("#reviewWhen", "m:2026-02");
    await expect(page.locator("#reviewCount")).toHaveText("28 trades");
    // a year
    await page.selectOption("#reviewWhen", "y:2025");
    await expect(page.locator("#reviewCount")).toHaveText(`${rows.filter((r) => new Date(r.orderAt).getUTCFullYear() === 2025).length} trades`);
    // a range of days, then one day
    await page.selectOption("#reviewWhen", "range");
    await expect(page.locator("#reviewRange")).toBeVisible();
    await page.fill("#reviewFrom", "2026-02-20"); await page.fill("#reviewTo", "2026-02-26"); await page.locator("#reviewTo").dispatchEvent("change");
    await expect(page.locator("#reviewCount")).toHaveText("7 trades");
    await page.fill("#reviewTo", "2026-02-20"); await page.locator("#reviewTo").dispatchEvent("change");
    await expect(page.locator("#reviewCount")).toHaveText("1 trade");
    await expect(page.locator("#reviewItems .row3 span").first()).toContainText("20 Feb 2026");
    // each list its own dates: Forward opens on any date, Backtest comes back to its range
    await page.locator("#railForward").click();
    await expect(page.locator("#reviewWhen")).toHaveValue("");
    await page.locator("#railBacktest").click();
    await expect(page.locator("#reviewWhen")).toHaveValue("range");
    await expect(page.locator("#reviewCount")).toHaveText("1 trade");
  });

  test("the list opens scrolled to the trade in the address, through the repaints that load it, and each entered trade says how long it took to set up", async ({ page }) => {
    // the trader (2026-10-22): "the sidebar should be automatically have scrolled to where this trade is selected", "the trades
    // that got entered or already got closed, I need to know how long the forming took ... visible in the sidebar"
    await page.setViewportSize({ width: 1440, height: 900 });
    await home(page);
    const many = Array.from({ length: 40 }, (_, i) => { const o = AT - (i + 1) * 3 * 3600000; return live({ id: `live|ALGO|F${i}|${o}|-1`, setup: `${FAM}, 5m entry, stop past the sweep, 1.5R`, orderAt: o, touchAt: o - 35 * 60000, entry: 0.0968, stop: 0.0978, target: 0.0953, result: { exit: "target", R: 1.5, at: o + 3600000 }, live: { state: "closed", since: o } }); });
    expect(await page.evaluate((b) => fetch("/api/backtest/trades/import", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(b) }).then((r) => r.status), { trades: many, source: "live" })).toBe(200);
    const last = many[many.length - 1];
    await page.goto(`${SYS}/forward/trade/${encodeURIComponent(last.id)}?asof=${ASOF}`);
    const item = page.locator(`#reviewItems button[data-backtest-id="${last.id}"]`);
    await expect(item).toHaveAttribute("aria-current", "true");
    const inView = () => page.evaluate((id) => { const b = document.querySelector(`#reviewItems button[data-backtest-id="${CSS.escape(id)}"]`), l = document.getElementById("reviewItems").getBoundingClientRect(), r = b.getBoundingClientRect(); return r.top >= l.top && r.bottom <= l.bottom; }, last.id);
    await expect.poll(inView).toBe(true);
    await page.waitForTimeout(1500); // the families and the forward records load in after: the item stays in view
    expect(await inView()).toBe(true);
    // 35 minutes from the level taken to the entry: in the list and on its page
    await expect(item.locator(".review-setup-t")).toHaveText("Set up 35m");
    await expect(item.locator(".review-setup-t")).toHaveAttribute("data-tip", /^Setting up took 35\sminutes: the level was taken at\s\d\d:\d\d, the trade entered at\s\d\d:\d\d$/);
    // the trade's timeline says it: the level taken, set up 35m, entered
    await expect(page.locator("#reviewDetail .review-timeline .review-tl-gap").first()).toHaveText("Set up 35m");
    await expect(page.locator("#reviewDetail .review-timeline")).toHaveAttribute("aria-label", /^Set up in 35\sminutes/);
    // the row's last line never runs past the list
    expect(await page.locator("#reviewItems .row3").evaluateAll((rs) => rs.filter((r) => r.scrollWidth > r.clientWidth + 1).length)).toBe(0);
  });

  test("Forward counts every trade: a second reading of one take, on a coin that already has a trade open, is a trade too", async ({ page }) => {
    // the trader, 2026-11-17: every trade counts. No reading gives way to another
    await home(page);
    const take = AT - 86400000, base = { coin: "SOL", tf: "5m", side: 1, kz: "NYPM", setup: `${FAM}, 5m entry, stop past the sweep, 1.5R`, touchAt: take, entry: 108.9, stop: 106.05, target: 113.2, result: { exit: "stop", R: -1, at: take + 3600000 }, live: { state: "closed", since: take } };
    const a = { ...base, id: `live|SOL|L99|${take + 600000}|1`, orderAt: take + 600000 }, b = { ...base, id: `live|SOL|L57|${take + 900000}|1`, orderAt: take + 900000 };
    expect(await page.evaluate((x) => fetch("/api/backtest/trades/import", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(x) }).then((r) => r.status), { trades: [a, b], source: "live" })).toBe(200);
    await page.goto(`${SYS}/forward?asof=${ASOF}`);
    await expect(page.locator(`#reviewItems [data-backtest-id="${a.id}"]`)).toHaveCount(1);
    await expect(page.locator(`#reviewItems [data-backtest-id="${b.id}"]`)).toHaveCount(1);
    await page.goto(`${SYS}/forward/trade/${encodeURIComponent(b.id)}?asof=${ASOF}`);
    await expect(page.locator("#reviewDetail .review-note").filter({ hasText: "Not counted" })).toHaveCount(0);
    // neither gives way to the other, and both are in the records (the account's own counting: test_cycle.py)
    const got = await page.evaluate(async (ids) => { const j = await (await fetch("/api/backtest/trades?live=1")).json(), t = (await (await fetch("/api/statistics/trades")).json()).trades; return { book: j.trades.filter((f) => ids.includes(f.id)).map((f) => !("folded" in f)), stats: t.filter((x) => ids.includes(x.id)).length }; }, [a.id, b.id]);
    expect(got).toEqual({ book: [true, true], stats: 2 });
  });

  test("Forward shows only the setups that run: the trades of setups that left stay out, no button offers them", async ({ page }) => {
    // the trader: "I don't want to keep stuff that is coming from the past ... It doesn't have to be here"
    await home(page); await seed(page);
    const left = { ...SEED.won, id: "live|ALGO|z|8|-1", setup: "NY PM: NY AM high or low break, 5m entry, stop past the swing, 1.5R", orderAt: AT - 2 * 86400000, source: "live", archived: true };
    await page.route(/\/api\/backtest\/trades\?archived=1/, async (r) => { const res = await r.fetch(), j = await res.json(); j.trades.push(left); await r.fulfill({ json: j }); });
    await page.goto(`${SYS}/forward?asof=${ASOF}`);
    await expect(page.locator("#reviewItems [data-backtest-id]").first()).toBeVisible();
    await expect(page.locator("#reviewLeftBtn")).toHaveCount(0);
    await expect(page.locator('#reviewItems [data-live="left"]')).toHaveCount(0);
    await expect(page.locator(`#reviewItems [data-backtest-id="${left.id}"]`)).toHaveCount(0);
  });

  test("a forming trade's page says the close it waits for, opens no fold, and draws one entry line", async ({ page }) => {
    // the trader: "I see two conditions ... if the candle closes ... beyond this 5 minutes, and it did ... I don't understand
    // how the forming to entry works": the close is not the entry by itself
    await home(page);
    const f = { ...SEED.forming, id: "live|ALGO|f|7|1", plan: { level: 0.0962, need15: 0.0975 }, facts: [{ t: AT, text: "Price reached the high (0.0962) of Asia: the 15m close above 0.0975 is the entry" }] };
    expect(await page.evaluate((b) => fetch("/api/backtest/trades/import", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(b) }).then((r) => r.status), { trades: [...Object.values(SEED), f], source: "live" })).toBe(200);
    await page.goto(`${SYS}/live/trade/${encodeURIComponent(f.id)}?asof=${ASOF}`);
    // the ticket says the close, the conditions stand open under it (no fold), one entry line on the chart
    const ticket = page.locator(".review-ticket");
    await expect(page.locator(".review-ticket-h")).toHaveText("Buy on a 15m close above 0.09750");
    await expect(ticket).not.toContainText(/(^|\s)5m candle/); // the family waits on the 15m only
    await expect(page.locator("#reviewDetail details")).toHaveCount(0);
    await expect(page.locator("#reviewDetail")).toContainText("the 15m close above 0.0975 is the entry"); // the setup's own words
  });

  test("a forming trade that waits on the 5m and the 15m draws one entry line, the ticket's", async ({ page }) => {
    // the trader: "the chart is broken for the forming ... entry 5 minutes, entry 15 minutes, it's two lines"
    await home(page);
    const f = { ...SEED.forming, id: "live|ALGO|f|8|1", plan: { level: 0.0962, need5: 0.0968, need15: 0.0975 } };
    expect(await page.evaluate((b) => fetch("/api/backtest/trades/import", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(b) }).then((r) => r.status), { trades: [...Object.values(SEED), f], source: "live" })).toBe(200);
    await page.goto(`${SYS}/live/trade/${encodeURIComponent(f.id)}?asof=${ASOF}`);
    await page.waitForFunction((id) => ChartView.review && ChartView.review.t.id === id && ChartView.chart.state.ready, f.id);
    await expect(page.locator(".review-ticket-h")).toHaveText("Buy on a 5m close above 0.09680");
    const d = await page.evaluate(() => ChartView.tools.list.map((x) => x.id));
    expect(d.filter((x) => x.startsWith("plan-need"))).toEqual(["plan-need5"]);
    await expect(page.locator("html")).toHaveAttribute("data-area", "live");
    await expect(page.locator(".review-sidelinks")).toBeHidden(); // no System fixes on Live
  });

  test("the sidebar's top: the search with its icon, the dates and the Filters on one row, a day row with its won, lost and R", async ({ page }) => {
    await home(page);
    const at = AT - 3 * 86400000, mk = (k, R) => ({ id: `live|ALGO|w${k}|${k}|-1`, coin: "ALGO", tf: "5m", side: -1, kz: "Out1", setup: `${FAM}, 5m entry`, orderAt: at + k * 3600000, touchAt: at + k * 3600000 - 300000, entry: 0.097 + k / 1000, stop: 0.098 + k / 1000, target: 0.0955, facts: [], result: { exit: R > 0 ? "target" : "stop", R, at: at + k * 3600000 + 600000 }, live: { state: "closed", since: at } });
    expect(await page.evaluate((b) => fetch("/api/backtest/trades/import", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(b) }).then((r) => r.status), { trades: [mk(1, 1.5), mk(2, 1.5), mk(3, -1)], source: "live" })).toBe(200);
    await page.goto(`${SYS}/forward?asof=${ASOF}`);
    const day = page.locator(".review-day-row").first();
    await expect(day.locator(".w")).toHaveText("2 won");
    await expect(day.locator(".l")).toHaveText("1 lost");
    await expect(day.locator(".r")).toHaveText("+2R");
    await expect(page.locator("#reviewCountSum")).toHaveText("67% won · +0.67R a trade · +2R");
    // one row: the date menu and the Filters button, the same height
    const h = async (sel) => Math.round((await page.locator(sel).boundingBox()).height), y = async (sel) => Math.round((await page.locator(sel).boundingBox()).y);
    expect(await h(".review-tools .review-more > summary")).toBe(await h("#reviewWhen"));
    expect(await y(".review-tools .review-more > summary")).toBe(await y("#reviewWhen"));
    // the panel drops over the list, Clear empties it, a click outside closes it
    await page.locator(".review-more summary").click();
    await page.selectOption("#reviewResult", "lost");
    await expect(page.locator("#reviewCount")).toHaveText("1 of 3 trades");
    await expect(page.locator("#reviewFiltersOn")).toHaveText("1");
    await page.locator("#reviewClear").click();
    await expect(page.locator("#reviewCount")).toHaveText("3 trades");
    await page.mouse.click(5, 5);
    await expect(page.locator(".review-more")).not.toHaveAttribute("open", "");
  });

  test("the list's icons sit on the text's middle line: the in-review mark, the origin chip, the count line; no check mark beside the words", async ({ page }) => {
    // the trader, 2026-10-19: "visual bugs with a check mark next to text in the preview ... the icons on the footers are not
    // aligned with the text"
    await home(page); await seed(page);
    await page.goto(`${SYS}/forward?asof=${ASOF}`);
    await page.waitForSelector("#reviewItems button[data-backtest-id]");
    await page.locator("#reviewItems button[data-backtest-id]").first().click();
    await page.locator("#reviewBacktestTake").click(); // one row in review: its mark
    await expect(page.locator("#reviewItems .review-inrev-dot").first()).toBeVisible();
    const mid = (sel) => page.locator(sel).first().evaluate((el) => { const r = el.getBoundingClientRect(); return (r.top + r.bottom) / 2; });
    const row = page.locator("#reviewItems li:has(.review-inrev-dot)").first();
    const a = await row.locator(".row1 strong").evaluate((el) => { const r = el.getBoundingClientRect(); return (r.top + r.bottom) / 2; });
    const b = await row.locator(".review-inrev-dot svg").evaluate((el) => { const r = el.getBoundingClientRect(); return (r.top + r.bottom) / 2; });
    expect(Math.abs(a - b)).toBeLessThan(1.5);
    expect(await page.locator("#reviewCountSum svg use").evaluateAll((us) => us.map((u) => u.getAttribute("href")))).not.toContain("#i-check");
    const sum = await page.locator("#reviewCountSum").evaluate((el) => { const m = (x) => { const r = x.getBoundingClientRect(); return (r.top + r.bottom) / 2; }; const ic = [...el.querySelectorAll("svg")].map(m), sp = [...el.querySelectorAll(":scope > span")].map(m); return Math.max(...ic, ...sp) - Math.min(...ic, ...sp); });
    expect(sum).toBeLessThan(1.5);
    await page.goto(`${SYS}/reviews?asof=${ASOF}`);
    await page.waitForSelector("#reviewItems .review-origin svg");
    const c = await mid("#reviewItems .review-origin svg"), d = await page.locator("#reviewItems .review-origin").first().evaluate((el) => { const rg = document.createRange(); rg.selectNodeContents([...el.childNodes].find((n) => n.nodeType === 3 && n.textContent.trim()) || el); const r = rg.getBoundingClientRect(); return (r.top + r.bottom) / 2; });
    expect(Math.abs(c - d)).toBeLessThan(1.5);
    expect(await page.locator("#reviewItems .review-origin svg use").evaluateAll((us) => us.map((u) => u.getAttribute("href")))).not.toContain("#i-check");
  });

  test("one take shows once: the best ranked reading is the row, the row carries no marker, the trade's page names the other setups", async ({ page }) => {
    // the trader: "the same coin triggers two or three forming trades and I don't know who to trust", then "having one
    // setup says long plus one agrees, this is awful": the row stays clean, the others are named on the trade's page
    await home(page); await seed(page);
    const T = AT + 2700000;
    const a = live({ id: "live|ALGO|t1|9|-1", setup: `${FAM} (forming)`, orderAt: T, touchAt: T, entry: null, stop: null, target: null, live: { state: "forming", since: T } });
    const b = live({ id: "live|ALGO|t2|9|1", side: 1, setup: "London: Asia high or low break (forming)", orderAt: T, touchAt: T, entry: null, stop: null, target: null, live: { state: "forming", since: T } });
    expect(await page.evaluate((x) => fetch("/api/backtest/trades/import", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(x) }).then((r) => r.status), { trades: [...Object.values(SEED), a, b], source: "live" })).toBe(200);
    await home(page);
    await expect(page.locator("#dayTable tr[data-id]").first()).toBeVisible();
    const ids = await page.locator("#dayTable tr[data-id]").evaluateAll((r) => r.map((x) => x.dataset.id));
    expect(ids.filter((x) => x === a.id || x === b.id)).toHaveLength(1);
    const fam = await page.evaluate(() => fetch("/api/setups/records").then((r) => r.json()).then((j) => Object.fromEntries(j.families.map((x) => [x.family, x.rank]))));
    const best = (fam[FAM] || 1e9) < (fam["London: Asia high or low break"] || 1e9) ? a : b, other = best === a ? b : a;
    const row = page.locator(`#dayTable tr[data-id="${best.id}"]`);
    expect(await row.locator("td").first().innerText()).toMatch(/^ALGO\s*\/USD\s*5m$/);
    // the entered trade of the same coin is never folded under a plan
    await expect(page.locator(`#dayTable tr[data-id="${SEED.open.id}"]`)).toHaveCount(1);
    await row.click();
    const sec = page.locator(".review-same-take");
    await expect(sec).toBeVisible();
    await expect(sec.locator("li")).toHaveCount(1);
    await expect(sec.locator("li")).toContainText(String(other.setup).replace(" (forming)", ""));
    await expect(sec.locator("li .side")).toHaveText(other.side === 1 ? "Long" : "Short");
  });

  test("a folded reading's address selects the row it is folded under in the list and scrolls to it", async ({ page }) => {
    // the trader, 2026-10-24: "opening a forming trade doesn't select it in the sidebar anymore and scroll to it automatically"
    await home(page); await seed(page);
    const T = AT + 2700000;
    const a = live({ id: "live|ALGO|t1|9|-1", setup: `${FAM} (forming)`, orderAt: T, touchAt: T, entry: null, stop: null, target: null, live: { state: "forming", since: T } });
    const b = live({ id: "live|ALGO|t2|9|1", side: 1, setup: "London: Asia high or low break (forming)", orderAt: T, touchAt: T, entry: null, stop: null, target: null, live: { state: "forming", since: T } });
    expect(await page.evaluate((x) => fetch("/api/backtest/trades/import", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(x) }).then((r) => r.status), { trades: [...Object.values(SEED), a, b], source: "live" })).toBe(200);
    await home(page);
    await expect(page.locator("#dayTable tr[data-id]").first()).toBeVisible();
    const ids = await page.locator("#dayTable tr[data-id]").evaluateAll((r) => r.map((x) => x.dataset.id));
    const shown = ids.includes(a.id) ? a : b, folded = shown === a ? b : a;
    await page.goto(`${SYS}/live/trade/${encodeURIComponent(folded.id)}?asof=${ASOF}`);
    const cur = page.locator('#reviewItems button[aria-current="true"]');
    await expect(cur).toHaveCount(1);
    await expect(cur).toHaveAttribute("data-backtest-id", shown.id);
    await expect(cur).toBeInViewport();
  });

  test("a trade's replay has Real time on every list: it goes to the present and follows it, back to the entry returns, an old trade's chart loads to the present; the moments menu wraps inside its box", async ({ page }) => {
    // the trader: "the forming, when I open them in the chart, the replay doesn't have a jump to real time option ... the
    // text is pushing through the edge ... make sure everything related to the replay is working ... everywhere"
    await home(page); await seed(page);
    for (const [addr, id] of [[`/live/trade/${encodeURIComponent(SEED.open.id)}`, SEED.open.id], [`/backtest/trade/${encodeURIComponent(BACK[1].id)}`, BACK[1].id]]) {
      await page.goto(`${sysUrl(addr)}?asof=${ASOF}`);
      await page.waitForFunction((x) => ChartView.review && ChartView.review.t.id === x && ChartView.chart.state.ready && ChartView.chart.replay.on, id);
      await page.locator("#rpEntry").click();
      await page.waitForFunction(() => !ChartView.chart.replay.state().atEnd);
      const exit = page.locator("#rpExit");
      await expect(exit).toBeVisible();
      await exit.click();
      await expect(exit).toHaveAttribute("aria-pressed", "true");
      await page.waitForFunction(() => { const s = ChartView.chart.replay.state(), b = ChartView.chart.state.bars; return s.atEnd && b.length && b[b.length - 1].time > Date.now() - 3600000; });
      expect(await page.evaluate(() => ChartView.tools.list.some((d) => d.id === "trade-position"))).toBe(true);
      // the bar holds every control at one size, none on another
      const box = await page.evaluate(() => [...document.querySelectorAll("#cvReplayBar > *")].filter((e) => e.offsetParent).map((e) => { const r = e.getBoundingClientRect(); return [e.id, r.left, r.right, getComputedStyle(e).fontSize, r.top, r.bottom]; }));
      for (let k = 1; k < box.length; k++) if (box[k][0] && box[k - 1][0] && box[k][4] < box[k - 1][5]) /* on the same row: a narrow frame has two */ expect(box[k][1]).toBeGreaterThanOrEqual(box[k - 1][2] - 0.5);
      expect(new Set(box.filter((x) => ["rpSpeed", "rpEntry", "rpExit", "rpTime"].includes(x[0])).map((x) => x[3])).size).toBe(1);
      await page.locator("#rpEntry").click();
      await expect(exit).toHaveAttribute("aria-pressed", "false");
      await page.waitForFunction((t) => Math.abs(ChartView.chart.replay.state().moment - t) < 15 * 60000, await page.evaluate(() => ChartView.review.t.orderAt || ChartView.review.t.entryTime));
    }
    // the moments menu: a long moment wraps inside it, in the order the moments happened
    await page.evaluate(() => { const l = ChartView.review; l.on = Object.assign({}, l.on, { moments: () => [{ label: "The order", time: l.t.entryTime }, { label: "Price reached the high of the window before, the first side the window took, a long line to wrap", time: l.t.entryTime - 3600000 }] }); });
    await page.locator("#rpMoments").click();
    const m = await page.evaluate(() => { const x = document.getElementById("rpMomentsMenu"), r = x.getBoundingClientRect(); return { sw: x.scrollWidth, cw: x.clientWidth, right: r.right, vw: innerWidth, clocks: [...x.querySelectorAll(".clock")].map((c) => c.textContent), over: [...x.querySelectorAll(".menu-item > span")].some((s) => s.getBoundingClientRect().right > r.right) }; });
    expect(m.sw).toBeLessThanOrEqual(m.cw); expect(m.right).toBeLessThanOrEqual(m.vw); expect(m.over).toBe(false);
    const times = await page.evaluate(() => ChartView.review.momentList.map((x) => x.time));
    expect(times).toEqual([...times].sort((a, b) => a - b));
  });

  test("a forming trade's lines start on the 1m minute that traded their price, not on the open of the 5m candle that made it", async ({ page }) => {
    // the trader: "the drawing is just floating out there ... accurate on the correct candles no matter the timeframe, seeing
    // from 1m up": the level taken and the swing point are stamped with their 5m candle's open; the line starts at the minute
    // inside that candle that traded the price (the fixtures hold no 1m candles: the page is served its own minutes)
    await home(page); await seed(page);
    const T = AT + 1800000, S5 = AT + 900000;
    const plan = live({ id: "live|ALGO|px|9|-1", setup: `${FAM} (forming)`, orderAt: T, touchAt: T, entry: null, stop: null, target: null, plan: { level: 0.0975, need5: 0.0962, need5At: S5 }, live: { state: "forming", since: T } });
    expect(await page.evaluate((b) => fetch("/api/backtest/trades/import", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(b) }).then((r) => r.status), { trades: [...Object.values(SEED), plan], source: "live" })).toBe(200);
    await page.evaluate(({ T, S5 }) => {
      const get = CandleClient.get, bar = (t, lo, hi) => ({ time: t, open: lo, high: hi, low: lo, close: hi, volume: 1 });
      // the level 0.0975 reached in the third minute of its candle, by a jump from the second minute's close (0.0977) to the
      // third's high (0.0974), as BNB's 724.74 on 24 Oct; the swing low 0.0962 only in the fourth minute of its own candle
      const lv = (i) => (i < 2 ? bar(T + i * 60000, 0.0977, 0.0979) : bar(T + i * 60000, 0.0972, 0.0974));
      CandleClient.get = (coin, tf, from, to, ...r) => tf !== "1m" ? get(coin, tf, from, to, ...r) : Promise.resolve({ bars: [-1, 0, 1, 2, 3, 4].map((i) => from === T - 60000 ? lv(i) : bar(S5 + i * 60000, i === 3 ? 0.0962 : 0.0965, 0.0968)) });
    }, { T, S5 });
    await page.locator(`#dayTable tr[data-id="${plan.id}"]`).click();
    await page.waitForFunction((id) => ChartView.review && ChartView.review.t.id === id && ChartView.chart.state.ready, plan.id);
    await expect.poll(() => page.evaluate(() => Object.fromEntries(ChartView.tools.list.filter((x) => /^plan-/.test(x.id)).map((x) => [x.id, x.points[0].t])))).toEqual({ "plan-level": T + 2 * 60000, "plan-need5": S5 + 3 * 60000 });
  });

  test("Live: a forming trade draws no position, only the level taken and the closes it waits for; a trade in play is tinted by where it stands; empty cells show a hyphen", async ({ page }) => {
    // the trader: "the forming trades, when I open them in the chart, I don't see the position drawn ... light green if
    // winning, light red if losing, not aggressive ... many columns are empty, put a small dash"
    await home(page); await seed(page);
    const plan = live({ id: "live|ALGO|p|9|-1", setup: `${FAM} (forming)`, orderAt: AT + 1800000, touchAt: AT + 1800000, entry: null, stop: null, target: null, plan: { level: 0.0975, entry: 0.097, stop: 0.0978, target: 0.0958, need5: 0.0962, need5At: AT + 900000 }, live: { state: "forming", since: AT + 1800000 } }); // a position an older detector sent: the server drops it
    expect(await page.evaluate((b) => fetch("/api/backtest/trades/import", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(b) }).then((r) => r.status), { trades: [...Object.values(SEED), plan], source: "live" })).toBe(200);
    await home(page);
    const row = page.locator(`#dayTable tr[data-id="${plan.id}"]`);
    // the trader: "we cannot have any confusing parts": no guessed entry, stop or target before the turn closes
    await expect(row.locator(".planned")).toHaveCount(0);
    expect(await page.evaluate((id) => fetch("/api/backtest/trades?live=1&brief=1").then((r) => r.json()).then((j) => j.trades.find((f) => f.id === id).plan), plan.id)).toEqual({ level: 0.0975, need5: 0.0962, need5At: AT + 900000 });
    await expect(row.locator(".nil").first()).toHaveText("-");
    // the trade in play: short from 0.0968, price at 0.0960 is above water: green; at 0.0975 under: red
    const open = page.locator(`#dayTable tr[data-id="${SEED.open.id}"]`);
    await page.evaluate(() => LiveView._price("ALGO", 0.096));
    await expect(open).toHaveClass(/\bup\b/);
    expect(await open.locator("td").first().evaluate((el) => getComputedStyle(el).backgroundColor)).toBe("rgba(34, 171, 148, 0.04)");
    await page.evaluate(() => LiveView._price("ALGO", 0.0975));
    await expect(open).toHaveClass(/\bdown\b/);
    // a hair from the entry still has its colour: 0.01R against is red, 0.01R with it green
    await page.evaluate(() => LiveView._price("ALGO", 0.09681));
    await expect(open).toHaveClass(/\bdown\b/);
    await page.evaluate(() => LiveView._price("ALGO", 0.09679));
    await expect(open).toHaveClass(/\bup\b/);
    // its page and its chart: the level taken and the close it waits for as lines, no position
    await row.click();
    await page.waitForFunction((id) => ChartView.review && ChartView.review.t.id === id && ChartView.chart.state.ready, plan.id);
    await expect(page.locator("#reviewDetail")).not.toContainText("planned");
    await expect(page.locator("#reviewDetail .review-ticket")).toContainText("Sell on a 5m close below 0.0962");
    const d = await page.evaluate(() => ChartView.tools.list.map((x) => [x.id, x.tool, +x.points[0].p.toFixed(4)]));
    expect(d).toEqual([["plan-level", "horzray", 0.0975], ["plan-need5", "horzray", 0.0962]]);
    // the trader (BNB, 24 Oct): "the drawing is just floating out there": the close it waits for starts on the candle that
    // made its swing point, not at the take
    expect(await page.evaluate(() => ChartView.tools.list.find((x) => x.id === "plan-need5").points[0].t)).toBe(AT + 900000);
  });

  test("a trade's page keeps what happened through the live refresh, and a new trade arrives without a reload", async ({ page }) => {
    // the trader: "what the system saw is empty ... everything has to be live without a refresh"
    await home(page); await seed(page); await home(page);
    await page.locator("#railForward").click();
    await page.locator("#reviewItems button[data-backtest-id]").first().click();
    await expect(page.locator("#reviewDetail .review-redo-lines li")).toHaveCount(1);
    await page.evaluate(() => NexusAlerts.pollLive()); // the short list every 30 seconds
    await page.waitForTimeout(300);
    await expect(page.locator("#reviewDetail .review-redo-lines li")).toHaveCount(1);
    await expect(page.locator("#reviewDetail .review-redo-lines")).toContainText("The window took the London high");
    // the detector closes another trade: it joins Forward on the next poll, no reload
    const more = live({ id: "live|ALGO|n|7|-1", setup: `${FAM}, 5m entry, stop past the sweep, 1.5R`, orderAt: AT - 3600000, touchAt: AT - 3900000 /* a take of its own */, entry: 0.097, stop: 0.098, target: 0.0955, result: { exit: "target", R: 1.5, at: AT - 1800000 }, live: { state: "closed", since: AT - 3600000 } });
    expect(await page.evaluate((b) => fetch("/api/backtest/trades/import", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(b) }).then((r) => r.status), { trades: [...Object.values(SEED), more], source: "live" })).toBe(200);
    await page.evaluate(() => NexusAlerts.pollLive());
    await expect(page.locator(`#reviewItems button[data-backtest-id="${more.id}"]`)).toHaveCount(1);
    await page.locator(`#reviewItems button[data-backtest-id="${more.id}"]`).click();
    await expect(page.locator("#reviewDetail .review-redo-lines")).toContainText("The window took the London high"); // its full record came
  });

  test("a lost forward trade waits for the trader's pick, and its review ends with Keep, Improve or Retire", async ({ page }) => {
    // the trader: "Losing trades, going directly to review, that should also be removed. I will choose what I review."
    await home(page); await seed(page);
    const lost = live({ id: "live|ALGO|l|8|-1", setup: `${FAM}, 5m entry, stop past the sweep, 1.5R`, orderAt: AT - 7200000, entry: 0.097, stop: 0.098, target: 0.0955, result: { exit: "stop", R: -1, at: AT - 3600000 }, live: { state: "closed", since: AT - 7200000 } });
    expect(await page.evaluate((b) => fetch("/api/backtest/trades/import", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(b) }).then((r) => r.json()), { trades: [...Object.values(SEED), lost], source: "live" })).not.toHaveProperty("toReview");
    await page.goto(`${SYS}/forward/trade/${encodeURIComponent(lost.id)}?asof=${ASOF}`);
    await expect(page.locator("#reviewBacktestTake")).toHaveText("Add to review");
    expect(await page.evaluate(() => fetch("/api/reviews/trades").then((r) => r.json()).then((d) => d.trades.filter((t) => !t.deletedAt).length))).toBe(0);
    await page.locator("#reviewBacktestTake").click();
    await expect(page.locator("#reviewBacktestOpen")).toHaveText("In review");
    await page.locator("#reviewBacktestOpen").click();
    await expect.poll(() => path(page)).toMatch(/^\/trade\/mine\|/);
    // the trader, 2026-10-19: "I should not press Go anymore, the position is locked ... and Reviews should show won or lost":
    // the review starts by itself, read and locked, its row with the system trade's result, no unlock
    await expect.poll(() => page.evaluate(() => fetch("/api/reviews/trades").then((r) => r.json()).then((d) => d.trades.filter((t) => !t.deletedAt).map((t) => [t.ready, !!t.locked]))), { timeout: 20000 }).toEqual([[true, true]]);
    await expect(page.locator("#reviewGo")).toHaveCount(0);
    await expect(page.locator("#reviewUnlock")).toHaveCount(0);
    await expect(page.locator('#reviewItems button[data-trade][aria-current="true"] .res.loss')).toHaveText("-1.0R");
    const fate = page.locator(".review-fate");
    await expect(fate).toContainText(FAM);
    await fate.locator('[data-outcome="improve"]').click();
    await expect(fate.locator('[data-outcome="improve"]')).toHaveAttribute("aria-checked", "true");
    await page.locator("#reviewImprove").fill("only with the 4H swing");
    await page.locator("#reviewImprove").press("Tab");
    await expect.poll(() => page.evaluate(() => fetch("/api/reviews/trades").then((r) => r.json()).then((d) => d.trades.map((t) => t.outcome && t.outcome.why).filter(Boolean)))).toEqual(["only with the 4H swing"]);
    await page.locator('.review-fate [data-outcome="retire"]').click();
    await expect.poll(() => page.evaluate(() => fetch("/api/settings").then((r) => r.json()).then((j) => j.settings.retired))).toEqual([FAM]);
    await expect(page.locator(".review-fate-say")).toContainText("Retired: it raises no new trade");
  });

  test("a trade in review says so on its page and its row, Reviews says where it comes from, and it can leave review without leaving Forward", async ({ page }) => {
    // the trader: "the button should indicate it's in review ... remove it from review, not delete the trade ... in review
    // we need to know where it comes from"
    await home(page); await seed(page); await home(page);
    await page.locator("#railForward").click();
    const row = page.locator("#reviewItems button[data-backtest-id]").first();
    await row.click();
    await expect(row.locator(".review-inrev-dot")).toHaveCount(0);
    await page.locator("#reviewBacktestTake").click();
    await expect(page.locator("#reviewBacktestOpen")).toHaveText("In review");
    await expect(row.locator(".review-inrev-dot")).toHaveCount(1);
    await page.evaluate(() => NexusAlerts.pollLive()); // the 30 second refresh keeps it (it used to drop the review link)
    await expect(page.locator("#reviewBacktestOpen")).toHaveText("In review");
    await page.locator("#reviewBacktestOpen").click();
    await expect.poll(() => path(page)).toMatch(/^\/trade\/mine\|/);
    await expect(page.locator('#reviewItems button[data-trade][aria-current="true"] .review-origin')).toHaveText("Forward");
    await expect(page.locator("#reviewUntake")).toHaveText("Remove from review");
    await page.locator("#reviewUntake").click();
    await expect.poll(() => page.evaluate(() => fetch("/api/reviews/trades").then((r) => r.json()).then((d) => d.trades.filter((t) => !t.deletedAt).length))).toBe(0);
    await page.locator("#railForward").click();
    await expect(page.locator("#reviewItems button[data-backtest-id]")).toHaveCount(1); // the trade itself stays in Forward
    await expect(page.locator("#reviewBacktestTake")).toHaveText("Add to review");
  });

  test("a live trade opens on the live price and follows it; played to the present the replay follows again; 10 candles a second; the set up drawn on the chart and the timeline beside it", async ({ page }) => {
    await home(page); await seed(page);
    await page.goto(`${SYS}/live/trade/${encodeURIComponent(SEED.open.id)}?asof=${ASOF}`);
    await page.waitForFunction((x) => ChartView.review && ChartView.review.t.id === x && ChartView.chart.state.ready && ChartView.chart.replay.on, SEED.open.id);
    await expect(page.locator("#rpExit")).toHaveAttribute("aria-pressed", "true");
    expect(await page.evaluate(() => ChartView.chart.replay.live)).toBe(true);
    await expect(page.locator("#rpSpeed")).toHaveValue("10");
    // how long it set up: a band on the chart from the take to the entry, and the timeline in the panel
    const band = await page.evaluate(() => { const d = ChartView.tools.list.find((x) => x.id === "setup-span"); return d && { tool: d.tool, text: d.style.text, from: d.points[0].t, to: d.points[1].t }; });
    // the trader (BTC, 24 Oct: "says 19h30min, I don't know if I should believe that"): the band names the take's minute
    expect(band).toEqual({ tool: "path", text: `Level taken ${new Intl.DateTimeFormat("en-GB", { timeZone: "Europe/Berlin", hour: "2-digit", minute: "2-digit" }).format(new Date(SEED.open.touchAt))}, entry 15m later`, from: SEED.open.touchAt, to: SEED.open.orderAt }); // a bounded line, never a box
    await expect(page.locator(".review-timeline .review-tl-w")).toHaveText(["Level taken", "Entered", "Running"]);
    await expect(page.locator(".review-timeline .review-tl-gap").first()).toHaveText("Set up 15m");
    // back to the entry stops following; played to the present it follows the live price again by itself
    await page.locator("#rpEntry").click();
    await expect(page.locator("#rpExit")).toHaveAttribute("aria-pressed", "false");
    expect(await page.evaluate(() => ChartView.chart.replay.live)).toBe(false);
    await page.locator("#rpPlay").click();
    await expect(page.locator("#rpExit")).toHaveAttribute("aria-pressed", "true", { timeout: 20000 });
    expect(await page.evaluate(() => ChartView.chart.replay.live)).toBe(true);
  });

  test("a live trade's position block moves with the live price: a candle from Kraken at the present moves where the block ends", async ({ page, socket }) => {
    await home(page); await seed(page);
    await page.goto(`${SYS}/live/trade/${encodeURIComponent(SEED.open.id)}?asof=${ASOF}`);
    await page.waitForFunction((x) => ChartView.review && ChartView.review.t.id === x && ChartView.chart.state.ready && ChartView.chart.replay.live, SEED.open.id);
    const look = () => page.evaluate(() => { const d = ChartView.tools.list.find((x) => x.id === "trade-position"); const L = d && ChartView.tools.lookOf(d); return L && L.fill ? L.fill.p2 : null; });
    await expect.poll(() => socket.subscriptions.filter((s) => s.channel === "ohlc" && s.symbol[0] === "ALGO/USD").length, { timeout: 10000 }).toBeGreaterThan(0);
    const last = await page.evaluate(() => { const b = ChartView.chart.state.bars; return b[b.length - 1]; });
    for (const price of [0.0962, 0.0959]) {
      socket.ohlc("ALGO/USD", 5, { time: last.time, open: last.open, high: Math.max(last.high, price), low: Math.min(last.low, price), close: price });
      await expect.poll(look, { timeout: 10000 }).toBeCloseTo(price, 6);
    }
  });

  test("the chart never stands empty: a view found again over a price scale dragged elsewhere comes back on its candles, as Reset does", async ({ page }) => {
    // the trader: "i saw a bug where charts appear empty and will have to press reset chart": the chart is shared by the Chart tab
    // and every trade; a view found again kept a price scale dragged on other prices
    await home(page); await seed(page);
    await page.goto(`${SYS}/live/trade/${encodeURIComponent(SEED.open.id)}?asof=${ASOF}`);
    await page.waitForFunction((x) => ChartView.review && ChartView.review.t.id === x && ChartView.chart.state.ready && ChartView.chart.replay.on, SEED.open.id);
    const shown = () => page.evaluate(() => { const c = ChartView.chart, b = c.bars, lr = c.chart.timeScale().getVisibleLogicalRange(), h = c.chart.panes()[0].getHeight(); if (!lr) return 0; let n = 0; for (const x of b) { const y = c.series.priceToCoordinate(x.close), xx = c.xOf(x.time); if (y != null && y >= 0 && y <= h && xx != null && xx >= 0 && xx <= c.chart.timeScale().width()) n++; } return n; });
    expect(await shown()).toBeGreaterThan(0);
    await page.evaluate(() => ChartView.chart.chart.priceScale("right").setVisibleRange({ from: 1000, to: 2000 })); // dragged onto other prices
    expect(await shown()).toBe(0);
    await page.evaluate(() => { const c = ChartView.chart; c.state.ready = null; c.load(c.coin, c.tf, { view: { width: 80, gap: 20 }, centre: true, until: Date.now(), replayAt: ChartView.review.t.entryTime }); });
    await page.waitForFunction(() => ChartView.chart.state.ready && ChartView.chart.replay.on);
    await expect.poll(shown).toBeGreaterThan(0);
  });

  test("on a phone a list with no trade picked takes the whole width; the pick note leaves", async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await home(page); await seed(page);
    for (const p of ["/forward", "/backtest"]) {
      await page.goto(`${sysUrl(p)}?asof=${ASOF}`);
      await expect(page.locator("#reviewItems")).toBeVisible();
      const r = await page.evaluate(() => { const review = document.querySelector(".review"), side = document.querySelector(".review-side"), panel = document.querySelector(".review-panel"); return { review: review.getBoundingClientRect().width, side: side.getBoundingClientRect().width, panel: panel.offsetParent !== null }; });
      expect(r.side, p).toBeGreaterThan(r.review - 4);
      expect(r.panel, p).toBe(false);
    }
  });

  test("the Since column says the date of a trade from an earlier day and how long every trade has run", async ({ page }) => {
    // the trader, 2026-10-24: "we need to know date of the trade since when it's still running in the main table"
    await page.setViewportSize({ width: 1440, height: 900 });
    await home(page); await seed(page);
    const old = live({ id: "live|SOL|old|9|-1", coin: "SOL", setup: `${FAM}, 5m entry, stop past the sweep, 1.5R`, kz: "London", orderAt: OPEN_AT - 2 * 86400000 - 3 * 3600000, touchAt: OPEN_AT - 2 * 86400000 - 4 * 3600000, entry: 0.0968, stop: 0.12, target: 0.05, live: { state: "active", since: OPEN_AT - 2 * 86400000 - 3 * 3600000 } });
    expect(await page.evaluate((x) => fetch("/api/backtest/trades/import", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(x) }).then((r) => r.status), { trades: [...Object.values(SEED), old], source: "live" })).toBe(200);
    await home(page);
    const cell = (id) => page.locator(`#dayTable tr[data-id="${id}"] .day-since, #dayMine tr[data-id="${id}"] .day-since`).first();
    await expect(cell(old.id).locator("span").first()).toHaveText(/^\d{1,2} [A-Z][a-z]{2,3} \d\d:\d\d$/); // its date and time (en-GB writes Sept)
    await expect(cell(old.id).locator(".day-since-for")).toHaveText(/^2d \d+h$/); // how long it has run
    await expect(cell(old.id)).toHaveAttribute("data-tip", /^Since \w{3}, \d{1,2} \w+ \d{4}, \d\d:\d\d Berlin, running for 2 days/);
    await expect(cell(SEED.open.id).locator("span").first()).toHaveText(/^\d\d:\d\d$/); // today: the time alone
    await expect(cell(SEED.open.id).locator(".day-since-for")).toHaveText(/^\d+h \d\dm$/);
  });

  test("narrower than 1280px a trade's page is a list, then a trade: beside its chart, its chart first on a tablet and a phone, Back to the list", async ({ page }) => {
    // the trader, 2026-10-24: "responsive layout is terrible and broken and sidebar is so terrible". Round 3 (2026-11-08): the
    // list and the trade take turns below 1280px, a tablet (768 to 1023px) shows the chart on the full width above the page
    await home(page); await seed(page);
    for (const [w, h] of [[1200, 800], [1024, 768], [768, 1024], [390, 844]]) {
      await page.setViewportSize({ width: w, height: h });
      await page.goto(`${SYS}/live/trade/${encodeURIComponent(SEED.open.id)}?asof=${ASOF}`);
      await page.waitForFunction((x) => ChartView.review && ChartView.review.t.id === x && ChartView.chart.state.ready, SEED.open.id);
      const g = await page.evaluate(() => { const r = (s) => document.querySelector(s).getBoundingClientRect(), side = document.querySelector(".review-side"); return { side: side.offsetParent !== null, panel: r(".review-panel"), chart: r(".review-chart"), back: r("#reviewBack"), review: r(".review"), wide: document.documentElement.scrollWidth > innerWidth }; });
      expect(g.side, `${w}px`).toBe(false); // the list steps aside for the picked trade
      expect(g.wide, `${w}px`).toBe(false);
      expect(g.back.height, `${w}px`).toBeGreaterThanOrEqual(28); // Back to the list, a whole button
      if (w >= 1024) { expect(g.chart.left).toBeGreaterThanOrEqual(g.panel.right - 1); expect(g.chart.top).toBeLessThan(g.panel.top + 20); expect(g.chart.width, `${w}px`).toBeGreaterThanOrEqual(500); } // beside it, never squeezed
      else {
        expect(g.chart.bottom, `${w}px`).toBeLessThanOrEqual(g.panel.top + 1); // the chart first
        expect(g.back.bottom, `${w}px`).toBeLessThanOrEqual(g.chart.top + 1); // Back above it
        expect(g.chart.width, `${w}px`).toBeGreaterThanOrEqual(g.review.width - 2); // the full width
      }
      expect(g.chart.height, `${w}px`).toBeGreaterThanOrEqual(400);
      if (w < 768) {
        // a phone: the drawing tools behind one button, the chart from edge to edge, the replay bar whole
        await expect(page.locator("#cvDrawBtn")).toBeVisible();
        await expect(page.locator("#dtBar")).toBeHidden();
        await page.locator("#cvDrawBtn").click();
        await expect(page.locator("#dtBar")).toBeVisible();
        await page.locator("#cvDrawBtn").click();
        await expect(page.locator("#dtBar")).toBeHidden();
        expect(g.chart.width).toBe(w);
        expect(await page.locator("#cvReplayBar").evaluate((b) => b.scrollWidth - b.clientWidth)).toBeLessThanOrEqual(1);
      } else await expect(page.locator("#cvDrawBtn")).toBeHidden();
      await page.locator("#reviewBack").click();
      await expect(page.locator(".review-side")).toBeVisible();
      await expect(page.locator(".review-chart")).toBeHidden();
    }
  });

  test("the list on every device: cards in columns on a tablet, rows a thumb can hit on a phone, the filters a sheet above the bottom bar", async ({ page }) => {
    // round 3, 2026-11-08: "all pages looks good for all devices ... different layout ... full features"
    await home(page); await seed(page);
    for (const [w, h, cols] of [[1440, 900, 1], [1024, 768, 3], [768, 1024, 2], [390, 844, 1]]) {
      await page.setViewportSize({ width: w, height: h });
      await page.goto(`${SYS}/backtest?asof=${ASOF}`);
      await expect(page.locator("#reviewItems button[data-backtest-id]").first()).toBeVisible();
      const g = await page.evaluate(() => ({ cols: getComputedStyle(document.getElementById("reviewItems")).gridTemplateColumns.split(" ").filter(Boolean).length, row: document.querySelector("#reviewItems button[data-backtest-id]").getBoundingClientRect().height, wide: document.documentElement.scrollWidth > innerWidth, day: document.querySelector(".review-day-row").getBoundingClientRect().width, list: document.getElementById("reviewItems").getBoundingClientRect().width }));
      expect(g.wide, `${w}px`).toBe(false);
      if (w < 1280) expect(g.cols, `${w}px`).toBe(cols); // the cards in as many columns as fit
      expect(Math.abs(g.day - g.list), `${w}px: a day row runs across the columns`).toBeLessThanOrEqual(1);
      if (w < 768) {
        expect(g.row).toBeGreaterThanOrEqual(44);
        await page.locator(".review-more > summary").click();
        const s = await page.locator(".review-more > .review-filters").boundingBox();
        expect(Math.round(s.x)).toBe(0);
        expect(Math.round(s.width)).toBe(w);
        const bar = await page.locator(".rail").boundingBox(); // the bar itself, not a guess of its height: a strip of the list showed between them
        expect(Math.abs(s.y + s.height - bar.y)).toBeLessThanOrEqual(1);
        expect(await page.locator("#reviewResult").evaluate((x) => x.getBoundingClientRect().height)).toBeGreaterThanOrEqual(44);
        await page.mouse.click(w / 2, 200); // the dimmed page closes the sheet, the trade under it stays shut
        await expect(page.locator(".review-more")).not.toHaveAttribute("open", "");
        await expect(page.locator(".review.review-nochart")).toHaveCount(1);
      }
    }
  });

  for (const [w, h] of [[390, 844], [768, 1024], [1024, 768], [1440, 900]]) test(`Forward with no trade at ${w}px: says why and what fills it, in one card that ends at the foot of the window`, async ({ page }) => {
    // the round's finding: at 768px a frame of the window's height held one line, "Nothing found matches these filters"
    await page.setViewportSize({ width: w, height: h });
    await home(page);
    await page.goto(`${SYS}/forward?asof=${ASOF}`);
    // one empty state on screen: from 1280 in the trade's place beside the list, narrower in the list, which is the page
    const state = w >= 1280 ? page.locator("#reviewDetail .empty-state") : page.locator("#reviewItems .empty-state");
    await expect(state.locator(".empty-state-title")).toHaveText("No forward trade yet");
    await expect(state.locator(".empty-state-text")).toContainText("detector");
    await expect(page.locator(".empty-state:visible")).toHaveCount(1);
    await expect(page.locator(".review-chart")).toBeHidden();
    if (w >= 768 && w < 1280) {
      // the trader, 23 Dec 2026: an empty page is one card down to the window's foot, its words in the middle
      const at = await page.locator("#reviewsTab .review").evaluate((e) => { const f = e.getBoundingClientRect(), i = e.querySelector("#reviewItems").getBoundingClientRect(), s = e.querySelector("#reviewItems .empty-state").getBoundingClientRect(); return { foot: innerHeight - f.bottom, off: Math.abs((s.top + s.bottom) / 2 - (i.top + i.bottom) / 2) }; });
      expect(at.foot).toBeGreaterThanOrEqual(0);
      expect(at.foot).toBeLessThan(80);
      expect(at.off).toBeLessThanOrEqual(8); // the list's own padding
    }
    expect(await page.evaluate(() => document.documentElement.scrollWidth > document.documentElement.clientWidth)).toBe(false);
    // with a filter on, it says so and clears it
    await page.locator("#reviewSearch").fill("nothing like this");
    await expect(page.locator(".empty-state:visible .empty-state-title")).toHaveText("No trade matches these filters");
    await page.locator("[data-review-clear-all]:visible").first().click();
    await expect(page.locator("#reviewSearch")).toHaveValue("");
    await expect(state.locator(".empty-state-title")).toHaveText("No forward trade yet");
  });
});
