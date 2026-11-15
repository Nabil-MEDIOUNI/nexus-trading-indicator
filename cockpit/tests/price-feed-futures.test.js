// The live price feed with the 73 markets (web/price-feed.js, 2026-11-15): the spot coins' tickers in one message on Kraken's
// spot socket, the futures markets (gold, oil, the Nasdaq 100) on Kraken's futures socket, and a futures chart's trade prices
// sent as ticks for the chart to fold into its open candle. Run with: npm run test:unit
"use strict";
const test = require("node:test");
const assert = require("node:assert");
const fs = require("fs");
const path = require("path");
const vm = require("vm");

function load() {
  const sockets = [];
  class FakeSocket {
    constructor(url) { this.url = url; this.readyState = 0; this.sent = []; sockets.push(this); }
    send(s) { this.sent.push(JSON.parse(s)); }
    close() { this.readyState = 3; }
    open() { this.readyState = 1; this.onopen(); }
    message(o) { this.onmessage({ data: JSON.stringify(o) }); }
  }
  const ctx = { console, setTimeout, clearTimeout, setInterval, clearInterval, Date, JSON, Math, Number, Object, Set, Map, Array, String };
  ctx.globalThis = ctx;
  ctx.window = ctx; // in a browser window and globalThis are the same object
  ctx.dispatchEvent = () => {};
  ctx.CustomEvent = function () {};
  ctx.document = { hidden: false, addEventListener() {} };
  ctx.WebSocket = FakeSocket;
  vm.createContext(ctx);
  const read = (f) => fs.readFileSync(path.join(__dirname, "..", f), "utf8");
  vm.runInContext(read("engine/markets.js"), ctx);
  vm.runInContext(read("web/price-feed.js") + "\nglobalThis.KrakenFeed = KrakenFeed;", ctx);
  return { KrakenFeed: ctx.KrakenFeed, sockets, Markets: ctx.NexusMarkets };
}

test("the watchlist's tickers go in one message on the spot socket and the futures markets on the futures socket", () => {
  const { KrakenFeed, sockets, Markets } = load();
  const feed = KrakenFeed.create({ onPrice() {}, onTicker() {}, onState() {} });
  feed.setWatch(Markets.COINS);
  const spot = sockets.find((s) => s.url.includes("ws.kraken.com")), fut = sockets.find((s) => s.url.includes("futures.kraken.com"));
  assert.ok(spot && fut, "both sockets open");
  spot.open(); fut.open();
  const tick = spot.sent.filter((m) => m.method === "subscribe" && m.params.channel === "ticker");
  assert.strictEqual(tick.length, 1);
  assert.strictEqual(tick[0].params.symbol.length, 66);
  assert.ok(!tick[0].params.symbol.includes("GOLD/USD"));
  const fsub = fut.sent.filter((m) => m.event === "subscribe");
  assert.deepStrictEqual([...fsub[0].product_ids].sort(), ["PF_BRENTOILUSD", "PF_NATGASUSD", "PF_US100USD", "PF_WTIOILUSD", "PF_XAGUSD", "PF_XAUUSD", "PF_XCUUSD"]);
  // watching fewer: one unsubscribe for what left, on each socket
  feed.setWatch(["BTC", "GOLD"]);
  const un = spot.sent.filter((m) => m.method === "unsubscribe");
  assert.strictEqual(un.length, 1);
  assert.strictEqual(un[0].params.symbol.length, 65);
  assert.deepStrictEqual([...fut.sent.find((m) => m.event === "unsubscribe").product_ids].sort(), ["PF_BRENTOILUSD", "PF_NATGASUSD", "PF_US100USD", "PF_WTIOILUSD", "PF_XAGUSD", "PF_XCUUSD"]);
});

test("a futures market's ticker gives its price, the watchlist's columns and, on its chart, ticks in the open candle's time", () => {
  const { KrakenFeed, sockets } = load();
  const prices = [], tickers = [], candles = [];
  const feed = KrakenFeed.create({
    onPrice: (c, p) => prices.push([c, p]),
    onTicker: (c, d) => tickers.push([c, d]),
    onCandle: (c, tf, k, type) => candles.push([c, tf, k, type]),
    onState() {},
  });
  feed.setChart("GOLD", "15m");
  assert.strictEqual(sockets.filter((s) => s.url.includes("ws.kraken.com")).length, 0); // nothing spot to follow: no spot socket
  const fut = sockets.find((s) => s.url.includes("futures.kraken.com"));
  fut.open();
  assert.deepStrictEqual(fut.sent[0], { event: "subscribe", feed: "ticker", product_ids: ["PF_XAUUSD"] });
  const at = Date.UTC(2026, 10, 15, 13, 7, 30);
  fut.message({ feed: "ticker", product_id: "PF_XAUUSD", time: at, last: 3837.14, change: -1.06, high: 3881.88, low: 3765.41, volumeQuote: 2424590.38 });
  fut.message({ event: "subscribed", feed: "ticker", product_ids: ["PF_XAUUSD"] }); // not a price
  assert.deepStrictEqual(prices, [["GOLD", 3837.14]]);
  assert.strictEqual(tickers[0][1].change_pct, -1.06);
  assert.strictEqual(tickers[0][1].volume * tickers[0][1].vwap, 2424590.38);
  assert.strictEqual(candles.length, 1);
  const [coin, tf, k, type] = candles[0];
  assert.strictEqual(coin, "GOLD"); assert.strictEqual(tf, "15m"); assert.strictEqual(type, "tick");
  assert.strictEqual(k.time, Date.UTC(2026, 10, 15, 13, 0)); // the open 15 minute candle
  assert.strictEqual(k.close, 3837.14);
});
