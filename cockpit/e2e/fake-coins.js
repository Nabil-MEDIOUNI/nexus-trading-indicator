// Made up coins for the Chart's browser tests (chart-edge-cases.spec.js, chart-stress.spec.js): the page asks the server for
// candles and this answers for the coins below, each a case that breaks indicators. ALGO keeps the saved candles of the fixtures.
const { ASOF } = require("./fixtures");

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
  try {
    await page.waitForFunction(([c, t]) => ChartView.chart.state.ready === `${c}|${t}` && ChartView.chart.state.full === `${c}|${t}`, [coin, tf], { timeout: 15000 });
    await page.waitForFunction(([c, t]) => { const el = document.querySelector("#cvTable"); if (!ChartView.chart.shown().table) return !el.dataset.for && !el.querySelector("table"); return el.getAttribute("aria-busy") === "false" && (el.dataset.for || "").startsWith(`${c}|${t}|`); }, [coin, tf], { timeout: 15000 });
  } catch (e) {
    const st = await page.evaluate(() => { const ch = ChartView.chart, el = document.querySelector("#cvTable"); return { view: ChartView.view, ready: ch.state.ready, full: ch.state.full, onChart: ch.onChart, bars: ch.bars.length, replay: ch.replay.state(), table: el.dataset.for, busy: el.getAttribute("aria-busy"), shown: ch.shown().table, status: document.querySelector("#cvStatus").textContent }; });
    throw new Error(`${coin} ${tf} did not settle: ${JSON.stringify(st)}`);
  }
}
// the page's errors and failed requests while a test runs (the dev reload's address is not served to tests)
function errorsOf(page) {
  const errors = [];
  page.on("pageerror", (e) => errors.push(String(e.message || e)));
  page.on("console", (m) => { if (m.type() === "error" && !/dev\/reload|favicon/.test(m.text() + JSON.stringify(m.location()))) errors.push(m.text()); });
  return errors;
}

module.exports = { COINS, TF_MS, MIN, DAY, inRange, fakeCoins, show, errorsOf };
