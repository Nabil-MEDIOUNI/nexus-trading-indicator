// The deciding test of the Simulator's path (docs/simulator.md, The path): one simulation walked from level 1 through
// graduation into its system's pages. Made up rising candles (seed-rising.py) let some 65 longs reach their targets on one
// day. The onboarding, the setup drafted and kept, a setup named on an open trade, the graduation and the system's
// Backtest go through the page, the rest of the trades through the API as the page sends them. It fails when a level
// opens before its evidence, when a setup can be changed after a result, or when the system's page does not open.
// Run: PW_CHANNEL=chrome npx playwright test cockpit/e2e/simulator-path.spec.js
const path = require("path");
const { execFileSync } = require("child_process");
const { test, expect, ASOF, seedReadable } = require("./fixtures");
const { api } = require("./simulator-helpers");
const { COINS } = require("../engine/markets.js");

test.use({ system: false, serverEnv: { NEXUS_TODAY: "2027-12-01", NEXUS_CLAUDE_CMD: path.join(__dirname, "fake-claude.py") } });

const M = 60000;
let n = 0;
const key = (s) => ({ "Idempotency-Key": `${s}-${++n}` });

// one long at the day's moment, its setup named while open when asked, played to its target, its reasons kept
async function trade(page, cid, rid, { reasons, setup }) {
  const base = `/api/v1/courses/${cid}/rounds/${rid}`;
  let r = (await api(page, "GET", base)).body;
  const c = (await api(page, "GET", `${base}/candles?tf=1m&from=${r.moment - 10 * M}&to=${r.moment}`)).body;
  const px = c.candles[c.candles.length - 1][4];
  // from level 3 the setup is named with the trade, then Claude reads whether it follows
  const p = await api(page, "POST", `${base}/positions`, { side: "long", stop: px * 0.995, target: px * 1.005, at: r.moment, ...(setup ? { setup } : {}) }, key("p"));
  expect(p.status, JSON.stringify(p.body)).toBe(201);
  const at = r.moment;
  if (setup) {
    const k = await api(page, "POST", `${base}/checks`, { at, setup }, key("k"));
    expect(k.status, JSON.stringify(k.body)).toBe(201);
  }
  r = (await api(page, "POST", `${base}/moves`, { to: at + 8 * M }, key("m"))).body;
  const pos = r.positions.find((x) => x.at === at);
  expect(pos.result && pos.result.exit, "each long reaches its target on the rising day").toBe("target");
  const w = await api(page, "POST", `${base}/reasons`, { at, reasons: reasons.map((x) => ({ words: x })) }, key("w"));
  expect(w.status, JSON.stringify(w.body)).toBe(201);
  return at;
}
const pathOf = async (page, cid) => (await api(page, "GET", `/api/v1/courses/${cid}/path`)).body;

