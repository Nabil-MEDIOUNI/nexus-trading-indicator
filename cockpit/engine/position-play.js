// How a position plays on the 1m candles, for the chart (web/chart-view.js, web/draw-tools.js), with the same rules as the
// server's player (server/position_result.py): tests/position-play.test.js and tests/test_position_play.py hold both to the same
// cases (tests/fixtures/position-play-cases.json), so the chart, its drawing and the trade page never disagree. Pure.
//
//   play(bars, trade, holes, opts) -> { exit, R, at, mins, from }
//     bars   1m candles in time order, { time, open, high, low, close } (or [t, o, h, l, c] rows)
//     trade  { side: 1 | -1, entryTime (ms), entry, stop, target, market, targetR (strict only), stopEntry (strict only) }
//     opts   { strict, tick }: the strict mode below, the touch rules when left out
//     holes  [a, b] open times with no known candle (the candle store's holes)
//   exit: "target" or "stop" (with R, at and mins), "open" (in, not ended in the candles given), "not triggered" (price never
//   reached the entry and every minute is known) or "unknown" (with from: the first missing minute, reached before the trade
//   was decided: nothing can be said from there until those minutes are in).
//
//   walk(bars, trade, holes, { limit, slotOf }) -> { entered, exit, blind, path }
//     the same play, step by step, for the position drawing (draw-tools.js): entered (the fill's moment), exit ({ t, p, kind }
//     or null), blind (the first missing minute when the walk reached it, else null: the walk stops there) and path (one
//     point per chart candle, { slot, t, p }: the last close inside it, then the exit). limit: the chart's moment (a replay
//     never shows what comes after it), slotOf(t): the open time of the chart candle that holds minute t, bms: the candles'
//     length (1m unless given).
//
// The rules: the trader's position opens on the first minute that trades through its entry (a wick counts), or that jumps over
// it from the previous minute's close. A market entry (a rules setup) is in at its moment. From the entry, the first
// minute that touches the stop or the target ends it, a minute that touches both counts the stop. A missing minute is never
// taken for a quiet market (2026-10-31: a BTC short showed "Entry price not reached" on minutes the history had not caught up).
(function (root, factory) {
  if (typeof module === "object" && module.exports) module.exports = factory();
  else root.NexusPositionPlay = factory();
})(typeof self !== "undefined" ? self : this, function () {
  const MIN = 60000;
  const bar = (b) => (Array.isArray(b) ? { time: b[0], open: b[1], high: b[2], low: b[3], close: b[4] } : b);
  // Python's round(): half to even, so the minutes match the server's to the minute
  function roundHalfEven(x) {
    const f = Math.floor(x), d = x - f;
    if (Math.abs(d - 0.5) < 1e-9) return f % 2 === 0 ? f : f + 1;
    return Math.round(x);
  }
  const round3 = (x) => Math.round(x * 1000) / 1000;

  function crossed(prev, high, low, entry) {
    if (low <= entry && entry <= high) return true;
    return prev != null && ((prev < entry && entry < low) || (high < entry && entry < prev));
  }

  function blindFrom(holes, entryTime) {
    const entryMinute = entryTime - (entryTime % MIN);
    let first = null;
    for (const [a, b] of holes || []) {
      if (b + MIN <= entryMinute) continue; // wholly before the entry's minute
      const from = Math.max(a, entryMinute);
      first = first == null ? from : Math.min(first, from);
    }
    return first;
  }

  const unknown = (from) => ({ exit: "unknown", R: null, at: null, mins: null, from });

  function walk(bars, trade, holes, opts) {
    const { side, entryTime, entry, stop, target } = trade, market = !!trade.market;
    const limit = opts && opts.limit != null ? opts.limit : Infinity, slotOf = (opts && opts.slotOf) || ((t) => t);
    const list = (bars || []).map(bar), bms = (opts && opts.bms) || MIN; // 5m candles where 1m has none
    const blind = blindFrom(holes, entryTime), path = [];
    let entered = null, prev = null, last = null;
    for (const b of list) {
      const t = b.time;
      if (t + bms <= entryTime) { prev = b.close; continue; } // the candle that holds the entry's moment counts
      if (t + bms > limit) break;
      if (blind != null && t >= blind) return { entered, exit: null, blind, path };
      if (entered == null) {
        if (market || crossed(prev, b.high, b.low, entry)) entered = Math.max(t, entryTime);
        else { prev = b.close; continue; }
      }
      const hitStop = side === 1 ? b.low <= stop : b.high >= stop;
      const hitTarget = side === 1 ? b.high >= target : b.low <= target;
      if (hitStop || hitTarget) {
        const exit = { t, p: hitStop ? stop : target, kind: hitStop ? "stop" : "target" };
        path.push({ slot: slotOf(t), t, p: exit.p });
        return { entered, exit, blind: null, path };
      }
      const slot = slotOf(t);
      if (last && last.slot === slot) { last.p = b.close; last.t = t + bms; } else { last = { slot, t: t + bms, p: b.close }; path.push(last); }
    }
    // a hole after the last candle given and before the limit is reached too: what follows is not known
    return { entered, exit: null, blind: blind != null && blind + bms <= limit ? blind : null, path };
  }

  // The strict mode (tests/fixtures/position-play-strict-cases.json), the rules
  // the backtest, the forward test and the accounts play by. Only minutes from the entry moment on are read. A market entry
  // fills at the open of the first of them. A limit fills on the first that trades through it (strictly beyond its price, so a
  // limit off the tick grid fills on one real trade through), at its price, or at the minute's open when that open is already beyond it. A fill already beyond
  // the stop or the target is "no trade" with its why. The stop counts on a touch from the fill minute on and fills at the
  // worse of the stop and the minute's open, at its price on the fill minute (that open came before the fill). The target counts on a trade through by one tick, from the fill minute when the
  // fill was at its open, else from the next one (the order inside the fill minute is not known). A minute touching both counts
  // the stop. trade.targetR sets the target from the fill instead of trade.target. R is measured on the typed risk, entry to stop,
  // as a person sizes the order before it fills (ADA 2020-09-03, autolab/theses/ROADA/run.md: a limit that gapped to near its
  // stop came to -63R on the fill's distance). A market entry has no typed price: its risk is from its fill.
  // The order's own rules, each asked for on the trade: cancelOnTarget (the best price from the order to the minute before the
  // fill already a tick through the target: "cancelled"), expiresAt (minutes from it on no longer fill a limit).
  // stopEntry: the order is a stop entry, not a limit, the twin of position_result.play_strict's stop_entry. It fills on the first
  // minute that touches its price from the other side (a buy stop when the high is at or above it, a sell stop when the low
  // is at or below it), at its price, or at the minute's open when that open is already past it (the worse of the two). The
  // target counts from the fill minute when the fill was at its open, else from the next one, as for a limit. Off unless
  // asked for, nothing else changes (tests/fixtures/position-play-stop-entry-cases.json holds both players to it).
  // slipPct: a setup's own slip in percent of the price, a side, the twin of play_strict's slip_pct (setups/near7: 0.02). The
  // fill is that much worse, a targetR is measured from it, a stop exit fills that much worse too, the target at its price.
  // The typed risk stays entry to stop. Left out, nothing changes.
  const EPS = 0.02; // in ticks: float noise, far under any real price step (the same in server/position_result.py)
  function playStrict(bars, trade, holes, tick) {
    if (!(tick > 0)) throw new Error("the strict mode needs the coin's tick");
    if (trade.targetR == null && !Number.isFinite(trade.target)) throw new Error("the strict mode needs a target or a targetR");
    const { side, entryTime, stop } = trade, market = !!trade.market, list = (bars || []).map(bar);
    const none = { exit: "not triggered", R: null, at: null, mins: null };
    const noTrade = (why) => ({ exit: "no trade", why, R: null, at: null, mins: null });
    const blind = blindFrom(holes, entryTime), thr = tick * (1 - EPS);
    let fill = null, filledAt = null, from = null, risk = null, target = null, best = null, sized = null;
    for (const b of list) {
      const t = b.time;
      if (t < entryTime) continue;
      if (blind != null && t >= blind) return unknown(blind);
      if (!Number.isFinite(b.open)) throw new Error("the strict mode needs each minute's open");
      if (fill == null) {
        if (!market && trade.expiresAt != null && t >= trade.expiresAt) return none;
        if (market) { fill = b.open; from = t; }
        else if (trade.stopEntry) {
          if (!(side === 1 ? b.high >= trade.entry : b.low <= trade.entry)) continue; // not reached yet
          const gap = side === 1 ? b.open > trade.entry : b.open < trade.entry;
          fill = gap ? b.open : trade.entry; from = gap ? t : t + MIN;
        } else if (side === 1 ? b.low < trade.entry : b.high > trade.entry) {
          const gap = side === 1 ? b.open < trade.entry : b.open > trade.entry;
          fill = gap ? b.open : trade.entry; from = gap ? t : t + MIN;
        } else {
          const fav = side === 1 ? b.high : b.low;
          best = best == null ? fav : side === 1 ? Math.max(best, fav) : Math.min(best, fav);
          continue;
        }
        if (trade.slipPct) fill = fill * (1 + side * trade.slipPct / 100);
        filledAt = t; risk = side * (fill - stop);
        if (!(risk > 0)) return noTrade("fill beyond the stop");
        sized = market ? risk : side * (trade.entry - stop); // the risk the size was typed on
        if (!(sized > 0)) return noTrade("entry beyond the stop");
        target = trade.targetR != null ? fill + side * trade.targetR * risk : trade.target;
        if (!(side * (target - fill) > 0)) return noTrade("fill beyond the target");
        if (trade.cancelOnTarget && best != null && side * (best - target) >= thr) return { exit: "cancelled", why: "the target reached before the fill", R: null, at: null, mins: null };
      }
      const hitStop = side === 1 ? b.low <= stop : b.high >= stop;
      const hitTarget = t >= from && (side === 1 ? b.high - target >= thr : target - b.low >= thr);
      if (hitStop || hitTarget) {
        // a stop is a market order once touched (Kraken: it may fill worse than its price). A later minute that opens past
        // it fills at that open. On the fill minute the open came before the fill, so the stop fills at its price.
        const past = t !== filledAt && (side === 1 ? b.open < stop : b.open > stop);
        let price = hitStop ? (past ? b.open : stop) : target;
        if (hitStop && trade.slipPct) price = price * (1 - side * trade.slipPct / 100);
        return { exit: hitStop ? "stop" : "target", R: round3((side * (price - fill)) / sized), at: t, mins: roundHalfEven((t - filledAt) / MIN) };
      }
    }
    if (blind != null) return unknown(blind);
    return fill == null ? none : { exit: "open", R: null, at: null, mins: null };
  }

  function play(bars, trade, holes, opts) {
    if (opts && opts.strict) return playStrict(bars, trade, holes, opts.tick);
    const { entry, stop } = trade, risk = Math.abs(entry - stop);
    const none = { exit: "not triggered", R: null, at: null, mins: null };
    if (!(risk > 0)) return none;
    const w = walk(bars, trade, holes);
    if (w.exit) {
      return { exit: w.exit.kind, R: round3(((w.exit.p - entry) * trade.side) / risk), at: w.exit.t, mins: roundHalfEven((w.exit.t - w.entered) / MIN) };
    }
    const blind = blindFrom(holes, trade.entryTime);
    if (blind != null) return unknown(blind);
    if (w.entered == null) return none;
    return { exit: "open", R: null, at: null, mins: null };
  }

  return { play, walk, crossed, blindFrom };
});
