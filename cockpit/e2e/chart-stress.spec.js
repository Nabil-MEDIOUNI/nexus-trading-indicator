// The Chart under a trader in a hurry (2026-11-18: "all features related to chart and performance of timeframe changing and
// coins changing, indicators, etc. ... all stress tested"): 300 random coin and timeframe switches, indicators switched off and
// on, replays started, stepped and left, one after the other without waiting for the chart. Whenever it settles the legend and
// the Nexus table are the coin and timeframe on the chart, nothing threw, and after a forced garbage collection the page's
// memory is back within 20 percent of where it started. The same run on the real history: the stress script beside the goal
// sheet (not in the repo).
const { test, expect, ASOF } = require("./fixtures");
const { chartStart } = require("./chart-helpers");
const { fakeCoins, show, errorsOf, MIN } = require("./fake-coins");

test.beforeEach(chartStart);

const COINS = ["PEPE", "BONK", "GOLD", "ENA", "TIA", "ZRO", "ASTER", "ARB", "JTO", "KAITO", "ALGO"];
const TFS = ["1m", "5m", "15m", "1h", "4h", "1d", "1w"];
const PARTS = ["swings", "breaks", "ema", "sessions", "levels", "equal", "table", "fvg", "liquidity", "srchannel", "rsi"];

// a seeded order of actions, the same every run
function plan(n, seed = 20261118) {
  let a = seed >>> 0;
  const rnd = () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  const pick = (l) => l[Math.floor(rnd() * l.length)];
  return Array.from({ length: n }, () => { const r = rnd(); return r < 0.3 ? { do: "coin", coin: pick(COINS) } : r < 0.6 ? { do: "tf", tf: pick(TFS) } : r < 0.72 ? { do: "part", part: pick(PARTS) } : r < 0.78 ? { do: "replay" } : r < 0.95 ? { do: "step" } : { do: "stop" }; });
}
async function heap(cdp) { await cdp.send("HeapProfiler.collectGarbage"); await cdp.send("HeapProfiler.collectGarbage"); return (await cdp.send("Runtime.getHeapUsage")).usedSize; }
// settled: the chart, the legend and the table all name the coin and timeframe the trader picked last
async function settled(page, where) {
  const want = await page.evaluate(() => ({ coin: ChartView.view.coin, tf: ChartView.view.tf }));
  await show(page, want.coin, want.tf);
  const got = await page.evaluate(() => ({ chart: ChartView.chart.onChart, legend: (document.querySelector("#cvLegend .lg-sym b") || {}).textContent || "", table: document.querySelector("#cvTable").dataset.for || "", moment: ChartView.chart.moment(), replay: ChartView.chart.replay.on, tableOn: ChartView.chart.shown().table }));
  expect(got.chart, where).toEqual({ coin: want.coin, tf: want.tf });
  if (!got.tableOn) { expect(got.table, `${where}: the table is off and names no coin`).toBe(""); return; }
  expect(got.table.split("|").slice(0, 2), `${where}: the table`).toEqual([want.coin, want.tf]);
  expect(got.table.split("|")[2], `${where}: the table's moment`).toBe(got.moment == null ? "live" : String(got.moment));
  if (got.legend) expect(got.legend, `${where}: the legend`).toContain(`${want.coin} / U.S. Dollar`); // empty while a Nexus part is off
}

test("300 random switches, indicators and replay steps at speed: the right table and legend, no error, no memory kept", async ({ page }) => {
  test.setTimeout(150000);
  const errors = errorsOf(page);
  await fakeCoins(page);
  await page.goto(`/chart?asof=${ASOF}`);
  await page.waitForFunction(() => typeof ChartView !== "undefined" && ChartView.chart && ChartView.chart.state.full);
  await settled(page, "start");
  // the start: every coin and timeframe seen once and a replay stepped, so what the page builds once (the RSI pane, a
  // timeframe's first drawing) is in before the start is read, then the same state as the end
  for (const c of COINS) await show(page, c, "15m");
  for (const tf of TFS) await show(page, "ALGO", tf);
  await page.evaluate(() => { const b = ChartView.chart.bars; if (b.length > 3) ChartView.chart.replay.startAt(b[Math.floor(b.length / 2)].time + 60000); });
  await page.waitForTimeout(300);
  await page.evaluate(() => { if (ChartView.chart.replay.on) { document.querySelector("#rpStep").click(); ChartView.chart.replay.stop(); } });
  await show(page, "ALGO", "1w");
  const cdp = await page.context().newCDPSession(page);
  await page.waitForTimeout(5500); // the answers of the start are older than the client keeps them
  await page.evaluate(() => document.querySelector('#cvTfs [data-tf="1d"]').click()); await show(page, "ALGO", "1d");
  const h0 = await heap(cdp), t0 = Date.now();
  const steps = plan(300);
  for (let i = 0; i < steps.length; i++) {
    const s = steps[i];
    await page.evaluate(async (s) => {
      const ch = ChartView.chart;
      if (s.do === "coin") { const el = document.querySelector("#cvCoin"); el.value = s.coin; el.dispatchEvent(new Event("change")); }
      else if (s.do === "tf") document.querySelector(`#cvTfs [data-tf="${s.tf}"]`).click();
      else if (s.do === "part") { const v = Indicators.values("nexus"); Indicators.set("nexus", Object.assign({}, v, { [s.part]: v[s.part] === false })); }
      else if (s.do === "replay" && ch.bars.length > 3) ch.replay.startAt(ch.bars[Math.floor(ch.bars.length / 2)].time + 60000);
      else if (s.do === "step" && ch.replay.on) document.querySelector("#rpStep").click();
      else if (s.do === "stop" && ch.replay.on) ch.replay.stop();
      await new Promise((r) => setTimeout(r, 15)); // the next click comes before the chart is done
    }, s);
    if (i % 25 === 24) await settled(page, `after action ${i + 1} (${s.do})`);
  }
  // every Nexus part on again, the replay left
  await page.evaluate(() => { const v = Indicators.values("nexus"); Indicators.set("nexus", Object.assign({}, v, Object.fromEntries(["swings", "breaks", "ema", "sessions", "levels", "equal", "table", "fvg", "liquidity"].map((k) => [k, true])), { srchannel: false, rsi: false })); if (ChartView.chart.replay.on) ChartView.chart.replay.stop(); });
  await settled(page, "the end");
  const took = Date.now() - t0;
  // the same state as the start: ALGO on the daily, the answers of the run older than the client keeps them
  await show(page, "ALGO", "1w");
  await page.waitForTimeout(5500);
  await page.evaluate(() => document.querySelector('#cvTfs [data-tf="1d"]').click()); await show(page, "ALGO", "1d");
  const h1 = await heap(cdp);
  console.log(`300 actions in ${took} ms, heap ${(h0 / 1e6).toFixed(1)} MB -> ${(h1 / 1e6).toFixed(1)} MB (${((h1 / h0 - 1) * 100).toFixed(1)} %)`);
  expect(h1, "the page's memory after a forced garbage collection").toBeLessThanOrEqual(h0 * 1.2);
  expect(errors, errors.join("\n")).toEqual([]);
});

