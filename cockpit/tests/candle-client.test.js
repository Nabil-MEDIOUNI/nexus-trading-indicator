// The page's one door to the candles (web/candle-client.js). 2026-11-18: a replay step asks for windows in the past that are
// final, so they are asked wider and shared by the steps that follow. This holds that the candles of a moment are exactly the
// ones the narrow windows of before gave, never another coin's or another timeframe's, never one after the moment, and that a
// window reaching the present is asked as it is, so a candle that closes later is seen. Run with: npm run test:unit
"use strict";
const test = require("node:test");
const assert = require("node:assert");
const fs = require("fs");
const path = require("path");
const vm = require("vm");

const MIN = 60000, DAY = 1440 * MIN;
const TF_MS = { "1m": MIN, "5m": 5 * MIN, "15m": 15 * MIN, "1h": 60 * MIN, "4h": 240 * MIN, "1d": DAY, "1w": 7 * DAY };
// a made up exchange: every candle of every coin and timeframe from its open time, the price says the coin
const PRICE = { BTC: 60000, PEPE: 0.00001 };
function candleOf(coin, tf, t) {
  const p = PRICE[coin] * (1 + ((t / TF_MS[tf]) % 97) / 1000);
  return [t, p, p * 1.001, p * 0.999, p * 1.0005, 1];
}
const weekOpen = (t) => Math.floor((t - 4 * DAY) / TF_MS["1w"]) * TF_MS["1w"] + 4 * DAY;

const globalThisFetch = {};
function load(now) {
  const asked = [];
  const ctx = { console, setTimeout, clearTimeout, Date: class extends Date { static now() { return now.value; } }, JSON, Math, Number, Object, Map, Array, String, Promise, URL };
  ctx.globalThis = ctx; ctx.window = ctx;
  ctx.dispatchEvent = () => {}; ctx.CustomEvent = function () {};
  // the server: candles with open time in [from, to] that closed by the server's now
  let swap = null;
  globalThisFetch.set = (f) => { swap = f; };
  ctx.fetch = async (url) => {
    if (swap) return swap(url);
    const u = new URL(url, "http://x"), coin = u.searchParams.get("coin"), tf = u.searchParams.get("tf"), ms = TF_MS[tf];
    const from = Number(u.searchParams.get("from")), to = Number(u.searchParams.get("to"));
    asked.push({ coin, tf, from, to, stored: u.searchParams.get("fetch") === "0", forming: u.searchParams.get("forming") === "1" });
    const rows = [];
    for (let t = tf === "1w" ? weekOpen(from) + (weekOpen(from) < from ? TF_MS["1w"] : 0) : Math.ceil(from / ms) * ms; t <= to; t += ms) if (t + ms <= now.value) rows.push(candleOf(coin, tf, t));
    return { ok: true, json: async () => ({ candles: rows, forming: null, holes: [] }) };
  };
  vm.createContext(ctx);
  vm.runInContext(fs.readFileSync(path.join(__dirname, "..", "web", "candle-client.js"), "utf8") + "\nglobalThis.CandleClient = CandleClient;", ctx);
  return { CC: ctx.CandleClient, asked };
}
// what at() gave before 2026-11-18: the exact windows, cut to the moment
function before(coin, tf, moment, nowMs) {
  const ms = TF_MS[tf], open = tf === "1w" ? weekOpen(moment) : Math.floor(moment / ms) * ms, out = [];
  for (let t = open - 1000 * ms; t < open; t += ms) if (t + ms <= moment && t + ms <= nowMs) out.push(candleOf(coin, tf, t));
  const base = { "5m": "1m", "15m": "1m", "1h": "1m", "4h": "5m", "1d": "15m", "1w": "1h" }[tf];
  if (base && moment > open) {
    const bms = TF_MS[base], l = [];
    for (let t = open; t + bms <= moment && t + bms <= nowMs; t += bms) l.push(candleOf(coin, base, t));
    // then the minutes after the last whole candle of the lower timeframe, up to the moment (22 Dec 2026)
    if (base !== "1m") for (let t = open + Math.floor((moment - open) / bms) * bms; t + MIN <= moment && t + MIN <= nowMs; t += MIN) l.push(candleOf(coin, "1m", t));
    if (l.length) out.push([open, l[0][1], Math.max(...l.map((x) => x[2])), Math.min(...l.map((x) => x[3])), l[l.length - 1][4], l.length]);
  }
  return out.map((r) => [r[0], +r[1].toPrecision(12), +r[2].toPrecision(12), +r[3].toPrecision(12), +r[4].toPrecision(12)]);
}
const shape = (bars) => bars.map((b) => [b.time, +b.open.toPrecision(12), +b.high.toPrecision(12), +b.low.toPrecision(12), +b.close.toPrecision(12)]);

