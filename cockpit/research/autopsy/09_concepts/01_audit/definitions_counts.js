// Item s0.11: two counts of the definitions audit that a picture cannot give, on the learning years (2022-04-25 to 2026-04-25).
//   1. The leg of N8 and G6. The words say "the swing leg that ran into the level". The code (02_common/touches.js) reads the live
//      5m swing leg at the last 5m close before the touch (engine/features.js swLegFrom and swLegTo). Counted on every touch of
//      the 15 coins: how often that leg runs toward the level (up into a high, down into a low).
//   2. The FVG of N6. The code takes any 5m gap of engine/fvg.js born between the touch candle and the signal. The chart draws a
//      gap only while fresh and at least 0.25 ATR tall (engine/drawn.js fvgShown). Counted on the N6 trades (P1, the next 1m
//      open) of BTC, ETH and SOL: how many of their gaps the 5m chart would not draw at the signal.
// Run (from the repo root, about a minute, reads the 15 touch tables and the 5m candles of three coins, read only):
//   node cockpit/research/autopsy/09_concepts/01_audit/definitions_counts.js
// Writes %LOCALAPPDATA%/nexus-cockpit/research/concepts/audit/definitions/counts.json.
"use strict";
const fs = require("fs");
const path = require("path");
const E = require("../02_common/events.js");
const TO = require("../02_common/touches.js");
const FVG = require("../../../../engine/fvg.js");

const MIN = 60000, M5 = 5 * MIN, DAY = 86400000;
const OUT = path.join(E.OUT_ROOT, "audit", "definitions");
const from = Date.parse("2022-04-25T00:00:00Z"), to = Date.parse("2026-04-25T00:00:00Z");

function main() {
  const out = { leg: { touches: 0, withLeg: 0, towardLevel: 0, perCoin: {} }, n6: {} };
  for (const coin of E.COINS) {
    const tab = TO.readTable("learning", coin);
    let n = 0, w = 0, t = 0;
    for (let r = 0; r < tab.n; r++) {
      n++;
      const a = tab.get(r, "g6aT"), b = tab.get(r, "g6bT");
      if (Number.isNaN(a) || Number.isNaN(b) || a === b) continue;
      w++;
      // g6a = end + 0.236 leg, g6b = end + 0.618 leg, so the leg's sign is the sign of b - a
      if (Math.sign(b - a) === tab.get(r, "side")) t++;
    }
    out.leg.touches += n; out.leg.withLeg += w; out.leg.towardLevel += t;
    out.leg.perCoin[coin] = { touches: n, withLeg: w, towardLevel: t, pct: +((100 * t) / w).toFixed(1) };
  }
  out.leg.pct = +((100 * out.leg.towardLevel) / out.leg.withLeg).toFixed(1);

  const { DatabaseSync } = require("node:sqlite");
  const F = require("../../../../tools/find-setups.js");
  const db = new DatabaseSync(F.HISTORY, { readOnly: true });
  try {
    for (const coin of ["BTC", "ETH", "SOL"]) {
      const tab = TO.readTable("learning", coin), b5 = F.load(db, coin, "5m", from - 20 * DAY, to + 2 * DAY);
      const gaps = FVG.fvgs(b5, M5).sort((a, b) => a.knownAt - b.knownAt), known = gaps.map((g) => g.knownAt);
      const upTo = (x) => { let lo = 0, hi = known.length; while (lo < hi) { const m = (lo + hi) >> 1; if (known[m] <= x) lo = m + 1; else hi = m; } return lo; };
      let trades = 0, found = 0, small = 0, touched = 0, either = 0;
      for (let r = 0; r < tab.n; r++) for (const side of ["cont", "rev"]) {
        if (tab.get(r, `${side}_N6_P1_f0_why`) !== 0) continue;
        trades++;
        const dir = tab.get(r, "side") * (side === "cont" ? 1 : -1), L = tab.get(r, "levelPrice"), tick = tab.get(r, "tick");
        const limit = L + tab.get(r, `limT_${side}_N6`) * tick, sig = TO.EPOCH + tab.get(r, `sig_${side}_N6`) * MIN;
        const tTouch = TO.EPOCH + tab.get(r, "tTouch") * MIN, after = tTouch - (tTouch % M5) + M5;
        // the gap touches.js took: the newest gap in the trade's direction known between the touch candle's close and the signal,
        // not closed through by then, its near edge the limit (within half a tick of the Float32 price)
        let z = null;
        for (let k = upTo(sig) - 1; k >= 0 && known[k] >= after; k--) {
          const g = gaps[k];
          if (g.dir === dir && (g.closedThroughAt == null || g.closedThroughAt > sig)) { if (Math.abs((dir === 1 ? g.hi : g.lo) - limit) <= tick / 2) z = g; break; }
        }
        if (!z) continue;
        found++;
        const isSmall = z.atr != null && z.hi - z.lo < 0.25 * z.atr, wasTouched = z.firstTouchAt != null && z.firstTouchAt <= sig;
        if (isSmall) small++;
        if (wasTouched) touched++;
        if (isSmall || wasTouched) either++;
      }
      out.n6[coin] = { trades, gapFound: found, under025Atr: small, notFresh: touched, notDrawn: either, pctNotDrawn: +((100 * either) / found).toFixed(1) };
    }
  } finally { db.close(); }
  fs.writeFileSync(path.join(OUT, "counts.json"), JSON.stringify(out, null, 1));
  console.log(JSON.stringify(out));
}

if (require.main === module) main();
