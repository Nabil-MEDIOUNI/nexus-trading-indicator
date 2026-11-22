// What the Simulator's browser tests share (simulator.spec.js, simulator-day.spec.js): a request made by hand, one readable
// day with its real candles, a game made in one request with its first day, and the wait for a day's chart.
const path = require("path");
const { execFileSync } = require("child_process");
const { expect, ASOF, seedReadable } = require("./fixtures");
const { COINS } = require("../engine/markets.js");

const api = (page, method, p, body, headers = {}) => page.evaluate(async ([m, u, b, h]) => {
  const r = await fetch(u, { method: m, headers: { "Content-Type": "application/json", ...h }, body: b === undefined ? undefined : JSON.stringify(b) });
  return { status: r.status, body: await r.json().catch(() => null) };
}, [method, p, body, headers]);

// every market counted, one readable day: ALGO on the 8th of January 2024, its real candles in the test's own store. A game
// deals from all his markets, so that day is the one it can deal
function oneDay(app) {
  seedReadable(app, { ...Object.fromEntries(COINS.map((c) => [c, []])), ALGO: ["2024-01-08"] });
  execFileSync("python", [path.join(__dirname, "seed-candles.py"), app.dir, "ALGO", "2024-01-08"], { stdio: "pipe" });
}

// his path made in one request, its first day dealt: { gid, rid, round }
async function newGame(page, name = "Teaching") {
  const g = await api(page, "POST", "/api/v1/games", { name, style: "day", mode: "teach" }, { "Idempotency-Key": `${name}-new` });
  expect(g.status, JSON.stringify(g.body)).toBe(201);
  const r = await api(page, "POST", `/api/v1/games/${g.body.id}/rounds`, { kind: "blind" }, { "Idempotency-Key": `${name}-day` });
  expect(r.status, JSON.stringify(r.body)).toBe(201);
  return { gid: g.body.id, rid: r.body.id, round: r.body };
}

// a day open in the page: its panel painted and the shared chart's replay standing at the day's moment
async function openDay(page, gid, rid) {
  await page.goto(`/simulator/days/${rid}?asof=${ASOF}`);
  await expect(page.locator("#sdWhen")).not.toHaveText(/^\s*$/);
  await page.waitForFunction(() => typeof ChartView !== "undefined" && ChartView.day && ChartView.chart.replay.state().on && ChartView.chart.state.bars.length > 0, null, { timeout: 30000 });
}

const day = async (page, gid, rid) => (await api(page, "GET", `/api/v1/games/${gid}/rounds/${rid}`)).body;

module.exports = { api, oneDay, newGame, openDay, day };
