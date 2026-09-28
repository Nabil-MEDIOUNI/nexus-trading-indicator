// Live prices for the background tools: one Kraken WebSocket (v2 ticker, a message on every trade) for a list of coins.
//   const s = start({ coins: ["BTC", "ETH"], onPrice: (coin, price, time) => {}, log })  ...  s.stop()
// It reconnects by itself (a quiet socket for 30 seconds counts as dead) and reports nothing but prices. The page has its own feed
// (web/price-feed.js); this one lets the watcher close a trade the second a price touches its stop or take profit while the browser is closed.
const URL = "wss://ws.kraken.com/v2";

function start({ coins, onPrice, log = () => {}, WebSocketImpl = globalThis.WebSocket }) {
  if (typeof WebSocketImpl !== "function") { log("No WebSocket in this Node version: live prices are off, the watcher settles on its scan."); return { stop() {}, connected: () => false, lastMessageAt: () => 0 }; }
  let ws = null, stopped = false, last = 0, timer = null, watch = null, backoff = 1000, opened = false;
  const symbols = coins.map((c) => `${c}/USD`);
  function open() {
    if (stopped) return;
    try { ws = new WebSocketImpl(URL); } catch (e) { retry(); return; }
    ws.onopen = () => { opened = true; backoff = 1000; last = Date.now(); ws.send(JSON.stringify({ method: "subscribe", params: { channel: "ticker", symbol: symbols, event_trigger: "trades", snapshot: true } })); };
    ws.onmessage = (ev) => {
      last = Date.now();
      let m; try { m = JSON.parse(typeof ev.data === "string" ? ev.data : String(ev.data)); } catch (e) { return; }
      if (m.channel !== "ticker" || !Array.isArray(m.data)) return;
      for (const d of m.data) { const price = +d.last; if (Number.isFinite(price) && price > 0) onPrice(String(d.symbol).split("/")[0], price, Date.now()); }
    };
    ws.onclose = () => { opened = false; if (!stopped) retry(); };
    ws.onerror = () => { try { ws.close(); } catch (e) { /* already closed */ } };
  }
  function retry() { clearTimeout(timer); timer = setTimeout(open, backoff); backoff = Math.min(30000, backoff * 2); }
  open();
  watch = setInterval(() => { if (opened && Date.now() - last > 30000) { log("Price socket was quiet for 30 seconds: reconnecting."); try { ws.close(); } catch (e) { /* ignore */ } } }, 10000);
  return { stop() { stopped = true; clearTimeout(timer); clearInterval(watch); try { ws && ws.close(); } catch (e) { /* ignore */ } }, connected: () => opened, lastMessageAt: () => last };
}

// The candle that is open right now, per coin and timeframe, built from the price ticks: { time, open, high, low, close }.
// seed(coin, tfMs, candle) sets it from a real candle (the open and the high and low so far); a tick then moves it on, and a tick in a
// new slot starts the next one (its open is the last price of the slot before).
function createSlots(tfs = { m5: 300000 }) {
  const cur = new Map(); // coin|tf -> candle
  const key = (coin, tf) => coin + "|" + tf;
  return {
    feed(coin, price, t) {
      for (const [tf, ms] of Object.entries(tfs)) {
        const slot = Math.floor(t / ms) * ms, k = key(coin, tf), c = cur.get(k);
        if (!c || c.time < slot) { const open = c ? c.close : price; cur.set(k, { time: slot, open, high: Math.max(open, price), low: Math.min(open, price), close: price }); }
        else if (c.time === slot) { c.high = Math.max(c.high, price); c.low = Math.min(c.low, price); c.close = price; }
      }
    },
    seed(coin, tf, candle) { const c = cur.get(key(coin, tf)); if (!c || c.time <= candle.time) cur.set(key(coin, tf), Object.assign({}, candle)); },
    get(coin, tf) { return cur.get(key(coin, tf)) || null; },
  };
}

module.exports = { start, createSlots };
