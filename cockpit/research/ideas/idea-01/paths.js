// The trade paths of idea 1 for the strict player (docs/ideas/idea-01/rules.md, 2026-11-08 01:50, step 4): one line per
// event and path, the 5m path from the case line's trigger and the 15m path from the engine's 15m changes of character
// (read as anatomy.js reads them), with the line, the sweep extreme, the minutes from the touch, London's window and the
// map's levels that can be a target (alive, a target kind, no EMA). Python's strict.py plays them.
//
// Run: node cockpit/research/ideas/idea-01/paths.js learning
//   Writes <data home>/idea-01/<set>/paths.jsonl.
"use strict";
const fs = require("fs");
const { DatabaseSync } = require("node:sqlite");
const C = require("./common.js");
const A = require("./anatomy.js");

const MIN = 60000, DAY = 86400000;
const at = (bars, t) => { let lo = 0, hi = bars.length; while (lo < hi) { const m = (lo + hi) >> 1; if (bars[m].time < t) lo = m + 1; else hi = m; } return lo; };

function main() {
  const set = process.argv[2];
  if (set !== "learning" && set !== "sealed" && set !== "unseen" && set !== "old") { console.error("usage: node cockpit/research/ideas/idea-01/paths.js <learning|sealed>"); process.exit(2); } // sealed: step 7 only
  const dir = C.dataRoot(set), from = Date.parse(C.SETS[set].from + "T00:00:00Z"), to = Date.parse(C.SETS[set].to + "T00:00:00Z");
  const db = new DatabaseSync(require("../../../tools/data-home.js").historyDb(), { readOnly: true });
  const out = [];
  try {
    for (const coin of C.COINS) {
      const file = C.path.join(dir, `cases-${coin}.jsonl`);
      if (!fs.existsSync(file)) continue;
      const cases = fs.readFileSync(file, "utf8").split("\n").filter(Boolean).map((l) => JSON.parse(l)).filter((c) => c.touchAt >= from && c.touchAt < to);
      const m1 = db.prepare("SELECT t,h,l FROM m1 WHERE pair=? AND t>=? AND t<? ORDER BY t").all(coin, from - 2 * DAY, to + 2 * DAY).map((r) => ({ time: r.t, high: r.h, low: r.l }));
      const b15 = db.prepare("SELECT t,o,h,l,c,v FROM agg WHERE pair=? AND tf='15m' AND t>=? AND t<? ORDER BY t").all(coin, from - 20 * DAY, to + DAY).map((r) => ({ time: r.t, open: r.o, high: r.h, low: r.l, close: r.c, volume: r.v }));
      const ch15 = A.chochs15(b15);
      for (const c of cases) {
        const side = c.side === "high" ? -1 : 1, T = c.touchAt;
        const levels = (c.map.levels || []).filter((l) => l.alive && l.target && A.KIND(l.kind)).map((l) => ({ kind: l.kind, price: l.price }));
        const base = { coin, day: c.day, year: c.day.slice(0, 4), group: A.groupOf(coin), side, touchAt: T, londonStart: c.londonStart, londonEnd: c.londonEnd, levels };
        if (!c.trigger.noTrigger) out.push({ ...base, path: "5m", closeAt: c.trigger.choch_at, line: c.trigger.choch_line, extreme: c.map.stop, minutes: Math.round((c.trigger.choch_at - T) / MIN) });
        const k = ch15.find((x) => x.closeAt > T && x.closeAt <= c.londonEnd && x.dir === side);
        if (k) {
          const span = m1.slice(at(m1, T), at(m1, k.closeAt));
          if (span.length) out.push({ ...base, path: "15m", closeAt: k.closeAt, line: k.line, extreme: side === -1 ? Math.max(...span.map((b) => b.high)) : Math.min(...span.map((b) => b.low)), minutes: Math.round((k.closeAt - T) / MIN) });
        }
      }
      console.log(`${coin}: ${out.length} paths so far`);
    }
  } finally { db.close(); }
  fs.writeFileSync(C.path.join(dir, "paths.jsonl"), out.map((x) => JSON.stringify(x)).join("\n") + "\n");
  console.log(`idea 1 paths: ${out.length} lines, ${out.filter((x) => x.path === "5m").length} on the 5m path`);
}

if (require.main === module) main();
