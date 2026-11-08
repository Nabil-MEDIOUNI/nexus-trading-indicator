// Phase 8 round 7 (docs/ideas/idea-01/rules.md, 2026-11-08 16:34): the reclaim. For every touch, the first 5m candle from
// the touch that closes back inside the Asia range, inside London. The trade is a market at its close, the reversal's way,
// its stop at or past the sweep's extreme so far, its targets fixed R or the levels a reversal day reaches (the Asia
// range's middle, the London open, the other Asia side). The facts are the ones rules.md fixed, known at the candle's close.
//
// Run: node cockpit/research/ideas/idea-01/reclaim.js <unseen|learning|sealed>
//   Writes <data home>/idea-01/<set>/reclaim-paths.jsonl (path records for search.js grid m5) and reclaimfacts.jsonl
"use strict";
const fs = require("fs");
const path = require("path");
const { DatabaseSync } = require("node:sqlite");
const ST = require("../../../engine/nexus-overlay.js").SETTINGS;
const H = require("./htffib.js");
const C = require("./common.js");

const MIN = 60000, M5 = 5 * MIN, M15 = 15 * MIN, H4 = 4 * 60 * MIN, DAY = 24 * 60 * MIN;
const lines = (f) => (fs.existsSync(f) ? fs.readFileSync(f, "utf8").split("\n").filter(Boolean).map((l) => JSON.parse(l)) : []);
const at = (bars, t) => { let lo = 0, hi = bars.length; while (lo < hi) { const m = (lo + hi) >> 1; if (bars[m].time < t) lo = m + 1; else hi = m; } return lo; };
const median = (a) => { const v = a.slice().sort((x, y) => x - y); return v.length ? v[Math.floor(v.length / 2)] : null; };
function atr(bars, i, n) { if (i < n + 1) return null; let s = 0; for (let k = i - n + 1; k <= i; k++) s += Math.max(bars[k].high - bars[k].low, Math.abs(bars[k].high - bars[k - 1].close), Math.abs(bars[k].low - bars[k - 1].close)); return s / n; }

// the reclaim of one touch: the first 5m candle from the touch closing back inside, with the sweep extreme so far
function reclaimOf(c, b5) {
  const high = c.side === "high", side = high ? -1 : 1, i0 = at(b5, c.touchAt - M5 + 1);
  let ext = null, iExt = i0;
  for (let i = i0; i < b5.length && b5[i].time + M5 <= c.londonEnd; i++) {
    const b = b5[i];
    if (ext === null || (high ? b.high > ext : b.low < ext)) { ext = high ? b.high : b.low; iExt = i; }
    if (high ? b.close < c.level : b.close > c.level) return { side, i, closeAt: b.time + M5, close: b.close, extreme: ext, iExt };
  }
  return null;
}

