// The desk of D153: Live (home), Forward, Backtest, Reviews, Chart, Statistics, Settings and How it works. Every page, every
// link and every address: a row opens its own trade on the shared review page, the rail lights its area, the list keeps the
// trade beside the chart, the browser's back goes where it was. Run: npx playwright test cockpit/e2e/desk.spec.js
const { test, expect, ASOF, expectNoViolations } = require("./fixtures");
const spacingAudit = require("./spacing-audit");
const lineAudit = require("./line-audit"); // D158: every line single

const AT = ASOF - 4 * 3600000 - ((ASOF - 4 * 3600000) % 900000);
const FAM = "After London: London high or low reversal";
const live = (o) => ({ coin: "ALGO", tf: "5m", side: -1, kz: "Out1", touchAt: AT, facts: [{ t: AT, text: "The window took the London high" }], ...o });
const SEED = {
  open: live({ id: "live|ALGO|a|1|-1", setup: `${FAM}, 5m entry, stop past the sweep, 1.5R`, orderAt: AT, entry: 0.0968, stop: 0.0978, target: 0.0953, live: { state: "active", since: AT } }),
  forming: live({ id: "live|ALGO|b|2|1", side: 1, kz: "London", setup: "London: Asia high or low break (forming)", orderAt: AT + 900000, entry: null, stop: null, target: null, live: { state: "forming", since: AT + 900000 } }),
  won: live({ id: "live|ALGO|c|3|-1", setup: `${FAM}, 5m entry, stop past the sweep, 1.5R`, orderAt: AT - 86400000, entry: 0.097, stop: 0.098, target: 0.0955, result: { exit: "target", R: 1.5, at: AT - 80000000 }, live: { state: "closed", since: AT - 86400000 } }),
  // a forming row of a family without any record: Live shows only the setups it knows (D154)
  unknown: live({ id: "live|ALGO|u|5|1", side: 1, kz: "NYAM", setup: "Some new idea (forming)", orderAt: AT + 600000, entry: null, stop: null, target: null, live: { state: "forming", since: AT + 600000 } }),
  // the same trade seen by another variant of the family: one row
  twin: live({ id: "live|ALGO|d|3|-1", setup: `${FAM}, 15m entry, stop past the sweep, 1.5R`, orderAt: AT - 86400000, entry: 0.097, stop: 0.098, target: 0.0955, result: { exit: "target", R: 1.5, at: AT - 80000000 }, live: { state: "closed", since: AT - 86400000 } }),
};
const BACK = [0, 1].map((i) => ({ id: `found|ALGO|${AT - (i + 2) * 86400000}|bt${i}`, coin: "ALGO", tf: "5m", side: 1, kz: "London", setup: "London: Asia high or low break, 5m entry, stop past the swing, 1.5R", orderAt: AT - (i + 2) * 86400000, touchAt: AT - (i + 2) * 86400000, entry: 0.095, stop: 0.094, target: 0.0965, result: { exit: i ? "stop" : "target", R: i ? -1 : 1.5, at: AT - (i + 2) * 86400000 + 3600000 }, facts: [] }));

