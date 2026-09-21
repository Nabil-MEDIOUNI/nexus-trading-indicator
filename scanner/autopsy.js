// What price did after a trade was entered: how far it went for and against the trade, how wide the stop was, and whether a
// stop was only a wick before the target was reached. Observations only, never a verdict on the rules. Pure, no network.
(function (root, factory) {
  if (typeof module === "object" && module.exports) module.exports = factory(require("./outcome.js"));
  else root.NexusAutopsy = factory(root.NexusOutcome);
})(typeof self !== "undefined" ? self : this, function (Outcome) {
  const MS5 = 300000, ATR_BARS = 14, LOOK_AHEAD = 36;

  // Average true range of the 14 candles up to and including the entry candle.
  function atrAt(bars, t0) {
    let i = -1;
    for (let k = 0; k < bars.length; k++) { if (bars[k].time <= t0) i = k; else break; }
    if (i < ATR_BARS) return null;
    let sum = 0;
    for (let k = i - ATR_BARS + 1; k <= i; k++) {
      const b = bars[k], pc = bars[k - 1].close;
      sum += Math.max(b.high - b.low, Math.abs(b.high - pc), Math.abs(b.low - pc));
    }
    return sum / ATR_BARS;
  }

  const notEnough = (reason) => ({ enough: false, reason, findings: [] });
  const f1 = (x) => x.toFixed(1);

  // trade: { dir, entry, stop, target, entryAt } where entryAt is the moment of the entry (the CLOSE of the confirmation candle).
  // An older caller may pass entryTime, the open of a 5m confirmation candle. Same rule as tradeState in outcome.js.
  // bars: 5m candles in time order. Only candles that opened at or after the entry and have closed are looked at.
  function analyzeTrade(trade, bars, now) {
    const { dir, entry, stop, target } = trade, t0 = Number.isFinite(trade.entryAt) ? trade.entryAt : trade.entryTime + MS5, risk = Math.abs(entry - stop);
    if (![entry, stop, target, t0].every(Number.isFinite) || !(risk > 0) || !Array.isArray(bars) || !bars.length) return notEnough("Not enough candles");
    if (bars[0].time > t0) return notEnough("Not enough candles"); // the candles must reach back to the entry, or the result would be a guess
    const after = bars.filter((b) => b.time >= t0 && b.time + MS5 <= now);
    if (!after.length) return notEnough("No closed candle after the entry yet");

    const rr = Math.abs(target - entry) / risk, endUtc = Outcome.dayEndUtc(t0 - 1);
    const favor = (b) => (dir === 1 ? b.high - entry : entry - b.low) / risk;
    const adverse = (b) => (dir === 1 ? entry - b.low : b.high - entry) / risk;
    let mfe = 0, mae = 0, exit = "open", resIdx = -1, lastInDay = -1;
    for (let k = 0; k < after.length; k++) {
      const b = after[k];
      if (b.time >= endUtc) break;
      lastInDay = k;
      const hitStop = dir === 1 ? b.low <= stop : b.high >= stop;
      const hitTarget = dir === 1 ? b.high >= target : b.low <= target;
      if (hitStop) { mae = 1; exit = "stop"; resIdx = k; break; } // stop first when one candle touches both
      mfe = Math.max(mfe, favor(b)); mae = Math.max(mae, adverse(b));
      if (hitTarget) { mfe = rr; exit = "target"; resIdx = k; break; }
    }
    let finalR = null;
    if (exit === "open" && now >= endUtc && lastInDay >= 0) { exit = "day end"; resIdx = lastInDay; finalR = ((after[lastInDay].close - entry) * dir) / risk; }

    // A stop that was only a wick: past the stop, then the target inside the next 36 candles.
    let swept = false, depthPct = 0, minutesToTarget = null;
    if (exit === "stop") {
      let depth = 0;
      for (let j = resIdx; j < after.length && j <= resIdx + LOOK_AHEAD; j++) {
        const b = after[j];
        if (j > resIdx && (dir === 1 ? b.high >= target : b.low <= target)) { swept = true; minutesToTarget = Math.round((b.time - after[resIdx].time) / 60000); break; }
        depth = Math.max(depth, dir === 1 ? stop - b.low : b.high - stop);
      }
      depthPct = (depth / stop) * 100;
    }

    const atr = atrAt(bars, t0 - MS5); // the 14 candles that closed before the entry
    const stopDistancePct = (risk / entry) * 100, stopDistanceInAtr = atr ? risk / atr : null;
    const minutes = resIdx >= 0 ? Math.round((after[resIdx].time + MS5 - t0) / 60000) : Math.round((after[after.length - 1].time + MS5 - t0) / 60000); // until the deciding candle closed
    const nearMiss = exit === "stop" && mfe >= 1;
    const reachedFraction = exit === "target" ? 1 : Math.min(1, mfe / rr);

    const findings = [];
    if (nearMiss) findings.push(`Price went ${f1(mfe)}R in the trade's favor, then reversed to the stop. The target was ${f1(rr)}R away.`);
    if (swept) findings.push(depthPct < 0.005 ? `Price touched the stop, then reached the target ${minutesToTarget} minutes later.` : `Price broke the stop by ${depthPct.toFixed(2)} percent, then reached the target ${minutesToTarget} minutes later.`);
    if (stopDistanceInAtr !== null && stopDistanceInAtr < 1) findings.push(`The stop was ${f1(stopDistanceInAtr)} ATR wide, tighter than the normal 5 minute noise.`);
    if (findings.length < 3) {
      if (exit === "target") findings.push(`Price reached the target ${minutes} minutes after entry. The worst move against the trade on the way was ${f1(mae)}R.`);
      else if (exit === "stop" && !nearMiss && !swept && mfe < 0.05) findings.push(`Price never moved in the trade's favor. It reached the stop after ${minutes} minutes.`);
      else if (exit === "stop" && !nearMiss && !swept) findings.push(minutes <= 15 ? `Price reached the stop within ${minutes} minutes. It got ${Math.round(reachedFraction * 100)} percent of the way to the target first.` : `Price got ${Math.round(reachedFraction * 100)} percent of the way to the target before it reached the stop after ${minutes} minutes.`);
      else if (exit === "day end") findings.push(`Neither the stop nor the target was reached by the day end. Price ended ${f1(Math.abs(finalR))}R ${finalR >= 0 ? "in favor of" : "against"} the trade.`);
      else if (exit === "open") findings.push(`Still running after ${minutes} minutes. Best move so far ${f1(mfe)}R in the trade's favor, worst ${f1(mae)}R against.`);
    }

    return {
      enough: true, exit, rr, mfeR: mfe, maeR: mae, minutesToResolution: minutes, stopDistancePct, stopDistanceInAtr,
      stopWasSweptThenTargetReached: swept, stopBreakPct: swept ? depthPct : null, minutesToTargetAfterStop: minutesToTarget,
      nearMiss, reachedFraction, finalR, findings: findings.slice(0, 3),
    };
  }

  // Counts across many trades. items: [{ style, a }] where a is the result of analyzeTrade.
  function summarize(items) {
    const ok = items.filter((x) => x.a && x.a.enough);
    const one = (list) => {
      const n = list.length, avg = (f) => (n ? list.reduce((s, x) => s + f(x.a), 0) / n : 0);
      return {
        n, stops: list.filter((x) => x.a.exit === "stop").length,
        swept: list.filter((x) => x.a.stopWasSweptThenTargetReached).length,
        nearMiss: list.filter((x) => x.a.nearMiss).length,
        tightStops: list.filter((x) => x.a.stopDistanceInAtr !== null && x.a.stopDistanceInAtr < 1).length,
        avgMfeR: avg((a) => a.mfeR), avgMaeR: avg((a) => a.maeR),
      };
    };
    const styles = new Map();
    for (const x of ok) { const k = x.style || "unknown"; if (!styles.has(k)) styles.set(k, []); styles.get(k).push(x); }
    return { all: one(ok), byStyle: [...styles.entries()].sort((a, b) => b[1].length - a[1].length || a[0].localeCompare(b[0])).map(([style, list]) => ({ style, ...one(list) })) };
  }

  return { analyzeTrade, summarize, atrAt };
});