test("a coin switch while the last coin's candles are still coming: the slow answer never lands on the new coin", async ({ page }) => {
  const errors = errorsOf(page);
  await fakeCoins(page);
  // GOLD answers in 900 ms, PEPE at once: GOLD is asked, PEPE picked before GOLD's answer is there
  await page.route(/\/api\/candles\?.*coin=GOLD/, async (route) => { await new Promise((r) => setTimeout(r, 900)); return route.fallback(); });
  await page.goto(`/chart?asof=${ASOF}`);
  await page.waitForFunction(() => typeof ChartView !== "undefined" && ChartView.chart && ChartView.chart.state.full);
  for (const tf of ["15m", "1h"]) {
    await page.evaluate((tf) => { if (ChartView.view.tf !== tf) document.querySelector(`#cvTfs [data-tf="${tf}"]`).click(); const el = document.querySelector("#cvCoin"); el.value = "GOLD"; el.dispatchEvent(new Event("change")); }, tf);
    await page.waitForTimeout(150);
    await page.evaluate(() => { const el = document.querySelector("#cvCoin"); el.value = "PEPE"; el.dispatchEvent(new Event("change")); });
    await page.waitForTimeout(1500); // GOLD's answers are in by now
    await settled(page, `GOLD then PEPE on ${tf}`);
    const prices = await page.evaluate(() => ChartView.chart.bars.map((b) => b.close));
    expect(prices.length > 0 && prices.every((p) => p < 1), "PEPE's candles only").toBe(true);
  }
  expect(errors, errors.join("\n")).toEqual([]);
});

test("older candles asked while another coin's candles are coming join only that coin's candles, in order", async ({ page }) => {
  // the stress run on the real history: DOGE's weekly chart got ETH's older weekly candles in front of its own, out of order, and
  // Lightweight Charts threw "Value is null" on every frame. The older candles were asked while the chart still showed the coin
  // before, and added to the new coin's candles when they came.
  const errors = errorsOf(page);
  await fakeCoins(page);
  await page.goto(`/chart?asof=${ASOF}`);
  await page.waitForFunction(() => typeof ChartView !== "undefined" && ChartView.chart && ChartView.chart.state.full);
  await show(page, "ZRO", "1w");
  // PEPE's weekly candles in 600 ms, its older ones (asked up to a candle's open minus 1 ms) in 1200 ms
  await page.route(/\/api\/candles\?.*coin=PEPE/, async (route) => { const to = Number(new URL(route.request().url()).searchParams.get("to")); await new Promise((r) => setTimeout(r, to % 60000 ? 1200 : 600)); return route.fallback(); });
  await page.evaluate(() => {
    const el = document.querySelector("#cvCoin"); el.value = "PEPE"; el.dispatchEvent(new Event("change"));
    ChartView.chart.chart.timeScale().setVisibleLogicalRange({ from: -100, to: 20 }); // the trader drags ZRO's chart to the left meanwhile
  });
  await show(page, "PEPE", "1w");
  await page.waitForTimeout(1500); // the older candles' answer is in
  const bars = await page.evaluate(() => ChartView.chart.bars.map((b) => [b.time, b.close]));
  expect(bars.length > 0 && bars.every((b, i) => i === 0 || b[0] > bars[i - 1][0]), "the candles in order").toBe(true);
  expect(bars.every((b) => b[1] < 1), "PEPE's candles only").toBe(true);
  expect(errors, errors.join("\n")).toEqual([]);
});