async function seed(page) {
  const post = (body) => page.evaluate((b) => fetch("/api/lab/findings/import", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(b) }).then((r) => r.status), body);
  expect(await post({ findings: Object.values(SEED), source: "live" })).toBe(200);
  expect(await post({ findings: BACK, source: "autopsy" })).toBe(200);
}
async function home(page) { await page.goto(`/?asof=${ASOF}`); await expect(page.locator("h1")).toBeVisible(); }
const path = (page) => page.evaluate(() => decodeURIComponent(location.pathname));
const current = (page) => page.locator('#rail [aria-current="page"]');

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
    await expect(page.locator(`#dayTable tr[data-id="${SEED.forming.id}"] .day-st`)).toHaveText("Forming");
    await expect(page.locator(`#dayTable tr[data-id="${SEED.open.id}"]`)).toContainText("Short");
    await expect(page.locator('#dayFilter [data-step="forming"]')).toHaveText("Forming 1");
    await expect(page.locator('#dayFilter [data-step="intrade"]')).toHaveText("In trade 1");
    await expect(page.locator('#dayFilter [data-step=""]')).toHaveText("All 2");
    // a family folds and opens from its row
    // D155: the whole family row folds and opens, its empty middle too; its rank stands before its name
    const grp = page.locator("#dayTable tr.grp").first(), box = await grp.boundingBox();
    await page.mouse.click(box.x + box.width * 0.55, box.y + box.height / 2); await expect(rows).toHaveCount(1);
    await page.mouse.click(box.x + box.width * 0.55, box.y + box.height / 2); await expect(rows).toHaveCount(2);
    await expect(page.locator("#dayTable tr.grp").first().locator(".grp-toggle > *").nth(1)).toHaveClass(/day-rank/);
    await page.locator(`#dayTable tr[data-id="${SEED.open.id}"]`).click();
    await expect.poll(() => path(page)).toBe("/live/trade/" + SEED.open.id);
    await expect(page.locator(`#labItems button[data-found-id="${SEED.open.id}"]`)).toHaveAttribute("aria-current", "true");
    await expect(current(page)).toHaveText("Live");
    await expect.poll(() => page.evaluate(() => ChartView.view.coin)).toBe("ALGO");
    await expect(page.locator("#labItems button[data-found-id]")).toHaveCount(2); // the live list: the open trades beside the chart
    // the keyboard opens a row too
    await page.goBack();
    await expect.poll(() => path(page)).toBe("/");
    await page.locator(`#dayTable tr[data-id="${SEED.forming.id}"]`).focus();
    await page.keyboard.press("Enter");
    await expect.poll(() => path(page)).toBe("/live/trade/" + SEED.forming.id);
    await expect(page.locator("#labDetail")).toContainText(/no position yet/i);
  });

  test("Live passes the accessibility check", async ({ page }) => {
    await home(page); await seed(page); await home(page);
    await expect(page.locator("#dayTable tbody tr[data-id]")).toHaveCount(2);
    await expectNoViolations(page, "Live");
  });

  test("Forward holds the closed trades once each, opens on the newest, every pick has its address, a review opens at once", async ({ page }) => {
    await home(page); await seed(page); await home(page);
    await page.locator("#railForward").click();
    await expect(current(page)).toHaveText("Forward");
    await expect(page.locator("#labItems button[data-found-id]")).toHaveCount(1); // the twin folds into its trade
    await expect.poll(() => path(page)).toMatch(/^\/forward\/trade\/live\|ALGO\|[cd]\|3\|-1$/);
    await expect(page.locator("#labCount")).toHaveText("1 trade");
    await expect(page.locator("#labDetail")).not.toContainText("Not my setup");
    await expect(page.locator("#labFoundNot")).toHaveCount(0);
    await expect(page.locator(".lab-sidelinks")).toBeHidden();
    // D157: Add to review keeps the trade in its list, a link goes to its review
    const here = await path(page);
    await page.locator("#labFoundTake").click();
    await expect(page.locator("#labFoundOpen")).toHaveText("In review");
    expect(await path(page)).toBe(here);
    await expect(page.locator("#labItems button[data-found-id]")).toHaveCount(1);
    await page.locator("#labFoundOpen").click();
    await expect.poll(() => path(page)).toMatch(/^\/trade\/mine\|/);
    await expect(current(page)).toHaveText("Reviews");
    await expect(page.locator("#labTab")).not.toContainText("In the Journal");
  });

  test("Backtest lists the program's trades, opens on the first, a pick writes its address and back returns", async ({ page }) => {
    await home(page); await seed(page); await home(page);
    await page.locator("#railBacktest").click();
    await expect(current(page)).toHaveText("Backtest");
    await expect(page.locator("#labItems button[data-found-id]")).toHaveCount(2);
    await expect.poll(() => path(page)).toMatch(/^\/backtest\/trade\/found\|ALGO\|/);
    const first = await path(page);
    await page.locator(`#labItems button[data-found-id="${BACK[1].id}"]`).click();
    await expect.poll(() => path(page)).toBe("/backtest/trade/" + BACK[1].id);
    await page.goBack();
    await expect.poll(() => path(page)).toBe(first);
    // its filters are its own: the forward list does not inherit them
    await page.locator(".lab-more summary").click();
    await page.selectOption("#labResult", "lost");
    await expect(page.locator("#labItems button[data-found-id]")).toHaveCount(1);
    await page.keyboard.press("Escape");
    await page.locator("#railForward").click();
    await expect(page.locator("#labItems button[data-found-id]")).toHaveCount(1);
    await expect(page.locator("#labResult")).toHaveValue("");
    await page.locator("#railBacktest").click();
    await expect(page.locator("#labResult")).toHaveValue("lost");
  });

  test("every rail item lights its area and writes its address", async ({ page }) => {
    await home(page);
    for (const [id, word, want] of [["railForward", "Forward", /^\/forward/], ["railBacktest", "Backtest", /^\/backtest/], ["railReviews", "Reviews", /^\/(reviews|trade)/], ["railChart", "Chart", /^\/chart$/], ["railStats", "Statistics", /^\/stats$/], ["railToday", "Live", /^\/$/]]) {
      await page.locator("#" + id).click();
      await expect(current(page)).toHaveText(word);
      await expect.poll(() => path(page)).toMatch(want);
    }
  });

  test("the top bar stays put while the page scrolls, its logo over the rail's icons", async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 500 });
    await home(page); await seed(page);
    await page.goto(`/stats?asof=${ASOF}`);
    await expect(page.locator("#rpN")).not.toHaveText("Reading the trades");
    await page.evaluate(() => window.scrollTo(0, 400));
    expect(await page.evaluate(() => Math.round(document.querySelector(".topbar").getBoundingClientRect().top))).toBe(0);
    const mid = (sel) => page.locator(sel).evaluate((el) => { const r = el.getBoundingClientRect(); return Math.round(r.left + r.width / 2); });
    expect(Math.abs((await mid(".brand svg")) - (await mid("#railToday svg")))).toBeLessThanOrEqual(1);
  });

  test("Chart: no Take, no date picker, Replay and Alert carry their icon, the alerts list says when it is empty, the plus at the scale sets an alert", async ({ page }) => {
    await page.addInitScript(() => { try { localStorage.setItem("nexusChartView", JSON.stringify({ coin: "ALGO", tf: "5m" })); } catch (e) { /* storage blocked */ } });
    await page.goto(`/chart?asof=${ASOF}`);
    await page.waitForFunction(() => typeof ChartView !== "undefined" && ChartView.chart && ChartView.chart.state.ready === "ALGO|5m");
    await expect(page.locator("#cvTake")).toHaveCount(0);
    await expect(page.locator("#cvGoto")).toHaveCount(0);
    for (const sel of ["#cvReplay svg", "#cvAlert svg", "#cvLayersBtn svg"]) expect((await page.locator(sel).boundingBox()).width).toBeGreaterThan(12);
    const ind = await page.locator("#cvLayersBtn span").boundingBox(), al = await page.locator("#cvAlert span").boundingBox();
    expect(Math.abs(ind.y + ind.height / 2 - (al.y + al.height / 2))).toBeLessThanOrEqual(1); // one baseline
    await page.locator('#cvRail [data-panel="alerts"]').click();
    await expect(page.locator("#cvPanelAlerts")).toBeVisible();
    await expect(page.locator("#cvAlertList")).toHaveText("No alerts");
    await page.locator("#cvAlertAdd").click();
    await expect(page.locator("#alertsDlg")).toBeVisible();
    await page.locator("#alertPrice").fill("0.0999");
    await page.locator("#alertSave").click();
    await page.keyboard.press("Escape");
    await expect(page.locator("#cvAlertList .cv-alert")).toHaveCount(1);
    await page.locator("#cvAlertList [data-alert-drop]").click();
    await expect(page.locator("#cvAlertList")).toHaveText("No alerts");
    // the plus rides the crosshair on the price scale's edge
    const box = await page.locator("#cvChart").boundingBox();
    await page.mouse.move(box.x + box.width / 2, box.y + 120);
    await expect(page.locator("#cvPlus")).toBeVisible();
    const plus = await page.locator("#cvPlus").boundingBox();
    expect(Math.abs(plus.y + plus.height / 2 - (box.y + 120))).toBeLessThanOrEqual(2);
    await page.locator("#cvPlus").click();
    await expect(page.locator("#alertsDlg")).toBeVisible();
    expect(+(await page.locator("#alertPrice").inputValue())).toBeGreaterThan(0);
    await expect(page.locator("#cvFoot")).not.toContainText("Go to date");
  });

  test("Settings: every coin shows checked when none is picked, the setups list is gone, a save keeps what is checked", async ({ page }) => {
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
    await page.goto(`/stats?asof=${ASOF}`);
    await expect(page.locator('.rp-src [data-src="system"]')).toHaveAttribute("aria-pressed", "true"); // D157: the system first
    await page.locator('.rp-src [data-src="forward"]').click();
    await expect(page.locator("#rpN")).toHaveText(/^1 trade/); // the twin is the same trade
    await expect(page.locator(".rp-edge")).toContainText(FAM);
    await expect(page.locator(".rp-tiles")).not.toContainText("The target is reached");
    await page.locator('.rp-src [data-src="backtest"]').click();
    await expect(page.locator("#rpN")).toHaveText(/^2 trades/);
    await page.locator('.rp-src [data-src="system"]').click();
    await expect(page.locator("#rpN")).toHaveText(/^3 trades/); // the two backtest trades and the forward one
  });

  test("How it works shows the loop in five steps and the pages", async ({ page }) => {
    await home(page);
    await page.locator("#helpBtn").click();
    await expect(page.locator("#helpDialog .help-steps li")).toHaveCount(5);
    await expect(page.locator("#helpDialog .help-pages:not(.help-kz) li")).toHaveCount(6);
    await expect(page.locator("#helpDialog .help-kz li")).toHaveCount(3);
    await page.keyboard.press("Escape");
    await expect(page.locator("#helpDialog")).toBeHidden();
  });

  test("a system trade's page draws how its setup works, the picture opens large", async ({ page }) => {
    await home(page); await seed(page);
    // the setup's definition comes from the program's setups.json: a trade of a setup in it gets the picture
    const name = await page.evaluate(() => fetch("/api/backtest/setups").then((r) => r.json()).then((j) => (j.setups[0] || {}).name));
    test.skip(!name, "no setups.json in this checkout");
    const post = (b) => page.evaluate((x) => fetch("/api/lab/findings/import", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(x) }).then((r) => r.status), b);
    expect(await post({ findings: [{ ...SEED.won, id: "live|ALGO|e|9|-1", setup: name, orderAt: AT - 3 * 86400000 }], source: "live" })).toBe(200);
    await page.goto(`/forward/trade/${encodeURIComponent("live|ALGO|e|9|-1")}?asof=${ASOF}`);
    await expect(page.locator(".lab-setup-pic svg.dg-chain")).toBeVisible();
    await expect(page.locator(".lab-setup-pic .dg-legend li")).toHaveCount(4);
    await page.locator("#labSetupZoom").click();
    await expect(page.locator("#dgDlg svg.dg-chain")).toBeVisible();
    await page.keyboard.press("Escape");
  });
  test("the Chart's Live trades: every coin, this coin's first, by step; a card opens its coin and timeframe with its position", async ({ page }) => {
    await home(page); await seed(page);
    await page.addInitScript(() => { try { localStorage.setItem("nexusChartView", JSON.stringify({ coin: "BTC", tf: "1h" })); } catch (e) { /* storage blocked */ } });
    await page.goto(`/chart?asof=${ASOF}`);
    await page.locator('#cvRail [data-panel="now"]').click();
    await expect(page.locator("#cvPanelNow")).toBeVisible();
    await expect(page.locator("#cvNowList .cv-now-item")).toHaveCount(2);
    await expect(page.locator("#cvNowScope")).toHaveCount(0);
    await expect(page.locator(`#cvNowList [data-id="${SEED.unknown.id}"]`)).toHaveCount(0);
    await page.selectOption("#cvNowStep", "forming");
    await expect(page.locator("#cvNowList .cv-now-item")).toHaveCount(1);
    await expect(page.locator("#cvNowList .cv-now-wait")).toHaveText("No position yet. It waits for the turn.");
    await page.selectOption("#cvNowStep", "intrade");
    await page.locator(`#cvNowList [data-id="${SEED.open.id}"] .r2`).click({ force: true }); // anywhere on the card
    await page.waitForFunction(() => ChartView.chart.state.ready === "ALGO|5m");
    expect(await page.evaluate(() => [ChartView.view.coin, ChartView.view.tf, ChartView.preview && ChartView.preview.id])).toEqual(["ALGO", "5m", SEED.open.id]);
    await expect(page.locator(`#cvNowList [data-id="${SEED.open.id}"]`)).toHaveClass(/on/);
    await expect(page.locator(`#cvNowList [data-id="${SEED.open.id}"] a`, { hasText: "Review" })).toHaveAttribute("href", "/live/trade/" + encodeURIComponent(SEED.open.id));
    // another coin clears the drawn position
    await page.evaluate(() => { document.getElementById("cvCoin").value = "BTC"; document.getElementById("cvCoin").dispatchEvent(new Event("change")); });
    expect(await page.evaluate(() => ChartView.preview)).toBe(null);
  });

  test("the plus at the scale knows the price: only the name is asked, the crosshair stays while the pointer is on the plus", async ({ page }) => {
    await page.addInitScript(() => { try { localStorage.setItem("nexusChartView", JSON.stringify({ coin: "ALGO", tf: "5m" })); } catch (e) { /* storage blocked */ } });
    await page.goto(`/chart?asof=${ASOF}`);
    await page.waitForFunction(() => typeof ChartView !== "undefined" && ChartView.chart && ChartView.chart.state.ready === "ALGO|5m");
    const box = await page.locator("#cvChart").boundingBox();
    await page.mouse.move(box.x + box.width / 2, box.y + 140);
    await page.mouse.move(box.x + box.width / 2 + 10, box.y + 140);
    const plus = await page.locator("#cvPlus").boundingBox();
    // the library sends no move event for a set crosshair: the hold is seen in its calls, at the plus's price and a candle's time
    await page.evaluate(() => { window.__held = []; const ch = ChartView.chart.chart, set = ch.setCrosshairPosition.bind(ch); ch.setCrosshairPosition = (price, time, series) => { window.__held.push([price, time]); return set(price, time, series); }; });
    await page.mouse.move(plus.x + plus.width / 2, plus.y + plus.height / 2);
    await page.waitForTimeout(200);
    const held = await page.evaluate(() => window.__held);
    expect(held.length).toBeGreaterThan(0);
    expect(held[0][0]).toBeGreaterThan(0);
    expect(await page.evaluate((t) => ChartView.chart.bars.some((b) => b.time === t || b.time / 1000 === t), held[0][1])).toBe(true);
    await page.mouse.click(plus.x + plus.width / 2, plus.y + plus.height / 2);
    await expect(page.locator("#alertsDlg")).toBeVisible();
    await expect(page.locator("#alertName")).toBeFocused();
    expect(+(await page.locator("#alertPrice").inputValue())).toBeGreaterThan(0);
  });

  test("the notification centre: filters, unread, mark all read, remove one, clear all, each row links to its trade", async ({ page }) => {
    await home(page);
    await page.evaluate(() => { localStorage.removeItem("nexusInbox"); });
    await home(page);
    await page.evaluate(() => { NexusAlerts.pushInbox("won", "ALGO short won +1.50R", "/forward/trade/x", "After London: London high or low reversal"); NexusAlerts.pushInbox("active", "ALGO short in trade", "/live/trade/y", "After London: London high or low reversal"); NexusAlerts.pushInbox("alert", "BTC reached 80000", "/chart#coin=BTC", "Asia high"); });
    await expect(page.locator("#alertsBtn .badge")).toHaveText("3");
    await page.locator("#alertsBtn").click();
    await expect(page.locator("#alertsBtn .badge")).toHaveText(""); // opening clears the bell's count
    await expect(page.locator("#inboxN")).toHaveText("3 unread");
    await expect(page.locator(".inbox-day")).toHaveText(["Today"]);
    await page.locator('[data-inbox-filter="trade"]').click();
    await expect(page.locator(".inbox-list li")).toHaveCount(1);
    await page.locator('[data-inbox-filter="alert"]').click();
    await expect(page.locator(".inbox-list li")).toHaveText([/BTC reached 80000/]);
    await page.locator('[data-inbox-filter=""]').click();
    await page.locator(".inbox-list li").first().hover();
    await page.locator(".inbox-list li").first().locator("[data-inbox-drop]").click();
    await expect(page.locator(".inbox-list li")).toHaveCount(2);
    await page.locator("#inboxRead").click();
    await expect(page.locator("#inboxN")).toHaveText("");
    await expect(page.locator(".inbox-list li.unread")).toHaveCount(0);
    await expect(page.locator("#inboxRead")).toBeDisabled();
    await page.locator(".inbox-list li a", { hasText: "ALGO short in trade" }).click();
    await expect.poll(() => path(page)).toBe("/live/trade/y");
    await expect(page.locator("#inboxDlg")).toBeHidden();
    await page.locator("#alertsBtn").click();
    await page.locator("#inboxClear").click();
    await expect(page.locator(".inbox-empty")).toHaveText("No notifications");
  });

  test("a running trade opens on the chart at the present; the picture is drawn for its side", async ({ page }) => {
    await home(page); await seed(page);
    const name = await page.evaluate(() => fetch("/api/backtest/setups").then((r) => r.json()).then((j) => (j.setups.find((x) => / reversal$/.test(x.family)) || {}).name));
    test.skip(!name, "no setups.json in this checkout");
    const post = (b) => page.evaluate((x) => fetch("/api/lab/findings/import", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(x) }).then((r) => r.status), b);
    const running = { ...SEED.open, id: "live|ALGO|r|7|-1", setup: name, side: -1 };
    expect(await post({ findings: [running], source: "live" })).toBe(200);
    await page.goto(`/live/trade/${encodeURIComponent(running.id)}?asof=${ASOF}`);
    await page.waitForFunction((id) => ChartView.lab && ChartView.lab.t.id === id && ChartView.chart.state.ready, running.id);
    const now = await page.evaluate(() => Date.now()), m = await page.evaluate(() => ChartView.chart.moment());
    expect(now - m).toBeLessThan(15 * 60000); // at the present: the newest candles
    await expect(page.locator(".lab-setup-pic .dg-legend li").first()).toContainText("the trade is a short");
    await expect(page.locator(".lab-setup-pic .dg-say")).toContainText("short entry");
    await expect(page.locator(".lab-setup-pic .dg-say")).toContainText("high, then price turns back"); // a short reversal took the high
  });

  for (const width of [390, 900, 1440]) {
    test(`every page at ${width}px: no script error, nothing scrolls sideways`, async ({ page }) => {
      // D154: a narrow window once stopped the Chart's setup (a panel opened before its state existed)
      const errors = [];
      page.on("pageerror", (e) => errors.push(String(e.message || e)));
      await page.setViewportSize({ width, height: 860 });
      await home(page); await seed(page);
      for (const p of ["/", "/forward", "/backtest", "/reviews", "/chart", "/stats", "/settings", "/backtest/setups", "/backtest/research"]) {
        await page.goto(p + `?asof=${ASOF}`);
        await page.waitForTimeout(1200);
        expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth), p).toBeLessThanOrEqual(0);
      }
      expect(errors).toEqual([]);
    });
  }

  test("the lists filter by date: quick choices, a month, a year, a range of days and one day; each list keeps its own; pages of 100", async ({ page }) => {
    await home(page);
    const day = 86400000, base = Date.UTC(2026, 2, 2, 12); // 2 March 2026, midday Berlin
    const rows = [];
    for (let k = 0; k < 230; k++) rows.push({ id: `found|ALGO|${base - k * day}|1|d${k}`, coin: "ALGO", tf: "5m", side: 1, kz: "London", setup: "London: Asia high or low break, 5m entry", orderAt: base - k * day, touchAt: base - k * day, entry: 0.095, stop: 0.094, target: 0.0965, facts: [], result: { exit: "target", R: 1.5, at: base - k * day + 3600000 } });
    expect(await page.evaluate((b) => fetch("/api/lab/findings/import", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(b) }).then((r) => r.status), { findings: rows, source: "autopsy" })).toBe(200);
    await page.goto(`/backtest?asof=${ASOF}`);
    await expect(page.locator("#labCount")).toHaveText("230 trades");
    await expect(page.locator(".lab-pager span")).toHaveText("Page 1 of 3");
    // a month: March 2026 holds 2 days of these, February 28
    await page.selectOption("#labWhen", "m:2026-03");
    await expect(page.locator("#labCount")).toHaveText("2 trades");
    await expect(page.locator(".lab-pager")).toHaveCount(0);
    await page.selectOption("#labWhen", "m:2026-02");
    await expect(page.locator("#labCount")).toHaveText("28 trades");
    // a year
    await page.selectOption("#labWhen", "y:2025");
    await expect(page.locator("#labCount")).toHaveText(`${rows.filter((r) => new Date(r.orderAt).getUTCFullYear() === 2025).length} trades`);
    // a range of days, then one day
    await page.selectOption("#labWhen", "range");
    await expect(page.locator("#labRange")).toBeVisible();
    await page.fill("#labFrom", "2026-02-20"); await page.fill("#labTo", "2026-02-26"); await page.locator("#labTo").dispatchEvent("change");
    await expect(page.locator("#labCount")).toHaveText("7 trades");
    await page.fill("#labTo", "2026-02-20"); await page.locator("#labTo").dispatchEvent("change");
    await expect(page.locator("#labCount")).toHaveText("1 trade");
    await expect(page.locator("#labItems .row3 span").first()).toContainText("20 Feb 2026");
    // each list its own dates: Forward opens on any date, Backtest comes back to its range
    await page.locator("#railForward").click();
    await expect(page.locator("#labWhen")).toHaveValue("");
    await page.locator("#railBacktest").click();
    await expect(page.locator("#labWhen")).toHaveValue("range");
    await expect(page.locator("#labCount")).toHaveText("1 trade");
  });

  test("the logo goes home from any page", async ({ page }) => {
    await page.goto(`/stats?asof=${ASOF}`);
    await page.locator("a.brand").click();
    await expect.poll(() => path(page)).toBe("/");
    await expect(page.locator("#dayTab")).toBeVisible();
  });

  test("no sticky row leaves a gap a scrolled row shows through, on any page", async ({ page }) => {
    // D156: a sticky row sticks to its scroll box's inner edge; a box with top padding showed rows above the stuck row
    await home(page); await seed(page);
    for (const p of ["/", "/forward", "/backtest", "/reviews", "/stats", "/chart", "/settings", "/backtest/research", "/journal"]) {
      await page.goto(p + `?asof=${ASOF}`);
      await page.waitForTimeout(1200);
      const bad = await page.evaluate(() => {
        const out = [];
        for (const el of document.querySelectorAll("body *")) {
          const c = getComputedStyle(el); if (c.position !== "sticky") continue;
          let sc = el.parentElement;
          while (sc && sc !== document.body && !["auto", "scroll", "hidden"].includes(getComputedStyle(sc).overflowY)) sc = sc.parentElement;
          if (sc && sc !== document.body && parseFloat(getComputedStyle(sc).paddingTop) > 0 && parseFloat(c.top) >= 0) out.push(`${el.className} in ${sc.id || sc.className}`);
        }
        return [...new Set(out)];
      });
      expect(bad, p).toEqual([]);
    }
  });

  test("the sidebar's top: the search with its icon, the dates and the Filters on one row, a day row with its won, lost and R", async ({ page }) => {
    await home(page);
    const at = AT - 3 * 86400000, mk = (k, R) => ({ id: `live|ALGO|w${k}|${k}|-1`, coin: "ALGO", tf: "5m", side: -1, kz: "Out1", setup: `${FAM}, 5m entry`, orderAt: at + k * 3600000, touchAt: at, entry: 0.097 + k / 1000, stop: 0.098 + k / 1000, target: 0.0955, facts: [], result: { exit: R > 0 ? "target" : "stop", R, at: at + k * 3600000 + 600000 }, live: { state: "closed", since: at } });
    expect(await page.evaluate((b) => fetch("/api/lab/findings/import", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(b) }).then((r) => r.status), { findings: [mk(1, 1.5), mk(2, 1.5), mk(3, -1)], source: "live" })).toBe(200);
    await page.goto(`/forward?asof=${ASOF}`);
    const day = page.locator(".lab-day-row").first();
    await expect(day.locator(".w")).toHaveText("2 won");
    await expect(day.locator(".l")).toHaveText("1 lost");
    await expect(day.locator(".r")).toHaveText("+2R");
    await expect(page.locator("#labCountSum")).toHaveText("67% won · +0.67R a trade · +2R");
    // one row: the date menu and the Filters button, the same height
    const h = async (sel) => Math.round((await page.locator(sel).boundingBox()).height), y = async (sel) => Math.round((await page.locator(sel).boundingBox()).y);
    expect(await h(".lab-tools .lab-more > summary")).toBe(await h("#labWhen"));
    expect(await y(".lab-tools .lab-more > summary")).toBe(await y("#labWhen"));
    // the panel drops over the list, Clear empties it, a click outside closes it
    await page.locator(".lab-more summary").click();
    await page.selectOption("#labResult", "lost");
    await expect(page.locator("#labCount")).toHaveText("1 of 3 trades");
    await expect(page.locator("#labFiltersOn")).toHaveText("1");
    await page.locator("#labClear").click();
    await expect(page.locator("#labCount")).toHaveText("3 trades");
    await page.mouse.click(5, 5);
    await expect(page.locator(".lab-more")).not.toHaveAttribute("open", "");
  });

  for (const w of [1440, 1024]) {
    test(`the pages and dialogs breathe at ${w}px: nothing closer than 6px, no text under 11px, nothing cut off`, async ({ page }) => {
      // D156, the trader: "no truncated text, no text wrapped in a weird way, a beautiful layout ... in all dialogues, in all pages"
      test.setTimeout(120000);
      const found = {};
      const run = async (label, sel) => { const r = await page.evaluate(`(${spacingAudit.toString()})(${JSON.stringify(sel)}, 6, 11, ".sr, .cv-now-open")`); const all = [...r.near, ...r.small.map((x) => "small " + x), ...r.cut.map((x) => "cut " + x)]; if (all.length) found[label] = [...new Set(all)]; };
      await page.setViewportSize({ width: w, height: 900 });
      await home(page); await seed(page);
      await page.goto(`/?asof=${ASOF}`); await page.waitForTimeout(1500); await run("live", "#dayTab");
      await page.goto(`/stats?asof=${ASOF}`); await page.waitForTimeout(1500); await run("statistics", "#reportsBody");
      await page.goto(`/settings?asof=${ASOF}`); await page.waitForTimeout(1200); await run("settings", "#settingsTab");
      await page.goto(`/forward?asof=${ASOF}`); await page.waitForTimeout(2000); await run("forward list", ".lab-side");
      await page.goto(`/chart?asof=${ASOF}`); await page.waitForTimeout(2000);
      await page.locator('#cvRail [data-panel="now"]').click(); await page.waitForTimeout(800); await run("chart, live trades", "#cvSide");
      await page.locator('#cvRail [data-panel="alerts"]').click(); await page.waitForTimeout(400); await run("chart, alerts", "#cvSide");
      await run("chart bar", ".cv-bar");
      await page.locator("#alertsBtn").click(); await page.waitForTimeout(400); await run("notifications", "#inboxDlg"); await page.keyboard.press("Escape");
      await page.locator("#helpBtn").click(); await page.waitForTimeout(400); await run("how it works", "#helpDialog"); await page.keyboard.press("Escape");
      await page.locator("#cvAlert").click(); await page.waitForTimeout(400); await run("the alert dialog", "#alertsDlg"); await page.keyboard.press("Escape");
      expect(found).toEqual({});
    });
  }

  test("an info tip stays a second after the icon and while the pointer is on it; Live's records carry their own icons", async ({ page }) => {
    await home(page); await seed(page);
    await page.goto(`/stats?asof=${ASOF}`);
    await page.locator('.rp-src [data-src="backtest"]').click();
    const icon = page.locator(".rp-tile .info-i").first();
    await icon.hover();
    await expect(page.locator("#tipLayer")).toBeVisible();
    const tip = await page.locator("#tipLayer").boundingBox(), ib = await icon.boundingBox();
    // off the icon, across the gap, onto the tip: it stays
    await page.mouse.move(ib.x + ib.width / 2, ib.y + ib.height + 3);
    await page.waitForTimeout(500);
    await expect(page.locator("#tipLayer")).toBeVisible();
    await page.mouse.move(tip.x + tip.width / 2, tip.y + tip.height / 2, { steps: 4 });
    await page.waitForTimeout(1500);
    await expect(page.locator("#tipLayer")).toBeVisible(); // read in peace
    await page.mouse.move(5, 5);
    await expect(page.locator("#tipLayer")).toBeHidden();
    // Live: no info icon in a family row, Backtest and Forward with the rail's icons
    await page.goto(`/?asof=${ASOF}`);
    const meta = page.locator("#dayTable tr.grp .grp-meta").first();
    await expect(meta.locator(".info-i")).toHaveCount(0);
    await expect(meta.locator('.day-rec use[href="#i-backtest"]')).toHaveCount(1);
    await expect(meta.locator('.day-rec use[href="#i-pulse"]')).toHaveCount(1);
  });

  test("a setup family can be retired on its page and brought back; retired, it never alerts", async ({ page }) => {
    // D157, the trader: "remove the losing setups from detection"
    await page.goto(`/backtest/setups?asof=${ASOF}`);
    const first = page.locator('.rs-nav a[data-setup^="a|"]').first();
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

  test("Live: a forming trade shows its plan in grey and draws it with the level taken; a trade in play is tinted by where it stands; empty cells show a hyphen", async ({ page }) => {
    // D157, the trader: "the forming trades, when I open them in the chart, I don't see the position drawn ... light green if
    // winning, light red if losing, not aggressive ... many columns are empty, put a small dash"
    await home(page); await seed(page);
    const plan = live({ id: "live|ALGO|p|9|-1", setup: `${FAM} (forming)`, orderAt: AT + 1800000, touchAt: AT + 1800000, entry: null, stop: null, target: null, plan: { level: 0.0975, entry: 0.097, stop: 0.0978, target: 0.0958 }, live: { state: "forming", since: AT + 1800000 } });
    expect(await page.evaluate((b) => fetch("/api/lab/findings/import", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(b) }).then((r) => r.status), { findings: [...Object.values(SEED), plan], source: "live" })).toBe(200);
    await home(page);
    const row = page.locator(`#dayTable tr[data-id="${plan.id}"]`);
    await expect(row.locator(".planned")).toHaveCount(3);
    await expect(row.locator(".planned").first()).toHaveText("0.097");
    await expect(row.locator(".nil").first()).toHaveText("-");
    // the trade in play: short from 0.0968, price at 0.0960 is above water: green; at 0.0975 under: red
    const open = page.locator(`#dayTable tr[data-id="${SEED.open.id}"]`);
    await page.evaluate(() => TodayView._price("ALGO", 0.096));
    await expect(open).toHaveClass(/\bup\b/);
    expect(await open.locator("td").first().evaluate((el) => getComputedStyle(el).backgroundColor)).toBe("rgba(34, 171, 148, 0.04)");
    await page.evaluate(() => TodayView._price("ALGO", 0.0975));
    await expect(open).toHaveClass(/\bdown\b/);
    // a hair from the entry still has its colour: 0.01R against is red, 0.01R with it green
    await page.evaluate(() => TodayView._price("ALGO", 0.09681));
    await expect(open).toHaveClass(/\bdown\b/);
    await page.evaluate(() => TodayView._price("ALGO", 0.09679));
    await expect(open).toHaveClass(/\bup\b/);
    // its page and its chart: the plan drawn (grey), the level as a line
    await row.click();
    await page.waitForFunction((id) => ChartView.lab && ChartView.lab.t.id === id && ChartView.chart.state.ready, plan.id);
    await expect(page.locator("#labDetail")).toContainText("planned: the position if the turn closed now");
    const d = await page.evaluate(() => ChartView.tools.list.map((x) => [x.id, x.tool, +x.points[0].p.toFixed(4)]));
    expect(d).toEqual(expect.arrayContaining([["trade-position", "short", 0.097], ["plan-level", "horzray", 0.0975]]));
  });

  test("a trade's page keeps what happened through the live refresh, and a new trade arrives without a reload", async ({ page }) => {
    // D157, the trader: "what the system saw is empty ... everything has to be live without a refresh"
    await home(page); await seed(page); await home(page);
    await page.locator("#railForward").click();
    await expect(page.locator("#labDetail .lab-redo-lines li")).toHaveCount(1);
    await page.evaluate(() => NexusAlerts.pollLive()); // the short list every 30 seconds
    await page.waitForTimeout(300);
    await expect(page.locator("#labDetail .lab-redo-lines li")).toHaveCount(1);
    await expect(page.locator("#labDetail .lab-redo-lines")).toContainText("The window took the London high");
    // the detector closes another trade: it joins Forward on the next poll, no reload
    const more = live({ id: "live|ALGO|n|7|-1", setup: `${FAM}, 5m entry, stop past the sweep, 1.5R`, orderAt: AT - 3600000, entry: 0.097, stop: 0.098, target: 0.0955, result: { exit: "target", R: 1.5, at: AT - 1800000 }, live: { state: "closed", since: AT - 3600000 } });
    expect(await page.evaluate((b) => fetch("/api/lab/findings/import", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(b) }).then((r) => r.status), { findings: [...Object.values(SEED), more], source: "live" })).toBe(200);
    await page.evaluate(() => NexusAlerts.pollLive());
    await expect(page.locator(`#labItems button[data-found-id="${more.id}"]`)).toHaveCount(1);
    await page.locator(`#labItems button[data-found-id="${more.id}"]`).click();
    await expect(page.locator("#labDetail .lab-redo-lines")).toContainText("The window took the London high"); // its full record came
  });

  test("a lost forward trade is in Reviews by itself and its review ends with Keep, Improve or Retire", async ({ page }) => {
    // D157, the trader: "the losing trades should go to review by default ... improve it if it's losing ... remove the losing from detection"
    await home(page); await seed(page);
    const lost = live({ id: "live|ALGO|l|8|-1", setup: `${FAM}, 5m entry, stop past the sweep, 1.5R`, orderAt: AT - 7200000, entry: 0.097, stop: 0.098, target: 0.0955, result: { exit: "stop", R: -1, at: AT - 3600000 }, live: { state: "closed", since: AT - 7200000 } });
    expect(await page.evaluate((b) => fetch("/api/lab/findings/import", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(b) }).then((r) => r.json()), { findings: [...Object.values(SEED), lost], source: "live" })).toMatchObject({ toReview: 1 });
    await page.goto(`/forward/trade/${encodeURIComponent(lost.id)}?asof=${ASOF}`);
    await expect(page.locator("#labFoundOpen")).toHaveText("In review");
    await page.locator("#labFoundOpen").click();
    await expect.poll(() => path(page)).toMatch(/^\/trade\/mine\|/);
    const fate = page.locator(".lab-fate");
    await expect(fate).toContainText(FAM);
    await fate.locator('[data-outcome="improve"]').click();
    await expect(fate.locator('[data-outcome="improve"]')).toHaveAttribute("aria-pressed", "true");
    await page.locator("#labImprove").fill("only with the 4H swing");
    await page.locator("#labImprove").press("Tab");
    await expect.poll(() => page.evaluate(() => fetch("/api/lab/trades").then((r) => r.json()).then((d) => d.trades.map((t) => t.outcome && t.outcome.why).filter(Boolean)))).toEqual(["only with the 4H swing"]);
    await page.locator('.lab-fate [data-outcome="retire"]').click();
    await expect.poll(() => page.evaluate(() => fetch("/api/settings").then((r) => r.json()).then((j) => j.settings.retired))).toEqual([FAM]);
    await expect(page.locator(".lab-fate-say")).toContainText("is retired");
  });

  test("Live's cards hold the windows between the killzones too, in the day's order", async ({ page }) => {
    // D157, the trader: "what about the timing in between? we have trades that are open then"
    await home(page); await seed(page); await home(page);
    await expect(page.locator("#dayKz .kz h3")).toHaveText(["London", "After London", "NY AM", "NY midday", "NY PM", "After NY PM"]);
    await expect(page.locator("#dayKz .kz.gap")).toHaveCount(3);
    await expect(page.locator('#dayKz .kz[aria-label^="After London"] .c')).toContainText("1 in trade"); // the seed's trade of the window after London ("open means they entered")
    await expect(page.locator('#dayKz .kz[aria-label="London"] .c')).toContainText("1 forming"); // the seed's forming one, apart
    // the trades in play on top, the setups forming under them
    await expect(page.locator("#dayTable tr.sec .sec-name")).toHaveText(["In trade", "Forming"]);
    const order = await page.locator("#dayTable tbody tr").evaluateAll((rs) => rs.map((r) => (r.classList.contains("sec") ? r.dataset.sec : r.dataset.id ? r.querySelector(".day-st").textContent.trim() : null)).filter(Boolean));
    expect(order.indexOf("forming")).toBeGreaterThan(order.lastIndexOf("In trade"));
    // the trader: "they're not aligned ... no need to say finished": every card's rows on one line, no Finished
    const rows = await page.locator("#dayKz .kz").evaluateAll((ks) => ks.map((k) => ["h3", ".t", ".c", ".bar"].map((q) => Math.round(k.querySelector(q).getBoundingClientRect().top))));
    for (const r of rows) expect(r).toEqual(rows[0]);
    await expect(page.locator("#dayKz")).not.toContainText("Finished");
    await expect(page.locator("#dayKz .kz .s")).toHaveCount(0); // "I don't need the now in the cards"
    // a trade of today's London window that closed is said on its card; a setup that ended without a trade is not on Live
    const ldn = await page.evaluate(() => NexusKillzones.day(Date.now()).find((w) => w.sess === "London").start);
    const closed = live({ id: "live|ALGO|k|9|-1", kz: "London", setup: `${FAM}, 5m entry, stop past the sweep, 1.5R`, orderAt: ldn + 1800000, entry: 0.097, stop: 0.098, target: 0.0955, result: { exit: "target", R: 1.5, at: ldn + 3600000 }, live: { state: "closed", since: ldn + 1800000 } });
    const ended = live({ id: "live|ALGO|x|10|-1", setup: `${FAM} (forming)`, orderAt: AT, touchAt: AT + 120000, entry: null, stop: null, target: null, live: { state: "forming", since: AT } });
    const post = (b) => page.evaluate((x) => fetch("/api/lab/findings/import", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(x) }).then((r) => r.status), b);
    expect(await post({ findings: [...Object.values(SEED), closed, ended], source: "live" })).toBe(200);
    expect(await post({ findings: [...Object.values(SEED), closed], source: "live" })).toBe(200); // the detector's next run: it ended without a trade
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
    await expect.poll(() => page.locator("#dayNext").textContent(), { timeout: 4000 }).not.toBe(first);
  });

  test("Live shows Catching up only while the server catches up after a start or a wake; leaving the page only asks again; a detector behind says so", async ({ page }) => {
    // D158, the trader: "it shows trades that already closed as still in trade ... no stale information"
    await home(page); await seed(page);
    let st = { detector: true, catchingUp: true, lastRunAt: null };
    await page.route(/\/api\/lab\/findings\?live=1/, async (route) => { const r = await route.fetch(); const j = await r.json(); await route.fulfill({ response: r, json: { ...j, status: st } }); });
    await home(page);
    await expect(page.locator("#dayTable .day-catch")).toHaveText("Catching up"); // no run yet: no time to say
    await expect(page.locator(`#dayTable tr[data-id="${SEED.open.id}"]`)).toHaveCount(0);
    await expect(page.locator("#dayFoot")).toContainText("Catching up");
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
    await page.evaluate(() => TodayView.show());
    await expect(page.locator("#dayFoot .day-behind")).toContainText("Last check");
    await expect(page.locator(`#dayTable tr[data-id="${SEED.open.id}"]`)).toHaveCount(1);
  });

  test("a trade in review says so on its page and its row, Reviews says where it comes from, and it can leave review without leaving Forward", async ({ page }) => {
    // D158, the trader: "the button should indicate it's in review ... remove it from review, not delete the trade ... in review
    // we need to know where it comes from"
    await home(page); await seed(page); await home(page);
    await page.locator("#railForward").click();
    const row = page.locator("#labItems button[data-found-id]").first();
    await expect(row.locator(".lab-inrev-dot")).toHaveCount(0);
    await page.locator("#labFoundTake").click();
    await expect(page.locator("#labFoundOpen")).toHaveText("In review");
    await expect(row.locator(".lab-inrev-dot")).toHaveCount(1);
    await page.evaluate(() => NexusAlerts.pollLive()); // the 30 second refresh keeps it (it used to drop the review link)
    await expect(page.locator("#labFoundOpen")).toHaveText("In review");
    await page.locator("#labFoundOpen").click();
    await expect.poll(() => path(page)).toMatch(/^\/trade\/mine\|/);
    await expect(page.locator('#labItems button[data-trade][aria-current="true"] .lab-origin')).toHaveText("Forward");
    await expect(page.locator("#labUntake")).toHaveText("Remove from review");
    await page.locator("#labUntake").click();
    await expect.poll(() => page.evaluate(() => fetch("/api/lab/trades").then((r) => r.json()).then((d) => d.trades.filter((t) => !t.deletedAt).length))).toBe(0);
    await page.locator("#railForward").click();
    await expect(page.locator("#labItems button[data-found-id]")).toHaveCount(1); // the trade itself stays in Forward
    await expect(page.locator("#labFoundTake")).toHaveText("Add to review");
  });

  test("every line is single: no two borders on top of each other on any page, dialog or scrolled list, at three widths", async ({ page }) => {
    // the trader, 2026-10-19: "make sure there's no double border ... everything has one line of border, top, left, right,
    // bottom, everywhere" (the section rows and the family rows each drew a line on the same pixel)
    await home(page); await seed(page);
    const run = (sel) => page.evaluate(`(${lineAudit.toString()})(${JSON.stringify(sel)})`);
    const bad = {};
    for (const w of [1440, 1024, 390]) {
      await page.setViewportSize({ width: w, height: 900 });
      for (const [url, sel] of [["/", "#dayTab"], ["/forward", "#labTab"], ["/backtest", "#labTab"], ["/reviews", "#labTab"], ["/stats", "#reportsTab"], ["/settings", "#settingsTab"], ["/settings/data", "#settingsTab"], ["/chart", "#chartTab"], ["/backtest/setups", "#setupsTab"]]) {
        await page.goto(`${url}?asof=${ASOF}`); await page.waitForTimeout(700);
        const got = await run(sel); if (got.length) bad[`${url} at ${w}`] = got;
        // scrolled: the sticky rows stacked on each other
        await page.evaluate(() => { for (const el of document.querySelectorAll("#dayTab .tbl-wrap, #labItems")) el.scrollTop = 400; });
        await page.waitForTimeout(150);
        const sc = await run(sel); if (sc.length) bad[`${url} scrolled at ${w}`] = sc;
      }
      await page.goto(`/?asof=${ASOF}`);
      for (const [open, sel] of [["#helpBtn", "#helpDialog"], ["#alertsBtn", "#inboxDlg"], ["#shortcutsBtn", "#shortcutsDialog"]]) {
        await page.locator(open).click(); await page.waitForTimeout(300);
        const got = await run(sel); if (got.length) bad[`${sel} at ${w}`] = got;
        await page.keyboard.press("Escape");
      }
    }
    expect(bad).toEqual({});
  });

});
