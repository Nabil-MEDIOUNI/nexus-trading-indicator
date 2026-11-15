// Live prices from the Kraken WebSocket v2 (wss://ws.kraken.com/v2). Kraken names the coins BTC/USD, ETH/USD and so on.
//
// One socket carries everything:
//   - the candles of the chart that is open (channel "ohlc", one subscription at a time)
//   - the last price of the coins being watched, for the take profit and stop checks (channel "ticker")
// It reconnects with a growing pause, closes while the browser tab is hidden and asks for a refill when the tab is back,
// and falls back to polling the REST candles every 5 seconds when the socket cannot connect.
// The live candles are only for drawing and for watching a price. The scan never sees the forming candle.
// A futures market (gold, oil, the Nasdaq 100: engine/markets.js) is not on that socket: a second one, Kraken's futures
// WebSocket (wss://futures.kraken.com/ws/v1), carries its ticker. It has no candles: the chart of a futures market gets
// each trade price as a "tick" (onCandle type "tick"), which the chart folds into its open candle.
const KrakenFeed = (function () {
  const URL_V2 = "wss://ws.kraken.com/v2", URL_FUT = "wss://futures.kraken.com/ws/v1";
  const MK = () => (typeof globalThis !== "undefined" && globalThis.NexusMarkets) || null;
  const isFut = (coin) => { const m = MK(); return !!(m && m.isFutures(coin)); };
  const futSym = (coin) => MK().BY_COIN[coin].kraken;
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
    // the spot socket carries the spot coins, the futures socket the futures markets
    const wantOpen = () => (!!chart && !isFut(chart.coin)) || [...watch].some((c) => !isFut(c));
    const futWanted = () => { const k = new Set([...watch].filter(isFut)); if (chart && isFut(chart.coin)) k.add(chart.coin); return k; };
    let fws = null, fstate = "off", fretry = 0, ffails = 0;
    const factive = new Set();
    const setState = (s) => { if (s !== state) { state = s; if (h.onState) h.onState(s); announce(); } };
    const params = (ch, coin, iv) => (ch === "ohlc" ? { channel: "ohlc", symbol: [coin + "/USD"], interval: Number(iv) } : { channel: "ticker", symbol: [coin + "/USD"] });
    const wanted = () => {
      const k = new Set();
      if (chart && !isFut(chart.coin)) k.add(`ohlc|${chart.coin}|${INTERVAL[chart.tf]}`);
      for (const c of watch) if (!isFut(c)) k.add(`ticker|${c}|0`);
      return k;
    };
    const send = (o) => { if (ws && ws.readyState === 1) ws.send(JSON.stringify(o)); };

    function reconcile() {
      if (!ws || ws.readyState !== 1) return;
      const want = wanted();
      // the tickers go in one message each way (73 markets: one message a coin ran into Kraken's message rate and some coins
      // never got a price), the chart's candles in their own
      const tick = (keys) => keys.filter((k) => k.startsWith("ticker|")).map((k) => k.split("|")[1] + "/USD");
      const gone = [...active].filter((k) => !want.has(k)), come = [...want].filter((k) => !active.has(k));
      if (tick(gone).length) send({ method: "unsubscribe", params: { channel: "ticker", symbol: tick(gone) } });
      if (tick(come).length) send({ method: "subscribe", params: { channel: "ticker", symbol: tick(come) } });
      for (const k of gone) { if (!k.startsWith("ticker|")) { const [ch, coin, iv] = k.split("|"); send({ method: "unsubscribe", params: params(ch, coin, iv) }); } active.delete(k); }
      for (const k of come) { if (!k.startsWith("ticker|")) { const [ch, coin, iv] = k.split("|"); send({ method: "subscribe", params: params(ch, coin, iv) }); } active.add(k); }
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

    // ---- the futures socket: one ticker subscription per futures market watched or on the chart
    function futReconcile() {
      if (!fws || fws.readyState !== 1) return;
      const want = futWanted(), off = [...factive].filter((c) => !want.has(c)), on = [...want].filter((c) => !factive.has(c));
      if (off.length) { fws.send(JSON.stringify({ event: "unsubscribe", feed: "ticker", product_ids: off.map(futSym) })); off.forEach((c) => factive.delete(c)); }
      if (on.length) { fws.send(JSON.stringify({ event: "subscribe", feed: "ticker", product_ids: on.map(futSym) })); on.forEach((c) => factive.add(c)); }
    }
    function futMessage(raw) {
      let m; try { m = JSON.parse(raw); } catch (e) { return; }
      if (m.feed !== "ticker" || m.event || !m.product_id) return;
      const mk = MK(), hit = mk && mk.MARKETS.find((x) => x.kraken === m.product_id); if (!hit) return;
      const coin = hit.coin, price = +m.last;
      if (!Number.isFinite(price)) return;
      if (h.onPrice) h.onPrice(coin, price);
      // the watchlist's columns: volume times vwap is its 24h value, Kraken gives that value as volumeQuote
      if (h.onTicker) h.onTicker(coin, { last: price, change_pct: m.change, high: m.high, low: m.low, volume: Number.isFinite(+m.volumeQuote) ? +m.volumeQuote : null, vwap: 1 });
      if (chart && chart.coin === coin && h.onCandle) {
        const ms = INTERVAL[chart.tf] * 60000, at = Number.isFinite(+m.time) ? +m.time : Date.now(), time = at - (at % ms);
        h.onCandle(coin, chart.tf, { time, open: price, high: price, low: price, close: price, volume: 0 }, "tick");
      }
    }
    function futConnect() {
      if (fws || !futWanted().size || document.hidden) return;
      let sock; try { sock = new WebSocket(URL_FUT); } catch (e) { futFail(); return; }
      fws = sock; fstate = "connecting"; announce();
      sock.onopen = () => { if (fws !== sock) return; ffails = 0; fstate = "live"; announce(); futReconcile(); };
      sock.onmessage = (ev) => { if (fws === sock) futMessage(ev.data); };
      sock.onerror = () => { /* the close event follows */ };
      sock.onclose = () => { if (fws === sock) futFail(); };
    }
    function futFail() {
      fws = null; factive.clear();
      if (!futWanted().size) { fstate = "off"; announce(); return; }
      ffails++; fstate = "reconnecting"; announce();
      clearTimeout(fretry); fretry = setTimeout(futConnect, Math.min(30000, 1000 * 2 ** (ffails - 1)));
    }
    function futClose() {
      clearTimeout(fretry); const s = fws; fws = null; factive.clear(); fstate = "off";
      if (s) { s.onclose = s.onerror = s.onmessage = s.onopen = null; try { s.close(); } catch (e) { /* already closed */ } }
    }
    function futSync() {
      if (!futWanted().size) { futClose(); announce(); return; }
      if (fws && fws.readyState === 1) futReconcile(); else if (!fws) futConnect();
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
      if (document.hidden) { closeSocket(); futClose(); if (wantOpen()) setState("paused"); }
      else { if (wantOpen()) { fails = 0; setState("connecting"); connect(); } futSync(); if (wantOpen() || futWanted().size) { if (h.onResume) h.onResume(chart); } }
    });

    const self = {
      // Follow the candles of one coin and timeframe, or nothing (coin null). Only one chart subscription exists at a time.
      setChart(coin, tf) {
        const next = coin ? { coin, tf } : null;
        if (chart && next && chart.coin === next.coin && chart.tf === next.tf) return;
        chart = next;
        futSync();
        if (!wantOpen()) { closeSocket(); setState("off"); return; }
        if (ws && ws.readyState === 1) reconcile(); else if (!ws) { fails = 0; connect(); }
        if (state === "polling" && chart && h.poll) h.poll(chart);
      },
      // Follow the last price of these coins.
      setWatch(coins) {
        const next = new Set(coins);
        if (next.size === watch.size && [...next].every((c) => watch.has(c))) return;
        watch = next;
        futSync();
        if (!wantOpen()) { closeSocket(); setState("off"); return; }
        if (ws && ws.readyState === 1) reconcile(); else if (!ws) connect();
      },
      // the better of the two sockets when the futures one is in use
      get state() { return futWanted().size && RANK.indexOf(fstate) < RANK.indexOf(state) ? fstate : state; },
      get subscriptions() { return [...active, ...[...factive].map((c) => `ticker|${c}|0`)]; },
    };
    feeds.add(self);
    return self;
  }
  return { create, INTERVAL, get state() { return overall(); } };
})();
