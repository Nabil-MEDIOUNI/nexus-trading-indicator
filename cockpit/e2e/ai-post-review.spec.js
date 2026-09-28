// The post-trade AI review and the evidence in the browser: the review sits in the existing trade panel, the chart and the
// Market Direction Table keep working whatever the AI does, the same-time alternative is drawn dashed, the trader's decision
// buttons work, and no Take / Maybe / Skip word is left in the lists. Claude is the fake one (tests/fixtures/fake-claude).
const path = require("path");
const { test, expect, openApp, COCKPIT, ALGO } = require("./fixtures");
const S = require("../engine/detector.js");

const FAKE = path.join(COCKPIT, "tests", "fixtures", "fake-claude", process.platform === "win32" ? "fake_claude.cmd" : "fake_claude");
const FIXTURE = path.join(COCKPIT, "tests", "fixtures", "kraken-algo-2026-09-19.json");
const END = ALGO.m5[ALGO.m5.length - 1].time + 300000;
const on = (extra) => ({ NEXUS_AI_REVIEW: "1", CLAUDE_BIN: FAKE, NEXUS_AI_TIMEOUT: "30", NEXUS_POST_REVIEW_FIXTURE: FIXTURE, NEXUS_POST_REVIEW_NOW: String(END), ...extra });
const SETUP = S.scan(S.prepare(ALGO, { fee: 0.0005 }), [S.STYLE_SWEEP], { fromTime: Date.UTC(2026, 8, 19, 6, 0) }).setups[0];
const TRADE_ID = "ALGO|" + SETUP.key;

// The ALGO long of 2026-09-19 as the journal saves it, closed at the stop: the server starts the post-trade review.
async function saveLoss(app, { id = TRADE_ID, source = "auto", time = SETUP.time, won = false } = {}) {
  const post = (b) => fetch(app.url + "/api/journal", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(b) });
  const snapshot = { styleId: SETUP.styleId, facts: SETUP.facts, ...(source === "auto" ? { sweepTime: SETUP.time, entryTime: SETUP.entryTime } : {}) };
  await post({ id, status: "open", coin: "ALGO", tf: "15m", time, sess: SETUP.sess, pattern: SETUP.pattern, dir: SETUP.dir, grade: SETUP.grade, entry: SETUP.entry, stop: SETUP.stop, target: SETUP.target, rewardR: SETUP.rewardR, riskUsd: 50, source, snapshot });
  await post(won ? { id, status: "closed", outcome: "win", rMultiple: 1.46, exitKind: "target", exitPrice: SETUP.target, resolvedTime: SETUP.time + 2 * 3600000 }
    : { id, status: "closed", outcome: "loss", rMultiple: -1.04, exitKind: "stop", exitPrice: SETUP.stop, resolvedTime: SETUP.time + 2 * 3600000 });
}
async function openTrade(page, id = TRADE_ID) {
  await openApp(page, { hash: "#view=history" });
  await page.locator(`#historyTable tbody tr[data-k="${id}"] .row-open`).click();
  await page.waitForFunction(() => chart.lay && chart.row);
}
// the chart and the Market Direction Table, read from the chart itself
const chartState = (page) => page.evaluate(() => {
  const ind = chart.indicators();
  return { canvases: document.querySelectorAll("#chartWrap canvas").length, drawn: !!chart.lay, rows: ind && ind.table ? ind.table.rows.map((r) => [r.tf, r.internal, r.swing, r.ema]) : null, shadow: ((chart.shadows || []).find((x) => /^AI pick/.test(x.label || "")) || {}).id || null };
});

test.describe("evidence instead of Take / Maybe / Skip", () => {
  test("Enter now shows the evidence with the sample, and no one-word verdict", async ({ page }) => {
    await openApp(page, { start: true });
    const cell = page.locator("#enterTable tbody tr[data-k] td[data-c=trust]").first();
    await expect(cell.locator(".evidence")).toHaveText(/^(Supported|Mixed|Negative|Insufficient)$/);
    await expect(cell).toContainText(/n \d+/);
    await expect(cell.locator(".evidence")).toHaveAttribute("title", /comparable trades .* Holdout, the year before: .* Recent 90 days: /);
    await expect(page.locator("#enterTable thead")).toContainText("Evidence");
    await expect(page.locator("#enterTable")).not.toContainText(/\b(Take|Maybe|Skip)\b/);
  });
});

