// Wickless candles, the rule of the closed source TradingView indicator "xGhozt Wickless Candles" (rebuilt from its markers on
// 2026-11-11: 4485 of 4485 candles of BTC, ETH and SOL at 1m, 5m, 15m, 1h and 4h, tests/fixtures/tv-wickless). Pure.
//
//   A bull candle (close above open) whose open is exactly its low has no wick below: an up candle.
//   A bear candle (close below open) whose open is exactly its high has no wick above: a down candle.
//   No tolerance. The wick on the closing side does not count. A candle whose close equals its open is never marked (7 of 7
//   on TradingView). TradingView marks the forming candle too, so its mark can change before the close. The events below
//   only use closed candles.
//
//   wicklessMarks(bars) -> one { up, down } per bar, bars oldest first, { time, open, high, low, close } or { t, o, h, l, c }
//   wicklessEvents(bars, tfMs, { now }) -> [{ dir, level, time, knownAt }] for each closed wickless candle: dir 1 for up, -1
//     for down, level the candle's open (its flat side), known at the candle's close. With `now`, a candle whose close is
//     after `now` is still forming and left out.
(function (root, factory) {
  if (typeof module === "object" && module.exports) module.exports = factory();
  else root.NexusWickless = factory();
})(typeof self !== "undefined" ? self : this, function () {
  const price = (b, long, short) => (b[long] != null ? b[long] : b[short]);

  function markOf(b) {
    const o = price(b, "open", "o"), h = price(b, "high", "h"), l = price(b, "low", "l"), c = price(b, "close", "c");
    if (![o, h, l, c].every(Number.isFinite)) return { up: false, down: false };
    return { up: c > o && o === l, down: c < o && o === h };
  }

  function wicklessMarks(bars) {
    return (bars || []).map(markOf);
  }

  function wicklessEvents(bars, tfMs, opts) {
    const now = opts && opts.now != null ? opts.now : Infinity;
    const out = [];
    for (const b of bars || []) {
      const time = price(b, "time", "t");
      if (time + tfMs > now) continue;
      const m = markOf(b);
      if (m.up || m.down) out.push({ dir: m.up ? 1 : -1, level: price(b, "open", "o"), time, knownAt: time + tfMs });
    }
    return out;
  }

  return { wicklessMarks, wicklessEvents };
});
