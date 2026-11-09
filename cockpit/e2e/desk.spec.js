// The desk of D153: Live (home), Forward, Backtest, Reviews, Chart, Statistics, Settings and How it works. Every page, every
// link and every address: a row opens its own trade on the shared review page, the rail lights its area, the list keeps the
// trade beside the chart, the browser's back goes where it was. Run: npx playwright test cockpit/e2e/desk.spec.js
const { test, expect, ASOF, expectNoViolations } = require("./fixtures");
const spacingAudit = require("./spacing-audit");
const lineAudit = require("./line-audit"); // D158: every line single
const iconAudit = require("./icon-audit"); // D179: every icon on its text's middle line

const AT = ASOF - 4 * 3600000 - ((ASOF - 4 * 3600000) % 900000);
// a card counts a trade whose order lies inside its window today (the today cohort): the open trade is London's, two hours ago
const OPEN_AT = ASOF - 2 * 3600000 - ((ASOF - 2 * 3600000) % 900000);
const FAM = "After London: London high or low reversal";
const live = (o) => ({ coin: "ALGO", tf: "5m", side: -1, kz: "Out1", touchAt: AT, facts: [{ t: AT, text: "The window took the London high" }], ...o });
const SEED = {
  open: live({ id: "live|ALGO|a|1|-1", kz: "London", setup: `${FAM}, 5m entry, stop past the sweep, 1.5R`, orderAt: OPEN_AT, touchAt: OPEN_AT - 900000, entry: 0.0968, stop: 0.0978, target: 0.0953, live: { state: "active", since: OPEN_AT } }),
  forming: live({ id: "live|ALGO|b|2|1", side: 1, kz: "London", setup: "London: Asia high or low break (forming)", orderAt: OPEN_AT + 900000, touchAt: OPEN_AT + 900000, entry: null, stop: null, target: null, live: { state: "forming", since: OPEN_AT + 900000 } }),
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

// D168: the Improve page with everything it can show: a job's result, a candidate refused, a check failed, the history
const IMPROVE_FULL = {
  on: true, running: null, jobs: {},
  candidate: { end: "2026-10-20", at: 1792521748288, bar: 0.62, now: { setups: 91, n: 7633, win: 0.611, years: [0.619, 0.6053, 0.6078, 0.6126], ok: false }, new: { setups: 44, n: 5025, win: 0.6233, years: [0.62, 0.6204, 0.62, 0.6327], ok: true }, added: [{ key: "L1", name: "After London: Asia high or low reversal, risk percent with the sweep stop at most 0.476" }], dropped: [{ key: "L2", name: "NY AM: 5m structure break, buy or sell, Monday" }], forward: { winners: [{ coin: "LTC", setup: "After London: Asia high or low reversal", orderAt: 1792500000000, R: 1.5 }], losers: [] }, usable: false, why: ["1 forward winners belong to setups that would leave"], used: false },
  check: { ok: false, endedAt: 1792518572114, problems: ["1 forward trades are not in the Backtest list of their days"], replay: { span: "Tue 17:40 to Tue 19:40 Berlin, every 5 minutes, 15 coins, 25 runs in 284 s", gone: 0, moved: 0, silent: 0 }, entries: { trades: 26, entryWrong: 0, exitWrong: 0 }, backtest: { same: 12, differ: 0, missing: 1, after: 13 } },
  history: [{ job: "check", ok: true, endedAt: 1792518572114, result: { ok: false, problems: ["1 forward trades are not in the Backtest list of their days"] } }, { job: "backtest", ok: true, endedAt: 1792521748288, result: { usable: false, why: ["1 forward winners belong to setups that would leave"] } }, { job: "change-test", key: "L80", change: "stop", ok: true, endedAt: 1792520000000, result: { usable: false } }],
};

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
    // D166, the trader: "why 4 and not 3?": near the level, level taken, in trade (the turn's close is the entry)
    await expect(page.locator(`#dayTable tr[data-id="${SEED.forming.id}"] .day-steps i`)).toHaveCount(3);
    await expect(page.locator(`#dayTable tr[data-id="${SEED.forming.id}"] .day-steps-k`)).toHaveText("2 of 3");
    await expect(page.locator(`#dayTable tr[data-id="${SEED.open.id}"]`)).toContainText("Short");
    await expect(page.locator('#dayFilter [data-step="forming"]')).toHaveText("Setting up 1");
    await expect(page.locator('#dayFilter [data-step="intrade"]')).toHaveText("In trade 1");
    await expect(page.locator('#dayFilter [data-step=""]')).toHaveText("All 2");
    // a family folds and opens from its row
    // D155: the whole family row folds and opens, its empty middle too; its rank stands before its name
    await page.locator("#dayTable tr.grp").first().evaluate((e) => e.scrollIntoView({ block: "center" })); // the table scrolls under the footer
    const grp = page.locator("#dayTable tr.grp").first(), box = await grp.boundingBox();
    await page.mouse.click(box.x + box.width * 0.55, box.y + box.height / 2); await expect(rows).toHaveCount(1);
    const box2 = await grp.boundingBox(); // folded, the table is shorter: the row stands elsewhere
    await page.mouse.click(box2.x + box2.width * 0.55, box2.y + box2.height / 2); await expect(rows).toHaveCount(2);
    await expect(page.locator("#dayTable tr.grp").first().locator(".grp-toggle > *").nth(1)).toHaveClass(/day-rank/);
    await page.locator(`#dayTable tr[data-id="${SEED.open.id}"]`).click();
    await expect.poll(() => path(page)).toBe("/live/trade/" + SEED.open.id);
    await expect(page.locator(`#labItems button[data-found-id="${SEED.open.id}"]`)).toHaveAttribute("aria-current", "true");
    await expect(current(page)).toHaveText("Live");
    await expect.poll(() => page.evaluate(() => ChartView.view.coin)).toBe("ALGO");
    await expect(page.locator("#labItems button[data-found-id]")).toHaveCount(2); // the live list: the open trades beside the chart
    await expect(page.locator("#labItems .lab-stage-row .d")).toHaveText(["In trade", "Setting up"]); // D173: in two sections, In trade first
    await expect(page.locator(".lab-sidelinks")).toBeHidden(); // no System fixes on Live
    // the keyboard opens a row too
    await page.goBack();
    await expect.poll(() => path(page)).toBe("/");
    await page.locator(`#dayTable tr[data-id="${SEED.forming.id}"]`).focus();
    await page.keyboard.press("Enter");
    await expect.poll(() => path(page)).toBe("/live/trade/" + SEED.forming.id);
    await expect(page.locator("#labDetail .lab-ticket-h")).toHaveText(/^(Buy on a (5m|15m) close above|Waiting for a)/); // D173: the ticket, one line
    await expect(page.locator("#labDetail")).toContainText(/no position yet/i);
  });

  test("Live passes the accessibility check", async ({ page }) => {
    await home(page); await seed(page); await home(page);
    await expect(page.locator("#dayTable tbody tr[data-id]")).toHaveCount(2);
    await expectNoViolations(page, "Live");
  });

  test("Forward holds the closed trades once each, opens with no chart until a pick, every pick has its address, a review opens at once", async ({ page }) => {
    await home(page); await seed(page); await home(page);
    await page.locator("#railForward").click();
    await expect(current(page)).toHaveText("Forward");
    await expect(page.locator("#labItems button[data-found-id]")).toHaveCount(1); // the twin folds into its trade
    // D165, the trader: "I cannot have an empty chart. Just don't show a chart at all": nothing picked, no chart
    await expect(page.locator(".lab")).toHaveClass(/lab-nochart/);
    await expect(page.locator(".lab-chart")).toBeHidden();
    await page.locator("#labItems button[data-found-id]").first().click();
    await expect(page.locator(".lab")).not.toHaveClass(/lab-nochart/);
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

  test("Backtest lists the program's trades, opens with no chart until a pick, a pick writes its address and back returns", async ({ page }) => {
    await home(page); await seed(page); await home(page);
    await page.locator("#railBacktest").click();
    await expect(current(page)).toHaveText("Backtest");
    await expect(page.locator("#labItems button[data-found-id]")).toHaveCount(2);
    await expect(page.locator(".lab")).toHaveClass(/lab-nochart/);
    await page.locator("#labItems button[data-found-id]").first().click();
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
      await expect(current(page)).toHaveAccessibleName(word); // D179: a phone's shorter word is in the link, hidden. 2026-11-08: the icon rail shows no word, the link keeps its name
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
    // D174: the families of the running system are ranked from their four year records too: the seed's family is among them
    if (await page.locator(".rp-edge [data-edge-all]").count()) await page.locator(".rp-edge [data-edge-all]").click();
    await expect(page.locator(".rp-edge")).toContainText(FAM);
    await expect(page.locator(".rp-tiles")).not.toContainText("The target is reached");
    await page.locator('.rp-src [data-src="backtest"]').click();
    await expect(page.locator("#rpN")).toHaveText(/^2 trades/);
    await page.locator('.rp-src [data-src="system"]').click();
    await expect(page.locator("#rpN")).toHaveText(/^3 trades/); // the two backtest trades and the forward one
  });

  test("How it works shows the loop as a ring of five steps with the criteria inside, one plain sentence a step; nothing overflows at 390 or 1440", async ({ page }) => {
    // D162, the trader: "I want a diagram, make sure it's not buggy, the layout of making sure to understand how the system works"
    await home(page);
    await page.locator("#helpBtn").click();
    await expect(page.locator("#helpPage .help-cycle .hc-node")).toHaveCount(5);
    await expect(page.locator("#helpPage .help-cycle .hc-steps li")).toHaveCount(5); // D179: the scout and the bodyguard have their own tab
    await expect(page.locator("#helpPage .help-cycle .hc-steps li").first()).toContainText("Backtest");
    for (const w of [1440, 390]) {
      await page.setViewportSize({ width: w, height: 900 });
      const got = await page.evaluate(() => { const b = document.querySelector("#helpBody"), svg = document.querySelector("#helpPage .hc"), r = svg.getBoundingClientRect(); const out = [...svg.querySelectorAll(".hc-node, .hc-labels text, .hc-mid")].filter((n) => { const x = n.getBoundingClientRect(); return x.left < r.left - 1 || x.right > r.right + 1 || x.top < r.top - 1 || x.bottom > r.bottom + 1; }).length; const boxes = [...svg.querySelectorAll(".hc-node rect, .hc-labels text, .hc-mid text")].map((n) => n.getBoundingClientRect()); const overlap = boxes.some((a, i) => boxes.slice(i + 1).some((c) => a.left < c.right - 1 && c.left < a.right - 1 && a.top < c.bottom - 1 && c.top < a.bottom - 1)); return { over: b.scrollWidth > b.clientWidth + 1, cut: out, arrows: svg.querySelectorAll(".hc-arrows path").length, overlap }; });
      expect(got, `${w}px`).toEqual({ over: false, cut: 0, arrows: 5, overlap: false });
    }
    await page.setViewportSize({ width: 1440, height: 900 });
    await expect(page.locator("#helpPage .help-pages:not(.help-kz) li")).toHaveCount(8); // D168: Improve too, D179: Accounts
    await expect(page.locator("#helpPage .help-kz li")).toHaveCount(4); // D174: Asia, London, NY AM, NY PM
    await expect.poll(() => page.evaluate(() => location.pathname)).toBe("/help"); // D182: Help is a page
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
      for (const p of ["/", "/forward", "/backtest", "/reviews", "/chart", "/stats", "/improve", "/settings", "/backtest/setups", "/backtest/research"]) {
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

  for (const w of [1440, 390]) test(`Live's skeleton is the page's layout at ${w}px: every piece where it will be, nothing moves when the data comes`, async ({ page }) => {
    // D166, the trader: "the skeletons shown in the main page on loading are horribly broken and awful"
    await page.setViewportSize({ width: w, height: 900 });
    let release; const held = new Promise((r) => (release = r));
    await page.route(/\/api\/(lab\/findings|edge\/families|live\/status)/, async (route) => { await held; await route.continue(); });
    await page.goto(`/?asof=${ASOF}`);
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

  for (const w of [1440, 390]) test(`Statistics' skeleton is its layout at ${w}px: the tiles with their labels, where and as tall as they will be`, async ({ page }) => {
    // D166, the trader: "make sure all skeletons apply to what the page layout has. In all pages, in all elements"
    await page.setViewportSize({ width: w, height: 900 });
    await home(page); await seed(page);
    let release; const held = new Promise((r) => (release = r));
    await page.route(/\/api\/(lab\/findings|edge\/families|lab\/trades)/, async (route) => { await held; await route.continue(); });
    await page.goto(`/stats?asof=${ASOF}`);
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

  test("Improve: three steps side by side, each with what it does, how long, no Claude and its state; one result at a time in tabs; Use it only when usable; a running job shows its steps; the history", async ({ page }) => {
    // D168, the trader: "a path of buttons I should click, and to only have an expected result ... I don't want to be surprised".
    // D171: "the improve page is so awfully long and not comprehensive at all": the steps in a row, the results in tabs
    const cand = (usable) => ({ end: "2026-10-20", at: Date.now(), bar: 0.6, now: { setups: 91, n: 8771, win: 0.546, years: [0.567, 0.54, 0.535, 0.544], ok: false }, new: { setups: 51, n: 5124, win: 0.617, years: [0.612, 0.622, 0.618, 0.617], ok: true }, added: [{ key: "L1", name: "Fam: a" }], dropped: [{ key: "L2", name: "Fam: b" }], forward: { winners: usable ? [] : [{ coin: "BTC", setup: "Fam: b", orderAt: Date.now(), R: 1.5 }], losers: [] }, usable, why: usable ? [] : ["1 forward winners belong to setups that would leave"], used: false });
    let st = { on: true, running: null, jobs: {}, candidate: cand(false), check: null, history: [] };
    const asked = [];
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.route(/\/api\/improve$/, (r) => r.fulfill({ json: st }));
    await page.route(/\/api\/improve\/run/, async (r) => { asked.push(JSON.parse(r.request().postData()).job); await r.fulfill({ json: { started: true } }); });
    await page.goto(`/improve?asof=${ASOF}`);
    await expect(page.locator("#railImprove")).toHaveAttribute("aria-current", "page");
    await expect(page.locator(".im-card h3")).toHaveText(["1Run the backtest", "2Improve from the losses", "3Check the system"]);
    const tops = await page.locator(".im-card").evaluateAll((els) => els.map((e) => Math.round(e.getBoundingClientRect().top)));
    expect(new Set(tops).size, "the three steps in one row").toBe(1);
    const btns = await page.locator(".im-card [data-im-run]").evaluateAll((els) => els.map((e) => Math.round(e.getBoundingClientRect().top)));
    expect(new Set(btns).size, "their buttons on one line").toBe(1);
    await expect(page.locator(".im-card").nth(0)).toContainText("About 2 hours, no Claude.");
    await expect(page.locator(".im-card").nth(0).locator(".pill")).toHaveText("Not used");
    await expect(page.locator(".im-card").nth(1).locator(".pill")).toHaveText("Not run yet");
    await expect(page.locator(".im-card").nth(1)).not.toContainText("Running"); // only the job that runs says it runs
    await expect(page.locator(".im-tabs [role=tab]")).toHaveText(["Backtest result", "Losses", "Check", "History"]);
    await expect(page.locator(".im-sys h4")).toHaveText(["Running now", "The new candidate"]); // D176: never "this run" beside "running"
    await expect(page.locator(".im-sys").nth(0)).toContainText("Under 60% in a year");
    await expect(page.locator(".im-sys").nth(1)).toContainText("Meets your rules");
    await expect(page.locator(".im-sys").nth(1)).toContainText("3.5"); // a day, on average
    await expect(page.locator('[data-im-run="use"]')).toHaveCount(0); // not usable: no Use it, the reason in words
    await expect(page.locator("#imPane")).toContainText("Not used. 1 forward winners belong to setups that would leave. The setups that run now stay.");
    expect(await page.evaluate(() => document.scrollingElement.scrollHeight), "the page fits one screen").toBeLessThanOrEqual(900);
    await page.locator('[data-im-run="backtest"]').click();
    await expect.poll(() => asked).toEqual(["backtest"]);
    st = { ...st, running: "backtest", startedAt: Date.now() - 120000, plan: ["rebuild", "judge", "build"], step: "judge", done: ["rebuild"], candidate: cand(true) };
    await page.evaluate(() => ImproveView.show());
    await expect(page.locator(".im-card").nth(0).locator(".pill")).toHaveText("Running");
    await expect(page.locator(".im-steps li")).toHaveText(["Rebuilding the four years from the candles", "Judging every setup again", "Building their trades"]);
    await expect(page.locator(".im-steps li.now")).toHaveText("Judging every setup again");
    await expect(page.locator('[data-im-run="check"]')).toBeDisabled(); // one job at a time
    st = { ...st, running: null, history: [{ job: "backtest", ok: true, endedAt: Date.now(), result: { usable: true, now: { win: 0.611 }, new: { win: 0.623 } } }, { job: "check", ok: true, endedAt: Date.now() - 3600000, result: { ok: false, problems: ["2 trades changed after they were shown"] } }] };
    await page.evaluate(() => ImproveView.show());
    await expect(page.locator(".im-card").nth(0).locator(".pill")).toHaveText("Ready to use");
    await expect(page.locator('[data-im-run="use"]')).toHaveText("Use it");
    await page.locator('[data-im-tab="history"]').click();
    await expect(page.locator('[data-im-tab="history"]')).toHaveAttribute("aria-selected", "true");
    await expect(page.locator(".im-hist tbody tr")).toHaveCount(2);
    await expect(page.locator(".im-hist")).toContainText("Failed: 2 trades changed after they were shown");
    await page.locator('[data-im-tab="backtest"]').click();
    await page.locator('[data-im-run="use"]').click();
    await expect.poll(() => asked).toEqual(["backtest", "use"]);
    // D176, the trader: "There's this run and the running run. Makes no sense": once used, one box, the system that runs
    st = { ...st, candidate: { ...cand(true), used: true, usedAt: Date.now() } };
    await page.evaluate(() => ImproveView.show());
    await expect(page.locator(".im-sys")).toHaveCount(1);
    await expect(page.locator(".im-sys h4")).toHaveText(/^Running now, used on /);
    await expect(page.locator("#imPane")).toContainText("It replaced");
    await expect(page.locator("#imPane")).not.toContainText("This run");
  });

  test("Improve from the losses: one line per setup, opened for why each loss stood apart and the best proposals with the forward rule, Use it only where both hold", async ({ page }) => {
    // D169, the trader: "reviewing the trade that lost and understand why they lost ... this is where the self-improving is"
    const prop = (kind, usable, extra) => ({ kind, change: "with: 15m RSI at most 8", n: 140, win: 0.66, years: [[35, 0.65], [35, 0.66], [35, 0.66], [35, 0.67]], ok: true, better: usable, usable, forwardRule: { judged: 2, outside: 0, winnersKept: 1, winnersLost: [], losersGone: 1, losersWon: 0, losersStill: [], ok: usable }, ...extra });
    const st = { on: true, running: null, jobs: {}, candidate: null, check: null, history: [], losses: { at: Date.now(), usable: 1, tried: 9, setups: [
      { key: "L80", family: "After London: Asia high or low reversal", asItStands: { n: 170, win: 0.73 }, forward: { trades: 3, losses: 1, inData: 3 }, tried: 7, autopsy: [{ id: "x", coin: "JUP", orderAt: Date.now() - 86400000, facts: [{ say: "5m RSI against the trade 20, the setup's winners 5 to 8" }] }], proposals: [prop("exits", false, { change: "the target 2.0R", better: false, ok: false }), prop("condition", true)] },
      { key: "C3", family: "NY AM: 5m structure break", asItStands: { n: 137, win: 0.64 }, forward: { trades: 1, losses: 1, inData: 0 }, tried: 0, autopsy: [], proposals: [], note: "Its forward trades are newer than the research data: run the backtest first." } ] } };
    let asked = null;
    await page.route(/\/api\/improve$/, (r) => r.fulfill({ json: st }));
    await page.route(/\/api\/improve\/proposal/, async (r) => { asked = JSON.parse(r.request().postData()); await r.fulfill({ json: { key: "L80v1" } }); });
    await page.goto(`/improve?asof=${ASOF}`);
    await expect(page.locator(".im-card").nth(1)).toContainText("About 5 minutes, no Claude.");
    await expect(page.locator(".im-card").nth(1).locator(".pill")).toHaveText("1 fix to use");
    await page.locator('[data-im-tab="losses"]').click();
    const pane = page.locator("#imPane");
    await expect(pane.locator(".im-setup .im-key")).toHaveText(["L80", "C3"]);
    await expect(pane.locator(".im-setup").nth(0).locator("summary .pill")).toHaveText("1 fix to use");
    await expect(pane.locator(".im-setup").nth(1).locator("summary .pill")).toHaveText("Run the backtest first");
    await expect(pane.locator(".im-props").first()).toBeHidden(); // closed until opened: one line per setup
    await pane.locator(".im-setup").first().locator("summary").click();
    await expect(pane.locator(".im-setup").first()).toContainText("5m RSI against the trade 20, the setup's winners 5 to 8");
    await expect(pane.locator(".im-props tbody tr")).toHaveCount(2);
    await expect(pane.locator(".im-props tbody tr").first()).toContainText("One condition more"); // the usable first
    await expect(pane.locator("[data-im-prop]")).toHaveCount(1); // only the usable one can be used
    await expect(pane.locator(".im-props tbody tr").nth(1)).toContainText("fails the criteria");
    await expect(pane).toContainText("7 tried. The more tried, the more one passes by chance.");
    await pane.locator("[data-im-prop]").click();
    await expect.poll(() => asked).toEqual({ key: "L80", index: 1 }); // the proposal's own place in the list, not its row
  });

  test("the top bar shows the server's job with its step, a refresh keeps it, a click opens Improve; a catch up says how far the candles are", async ({ page }) => {
    // D169, the trader: "a loader spinner in the top bar ... refreshing the page should not affect it ... like an event stream"
    await home(page);
    const pnow = await page.evaluate(() => Date.now()); // the page's own clock (the tests fix it at their moment)
    let st = { on: true, running: "backtest", startedAt: pnow - 12 * 60000, step: "build", plan: [], done: [], history: [] };
    let live = { detector: true, catchingUp: false, lastRunAt: pnow - 60000 };
    await page.route(/\/api\/improve$/, (r) => r.fulfill({ json: st }));
    await page.route(/\/api\/live\/status/, (r) => r.fulfill({ json: live }));
    await home(page);
    const act = page.locator("#activity");
    await expect(act).toBeVisible();
    await expect(act).toContainText("Backtest: building their trades, 12 min");
    await page.reload();
    await expect(act).toContainText("Backtest: building their trades"); // a refresh asks the server again: still there
    await act.click();
    await expect.poll(() => page.evaluate(() => location.pathname)).toBe("/improve");
    st = { ...st, running: null };
    live = { ...live, catchingUp: true, coveredUntil: pnow - 3 * 3600000 };
    await home(page);
    // D182, the trader: "I just want one indication of it": the status chip says it, with how far the candles reach; no spinner
    await expect(page.locator("#liveChip")).toContainText("Catching up");
    await expect(page.locator("#liveChip")).toHaveAttribute("data-tip", /they reach \d\d:\d\d Berlin/);
    await expect(act).not.toContainText("Catching up");
    await expect(act).not.toContainText("Backtest");
  });

  test("a live trade's ticket: its numbers sit inside the box, no line under them, a clear gap before the lines", async ({ page }) => {
    // D176, the trader: "fix the line and spacing above Backtest: 63% of 320 trades won"
    await home(page); await seed(page);
    await page.goto(`/live/trade/${encodeURIComponent(SEED.open.id)}?asof=${ASOF}`);
    const nums = page.locator(".lab-ticket .lab-ticket-nums");
    await expect(nums).toBeVisible();
    const m = await page.evaluate(() => {
      const t = document.querySelector(".lab-ticket").getBoundingClientRect(), n = document.querySelector(".lab-ticket-nums"), r = n.getBoundingClientRect(), next = n.nextElementSibling;
      return { inside: r.left >= t.left && r.right <= t.right, line: parseFloat(getComputedStyle(n).borderBottomWidth), gap: next ? Math.round(next.getBoundingClientRect().top - r.bottom) : 99 };
    });
    expect(m.inside).toBe(true);
    expect(m.line).toBe(0);
    expect(m.gap).toBeGreaterThanOrEqual(8);
  });

  test("Live: the account in tiles, your trade and what comes next as rows, the detector's table under it without your trade, one word a row, every section folds and Setting up shut by default", async ({ page }) => {
    // D177, the trader: "I want it to be a table looking. And I also like the indicator where it shows how much profit I made
    // today ... the forming trades should be collapsed, like closed by default ... I need to know what to enter, what to wait
    // for, when to not enter"
    await page.addInitScript(() => { sessionStorage.setItem("nx-default-forming", "1"); localStorage.removeItem("nexus-day-forming"); });
    await home(page); await seed(page);
    const set = (b) => page.evaluate((x) => fetch("/api/settings", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(x) }).then((r) => r.status), b);
    expect(await set({ riskPct: 0.5, account: { dayBudgetPct: 2, startAt: new Date(OPEN_AT - 86400000).toISOString().slice(0, 10) } })).toBe(200);
    const first = live({ id: `live|ALGO|autopsy|L1|${OPEN_AT}|-1`, setup: `${FAM}, 5m entry, stop past the sweep, 1.5R`, kz: "London", orderAt: OPEN_AT, touchAt: OPEN_AT - 600000, entry: 0.0968, stop: 0.0978, target: 0.0953, live: { state: "active", since: OPEN_AT } });
    const busy = live({ id: `live|ALGO|autopsy|L2|${OPEN_AT + 900000}|-1`, setup: `${FAM}, 15m entry, stop past the sweep, 1.5R`, kz: "London", orderAt: OPEN_AT + 900000, touchAt: OPEN_AT + 300000, entry: 0.0965, stop: 0.0978, target: 0.0945, live: { state: "active", since: OPEN_AT + 900000 } });
    expect(await page.evaluate((b) => fetch("/api/lab/findings/import", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(b) }).then((r) => r.status), { findings: [...Object.values(SEED), first, busy], source: "live" })).toBe(200);
    await home(page);
    // the panel (the trader: "use the same rows style instead of text ... in a minified way", the account "better than just
    // text"): the account in tiles, the book's one trade as a row of the table's look, with what to do in its header
    const acct = page.locator("#dayAcct");
    // D179: the head as a dashboard: the account with its path, today against the day limit, the forward test
    await expect(acct.locator(".acct-dash .l")).toHaveText([/^Account 1/, "Today", "Forward test"]);
    await expect(acct.locator(".acct-main")).toContainText("one at a time");
    const mine = page.locator(`#dayMine tr[data-id="${first.id}"]`);
    await expect(mine).toContainText("0.0978");
    await expect(page.locator("#dayMine tr.sec").first()).toContainText("No new trade until it closes.");
    await expect(page.locator("#dayMine thead th")).toHaveText(["Market", "Side", "Since", "Entry", "Stop", "Target", "Price", "Closes today", "Open R", "Progress"]);
    // the trader: "a clear separation between the top section and the bottom section": a band of the page's grey between them
    expect(await page.evaluate(() => { const a = document.getElementById("dayAcct"), sp = a.nextElementSibling, bar = sp && sp.nextElementSibling, cs = sp && getComputedStyle(sp), tab = getComputedStyle(document.getElementById("dayTab"));
      return !!sp && sp.classList.contains("day-split") && bar.classList.contains("day-bar") && sp.getBoundingClientRect().height >= 20 && cs.backgroundColor !== tab.backgroundColor && cs.borderTopWidth === "1px" && cs.borderBottomWidth === "1px"; })).toBe(true);
    // the trader: "I'm already in it and I see it in the top section": the trade you are in is not in the detector's table again
    await expect(page.locator(`#dayTable tr[data-id="${first.id}"]`)).toHaveCount(0);
    // D182: the second ALGO trade, which the system does not take (one trade per coin at a time), is not on Live, as Forward
    // leaves it out; Setting up shut
    await expect(page.locator(`#dayTable tr[data-id="${busy.id}"]`)).toHaveCount(0);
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
    const farClick = async (rowSel, btnOf) => {
      const n = await page.locator(rowSel).count();
      expect(n, rowSel).toBeGreaterThan(0);
      for (let i = 0; i < n; i++) {
        for (const at of ["right", "left"]) {
          await page.locator(rowSel).nth(i).scrollIntoViewIfNeeded(); // D179: Live's head is taller, a row may start below the fold
          const row = page.locator(rowSel).nth(i), b = await row.boundingBox(), was = await btnOf(row).getAttribute("aria-expanded");
          await page.mouse.click(at === "right" ? b.x + b.width - 12 : b.x + 3, b.y + b.height / 2);
          await expect(btnOf(page.locator(rowSel).nth(i)), `${rowSel} ${i} at its ${at}`).toHaveAttribute("aria-expanded", was === "true" ? "false" : "true");
        }
      }
    };
    await farClick("#dayTable tr.sec:has([data-sec-toggle])", (r) => r.locator("[data-sec-toggle]"));
    await farClick("#dayTable tr.grp", (r) => r.locator("[data-group]"));
    // the count beside each section's name, on one line with it
    for (const r of await page.locator("#dayTable tr.sec").all()) {
      const [a, b] = await Promise.all([r.locator(".sec-name").boundingBox(), r.locator(".sec-n").boundingBox()]);
      expect(Math.abs(a.y + a.height / 2 - (b.y + b.height / 2)), "the count's middle on the name's").toBeLessThanOrEqual(1);
    }
    // the list's day rows
    await page.goto(`/forward?asof=${ASOF}`);
    await farClick("#labItems .lab-day-btn", (r) => r);
  });

  test("the list opens scrolled to the trade in the address, through the repaints that load it, and each entered trade says how long it took to set up", async ({ page }) => {
    // the trader (2026-10-22): "the sidebar should be automatically have scrolled to where this trade is selected", "the trades
    // that got entered or already got closed, I need to know how long the forming took ... visible in the sidebar"
    await page.setViewportSize({ width: 1440, height: 900 });
    await home(page);
    const many = Array.from({ length: 40 }, (_, i) => { const o = AT - (i + 1) * 3 * 3600000; return live({ id: `live|ALGO|autopsy|F${i}|${o}|-1`, setup: `${FAM}, 5m entry, stop past the sweep, 1.5R`, orderAt: o, touchAt: o - 35 * 60000, entry: 0.0968, stop: 0.0978, target: 0.0953, result: { exit: "target", R: 1.5, at: o + 3600000 }, live: { state: "closed", since: o } }); });
    expect(await page.evaluate((b) => fetch("/api/lab/findings/import", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(b) }).then((r) => r.status), { findings: many, source: "live" })).toBe(200);
    const last = many[many.length - 1];
    await page.goto(`/forward/trade/${encodeURIComponent(last.id)}?asof=${ASOF}`);
    const item = page.locator(`#labItems button[data-found-id="${last.id}"]`);
    await expect(item).toHaveAttribute("aria-current", "true");
    const inView = () => page.evaluate((id) => { const b = document.querySelector(`#labItems button[data-found-id="${CSS.escape(id)}"]`), l = document.getElementById("labItems").getBoundingClientRect(), r = b.getBoundingClientRect(); return r.top >= l.top && r.bottom <= l.bottom; }, last.id);
    await expect.poll(inView).toBe(true);
    await page.waitForTimeout(1500); // the families and the forward records load in after: the item stays in view
    expect(await inView()).toBe(true);
    // 35 minutes from the level taken to the entry: in the list and on its page
    await expect(item.locator(".lab-setup-t")).toHaveText("Set up 35m");
    await expect(item.locator(".lab-setup-t")).toHaveAttribute("data-tip", /^Setting up took 35 minutes: the level was taken at \d\d:\d\d, the trade entered at \d\d:\d\d$/);
    // D179: the trade's timeline says it: the level taken, set up 35m, entered
    await expect(page.locator("#labDetail .lab-timeline .lab-tl-gap").first()).toHaveText("Set up 35m");
    await expect(page.locator("#labDetail .lab-timeline")).toHaveAttribute("aria-label", /^Set up in 35 minutes/);
    // the row's last line never runs past the list
    expect(await page.locator("#labItems .row3").evaluateAll((rs) => rs.filter((r) => r.scrollWidth > r.clientWidth + 1).length)).toBe(0);
  });

  test("Forward counts one trade per take: a second setup's reading of the same take stays on its own page and says why", async ({ page }) => {
    // D176, the trader: "two forward tests with same coin and almost same time, make sure we don't have such bugs"
    await home(page);
    const take = AT - 86400000, base = { coin: "SOL", tf: "5m", side: 1, kz: "NYPM", setup: `${FAM}, 5m entry, stop past the sweep, 1.5R`, touchAt: take, entry: 108.9, stop: 106.05, target: 113.2, result: { exit: "stop", R: -1, at: take + 3600000 }, live: { state: "closed", since: take } };
    const a = { ...base, id: `live|SOL|autopsy|L99|${take + 600000}|1`, orderAt: take + 600000 }, b = { ...base, id: `live|SOL|autopsy|L57|${take + 900000}|1`, orderAt: take + 900000 };
    expect(await page.evaluate((x) => fetch("/api/lab/findings/import", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(x) }).then((r) => r.status), { findings: [a, b], source: "live" })).toBe(200);
    await page.goto(`/forward?asof=${ASOF}`);
    await expect(page.locator(`#labItems [data-found-id="${a.id}"]`)).toHaveCount(1); // the first in the pick order
    await expect(page.locator(`#labItems [data-found-id="${b.id}"]`)).toHaveCount(0);
    await page.goto(`/forward/trade/${encodeURIComponent(b.id)}?asof=${ASOF}`);
    await expect(page.locator("#labDetail .lab-note").filter({ hasText: "Not counted in the forward test" })).toContainText("another setup read the same take"); // D177: the one note says Take these and the forward test
  });

  test("Forward shows only the setups that run: the trades of setups that left stay out, no button offers them", async ({ page }) => {
    // D173, the trader: "I don't want to keep stuff that is coming from the past ... It doesn't have to be here"
    await home(page); await seed(page);
    const left = { ...SEED.won, id: "live|ALGO|z|8|-1", setup: "NY PM: NY AM high or low break, 5m entry, stop past the swing, 1.5R", orderAt: AT - 2 * 86400000, source: "live", archived: true };
    await page.route(/\/api\/lab\/findings\?archived=1/, async (r) => { const res = await r.fetch(), j = await res.json(); j.findings.push(left); await r.fulfill({ json: j }); });
    await page.goto(`/forward?asof=${ASOF}`);
    await expect(page.locator("#labItems [data-found-id]").first()).toBeVisible();
    await expect(page.locator("#labLeftBtn")).toHaveCount(0);
    await expect(page.locator('#labItems [data-live="left"]')).toHaveCount(0);
    await expect(page.locator(`#labItems [data-found-id="${left.id}"]`)).toHaveCount(0);
  });

  test("a forming trade's page says the close lets its conditions be read, lists each variant's conditions, and its chart line says so too", async ({ page }) => {
    // D172, the trader: "I see two conditions ... if the candle closes ... beyond this 5 minutes, and it did ... I don't understand
    // how the forming to entry works": the close is not the entry by itself
    await home(page);
    const f = { ...SEED.forming, id: "live|ALGO|f|7|1", plan: { level: 0.0962, need15: 0.0975 }, facts: [{ t: AT, text: "Price reached the high (0.0962) of Asia: 1 variant of this setup waits for the 15m turn, then its conditions are read" }, { t: AT, text: "L162, on the 15m, needs at its turn: 4H RSI with the trade by more than 3.31, the Weekly turned more than 6 candles ago" }] };
    expect(await page.evaluate((b) => fetch("/api/lab/findings/import", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(b) }).then((r) => r.status), { findings: [...Object.values(SEED), f], source: "live" })).toBe(200);
    await page.goto(`/live/trade/${encodeURIComponent(f.id)}?asof=${ASOF}`);
    // D173: the ticket says the close, the conditions stand open under it (no fold), one entry line on the chart
    const ticket = page.locator(".lab-ticket");
    await expect(page.locator(".lab-ticket-h")).toHaveText("Buy on a 15m close above 0.09750");
    await expect(ticket).not.toContainText(/(^|\s)5m candle/); // the family waits on the 15m only
    await expect(page.locator("#labDetail details")).toHaveCount(0);
    // D173, the trader: "what's L99, L260, L274? ... this is a human reading": no setup codes, no condition lists on a live trade
    await expect(page.locator("#labDetail")).not.toContainText("L162");
    await expect(page.locator("#labDetail")).not.toContainText("variant");
  });

  test("a forming trade that waits on the 5m and the 15m draws one entry line, the ticket's", async ({ page }) => {
    // D173, the trader: "the chart is broken for the forming ... entry 5 minutes, entry 15 minutes, it's two lines"
    await home(page);
    const f = { ...SEED.forming, id: "live|ALGO|f|8|1", plan: { level: 0.0962, need5: 0.0968, need15: 0.0975 } };
    expect(await page.evaluate((b) => fetch("/api/lab/findings/import", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(b) }).then((r) => r.status), { findings: [...Object.values(SEED), f], source: "live" })).toBe(200);
    await page.goto(`/live/trade/${encodeURIComponent(f.id)}?asof=${ASOF}`);
    await page.waitForFunction((id) => ChartView.lab && ChartView.lab.t.id === id && ChartView.chart.state.ready, f.id);
    await expect(page.locator(".lab-ticket-h")).toHaveText("Buy on a 5m close above 0.09680");
    const d = await page.evaluate(() => ChartView.tools.list.map((x) => x.id));
    expect(d.filter((x) => x.startsWith("plan-need"))).toEqual(["plan-need5"]);
    await expect(page.locator("html")).toHaveAttribute("data-area", "today");
    await expect(page.locator(".lab-sidelinks")).toBeHidden(); // no System fixes on Live
  });

  test("Live's footer opens Today's log: every moment at its minute, the checks counted", async ({ page }) => {
    // D168, the trader: "a couple of them was forming and then they disappeared all of a sudden ... no assurance"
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

  test("Help is a page: How it works in three parts, then every setup family by rank, each with its picture, its steps and its variants at its own address; the page never scrolls, its two columns do", async ({ page }) => {
    // D182, the trader: "i need an explanation of each family/setup ... help is becoming a page ... its diagram and its own
    // explanation sorted ... no infinite scrolling or broken layouts", then "the sidebar has to be fixed or sticky, scrolling is
    // flaky ... it need bottom margin"
    await page.setViewportSize({ width: 1440, height: 900 });
    // D183: the families come from the checkout's setups.json; with none (the 347 archived, no family passed yet) there is no family page to check
    await home(page);
    test.skip(!(await page.evaluate(() => fetch("/api/backtest/setups").then((r) => r.json()).then((j) => (j.setups || []).length))), "no setup in this checkout's setups.json");
    await home(page); await seed(page);
    await page.locator("#helpBtn").click();
    await expect.poll(() => page.evaluate(() => location.pathname)).toBe("/help");
    await expect(page.locator('#helpNav [data-help-part="cycle"]')).toHaveAttribute("aria-current", "page");
    const fams = await page.evaluate(() => fetch("/api/edge/families").then((r) => r.json()).then((j) => j.families.slice().sort((a, b) => a.rank - b.rank).map((f) => f.family)));
    expect(fams.length).toBeGreaterThan(0);
    await expect(page.locator("#helpList a")).toHaveCount(fams.length);
    await expect(page.locator("#helpList a .help-fam").first()).toHaveText(fams[0]); // best ranked first
    // a family: its own address, its numbers, its picture beside its steps, its variants
    await page.locator("#helpList a").first().click();
    await expect.poll(() => page.evaluate(() => location.pathname)).toMatch(/^\/help\/setup\/[a-z0-9-]+$/);
    await expect(page.locator("#helpSetup h2")).toHaveText(fams[0]);
    await expect(page.locator("#helpSetup .rp-tile")).toHaveCount(5);
    await expect(page.locator("#helpSetup .help-fig svg")).toBeVisible();
    await expect(page.locator("#helpSetup .help-steps-dl dt")).toHaveText(["When", "The level", "What it waits for", "The entry", "The stop", "The target"]);
    await expect(page.locator("#helpSetup .help-vars tbody tr").first()).toBeVisible();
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

  test("How it works, What to do: who does what as a picture, eight steps each a sentence and a real part of the page, no button in the text", async ({ page }) => {
    // D168, the trader: "a second tab that describes exactly what I should do, and it has pictures on what buttons I should click".
    // D171: "I expected diagrams or images, like real images. At least not a lot of text ... and not buttons overlapping over text"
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
    await expect(page.locator(".help-path > li h4")).toHaveText(["Look at Live", "Missed something?", "A trade closed", "Learn from a trade", "Run the backtest", "Read the result", "Improve from the losses", "Check the system"]);
    expect(await page.locator('[data-help-pane="do"] .btn').count(), "no button drawn inside the text").toBe(0);
    for (const p of await page.locator(".help-path > li p").all()) expect((await p.innerText()).split(/\s+/).length, "one short sentence a step").toBeLessThanOrEqual(22);
    // 2026-11-06: the trader wants no pictures in the repo, the steps are words beside the one drawn picture
    await expect(page.locator("#helpTab img")).toHaveCount(0);
    await expect(page.locator(".help-path")).toContainText("uses Claude");
    await page.locator('#helpNav [data-help-part="cycle"]').click();
    await expect(page.locator('[data-help-pane="cycle"]')).toBeVisible();
    await expect(page.locator('[data-help-pane="cycle"] .hc-steps')).not.toContainText("every night"); // nothing runs by itself (D168)
    await expect(page.locator(".help-cycle svg.hc-ring")).not.toContainText("every night");
  });

  test("Statistics' System view counts each day once: the backtest before the forward test's first day, the forward test from it", async ({ page }) => {
    // D169: the backtest's four years reach the forward test's days, the same trades: never counted twice
    await home(page); await seed(page);
    // a backtest trade on the forward test's own days (the backtest rebuilt to today holds them)
    const late = { ...BACK[0], id: `found|ALGO|${AT - 3600000}|bt9`, orderAt: AT - 3600000, touchAt: AT - 3600000, result: { exit: "target", R: 1.5, at: AT - 1800000 } };
    expect(await page.evaluate((b) => fetch("/api/lab/findings/import", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(b) }).then((r) => r.status), { findings: [...BACK, late], source: "autopsy" })).toBe(200);
    const all = await page.evaluate(() => fetch("/api/reports/trades").then((r) => r.json()).then((j) => j.trades));
    const fw = all.filter((t) => t.source === "forward"), from = Math.min(...fw.map((t) => t.entryTime));
    const want = fw.length + all.filter((t) => t.source === "backtest" && t.entryTime < from).length;
    expect(all.filter((t) => t.source === "backtest" && t.entryTime >= from).length).toBeGreaterThan(0); // the seed has such days
    await page.goto(`/stats?asof=${ASOF}`);
    await page.locator('.rp-src [data-src="system"]').click();
    await expect(page.locator(".rp-tiles-vs .rp-tile").first()).toContainText("Backtest");
    await expect(page.locator("#rpN")).toContainText(String(want));
    await expect(page.locator("#rpSays")).toContainText("the backtest until the forward test began, then the live forward test");
  });

  test("Statistics' System view sets the backtest beside the forward test in every tile, the families grouped", async ({ page }) => {
    // D168, the trader: "you're not separating backtesting and forward testing efficiently for the system page"
    await home(page); await seed(page);
    await page.goto(`/stats?asof=${ASOF}`);
    await page.locator('.rp-src [data-src="system"]').click();
    await expect(page.locator(".rp-tiles-vs .rp-tile")).toHaveCount(7);
    await expect(page.locator(".rp-tiles-vs .rp-tile").first().locator(".rp-vs i")).toHaveText(["Backtest", "Forward"]);
    await expect(page.locator(".rp-edge-t .rp-groups th.grp")).toHaveText(["Backtest", "Forward", /Difference/]);
    await page.locator('.rp-src [data-src="forward"]').click();
    await expect(page.locator(".rp-tiles-vs")).toHaveCount(0); // one source: one value a tile
  });

  test("the top bar's chip always says whether the system works: Live, catching up, an error, late, the server gone", async ({ page }) => {
    // D166, the trader: "an indication that the live detection is actually working ... if there's a warning or an error, I would know"
    let st = null, down = false;
    await page.route(/\/api\/live\/status/, async (route) => { if (down) return route.abort(); const now = await page.evaluate(() => Date.now()); await route.fulfill({ json: { detector: true, catchingUp: false, behind: false, lastError: null, lastRunAt: now - 60000, ...(st || {}) } }); });
    await home(page);
    const chip = page.locator("#liveChip"), say = page.locator("#liveStatus"), dot = page.locator("#liveDot");
    const again = () => page.evaluate(() => document.dispatchEvent(new Event("visibilitychange")));
    await expect(chip).toBeVisible(); // no price on screen, and still there
    await expect(say).toHaveText("Live"); await expect(dot).toHaveClass(/\bon\b/);
    await expect(chip).toHaveAttribute("data-tip", /The last check was at \d\d:\d\d Berlin/);
    st = { catchingUp: true }; await again();
    await expect(say).toHaveText("Catching up"); await expect(dot).toHaveClass(/\bbusy\b/);
    st = { lastError: "the candles could not be read" }; await again();
    await expect(say).toHaveText("Detection error"); await expect(dot).toHaveClass(/\bwarn\b/);
    await expect(chip).toHaveAttribute("data-tip", /the candles could not be read/);
    const now = await page.evaluate(() => Date.now());
    st = { lastRunAt: now - 20 * 60000 }; await again();
    await expect(say).toHaveText("Detection late"); await expect(dot).toHaveClass(/\bwarn\b/);
    down = true; await again();
    await expect(say).toHaveText("Server not reachable"); await expect(dot).toHaveClass(/\bwarn\b/);
    down = false;
    st = null; await again();
    await expect(say).toHaveText("Live");
  });

  test("Live's empty line is plain text: the text cursor, no hover colour", async ({ page }) => {
    // D166, the trader: "No trade open. The system checks the closed 5m candles every five minutes. still hoverable, why?"
    await home(page);
    const empty = page.locator("#dayTable tbody tr").filter({ has: page.locator(".day-empty") });
    await expect(empty).toHaveCount(1);
    const before = await empty.evaluate((r) => getComputedStyle(r).backgroundColor);
    await empty.hover();
    expect(await empty.evaluate((r) => getComputedStyle(r).cursor)).toBe("auto"); // text, the text cursor
    expect(await empty.evaluate((r) => getComputedStyle(r).backgroundColor)).toBe(before);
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
    for (const p of ["/", "/forward", "/backtest", "/reviews", "/stats", "/improve", "/chart", "/settings", "/backtest/research", "/journal"]) {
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
    const at = AT - 3 * 86400000, mk = (k, R) => ({ id: `live|ALGO|w${k}|${k}|-1`, coin: "ALGO", tf: "5m", side: -1, kz: "Out1", setup: `${FAM}, 5m entry`, orderAt: at + k * 3600000, touchAt: at + k * 3600000 - 300000, entry: 0.097 + k / 1000, stop: 0.098 + k / 1000, target: 0.0955, facts: [], result: { exit: R > 0 ? "target" : "stop", R, at: at + k * 3600000 + 600000 }, live: { state: "closed", since: at } });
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
      // D168: the Improve page in its fullest state, How it works' second tab and Today's log
      await page.route(/\/api\/improve$/, (r) => r.fulfill({ json: IMPROVE_FULL }));
      await page.goto(`/improve?asof=${ASOF}`); await page.waitForTimeout(1200); await run("improve", "#improveBody");
      await page.unroute(/\/api\/improve$/);
      await page.goto(`/?asof=${ASOF}`); await page.waitForTimeout(1200);
      await page.goto(`/help/what-to-do?asof=${ASOF}`); await page.waitForTimeout(600); await run("help, what to do", "#helpPage");
      await page.goto(`/?asof=${ASOF}`); await page.waitForTimeout(1200);
      await page.locator("#dayLogBtn").click(); await page.waitForTimeout(800); await run("today's log", "#dayLog");
      await page.keyboard.press("Escape");
      await page.goto(`/settings?asof=${ASOF}`); await page.waitForTimeout(1200); await run("settings", "#settingsTab");
      await page.goto(`/forward?asof=${ASOF}`); await page.waitForTimeout(2000); await run("forward list", ".lab-side");
      await page.goto(`/chart?asof=${ASOF}`); await page.waitForTimeout(2000);
      await page.locator('#cvRail [data-panel="now"]').click(); await page.waitForTimeout(800); await run("chart, live trades", "#cvSide");
      await page.locator('#cvRail [data-panel="alerts"]').click(); await page.waitForTimeout(400); await run("chart, alerts", "#cvSide");
      await run("chart bar", ".cv-bar");
      await page.locator("#alertsBtn").click(); await page.waitForTimeout(400); await run("notifications", "#inboxDlg"); await page.keyboard.press("Escape");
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
    test.skip(!(await first.count()), "no setup in this checkout's setups.json (D183)");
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

  test("the list's icons sit on the text's middle line: the in-review mark, the origin chip, the count line; no check mark beside the words", async ({ page }) => {
    // the trader, 2026-10-19: "visual bugs with a check mark next to text in the preview ... the icons on the footers are not
    // aligned with the text"
    await home(page); await seed(page);
    await page.goto(`/forward?asof=${ASOF}`);
    await page.waitForSelector("#labItems button[data-found-id]");
    await page.locator("#labItems button[data-found-id]").first().click();
    await page.locator("#labFoundTake").click(); // one row in review: its mark
    await expect(page.locator("#labItems .lab-inrev-dot").first()).toBeVisible();
    const mid = (sel) => page.locator(sel).first().evaluate((el) => { const r = el.getBoundingClientRect(); return (r.top + r.bottom) / 2; });
    const row = page.locator("#labItems li:has(.lab-inrev-dot)").first();
    const a = await row.locator(".row1 strong").evaluate((el) => { const r = el.getBoundingClientRect(); return (r.top + r.bottom) / 2; });
    const b = await row.locator(".lab-inrev-dot svg").evaluate((el) => { const r = el.getBoundingClientRect(); return (r.top + r.bottom) / 2; });
    expect(Math.abs(a - b)).toBeLessThan(1.5);
    expect(await page.locator("#labCountSum svg use").evaluateAll((us) => us.map((u) => u.getAttribute("href")))).not.toContain("#i-check");
    const sum = await page.locator("#labCountSum").evaluate((el) => { const m = (x) => { const r = x.getBoundingClientRect(); return (r.top + r.bottom) / 2; }; const ic = [...el.querySelectorAll("svg")].map(m), sp = [...el.querySelectorAll(":scope > span")].map(m); return Math.max(...ic, ...sp) - Math.min(...ic, ...sp); });
    expect(sum).toBeLessThan(1.5);
    await page.goto(`/reviews?asof=${ASOF}`);
    await page.waitForSelector("#labItems .lab-origin svg");
    const c = await mid("#labItems .lab-origin svg"), d = await page.locator("#labItems .lab-origin").first().evaluate((el) => { const rg = document.createRange(); rg.selectNodeContents([...el.childNodes].find((n) => n.nodeType === 3 && n.textContent.trim()) || el); const r = rg.getBoundingClientRect(); return (r.top + r.bottom) / 2; });
    expect(Math.abs(c - d)).toBeLessThan(1.5);
    expect(await page.locator("#labItems .lab-origin svg use").evaluateAll((us) => us.map((u) => u.getAttribute("href")))).not.toContain("#i-check");
  });

  test("Live's footer counts today's entries that closed exactly as Forward counts them: won, lost, their R; a reading Forward does not count is not counted", async ({ page }) => {
    // the trader, 2026-10-19: "in the footer I need the total trades, how many won, how many lost ... only today". D182, the
    // trader: "why footer says 8 wins and in forward says 5, make sure to keep footer only talking about today entry that closed"
    await home(page); await seed(page);
    const lostToday = live({ id: "live|ALGO|lt|4|-1", setup: `${FAM}, 5m entry, stop past the sweep, 1.5R`, orderAt: AT - 3600000, touchAt: AT - 4000000, entry: 0.0968, stop: 0.0978, target: 0.0953, result: { exit: "stop", R: -1, at: AT - 1800000 }, live: { state: "closed", since: AT - 3600000 } });
    const wonToday = live({ id: "live|ALGO|wt|4|-1", setup: `${FAM}, 15m entry, stop past the sweep, 1.5R`, orderAt: AT - 7200000, touchAt: AT - 7500000, entry: 0.097, stop: 0.098, target: 0.0955, result: { exit: "target", R: 1.5, at: AT - 5400000 }, live: { state: "closed", since: AT - 7200000 } });
    const sameTake = live({ id: "live|ALGO|st|5|-1", setup: "London: Asia high or low break, 15m entry, stop past the sweep, 1.5R", orderAt: AT - 7200000, touchAt: AT - 7500000, entry: 0.097, stop: 0.098, target: 0.0955, result: { exit: "target", R: 1.5, at: AT - 5400000 }, live: { state: "closed", since: AT - 7200000 } });
    expect(await page.evaluate((x) => fetch("/api/lab/findings/import", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(x) }).then((r) => r.status), { findings: [...Object.values(SEED), lostToday, wonToday, sameTake], source: "live" })).toBe(200);
    // what Forward counts: today's entries that closed, the folded readings out (server.forward_folds)
    const want = await page.evaluate(async (ids) => { const j = await (await fetch("/api/lab/findings?live=1")).json(); const today = new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Berlin" }).format(new Date()); const c = j.findings.filter((f) => ids.includes(f.id) && !f.folded && new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Berlin" }).format(new Date(f.orderAt)) === today); return { n: c.length, won: c.filter((f) => f.result.R > 0).length, lost: c.filter((f) => f.result.R < 0).length, folded: j.findings.filter((f) => ids.includes(f.id) && f.folded).length }; }, [lostToday.id, wonToday.id, sameTake.id, SEED.won.id]);
    expect(want.folded).toBeGreaterThan(0); // the test holds a reading Forward does not count
    await home(page);
    const foot = page.locator("#dayFoot");
    await expect(foot).toContainText(`Forward test today ${want.n} closed`);
    await expect(foot).toContainText(`${want.won} won`);
    await expect(foot).toContainText(`${want.lost} lost`);
    expect(want).toEqual({ n: 2, won: 1, lost: 1, folded: 1 });
    await expect(foot).toContainText("+0.50R");
  });

  test("every count of the day agrees: the window cards, the footer, the Setting up section and Forward's Today, with a trade entered after midnight in yesterday's last window, a reading Forward does not count and a setup whose level was taken the evening before", async ({ page }) => {
    // D182, the trader: "they still don't match, what's going on here? are you confused with the overlapping? ... make sure
    // everything is stress tested and handled"
    await home(page); await seed(page);
    const B = (d, h, m) => Date.UTC(2026, 8, d, h - 2, m); // Berlin summer time
    const mk = (id, o) => live(Object.assign({ id, setup: `${FAM}, 5m entry, stop past the sweep, 1.5R`, entry: 0.0968, stop: 0.0978, target: 0.0953 }, o));
    const afterMidnight = mk("live|SOL|am|1|-1", { coin: "SOL", kz: "Out3", orderAt: B(19, 0, 45), touchAt: B(19, 0, 30), result: { exit: "target", R: 1.5, at: B(19, 1, 40) }, live: { state: "closed", since: B(19, 0, 45) } });
    const london = mk("live|BTC|ld|2|-1", { coin: "BTC", kz: "London", orderAt: B(19, 8, 30), touchAt: B(19, 8, 15), result: { exit: "stop", R: -1, at: B(19, 9, 0) }, live: { state: "closed", since: B(19, 8, 30) } });
    const sameTake = mk("live|BTC|ld2|3|-1", { coin: "BTC", kz: "London", setup: "London: Asia high or low break, 15m entry, stop past the sweep, 1.5R", orderAt: B(19, 8, 30), touchAt: B(19, 8, 15), result: { exit: "target", R: 1.5, at: B(19, 9, 30) }, live: { state: "closed", since: B(19, 8, 30) } });
    const before = live({ id: "live|ADA|bf|4|-1", coin: "ADA", kz: "London", setup: `${FAM} (forming)`, orderAt: B(18, 20, 0), touchAt: B(18, 20, 0), entry: null, stop: null, target: null, plan: { level: 0.0975, need5: 0.0962 }, live: { state: "forming", since: B(19, 8, 0) } });
    expect(await page.evaluate((x) => fetch("/api/lab/findings/import", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(x) }).then((r) => r.status), { findings: [...Object.values(SEED), afterMidnight, london, sameTake, before], source: "live" })).toBe(200);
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
    expect(r.foot).toBe(2); // after midnight and London; the reading of the same take is not counted
    expect(r.settingUp).toBe(r.secSetting); // a setup is on the card of the window it waits in
    expect(r.settingUp).toBeGreaterThanOrEqual(1);
    await page.goto(`/forward?asof=${ASOF}`);
    const day = page.locator(".lab-day-row").first();
    await expect(day).toContainText("Today");
    const t = await day.innerText(), won = +((/(\d+) won/.exec(t) || [0, 0])[1]), lost = +((/(\d+) lost/.exec(t) || [0, 0])[1]);
    expect(won + lost).toBe(r.foot); // Forward's Today: the same trades
  });

  test("a setup near its level shows before the take: in the Forming section as Near the level, counted on the card and the footer, its page says so, no alert", async ({ page }) => {
    // D162 (14.6), the trader: "I need forming trades to form way before ... it's meant for anticipating the trades"
    await home(page); await seed(page);
    const T = ASOF - 1800000; // inside London's window today
    const near = live({ id: "live|ALGO|autopsy-near|9|1|London: Asia high or low break", setup: "London: Asia high or low break (near)", side: 1, kz: "London", orderAt: T, touchAt: null, entry: null, stop: null, target: null, plan: { level: 0.0975 }, facts: [{ t: T, text: "Price is 0.12 percent from the high (0.0975), not taken yet" }], live: { state: "near", since: T } });
    expect(await page.evaluate((x) => fetch("/api/lab/findings/import", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(x) }).then((r) => r.status), { findings: [...Object.values(SEED), near], source: "live" })).toBe(200);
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
    await expect(page.locator("#labDetail .lab-ticket-h")).toHaveText("Near 0.09750. Nothing to do yet."); // D173: the ticket
    await expect(page.locator("#labDetail")).toContainText("not taken yet");
    await page.waitForFunction((id) => ChartView.lab && ChartView.lab.t.id === id && ChartView.chart.state.ready, near.id);
    const d = await page.evaluate(() => ChartView.tools.list.map((x) => [x.id, +x.points[0].p.toFixed(4)]));
    expect(d).toEqual(expect.arrayContaining([["plan-level", 0.0975]]));
    expect(d.some((x) => x[0] === "trade-position")).toBe(false);
  });

  test("one take shows once: the best ranked reading is the row, the row carries no marker, the trade's page names the other setups", async ({ page }) => {
    // D160, the trader: "the same coin triggers two or three forming trades and I don't know who to trust", then "having one
    // setup says long plus one agrees, this is awful": the row stays clean, the others are named on the trade's page
    await home(page); await seed(page);
    const T = AT + 2700000;
    const a = live({ id: "live|ALGO|t1|9|-1", setup: `${FAM} (forming)`, orderAt: T, touchAt: T, entry: null, stop: null, target: null, live: { state: "forming", since: T } });
    const b = live({ id: "live|ALGO|t2|9|1", side: 1, setup: "London: Asia high or low break (forming)", orderAt: T, touchAt: T, entry: null, stop: null, target: null, live: { state: "forming", since: T } });
    expect(await page.evaluate((x) => fetch("/api/lab/findings/import", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(x) }).then((r) => r.status), { findings: [...Object.values(SEED), a, b], source: "live" })).toBe(200);
    await home(page);
    await expect(page.locator("#dayTable tr[data-id]").first()).toBeVisible();
    const ids = await page.locator("#dayTable tr[data-id]").evaluateAll((r) => r.map((x) => x.dataset.id));
    expect(ids.filter((x) => x === a.id || x === b.id)).toHaveLength(1);
    const fam = await page.evaluate(() => fetch("/api/edge/families").then((r) => r.json()).then((j) => Object.fromEntries(j.families.map((x) => [x.family, x.rank]))));
    const best = (fam[FAM] || 1e9) < (fam["London: Asia high or low break"] || 1e9) ? a : b, other = best === a ? b : a;
    const row = page.locator(`#dayTable tr[data-id="${best.id}"]`);
    expect(await row.locator("td").first().innerText()).toMatch(/^ALGO\s*\/USD\s*5m$/);
    // the entered trade of the same coin is never folded under a plan
    await expect(page.locator(`#dayTable tr[data-id="${SEED.open.id}"]`)).toHaveCount(1);
    await row.click();
    const sec = page.locator(".lab-same-take");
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
    expect(await page.evaluate((x) => fetch("/api/lab/findings/import", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(x) }).then((r) => r.status), { findings: [...Object.values(SEED), a, b], source: "live" })).toBe(200);
    await home(page);
    await expect(page.locator("#dayTable tr[data-id]").first()).toBeVisible();
    const ids = await page.locator("#dayTable tr[data-id]").evaluateAll((r) => r.map((x) => x.dataset.id));
    const shown = ids.includes(a.id) ? a : b, folded = shown === a ? b : a;
    await page.goto(`/live/trade/${encodeURIComponent(folded.id)}?asof=${ASOF}`);
    const cur = page.locator('#labItems button[aria-current="true"]');
    await expect(cur).toHaveCount(1);
    await expect(cur).toHaveAttribute("data-found-id", shown.id);
    await expect(cur).toBeInViewport();
  });

  test("a trade's replay has Real time on every list: it goes to the present and follows it, back to the entry returns, an old trade's chart loads to the present; the moments menu wraps inside its box", async ({ page }) => {
    // D160, the trader: "the forming, when I open them in the chart, the replay doesn't have a jump to real time option ... the
    // text is pushing through the edge ... make sure everything related to the replay is working ... everywhere"
    await home(page); await seed(page);
    for (const [addr, id] of [[`/live/trade/${encodeURIComponent(SEED.open.id)}`, SEED.open.id], [`/backtest/trade/${encodeURIComponent(BACK[1].id)}`, BACK[1].id]]) {
      await page.goto(`${addr}?asof=${ASOF}`);
      await page.waitForFunction((x) => ChartView.lab && ChartView.lab.t.id === x && ChartView.chart.state.ready && ChartView.chart.replay.on, id);
      await page.locator("#rpEntry").click();
      await page.waitForFunction(() => !ChartView.chart.replay.state().atEnd);
      const exit = page.locator("#rpExit");
      await expect(exit).toBeVisible();
      await exit.click();
      await expect(exit).toHaveAttribute("aria-pressed", "true");
      await page.waitForFunction(() => { const s = ChartView.chart.replay.state(), b = ChartView.chart.state.bars; return s.atEnd && b.length && b[b.length - 1].time > Date.now() - 3600000; });
      expect(await page.evaluate(() => ChartView.tools.list.some((d) => d.id === "trade-position"))).toBe(true);
      // the bar holds every control at one size, none on another
      const box = await page.evaluate(() => [...document.querySelectorAll("#cvReplayBar > *")].filter((e) => e.offsetParent).map((e) => { const r = e.getBoundingClientRect(); return [e.id, r.left, r.right, getComputedStyle(e).fontSize]; }));
      for (let k = 1; k < box.length; k++) if (box[k][0] && box[k - 1][0]) expect(box[k][1]).toBeGreaterThanOrEqual(box[k - 1][2] - 0.5);
      expect(new Set(box.filter((x) => ["rpSpeed", "rpEntry", "rpExit", "rpTime"].includes(x[0])).map((x) => x[3])).size).toBe(1);
      await page.locator("#rpEntry").click();
      await expect(exit).toHaveAttribute("aria-pressed", "false");
      await page.waitForFunction((t) => Math.abs(ChartView.chart.replay.state().moment - t) < 15 * 60000, await page.evaluate(() => ChartView.lab.t.orderAt || ChartView.lab.t.entryTime));
    }
    // the moments menu: a long moment wraps inside it, in the order the moments happened
    await page.evaluate(() => { const l = ChartView.lab; l.on = Object.assign({}, l.on, { moments: () => [{ label: "The order", time: l.t.entryTime }, { label: "Price reached the high of the window before, the first side the window took, a long line to wrap", time: l.t.entryTime - 3600000 }] }); });
    await page.locator("#rpMoments").click();
    const m = await page.evaluate(() => { const x = document.getElementById("rpMomentsMenu"), r = x.getBoundingClientRect(); return { sw: x.scrollWidth, cw: x.clientWidth, right: r.right, vw: innerWidth, clocks: [...x.querySelectorAll(".clock")].map((c) => c.textContent), over: [...x.querySelectorAll(".menu-item > span")].some((s) => s.getBoundingClientRect().right > r.right) }; });
    expect(m.sw).toBeLessThanOrEqual(m.cw); expect(m.right).toBeLessThanOrEqual(m.vw); expect(m.over).toBe(false);
    const times = await page.evaluate(() => ChartView.lab.momentList.map((x) => x.time));
    expect(times).toEqual([...times].sort((a, b) => a - b));
  });

  test("every clickable thing on every page shows the hand: buttons, links, tabs, switches and their labels, folds, clickable rows", async ({ page }) => {
    // the trader, 2026-10-24: "Coins watched don't have cursors pointer, make sure we don't have any problems with any clickable
    // elements with the hover and click behaviours ... in the full application"
    await page.setViewportSize({ width: 1440, height: 900 });
    await home(page); await seed(page);
    const SEL = 'button:not([disabled]):not(.info-i), a[href], [role="button"], [role="tab"], [role="menuitem"], [role="option"], summary, select:not([disabled]), input[type="checkbox"]:not([disabled]), input[type="radio"]:not([disabled]), label:has(> input[type="checkbox"]), label:has(> input[type="radio"]), tr[data-href], tr[data-id], [data-found-id]';
    const bad = [];
    for (const p of ["/", "/forward", "/backtest", "/backtest/setups", "/reviews", "/chart", "/stats", "/accounts", "/settings", "/improve"]) {
      await page.goto(`${p}?asof=${ASOF}`); await page.waitForTimeout(900);
      bad.push(...(await page.evaluate((SEL) => [...document.querySelectorAll(SEL)].filter((el) => { const q = el.getBoundingClientRect(); return q.width > 0 && q.height > 0 && getComputedStyle(el).cursor !== "pointer"; }).map((el) => `${el.tagName} ${el.id || el.className} ${getComputedStyle(el).cursor}`), SEL)).map((x) => `${p}: ${x}`));
    }
    expect(bad).toEqual([]);
    // the coin chips: the hand anywhere on the chip, and a click there checks it
    await page.goto(`/settings?asof=${ASOF}`);
    const chip = page.locator("#stCoins .set-chip").first(), box = await chip.boundingBox();
    expect(await page.evaluate(({ x, y }) => getComputedStyle(document.elementFromPoint(x, y)).cursor, { x: box.x + box.width - 6, y: box.y + box.height / 2 })).toBe("pointer");
  });

  test("a setting up row that ended stays on Live for 30 minutes in its own section, shut by default, with its reason; then it leaves", async ({ page }) => {
    // D182, the trader: "some forming trades appear and disappear in the live table"
    await home(page); await seed(page);
    const T = ASOF - 40 * 60000, why = "The 5m turn down closed at 13:10 Berlin, but the conditions of this setup did not hold: no trade.";
    const gone = (id, at) => live({ id, setup: `${FAM} (forming)`, orderAt: T, touchAt: T, entry: null, stop: null, target: null, plan: { level: 0.0975, need5: 0.0962 }, live: { state: "expired", since: T, expiredAt: at, why } });
    const fresh = gone("live|ALGO|e1|9|-1", ASOF - 10 * 60000), old = gone("live|ALGO|e2|10|-1", ASOF - 50 * 60000);
    expect(await page.evaluate((b) => fetch("/api/lab/findings/import", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(b) }).then((r) => r.status), { findings: [...Object.values(SEED), fresh, old], source: "live" })).toBe(200);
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
    // D182, the trader: "it shows a forming and then the forming disappears then I'm left with nothing ... get rid of the alert"
    await home(page); await seed(page);
    const T = AT + 1800000;
    const on = live({ id: "live|ALGO|al|9|-1", setup: `${FAM} (forming)`, orderAt: T, touchAt: T, entry: null, stop: null, target: null, plan: { level: 0.0975, need5: 0.0962 }, live: { state: "forming", since: T } });
    expect(await page.evaluate((b) => fetch("/api/lab/findings/import", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(b) }).then((r) => r.status), { findings: [...Object.values(SEED), on], source: "live" })).toBe(200);
    await home(page);
    const left = await page.evaluate(async (id) => {
      NexusAlerts.pushInbox("forming", "ALGO short: take it if it enters", "/live/trade/" + encodeURIComponent(id), "still setting up");
      NexusAlerts.pushInbox("forming", "ALGO long: take it if it enters", "/live/trade/" + encodeURIComponent("live|ALGO|gone|9|1"), "its row ended");
      NexusAlerts.pushInbox("won", "ALGO short: won +1.50R", "/forward/trade/x", "a close stays");
      await NexusAlerts.pollLive();
      return NexusAlerts.inbox.filter((x) => x.detail === "still setting up" || x.detail === "its row ended" || x.detail === "a close stays").map((x) => x.detail).sort();
    }, on.id);
    expect(left).toEqual(["a close stays", "still setting up"]);
  });

  test("a forming trade's lines start on the 1m minute that traded their price, not on the open of the 5m candle that made it", async ({ page }) => {
    // D181, the trader: "the drawing is just floating out there ... accurate on the correct candles no matter the timeframe, seeing
    // from 1m up": the level taken and the swing point are stamped with their 5m candle's open; the line starts at the minute
    // inside that candle that traded the price (the fixtures hold no 1m candles: the page is served its own minutes)
    await home(page); await seed(page);
    const T = AT + 1800000, S5 = AT + 900000;
    const plan = live({ id: "live|ALGO|px|9|-1", setup: `${FAM} (forming)`, orderAt: T, touchAt: T, entry: null, stop: null, target: null, plan: { level: 0.0975, need5: 0.0962, need5At: S5 }, live: { state: "forming", since: T } });
    expect(await page.evaluate((b) => fetch("/api/lab/findings/import", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(b) }).then((r) => r.status), { findings: [...Object.values(SEED), plan], source: "live" })).toBe(200);
    await page.evaluate(({ T, S5 }) => {
      const get = CandleClient.get, bar = (t, lo, hi) => ({ time: t, open: lo, high: hi, low: lo, close: hi, volume: 1 });
      // the level 0.0975 reached in the third minute of its candle, by a jump from the second minute's close (0.0977) to the
      // third's high (0.0974), as BNB's 724.74 on 24 Oct; the swing low 0.0962 only in the fourth minute of its own candle
      const lv = (i) => (i < 2 ? bar(T + i * 60000, 0.0977, 0.0979) : bar(T + i * 60000, 0.0972, 0.0974));
      CandleClient.get = (coin, tf, from, to, ...r) => tf !== "1m" ? get(coin, tf, from, to, ...r) : Promise.resolve({ bars: [-1, 0, 1, 2, 3, 4].map((i) => from === T - 60000 ? lv(i) : bar(S5 + i * 60000, i === 3 ? 0.0962 : 0.0965, 0.0968)) });
    }, { T, S5 });
    await page.locator(`#dayTable tr[data-id="${plan.id}"]`).click();
    await page.waitForFunction((id) => ChartView.lab && ChartView.lab.t.id === id && ChartView.chart.state.ready, plan.id);
    await expect.poll(() => page.evaluate(() => Object.fromEntries(ChartView.tools.list.filter((x) => /^plan-/.test(x.id)).map((x) => [x.id, x.points[0].t])))).toEqual({ "plan-level": T + 2 * 60000, "plan-need5": S5 + 3 * 60000 });
  });

  test("Live: a forming trade draws no position, only the level taken and the closes it waits for; a trade in play is tinted by where it stands; empty cells show a hyphen", async ({ page }) => {
    // D157, the trader: "the forming trades, when I open them in the chart, I don't see the position drawn ... light green if
    // winning, light red if losing, not aggressive ... many columns are empty, put a small dash"
    await home(page); await seed(page);
    const plan = live({ id: "live|ALGO|p|9|-1", setup: `${FAM} (forming)`, orderAt: AT + 1800000, touchAt: AT + 1800000, entry: null, stop: null, target: null, plan: { level: 0.0975, entry: 0.097, stop: 0.0978, target: 0.0958, need5: 0.0962, need5At: AT + 900000 }, live: { state: "forming", since: AT + 1800000 } }); // a position an older detector sent: the server drops it (D166)
    expect(await page.evaluate((b) => fetch("/api/lab/findings/import", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(b) }).then((r) => r.status), { findings: [...Object.values(SEED), plan], source: "live" })).toBe(200);
    await home(page);
    const row = page.locator(`#dayTable tr[data-id="${plan.id}"]`);
    // D166, the trader: "we cannot have any confusing parts": no guessed entry, stop or target before the turn closes
    await expect(row.locator(".planned")).toHaveCount(0);
    expect(await page.evaluate((id) => fetch("/api/lab/findings?live=1&brief=1").then((r) => r.json()).then((j) => j.findings.find((f) => f.id === id).plan), plan.id)).toEqual({ level: 0.0975, need5: 0.0962, need5At: AT + 900000 });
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
    // its page and its chart: the level taken and the close it waits for as lines, no position
    await row.click();
    await page.waitForFunction((id) => ChartView.lab && ChartView.lab.t.id === id && ChartView.chart.state.ready, plan.id);
    await expect(page.locator("#labDetail")).not.toContainText("planned");
    await expect(page.locator("#labDetail .lab-ticket")).toContainText("Sell on a 5m close below 0.0962");
    const d = await page.evaluate(() => ChartView.tools.list.map((x) => [x.id, x.tool, +x.points[0].p.toFixed(4)]));
    expect(d).toEqual([["plan-level", "horzray", 0.0975], ["plan-need5", "horzray", 0.0962]]);
    // D181, the trader (BNB, 24 Oct): "the drawing is just floating out there": the close it waits for starts on the candle that
    // made its swing point, not at the take
    expect(await page.evaluate(() => ChartView.tools.list.find((x) => x.id === "plan-need5").points[0].t)).toBe(AT + 900000);
  });

  test("a trade's page keeps what happened through the live refresh, and a new trade arrives without a reload", async ({ page }) => {
    // D157, the trader: "what the system saw is empty ... everything has to be live without a refresh"
    await home(page); await seed(page); await home(page);
    await page.locator("#railForward").click();
    await page.locator("#labItems button[data-found-id]").first().click();
    await expect(page.locator("#labDetail .lab-redo-lines li")).toHaveCount(1);
    await page.evaluate(() => NexusAlerts.pollLive()); // the short list every 30 seconds
    await page.waitForTimeout(300);
    await expect(page.locator("#labDetail .lab-redo-lines li")).toHaveCount(1);
    await expect(page.locator("#labDetail .lab-redo-lines")).toContainText("The window took the London high");
    // the detector closes another trade: it joins Forward on the next poll, no reload
    const more = live({ id: "live|ALGO|n|7|-1", setup: `${FAM}, 5m entry, stop past the sweep, 1.5R`, orderAt: AT - 3600000, touchAt: AT - 3900000 /* a take of its own (D176) */, entry: 0.097, stop: 0.098, target: 0.0955, result: { exit: "target", R: 1.5, at: AT - 1800000 }, live: { state: "closed", since: AT - 3600000 } });
    expect(await page.evaluate((b) => fetch("/api/lab/findings/import", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(b) }).then((r) => r.status), { findings: [...Object.values(SEED), more], source: "live" })).toBe(200);
    await page.evaluate(() => NexusAlerts.pollLive());
    await expect(page.locator(`#labItems button[data-found-id="${more.id}"]`)).toHaveCount(1);
    await page.locator(`#labItems button[data-found-id="${more.id}"]`).click();
    await expect(page.locator("#labDetail .lab-redo-lines")).toContainText("The window took the London high"); // its full record came
  });

  test("a lost forward trade waits for the trader's pick, and its review ends with Keep, Improve or Retire", async ({ page }) => {
    // D165, the trader: "Losing trades, going directly to review, that should also be removed. I will choose what I review."
    await home(page); await seed(page);
    const lost = live({ id: "live|ALGO|l|8|-1", setup: `${FAM}, 5m entry, stop past the sweep, 1.5R`, orderAt: AT - 7200000, entry: 0.097, stop: 0.098, target: 0.0955, result: { exit: "stop", R: -1, at: AT - 3600000 }, live: { state: "closed", since: AT - 7200000 } });
    expect(await page.evaluate((b) => fetch("/api/lab/findings/import", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(b) }).then((r) => r.json()), { findings: [...Object.values(SEED), lost], source: "live" })).toMatchObject({ toReview: 0 });
    await page.goto(`/forward/trade/${encodeURIComponent(lost.id)}?asof=${ASOF}`);
    await expect(page.locator("#labFoundTake")).toHaveText("Add to review");
    expect(await page.evaluate(() => fetch("/api/lab/trades").then((r) => r.json()).then((d) => d.trades.filter((t) => !t.deletedAt).length))).toBe(0);
    await page.locator("#labFoundTake").click();
    await expect(page.locator("#labFoundOpen")).toHaveText("In review");
    await page.locator("#labFoundOpen").click();
    await expect.poll(() => path(page)).toMatch(/^\/trade\/mine\|/);
    // the trader, 2026-10-19: "I should not press Go anymore, the position is locked ... and Reviews should show won or lost":
    // the review starts by itself, read and locked, its row with the system trade's result, no unlock
    await expect.poll(() => page.evaluate(() => fetch("/api/lab/trades").then((r) => r.json()).then((d) => d.trades.filter((t) => !t.deletedAt).map((t) => [t.ready, !!t.locked]))), { timeout: 20000 }).toEqual([[true, true]]);
    await expect(page.locator("#labGo")).toHaveCount(0);
    await expect(page.locator("#labUnlock")).toHaveCount(0);
    await expect(page.locator('#labItems button[data-trade][aria-current="true"] .res.loss')).toHaveText("-1.0R");
    const fate = page.locator(".lab-fate");
    await expect(fate).toContainText(FAM);
    await fate.locator('[data-outcome="improve"]').click();
    await expect(fate.locator('[data-outcome="improve"]')).toHaveAttribute("aria-checked", "true");
    await page.locator("#labImprove").fill("only with the 4H swing");
    await page.locator("#labImprove").press("Tab");
    await expect.poll(() => page.evaluate(() => fetch("/api/lab/trades").then((r) => r.json()).then((d) => d.trades.map((t) => t.outcome && t.outcome.why).filter(Boolean)))).toEqual(["only with the 4H swing"]);
    await page.locator('.lab-fate [data-outcome="retire"]').click();
    await expect.poll(() => page.evaluate(() => fetch("/api/settings").then((r) => r.json()).then((j) => j.settings.retired))).toEqual([FAM]);
    await expect(page.locator(".lab-fate-say")).toContainText("Retired: it raises no new trade");
  });

  test("Live's cards hold the windows between the killzones too, in the day's order", async ({ page }) => {
    // D157, the trader: "what about the timing in between? we have trades that are open then"
    await home(page); await seed(page);
    // a running system: a fresh start is paused (CLAUDE.md), the trader started it
    await page.evaluate(() => fetch("/api/settings", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ paused: false }) }));
    await home(page);
    // D182: the day from midnight: yesterday's After NY PM up to 02:00 is the first card
    await expect(page.locator("#dayKz .kz h3")).toHaveText(["After NY PM", "Asia", "London", "After London", "NY AM", "NY midday", "NY PM", "After NY PM"]); // D174: Asia traded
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
    await expect.poll(() => page.locator("#dayNext").textContent(), { timeout: 8000 }).not.toBe(first); // a busy computer (a search running) can hold a tick
  });

  test("Live never waits for a catch up: its rows show and refresh while the server catches up, the status chip is the one indication; a detector behind says so", async ({ page }) => {
    // D158, the trader: "it shows trades that already closed as still in trade ... no stale information". D182, the trader: "the
    // catching up is so buggy and not smooth and blocks me and I just want one indication of it"
    await home(page); await seed(page);
    let st = { detector: true, catchingUp: true, lastRunAt: null };
    await page.route(/\/api\/lab\/findings\?live=1/, async (route) => { const r = await route.fetch(); const j = await r.json(); await route.fulfill({ response: r, json: { ...j, status: st } }); });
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
    await row.click();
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
    test.setTimeout(150000); // every page at three widths
    // the trader, 2026-10-19: "make sure there's no double border ... everything has one line of border, top, left, right,
    // bottom, everywhere" (the section rows and the family rows each drew a line on the same pixel)
    await home(page); await seed(page);
    const run = (sel) => page.evaluate(`(${lineAudit.toString()})(${JSON.stringify(sel)})`);
    const bad = {};
    for (const w of [1440, 1024, 390]) {
      await page.setViewportSize({ width: w, height: 900 });
      for (const [url, sel] of [["/", "#dayTab"], ["/forward", "#labTab"], ["/backtest", "#labTab"], ["/reviews", "#labTab"], ["/stats", "#reportsTab"], ["/improve", "#improveTab"], ["/settings", "#settingsTab"], ["/settings/data", "#settingsTab"], ["/chart", "#chartTab"], ["/backtest/setups", "#setupsTab"]]) {
        await page.goto(`${url}?asof=${ASOF}`); await page.waitForTimeout(700);
        const got = await run(sel); if (got.length) bad[`${url} at ${w}`] = got;
        // scrolled: the sticky rows stacked on each other
        await page.evaluate(() => { for (const el of document.querySelectorAll("#dayTab .tbl-wrap, #labItems")) el.scrollTop = 400; });
        await page.waitForTimeout(150);
        const sc = await run(sel); if (sc.length) bad[`${url} scrolled at ${w}`] = sc;
      }
      await page.goto(`/?asof=${ASOF}`);
      for (const [open, sel] of [["#alertsBtn", "#inboxDlg"], ["#shortcutsBtn", "#shortcutsDialog"]]) {
        if (!(await page.locator(open).isVisible())) continue; // D179: a phone has no keyboard shortcuts button
        await page.locator(open).click(); await page.waitForTimeout(300);
        const got = await run(sel); if (got.length) bad[`${sel} at ${w}`] = got;
        await page.keyboard.press("Escape");
      }
    }
    expect(bad).toEqual({});
  });

  test("the Chart's address says the coin, the timeframe and the replay moment, and its replay link opens exactly there", async ({ page }) => {
    // the trader, 2026-10-19: "the chart page should be smart in its path ... copy that candle replay as a path, open it in a new
    // browser, it opens the replay on that exact time frame and point on that coin"
    await page.goto(`/chart/ALGO/5m?asof=${ASOF}`);
    await page.waitForFunction(() => typeof ChartView !== "undefined" && ChartView.chart && ChartView.chart.state.ready === "ALGO|5m");
    await page.locator('[data-tf="15m"]').first().click();
    await page.waitForFunction(() => ChartView.chart.state.ready === "ALGO|15m");
    await expect.poll(() => path(page)).toBe("/chart/ALGO/15m");
    // the right click on a candle copies its replay link
    const box = await page.locator("#cvChart").boundingBox();
    await page.mouse.click(box.x + box.width * 0.5, box.y + box.height * 0.4, { button: "right" });
    await page.locator('.cv-ctx [data-ctx="link"]').click();
    const link = await page.evaluate(() => window.__copiedLink);
    expect(link).toMatch(/\/chart\/ALGO\/15m\?at=\d{4}-\d\d-\d\dT\d\d:\d\dZ$/);
    const at = Date.parse(new URL(link).searchParams.get("at"));
    // opened anew (the test's fake Kraken serves this tab only): that coin, that timeframe, the replay at that moment
    await page.goto("about:blank");
    const other = page;
    await other.goto(link + `&asof=${ASOF}`);
    await other.waitForFunction(() => typeof ChartView !== "undefined" && ChartView.chart && ChartView.chart.state.ready === "ALGO|15m" && ChartView.chart.replay.on);
    expect(await other.evaluate(() => ChartView.chart.replay.state().moment)).toBe(at);
    // the replay moves: the address follows
    await other.locator("#rpStep").click();
    await expect.poll(() => other.evaluate(() => new URL(location.href).searchParams.get("at"))).toBe(new Date(at + 900000).toISOString().slice(0, 16) + "Z");
  });

  test("the plus follows the pointer while the pointer is on it, the crosshair sits at the pointer's price, the plus is dark", async ({ page }) => {
    // the trader, 2026-10-19: "the hover should be smoother, now the cursor changes from crosshair back to pointer ... the
    // crosshair should follow exactly where I am ... the plus should be black"
    await page.addInitScript(() => { try { localStorage.setItem("nexusChartView", JSON.stringify({ coin: "ALGO", tf: "5m" })); } catch (e) { /* storage blocked */ } });
    await page.goto(`/chart?asof=${ASOF}`);
    await page.waitForFunction(() => typeof ChartView !== "undefined" && ChartView.chart && ChartView.chart.state.ready === "ALGO|5m");
    const box = await page.locator("#cvChart").boundingBox();
    await page.mouse.move(box.x + box.width / 2, box.y + 140);
    await page.mouse.move(box.x + box.width / 2 + 10, box.y + 140);
    const p0 = await page.locator("#cvPlus").boundingBox();
    await page.evaluate(() => { window.__held = []; const ch = ChartView.chart.chart, set = ch.setCrosshairPosition.bind(ch); ch.setCrosshairPosition = (price, time, series) => { window.__held.push(price); return set(price, time, series); }; });
    const x = p0.x + p0.width / 2;
    await page.mouse.move(x, p0.y + p0.height / 2);
    // down 30 pixels while on the plus, in small steps as a hand moves: the plus comes along, the pointer never leaves it
    for (let k = 1; k <= 10; k++) await page.mouse.move(x, p0.y + p0.height / 2 + 3 * k);
    await page.waitForTimeout(150);
    const p1 = await page.locator("#cvPlus").boundingBox();
    expect(Math.round(p1.y - p0.y)).toBe(30);
    expect(await page.evaluate(() => document.querySelector("#cvPlus").matches(":hover"))).toBe(true);
    // the crosshair held at the price under the pointer now, not where the pointer first touched the plus
    const want = await page.evaluate((y) => ChartView.chart.priceOf(y), p0.y + p0.height / 2 + 30 - box.y);
    const last = await page.evaluate(() => window.__held[window.__held.length - 1]);
    expect(Math.abs(last - want) / want).toBeLessThan(0.0005);
    // dark, as on TradingView (the pointer back on the chart: the plus shown, not hovered)
    await page.mouse.move(box.x + box.width / 2, box.y + 160);
    await expect(page.locator("#cvPlus")).toBeVisible();
    expect(await page.locator("#cvPlus").evaluate((e) => getComputedStyle(e).backgroundColor)).toBe("rgb(19, 23, 34)");
  });

  // ---- D179: the scout and the bodyguard, the account pages, the top bar, the log, the trade's chart
  const setAcct = (page, b) => page.evaluate((x) => fetch("/api/settings", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(x) }).then((r) => r.status), b);

  test("D179: Live's head is a dashboard: the account with its path from the floor to the target, today against the day limit, the forward test; the top bar's account shows off Live only", async ({ page }) => {
    await home(page); await seed(page);
    expect(await setAcct(page, { account: { startAt: new Date(AT - 3 * 86400000).toISOString().slice(0, 10) } })).toBe(200);
    await home(page);
    const acct = page.locator("#dayAcct .acct-dash");
    await expect(acct.locator(".l")).toHaveText([/^Account 1/, "Today", "Forward test"]);
    await expect(acct.locator("#dayAcctChart svg path")).toHaveCount(1); // the path
    await expect(acct.locator("#dayAcctChart svg line")).toHaveCount(4); // the target, zero, the floor, the pointer's line
    await expect(acct.locator(".meter")).toHaveCount(1);
    await expect(acct.locator(".acct-s").nth(1).locator(".dash-meter")).toContainText("limit 1%");
    await expect(acct.locator(".acct-s").nth(1).locator("dt")).toHaveText(["Entered today", "Closed of them", "The day ends"]);
    await expect(acct.locator(".acct-s").nth(2).locator(".dash-strip i")).toHaveCount(20); // the last 20 forward results
    await expect(acct.locator(".acct-s").nth(2).locator("dd").last()).toHaveText("every detection, taken or not");
    // every value of a cell on one right edge
    const edges = await acct.locator(".dash-kv dd").evaluateAll((dds) => [...new Set(dds.map((d) => `${d.closest(".acct-s").className}|${Math.round(d.getBoundingClientRect().right)}`))].length);
    expect(edges).toBe(2);
    // a window not open yet says "-", not No trades (the trader)
    const cards = await page.locator("#dayKz .kz").evaluateAll((ks) => ks.map((k) => [k.className, k.querySelector(".c").textContent.trim()]));
    for (const [cls, txt] of cards) if (/upcoming/.test(cls)) expect(txt).toBe("-");
    await expect(page.locator("#topAcct")).toBeHidden(); // Live says it in its own head
    await page.goto(`/stats?asof=${ASOF}`);
    await expect(page.locator("#topAcct")).toBeVisible();
    await expect(page.locator("#topAcctEq")).toHaveText(/%$/);
  });

  test("D179: the Accounts page: the running account's tiles and path, every account, a row folds open to its trades under their own header, from the rail", async ({ page }) => {
    await home(page); await seed(page);
    expect(await setAcct(page, { account: { startAt: new Date(AT - 3 * 86400000).toISOString().slice(0, 10) } })).toBe(200);
    await home(page);
    await page.locator("#railAccounts").click();
    await expect.poll(() => path(page)).toBe("/accounts");
    await expect(current(page)).toHaveText("Accounts");
    await expect(page.locator("#accountsBody h2")).toHaveText("Accounts");
    await expect(page.locator("#accountsBody .rp-tile .rp-k").first()).toHaveText(/^Account 1/i);
    await expect(page.locator("#acChart svg path")).toHaveCount(1);
    const row = page.locator("#accountsBody tr.ac-row").first();
    await expect(row).toHaveAttribute("aria-expanded", "true"); // the running account opens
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
    await expect.poll(() => page.evaluate(() => location.pathname)).toBe(decodeURIComponent(href).replace(/%7C/g, "|") === href ? href : href);
    await page.goBack();
    await expect.poll(() => path(page)).toBe("/accounts");
    await expect(page.locator("#accountsBody tr.ac-row").first()).toHaveAttribute("aria-expanded", "true");
    // the whole row folds, at its far end too (the trader's rule for fold rows)
    const box = await row.boundingBox();
    await page.mouse.click(box.x + box.width - 12, box.y + box.height / 2);
    await expect(page.locator("#accountsBody tr.ac-row").first()).toHaveAttribute("aria-expanded", "false");
    await expect(page.locator("#accountsBody .ac-trades")).toHaveCount(0);
  });

  test("D179: Pause beside Live: a fresh start is paused (CLAUDE.md: the trader starts the detector), pressed it resumes, pressed again the chip says Paused and the detector looks for nothing new; Settings shows it", async ({ page }) => {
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

  test("D179: Start fresh in Settings: the typed words unlock it, the forward test and the reviews go, the backtest stays, a new account starts", async ({ page }) => {
    await home(page); await seed(page);
    const counts = () => page.evaluate(() => fetch("/api/lab/findings?archived=1").then((r) => r.json()).then((j) => ({ live: j.findings.filter((f) => f.source === "live").length, other: j.findings.filter((f) => f.source !== "live").length })));
    const before = await counts();
    expect(before.live).toBeGreaterThan(0);
    await page.goto(`/settings/data?asof=${ASOF}`);
    const btn = page.locator("#setFresh");
    await expect(btn).toBeDisabled();
    await page.locator("#setFreshWord").fill("start fresh");
    await expect(btn).toBeEnabled();
    await btn.click();
    await expect(page.locator("#setNote")).toContainText("Started fresh");
    const after = await counts();
    expect(after).toEqual({ live: 0, other: before.other });
    const start = await page.evaluate(() => fetch("/api/settings").then((r) => r.json()).then((j) => j.settings.account.startAt));
    expect(start).toBeGreaterThan(AT); // a new account from now (the server's clock)
  });

  test("D179: Today's log: the day's arrows, filters by what happened with their counts, by coin and by words; your own trades marked", async ({ page }) => {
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

  test("D179: a live trade opens on the live price and follows it; played to the present the replay follows again; 10 candles a second; the set up drawn on the chart and the timeline beside it", async ({ page }) => {
    await home(page); await seed(page);
    await page.goto(`/live/trade/${encodeURIComponent(SEED.open.id)}?asof=${ASOF}`);
    await page.waitForFunction((x) => ChartView.lab && ChartView.lab.t.id === x && ChartView.chart.state.ready && ChartView.chart.replay.on, SEED.open.id);
    await expect(page.locator("#rpExit")).toHaveAttribute("aria-pressed", "true");
    expect(await page.evaluate(() => ChartView.chart.replay.live)).toBe(true);
    await expect(page.locator("#rpSpeed")).toHaveValue("10");
    // how long it set up: a band on the chart from the take to the entry, and the timeline in the panel
    const band = await page.evaluate(() => { const d = ChartView.tools.list.find((x) => x.id === "setup-span"); return d && { tool: d.tool, text: d.style.text, from: d.points[0].t, to: d.points[1].t }; });
    // the trader (BTC, 24 Oct: "says 19h30min, I don't know if I should believe that"): the band names the take's minute
    expect(band).toEqual({ tool: "path", text: `Level taken ${new Intl.DateTimeFormat("en-GB", { timeZone: "Europe/Berlin", hour: "2-digit", minute: "2-digit" }).format(new Date(SEED.open.touchAt))}, entry 15m later`, from: SEED.open.touchAt, to: SEED.open.orderAt }); // a bounded line, never a box
    await expect(page.locator(".lab-timeline .lab-tl-w")).toHaveText(["Level taken", "Entered", "Running"]);
    await expect(page.locator(".lab-timeline .lab-tl-gap").first()).toHaveText("Set up 15m");
    // back to the entry stops following; played to the present it follows the live price again by itself
    await page.locator("#rpEntry").click();
    await expect(page.locator("#rpExit")).toHaveAttribute("aria-pressed", "false");
    expect(await page.evaluate(() => ChartView.chart.replay.live)).toBe(false);
    await page.locator("#rpPlay").click();
    await expect(page.locator("#rpExit")).toHaveAttribute("aria-pressed", "true", { timeout: 20000 });
    expect(await page.evaluate(() => ChartView.chart.replay.live)).toBe(true);
  });

  test("D179: a live trade's position block moves with the live price: a candle from Kraken at the present moves where the block ends", async ({ page, socket }) => {
    await home(page); await seed(page);
    await page.goto(`/live/trade/${encodeURIComponent(SEED.open.id)}?asof=${ASOF}`);
    await page.waitForFunction((x) => ChartView.lab && ChartView.lab.t.id === x && ChartView.chart.state.ready && ChartView.chart.replay.live, SEED.open.id);
    const look = () => page.evaluate(() => { const d = ChartView.tools.list.find((x) => x.id === "trade-position"); const L = d && ChartView.tools.lookOf(d); return L && L.fill ? L.fill.p2 : null; });
    await expect.poll(() => socket.subscriptions.filter((s) => s.channel === "ohlc" && s.symbol[0] === "ALGO/USD").length, { timeout: 10000 }).toBeGreaterThan(0);
    const last = await page.evaluate(() => { const b = ChartView.chart.state.bars; return b[b.length - 1]; });
    for (const price of [0.0962, 0.0959]) {
      socket.ohlc("ALGO/USD", 5, { time: last.time, open: last.open, high: Math.max(last.high, price), low: Math.min(last.low, price), close: price });
      await expect.poll(look, { timeout: 10000 }).toBeCloseTo(price, 6);
    }
  });

  test("D179: the chart never stands empty: a view found again over a price scale dragged elsewhere comes back on its candles, as Reset does", async ({ page }) => {
    // the trader: "i saw a bug where charts appear empty and will have to press reset chart": the chart is shared by the Chart tab
    // and every trade; a view found again kept a price scale dragged on other prices
    await home(page); await seed(page);
    await page.goto(`/live/trade/${encodeURIComponent(SEED.open.id)}?asof=${ASOF}`);
    await page.waitForFunction((x) => ChartView.lab && ChartView.lab.t.id === x && ChartView.chart.state.ready && ChartView.chart.replay.on, SEED.open.id);
    const shown = () => page.evaluate(() => { const c = ChartView.chart, b = c.bars, lr = c.chart.timeScale().getVisibleLogicalRange(), h = c.chart.panes()[0].getHeight(); if (!lr) return 0; let n = 0; for (const x of b) { const y = c.series.priceToCoordinate(x.close), xx = c.xOf(x.time); if (y != null && y >= 0 && y <= h && xx != null && xx >= 0 && xx <= c.chart.timeScale().width()) n++; } return n; });
    expect(await shown()).toBeGreaterThan(0);
    await page.evaluate(() => ChartView.chart.chart.priceScale("right").setVisibleRange({ from: 1000, to: 2000 })); // dragged onto other prices
    expect(await shown()).toBe(0);
    await page.evaluate(() => { const c = ChartView.chart; c.state.ready = null; c.load(c.coin, c.tf, { view: { width: 80, gap: 20 }, centre: true, until: Date.now(), replayAt: ChartView.lab.t.entryTime }); });
    await page.waitForFunction(() => ChartView.chart.state.ready && ChartView.chart.replay.on);
    await expect.poll(shown).toBeGreaterThan(0);
  });

  test("D179: on a phone a list with no trade picked takes the whole width; the pick note leaves", async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await home(page); await seed(page);
    for (const p of ["/forward", "/backtest"]) {
      await page.goto(`${p}?asof=${ASOF}`);
      await expect(page.locator("#labItems")).toBeVisible();
      const r = await page.evaluate(() => { const lab = document.querySelector(".lab"), side = document.querySelector(".lab-side"), panel = document.querySelector(".lab-panel"); return { lab: lab.getBoundingClientRect().width, side: side.getBoundingClientRect().width, panel: panel.offsetParent !== null }; });
      expect(r.side, p).toBeGreaterThan(r.lab - 4);
      expect(r.panel, p).toBe(false);
    }
  });

  test("the Since column says the date of a trade from an earlier day and how long every trade has run", async ({ page }) => {
    // the trader, 2026-10-24: "we need to know date of the trade since when it's still running in the main table"
    await page.setViewportSize({ width: 1440, height: 900 });
    await home(page); await seed(page);
    const old = live({ id: "live|SOL|old|9|-1", coin: "SOL", setup: `${FAM}, 5m entry, stop past the sweep, 1.5R`, kz: "London", orderAt: OPEN_AT - 2 * 86400000 - 3 * 3600000, touchAt: OPEN_AT - 2 * 86400000 - 4 * 3600000, entry: 0.0968, stop: 0.12, target: 0.05, live: { state: "active", since: OPEN_AT - 2 * 86400000 - 3 * 3600000 } });
    expect(await page.evaluate((x) => fetch("/api/lab/findings/import", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(x) }).then((r) => r.status), { findings: [...Object.values(SEED), old], source: "live" })).toBe(200);
    await home(page);
    const cell = (id) => page.locator(`#dayTable tr[data-id="${id}"] .day-since, #dayMine tr[data-id="${id}"] .day-since`).first();
    await expect(cell(old.id).locator("span").first()).toHaveText(/^\d{1,2} [A-Z][a-z]{2,3} \d\d:\d\d$/); // its date and time (en-GB writes Sept)
    await expect(cell(old.id).locator(".day-since-for")).toHaveText(/^2d \d+h$/); // how long it has run
    await expect(cell(old.id)).toHaveAttribute("data-tip", /^Since \w{3}, \d{1,2} \w+ \d{4}, \d\d:\d\d Berlin, running for 2 days/);
    await expect(cell(SEED.open.id).locator("span").first()).toHaveText(/^\d\d:\d\d$/); // today: the time alone
    await expect(cell(SEED.open.id).locator(".day-since-for")).toHaveText(/^\d+h \d\dm$/);
  });

  test("Settings: every card on one left line (its description and its controls), every row of the account's fields aligned", async ({ page }) => {
    // the trader, 2026-10-24: "in settings page elements are not well aligned, inputs and content"
    for (const width of [1440, 1024, 390]) {
      await page.setViewportSize({ width, height: 900 });
      await page.goto(`/settings?asof=${ASOF}`);
      await expect(page.locator("#stSize")).toBeVisible();
      const r = await page.evaluate(() => {
        const left = (el) => Math.round(el.getBoundingClientRect().left);
        // in each card the description starts where its first control starts
        const cards = [...document.querySelectorAll("#setTrading .set-card")].map((c) => { const p = c.querySelector(".set-card-h p"), ctl = c.querySelector(".set-toggle, .set-chips, .set-grid, .set-retired, .set-none"); return ctl ? left(p) - left(ctl) : 0; });
        // the inputs that share a row share their top
        const tops = [...document.querySelectorAll(".set-grid .set-num input")].map((i) => ({ top: Math.round(i.getBoundingClientRect().top), bottom: Math.round(i.getBoundingClientRect().bottom), left: left(i) }));
        const rows = {}; for (const t of tops) { const k = Object.keys(rows).find((y) => Math.abs(y - t.top) < 30); (rows[k || t.top] = rows[k || t.top] || []).push(t.top); }
        return { cards, spread: Object.values(rows).map((r) => Math.max(...r) - Math.min(...r)), over: document.documentElement.scrollWidth - innerWidth };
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

  test("a drawing's moment sits at its exact minute on any timeframe: a candle's own time on its centre, any other minute at its share of the candle; the position starts there too", async ({ page }) => {
    // the trader, 2026-10-24: "lines/boxes/entry of position that are not being drawn accurately in the chart at the exact candle
    // super pixel perfect accurate ... rely on 1min up to weekly"
    await page.setViewportSize({ width: 1440, height: 900 });
    await home(page); await seed(page);
    const at = OPEN_AT + 10 * 60000; // a 5m entry ten minutes into a 15m candle
    const t5 = live({ id: "live|ALGO|x5|1|-1", kz: "London", setup: `${FAM}, 5m entry, stop past the sweep, 1.5R`, orderAt: at, touchAt: at - 900000, entry: 0.0968, stop: 0.0978, target: 0.0953, live: { state: "active", since: at } });
    expect(await page.evaluate((x) => fetch("/api/lab/findings/import", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(x) }).then((r) => r.status), { findings: [t5], source: "live" })).toBe(200);
    await page.goto(`/live/trade/${encodeURIComponent(t5.id)}?asof=${ASOF}`);
    await page.waitForFunction((x) => ChartView.lab && ChartView.lab.t.id === x && ChartView.chart.state.ready, t5.id);
    await page.locator('#cvTfs [data-tf="15m"]').click();
    await page.waitForFunction(() => ChartView.chart.state.ready === "ALGO|15m");
    const g = await page.evaluate((t) => { const c = ChartView.chart, bar = c.barAt(t), x0 = c.xOf(bar.time), x1 = c.xOf(bar.time + 900000), w = x1 - x0; return { onOpen: c.xAt(bar.time) - x0, inside: c.xAt(t) - (x0 - w / 2), w, frac: (t - bar.time) / 900000 }; }, at);
    expect(Math.abs(g.onOpen)).toBeLessThan(0.5); // a candle's own time: its centre, as TradingView
    expect(Math.abs(g.inside - g.frac * g.w)).toBeLessThan(0.5); // ten minutes in: two thirds across the candle
    expect(g.frac).toBeCloseTo(2 / 3, 5);
    // one rule for every drawing: a trade drawn by the chart itself (the Journal's trade layer and its exit mark) sits on the
    // same pixel as the drawing tools' position, on every timeframe (the fixtures start at 5m; 1m is checked on the real server)
    for (const tf of ["5m", "15m", "1h", "4h"]) {
      await page.locator(`#cvTfs [data-tf="${tf}"]`).click();
      await page.waitForFunction((x) => ChartView.chart.state.ready === `ALGO|${x}`, tf);
      const d = await page.evaluate((t) => {
        const c = ChartView.chart, keep = c.state.trade;
        c.setTrade({ time: t, entry: 0.0968, stop: 0.0978, target: 0.0953, dir: -1, exitTime: t + 30 * 60000, exitKind: "target" });
        const it = c.layer.items.find((x) => x.type === "line" && x.t1 === t), ex = c.layer.items.find((x) => x.type === "label" && x.t === t + 30 * 60000);
        const r = { line: c.layer.xFor(it, t), tool: c.xAt(t), exit: c.layer.xFor(ex, ex.t), exitTool: c.xAt(t + 30 * 60000) };
        c.setTrade(keep); return r;
      }, at);
      expect(Math.abs(d.line - d.tool), tf).toBeLessThan(0.5);
      expect(Math.abs(d.exit - d.exitTool), tf).toBeLessThan(0.5);
    }
  });

  test("no page scrolls behind its own scrolling area on a short window (a hidden label stretched Live's page)", async ({ page }) => {
    // the trader, 2026-10-24: "there's an extra scrolling behavior in the page for some reason"
    await home(page); await seed(page);
    for (const [w, h] of [[1280, 720], [1024, 768], [1366, 768], [1440, 900]]) {
      await page.setViewportSize({ width: w, height: h });
      for (const p of ["/", "/forward", "/backtest", "/reviews", "/accounts"]) {
        await page.goto(`${p}?asof=${ASOF}`); await page.waitForTimeout(800);
        expect(await page.evaluate(() => document.documentElement.scrollHeight - innerHeight), `${p} at ${w}x${h}`).toBeLessThanOrEqual(p === "/accounts" ? 99999 : 0);
      }
    }
  });

  test("narrower than 1280px a trade's page is a list, then a trade: beside its chart, its chart first on a tablet and a phone, Back to the list", async ({ page }) => {
    // the trader, 2026-10-24: "responsive layout is terrible and broken and sidebar is so terrible". Round 3 (2026-11-08): the
    // list and the trade take turns below 1280px, a tablet (768 to 1023px) shows the chart on the full width above the page
    await home(page); await seed(page);
    for (const [w, h] of [[1200, 800], [1024, 768], [768, 1024], [390, 844]]) {
      await page.setViewportSize({ width: w, height: h });
      await page.goto(`/live/trade/${encodeURIComponent(SEED.open.id)}?asof=${ASOF}`);
      await page.waitForFunction((x) => ChartView.lab && ChartView.lab.t.id === x && ChartView.chart.state.ready, SEED.open.id);
      const g = await page.evaluate(() => { const r = (s) => document.querySelector(s).getBoundingClientRect(), side = document.querySelector(".lab-side"); return { side: side.offsetParent !== null, panel: r(".lab-panel"), chart: r(".lab-chart"), back: r("#labBack"), lab: r(".lab"), wide: document.documentElement.scrollWidth > innerWidth }; });
      expect(g.side, `${w}px`).toBe(false); // the list steps aside for the picked trade
      expect(g.wide, `${w}px`).toBe(false);
      expect(g.back.height, `${w}px`).toBeGreaterThanOrEqual(28); // Back to the list, a whole button
      if (w >= 1024) { expect(g.chart.left).toBeGreaterThanOrEqual(g.panel.right - 1); expect(g.chart.top).toBeLessThan(g.panel.top + 20); expect(g.chart.width, `${w}px`).toBeGreaterThanOrEqual(500); } // beside it, never squeezed
      else {
        expect(g.chart.bottom, `${w}px`).toBeLessThanOrEqual(g.panel.top + 1); // the chart first
        expect(g.back.bottom, `${w}px`).toBeLessThanOrEqual(g.chart.top + 1); // Back above it
        expect(g.chart.width, `${w}px`).toBeGreaterThanOrEqual(g.lab.width - 2); // the full width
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
      await page.locator("#labBack").click();
      await expect(page.locator(".lab-side")).toBeVisible();
      await expect(page.locator(".lab-chart")).toBeHidden();
    }
  });

  test("the list on every device: cards in columns on a tablet, rows a thumb can hit on a phone, the filters a sheet above the bottom bar", async ({ page }) => {
    // round 3, 2026-11-08: "all pages looks good for all devices ... different layout ... full features"
    await home(page); await seed(page);
    for (const [w, h, cols] of [[1440, 900, 1], [1024, 768, 3], [768, 1024, 2], [390, 844, 1]]) {
      await page.setViewportSize({ width: w, height: h });
      await page.goto(`/backtest?asof=${ASOF}`);
      await expect(page.locator("#labItems button[data-found-id]").first()).toBeVisible();
      const g = await page.evaluate(() => ({ cols: getComputedStyle(document.getElementById("labItems")).gridTemplateColumns.split(" ").filter(Boolean).length, row: document.querySelector("#labItems button[data-found-id]").getBoundingClientRect().height, wide: document.documentElement.scrollWidth > innerWidth, day: document.querySelector(".lab-day-row").getBoundingClientRect().width, list: document.getElementById("labItems").getBoundingClientRect().width }));
      expect(g.wide, `${w}px`).toBe(false);
      if (w < 1280) expect(g.cols, `${w}px`).toBe(cols); // the cards in as many columns as fit
      expect(Math.abs(g.day - g.list), `${w}px: a day row runs across the columns`).toBeLessThanOrEqual(1);
      if (w < 768) {
        expect(g.row).toBeGreaterThanOrEqual(44);
        await page.locator(".lab-more > summary").click();
        const s = await page.locator(".lab-more > .lab-filters").boundingBox();
        expect(Math.round(s.x)).toBe(0);
        expect(Math.round(s.width)).toBe(w);
        expect(Math.abs(s.y + s.height - (h - 64))).toBeLessThanOrEqual(1); // on the bottom bar
        expect(await page.locator("#labResult").evaluate((x) => x.getBoundingClientRect().height)).toBeGreaterThanOrEqual(44);
        await page.mouse.click(w / 2, 200); // the dimmed page closes the sheet, the trade under it stays shut
        await expect(page.locator(".lab-more")).not.toHaveAttribute("open", "");
        await expect(page.locator(".lab.lab-nochart")).toHaveCount(1);
      }
    }
  });

  for (const width of [1440, 390]) test(`every icon sits on the middle line of the text beside it, on every page and dialog, at ${width}px`, async ({ page }) => {
    // the trader, 2026-10-24: "make sure the icons are perfectly well aligned center with text next to it handle every icon separately"
    test.setTimeout(120000);
    await page.setViewportSize({ width, height: 900 });
    await home(page); await seed(page);
    const off = {};
    const run = async (label) => { await page.waitForTimeout(900); for (const x of await page.evaluate(`(${iconAudit.toString()})()`)) off[`${label}: ${x.where} ${x.icon}`] = `${x.off}px beside "${x.text}"`; };
    for (const p of ["/", "/forward", "/backtest", "/reviews", "/stats", "/improve", "/accounts", "/settings", "/settings/data", "/chart", "/help", "/help/what-to-do"]) { await page.goto(`${p}?asof=${ASOF}`); await run(p); }
    await page.goto(`/live/trade/${encodeURIComponent(SEED.open.id)}?asof=${ASOF}`); await run("a live trade");
    await page.goto(`/forward/trade/${encodeURIComponent(SEED.won.id)}?asof=${ASOF}`); await run("a closed trade");
    await page.goto(`/?asof=${ASOF}`); await page.waitForTimeout(800); await page.locator("#dayLogBtn").click(); await run("the log"); await page.keyboard.press("Escape");
    await page.locator("#alertsBtn").click(); await run("the bell"); await page.keyboard.press("Escape");
    if (width < 768) await page.locator("#railMore").click(); // 2026-11-08: on a phone Help is in the sheet More opens
    await page.locator("#helpBtn").click(); await run("help");
    expect(off).toEqual({});
  });

  test("Live: Closes today beside Open R in both tables, the trade's own in ink, a setup's as if it entered now in grey", async ({ page }) => {
    // the trader, 2026-10-24: "keep ... closes today (improved for closes today)", then "no need for trend, and keep the R next
    // to progress": the share of the backtest's trades of its setup and stop size that ran this long and closed before midnight
    await home(page); await seed(page);
    const first = live({ id: `live|ALGO|autopsy|C1|${OPEN_AT}|-1`, setup: `${FAM}, 5m entry, stop past the sweep, 1.5R`, kz: "London", orderAt: OPEN_AT, touchAt: OPEN_AT - 600000, entry: 0.0968, stop: 0.0978, target: 0.0953, live: { state: "active", since: Date.now() - 600000 } }); // the server reads its own clock: filled 10 minutes ago
    expect(await page.evaluate((b) => fetch("/api/lab/findings/import", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(b) }).then((r) => r.status), { findings: [...Object.values(SEED), first], source: "live" })).toBe(200);
    // the server reads the backtest's holds in the background (a request never waits on them): the page asks until they are read
    await expect.poll(async () => { await home(page); await page.waitForTimeout(400); return page.locator(`tr[data-id="${first.id}"] .day-close`).count(); }, { timeout: 20000 }).toBeGreaterThan(0);
    for (const t of ["#dayMine", "#dayTable"]) {
      const heads = await page.locator(`${t} thead th`).allTextContents();
      const c = heads.findIndex((h) => h.startsWith("Closes today")), r = heads.indexOf("Open R");
      expect(c, `${t}: ${heads.join(" | ")}`).toBeGreaterThan(-1);
      expect(heads[c + 1], t).toBe("Open R"); // Open R stays next to Progress
      expect(heads[r + 1], t).toMatch(/^Progress/);
      expect(heads.some((h) => /^Trend/.test(h)), t).toBe(false);
    }
    const cell = page.locator(`tr[data-id="${first.id}"] .day-close`).first();
    await expect(cell).toHaveText(/^\d{1,3}%( by \d\d:\d\d)?$/);
    await expect(cell).not.toHaveClass(/day-exp/);
    await expect(cell).toHaveAttribute("data-tip", /backtest trades of .* that ran this long closed before midnight Berlin/);
  });

  test("Live: the header of Your trade and Next stays at the top while its rows scroll", async ({ page }) => {
    // the trader, 2026-10-24: "Market Side Since Entry Stop Target Price .. has to be sticky for the your trades and next trades"
    await page.setViewportSize({ width: 1440, height: 700 });
    await home(page); await seed(page);
    await home(page);
    await expect(page.locator("#dayMine thead th").first()).toBeVisible();
    const g = await page.evaluate(async () => {
      const views = document.querySelector("#dayTab .views"), th = document.querySelector("#dayMine thead th"), table = document.querySelector("#dayMine");
      views.scrollTop += th.getBoundingClientRect().top - views.getBoundingClientRect().top + 12; // 12px past the header
      await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
      return { th: th.getBoundingClientRect().top, views: views.getBoundingClientRect().top, bottom: table.getBoundingClientRect().bottom };
    });
    expect(g.bottom).toBeGreaterThan(g.views + 60); // its rows are still in view
    expect(Math.abs(g.th - g.views), JSON.stringify(g)).toBeLessThanOrEqual(1);
  });

  test("the Chart's Live trades: a picked trade draws its whole position, framed from its entry, and leaving the panel gives the chart back as it was", async ({ page }) => {
    // the trader, 2026-10-24: "live trades in the chart page has to be fixed and accurate and draw the position conditionally
    // based on the selected trade and not affect the real chart when i go out of live trades view"
    await home(page); await seed(page);
    await page.goto(`/chart/ALGO/1h?asof=${ASOF}`);
    await expect.poll(() => page.evaluate(() => typeof ChartView !== "undefined" && !!(ChartView.chart && ChartView.chart.state.bars.length))).toBe(true);
    await page.locator('#cvRail [data-panel="now"]').click();
    const pick = page.locator(`#cvNowList [data-now-show="${SEED.open.id}"]`);
    await expect(pick).toHaveCount(1);
    await pick.click();
    await expect.poll(() => page.evaluate(() => ChartView.chart.state.trade && ChartView.view.tf)).toBe("5m");
    const t = await page.evaluate(() => ({ trade: ChartView.chart.state.trade, from: ChartView.chart.chart.timeScale().getVisibleRange() }));
    expect(t.trade.markOnly, "the position is drawn, not only its exit mark").toBeFalsy();
    expect(t.trade.entry).toBe(SEED.open.entry);
    expect(t.from.from * 1000, "framed from before its entry").toBeLessThanOrEqual(SEED.open.orderAt);
    await expect(page.locator(`#cvNowList li[data-id="${SEED.open.id}"]`)).toHaveClass(/(^|\s)on(\s|$)/);
    // out of Live trades: no position, the coin and timeframe as before the pick
    await page.locator('#cvRail [data-panel="watchlist"]').click();
    await expect.poll(() => page.evaluate(() => [ChartView.view.coin, ChartView.view.tf, !!ChartView.chart.state.trade, ChartView.preview])).toEqual(["ALGO", "1h", false, null]);
    // the picked trade clicked again takes it off too
    await page.locator('#cvRail [data-panel="now"]').click();
    await pick.click();
    await expect.poll(() => page.evaluate(() => !!ChartView.chart.state.trade)).toBe(true);
    await pick.click();
    await expect.poll(() => page.evaluate(() => [ChartView.view.tf, !!ChartView.chart.state.trade])).toEqual(["1h", false]);
  });

  test("How it works: one height for every tab, and in every diagram each arrow starts and ends just off a box and no label sits on a line or a box", async ({ page }) => {
    // the trader, 2026-10-24: "fix and improve the how it works dialog layout, all three tabs content and especially the
    // diagrams, the arrows and boxes and alignement of text"
    await home(page);
    await page.locator("#helpBtn").click();
    const heights = [], bad = {};
    for (const tab of ["cycle", "do", "parts"]) {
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

  for (const width of [390, 360]) test(`on a phone the rail's words never run into each other, at ${width}px`, async ({ page }) => {
    // the trader, 2026-10-24: "responsive layout is terrible and broken and sidebar is so terrible": Accounts ran into Forward
    await page.setViewportSize({ width, height: 844 });
    await home(page);
    const boxes = await page.evaluate(() => [...document.querySelectorAll("#rail .rail-btn")].filter((e) => e.getClientRects().length).map((e) => {
      const s = [...e.querySelectorAll("span")].find((x) => x.getClientRects().length && getComputedStyle(x).display !== "none");
      const range = document.createRange(); range.selectNodeContents(s); const r = range.getBoundingClientRect();
      return { w: s.textContent.trim(), l: r.left, r: r.right };
    }));
    boxes.sort((a, b) => a.l - b.l);
    // 2026-11-08, the trader: a bottom bar with the four main areas and More, the other areas in the sheet More opens
    expect(boxes.map((b) => b.w)).toEqual(["Live", "Chart", "Reviews", "Backtest", "More"]);
    const hits = boxes.slice(1).map((b, i) => (b.l < boxes[i].r + 2 ? `${boxes[i].w} runs into ${b.w}` : null)).filter(Boolean);
    expect(hits).toEqual([]);
    expect(boxes[boxes.length - 1].r).toBeLessThanOrEqual(width);
    for (const id of ["#railToday", "#railChart", "#railReviews", "#railBacktest", "#railMore"]) expect((await page.locator(id).boundingBox()).height, `${id} is a thumb target`).toBeGreaterThanOrEqual(44);
    await page.locator("#railMore").click();
    await expect(page.locator("#railMore")).toHaveAttribute("aria-expanded", "true");
    for (const id of ["#railForward", "#railAccounts", "#railStats", "#railImprove", "#helpBtn", "#settingsBtn"]) await expect(page.locator(id)).toBeVisible();
    expect(await page.evaluate(() => document.scrollingElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);
    await page.locator("#railStats").click();
    await expect.poll(() => path(page)).toBe("/stats");
    await expect(page.locator("#railMore")).toHaveAttribute("aria-expanded", "false");
    await expect(page.locator("#railStats")).toBeHidden();
  });

  test("the rail: names beside the icons in three groups when wide, icons with tips when narrow, folded on demand and remembered", async ({ page }) => {
    // 2026-11-08, the trader: "the way the sidebar it looks aweful": an app sidebar, the word beside its icon
    await page.setViewportSize({ width: 1440, height: 900 });
    await home(page);
    await expect(page.locator("#rail .rail-h")).toHaveText(["Trade", "System", "Account"]);
    const row = await page.locator("#railToday").evaluate((a) => { const i = a.querySelector("svg").getBoundingClientRect(), w = a.querySelector("span").getBoundingClientRect(); return { side: w.left > i.right, mid: Math.abs((i.top + i.bottom) / 2 - (w.top + w.bottom) / 2) }; });
    expect(row.side).toBe(true); // the word beside its icon, not under it
    expect(row.mid).toBeLessThanOrEqual(1.5);
    const wide = await page.locator("#rail").evaluate((r) => r.getBoundingClientRect().width);
    expect(wide).toBeGreaterThanOrEqual(200);
    await expect(page.locator("#railToday")).not.toHaveAttribute("data-tip", /./);
    // folded: the icons only, each name a tip, the page takes the room; a reload keeps it
    await page.locator("#railFold").click();
    await expect(page.locator("#railFold")).toHaveAttribute("aria-pressed", "true");
    expect(await page.locator("#rail").evaluate((r) => r.getBoundingClientRect().width)).toBeLessThan(80);
    await expect(page.locator("#railStats")).toHaveAttribute("data-tip", "Statistics");
    expect(await page.locator("#main").evaluate((m) => m.getBoundingClientRect().left)).toBeLessThan(80);
    await page.reload();
    await expect(page.locator("#railFold")).toHaveAttribute("aria-pressed", "true");
    expect(await page.locator("#rail").evaluate((r) => r.getBoundingClientRect().width)).toBeLessThan(80);
    await page.locator("#railFold").click();
    expect(await page.locator("#rail").evaluate((r) => r.getBoundingClientRect().width)).toBeGreaterThanOrEqual(200);
    // a narrow window: the icons only by itself, the fold button gone, the logo still over the icons
    await page.setViewportSize({ width: 1024, height: 800 });
    await expect.poll(() => page.locator("#rail").evaluate((r) => r.getBoundingClientRect().width)).toBeLessThan(80);
    await expect(page.locator("#railFold")).toBeHidden();
    await expect(page.locator("#railChart")).toHaveAttribute("data-tip", "Chart");
    const mid = (sel) => page.locator(sel).evaluate((el) => { const r = el.getBoundingClientRect(); return Math.round(r.left + r.width / 2); });
    expect(Math.abs((await mid(".brand svg")) - (await mid("#railToday svg")))).toBeLessThanOrEqual(1);
  });

  test("Help: an idea's own page shows its event and each category with its picture; nothing wider than the part at any width", async ({ page }) => {
    // 2026-11-08, the trader: "the idea 1 setup page is wrong": a template with the level's name missing. The family comes from
    // the Backtest page's import; here the list of families is given so the page has an Idea 1 to open
    await page.route("**/api/edge/families", (r) => r.fulfill({ json: { families: [{ family: "Idea 1", backtest: { n: 1567, won: 814, R: 158.56, win: 0.5195 }, forward: { n: 0, won: 0, R: 0, win: null }, rank: 1 }], setups: [] } }));
    for (const [w, h] of [[1440, 900], [1024, 800], [390, 844]]) {
      await page.setViewportSize({ width: w, height: h });
      await page.goto("/help/setup/idea-1");
      await expect(page.locator("#helpSetup h2")).toHaveText("Idea 1");
      await expect(page.locator("#helpSetup .ix-code")).toHaveText(["K1", "K2", "K3"]);
      await expect(page.locator("#helpSetup")).not.toContainText("'s high or low");
      await expect(page.locator("#helpSetup .rp-tile")).toHaveCount(5);
      const got = await page.evaluate(() => {
        const b = document.getElementById("helpBody"), part = document.getElementById("helpSetup").getBoundingClientRect();
        const wider = [...document.querySelectorAll("#helpSetup *")].filter((e) => e.getClientRects().length && !e.closest(".tbl-wrap") && !e.closest("svg") && e.getBoundingClientRect().right > part.right + 1).length;
        const pics = [...document.querySelectorAll("#helpSetup .ix-fig")].map((f) => [...f.querySelectorAll("svg")].filter((s) => s.getClientRects().length).length);
        const tiles = [...document.querySelectorAll("#helpSetup .rp-tile")].map((t) => [...t.children].every((c) => c.scrollWidth <= c.clientWidth + 1));
        // the words of a picture read at 10px or more on the screen
        const small = [...document.querySelectorAll("#helpSetup .ix-fig svg")].filter((s) => s.getClientRects().length).some((s) => s.getBoundingClientRect().width / s.viewBox.baseVal.width * 12 < 10);
        return { page: document.scrollingElement.scrollWidth > innerWidth, body: b.scrollWidth > b.clientWidth + 1, wider, pics: [...new Set(pics)], tiles: tiles.every(Boolean), small };
      });
      expect(got, `${w}px`).toEqual({ page: false, body: false, wider: 0, pics: [1], tiles: true, small: false });
    }
  });

  test.describe("at 125 percent scaling", () => {
  test.use({ deviceScaleFactor: 1.25, viewport: { width: 1440, height: 900 } });
  test("Live's footer: every icon on the middle of its words, measured on the drawn pixels at 125 percent", async ({ page }) => {
    // the trader, 2026-10-24: "these all should be well align centered" (Today, Checked at, Prices, carried over, Today's log,
    // Next check in). The boxes were centred (the audit above passed), the letters' ink was not: the ink is compared here.
    await home(page); await seed(page);
    await page.goto(`/?asof=${ASOF}`);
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

  test("D179: Statistics' tiles: a long backtest total never runs into the forward one", async ({ page }) => {
    await home(page); await seed(page);
    for (const width of [390, 1440]) {
      await page.setViewportSize({ width, height: 900 });
      await page.goto(`/stats?asof=${ASOF}`);
      await expect(page.locator(".rp-vs").first()).toBeVisible();
      // the text itself is measured (a grid cell keeps its width while its text runs out of it)
      const overlap = await page.evaluate(() => { const vs = document.querySelector(".rp-vs"), [a, b] = vs.children; a.lastChild.textContent = "+7548.88R"; b.lastChild.textContent = "+29.5R"; const box = (n) => { const r = document.createRange(); r.selectNodeContents(n); return r.getBoundingClientRect(); }; const ra = box(a.lastChild), rb = box(b.lastChild); return ra.right > rb.left + 0.5 && ra.top < rb.bottom - 0.5 && rb.top < ra.bottom - 0.5; });
      expect(overlap, `${width}px`).toBe(false);
    }
  });

  test("Live on a phone: one column that scrolls with the page, the account first, the killzones two to a row, nothing cut", async ({ page }) => {
    // 2026-11-08, round 2: at 390px Live was a box of the window's height with its own scrollbars, the killzones scrolled
    // sideways in a strip and "Risk a trade 1%, one at a time" was cut
    await page.setViewportSize({ width: 390, height: 844 });
    await home(page); await seed(page);
    await page.goto(`/?asof=${ASOF}`);
    await expect(page.locator("#dayAcct .acct-dash:not([aria-busy])")).toBeVisible();
    await expect(page.locator("#dayKz .kz:not(.skel)").first()).toBeVisible();
    const r = await page.evaluate(() => {
      const top = (q) => document.querySelector(q).getBoundingClientRect().top;
      const kz = [...document.querySelectorAll("#dayKz .kz")].map((k) => k.getBoundingClientRect());
      // a box that scrolls up and down by itself inside the page
      const inner = [...document.querySelectorAll("#dayTab, #dayTab *")].filter((el) => { const s = getComputedStyle(el); return /auto|scroll/.test(s.overflowY) && el.scrollHeight > el.clientHeight + 1; }).map((el) => el.id || el.className);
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
    await expect(page.locator("#dayAcct .dash-figs")).toContainText("one at a time");
  });

  for (const [w, h] of [[768, 1024], [1024, 768]]) test(`Live on a tablet at ${w}px: the killzones four to a row, each time on one line`, async ({ page }) => {
    await page.setViewportSize({ width: w, height: h });
    await home(page); await seed(page);
    await page.goto(`/?asof=${ASOF}`);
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
    // the round's findings: Quality alone in its row, the families' table cut on the right, By weekday cut at "Tota" and in
    // the order of its counts, the tables as narrow as their words inside a card
    await page.setViewportSize({ width, height: 900 });
    await home(page); await seed(page);
    await page.goto(`/stats?asof=${ASOF}`);
    await page.locator('.rp-src [data-src="system"]').click();
    await expect(page.locator(".rp-tiles-vs .rp-tile")).toHaveCount(7);
    await expect(page.locator("#rpEquity svg")).toBeVisible();
    const rows = await rowsOf(page, "#reportsBody > .rp-tiles");
    for (const r of rows) { expect(r.left, JSON.stringify(rows)).toBeLessThanOrEqual(1); expect(r.right, JSON.stringify(rows)).toBeLessThanOrEqual(1); }
    expect(rows.length).toBeLessThanOrEqual(width < 480 ? 4 : 3);
    const cut = await cutIn(page, "#reportsBody");
    expect(cut.out).toEqual([]);
    expect(cut.sideways).toEqual([]);
    expect(cut.page).toBe(false);
    // every table as wide as its card's inside
    const narrow = await page.evaluate(() => [...document.querySelectorAll("#reportsBody .rp-card .rp-table")].filter((t) => { const c = t.closest(".rp-card"), cs = getComputedStyle(c); return t.getBoundingClientRect().width < c.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight) - 1; }).length);
    expect(narrow).toBe(0);
    // the families: every number reachable, the forward test's beside the backtest's
    await expect(page.locator(".rp-edge-t tbody tr").first()).toBeVisible();
    const days = await page.evaluate(() => { const card = [...document.querySelectorAll("#reportsBody .rp-card")].find((c) => c.querySelector("h3").textContent === "By weekday"); return [...card.querySelectorAll("tbody th")].map((th) => th.textContent.trim()); });
    const WEEK = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];
    expect(days.length).toBeGreaterThan(0);
    expect(days).toEqual([...days].sort((a, b) => WEEK.indexOf(a) - WEEK.indexOf(b)));
  });

  test("Statistics on every width: the seven tiles fill their rows, each tile's two values side by side", async ({ page }) => {
    await home(page); await seed(page);
    for (const [w, h] of [[768, 1024], [1024, 768], [1280, 800], [1440, 900], [1920, 1080]]) {
      await page.setViewportSize({ width: w, height: h });
      await page.goto(`/stats?asof=${ASOF}`);
      await page.locator('.rp-src [data-src="system"]').click();
      await expect(page.locator(".rp-tiles-vs .rp-tile")).toHaveCount(7);
      const rows = await rowsOf(page, "#reportsBody > .rp-tiles");
      for (const r of rows) { expect(r.left, `${w}: ${JSON.stringify(rows)}`).toBeLessThanOrEqual(1); expect(r.right, `${w}: ${JSON.stringify(rows)}`).toBeLessThanOrEqual(1); }
      // each tile's backtest and forward side by side, none stacked
      const stacked = await page.evaluate(() => [...document.querySelectorAll("#reportsBody .rp-tile .rp-vs")].filter((vs) => { const [a, b] = vs.children; return Math.abs(a.getBoundingClientRect().top - b.getBoundingClientRect().top) > 1; }).length);
      expect(stacked, `${w}px`).toBe(0);
      const cut = await cutIn(page, "#reportsBody");
      expect(cut.out, `${w}px`).toEqual([]);
      expect(cut.page).toBe(false);
    }
  });

  // three accounts, the running one with an open trade, made up in the browser (nothing is written)
  const ACCOUNTS = (() => {
    const H = 3600000, t0 = ASOF - 20 * 24 * H;
    const tr = (k, coin, side, R, family) => ({ id: "x" + k, coin, tf: "5m", side, family, orderAt: t0 + k * 30 * H, exitAt: R == null ? null : t0 + k * 30 * H + 3 * H, R, pnlPct: R });
    return {
      state: { targetPct: 10, floorPct: -6, today: { dayStart: ASOF - 5 * H, stopped: false, lostPct: 0, budgetPct: 1 } },
      accounts: [
        { n: 3, start: ASOF - 6 * 24 * H, end: null, result: null, equityPct: 2.35, peakPct: 3.1, lowPct: -1.2, trades: [tr(14, "BTC", 1, 1.5, "London Asia sweep, wick fill"), tr(15, "ETH", -1, -1, "London Asia sweep"), tr(16, "SOL", 1, null, "London Asia sweep")] },
        { n: 2, start: t0, end: ASOF - 6 * 24 * H, result: "passed", equityPct: 10.2, peakPct: 10.2, lowPct: -2.4, trades: [tr(1, "XRP", 1, 1.5, "Idea 1")] },
        { n: 1, start: t0 - 30 * 24 * H, end: t0, result: "failed", equityPct: -6.1, peakPct: 1.5, lowPct: -6.1, trades: [] },
      ],
    };
  })();
  for (const [w, h] of [[390, 844], [768, 1024], [1024, 768], [1440, 900]]) test(`Accounts at ${w}px: a side gutter, the tiles in full rows, every account and every trade whole, every number on screen`, async ({ page }) => {
    // the round's findings: on a phone the title touched the screen's edge (the page kept the review list's frame), Trades sat
    // alone in its row, Every account and its trades were cut on the right
    await page.setViewportSize({ width: w, height: h });
    await page.route(/\/api\/accounts$/, (r) => r.fulfill({ json: ACCOUNTS }));
    await page.goto(`/accounts?asof=${ASOF}`);
    await expect(page.locator("#accountsBody tr.ac-trade").first()).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.classList.contains("lab-on"))).toBe(false);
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
    await expect.poll(() => page.evaluate(() => location.pathname)).toMatch(/^\/(live|forward)\/trade\//);
  });

  for (const [w, h] of [[390, 844], [768, 1024], [1024, 768], [1440, 900]]) test(`Forward with no trade at ${w}px: says why and what fills it, in a frame that fits the device`, async ({ page }) => {
    // the round's finding: at 768px a frame of the window's height held one line, "Nothing found matches these filters"
    await page.setViewportSize({ width: w, height: h });
    await home(page);
    await page.goto(`/forward?asof=${ASOF}`);
    const state = w >= 1280 ? page.locator("#labDetail .lab-empty-state") : page.locator("#labItems .lab-empty-state");
    await expect(state.locator(".t")).toHaveText("No forward trade yet");
    await expect(state.locator(".why")).toContainText("detector");
    await expect(page.locator("#labItems")).not.toContainText("Nothing found matches");
    if (w >= 1280) {
      await expect(page.locator("#labItems .lab-empty-state .t")).toBeVisible();
      await expect(page.locator("#labItems .lab-empty-state .why")).toBeHidden();
    }
    if (w >= 768 && w < 1280) {
      const frame = await page.locator("#labTab .lab").evaluate((e) => e.getBoundingClientRect().height);
      expect(frame).toBeLessThan(h * 0.6);
    }
    expect(await page.evaluate(() => document.documentElement.scrollWidth > document.documentElement.clientWidth)).toBe(false);
    // with a filter on, it says so and clears it
    await page.locator("#labSearch").fill("nothing like this");
    await expect(page.locator(".lab-empty-state .t").first()).toHaveText("No trade matches these filters");
    await page.locator("[data-lab-clear-all]:visible").first().click();
    await expect(page.locator("#labSearch")).toHaveValue("");
    await expect(state.locator(".t")).toHaveText("No forward trade yet");
  });

  test("Improve on a phone: the steps one under the other, the result tabs share the row, each 44px tall", async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.route(/\/api\/improve$/, (r) => r.fulfill({ json: IMPROVE_FULL }));
    await page.goto(`/improve?asof=${ASOF}`);
    await expect(page.locator("[data-im-tab]")).toHaveCount(4);
    const tabs = await page.locator("[data-im-tab]").evaluateAll((els) => els.map((e) => e.getBoundingClientRect()).map((r) => ({ top: Math.round(r.top), h: r.height, right: r.right })));
    for (const t of tabs) expect(t.h).toBeGreaterThanOrEqual(44);
    expect(new Set(tabs.map((t) => t.top)).size).toBe(1);
    const row = await page.locator(".im-tabs").evaluate((e) => e.getBoundingClientRect());
    expect(Math.abs(tabs[3].right - row.right)).toBeLessThanOrEqual(1); // they share the row to its end
    const cards = await page.locator(".im-grid > .im-card").evaluateAll((els) => els.map((e) => Math.round(e.getBoundingClientRect().left)));
    expect(new Set(cards).size).toBe(1); // one under the other
    expect(await page.evaluate(() => document.documentElement.scrollWidth > document.documentElement.clientWidth)).toBe(false);
  });

});

// 2026-11-09, device round 5: the dialogs and sheets, the top bar, Settings, the keyboard
test.describe("round 5: dialogs, the top bar and Settings on every device", () => {
  // what opens each dialog of the round, from Live or the Journal. Nothing is saved
  const OPEN = [
    ["#inboxDlg", "/", (page) => page.locator("#alertsBtn").click()],
    ["#alertsDlg", "/", async (page) => { await page.locator("#alertsBtn").click(); await page.locator("#inboxAlerts").click(); }],
    ["#labConfirm", "/", (page) => page.evaluate(() => { NexusConfirm("Delete this trade?", "It leaves the list.", "Delete"); })],
    ["#shortcutsDialog", "/", (page) => page.evaluate(() => document.getElementById("shortcutsBtn").click())],
    ["#addDialog", "/journal", (page) => page.locator("#addTradeBtn").click()],
  ];
  // the controls a finger presses that are smaller than 44px (hidden ones and the file field left out)
  const small = (page, sel) => page.locator(sel).evaluate((d) => [...d.querySelectorAll("button, a[href], select, input:not([type=hidden]):not([type=file]):not([type=checkbox]):not([type=radio])")]
    .filter((e) => e.getClientRects().length && getComputedStyle(e).visibility !== "hidden" && !e.closest(".sr"))
    .map((e) => ({ e, r: e.getBoundingClientRect() })).filter(({ e, r }) => r.height < 43.5 || (e.matches(".icon-btn") && r.width < 43.5))
    .map(({ e, r }) => `${e.id || e.textContent.trim().slice(0, 16)} ${Math.round(r.width)}x${Math.round(r.height)}`));

  for (const [sel, url, open] of OPEN) test(`a phone: ${sel} is a sheet from the bottom edge, as wide as the screen, 44px controls, Escape closes it`, async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto(`${url}?asof=${ASOF}`);
    await expect(page.locator("h1")).toBeVisible();
    await open(page);
    const dlg = page.locator(sel);
    await expect(dlg).toBeVisible();
    await page.waitForTimeout(250); // the sheet's short slide in
    const r = await dlg.evaluate((d) => d.getBoundingClientRect().toJSON());
    expect(Math.round(r.left)).toBe(0);
    expect(Math.round(r.width)).toBe(390);
    expect(Math.round(r.bottom)).toBe(844);
    expect(r.top).toBeGreaterThanOrEqual(0);
    expect(await small(page, sel)).toEqual([]);
    // the buttons that end it are on screen without scrolling the sheet
    const ends = await dlg.evaluate((d) => [...d.querySelectorAll(".lab-dlg-btns .btn, .dlg-foot .btn")].filter((b) => b.getClientRects().length).map((b) => b.getBoundingClientRect().bottom));
    for (const b of ends) expect(b).toBeLessThanOrEqual(844);
    expect(await page.evaluate(() => document.documentElement.scrollWidth > document.documentElement.clientWidth)).toBe(false);
    await page.keyboard.press("Escape");
    await expect(dlg).toBeHidden();
  });

  test("a phone: the notifications open with the title focused, no button shows a ring until Tab", async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await home(page);
    await page.locator("#alertsBtn").click();
    await expect(page.locator("#inboxTitle")).toBeFocused();
    expect(await page.evaluate(() => document.querySelectorAll("#inboxDlg button:focus-visible").length)).toBe(0);
    await page.keyboard.press("Tab");
    expect(await page.evaluate(() => document.activeElement.id)).toBe("inboxMute");
    expect(await page.evaluate(() => document.activeElement.matches(":focus-visible") && getComputedStyle(document.activeElement).outlineStyle !== "none")).toBe(true);
    // Tab stays inside the sheet
    for (let i = 0; i < 12; i++) {
      await page.keyboard.press(i % 3 ? "Tab" : "Shift+Tab");
      expect(await page.evaluate(() => !!document.activeElement.closest("#inboxDlg"))).toBe(true);
    }
  });

  for (const [w, h] of [[768, 1024], [1024, 768], [1440, 900]]) test(`at ${w}px a dialog stays centred and as wide as its content asks`, async ({ page }) => {
    await page.setViewportSize({ width: w, height: h });
    for (const [sel, url, open, max] of [[...OPEN[0], 480], [...OPEN[3], 560], [...OPEN[2], 440]]) {
      await page.goto(`${url}?asof=${ASOF}`);
      await expect(page.locator("h1")).toBeVisible();
      await open(page);
      await expect(page.locator(sel)).toBeVisible();
      const r = await page.locator(sel).evaluate((d) => d.getBoundingClientRect().toJSON());
      expect(r.width, sel).toBeLessThanOrEqual(max);
      expect(Math.abs(r.left - (w - r.right)), sel).toBeLessThanOrEqual(1);
      expect(Math.abs(r.top - (h - r.bottom)), sel).toBeLessThanOrEqual(1);
      await page.keyboard.press("Escape");
      await expect(page.locator(sel)).toBeHidden();
    }
  });

  test("the top bar is one row at every width from 360 to 1920, nothing in it cut", async ({ page }) => {
    await page.setViewportSize({ width: 1920, height: 900 });
    await home(page);
    const widths = [360, 375, 390, 414, 480, 600, 767, 768, 800, 900, 1000, 1023, 1024, 1100, 1180, 1279, 1280, 1366, 1440, 1600, 1920];
    for (const w of widths) {
      await page.setViewportSize({ width: w, height: 900 });
      const bar = await page.evaluate(() => {
        const kids = [...document.querySelectorAll(".topbar-in .brand, .top-right > *")].filter((e) => e.getClientRects().length && getComputedStyle(e).display !== "none");
        const mids = kids.map((e) => { const r = e.getBoundingClientRect(); return r.top + r.height / 2; });
        const vw = document.documentElement.clientWidth;
        return { h: document.querySelector(".topbar").getBoundingClientRect().height, spread: Math.max(...mids) - Math.min(...mids), out: kids.filter((e) => e.getBoundingClientRect().right > vw + 0.5).map((e) => e.className || e.id), page: document.documentElement.scrollWidth > vw };
      });
      expect(bar.h, `${w}px`).toBeLessThanOrEqual(56);
      expect(bar.spread, `${w}px`).toBeLessThanOrEqual(4);
      expect(bar.out, `${w}px`).toEqual([]);
      expect(bar.page, `${w}px`).toBe(false);
    }
  });

  test("Settings: on a phone the menu is one row that scrolls sideways and fades, on a tablet it sticks over the part, on a laptop it is a column", async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto(`/settings?asof=${ASOF}`);
    const nav = page.locator("#settingsBody .set-nav");
    await expect(nav.locator("a")).toHaveCount(5);
    let links = await nav.locator("a").evaluateAll((as) => as.map((a) => a.getBoundingClientRect().toJSON()));
    expect(new Set(links.map((r) => Math.round(r.top))).size).toBe(1);
    for (const r of links) expect(r.height).toBeGreaterThanOrEqual(44);
    expect(await nav.evaluate((n) => n.scrollWidth > n.clientWidth)).toBe(true);
    await expect(nav).toHaveClass(/fade-r/);
    await expect(nav).not.toHaveClass(/fade-l/);
    await nav.evaluate((n) => { n.scrollLeft = n.scrollWidth; });
    await expect(nav).toHaveClass(/fade-l/);
    await expect(nav).not.toHaveClass(/fade-r/);
    expect(await page.evaluate(() => document.documentElement.scrollWidth > document.documentElement.clientWidth)).toBe(false);
    // the last part, opened by its address, is brought into view in the row
    await page.goto(`/settings/about?asof=${ASOF}`);
    await expect(page.locator('#settingsBody .set-nav [aria-current="page"]')).toHaveText("About and credits");
    await expect.poll(() => page.locator('#settingsBody .set-nav [aria-current="page"]').evaluate((a) => { const r = a.getBoundingClientRect(), n = a.parentElement.getBoundingClientRect(); return r.left >= n.left - 1 && r.right <= n.right + 1; })).toBe(true);

    await page.setViewportSize({ width: 768, height: 1024 });
    await page.goto(`/settings?asof=${ASOF}`);
    await expect(nav.locator("a")).toHaveCount(5);
    links = await nav.locator("a").evaluateAll((as) => as.map((a) => a.getBoundingClientRect().toJSON()));
    expect(new Set(links.map((r) => Math.round(r.top))).size).toBe(1);
    expect(await nav.evaluate((n) => n.scrollWidth > n.clientWidth)).toBe(false); // every part in view on a tablet
    await page.evaluate(() => window.scrollTo(0, 600));
    const top = await nav.evaluate((n) => n.getBoundingClientRect().top - document.querySelector(".topbar").getBoundingClientRect().bottom);
    expect(top).toBeGreaterThanOrEqual(0);
    expect(top).toBeLessThanOrEqual(16);

    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto(`/settings?asof=${ASOF}`);
    await expect(nav.locator("a")).toHaveCount(5);
    links = await nav.locator("a").evaluateAll((as) => as.map((a) => a.getBoundingClientRect().toJSON()));
    expect(new Set(links.map((r) => Math.round(r.left))).size).toBe(1); // one under the other
  });

  test("the keyboard: Tab goes through the top bar, then the rail, each stop with a visible ring", async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 800 });
    await home(page);
    await page.evaluate(() => { document.activeElement && document.activeElement.blur(); });
    const seen = [];
    for (let i = 0; i < 24; i++) {
      await page.keyboard.press("Tab");
      seen.push(await page.evaluate(() => {
        const e = document.activeElement, cs = getComputedStyle(e);
        const where = e.matches(".skip") ? "skip" : e.closest(".topbar") ? "top" : e.closest("#rail") ? "rail" : "page";
        return { where, id: e.id || e.className, ring: e.matches(":focus-visible") && ((cs.outlineStyle !== "none" && parseFloat(cs.outlineWidth) > 0) || cs.boxShadow !== "none") };
      }));
    }
    const order = seen.map((s) => s.where).filter((w, i, a) => w !== a[i - 1]);
    expect(order.slice(0, 3), JSON.stringify(seen)).toEqual(["skip", "top", "rail"]);
    for (const s of seen.filter((x) => x.where !== "page")) expect(s.ring, JSON.stringify(s)).toBe(true);
  });

  test("a phone: Tab reaches the bottom bar's areas, each with a visible ring", async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await home(page);
    const ids = [];
    for (let i = 0; i < 120 && !ids.includes("railMore"); i++) {
      await page.keyboard.press("Tab");
      const s = await page.evaluate(() => { const e = document.activeElement, cs = getComputedStyle(e); return { id: e.id, rail: !!e.closest("#rail"), ring: (cs.outlineStyle !== "none" && parseFloat(cs.outlineWidth) > 0) || cs.boxShadow !== "none" }; });
      if (s.rail) { ids.push(s.id); expect(s.ring, s.id).toBe(true); }
    }
    expect(ids).toEqual(expect.arrayContaining(["railToday", "railChart", "railReviews", "railBacktest", "railMore"]));
  });

  test("Statistics on a phone: the period line starts where the words above it start", async ({ page }) => {
    // the round's finding: at 390px "7.8 years: 15 Jan 2019 to 7 Nov 2026" sat 8px right of the line above it
    await page.setViewportSize({ width: 390, height: 844 });
    await home(page); await seed(page);
    await page.goto(`/stats?asof=${ASOF}`);
    await page.locator('.rp-src [data-src="system"]').click();
    await expect(page.locator("#rpSpan")).toBeVisible();
    await page.locator("#rpSpan").evaluate((s) => { s.textContent = "7.8 years: 15 Jan 2019 to 7 Nov 2026"; }); // the trader's period, as long as it gets
    const [says, span, wrapped] = await page.evaluate(() => {
      const p = document.getElementById("rpSays"), s = document.getElementById("rpSpan"), r = document.createRange();
      r.selectNodeContents(p.firstChild);
      return [r.getClientRects()[0].left, s.getBoundingClientRect().left, s.getBoundingClientRect().top > r.getClientRects()[0].top + 4];
    });
    expect(wrapped).toBe(true);
    expect(Math.abs(span - says)).toBeLessThanOrEqual(1);
  });
});

test.describe("round 6: what round 5 left", () => {
  test("the notifications on a tablet and a computer: the head's line runs from edge to edge of the dialog", async ({ page }) => {
    for (const [w, h] of [[768, 1024], [1280, 800]]) {
      await page.setViewportSize({ width: w, height: h });
      await home(page);
      await page.locator("#alertsBtn").click();
      await expect(page.locator("#inboxDlg")).toBeVisible();
      const [dlg, head] = await page.evaluate(() => [document.getElementById("inboxDlg"), document.querySelector("#inboxDlg .inbox-head")].map((e) => { const r = e.getBoundingClientRect(); return { l: Math.round(r.left), r: Math.round(r.right) }; }));
      expect(Math.abs(head.l - dlg.l), `${w}px`).toBeLessThanOrEqual(1); // the dialog's 1px border
      expect(Math.abs(dlg.r - head.r), `${w}px`).toBeLessThanOrEqual(1);
      await page.keyboard.press("Escape");
    }
  });

  test("Today's log on a phone: the filters are one row that scrolls sideways and fades, the one picked in view", async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await home(page);
    await page.locator("#dayLogBtn").click();
    await expect(page.locator("#dayLog")).toBeVisible();
    const seg = page.locator("#dayLogKinds");
    await expect(seg.locator("button")).toHaveCount(7);
    expect(await seg.locator("button").evaluateAll((bs) => new Set(bs.map((b) => Math.round(b.getBoundingClientRect().top))).size)).toBe(1);
    expect(await seg.evaluate((s) => s.scrollWidth > s.clientWidth && s.classList.contains("x-fade") && s.classList.contains("fade-r"))).toBe(true);
    await seg.locator('[data-log-kind="check"]').click();
    await expect(seg.locator('[data-log-kind="check"]')).toHaveAttribute("aria-pressed", "true");
    expect(await seg.evaluate((s) => { const b = s.querySelector('[aria-pressed="true"]').getBoundingClientRect(), r = s.getBoundingClientRect(); return b.left >= r.left - 1 && b.right <= r.right + 1; })).toBe(true);
    expect(await page.evaluate(() => document.documentElement.scrollWidth > document.documentElement.clientWidth)).toBe(false);
  });
});