test.describe("off by default", () => {
  test("a loss gets no AI review panel and the chart and table are as before", async ({ page, app }) => {
    await saveLoss(app);
    await openTrade(page);
    await expect(page.locator("#aiPostBox")).toBeHidden();
    const st = await chartState(page);
    expect(st.drawn).toBe(true);
    expect(st.rows.length).toBeGreaterThanOrEqual(6);
  });
});

test.describe("a loss with a correction", () => {
  test.use({ serverEnv: on({ FAKE_CLAUDE_POST_MODE: "correction", FAKE_CLAUDE_DELAY: "2" }) });
  test("the review arrives in the trade panel, the table stays the same, and Keep, Reject and Review later work", async ({ page, app }) => {
    await saveLoss(app);
    await openTrade(page);
    await expect(page.locator("#aiPostBox")).toBeVisible();
    const pending = await chartState(page);
    expect(pending.drawn).toBe(true); // the chart works while the AI is pending
    expect(pending.rows.length).toBeGreaterThanOrEqual(6);
    await expect(page.locator("#aiPostBody")).toContainText("Suggested correction", { timeout: 40000 });
    await expect(page.locator("#aiPostBody")).toContainText("Detector review");
    const done = await chartState(page);
    expect(done.rows).toEqual(pending.rows); // the table keeps the entry values, the AI text never replaces it
    expect(done.canvases).toBe(pending.canvases); // no second chart or overlay
    const btn = (name) => page.locator(`#aiPostBody [data-ai-decision=${name}]`);
    await btn("keep").click();
    await expect(page.locator("#aiPostBody")).toContainText("Kept: queued for the nightly test, not live");
    await expect(btn("keep")).toHaveAttribute("aria-pressed", "true");
    await btn("later").click();
    await expect(page.locator("#aiPostBody")).toContainText("Review later: no effect yet");
    await btn("reject").click();
    await expect(page.locator("#aiPostBody")).toContainText("Rejected: it will not influence research");
    const st = await (await fetch(app.url + "/api/ai")).json();
    expect(st.decisions[TRADE_ID].decision).toBe("reject");
    expect(await (await fetch(app.url + "/api/settings")).json()).not.toHaveProperty("options.skipWhen", expect.arrayContaining([st.corrections[TRADE_ID].condition.slice(5)]));
  });
});

test.describe("a normal loss", () => {
  test.use({ serverEnv: on({ FAKE_CLAUDE_POST_MODE: "normal" }) });
  test("needs no decision and draws no shadow", async ({ page, app }) => {
    await saveLoss(app);
    await openTrade(page);
    await expect(page.locator("#aiPostBody")).toContainText("Valid setup, normal loss. No correction suggested.", { timeout: 40000 });
    await expect(page.locator("#aiPostBody [data-ai-decision]")).toHaveCount(0);
    expect((await chartState(page)).shadow).toBe(null);
  });
});

test.describe("a same-time alternative", () => {
  test.use({ serverEnv: on({ FAKE_CLAUDE_POST_MODE: "shadow" }) });
  test("is drawn dashed on the chart next to the real position, in every timeframe", async ({ page, app }) => {
    await saveLoss(app);
    await openTrade(page);
    await expect(page.locator("#aiPostBody")).toContainText("same-time alternative", { timeout: 40000 });
    await expect.poll(async () => (await chartState(page)).shadow).toMatch(/^(variant|setup):/);
    await page.locator('#tfTabs [data-tf="5m"]').click();
    await page.waitForFunction(() => chart.tf === "5m" && chart.lay);
    expect((await chartState(page)).shadow).toMatch(/^(variant|setup):/);
    expect((await chartState(page)).canvases).toBeLessThanOrEqual(3);
  });
});