function main() {
  const set = process.argv[2];
  if (!["unseen", "learning", "sealed"].includes(set)) { console.error("usage: node cockpit/research/ideas/idea-01/reclaim.js <unseen|learning|sealed>"); process.exit(2); }
  const dir = C.dataRoot(set), t0 = Date.now(), from = Date.parse(C.SETS[set].from + "T00:00:00Z"), to = Date.parse(C.SETS[set].to + "T00:00:00Z");
  const disc = new Map(lines(path.join(dir, "discover.jsonl")).map((d) => [`${d.coin}|${d.day}`, d]));
  const btc = new Map(lines(path.join(dir, "cases-BTC.jsonl")).map((c) => [c.day, c]));
  const db = new DatabaseSync(require("../../../tools/data-home.js").historyDb(), { readOnly: true });
  const recs = [], facts = [];
  try {
    for (const coin of C.COINS) {
      const cf = path.join(dir, `cases-${coin}.jsonl`);
      if (!fs.existsSync(cf)) continue;
      const q = (tf, back) => db.prepare("SELECT t,o,h,l,c,v FROM agg WHERE pair=? AND tf=? AND t>=? AND t<? ORDER BY t").all(coin, tf, from - back * DAY, to + 2 * DAY).map((r) => ({ time: r.t, open: r.o, high: r.h, low: r.l, close: r.c, volume: r.v }));
      const b5 = q("5m", 10), b15 = q("15m", 20), piv4 = H.internalPivots(q("4h", 400), H4, ST.cbLength);
      for (const c of lines(cf)) {
        if (c.touchAt < from || c.touchAt >= to) continue;
        const d = disc.get(`${coin}|${c.day}`), r = reclaimOf(c, b5);
        if (!d || !r || !(d.units && d.units.asiaRange > 0)) continue;
        const range = d.units.asiaRange, side = r.side, i15 = at(b15, c.touchAt - M15 + 1), a15 = atr(b15, i15 - 1, 14);
        const levels = [{ kind: "Asia mid", price: c.level + side * 0.5 * range }, { kind: "Asia other", price: c.level + side * range }];
        if (c.london && c.london.london_open != null) levels.push({ kind: "London open", price: c.london.london_open });
        recs.push({ coin, day: c.day, year: c.day.slice(0, 4), side, touchAt: c.touchAt, londonStart: c.londonStart, londonEnd: c.londonEnd, levels, path: "5m reclaim", closeAt: r.closeAt, line: r.close, extreme: r.extreme, minutes: Math.round((r.closeAt - c.touchAt) / MIN) });
        // the facts rules.md fixed, at the reclaim candle's close
        const f = {};
        if (a15 > 0) { const x = Math.abs(r.extreme - c.level) / a15; f["sweep depth"] = x < 0.25 ? "under 0.25 ATR" : x < 0.5 ? "0.25 to 0.5 ATR" : x < 1 ? "0.5 to 1 ATR" : "1 ATR or more"; }
        const pd = c.side === "high" ? c.dayBefore && c.dayBefore.pd_high : c.dayBefore && c.dayBefore.pd_low;
        if (pd && pd.price != null && pd.taken === false) f["took the previous day level too"] = (c.side === "high" ? r.extreme > pd.price : r.extreme < pd.price) ? "yes" : "no";
        const bc = btc.get(c.day);
        f["BTC at its same Asia level"] = coin === "BTC" ? "BTC itself" : bc && bc.side === c.side && bc.touchAt <= r.closeAt ? "yes" : "no";
        const s = b5[r.iExt], med = median(b5.slice(Math.max(0, r.iExt - 20), r.iExt).map((b) => b.volume)), a5 = atr(b5, r.iExt - 1, 14);
        if (med > 0 && a5 > 0) f["stopping volume"] = s.volume >= 2 * med && s.high - s.low >= 1.5 * a5 ? "yes" : "no";
        const leg = H.internalLegAt(piv4, r.closeAt);
        if (leg) { const x = H.depthOf(leg.from, leg.to, side, r.extreme); f["4h internal"] = `${leg.up === (side === 1) ? "with" : "against"} ${H.bucketOf(x)}`; }
        f["minutes from the touch"] = r.closeAt - c.touchAt <= M5 ? "the first 5m candle" : r.closeAt - c.touchAt <= 15 * MIN ? "within 15 minutes" : "later";
        facts.push({ coin, day: c.day, path: "5m reclaim", f });
      }
      console.log(`${set} ${coin}: ${recs.length} reclaims so far, ${Math.round((Date.now() - t0) / 1000)}s`);
    }
  } finally { db.close(); }
  fs.writeFileSync(path.join(dir, "reclaim-paths.jsonl"), recs.map((x) => JSON.stringify(x)).join("\n") + "\n");
  fs.writeFileSync(path.join(dir, "reclaimfacts.jsonl"), facts.map((x) => JSON.stringify(x)).join("\n") + "\n");
  console.log(`${set}: ${recs.length} reclaims in ${Math.round((Date.now() - t0) / 1000)}s`);
}

module.exports = { reclaimOf };
if (require.main === module) main();
