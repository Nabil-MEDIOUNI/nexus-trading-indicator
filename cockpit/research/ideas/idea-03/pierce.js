// The stop buffer reading of idea 3's phase 3 (docs/ideas/idea-03/rules.md, 2026-11-08 10:15): on the search years 2022
// to 2025, for every 5m change of character against the sweep whose limit at the line filled, how far the price went beyond the sweep extreme before it
// reached 1R the trade's way (from the line, the risk to the extreme), in units of the 15m average range (ATR 14 of the
// 15m candles closed before the trigger). Also the distance from the line to the extreme in the same unit.
//
// Run: node cockpit/research/ideas/idea-03/pierce.js
"use strict";
const fs = require("fs");
const path = require("path");
const { DatabaseSync } = require("node:sqlite");
const C = require("./common.js");

const MIN = 60000, M15 = 15 * MIN, DAY = 86400000;
const at = (bars, t) => { let lo = 0, hi = bars.length; while (lo < hi) { const m = (lo + hi) >> 1; if (bars[m].t < t) lo = m + 1; else hi = m; } return lo; };
function atr(b15, upto, n = 14) {
  const k = at(b15, upto - M15 + 1); // 15m candles closed by `upto`
  if (k < n + 1) return null;
  let s = 0;
  for (let i = k - n; i < k; i++) s += Math.max(b15[i].h - b15[i].l, Math.abs(b15[i].h - b15[i - 1].c), Math.abs(b15[i].l - b15[i - 1].c));
  return s / n;
}

function main() {
  const dir = C.dataRoot("learning"), from = Date.parse("2022-01-01"), to = Date.parse("2025-11-07");
  const recs = fs.readFileSync(path.join(dir, "paths.jsonl"), "utf8").split("\n").filter(Boolean).map((l) => JSON.parse(l)).filter((r) => r.path === "5m");
  const db = new DatabaseSync(require("../../../tools/data-home.js").historyDb(), { readOnly: true });
  const reach = [], never = [], dist = [];
  try {
    for (const coin of C.COINS) {
      const mine = recs.filter((r) => r.coin === coin); if (!mine.length) continue;
      const m1 = db.prepare("SELECT t,h,l FROM m1 WHERE pair=? AND t>=? AND t<? ORDER BY t").all(coin, from - 2 * DAY, to + 2 * DAY);
      const b15 = db.prepare("SELECT t,h,l,c FROM agg WHERE pair=? AND tf='15m' AND t>=? AND t<? ORDER BY t").all(coin, from - 5 * DAY, to + DAY);
      for (const r of mine) {
        const a = atr(b15, r.closeAt); if (!(a > 0)) continue;
        const risk = r.side * (r.line - r.extreme), oneR = r.line + r.side * risk;
        dist.push(risk / a);
        // the limit at the line fills on the first minute that trades through it, before London closes
        let k = at(m1, r.closeAt);
        while (k < m1.length && m1[k].t < r.londonEnd && !(r.side === 1 ? m1[k].l < r.line : m1[k].h > r.line)) k++;
        if (!(k < m1.length && m1[k].t < r.londonEnd)) continue;
        let worst = 0, got = false;
        for (let i = k; i < m1.length && m1[i].t < r.londonEnd + 3 * 3600000; i++) {
          const b = m1[i];
          if (r.side === 1 ? b.h >= oneR : b.l <= oneR) { got = true; break; }
          worst = Math.max(worst, r.side === 1 ? r.extreme - b.l : b.h - r.extreme);
        }
        (got ? reach : never).push(Math.max(0, worst) / a);
      }
    }
  } finally { db.close(); }
  const q = (arr, p) => { const s = arr.slice().sort((x, y) => x - y); return s[Math.floor(p * (s.length - 1))]; };
  const share = (arr, v) => (100 * arr.filter((x) => x <= v).length / arr.length).toFixed(1);
  console.log(`5m triggers 2022 to 2025 with a 15m ATR: ${reach.length + never.length}. Filled and reached 1R (by London's close + 3h): ${reach.length}, never: ${never.length}.`);
  console.log(`line to extreme in 15m ATR: median ${q(dist, 0.5).toFixed(2)}, 25th ${q(dist, 0.25).toFixed(2)}, 75th ${q(dist, 0.75).toFixed(2)}`);
  for (const v of [0, 0.1, 0.25, 0.5, 0.75, 1, 1.5]) console.log(`pierce past the extreme at most ${v} ATR before 1R: ${share(reach, v)} percent of the trades that reached 1R`);
}

if (require.main === module) main();
