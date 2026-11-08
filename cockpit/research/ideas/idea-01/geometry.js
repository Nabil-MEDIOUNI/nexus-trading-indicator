// Phase 6 step 1 (docs/ideas/idea-01/rules.md, 2026-11-08 12:15): the geometry after every 5m change of character
// against the sweep. From the trigger's close: the first level price reaches back the trade's way (the London open, the
// other Asia side, the previous 4H, day and week highs and lows, the 1H and 4H swing points at the trigger) and when, and
// the deepest point beyond the sweep extreme before that level, in 15m ATR. Split by the kind of day of discover.jsonl.
// The stop that survives the second sweep and the target price reaches first, read off the days that turned.
//
// Run: node cockpit/research/ideas/idea-01/geometry.js
//   Writes <data home>/idea-01/<set>/geometry.jsonl and docs/ideas/idea-01/geometry.md.
"use strict";
const fs = require("fs");
const path = require("path");
const { DatabaseSync } = require("node:sqlite");
const C = require("./common.js");
const ES = require("../../../tools/entry-state.js");

const MIN = 60000, HOUR = 60 * MIN, DAY = 24 * HOUR, SETS = ["unseen", "learning", "sealed"];
const lines = (f) => (fs.existsSync(f) ? fs.readFileSync(f, "utf8").split("\n").filter(Boolean).map((l) => JSON.parse(l)) : []);
const at = (bars, t) => { let lo = 0, hi = bars.length; while (lo < hi) { const m = (lo + hi) >> 1; if (bars[m].t < t) lo = m + 1; else hi = m; } return lo; };
const r2 = (x) => (Number.isFinite(x) ? Math.round(x * 100) / 100 : null);
const pc = (a, b) => (b ? Math.round((1000 * a) / b) / 10 : null);
const q = (a, p) => { const s = a.filter((v) => v != null).sort((x, y) => x - y); return s.length ? r2(s[Math.floor(p * (s.length - 1))]) : null; };
const KIND = { "half an Asia range back first": "reversal", "half an Asia range further first": "continuation" };