test("one simulation from its first trade through every level into its system", async ({ page, app }) => {
  test.setTimeout(900000);
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  seedReadable(app, { ...Object.fromEntries(COINS.map((c) => [c, []])), ALGO: ["2024-01-08"] });
  execFileSync("python", [path.join(__dirname, "seed-rising.py"), app.dir, "ALGO", "2024-01-08"], { stdio: "pipe" });
  // the onboarding, through the page
  await page.goto(`/simulator?asof=${ASOF}`);
  for (let k = 0; k < 3; k++) await page.locator("#simNewGo").click();
  await page.locator("#simNewName").fill("Rising longs");
  await page.locator("#simNewGo").click();
  await expect(page).toHaveURL(/\/simulator\/c_[a-z0-9]+\/days\/r\d+/);
  const [, cid, rid] = new URL(page.url()).pathname.match(/\/simulator\/(c_[a-z0-9]+)\/days\/(r\d+)/);
  // level 1: seven trades each bring a new reason, then the same reason again: 14 trades are not enough, 15 are
  for (let i = 0; i < 7; i++) await trade(page, cid, rid, { reasons: [`Reason ${i}`, "The 4H was up"] });
  for (let i = 0; i < 7; i++) await trade(page, cid, rid, { reasons: ["Reason 0"] });
  let p = await pathOf(page, cid);
  expect([p.explained, p.quiet, p.level]).toEqual([14, 7, 1]);
  await page.goto(`/simulator/${cid}/levels/2?asof=${ASOF}`); // a level not open: its path
  await expect(page).toHaveURL(new RegExp(`/simulator/${cid}(\\?|$)`));
  await trade(page, cid, rid, { reasons: ["The 4H was up"] });
  p = await pathOf(page, cid);
  expect([p.explained, p.level, p.done[0]]).toEqual([15, 2, true]);
  // level 2: Claude drafts from his reasons, he keeps it, through the page
  await page.goto(`/simulator/${cid}?asof=${ASOF}`);
  await expect(page.locator("#simGoH")).toHaveText("Write your setups");
  await page.locator(".sim-go").click();
  await page.locator("#simDraft").click();
  await page.locator("[data-keep='0']").click();
  await expect(page.locator("#simSetTrades input:checked")).toHaveCount(15);
  await page.locator("#simSetForm button[type='submit']").click();
  await expect(page.locator(".sim-main > .sim-group .sim-setup h4")).toHaveText(["London sweep"]);
  p = await pathOf(page, cid);
  expect([p.level, p.done[1], p.loose]).toEqual([3, true, []]);
  const sid = p.setups[0].id;
  // level 3: a trade placed without its setup is refused, then placed with it, and Claude's check asked through the page
  const base = `/api/v1/courses/${cid}/rounds/${rid}`;
  let r = (await api(page, "GET", base)).body;
  const c = (await api(page, "GET", `${base}/candles?tf=1m&from=${r.moment - 10 * M}&to=${r.moment}`)).body;
  const px = c.candles[c.candles.length - 1][4];
  const unnamed = await api(page, "POST", `${base}/positions`, { side: "long", stop: px * 0.995, target: px * 1.005, at: r.moment }, key("p"));
  expect([unnamed.status, unnamed.body.type.split("/").pop()]).toEqual([422, "setup-needed"]);
  expect((await api(page, "POST", `${base}/positions`, { side: "long", stop: px * 0.995, target: px * 1.005, at: r.moment, setup: sid }, key("p"))).status).toBe(201);
  const at = r.moment;
  await page.goto(`/simulator/${cid}/days/${rid}?asof=${ASOF}`);
  await expect(page.locator(".sd-pos.is-open .sd-why .sd-line")).toHaveText("London sweep, not checked yet.");
  await page.locator("[data-chk-run]").click();
  await expect(page.locator(".sd-pos.is-open .sd-why .sd-line")).toHaveText("Follows London sweep.");
  r = (await api(page, "POST", `${base}/moves`, { to: at + 8 * M }, key("m"))).body;
  expect((await api(page, "POST", `${base}/reasons`, { at, reasons: [{ words: "Reason 0" }] }, key("w"))).status).toBe(201);
  // its result is in: the setup can no longer change (the break the path must catch)
  const locked = await api(page, "POST", `${base}/checks`, { at, setup: null }, key("k"));
  expect([locked.status, locked.body.type.split("/").pop()]).toEqual([409, "setup-locked"]);
  for (let i = 0; i < 18; i++) await trade(page, cid, rid, { reasons: ["Reason 0"], setup: sid });
  p = await pathOf(page, cid);
  expect([p.checks.last, p.level]).toEqual([19, 3]); // 19 checks: never enough
  await trade(page, cid, rid, { reasons: ["Reason 0"], setup: sid });
  p = await pathOf(page, cid);
  expect([p.checks.last, p.checks.follows, p.level, p.done[2]]).toEqual([20, 20, 4, true]);
  // level 4: thirty trades of the setup since level 3 passed, the account played over them
  let g = await api(page, "POST", `/api/v1/courses/${cid}/graduate`, {}, key("g"));
  expect([g.status, g.body.type.split("/").pop()]).toEqual([409, "not-ready"]); // too early
  for (let i = 0; i < 30; i++) await trade(page, cid, rid, { reasons: ["Reason 0"], setup: sid });
  p = await pathOf(page, cid);
  expect(p.setups[0].measure.trades).toBe(30);
  expect(p.setups[0].measure.average_R).toBeGreaterThan(0);
  expect(p.account.passed).toBeGreaterThanOrEqual(1);
  expect([p.done[3], p.can_graduate]).toEqual([true, true]);
  // the graduation, through the page, then the system's Backtest
  await page.goto(`/simulator/${cid}?asof=${ASOF}`);
  await expect(page.locator("#simGoH")).toHaveText("Ready to graduate");
  await page.locator("#simNext").click();
  await page.locator("#reviewConfirmYes").click(); // graduating asks first: its setups are fixed from then on
  expect((await api(page, "GET", `/api/v1/systems/${cid}`)).status).toBe(200);
  // its setups as rules: Claude writes each, says it back in plain words, checks it against his trades, he keeps it
  await expect(page.locator("#simGoH")).toHaveText("Write your rules");
  await page.locator(".sim-go").click();
  await expect(page).toHaveURL(new RegExp(`/simulator/${cid}/rules`));
  await expect(page.locator(".sim-setup h4")).toHaveText(["London sweep"]);
  expect(await page.locator("#systemRules, [data-rule-keep]").count()).toBe(0); // nothing to keep before a draft
  await page.locator("[data-rule-write]").click();
  await expect(page.locator(".sim-says-list li")).toHaveText(["A long at a half hour close while the 5m EMA channel is up", "Stop half a percent under the entry, target half a percent over"]);
  await expect(page.locator(".sim-setup .k").last()).toHaveText(/^It finds \d+ of your \d+ trades of this setup, and \d+ more on those days\.$/);
  expect(await page.evaluate(async (id) => (await (await fetch(`/api/v1/systems/${id}/rules`)).json()).rules[0].state, cid)).toBe("draft");
  await page.locator("[data-rule-keep]").click();
  await expect(page.locator(".sim-setup .sim-setup-h .k")).toHaveText("Kept");
  await expect(page.locator(".sd-sub").first()).toHaveText("The rule your system runs, version 1");
  await page.locator(".crumbs a", { hasText: "Rising longs" }).click();
  // the backtest: every kept rule on every readable day, in the background, the card follows it
  await expect(page.locator("#simGoH")).toHaveText("Run the backtest");
  await page.locator("#simNext").click();
  await expect(page.locator("#simGoH")).toHaveText(/^The backtest is (running|done)$/).catch(async (e) => {
    console.log("BT", JSON.stringify((await api(page, "GET", `/api/v1/systems/${cid}/backtest`)).body).slice(0, 600));
    const fs = require("fs"), logs = path.join(app.dir, "logs"), NL = String.fromCharCode(10);
    for (const f of fs.existsSync(logs) ? fs.readdirSync(logs) : []) console.log("LOG", f, fs.readFileSync(path.join(logs, f), "utf8").split(NL).filter((l) => /backtest|error|failed|denied/i.test(l)).slice(-15).join(NL));
    throw e;
  });
  await expect(page.locator("#simGoH")).toHaveText("The backtest is done", { timeout: 120000 }).catch(async (e) => {
    console.log("BT", JSON.stringify((await api(page, "GET", `/api/v1/systems/${cid}/backtest`)).body).slice(0, 600));
    const fs = require("fs"), logs = path.join(app.dir, "logs");
    const NL = String.fromCharCode(10);
    for (const f of fs.existsSync(logs) ? fs.readdirSync(logs) : []) console.log("LOG", f, fs.readFileSync(path.join(logs, f), "utf8").split(NL).filter((l) => /backtest|error|failed/i.test(l)).slice(-15).join(NL));
    throw e;
  });
  const bt = (await api(page, "GET", `/api/v1/systems/${cid}/backtest`)).body;
  expect([bt.state, bt.done, bt.of, Object.keys(bt.setups)]).toEqual(["done", bt.of, bt.of, ["London sweep"]]);
  expect(bt.of).toBeGreaterThan(0);
  await expect(page.locator(".sim-level[data-state='done'] a", { hasText: "Backtest" })).toHaveAttribute("href", `/systems/${cid}/backtest`);
  await expect(page.locator(".sim-go")).toHaveText("Open Live"); // next, the forward test: Live starts paused
  await expect(page.locator(".sim-go")).toHaveAttribute("href", `/systems/${cid}/live`);
  await page.locator(".sim-level[data-state='done'] a", { hasText: "Backtest" }).click();
  await expect(page).toHaveURL(new RegExp(`/systems/${cid}/backtest`));
  await expect(page.locator("#reviewsTab, #backtestTab, .review").first()).toBeVisible();
  g = await api(page, "POST", `/api/v1/courses/${cid}/graduate`, {}, key("g"));
  expect(g.status).toBe(409); // once is enough
  // the forward test: 30 trades of the setup that ended, losing. It fades, and goes back to the Simulator on his word
  const t0 = Date.now() + 60000, fwd = Array.from({ length: 30 }, (_, i) => ({
    id: `live|ALGO|${sid}|f${i}`, coin: "ALGO", tf: "5m", kz: "London", side: 1, orderAt: t0 + i * 3600000, entry: 100, stop: 99, target: 101,
    setup: "London sweep", system: cid, live: { state: "closed" }, result: { exit: i % 3 ? "stop" : "target", R: i % 3 ? -1 : 1, at: t0 + i * 3600000 + 600000 },
  }));
  expect((await api(page, "POST", "/api/backtest/trades/import", { trades: fwd, source: "live" })).status).toBe(200);
  await page.goto(`/simulator/${cid}/rules?asof=${ASOF}`);
  await expect(page.locator(".sim-setup .sim-err").first()).toHaveText(/^It is fading: its last 30 forward trades average -0\.3R\./);
  await page.locator("[data-rule-rework]").click();
  await page.locator("#reviewConfirmYes").click();
  await expect(page).toHaveURL(new RegExp(`/simulator/${cid}(\\?|$)`));
  await expect(page.locator("#simGoH")).toHaveText("Rework London sweep");
  expect((await api(page, "GET", `/api/v1/systems/${cid}`)).status).toBe(404); // no system while it is reworked
  // new words: measured afresh, so it cannot graduate on the record of its old words
  await page.locator(".sim-go").click();
  await page.locator("[data-edit]").click();
  await page.locator("#simSet-pass").fill("No sweep before 10:00, or a 1H close against it");
  await page.locator("#simSetForm button[type='submit']").click();
  await expect(page.locator("#simSetDlg")).toBeHidden();
  p = await pathOf(page, cid);
  expect([p.rework, p.can_graduate, p.setups[0].measure.trades]).toEqual([null, false, 0]);
  expect(errors).toEqual([]);
});