test("a replay's candles at a moment are the ones the exact windows gave, on every timeframe, from a moment's first minute to its last", async () => {
  const now = { value: Date.UTC(2026, 10, 18, 12) };
  const { CC } = load(now);
  const start = Date.UTC(2026, 10, 4, 9, 3);
  for (let k = 0; k < 40; k++) {
    const moment = start + k * 37 * MIN; // steps that land inside candles and on their edges
    for (const tf of Object.keys(TF_MS)) {
      const got = shape((await CC.at("BTC", tf, moment)).bars), want = before("BTC", tf, moment, now.value);
      assert.deepStrictEqual(got, want, `${tf} at ${new Date(moment).toISOString()}`);
      assert.ok(got.every((b) => b[0] < moment), `${tf}: nothing opens after the moment`);
    }
  }
});

// 22 Dec 2026, the black box: the open 4H candle stood up to 4 minutes behind the replay's moment, the daily one 14 and the
// weekly one 59, because each was built from whole 5m, 15m and 1H candles only. Its levels and the table's rows lagged with it.
test("the candle forming at a moment holds every minute closed by the moment, on every timeframe", async () => {
  const now = { value: Date.UTC(2026, 10, 18, 12) };
  const { CC } = load(now);
  for (const [tf, late] of [["4h", 4], ["1d", 14], ["1w", 59], ["1h", 37], ["15m", 7]]) {
    const ms = TF_MS[tf], open = tf === "1w" ? weekOpen(Date.UTC(2026, 10, 10)) : Math.floor(Date.UTC(2026, 10, 10, 9) / ms) * ms;
    for (const moment of [open + late * MIN, open + 2 * 60 * MIN + late * MIN].filter((m) => m < open + ms)) {
      const f = await CC.formingAt("BTC", tf, open, moment), lastMinute = candleOf("BTC", "1m", moment - MIN);
      assert.ok(f, `${tf}: a forming candle ${late} minutes into its period`);
      assert.strictEqual(+f.close.toPrecision(12), +lastMinute[4].toPrecision(12), `${tf}: it closes where the last minute before the moment closed`);
      assert.strictEqual(f.time, open);
    }
  }
});

test("the steps of a replay share their windows: 30 steps of 15 minutes ask far fewer windows than one each", async () => {
  const now = { value: Date.UTC(2026, 10, 18, 12) };
  const { CC, asked } = load(now);
  const start = Date.UTC(2026, 10, 4, 9);
  for (let k = 0; k < 30; k++) await Promise.all(["1w", "1d", "4h", "1h", "15m", "5m", "1m"].map((tf) => CC.at("BTC", tf, start + k * 15 * MIN)));
  assert.ok(asked.length < 60, `${asked.length} windows asked for 30 steps of 7 timeframes (210 before)`);
});

test("another coin never gets the first coin's candles, the same moment and timeframe", async () => {
  const now = { value: Date.UTC(2026, 10, 18, 12) };
  const { CC } = load(now);
  const m = Date.UTC(2026, 10, 4, 9, 7);
  for (const tf of ["1m", "15m", "4h"]) {
    const a = (await CC.at("BTC", tf, m)).bars, b = (await CC.at("PEPE", tf, m)).bars;
    assert.ok(a.every((x) => x.close > 1000), `${tf}: BTC's own`);
    assert.ok(b.every((x) => x.close < 1), `${tf}: PEPE's own`);
    assert.deepStrictEqual(shape(b), before("PEPE", tf, m, now.value), tf);
  }
});

