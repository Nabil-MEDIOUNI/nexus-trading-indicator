// The order blocks at every touch of phase 5's discovery (docs/ideas/idea-01/prompt.md section 10, the trader's word of 2026-11-08):
// the engine's order blocks (engine/order-blocks.js: the run of up to 4 opposite candles before a strong candle closing
// past it, valid until a candle closes through its far edge, origin or continuation by its link to a change of
// character) on 15m, 1H and 4H, read at the touch on candles closed before it. For each timeframe: the touch inside a
// valid block (its side against the push), the nearest valid block ahead (the push's way) and behind, their distance in
// 15m ATR and their link. Added to discover.jsonl as the field "ob".
//
// Run: node cockpit/research/ideas/idea-01/obfacts.js
"use strict";
const fs = require("fs");
const path = require("path");
const { DatabaseSync } = require("node:sqlite");
const M = require("../../../engine/market.js");
const ST = require("../../../engine/nexus-overlay.js").SETTINGS;
const OB = require("../../../engine/order-blocks.js");
const C = require("./common.js");

const MIN = 60000, DAY = 86400000, TFS = { "15m": 15 * MIN, "1h": 60 * MIN, "4h": 240 * MIN }, SETS = ["unseen", "learning", "sealed"];
const r2 = (x) => (Number.isFinite(x) ? Math.round(x * 100) / 100 : null);

function zonesOf(bars, tfMs) {
  const zs = OB.annotate(OB.findOrderBlocks(bars, tfMs), bars, tfMs);
  const it = M.internalStructureSeries(bars, ST.cbLength), ev = [];
  for (let i = 0; i < bars.length; i++) if (it[i] && it[i].event && it[i].isChoch) ev.push({ time: bars[i].time + tfMs, dir: it[i].dir });
  return OB.attachChoch(zs, bars, tfMs, ev);
}

function main() {
  for (const set of SETS) {
    const dir = C.dataRoot(set), file = path.join(dir, "discover.jsonl");
    if (!fs.existsSync(file)) continue;
    const rows = fs.readFileSync(file, "utf8").split("\n").filter(Boolean).map((l) => JSON.parse(l));
    const from = Date.parse(C.SETS[set].from), to = Date.parse(C.SETS[set].to);
    const db = new DatabaseSync(require("../../../tools/data-home.js").historyDb(), { readOnly: true });
    try {
      for (const coin of C.COINS) {
        const mine = rows.filter((x) => x.coin === coin); if (!mine.length) continue;
        const levels = new Map(fs.readFileSync(path.join(dir, `cases-${coin}.jsonl`), "utf8").split("\n").filter(Boolean).map((l) => JSON.parse(l)).map((c) => [c.day, c.level]));
        const zones = {};
        for (const [tf, ms] of Object.entries(TFS)) {
          const bars = db.prepare("SELECT t,o,h,l,c FROM agg WHERE pair=? AND tf=? AND t>=? AND t<? ORDER BY t").all(coin, tf, from - 60 * DAY, to + 2 * DAY).map((r) => ({ time: r.t, open: r.o, high: r.h, low: r.l, close: r.c }));
          zones[tf] = zonesOf(bars, ms);
        }
        for (const x of mine) {
          const T = x.touchAt, push = x.push, a = x.units.atr15, level = levels.get(x.day);
          x.ob = {};
          for (const tf of Object.keys(TFS)) {
            const live = zones[tf].filter((z) => OB.validAt(z, T));
            const lv = level;
            if (lv == null) { x.ob[tf] = null; continue; }
            const side = (z) => (z.dir === push ? "with" : "against"); // a bullish block on an up push is with it
            const inside = live.filter((z) => z.lo <= lv && lv <= z.hi);
            const ahead = live.filter((z) => push * ((push === 1 ? z.lo : z.hi) - lv) > 0).map((z) => ({ z, d: push * ((push === 1 ? z.lo : z.hi) - lv) })).sort((p, q) => p.d - q.d)[0];
            const behind = live.filter((z) => push * (lv - (push === 1 ? z.hi : z.lo)) > 0).map((z) => ({ z, d: push * (lv - (push === 1 ? z.hi : z.lo)) })).sort((p, q) => p.d - q.d)[0];
            x.ob[tf] = {
              inside: inside.length ? side(inside[0]) : null,
              aheadAtr: ahead ? r2(ahead.d / a) : null, aheadSide: ahead ? side(ahead.z) : null, aheadLink: ahead ? ahead.z.chochType : null,
              behindAtr: behind ? r2(behind.d / a) : null, behindSide: behind ? side(behind.z) : null, behindLink: behind ? behind.z.chochType : null,
            };
          }
        }
      }
    } finally { db.close(); }
    fs.writeFileSync(file + ".tmp", rows.map((x) => JSON.stringify(x)).join("\n") + "\n");
    fs.renameSync(file + ".tmp", file);
    console.log(`${set}: order blocks added to ${rows.length} touches`);
  }
}

if (require.main === module) main();