test.describe("a winning trade Nexus missed", () => {
  test.use({ serverEnv: on({ FAKE_CLAUDE_POST_MODE: "missed" }) });
  test("shows which live check kept Nexus from showing it and every check", async ({ page, app }) => {
    // 08:15 UTC: the sweep triggered at 08:10, the EMA was against the long
    await saveLoss(app, { id: "m-missed", source: "manual", time: Date.UTC(2026, 8, 19, 8, 15), won: true });
    await openTrade(page, "m-missed");
    const body = page.locator("#aiPostBody");
    await expect(body).toContainText("Missed by Nexus. The check that blocked it: the 1H EMA is with the trade.", { timeout: 40000 });
    await expect(body).toContainText("A winning trade");
    await expect(body).toContainText(/The Nexus sweep trigger: 5m at \d\d:\d\d Berlin, 5 minutes before your entry/);
    await expect(body.locator(".ai-post-checks li.fail")).toHaveCount(1);
    await expect(body.locator(".ai-post-checks li.blocking")).toContainText("EMA");
    expect(await body.locator(".ai-post-checks li.pass").count()).toBeGreaterThanOrEqual(1);
    await expect(body.locator("[data-ai-decision=keep]")).toHaveCount(0); // London 1H pullback is not live: nothing relaxable to test
    const st = await chartState(page);
    expect(st.drawn).toBe(true);
    expect(st.rows.length).toBeGreaterThanOrEqual(6);
  });
});

test.describe("what if", () => {
  const TOOL = path.join(COCKPIT, "tests", "fixtures", "fake-test-change.js");
  test.use({ serverEnv: { NEXUS_POST_REVIEW_FIXTURE: FIXTURE, NEXUS_POST_REVIEW_NOW: String(END), NEXUS_TEST_CHANGE_TOOL: TOOL } });
  test("lists the alternatives with how each would have ended, draws the ticked ones and backtests a change, with the AI off", async ({ page, app }) => {
    await saveLoss(app);
    await openTrade(page);
    const box = page.locator("#whatIfBody");
    await expect(box).toContainText("Today's live rule would have skipped this trade.", { timeout: 30000 });
    await expect(box.locator(".wi-alt").first()).toContainText("Would have ended:");
    const first = box.locator("[data-wi-show]").first(), id = await first.getAttribute("data-wi-show");
    if (!(await first.isChecked())) await first.check();
    await expect.poll(() => page.evaluate(() => (chart.shadows || []).map((x) => x.id))).toContain(id);
    await first.uncheck();
    await expect.poll(() => page.evaluate(() => (chart.shadows || []).map((x) => x.id))).not.toContain(id);
    await box.locator("[data-wi-test]").first().click();
    await expect(box).toContainText("Would not have helped.", { timeout: 30000 });
    await expect(box).toContainText("The year before:");
    await expect(page.locator("#aiPostBox")).toBeHidden(); // the AI review is off: What if works on its own
    const st = await chartState(page);
    expect(st.rows.length).toBeGreaterThanOrEqual(6);
  });
});

test.describe("Claude missing", () => {
  test.use({ serverEnv: on({ CLAUDE_BIN: "no-such-claude-executable" }) });
  test("the review says unavailable and the chart and table still work", async ({ page, app }) => {
    await saveLoss(app);
    await openTrade(page);
    await expect(page.locator("#aiPostBody")).toContainText("Unavailable", { timeout: 40000 });
    // Try again asks the server for a fresh attempt (still unavailable here, Claude is still missing)
    const again = page.waitForResponse((res) => res.url().endsWith("/api/ai/post-review") && res.request().method() === "POST");
    await page.locator("#aiPostBody [data-ai-ask]").click();
    const res = await again;
    expect(res.status()).toBe(200);
    expect((await res.json()).started).toBe(true);
    await expect(page.locator("#aiPostBody")).toContainText("Unavailable", { timeout: 40000 });
    await expect(page.locator("#aiPostBody [data-ai-ask]")).toHaveText("Try again");
    const st = await chartState(page);
    expect(st.drawn).toBe(true);
    expect(st.rows.length).toBeGreaterThanOrEqual(6);
  });
});

test.describe("a manual loss", () => {
  test.use({ serverEnv: on({ FAKE_CLAUDE_POST_MODE: "manual" }) });
  test("is reviewed apart from the detector, with its chart and table", async ({ page, app }) => {
    await saveLoss(app, { id: "manual-1", source: "manual", time: Date.UTC(2026, 8, 19, 8, 0) });
    await openTrade(page, "manual-1");
    await expect(page.locator("#aiPostBody")).toContainText("Manual trade", { timeout: 40000 });
    await expect(page.locator("#aiPostBody")).toContainText("outside the written strategy");
    await expect(page.locator("#aiPostBody")).toContainText("says nothing about the detector");
    const st = await chartState(page);
    expect(st.drawn).toBe(true);
    expect(st.rows.length).toBeGreaterThanOrEqual(6);
  });
});