test("a window that reaches the present is asked as it is: a candle that closes later is in the next answer", async () => {
  const now = { value: Date.UTC(2026, 10, 18, 12, 0, 30) };
  const { CC, asked } = load(now);
  const m1 = Date.UTC(2026, 10, 18, 12); // the replay at the present
  const a = await CC.at("BTC", "1h", m1);
  assert.ok(asked.every((x) => x.to <= m1), "nothing past the present is asked");
  now.value += 6 * MIN; // later, more minutes closed (the client keeps an answer 5 s: this is past it)
  const m2 = m1 + 5 * MIN, b = await CC.at("BTC", "1h", m2);
  assert.deepStrictEqual(shape(b.bars), before("BTC", "1h", m2, now.value));
  assert.notDeepStrictEqual(shape(a.bars).slice(-1), shape(b.bars).slice(-1), "the forming hour took the new minutes");
});

test("an answer older than the client keeps it is let go at the next request, not kept until 200 are there", async () => {
  const now = { value: Date.UTC(2026, 10, 18, 12) };
  const { CC } = load(now);
  for (let k = 0; k < 50; k++) await CC.get("BTC", "15m", Date.UTC(2026, 9, 1) + k * 900000, Date.UTC(2026, 9, 2) + k * 900000, false);
  assert.strictEqual(CC.held(), 50);
  now.value += 6000;
  await CC.get("BTC", "1h", Date.UTC(2026, 9, 1), Date.UTC(2026, 9, 2), false);
  assert.strictEqual(CC.held(), 1, "the 50 old answers are gone");
});

test("the table's stored window asks the server's stored candles only, with the forming one, apart from the full window", async () => {
  // 2026-11-18: the live table waited on Kraken for its first paint. Its stored window is the same 1000 candles, asked with
  // fetch=0 (answered at once from the history), and never stands in for the full answer that follows
  const now = { value: Date.UTC(2026, 10, 18, 12, 7, 30) };
  const { CC, asked } = load(now);
  await CC.recent("BTC", "1m", true);
  await CC.recent("BTC", "1m");
  assert.strictEqual(asked.length, 2, "two answers, the stored one is not the full one's cache");
  assert.deepStrictEqual(asked.map((x) => [x.stored, x.forming]), [[true, true], [false, true]]);
  assert.deepStrictEqual([asked[0].from, asked[0].to], [asked[1].from, asked[1].to], "the same window");
});

test("full answers that wait on Kraken never hold every line: a stored answer is asked at once beside them", async () => {
  // 2026-11-18: seven full answers of the table held the browser's six lines to the server for seconds, and the next coin's
  // stored candles waited up to 11 s behind them, the chart still showing the coin before
  const now = { value: Date.UTC(2026, 10, 18, 12, 7, 30) };
  const { CC } = load(now);
  const ctx = CC; // the fetch of load() answers at once: hold the full answers by hand
  const held = [], sent = [];
  const vmFetch = (url) => { const u = new URL(url, "http://x"); sent.push(u.searchParams.get("fetch") === "0" ? "stored" : "full"); if (u.searchParams.get("fetch") === "0") return Promise.resolve({ ok: true, json: async () => ({ candles: [], forming: null, holes: [] }) }); return new Promise((r) => held.push(() => r({ ok: true, json: async () => ({ candles: [], forming: null, holes: [] }) }))); };
  globalThisFetch.set(vmFetch);
  const full = ["1w", "1d", "4h", "1h", "15m", "5m", "1m"].map((tf) => ctx.recent("ETH", tf));
  await new Promise((r) => setTimeout(r, 0));
  assert.deepStrictEqual({ ...ctx.onTheWay() }, { full: 3, waiting: 4 }, "three full answers on the way, four wait their turn");
  await ctx.recent("SOL", "4h", true); // answered while the full ones still wait
  assert.strictEqual(sent.filter((s) => s === "stored").length, 1);
  // a window of the past (a replay's, a review's) is answered from the history: it never waits its turn either
  const old = Date.UTC(2026, 9, 1);
  const done = await Promise.race([ctx.get("ETH", "1h", old, old + 3600000 * 100, false).then(() => "answered"), new Promise((r) => setTimeout(() => r("waiting"), 50))]);
  assert.strictEqual(done, "waiting", "the fake holds every full answer: this one was sent beside the three");
  assert.deepStrictEqual({ ...ctx.onTheWay() }, { full: 3, waiting: 4 }, "and it took no turn");
  held.pop()(); // the past window's answer
  while (held.length) { held.shift()(); await new Promise((r) => setTimeout(r, 0)); }
  await Promise.all(full);
  assert.deepStrictEqual({ ...ctx.onTheWay() }, { full: 0, waiting: 0 });
  assert.strictEqual(sent.filter((s) => s === "full").length, 8); // the seven near now and the past window
});

