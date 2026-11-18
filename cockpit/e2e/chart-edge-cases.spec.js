// The Chart under the candles that break indicators (2026-11-18, the trader: "stress test the indicators, and consider their
// edge cases"). Each case is a made up coin the page asks the server for: no candles, one candle, fewer than a pivot length,
// holes, a market listed a day ago, a futures market closed at the weekend, prices of 1e-8, flat candles, a weekly chart of
// a few weeks. For each the chart and the Nexus table show a clear state, nothing throws, every drawn price is the coin's own
// and nothing drawn lies after the chart's moment. The engine's side of the same cases: tests/chart-edge-cases.test.js.
const { test, expect, ASOF } = require("./fixtures");
const { chartStart } = require("./chart-helpers");

test.beforeEach(chartStart);

const MIN = 60000, DAY = 1440 * MIN;
const TF_MS = { "1m": MIN, "5m": 5 * MIN, "15m": 15 * MIN, "1h": 60 * MIN, "4h": 240 * MIN, "1d": DAY, "1w": 7 * DAY };
const open = (tf, t) => (tf === "1w" ? Math.floor((t - 4 * DAY) / TF_MS[tf]) * TF_MS[tf] + 4 * DAY : Math.floor(t / TF_MS[tf]) * TF_MS[tf]);
// the made up coins: from when they trade, their price, which minutes have no candle
const COINS = {
  PEPE: { p0: 1.2e-8 }, // tiny prices
  BONK: { p0: 2.4e-5 },
  JTO: { from: ASOF - 15 * MIN, p0: 2.1 }, // one 15m candle, a handful of minutes
  ARB: { from: ASOF - 7 * 15 * MIN, p0: 0.3 }, // fewer 15m candles than a pivot length
  ASTER: { from: ASOF - DAY, p0: 1.1 }, // listed a day ago: no weekly history at all
  ENA: { p0: 0.5, hole: (t) => (t % (6 * 3600000)) < 3600000 }, // an exchange hole of an hour every six hours
  GOLD: { p0: 3650, hole: (t) => { const d = new Date(t), wd = d.getUTCDay(), h = d.getUTCHours(); return h === 22 || wd === 6 || (wd === 5 && h >= 22) || (wd === 0 && h < 23); } }, // closed at the weekend
  TIA: { p0: 4, flat: true }, // the same price on every candle
  ZRO: { from: ASOF - 20 * DAY, p0: 2.5 }, // three weeks: a weekly chart of three candles
  KAITO: { p0: 1, empty: true }, // the server has no candle of it
};
// a seeded walk that stays within 20 percent of the coin's price, so a price from another coin is plain to see
function candle(coin, tf, t) {
  const c = COINS[coin], ms = TF_MS[tf];
  let a = (t / ms) ^ (coin.charCodeAt(0) * 7919);
  const rnd = () => { a = (a + 0x6d2b79f5) >>> 0; let x = a; x = Math.imul(x ^ (x >>> 15), x | 1); x ^= x + Math.imul(x ^ (x >>> 7), x | 61); return ((x ^ (x >>> 14)) >>> 0) / 4294967296; };
  if (c.flat) return [t, c.p0, c.p0, c.p0, c.p0, 1];
  const mid = c.p0 * (1 + 0.1 * Math.sin(t / (ms * 37)) + 0.05 * (rnd() - 0.5)), o = mid * (1 + (rnd() - 0.5) * 0.01), cl = mid * (1 + (rnd() - 0.5) * 0.01);
  return [t, o, Math.max(o, cl) * (1 + rnd() * 0.004), Math.min(o, cl) * (1 - rnd() * 0.004), cl, 1 + rnd() * 9];
}
const inRange = (coin, p) => p >= COINS[coin].p0 * 0.8 && p <= COINS[coin].p0 * 1.2;

