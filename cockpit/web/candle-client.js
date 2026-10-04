// The one place the page asks the server for candles (/api/candles). Requests that are the same are asked once: one in flight is
// shared, an answer is kept for a few seconds. The chart's higher timeframes and the Nexus table ask for the same standard window
// (recent(): the last 1000 candles with the forming one), so a coin switch asks for each timeframe once, not two or three times.
//
//   CandleClient.get(coin, tf, from, to, forming, stored) -> Promise<{ bars, gone, upstreamError }>   bars: { time, open, high, low, close, volume }; stored: no wait on Kraken
//   CandleClient.recent(coin, tf)                 -> the last 1000 candles of tf, the forming one included
//   window event "nexus:upstream": detail { coin, tf, message } when Kraken could not be reached, null when a full answer came
const CandleClient = (function () {
  const MIN = 60000, TF_MS = { "1m": MIN, "5m": 5 * MIN, "15m": 15 * MIN, "1h": 60 * MIN, "4h": 240 * MIN, "1d": 1440 * MIN, "1w": 10080 * MIN, "1M": 43200 * MIN };
  const KEEP_MS = 5000, RECENT = 1000;
  const cache = new Map(); // key -> { at, promise }
  const toBar = (r) => ({ time: r[0], open: r[1], high: r[2], low: r[3], close: r[4], volume: r[5] || 0 });
  // stored: answer at once from what the server has stored (no wait on Kraken); the newest candles come with the socket
  function get(coin, tf, from, to, forming, stored) {
    const key = `${coin}|${tf}|${Math.floor(from)}|${Math.floor(to)}|${forming ? 1 : 0}|${stored ? 1 : 0}`, now = Date.now();
    const hit = cache.get(key);
    if (hit && now - hit.at < KEEP_MS) return hit.promise;
    const promise = (async () => {
      const res = await fetch(`/api/candles?coin=${coin}&tf=${tf}&from=${Math.floor(from)}&to=${Math.floor(to)}&forming=${forming ? 1 : 0}${stored ? "&fetch=0" : ""}`, { cache: "no-store" });
      const d = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(d.message || d.error || `The server answered ${res.status}`);
      const bars = (d.candles || []).map(toBar);
      if (d.forming) bars.push(toBar(d.forming));
      // the server could not reach Kraken: the stored candles came back, the newest may be missing. The page says so (never a
      // silent, stale chart: 2026-10-04, a company proxy's certificate). A full answer clears it.
      if (!stored) window.dispatchEvent(new CustomEvent("nexus:upstream", { detail: d.upstreamError ? { coin, tf, message: d.upstreamError } : null }));
      return { bars, gone: !!d.gone, upstreamError: d.upstreamError || null };
    })();
    cache.set(key, { at: now, promise });
    promise.catch(() => cache.delete(key)); // a failure is asked again next time
    if (cache.size > 200) for (const [k, v] of cache) if (now - v.at > KEEP_MS) cache.delete(k);
    return promise;
  }
  // the window shared by the chart's higher timeframes and the table: bounds on candle edges, so the same within one candle
  function recent(coin, tf) {
    const ms = TF_MS[tf], open = Math.floor(Date.now() / ms) * ms;
    return get(coin, tf, open - RECENT * ms, open + ms, true);
  }
  return { get, recent, TF_MS };
})();
