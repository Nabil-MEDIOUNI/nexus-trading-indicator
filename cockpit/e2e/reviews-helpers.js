// What the Reviews browser tests share (the reviews-*.spec.js files): the seeded setups, the waits and the steps of a review.
const { expect, ASOF, seedReviewTrades } = require("./fixtures");
const fs = require("fs");
const path = require("path");

// the Review is the Reviews page (your trades) and the Backtest and Live lists
async function goBacktest(page) { await page.evaluate(() => { history.pushState({ nx: 1 }, "", "/backtest" + location.search); readHash(); }); } // the Backtest's list
async function goReviews(page) { await page.locator("#railReviews").click(); await page.evaluate(() => { history.pushState({ nx: 1 }, "", "/review" + location.search); readHash(); }); } // your trades' pages, the newest first

const AT = ASOF - 4 * 3600000 - ((ASOF - 4 * 3600000) % 900000);
// a trade of the trader's own k quarters of an hour before AT, Go said: the Reviews tests' trades
const setup = (k, side = 1) => ({ id: `mine|${AT - k * 900000}|seed${k}`, coin: "ALGO", tf: "15m", side, entryTime: AT - k * 900000, entry: 0.0968, stop: side === 1 ? 0.0955 : 0.0981, target: side === 1 ? 0.099 : 0.0946 });
// extra (optional): fields of a trade by its id, for example { [idOf(1)]: { submitted: true } }
function seed(app, n = 3, extra) {
  seedReviewTrades(app, Array.from({ length: n }, (_, k) => { const t = setup(k + 1); return Object.assign(t, (extra || {})[t.id] || {}); }));
}
const idOf = (k) => setup(k).id;
const chartReady = () => typeof ChartView !== "undefined" && ChartView.review && ChartView.chart && ChartView.chart.replay.on && ChartView.chart.state.ready;
// the trader: "I cannot have an empty chart": a list opens with nothing picked, so a test picks its first trade, as the trader does
const ready = async (page) => {
  await page.waitForFunction(() => !!document.querySelector("#reviewItems button[data-trade]") || (typeof ChartView !== "undefined" && ChartView.chart && ChartView.chart.state.ready));
  if (await page.locator(".review.review-nochart").count()) await page.locator("#reviewItems button[data-trade]").first().click();
  await page.waitForFunction(chartReady);
};
const trades = (page) => page.evaluate(() => fetch("/api/reviews/trades").then((r) => r.json()).then((d) => d.trades));
// the verdict's quick answers are Claude's proposal: ask for it, unless it is there
const propose = async (page) => { if (!(await page.locator(".review-quick-group").count())) await page.locator("#reviewPropose").click(); await expect(page.locator(".review-quick-group").first()).toBeVisible({ timeout: 15000 }); };
// the talk with Claude is a window of its own: open it, unless it is open
const talk = async (page) => { if (!(await page.locator("#reviewTalk").isVisible())) await page.locator("#reviewTalkOpen").click(); await expect(page.locator("#reviewTalk")).toBeVisible(); };
// the verdict and the script show once the talk is done; a test that starts there seeds a finished talk first (the trader's word and Claude's done)
const finished = async (page, id) => { await page.goto("/review?asof=" + ASOF); await ready(page); await page.evaluate((id) => fetch("/api/reviews/trades/update", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ id, changes: { dialog: [{ from: "trader", text: "the sweep took the level" }, { from: "claude", text: "Done.", done: "I have what the script needs.", wrapped: true }] } }) }).then((r) => r.json()), id); };
const openReviews = async (page, rest = "") => { await page.goto(`/review${rest}?asof=${ASOF}`); await ready(page); };

module.exports = { goBacktest, goReviews, AT, setup, seed, idOf, chartReady, ready, trades, propose, talk, finished, openReviews };