async function fakeCoins(page) {
  await page.route(/\/api\/candles\?/, async (route) => {
    const u = new URL(route.request().url()), coin = u.searchParams.get("coin"), tf = u.searchParams.get("tf");
    const c = COINS[coin];
    if (!c && tf === "1w") return route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ coin, tf, candles: [], forming: null, holes: [], complete: true, gone: false, missing: false }) }); // the saved ALGO candles have no weekly ones
    if (!c) return route.fallback(); // ALGO: the saved candles of the fixtures
    const ms = TF_MS[tf], from = Number(u.searchParams.get("from")), to = Number(u.searchParams.get("to")), now = ASOF + 5 * MIN;
    const rows = [];
    if (!c.empty) for (let t = open(tf, Math.max(from, c.from || 0)); t <= to && t + ms <= now; t += ms) if (t >= (c.from ? open(tf, c.from) : 0) && !(c.hole && c.hole(t))) rows.push(candle(coin, tf, t));
    return route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ coin, tf, candles: rows, forming: null, holes: [], complete: true, gone: false, missing: false, closedOnly: true }) });
  });
}
async function show(page, coin, tf) {
  await page.evaluate(([c, t]) => { const s = document.querySelector("#cvCoin"); if (s.value !== c) { s.value = c; s.dispatchEvent(new Event("change")); } if (ChartView.view.tf !== t) document.querySelector(`#cvTfs [data-tf="${t}"]`).click(); }, [coin, tf]);
  await page.waitForFunction(([c, t]) => ChartView.chart.state.ready === `${c}|${t}` && ChartView.chart.state.full === `${c}|${t}`, [coin, tf], { timeout: 15000 });
  await page.waitForFunction(([c, t]) => { const el = document.querySelector("#cvTable"); return el.getAttribute("aria-busy") === "false" && (el.dataset.for || "").startsWith(`${c}|${t}|`); }, [coin, tf], { timeout: 15000 });
}
// what the chart drew (its own dump, nexus-chart.js snapshot) and the table, read in the page
const drawn = (page) => page.evaluate(() => {
  const s = ChartView.chart.snapshot(), prices = [], times = [];
  if (s) {
    for (const x of [...s.swingPoints, ...s.breaks, ...s.levels, ...s.equalHighsLows, ...s.liquidityLevels]) { prices.push(x.price); if (x.time) times.push(x.time); if (x.since) times.push(x.since); }
    for (const x of s.fvgs) { prices.push(x.top, x.bottom); if (x.since) times.push(x.since); }
  }
  const rows = [...document.querySelectorAll("#cvTable tbody tr")].map((tr) => [...tr.querySelectorAll("td")].map((td) => td.textContent.trim()));
  return { s, prices, times, rows, status: document.querySelector("#cvStatus").textContent.trim(), moment: ChartView.chart.moment() };
});
function errorsOf(page) {
  const errors = [];
  page.on("pageerror", (e) => errors.push(String(e.message || e)));
  page.on("console", (m) => { if (m.type() === "error" && !/dev\/reload|favicon/.test(m.text() + JSON.stringify(m.location()))) errors.push(m.text()); });
  return errors;
}

