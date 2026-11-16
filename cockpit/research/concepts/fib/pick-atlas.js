// The atlas of the fib study (docs/concepts/fibonacci/rules.md 12:28, step 2): 60 legs of years 1 to 3, 15 on each of the 1H,
// 4H, daily and weekly, across markets, internal CHoCHs, drawn by a fixed seed: in each timeframe 8 whose limit at the 0.5
// (E1, the stop beyond the 1) reached -0.236 and 7 whose did not. The trades file gives the reader no outcome, the key does.
// Run: node pick-atlas.js <legs.json> <key.json>
"use strict";
const fs = require("fs");
const path = require("path");
const M = require("../../../engine/market.js");
const H = require("../../../tools/data-home.js");

const DIR = H.dataHome("concepts", "fib");
const draw = (t) => { let h = 2166136261; for (const ch of t) { h ^= ch.charCodeAt(0); h = Math.imul(h, 16777619); } return (h >>> 0) / 4294967296; };
const iso = (t) => new Date(t).toISOString().slice(0, 16).replace("T", " ") + " UTC";
const pool = {};
for (const m of M.WATCHLIST) {
  const f = path.join(DIR, `${m}.jsonl`); if (!fs.existsSync(f)) continue;
  for (const l of fs.readFileSync(f, "utf8").split("\n")) {
    if (!l) continue;
    const x = JSON.parse(l);
    if (x.kind !== "internal" || x.year > 3 || x.q1 !== "filled" || !x.E1 || typeof x.E1.t236 !== "object") continue;
    const ex = x.E1.t236.exit; if (ex !== "target" && ex !== "stop") continue;
    (pool[`${x.tf}|${ex}`] = pool[`${x.tf}|${ex}`] || []).push(x);
  }
}
const pick = (xs, n, tag) => (xs || []).map((x) => [draw(`atlas|${tag}|${x.coin}|${x.at}`), x]).sort((a, b) => a[0] - b[0]);
const chosen = [];
for (const tf of ["1h", "4h", "1d", "1w"]) for (const [ex, n] of [["target", 8], ["stop", 7]]) {
  // at most 2 legs of one market in a cell, so the atlas spans markets
  const per = {}, got = [];
  for (const [, x] of pick(pool[`${tf}|${ex}`], n, `${tf}|${ex}`)) { if ((per[x.coin] || 0) >= 2) continue; per[x.coin] = (per[x.coin] || 0) + 1; got.push(x); if (got.length === n) break; }
  chosen.push(...got);
}
const order = chosen.map((x) => [draw(`atlas-order|${x.coin}|${x.tf}|${x.at}`), x]).sort((a, b) => a[0] - b[0]).map((a) => a[1]);
const legs = [], key = [];
order.forEach((x, i) => {
  const id = `A${String(i + 1).padStart(2, "0")}`, lv = (cf) => x.end + cf * (x.origin - x.end);
  legs.push({ id, market: x.coin, timeframe: x.tf, direction: x.dir > 0 ? "bullish CHoCH (the trade is a long from the 0.5)" : "bearish CHoCH (the trade is a short from the 0.5)", chochCloses: iso(x.at), chochCloseMs: x.at, fib1: x.origin, fib1Time: iso(x.originTime), fib0AtChoch: x.end, half: (x.origin + x.end) / 2, reached05At: iso(x.fillAt), reached05Ms: x.fillAt, minus0236: lv(-0.236), minus0618: lv(-0.618) });
  key.push({ id, coin: x.coin, tf: x.tf, won: x.E1.t236.exit === "target", rr: x.E1.t236.rr, liq: x.liq, disp: x.disp, swingToo: x.swingToo, fvgAtHalf: x.fvgAtHalf, ctx: x.ctx });
});
fs.writeFileSync(process.argv[2], JSON.stringify(legs, null, 1));
fs.writeFileSync(process.argv[3], JSON.stringify(key, null, 1));
console.log(`legs ${legs.length}, markets ${new Set(legs.map((l) => l.market)).size}, pools ` + Object.entries(pool).map(([k, v]) => `${k} ${v.length}`).join(", "));
