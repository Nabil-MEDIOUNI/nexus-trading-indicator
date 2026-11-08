// The cut test of idea 1's 15m path (docs/ideas/idea-01/rules.md, 2026-11-08 01:50, step 4's leak check): every 15m path
// record of paths.jsonl rebuilt from 15m candles and 1m candles cut at its trigger's close, compared with the stored line,
// change of character close and sweep extreme. A difference is a leak.
//
// Run: node cockpit/research/ideas/idea-01/cut-paths.js learning
"use strict";
const fs = require("fs");
const { DatabaseSync } = require("node:sqlite");
const C = require("./common.js");
const A = require("./anatomy.js");

const DAY = 86400000, M15 = 15 * 60000;
const at = (bars, t) => { let lo = 0, hi = bars.length; while (lo < hi) { const m = (lo + hi) >> 1; if (bars[m].time < t) lo = m + 1; else hi = m; } return lo; };

function main() {
  const set = process.argv[2];
  if (set !== "learning") { console.error("usage: node cockpit/research/ideas/idea-01/cut-paths.js learning"); process.exit(2); }
  const dir = C.dataRoot(set), from = Date.parse(C.SETS[set].from + "T00:00:00Z"), to = Date.parse(C.SETS[set].to + "T00:00:00Z");
  const recs = fs.readFileSync(C.path.join(dir, "paths.jsonl"), "utf8").split("\n").filter(Boolean).map((l) => JSON.parse(l)).filter((r) => r.path === "15m");
  const db = new DatabaseSync(require("../../../tools/data-home.js").historyDb(), { readOnly: true });
  let n = 0; const diffs = [];
  try {
    for (const coin of C.COINS) {
      const mine = recs.filter((r) => r.coin === coin); if (!mine.length) continue;
      const b15 = db.prepare("SELECT t,o,h,l,c,v FROM agg WHERE pair=? AND tf='15m' AND t>=? AND t<? ORDER BY t").all(coin, from - 20 * DAY, to + DAY).map((r) => ({ time: r.t, open: r.o, high: r.h, low: r.l, close: r.c, volume: r.v }));
      const m1 = db.prepare("SELECT t,h,l FROM m1 WHERE pair=? AND t>=? AND t<? ORDER BY t").all(coin, from - 2 * DAY, to + 2 * DAY).map((r) => ({ time: r.t, high: r.h, low: r.l }));
      for (const r of mine) {
        n++;
        const cut = b15.slice(0, at(b15, r.closeAt - M15 + 1)); // only 15m candles closed by the trigger's close
        const ch = A.chochs15(cut).filter((x) => x.closeAt > r.touchAt && x.closeAt <= r.londonEnd && x.dir === r.side);
        const k = ch[0];
        const span = m1.slice(at(m1, r.touchAt), at(m1, r.closeAt));
        const ext = span.length ? (r.side === -1 ? Math.max(...span.map((b) => b.high)) : Math.min(...span.map((b) => b.low))) : null;
        if (!k || k.closeAt !== r.closeAt || k.line !== r.line || ext !== r.extreme) diffs.push({ coin, day: r.day, stored: { closeAt: r.closeAt, line: r.line, extreme: r.extreme }, cut: k ? { closeAt: k.closeAt, line: k.line, extreme: ext } : null });
      }
    }
  } finally { db.close(); }
  console.log(`idea 1 cut of the 15m path: ${n} records rebuilt, ${diffs.length} differences`);
  if (diffs.length) console.log(JSON.stringify(diffs.slice(0, 5), null, 1));
}

if (require.main === module) main();