test("each made up coin on every timeframe: a clear state, no error, only the coin's own prices, nothing after its last candle", async ({ page }) => {
  test.setTimeout(240000);
  const errors = errorsOf(page);
  await fakeCoins(page);
  await page.goto(`/chart?asof=${ASOF}`);
  await page.waitForFunction(() => typeof ChartView !== "undefined" && ChartView.chart && ChartView.chart.state.ready);
  for (const coin of Object.keys(COINS)) for (const tf of ["1m", "15m", "1h", "1d", "1w"]) {
    await show(page, coin, tf);
    const d = await drawn(page), where = `${coin} ${tf}`;
    for (const p of d.prices) expect(inRange(coin, p), `${where}: the price ${p} is not ${coin}'s`).toBe(true);
    const last = d.s && d.s.lastCandles.length ? Date.parse(d.s.lastCandles[d.s.lastCandles.length - 1].open) : null;
    for (const t of d.times) expect(Date.parse(t), `${where}: ${t} is after the last candle`).toBeLessThanOrEqual(last + TF_MS[tf]);
    expect(d.rows.length, `${where}: the table has its seven rows and the killzone`).toBe(8);
    for (const r of d.rows.slice(0, 7)) for (const cell of r.slice(1)) expect(["▲", "▼", "◆", "-"], `${where}: a cell ${cell}`).toContain(cell);
    if (COINS[coin].empty) {
      expect(d.status, where).toBe(`No ${tf} candles for ${coin}.`);
      for (const r of d.rows.slice(0, 7)) expect(r.slice(1), `${where}: no value without candles`).toEqual(["-", "-", "-"]);
    }
  }
  // a coin with no candles: the legend of the coin before is gone (it named ZRO over KAITO's empty chart), the table is KAITO's
  await expect(page.locator("#cvLegend")).not.toContainText("ZRO");
  expect((await page.locator("#cvTable").getAttribute("data-for")).split("|")[0]).toBe("KAITO");
  await show(page, "ZRO", "1d");
  await expect(page.locator("#cvLegend .lg-sym b")).toContainText("ZRO / U.S. Dollar · 1D");
  expect(errors, errors.join("\n")).toEqual([]);
});

test("a coin far from the last one in price: no level, gap or swing of the coin before ever shows on the new one", async ({ page }) => {
  const errors = errorsOf(page);
  await fakeCoins(page);
  await page.goto(`/chart?asof=${ASOF}`);
  await page.waitForFunction(() => typeof ChartView !== "undefined" && ChartView.chart && ChartView.chart.state.ready);
  for (const [a, b] of [["GOLD", "PEPE"], ["PEPE", "GOLD"], ["BONK", "GOLD"], ["GOLD", "TIA"]]) for (const tf of ["5m", "4h"]) {
    await show(page, a, tf);
    await show(page, b, tf);
    const d = await drawn(page);
    expect(d.prices.length, `${b} ${tf}: something is drawn`).toBeGreaterThan(0);
    for (const p of d.prices) expect(inRange(b, p), `${a} then ${b} ${tf}: the price ${p}`).toBe(true);
  }
  expect(errors, errors.join("\n")).toEqual([]);
});

test("a replay at the first and at the last candle: the chart and the table stop at the moment", async ({ page }) => {
  const errors = errorsOf(page);
  await fakeCoins(page);
  await page.goto(`/chart?asof=${ASOF}`);
  await page.waitForFunction(() => typeof ChartView !== "undefined" && ChartView.chart && ChartView.chart.state.ready);
  for (const coin of ["ENA", "ARB", "ZRO"]) {
    await show(page, coin, "15m");
    const bars = await page.evaluate(() => ChartView.chart.bars.map((b) => b.time));
    for (const at of [bars[1] + 15 * MIN, bars[bars.length - 1] + 15 * MIN]) {
      await page.evaluate((m) => ChartView.chart.replay.startAt(m), at);
      await page.waitForFunction((m) => { const el = document.querySelector("#cvTable"); return ChartView.chart.replay.on && el.getAttribute("aria-busy") === "false" && (el.dataset.for || "").endsWith("|" + m); }, at);
      const d = await drawn(page);
      expect(d.moment, coin).toBe(at);
      for (const t of d.times) expect(Date.parse(t), `${coin} at ${new Date(at).toISOString()}: ${t} is after the moment`).toBeLessThan(at);
      const last = Date.parse(d.s.lastCandles[d.s.lastCandles.length - 1].open);
      expect(last + 15 * MIN, `${coin}: the last candle closed by the moment`).toBeLessThanOrEqual(at);
      for (const p of d.prices) expect(inRange(coin, p), `${coin}: the price ${p}`).toBe(true);
      // a step at the last candle stays at the end, a step at the first moves one candle on
      await page.locator("#rpStep").click();
      await page.evaluate(() => ChartView.chart.replay.stop());
    }
  }
  expect(errors, errors.join("\n")).toEqual([]);
});
