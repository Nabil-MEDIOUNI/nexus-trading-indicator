// The one place the page asks the server for candles (/api/candles). Requests that are the same are asked once: one in flight is
// shared, an answer is kept for a few seconds. The chart's higher timeframes and the Nexus table ask for the same standard window
// (recent(): the last 1000 candles with the forming one), so a coin switch asks for each timeframe once, not two or three times.
//
//   CandleClient.get(coin, tf, from, to, forming, stored) -> Promise<{ bars, gone, holes, upstreamError }>   bars: { time, open, high, low, close, volume }; stored: no wait on Kraken
//   CandleClient.recent(coin, tf, stored)         -> the last 1000 candles of tf, the forming one included (stored: as far as the
//                                                    server's history reaches, at once, never waiting on Kraken)
//   CandleClient.at(coin, tf, moment)             -> the 1000 candles of tf closed by a past moment, plus the one forming then
//   window event "nexus:upstream": detail { coin, tf, message } when Kraken could not be reached, null when a full answer came
const CandleClient = (function () {
  const MIN = 60000, TF_MS = { "1m": MIN, "5m": 5 * MIN, "15m": 15 * MIN, "1h": 60 * MIN, "4h": 240 * MIN, "1d": 1440 * MIN, "1w": 10080 * MIN, "1M": 43200 * MIN };
  const KEEP_MS = 5000, RECENT = 1000;
  const ROUND = /^round:(c_[a-z0-9]{6,24}):(r[0-9]{1,9})$/; // a Simulator round's market name
  // 2026-11-18: a full answer near now waits on Kraken (1 to 15 s on the trader's desk), and the browser sends six requests to
  // one server at a time. Seven full answers of the table held all six, so the next coin's stored candles waited behind them
  // for up to 11 s and the chart kept showing the coin before. At most FULL_AT_ONCE full answers are on the way: the stored
  // ones (fetch=0, answered at once) always find a free line. The newest asked goes first (the coin on screen now)
  const FULL_AT_ONCE = 3, NEAR_MS = 6 * 3600000, waiting = [];
  let running = 0;
  function nextFull() { while (running < FULL_AT_ONCE && waiting.length) waiting.pop()(); }
  function inTurn(go) {
    return new Promise((resolve, reject) => {
      waiting.push(() => { running++; go().then(resolve, reject).finally(() => { running--; nextFull(); }); });
      nextFull();
    });
  }
  const cache = new Map(); // key -> { at, promise }
  const toBar = (r) => ({ time: r[0], open: r[1], high: r[2], low: r[3], close: r[4], volume: r[5] || 0 });
  // stored: answer at once from what the server has stored (no wait on Kraken); the newest candles come with the socket
  function get(coin, tf, from, to, forming, stored) {
    const key = `${coin}|${tf}|${Math.floor(from)}|${Math.floor(to)}|${forming ? 1 : 0}|${stored ? 1 : 0}`, now = Date.now();
    const hit = cache.get(key);
    if (hit && (!hit.done || now - hit.at < KEEP_MS)) return hit.promise; // an answer on its way is shared however long it waits
    const promise = (async () => {
      // a Simulator round is a market of its own (round:<course>:<round>): its candles come from the round's route, which sends
      // nothing after the round's moment (docs/simulator.md), never from /api/candles
      const isRound = String(coin).startsWith("round:"), rm = isRound ? String(coin).match(ROUND) : null;
      if (isRound && !rm) throw new Error("Not a round of the Simulator");
      // a day of the lab's anonymous deck (lab-playground.js): its candles come from the deck's route, which names no market
      // and no date, and sends nothing after the day's 23:59
      const deck = coin === "DECK" && typeof location !== "undefined" ? new URLSearchParams(location.search) : null;
      // a day nobody can name (server/blind_days.py): its id is in the address, its candles come in shown times and prices
      const blind = coin === "BLIND" && typeof location !== "undefined";
      const url = blind ? `/api/playground/candles?id=${encodeURIComponent(new URLSearchParams(location.search).get("b") || "")}&tf=${tf}&from=${Math.floor(from)}&to=${Math.floor(to)}` : deck ? `/api/lab/deck/candles?sheet=${encodeURIComponent(deck.get("lab") || "")}&n=${encodeURIComponent(deck.get("n") || "")}&tf=${tf}&from=${Math.floor(from)}&to=${Math.floor(to)}` : rm ? `/api/v1/courses/${rm[1]}/rounds/${rm[2]}/candles?tf=${tf}&from=${Math.floor(from)}&to=${Math.floor(to)}` : `/api/candles?coin=${coin}&tf=${tf}&from=${Math.floor(from)}&to=${Math.floor(to)}&forming=${forming ? 1 : 0}${stored ? "&fetch=0" : ""}${typeof window !== "undefined" && window.NexusCut ? `&cut=${Math.floor(window.NexusCut)}` : ""}`; // a cut chart: nothing after its moment
      const ask = async () => { const r = await fetch(url, { cache: "no-store" }); return [r, await r.json().catch(() => ({}))]; };
      // only an answer that reaches the last hours can wait on Kraken (the history keeper is minutes behind): an older window
      // (a replay, a review, a round) is answered from the history at once and never waits its turn behind the slow ones
      const [res, d] = await (stored || isRound || deck || blind || to < now - NEAR_MS ? ask() : inTurn(ask));
      if (!res.ok) throw new Error(d.detail || d.message || d.error || `The server answered ${res.status}`); // detail: a Simulator round's problem
      const bars = (d.candles || []).map(toBar);
      if (d.forming) bars.push(toBar(d.forming));
      // the server could not reach Kraken: the stored candles came back, the newest may be missing. The page says so (never a
      // silent, stale chart: 2026-10-04, a company proxy's certificate). A full answer clears it.
      if (!stored) window.dispatchEvent(new CustomEvent("nexus:upstream", { detail: d.upstreamError ? { coin, tf, message: d.upstreamError } : null }));
      // holes: [a, b] open times the server has no candle for (2026-10-31: never read as a quiet market)
      return { bars, gone: !!d.gone, holes: Array.isArray(d.holes) ? d.holes : [], upstreamError: d.upstreamError || null };
    })();
    // its KEEP_MS start when it arrives, not when it was asked (the review of 2026-11-18: a full answer that waited its turn over
    // 5 s was dropped, and the same window asked again went into the same queue a second time)
    const entry = { at: now, promise, done: false };
    cache.set(key, entry);
    promise.then(() => { entry.done = true; entry.at = Date.now(); }, () => { if (cache.get(key) === entry) cache.delete(key); }); // a failure is asked again next time
    // an answer older than KEEP_MS is never served again: it goes at once (2026-11-18: kept until 200 were there, they held up to
    // 200 answers of 1000 to 5000 candles, 10 MB after 300 switches)
    for (const [k, v] of cache) if (v.done && now - v.at > KEEP_MS) cache.delete(k);
    return promise;
  }
  // the window shared by the chart's higher timeframes and the table: bounds on candle edges, so the same within one candle
  function recent(coin, tf, stored) {
    const ms = TF_MS[tf], open = Math.floor(Date.now() / ms) * ms;
    return get(coin, tf, open - RECENT * ms, open + ms, true, stored);
  }
  // a moment in the past (the replay, the review): what each timeframe looked like then. Its candles closed by the moment, and
  // the one still forming then built from a lower timeframe and then the minutes up to the moment, like TradingView's replay. The chart and the
  // Nexus table both use these, so the table at a moment is the same whatever the chart's timeframe (2026-10-04).
  const BASE = { "5m": "1m", "15m": "1m", "1h": "1m", "4h": "5m", "1d": "15m", "1w": "1h", "1M": "1h" };
  const DAY = 1440 * MIN;
  const openAt = (tf, t) => (tf === "1M" ? Date.UTC(new Date(t).getUTCFullYear(), new Date(t).getUTCMonth(), 1) : tf === "1w" ? Math.floor((t - 4 * DAY) / TF_MS[tf]) * TF_MS[tf] + 4 * DAY : Math.floor(t / TF_MS[tf]) * TF_MS[tf]); // weeks open on Monday
  // 2026-11-18: a replay steps through the past, and each step asked new windows of seven timeframes (the minutes up to the
  // moment, the last 1000 candles before it). A window whose every candle closed a minute ago or more is final, so a wider one
  // is asked, the same for the steps that follow: the whole period of a forming candle, the last 1000 candles in pieces of
  // CHUNK. The candles are then cut to the moment exactly as before, so the answer is the same and nothing after the moment
  // is ever used. A window that reaches the last minute is asked as it is.
  const CHUNK = 96;
  const closedBy = (lastOpen, ms) => lastOpen + ms + MIN <= Date.now();
  async function formingAt(coin, tf, open, moment) {
    const b = BASE[tf]; if (!b || moment <= open) return null;
    const bms = TF_MS[b], end = open + TF_MS[tf] - bms, whole = tf !== "1w" && tf !== "1M" && closedBy(end, bms);
    const { bars } = await get(coin, b, open, whole ? end : moment, false); // then only the candles closed by the moment
    const l = bars.filter((x) => x.time >= open && x.time + bms <= moment);
    // to the minute: the minutes after the last whole candle of the lower timeframe (22 Dec 2026, the black box: an open 4H
    // candle stood up to 4 minutes behind the moment, a daily one 14, a weekly one 59, and their levels and table rows with them)
    if (b !== "1m") {
      const from = open + Math.floor((moment - open) / bms) * bms;
      if (moment > from) {
        const r = await get(coin, "1m", from, closedBy(from + bms - MIN, MIN) ? from + bms - MIN : moment, false);
        l.push(...r.bars.filter((x) => x.time >= from && x.time + MIN <= moment));
      }
    }
    if (!l.length) return null;
    return { time: open, open: l[0].open, high: Math.max(...l.map((x) => x.high)), low: Math.min(...l.map((x) => x.low)), close: l[l.length - 1].close, volume: l.reduce((a, x) => a + (x.volume || 0), 0) };
  }
  async function at(coin, tf, moment) {
    const ms = TF_MS[tf], open = openAt(tf, moment), from = open - RECENT * ms;
    const end = (Math.floor(open / (CHUNK * ms)) + 1) * CHUNK * ms, wide = tf !== "1w" && tf !== "1M" && closedBy(end, ms);
    const [{ bars }, forming] = await Promise.all([wide ? get(coin, tf, end - (RECENT + CHUNK) * ms, end, false) : get(coin, tf, from, open, false), formingAt(coin, tf, open, moment).catch(() => null)]);
    const closed = bars.filter((b) => b.time >= from && b.time < open && b.time + ms <= moment);
    if (forming) closed.push(forming);
    return { bars: closed };
  }
  // forget(coin): every kept answer of a market goes. A Simulator day's candles grow when the day moves on the server, so its
  // windows are asked again after each move (the same window kept 5 s would miss the new candle)
  function forget(coin) { for (const k of cache.keys()) if (k.startsWith(`${coin}|`)) cache.delete(k); }
  return { get, recent, at, formingAt, openAt, forget, TF_MS, held: () => cache.size, onTheWay: () => ({ full: running, waiting: waiting.length }) }; // held: how many answers are kept, onTheWay: the full answers asked and waiting (the tests read them)
})();