function main() {
  const all = [];
  for (const set of SETS) {
    const dir = C.dataRoot(set), disc = new Map(lines(path.join(dir, "discover.jsonl")).map((x) => [`${x.coin}|${x.day}`, x]));
    const evs = new Map(), cases = new Map();
    for (const coin of C.COINS) for (const c of lines(path.join(dir, `cases-${coin}.jsonl`))) cases.set(`${coin}|${c.day}`, c);
    for (const coin of C.COINS) for (const e of lines(path.join(dir, `days-${coin}.jsonl`))) if (e.state === "event") evs.set(`${coin}|${e.day}`, e);
    const recs = lines(path.join(dir, "paths.jsonl")).filter((p) => p.path === "5m");
    const db = new DatabaseSync(require("../../../tools/data-home.js").historyDb(), { readOnly: true });
    const out = [];
    try {
      for (const coin of C.COINS) {
        const mine = recs.filter((r) => r.coin === coin); if (!mine.length) continue;
        const lo = Math.min(...mine.map((r) => r.touchAt)) - DAY, hi = Math.max(...mine.map((r) => r.londonEnd)) + DAY;
        const m1 = db.prepare("SELECT t,h,l FROM m1 WHERE pair=? AND t>=? AND t<? ORDER BY t").all(coin, lo, hi);
        for (const r of mine) {
          const x = disc.get(`${coin}|${r.day}`), ev = evs.get(`${coin}|${r.day}`); if (!x || !ev) continue;
          const s = r.side, a = x.units.atr15, kind = KIND[x.happened.half] || "chop";
          // the levels the trade's way at the trigger: the session and day levels, the 1H and 4H swing points
          const st = ES.entryState(coin, r.closeAt, r.line, undefined), c = cases.get(`${coin}|${r.day}`);
          const marks = [["the other Asia side", s === 1 ? ev.asia.high : ev.asia.low]];
          if (c && Number.isFinite(c.london.london_open)) marks.push(["London open", c.london.london_open]);
          for (const [k, v] of Object.entries(ev.at.near || {})) if (v && Number.isFinite(v.price) && !v.taken) marks.push([k, v.price]);
          for (const tf of ["15m", "1h", "4h"]) if (st[tf]) for (const p of st[tf].swing.last) marks.push([`${tf} swing ${p.label}`, p.price]);
          const ahead = marks.filter(([, p]) => s * (p - r.line) > 0).map(([k, p]) => ({ k, p, d: s * (p - r.line) }));
          // from the trigger's close: the deepest point beyond the extreme until the first level ahead is reached
          let deep = 0, firstK = null, firstD = null, firstMin = null;
          const iEnd = at(m1, r.londonEnd + 3 * HOUR);
          for (let i = at(m1, r.closeAt); i < iEnd && !firstK; i++) {
            const b = m1[i];
            deep = Math.max(deep, s * (r.extreme - (s === 1 ? b.l : b.h)));
            for (const l of ahead) if (s === 1 ? b.h >= l.p : b.l <= l.p) { if (!firstK || l.d < firstD) { firstK = l.k; firstD = l.d; firstMin = Math.round((b.t - r.closeAt) / MIN); } }
          }
          const risk = s * (r.line - r.extreme);
          out.push({ coin, day: r.day, year: r.day.slice(0, 4), kind, side: s, closeAt: r.closeAt, line: r.line, extreme: r.extreme, atr15: a, riskAtr: r2(risk / a), deepAtr: r2(Math.max(0, deep) / a), firstLevel: firstK ? firstK.replace(/ (LH|HL|HH|LL|High|Low)$/, "") : "none", firstAtr: firstD != null ? r2(firstD / a) : null, firstR: firstD != null && risk > 0 ? r2(firstD / risk) : null, firstMin, minutes: r.minutes });
        }
      }
    } finally { db.close(); }
    fs.writeFileSync(path.join(dir, "geometry.jsonl"), out.map((v) => JSON.stringify(v)).join("\n") + "\n");
    all.push(...out);
    console.log(`${set}: ${out.length} triggers read`);
  }
  const L = ["# Idea 1, phase 6: the geometry after the 5m change of character", "", "Written by `node cockpit/research/ideas/idea-01/geometry.js`, every 5m change of character against the sweep inside London, 2019 to 7 November 2026, split by the kind of day of `discovery.md`. Distances in 15m ATR. **Deep**: how far price went beyond the sweep extreme after the trigger, before it reached the first level ahead. **First level**: the nearest level ahead price reached first.", ""];
  L.push("## The deepest point beyond the sweep extreme after the trigger", "", "| Kind of day | Triggers | Never beyond | Within 0.25 ATR | 0.5 | 1 | 1.5 | 2 | Median risk (line to extreme), ATR |", "|---|---|---|---|---|---|---|---|---|");
  for (const k of ["reversal", "continuation", "chop"]) { const s = all.filter((g) => g.kind === k); L.push(`| ${k} | ${s.length} | ${pc(s.filter((g) => g.deepAtr === 0).length, s.length)} | ${[0.25, 0.5, 1, 1.5, 2].map((v) => pc(s.filter((g) => g.deepAtr <= v).length, s.length)).join(" | ")} | ${q(s.map((g) => g.riskAtr), 0.5)} |`); }
  L.push("", "## The first level price reached back, the trade's way", "", "| Kind of day | Level | Share | Median distance from the line, ATR | Median R (on the risk to the extreme) | Median minutes |", "|---|---|---|---|---|---|");
  for (const k of ["reversal", "continuation", "chop"]) {
    const s = all.filter((g) => g.kind === k), by = {};
    for (const g of s) (by[g.firstLevel] = by[g.firstLevel] || []).push(g);
    for (const [lv, v] of Object.entries(by).sort((a, b) => b[1].length - a[1].length).slice(0, 7)) L.push(`| ${k} | ${lv} | ${pc(v.length, s.length)} | ${q(v.map((g) => g.firstAtr), 0.5)} | ${q(v.map((g) => g.firstR), 0.5)} | ${q(v.map((g) => g.firstMin), 0.5)} |`);
  }
  fs.writeFileSync(path.join(__dirname, "../../../../docs/ideas/idea-01/geometry.md"), L.join("\n") + "\n");
}

if (require.main === module) main();
