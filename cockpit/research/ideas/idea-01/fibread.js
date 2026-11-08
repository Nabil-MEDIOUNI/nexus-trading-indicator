// Phase 8 rounds 6a and 6b (docs/ideas/idea-01/rules.md, 2026-11-08 16:15 and 16:31): understanding first, no setup and no
// choice. --seq reads the sequence facts (seqfacts.jsonl, each fact and value) in place of the fib legs. For the
// 5m reversal moment (its sweep extreme) and the first 5m close beyond (its far side), where the extreme sits in each leg
// (the 5m and 15m swing, the 1H and 4H internal, the trader's fib) against what the day did after the touch (discover.jsonl's
// "happened", read here only as the outcome) and the plain trade of the moment (round 1's grid: a market at the moment's close,
// the stop 0.25 ATR past the extreme or 0.5 ATR past the far side, 1.5R). Year by year against all touches of the year.
//
// Run: node cockpit/research/ideas/idea-01/fibread.js
//   node cockpit/research/ideas/idea-01/fibread.js --seq
//   Writes docs/ideas/idea-01/fibread.md (seqread.md with --seq)
"use strict";
const fs = require("fs");
const path = require("path");
const C = require("./common.js");

const SETS = ["unseen", "learning", "sealed"], YEARS = ["2019", "2020", "2021", "2022", "2023", "2024", "2025", "2026"];
const SEQ = process.argv.includes("--seq");
const LEGS = SEQ ? ["stopping volume at the sweep", "absorption at the sweep", "trigger volume above the sweep's", "displacement", "sweep depth", "5m close back inside within 3 candles", "15m touch candle closed beyond", "took the previous day level too", "BTC took its same Asia level", "sweep beyond the New York midnight open", "1h RSI regime", "4h RSI regime", "sweep in a 1h gap of the trade's way", "sweep in a 4h gap of the trade's way"] : ["5m swing", "15m swing", "1h internal", "4h internal"];
const BUCKETS = SEQ ? ["yes", "no", "not yet", "strong", "some", "weak", "none", "with", "against", "under 0.25 ATR", "0.25 to 0.5 ATR", "0.5 to 1 ATR", "1 ATR or more"] : ["under 0.382", "0.382 to 0.5", "0.5 to 0.618", "0.618 to 0.79", "0.79 to 1", "beyond 1"];
const MOMENTS = [
  { path: "5m", grid: "m1", entry: "5m close", cell: "0.25 ATR past the extreme|1.5", name: "the 5m reversal" },
  { path: "first close", grid: "m2", entry: "the first 5m close beyond", cell: "0.5 ATR past the far side|1.5", name: "the first 5m close beyond (continuation)" },
];
const lines = (f) => (fs.existsSync(f) ? fs.readFileSync(f, "utf8").split("\n").filter(Boolean).map((l) => JSON.parse(l)) : []);
const kindOf = (h) => (!h || !h.half ? "chop" : /back/.test(h.half) ? "reversal" : "continuation");
const pc = (a, b) => (b ? ((100 * a) / b).toFixed(1) : "");