test("an answer still on its way is shared however long it waits, and its 5 s start when it arrives", async () => {
  // the review of 2026-11-18: a full answer waiting its turn over 5 s was dropped from the cache, and the same window asked
  // again sent a second request into the same queue, so duplicates piled up when the queue was long
  const now = { value: Date.UTC(2026, 10, 18, 12, 7, 30) };
  const { CC } = load(now);
  const held = []; let sent = 0;
  globalThisFetch.set(() => { sent++; return new Promise((r) => held.push(() => r({ ok: true, json: async () => ({ candles: [], forming: null, holes: [] }) }))); });
  const a = CC.recent("ETH", "1h");
  now.value += 8000; // eight seconds on its way
  const b = CC.recent("ETH", "1h");
  assert.strictEqual(a, b, "the same answer, not a second request");
  assert.strictEqual(sent, 1);
  held.shift()(); await a;
  now.value += 4000; // four seconds after it arrived: still kept
  assert.strictEqual(CC.recent("ETH", "1h"), a);
  now.value += 2000; // six seconds after it arrived: asked again
  CC.recent("ETH", "1h");
  assert.strictEqual(sent, 2);
  globalThisFetch.set(null);
});

test("a round's candles come from its own route and never from /api/candles (docs/simulator.md)", async () => {
  const now = { value: Date.UTC(2026, 10, 21, 12) };
  const { CC } = load(now);
  const urls = [];
  globalThisFetch.set(async (url) => { urls.push(url); return { ok: true, json: async () => ({ candles: [[1000, 100, 101, 99, 100.5, 3]], forming: [1300, 100.5, 101, 100, 100.8, 1] }) }; });
  try {
    const got = await CC.get("round:c_abcdef12:r3", "5m", 0, 5000, true, true);
    assert.deepStrictEqual(urls, ["/api/v1/courses/c_abcdef12/rounds/r3/candles?tf=5m&from=0&to=5000"]);
    assert.deepStrictEqual(got.bars.map((b) => b.time), [1000, 1300]); // the forming candle after the closed ones
    await assert.rejects(CC.get("round:../x:r3", "5m", 0, 5000, true, true)); // a name that is no round's is never sent
    assert.strictEqual(urls.length, 1);
  } finally { globalThisFetch.set(null); }
});

test("forget drops a market's kept answers: a Simulator day's window is asked again after the day moves, other markets stay", async () => {
  const now = { value: Date.UTC(2026, 10, 18, 12) };
  const { CC } = load(now);
  let roundAsks = 0;
  globalThisFetch.set(async (url) => {
    if (url.startsWith("/api/v1/courses/")) roundAsks++;
    return { ok: true, json: async () => ({ candles: [], forming: null, holes: [] }) };
  });
  const day = "round:c_abcdef1234:r3", from = Date.UTC(2024, 0, 8, 6), to = from + 1000 * TF_MS["15m"];
  await CC.get(day, "15m", from, to, false);
  await CC.get("BTC", "15m", from, to, false);
  await CC.get(day, "15m", from, to, false);
  assert.strictEqual(roundAsks, 1); // kept: asked once
  const held = CC.held();
  CC.forget(day);
  assert.strictEqual(CC.held(), held - 1); // the day's answer went, BTC's stayed
  await CC.get(day, "15m", from, to, false);
  assert.strictEqual(roundAsks, 2); // asked again
  globalThisFetch.set(null);
});
