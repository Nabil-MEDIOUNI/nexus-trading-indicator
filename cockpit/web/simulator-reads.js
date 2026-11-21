// Level 1's readings in words (docs/simulator-level1-plan.md step 4). Each unit of the entry read (engine/entry-state.js,
// NexusEntryState.stateAt: what every indicator says at a moment, from closed candles only) as one plain sentence the trader
// marks right or wrong. Prices are said as percent from the day's open: the round's candles are scaled so it reads 100.
// Pure: tests/simulator-reads.test.js reads it in node.
(function (root, factory) {
  if (typeof module === "object" && module.exports) module.exports = factory();
  else root.SimulatorReads = factory();
})(typeof self !== "undefined" ? self : this, function () {
  const UNITS = ["structure", "choch_bos", "ema", "fvg", "liquidity", "volume"];
  const NAMES = { structure: "Market structure", choch_bos: "CHoCH and BOS", ema: "EMA channel", fvg: "Fair value gaps", liquidity: "Liquidity Swings", volume: "Volume" };
  const PIVOT = { HH: "a higher high", HL: "a higher low", LH: "a lower high", LL: "a lower low" };
  const way = (s) => (s === "up" ? "up" : s === "down" ? "down" : "mixed");

  // a scaled price as percent from the day's open (100): +0.35%, -0.40%, 0.00%
  function percent(p) {
    const v = Math.round((p - 100) * 100) / 100;
    return `${v > 0 ? "+" : ""}${(Object.is(v, -0) ? 0 : v).toFixed(2)}%`;
  }
  const gap = (z, at) => `${z.dir}, ${at(z.lo)} to ${at(z.hi)}`;

  // one unit of one timeframe's frame, as a sentence. at: how a price is said (percent, or the price itself). price: the price
  // at the moment, for what is read against it (the EMA channel)
  function words(unit, f, tf, at, price) {
    if (!f) return `${tf} holds too few closed candles yet to read.`;
    if (unit === "structure") {
      const last = (f.swing.last || []).map((x) => `${PIVOT[x.label] || x.label} at ${at(x.price)}`);
      return `${tf} structure is ${way(f.swing.bias)}.` + (last.length ? ` Its last pivots: ${last.join(", then ")}.` : " No pivot is confirmed yet.");
    }
    if (unit === "choch_bos") {
      const b = f.internal.lastBreak;
      return `${tf} internal structure is ${way(f.internal.state)}.` + (b ? ` Its last break: a ${b.kind} ${way(b.dir)} at ${at(b.level)}.` : " It has not broken yet.");
    }
    if (unit === "ema") {
      // from the lines themselves: the engine's state is up only with the fast line over the slow one and price over both, so
      // its middle value says nothing a trader could check (a fresh review, 2026-11-21)
      const { fast, slow } = f.ema;
      if (fast == null || slow == null) return `${tf} EMA channel: too few candles for its lines yet.`;
      const stack = fast > slow ? "the fast line is above the slow one" : fast < slow ? "the fast line is below the slow one" : "the two lines meet";
      const hi = Math.max(fast, slow), lo = Math.min(fast, slow);
      const where = price == null ? "" : price > hi ? ", and price is above both" : price < lo ? ", and price is below both" : ", and price is inside the channel";
      return `${tf} EMA channel: ${stack}${where}.`;
    }
    if (unit === "fvg") {
      const g = f.fvg;
      return `${tf} gaps: price is ${g.inside ? `inside a ${gap(g.inside, at)}` : "in none"}.`
        + (g.above ? ` The nearest above is ${gap(g.above, at)}.` : " None is open above.")
        + (g.below ? ` The nearest below is ${gap(g.below, at)}.` : " None is open below.");
    }
    if (unit === "liquidity") {
      const l = f.liquidity;
      return `${tf} liquidity: ${l.above ? `untaken above at ${at(l.above.price)}` : "none untaken above"}, ${l.below ? `untaken below at ${at(l.below.price)}` : "none untaken below"}. Swept so far: ${(l.swept || []).length}.`;
    }
    if (unit === "volume") {
      const v = f.volume.lastVsAverage;
      return v == null ? `${tf} volume: too few candles to compare yet.` : `${tf} volume: the last candle holds ${v} times the average of the 20 before it.`;
    }
    return "";
  }

  // false when the sentence says only that there is nothing to read yet: such a sentence is never marked (a review, 2026-11-21)
  function isReading(unit, f) {
    if (!f) return false;
    if (unit === "ema") return f.ema.fast != null && f.ema.slow != null;
    if (unit === "volume") return f.volume.lastVsAverage != null;
    return true;
  }

  return { UNITS, NAMES, percent, words, isReading };
});
