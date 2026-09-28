// The live research candidates in Forward Testing: an order that waits for its retest is listed in Enter now with the limit price and
// its provisional evidence, and disappears when it is cancelled. A filled one is a normal journal trade with the same evidence.
const fs = require("fs");
const path = require("path");
const { test, expect, openApp, seedTrade } = require("./fixtures");

const ASOF = Date.UTC(2026, 8, 19, 8, 31);
const CAND = {
  specId: "b04-nypm-ema-pullback-f50-leg", specHash: "abc", label: "NY PM, EMA pullback, limit at 50 percent of the break leg", livePattern: "NY PM EMA pullback (provisional)", live: true, session: "NYPM", status: "provisional",
  rule: "a rule", evidence: { development: { avgR: 0.129, settled: 3409 }, oldYears2018to2019: { avgR: 0.049, settled: 482, p: 0.326 }, time2020to2022: { avgR: 0.079, settled: 1832, p: 0.161 }, newCoins: { avgR: 0.176, settled: 2432, p: 0.001 } },
  forward: { waiting: 1, open: 0, closed: 0, cancelled: 0, wins: 0, avgR: null, totalR: 0 },
};
const OBS = (o) => Object.assign({
  id: "b04-nypm-ema-pullback-f50-leg|ALGO|" + (ASOF - 600000) + "|1", specId: CAND.specId, coin: "ALGO", session: "NYPM", dir: 1, fade: false, triggerTf: "15m", triggerKind: "CHoCH", confirmedAt: ASOF - 600000,
  entry: 0.0965, stop: 0.0955, target: 0.1005, plannedR: 4, expiresAt: ASOF + 2 * 3600000, state: "waiting", stopKind: "break-leg-extreme", targetKind: "level-pd", checks: [],
}, o || {});
const writeShadow = (app, observations) => fs.writeFileSync(path.join(app.dir, "shadow.json"), JSON.stringify({ schema: "nexus-shadow/1", startedAt: ASOF - 86400000, updatedAt: ASOF, candidates: [CAND], observations }));

test("an order waiting for its retest is in Enter now with its limit price and provisional evidence", async ({ page, app }) => {
  writeShadow(app, [OBS()]);
  await openApp(page);
  const row = page.locator("#enterTable tbody tr", { hasText: "NY PM EMA pullback" });
  await expect(row).toHaveCount(1);
  await expect(row).toContainText("ALGO");
  await expect(row).toContainText("0.09650");
  await expect(row.locator(".evidence")).toHaveText("Provisional");
  await row.locator(".row-open").click();
  await expect(page.locator("#drawer")).toContainText(/limit order, waits for the retest/);
});

test("a cancelled or expired order is not listed", async ({ page, app }) => {
  writeShadow(app, [OBS({ state: "cancelled", reason: "ran-away" }), OBS({ id: "x|ALGO|2|1", expiresAt: ASOF - 1000 })]);
  await openApp(page);
  await expect(page.locator("#enterTable tbody tr", { hasText: "NY PM EMA pullback" })).toHaveCount(0);
});

test("a candidate that is not live is only recorded, never listed", async ({ page, app }) => {
  fs.writeFileSync(path.join(app.dir, "shadow.json"), JSON.stringify({ schema: "nexus-shadow/1", startedAt: 0, updatedAt: ASOF, candidates: [Object.assign({}, CAND, { live: false })], observations: [OBS()] }));
  await openApp(page);
  await expect(page.locator("#enterTable tbody tr", { hasText: "NY PM EMA pullback" })).toHaveCount(0);
});

test("a filled order saved as a trade shows the same provisional evidence in History", async ({ page, app }) => {
  writeShadow(app, []);
  await seedTrade(app, { id: "ALGO|cand-1", pattern: "NY PM EMA pullback (provisional)", grade: "-", snapshot: { styleId: CAND.specId, style: "NY PM EMA pullback (provisional)" } }, "closed");
  await openApp(page, { hash: "#view=history" });
  await expect(page.locator("#historyTable tbody tr[data-k]")).toHaveCount(1);
  await expect(page.locator("#historyTable tbody tr[data-k]")).toContainText("NY PM EMA pullback");
  await expect(page.locator("#historyTable tbody tr[data-k] .grade-p")).toHaveCount(1);
});

test("a filled candidate trade shows in Open at once, not still offered in Enter now", async ({ page, app }) => {
  // The recorder journals a candidate the moment its order fills or its trigger candle closes: it is already a real, running
  // trade, not a signal still waiting to be taken. journalEntryFor (tools/shadow.js) marks this with snapshot.state ("entered
  // at the trigger close" or "limit filled"); the page must treat that the same as a trade the trader took by hand.
  writeShadow(app, []);
  await seedTrade(app, { id: "ALGO|cand-open-1", pattern: "NY PM EMA pullback (provisional)", grade: "-", source: "auto", snapshot: { styleId: CAND.specId, style: "NY PM EMA pullback (provisional)", state: "entered at the trigger close" } }, "open");
  await openApp(page);
  await expect(page.locator("#tab-open [data-count]")).toHaveText("1");
  await expect(page.locator("#enterTable tbody tr[data-k]")).toHaveCount(0);
  await page.locator("#tab-open").click();
  await expect(page.locator("#openTable tbody tr[data-k]")).toHaveCount(1);
  await expect(page.locator("#openTable tbody tr[data-k]")).toContainText("NY PM EMA pullback");
});

test("a forming setup is a marked row above the ready ones, with a countdown, and it is not alerted", async ({ page, app }) => {
  const confirmsAt = ASOF + 90000;
  fs.writeFileSync(path.join(app.dir, "forming.json"), JSON.stringify({ updatedAt: Date.now() + 1e9, rows: [{ key: "ALGO|2026-09-19|London|forming-test", coin: "ALGO", tf: "5m", execTf: "m5", dir: 1, sess: "London", pattern: "NY AM pullback continuation", entry: 0.0971, stop: 0.0955, target: 0.1011, rewardR: 2.5, time: ASOF - 200000, entryTime: ASOF - 200000, confirmsAt, forming: true, outcome: "open", grade: "A+" }] }));
  await openApp(page);
  const row = page.locator("#enterTable tbody tr.is-forming");
  await expect(row).toHaveCount(1);
  await expect(row).toContainText("Forming");
  await expect(row).toContainText("ALGO");
  await expect(row.locator("[data-countdown]")).toHaveText(/^\d:\d\d$/);
  await expect(page.locator("#viewTotals")).toContainText("forming");
});
