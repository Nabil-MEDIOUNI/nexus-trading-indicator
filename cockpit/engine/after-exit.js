// What price did around a trade, for the journal and the self-improving review. Observations only, never a verdict on the rules.
// Pure, no network. The exit itself always comes from trade-state.js, so this file can never disagree with the table.
//
//   analyzeTrade  from the entry to the exit: best and worst move, stop width in ATR, a near miss, a stop that was only a wick
//   followUp      after the exit, until a verdict or the follow window ends (12 hours after a stop, 3 hours after a take
//                 profit: a stop needs the longer look to learn why the setup failed). Then the trade's chart is frozen for good:
//                   after a stop:   price reaches the old target        -> "stop-too-tight"
//                                   price runs 1R further against       -> "stop-was-right"
//                   after a target: price runs 1R past the target       -> "target-too-close"
//                                   price comes back to the entry       -> "target-was-right"
//                   nothing decisive in the window                       -> "no-clear-follow-up"
//                 When one candle reaches both, the one against the trade counts first (the order inside a candle is unknown).
//   chartRange    the candles a trade's chart needs on a timeframe: some context before the entry, up to the frozen end.
//                 A trade opened a year later draws the same few hundred candles, never a year of them.
(function (root, factory) {
  if (typeof module === "object" && module.exports) module.exports = factory(require("./trade-state.js"));
  else root.NexusAfterExit = factory(root.NexusTradeState);
})(typeof self !== "undefined" ? self : this, function (State) {
  const MS5 = 300000, HOUR = 3600000, DAY = 86400000, ATR_BARS = 14;
  const FOLLOW = { stop: 12 * HOUR, target: 3 * HOUR };
  const FOLLOW_MS = FOLLOW.stop; // the longest window
  const followMsOf = (exit) => FOLLOW[exit] || FOLLOW_MS;
  // Context shown before the entry, per chart timeframe: enough to see the previous killzone and the swings that set the stop.
  const CONTEXT_MS = { "1m": 3 * HOUR, "5m": 12 * HOUR, "15m": 2 * DAY, "1h": 7 * DAY, "4h": 30 * DAY, "1d": 180 * DAY };
  const TF_MS = { "1m": 60000, "5m": MS5, "15m": 3 * MS5, "1h": HOUR, "4h": 4 * HOUR, "1d": DAY };

  // Average true range of the 14 candles up to and including the candle at or before t.
  function atrAt(bars, t) {
    let i = -1;
    for (let k = 0; k < bars.length; k++) { if (bars[k].time <= t) i = k; else break; }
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
  const sorted = (bars) => (bars || []).slice().sort((a, b) => a.time - b.time);

  // trade: { dir, entry, stop, target, entryAt } (entryAt is the CLOSE of the confirmation candle).
  // bars: 5m candles, the forming one may be included. now: the moment of the look.
  function analyzeTrade(trade, bars, now) {
    const { dir, entry, stop, target } = trade, t0 = State.entryAtOf(trade), risk = Math.abs(entry - stop);
    if (![entry, stop, target, t0].every(Number.isFinite) || !(risk > 0) || !Array.isArray(bars) || !bars.length) return notEnough("Not enough candles");
    const all = sorted(bars);
    if (all[0].time > t0) return notEnough("Not enough candles"); // the candles must reach back to the entry, or the result would be a guess
    const res = State.resolveTrade(trade, all, now);
    const endTime = res ? res.resolvedTime : now;
    const during = all.filter((b) => b.time >= t0 && b.time <= endTime && b.time <= now);
    if (!during.length) return notEnough("No candle after the entry yet");

    const rr = Math.abs(target - entry) / risk;
    const favor = (b) => (dir === 1 ? b.high - entry : entry - b.low) / risk;
    const adverse = (b) => (dir === 1 ? entry - b.low : b.high - entry) / risk;
    let mfe = 0, mae = 0;
    for (const b of during) {
      const last = res && b.time === res.resolvedTime;
      if (last && res.exit === "stop") { mae = 1; break; } // the deciding candle: only the level it reached is certain
      if (last && res.exit === "target") { mfe = rr; mae = Math.max(mae, Math.min(1, adverse(b))); break; }
      mfe = Math.max(mfe, favor(b)); mae = Math.max(mae, adverse(b));
    }
    const exit = res ? res.exit : "open";
    const atr = atrAt(all, t0 - MS5); // the 14 candles that closed before the entry
    const stopDistancePct = (risk / entry) * 100, stopDistanceInAtr = atr ? risk / atr : null;
    const minutes = Math.round(((res ? res.resolvedTime + MS5 : Math.min(now, during[during.length - 1].time + MS5)) - t0) / 60000);
    const nearMiss = exit === "stop" && mfe >= 1;
    const reachedFraction = exit === "target" ? 1 : Math.min(1, mfe / rr);

    const findings = [];
    if (nearMiss) findings.push(`Price went ${f1(mfe)}R in the trade's favor, then reversed to the stop. The target was ${f1(rr)}R away.`);
    if (stopDistanceInAtr !== null && stopDistanceInAtr < 1) findings.push(`The stop was ${f1(stopDistanceInAtr)} ATR wide, tighter than the normal 5 minute noise.`);
    if (exit === "target") findings.push(`Price reached the target ${minutes} minutes after entry. The worst move against the trade on the way was ${f1(mae)}R.`);
    else if (exit === "stop" && !nearMiss && mfe < 0.05) findings.push(`Price never moved in the trade's favor. It reached the stop after ${minutes} minutes.`);
    else if (exit === "stop" && !nearMiss) findings.push(`Price got ${Math.round(reachedFraction * 100)} percent of the way to the target before it reached the stop after ${minutes} minutes.`);
    else if (exit === "open") findings.push(`Running for ${minutes} minutes. Best move so far ${f1(mfe)}R in the trade's favor, worst ${f1(mae)}R against.`);

    return {
      enough: true, exit, exitTime: res ? res.resolvedTime : null, exitPrice: res ? res.exitPrice : null, rr, mfeR: mfe, maeR: mae,
      minutesToResolution: minutes, stopDistancePct, stopDistanceInAtr, nearMiss, reachedFraction, findings: findings.slice(0, 3),
    };
  }

  const VERDICT_TEXT = {
    "stop-too-tight": (m) => `After the stop, price reached the original take profit ${m} later.`,
    "stop-was-right": (m) => `After the stop, price ran another 1R against the trade within ${m}.`,
    "target-too-close": (m) => `After the take profit, price ran another 1R in the trade direction within ${m}.`,
    "target-was-right": (m) => `After the take profit, price came back to the entry within ${m}.`,
    // neither of the two: after a take profit price did not come back to the entry and did not run 1R further, so the target
    // was placed well enough; after a stop price did not reach the old target and did not run 1R further against the trade
    "no-clear-follow-up": (m, kind) => (kind === "target" ? `In the ${m} after the take profit, price neither came back to the entry nor ran another 1R.` : `In the ${m} after the stop, price neither reached the original take profit nor ran another 1R against the trade.`),
  };
  const duration = (ms) => { const m = Math.max(0, Math.round(ms / 60000)); return m < 60 ? `${m} minutes` : `${Math.floor(m / 60)}h ${String(m % 60).padStart(2, "0")}m`; };

  // After the exit. exit: { exit: 'stop'|'target', resolvedTime } from resolveTrade. bars: 5m candles.
  // Returns { verdict, verdictAt, endAt, text, maxFavorR, maxAgainstR } once decided (endAt is where the chart freezes),
  // or { verdict: "watching", endAt: null } while the window is not over and nothing decisive happened yet.
  function followUp(trade, exit, bars, now) {
    if (!exit || (exit.exit !== "stop" && exit.exit !== "target") || !Number.isFinite(exit.resolvedTime)) return null;
    const { dir, entry, stop, target } = trade, risk = Math.abs(entry - stop);
    const from = exit.resolvedTime + MS5, until = exit.resolvedTime + followMsOf(exit.exit); // the deciding candle's own range is not used, its order is unknown
    const best = (b) => (dir === 1 ? b.high : b.low), worst = (b) => (dir === 1 ? b.low : b.high);
    const reachedFor = (b, p) => (best(b) - p) * dir >= 0, reachedAgainst = (b, p) => (worst(b) - p) * dir <= 0;
    let maxFavor = -Infinity, maxAgainst = -Infinity, verdict = null, at = null;
    for (const b of sorted(bars)) {
      if (b.time < from || b.time > now) continue;
      if (b.time >= until) break;
      maxFavor = Math.max(maxFavor, ((best(b) - entry) * dir) / risk); maxAgainst = Math.max(maxAgainst, ((entry - worst(b)) * dir) / risk);
      if (exit.exit === "stop") {
        if (reachedAgainst(b, stop - dir * risk)) { verdict = "stop-was-right"; at = b.time; break; }
        if (reachedFor(b, target)) { verdict = "stop-too-tight"; at = b.time; break; }
      } else {
        if (reachedAgainst(b, entry)) { verdict = "target-was-right"; at = b.time; break; }
        if (reachedFor(b, target + dir * risk)) { verdict = "target-too-close"; at = b.time; break; }
      }
    }
    const stats = { maxFavorR: Number.isFinite(maxFavor) ? maxFavor : null, maxAgainstR: Number.isFinite(maxAgainst) ? maxAgainst : null };
    if (verdict) return Object.assign({ verdict, verdictAt: at, endAt: at + MS5, text: VERDICT_TEXT[verdict](duration(at - exit.resolvedTime)) }, stats);
    if (now >= until) return Object.assign({ verdict: "no-clear-follow-up", verdictAt: until, endAt: until, text: VERDICT_TEXT["no-clear-follow-up"](duration(followMsOf(exit.exit)), exit.exit) }, stats);
    return Object.assign({ verdict: "watching", verdictAt: null, endAt: null, text: `The trade is closed. Checking what price does after the exit, for up to ${duration(followMsOf(exit.exit))}.` }, stats);
  }

  // The time range a trade's chart needs on a timeframe. entryAt: the entry moment. endAt: where the chart stops
  // (the follow-up end for a closed trade, null while it runs or is still being followed, meaning "now").
  function chartRange(tf, entryAt, endAt, now) {
    const ms = TF_MS[tf] || MS5, end = Number.isFinite(endAt) ? endAt : now;
    return { from: Math.floor((entryAt - (CONTEXT_MS[tf] || CONTEXT_MS["5m"])) / ms) * ms, to: Math.max(end, entryAt) };
  }

  // Counts across many trades. items: [{ style, a, f }] where a is analyzeTrade and f (optional) is followUp.
  function summarize(items) {
    const ok = items.filter((x) => x.a && x.a.enough);
    const one = (list) => {
      const n = list.length, avg = (fn) => (n ? list.reduce((s, x) => s + fn(x.a), 0) / n : 0);
      const verdicts = {};
      for (const x of list) if (x.f && x.f.verdict && x.f.verdict !== "watching") verdicts[x.f.verdict] = (verdicts[x.f.verdict] || 0) + 1;
      return {
        n, stops: list.filter((x) => x.a.exit === "stop").length, targets: list.filter((x) => x.a.exit === "target").length,
        nearMiss: list.filter((x) => x.a.nearMiss).length,
        tightStops: list.filter((x) => x.a.stopDistanceInAtr !== null && x.a.stopDistanceInAtr < 1).length,
        avgMfeR: avg((a) => a.mfeR), avgMaeR: avg((a) => a.maeR), verdicts,
      };
    };
    const styles = new Map();
    for (const x of ok) { const k = x.style || "unknown"; if (!styles.has(k)) styles.set(k, []); styles.get(k).push(x); }
    return { all: one(ok), byStyle: [...styles.entries()].sort((a, b) => b[1].length - a[1].length || a[0].localeCompare(b[0])).map(([style, list]) => ({ style, ...one(list) })) };
  }

  // The short name of a verdict for lists and the chart. "no-clear-follow-up" reads by the exit: Target was fine, Stop was fine.
  const LABEL = { "stop-too-tight": "Stop too tight", "stop-was-right": "Stop was right", "target-too-close": "Target too close", "target-was-right": "Target was right", watching: "Checking", "no-data": "No candles" };
  const labelOf = (verdict, exitKind) => (verdict === "no-clear-follow-up" ? (exitKind === "target" ? "Target was fine" : "Stop was fine") : LABEL[verdict] || verdict);

  return { analyzeTrade, followUp, chartRange, summarize, atrAt, FOLLOW_MS, FOLLOW, followMsOf, CONTEXT_MS, VERDICT_TEXT, labelOf };
});
