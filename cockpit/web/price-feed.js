// Live prices from the Kraken WebSocket v2 (wss://ws.kraken.com/v2). Kraken names the coins BTC/USD, ETH/USD and so on.
//
// One socket carries everything:
//   - the candles of the chart that is open (channel "ohlc", one subscription at a time)
//   - the last price of the coins being watched, for the take profit and stop checks (channel "ticker")
// It reconnects with a growing pause, closes while the browser tab is hidden and asks for a refill when the tab is back,
// and falls back to polling the REST candles every 5 seconds when the socket cannot connect.
// The live candles are only for drawing and for watching a price. The scan never sees the forming candle.
const KrakenFeed = (function () {
  const URL_V2 = "wss://ws.kraken.com/v2";
  const INTERVAL = { "1m": 1, "5m": 5, "15m": 15, "1h": 60, "4h": 240, "1d": 1440 };
  const TF_OF = Object.fromEntries(Object.entries(INTERVAL).map(([k, v]) => [v, k]));
  const POLL_MS = 5000, POLL_AFTER_FAILS = 3;

  // handlers: { onCandle(coin, tf, candle, type), onPrice(coin, price), onTicker(coin, ticker), onState(state), onResume(chart), poll(chart) }
  // onTicker gets Kraken's whole ticker (last, change_pct, volume, vwap, high, low): the watchlist's columns (D91)
  // states: off, connecting, live, reconnecting, polling, paused
  // D157: every feed of the page together says one state for the top bar ("nexus:feeds"): live when one is live, else the
  // most telling of the others, off when no page needs a live price
  const feeds = new Set(), RANK = ["live", "polling", "reconnecting", "connecting", "paused", "off"];
  const overall = () => { let best = "off"; for (const f of feeds) if (RANK.indexOf(f.state) < RANK.indexOf(best)) best = f.state; return best; };
  let said = "";
  const announce = () => { const s = overall(); if (s === said) return; said = s; try { window.dispatchEvent(new CustomEvent("nexus:feeds", { detail: { state: s } })); } catch (e) { /* no window */ } };
  function create(h) {
    let ws = null, state = "off", chart = null, watch = new Set();
    const active = new Set();
    let fails = 0, retryTimer = 0, pollTimer = 0;
    const wantOpen = () => !!chart || watch.size > 0;
    const setState = (s) => { if (s !== state) { state = s; if (h.onState) h.onState(s); announce(); } };
    const params = (ch, coin, iv) => (ch === "ohlc" ? { channel: "ohlc", symbol: [coin + "/USD"], interval: Number(iv) } : { channel: "ticker", symbol: [coin + "/USD"] });
    const wanted = () => {
      const k = new Set();
      if (chart) k.add(`ohlc|${chart.coin}|${INTERVAL[chart.tf]}`);
      for (const c of watch) k.add(`ticker|${c}|0`);
      return k;
    };
    const send = (o) => { if (ws && ws.readyState === 1) ws.send(JSON.stringify(o)); };

    function reconcile() {
      if (!ws || ws.readyState !== 1) return;
      const want = wanted();
      for (const k of [...active]) if (!want.has(k)) { const [ch, coin, iv] = k.split("|"); send({ method: "unsubscribe", params: params(ch, coin, iv) }); active.delete(k); }
      for (const k of want) if (!active.has(k)) { const [ch, coin, iv] = k.split("|"); send({ method: "subscribe", params: params(ch, coin, iv) }); active.add(k); }
    }

    function onMessage(raw) {
      let m; try { m = JSON.parse(raw); } catch (e) { return; }
      if (m.channel === "ohlc" && Array.isArray(m.data)) {
        for (const d of m.data) {
          const tf = TF_OF[d.interval], time = Date.parse(String(d.interval_begin).replace(/(\.\d{3})\d*Z$/, "$1Z")), coin = String(d.symbol).split("/")[0];
          if (!tf || !Number.isFinite(time)) continue;
          if (h.onCandle) h.onCandle(coin, tf, { time, open: +d.open, high: +d.high, low: +d.low, close: +d.close, volume: +d.volume }, m.type);
        }
      } else if (m.channel === "ticker" && Array.isArray(m.data)) {
        for (const d of m.data) { const price = +d.last, coin = String(d.symbol).split("/")[0]; if (Number.isFinite(price) && h.onPrice) h.onPrice(coin, price); if (Number.isFinite(price) && h.onTicker) h.onTicker(coin, d); }
      }
    }

    function stopPoll() { clearInterval(pollTimer); pollTimer = 0; }
    function startPoll() { if (pollTimer || !h.poll) return; pollTimer = setInterval(() => { if (chart && !document.hidden) h.poll(chart); }, POLL_MS); if (chart) h.poll(chart); }

    function fail() {
      ws = null; active.clear();
      if (!wantOpen()) { setState("off"); return; }
      if (document.hidden) { setState("paused"); return; }
      fails++;
      if (fails >= POLL_AFTER_FAILS) { setState("polling"); startPoll(); } else setState("reconnecting");
      clearTimeout(retryTimer);
      retryTimer = setTimeout(connect, Math.min(30000, 1000 * 2 ** (fails - 1)));
    }

    function connect() {
      if (ws || !wantOpen() || document.hidden) return;
      if (state === "off" || state === "paused") setState(fails ? "reconnecting" : "connecting");
      let sock;
      try { sock = new WebSocket(URL_V2); } catch (e) { fail(); return; }
      ws = sock;
      sock.onopen = () => { if (ws !== sock) return; fails = 0; stopPoll(); setState("live"); reconcile(); };
      sock.onmessage = (ev) => { if (ws === sock) onMessage(ev.data); };
      sock.onerror = () => { /* the close event follows */ };
      sock.onclose = () => { if (ws === sock) fail(); };
    }

    function closeSocket() {
      clearTimeout(retryTimer); stopPoll();
      const s = ws; ws = null; active.clear();
      if (s) { s.onclose = s.onerror = s.onmessage = s.onopen = null; try { s.close(); } catch (e) { /* already closed */ } }
    }

    document.addEventListener("visibilitychange", () => {
      if (document.hidden) { closeSocket(); if (wantOpen()) setState("paused"); }
      else if (wantOpen()) { fails = 0; setState("connecting"); connect(); if (h.onResume) h.onResume(chart); }
    });

    const self = {
      // Follow the candles of one coin and timeframe, or nothing (coin null). Only one chart subscription exists at a time.
      setChart(coin, tf) {
        const next = coin ? { coin, tf } : null;
        if (chart && next && chart.coin === next.coin && chart.tf === next.tf) return;
        chart = next;
        if (!wantOpen()) { closeSocket(); setState("off"); return; }
        if (ws && ws.readyState === 1) reconcile(); else if (!ws) { fails = 0; connect(); }
        if (state === "polling" && chart && h.poll) h.poll(chart);
      },
      // Follow the last price of these coins.
      setWatch(coins) {
        const next = new Set(coins);
        if (next.size === watch.size && [...next].every((c) => watch.has(c))) return;
        watch = next;
        if (!wantOpen()) { closeSocket(); setState("off"); return; }
        if (ws && ws.readyState === 1) reconcile(); else if (!ws) connect();
      },
      get state() { return state; },
      get subscriptions() { return [...active]; },
    };
    feeds.add(self);
    return self;
  }
  return { create, INTERVAL, get state() { return overall(); } };
})();
