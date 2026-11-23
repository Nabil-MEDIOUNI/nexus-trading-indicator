// What the Simulator's browser tests share (simulator.spec.js, simulator-day.spec.js): a request made by hand, one readable
// day with its real candles, a simulation made in one request with its first day, and the wait for a day's chart.
const path = require("path");
const { execFileSync } = require("child_process");
const { expect, ASOF, seedReadable } = require("./fixtures");
const { COINS } = require("../engine/markets.js");

const api = (page, method, p, body, headers = {}) => page.evaluate(async ([m, u, b, h]) => {
  const r = await fetch(u, { method: m, headers: { "Content-Type": "application/json", ...h }, body: b === undefined ? undefined : JSON.stringify(b) });
  return { status: r.status, body: await r.json().catch(() => null) };
}, [method, p, body, headers]);

// every market counted, one readable day: ALGO on the 8th of January 2024, its real candles in the test's own store. A course
// deals from all his markets, so that day is the one it can deal
function oneDay(app) {
  seedReadable(app, { ...Object.fromEntries(COINS.map((c) => [c, []])), ALGO: ["2024-01-08"] });
  execFileSync("python", [path.join(__dirname, "seed-candles.py"), app.dir, "ALGO", "2024-01-08"], { stdio: "pipe" });
}

// a simulation made in one request, its first day dealt: { cid, rid, round }
async function newCourse(page, name = "Teaching") {
  const c = await api(page, "POST", "/api/v1/courses", { name, style: "day" }, { "Idempotency-Key": `${name}-new` });
  expect(c.status, JSON.stringify(c.body)).toBe(201);
  const r = await api(page, "POST", `/api/v1/courses/${c.body.id}/rounds`, { kind: "blind" }, { "Idempotency-Key": `${name}-day` });
  expect(r.status, JSON.stringify(r.body)).toBe(201);
  return { cid: c.body.id, rid: r.body.id, round: r.body };
}

// a day open in the page: its panel painted and the shared chart's replay standing at the day's moment
async function openDay(page, cid, rid) {
  await page.goto(`/simulator/${cid}/days/${rid}?asof=${ASOF}`);
  await expect(page.locator("#sdWhen")).not.toHaveText(/^\s*$/);
  await page.waitForFunction(() => typeof ChartView !== "undefined" && ChartView.day && ChartView.chart.replay.state().on && ChartView.chart.state.bars.length > 0, null, { timeout: 30000 });
}

// a day with one trade, ended: a long placed at the price of the day's moment, the day moved to its last minute, the
// trade submitted and the day ended. Returns the day as the server says it then
async function endedDay(page, cid, rid, round) {
  const base = `/api/v1/courses/${cid}/rounds/${rid}`, k = (s) => ({ "Idempotency-Key": `${rid}-${s}` });
  const c = (await api(page, "GET", `${base}/candles?tf=15m&from=${round.moment - 7200000}&to=${round.moment}`)).body;
  const last = c.candles.length ? c.candles[c.candles.length - 1][4] : c.forming[4];
  const p = await api(page, "POST", `${base}/positions`, { side: "long", stop: last * 0.995, target: last * 1.01, at: round.moment }, k("p"));
  expect(p.status, JSON.stringify(p.body)).toBe(201);
  expect((await api(page, "POST", `${base}/moves`, { to: round.end }, k("end"))).status).toBe(200);
  expect((await api(page, "POST", `${base}/positions/${p.body.positions[0].id}/submit`, {}, k("s"))).status).toBe(200);
  const e = await api(page, "POST", `${base}/end`, {}, k("e"));
  expect(e.status, JSON.stringify(e.body)).toBe(200);
  return e.body;
}

const day = async (page, cid, rid) => (await api(page, "GET", `/api/v1/courses/${cid}/rounds/${rid}`)).body;

module.exports = { api, oneDay, newCourse, openDay, day, endedDay };