function main() {
  const day = new Map(), fib = new Map(), trade = new Map();
  for (const s of SETS) {
    const dir = C.dataRoot(s);
    for (const d of lines(path.join(dir, "discover.jsonl"))) day.set(`${d.coin}|${d.day}`, kindOf(d.happened));
    for (const x of lines(path.join(dir, SEQ ? "seqfacts.jsonl" : "htffib.jsonl"))) fib.set(`${x.coin}|${x.day}|${x.path}`, SEQ ? Object.fromEntries(Object.entries(x.f).map(([k, v]) => [k, { depth: v, way: "any" }])) : x.f);
    for (const M of MOMENTS) for (const coin of C.COINS) for (const r of lines(path.join(dir, `search-${M.grid}-${coin}.jsonl`))) {
      const pl = r.plays[M.entry], v = pl && pl.res && pl.res[M.cell];
      if (v && (v[0] === "w" || v[0] === "l")) trade.set(`${r.coin}|${r.day}|${M.path}`, { w: v[0] === "w" ? 1 : 0, R: v[7] });
    }
  }
  const L = [SEQ ? "# Idea 1: the tools read as a sequence, how price behaves" : "# Idea 1: the trader's fib in its place, how price behaves", "", "Written by `node cockpit/research/ideas/idea-01/fibread.js` (rules.md 2026-11-08 16:15). Understanding only: no setup, no choice. The fib on each leg: 0 at the trade's far end, 1 at its near end, past 1 beyond the leg. The day after the touch: reversal (half an Asia range back first), continuation (half a range further first), chop (neither). The plain trade: a market at the moment's close, 1.5R, the stop 0.25 ATR past the sweep (reversal) or 0.5 ATR past the far side (continuation). Years: the years in which the bucket's reversal share (continuation share for the continuation moment) is above that year's share over all its moments, out of the years with 15 moments or more.", ""];
  for (const M of MOMENTS) {
    const all = [...fib.keys()].filter((k) => k.endsWith(`|${M.path}`));
    const want = M.path === "5m" ? "reversal" : "continuation";
    const yearShare = YEARS.map((y) => { const ks = all.filter((k) => k.split("|")[1].startsWith(y)); return ks.length ? ks.filter((k) => day.get(k.split("|").slice(0, 2).join("|")) === want).length / ks.length : null; });
    const base = { n: all.length, rev: 0, cont: 0, chop: 0, tn: 0, tw: 0, tR: 0 };
    for (const k of all) { const d = day.get(k.split("|").slice(0, 2).join("|")); base[d === "reversal" ? "rev" : d === "continuation" ? "cont" : "chop"]++; const t = trade.get(k); if (t) { base.tn++; base.tw += t.w; base.tR += t.R; } }
    L.push(`## ${M.name}`, "", `All ${base.n} moments: reversal days ${pc(base.rev, base.n)} percent, continuation ${pc(base.cont, base.n)}, chop ${pc(base.chop, base.n)}. The plain trade: ${base.tn} trades, ${pc(base.tw, base.tn)} percent, ${base.tn ? (base.tR / base.tn).toFixed(3) : ""}R.`, "");
    for (const leg of LEGS) {
      L.push(`### ${leg}`, "", "| Where the extreme sits | Moments | Reversal days | Continuation days | Chop | The plain trade | Win rate | R a trade | Years above the year's share |", "|---|---|---|---|---|---|---|---|---|");
      for (const way of SEQ ? ["any"] : ["with", "against"]) for (const b of BUCKETS) {
        const ks = all.filter((k) => { const f = fib.get(k)[leg]; return f && f.depth === b && f.way === way; });
        if (ks.length < 30) continue;
        const c = { rev: 0, cont: 0, chop: 0, tn: 0, tw: 0, tR: 0 };
        for (const k of ks) { const d = day.get(k.split("|").slice(0, 2).join("|")); c[d === "reversal" ? "rev" : d === "continuation" ? "cont" : "chop"]++; const t = trade.get(k); if (t) { c.tn++; c.tw += t.w; c.tR += t.R; } }
        let up = 0, of = 0;
        YEARS.forEach((y, i) => { const yk = ks.filter((k) => k.split("|")[1].startsWith(y)); if (yk.length < 15 || yearShare[i] == null) return; of++; if (yk.filter((k) => day.get(k.split("|").slice(0, 2).join("|")) === want).length / yk.length > yearShare[i]) up++; });
        L.push(`| ${SEQ ? b : `${b}, the leg ${way} the trade`} | ${ks.length} | ${pc(c.rev, ks.length)} | ${pc(c.cont, ks.length)} | ${pc(c.chop, ks.length)} | ${c.tn} | ${pc(c.tw, c.tn)} | ${c.tn ? (c.tR / c.tn).toFixed(3) : ""} | ${up} of ${of} |`);
      }
      L.push("");
    }
  }
  fs.writeFileSync(path.join(__dirname, `../../../../docs/ideas/idea-01/${SEQ ? "seqread" : "fibread"}.md`), L.join("\n") + "\n");
  console.log(L.join("\n").slice(0, 9000));
}

if (require.main === module) main();
