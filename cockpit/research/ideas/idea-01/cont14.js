// Phase 8 round 14 (docs/ideas/idea-01/rules.md, 2026-11-08 18:02): the continuation day signs as continuation stories, read
// at the continuation's own moment from 5m candles closed by it. P: the push took the previous day's untaken level on that
// side. D: the push went 1 15m ATR or more past the Asia level. "P or D". Round 13's entries, stop, skips and floor, 1.2, 1.5
// and 2R. A story holds when above 0R in each of 2019 to 2021, 2022 to Nov 2025 and the last year.
//
// Run: node cockpit/research/ideas/idea-01/cont14.js
//   Writes docs/ideas/idea-01/round-p8-14.md
"use strict";
const fs = require("fs");
const path = require("path");
const { DatabaseSync } = require("node:sqlite");
const C = require("./common.js");

const SETS = ["unseen", "learning", "sealed"], MIN = 60000, M5 = 5 * MIN, M15 = 15 * MIN, DAY = 24 * 60 * MIN, FLOOR = 0.1;
const ENTRIES = { "the first 5m close beyond": "first close", "the first 15m close beyond": "15m first close", "the first 5m break with the push": "break", "the first 15m break with the push": "15m break" };
const PERIODS = [["2019 to 2021", (d) => d < "2022-01-01", 3], ["2022 to Nov 2025", (d) => d >= "2022-01-01" && d < "2025-11-07", 3.85], ["the last year", (d) => d >= "2025-11-07", 1]];
const lines = (f) => (fs.existsSync(f) ? fs.readFileSync(f, "utf8").split("\n").filter(Boolean).map((l) => JSON.parse(l)) : []);
const at = (bars, t) => { let lo = 0, hi = bars.length; while (lo < hi) { const m = (lo + hi) >> 1; if (bars[m].t < t) lo = m + 1; else hi = m; } return lo; };
const berlinDay = (ms) => new Date(ms).toLocaleDateString("en-CA", { timeZone: "Europe/Berlin" });
function atrAt(b15, t, n = 14) { const i = at(b15, t - M15 + 1); if (i < n + 1) return null; let s = 0; for (let k = i - n; k < i; k++) s += Math.max(b15[k].h - b15[k].l, Math.abs(b15[k].h - b15[k - 1].c), Math.abs(b15[k].l - b15[k - 1].c)); return s / n; }

// the stories of one continuation moment, from 5m candles that closed by its close
function storiesOf(m, c, b5, atr) {
  const push = m.side, i0 = at(b5, c.touchAt - M5 + 1);
  let far = null;
  for (let i = i0; i < b5.length && b5[i].t + M5 <= m.closeAt; i++) { const v = push === 1 ? b5[i].h : b5[i].l; if (far === null || push * (v - far) > 0) far = v; }
  if (far === null) return [];
  const pd = push === 1 ? c.dayBefore && c.dayBefore.pd_high : c.dayBefore && c.dayBefore.pd_low, out = [];
  const P = !!(pd && pd.price != null && pd.taken === false && push * (far - pd.price) > 0), D = atr > 0 && push * (far - c.level) >= atr;
  if (P) out.push("P");
  if (D) out.push("D");
  if (P || D) out.push("P or D");
  return out;
}

function accounts(tr) {
  let eq = 0, day = null, dl = 0, p = 0, f = 0;
  for (const t of tr.slice().sort((a, b) => a.fillAt - b.fillAt)) { const d = berlinDay(t.fillAt); if (d !== day) { day = d; dl = 0; } if (dl <= -1) continue; eq += t.R; dl += Math.min(0, t.R); if (eq >= 10) { p++; eq = 0; } else if (eq <= -6) { f++; eq = 0; } }
  return `${p} passed, ${f} failed`;
}

function main() {
  const cats = new Map(), db = new DatabaseSync(require("../../../tools/data-home.js").historyDb(), { readOnly: true });
  try {
    for (const s of SETS) {
      const dir = C.dataRoot(s), from = Date.parse(C.SETS[s].from + "T00:00:00Z"), to = Date.parse(C.SETS[s].to + "T00:00:00Z");
      const disc = new Map(lines(path.join(dir, "discover.jsonl")).map((d) => [`${d.coin}|${d.day}`, d]));
      const moments = new Map(lines(path.join(dir, "cont-paths.jsonl")).map((m) => [`${m.coin}|${m.day}|${m.path}`, m]));
      for (const coin of C.COINS) {
        const cf = path.join(dir, `cases-${coin}.jsonl`);
        if (!fs.existsSync(cf)) continue;
        const cases = new Map(lines(cf).map((c) => [c.day, c]));
        const b5 = db.prepare("SELECT t,h,l FROM agg WHERE pair=? AND tf='5m' AND t>=? AND t<? ORDER BY t").all(coin, from - 2 * DAY, to + 2 * DAY);
        const b15 = db.prepare("SELECT t,h,l,c FROM agg WHERE pair=? AND tf='15m' AND t>=? AND t<? ORDER BY t").all(coin, from - 10 * DAY, to + 2 * DAY);
        for (const r of lines(path.join(dir, `search-m2-${coin}.jsonl`))) {
          const d = disc.get(`${coin}|${r.day}`), c = cases.get(r.day);
          if (!d || !c || (d.london && d.london.coins >= 4) || (d.day1 && d.day1.asiaRangeRel > 1.25)) continue;
          for (const [eid, mp] of Object.entries(ENTRIES)) {
            const pl = r.plays[eid], m = moments.get(`${coin}|${r.day}|${mp}`);
            if (!pl || !pl.res || !m) continue;
            for (const st of storiesOf(m, c, b5, atrAt(b15, m.closeAt))) for (const tg of ["1.2", "1.5", "2"]) {
              const v = pl.res[`1 ATR past the far side|${tg}`];
              if (!v || (v[0] !== "w" && v[0] !== "l") || v[6] < FLOOR || v[6] > 1) continue;
              const k = `${st}|${eid}|${tg}`;
              if (!cats.has(k)) cats.set(k, []);
              cats.get(k).push({ coin, day: r.day, fillAt: pl.fillAt, w: v[0] === "w" ? 1 : 0, R: v[7] });
            }
          }
        }
      }
      console.log(`${s} done`);
    }
  } finally { db.close(); }
  const L = ["# Idea 1, round 14: the continuation day signs as continuation stories", "", "Written by `node cockpit/research/ideas/idea-01/cont14.js` (rules.md 2026-11-08 18:02). P: the push took the previous day's untaken level. D: the push went 1 ATR or more past the Asia level. Round 13's stop, skips and floor. 36 tries. Holds: above 0R in each period.", "", "| Story, entry, target | " + PERIODS.map((p) => `${p[0]}: trades, win rate, R`).join(" | ") + " | Every year: a year, win rate, R, accounts | Holds |", "|---|" + PERIODS.map(() => "---|").join("") + "---|---|"];
  const held = [];
  for (const [k, tr] of [...cats.entries()].sort()) {
    const per = PERIODS.map(([, keep]) => { const x = tr.filter((t) => keep(t.day)), n = x.length; return { n, w: n ? x.reduce((s, t) => s + t.w, 0) / n : 0, R: n ? x.reduce((s, t) => s + t.R, 0) / n : 0 }; });
    const holds = per.every((p) => p.n >= 10 && p.R > 0), n = tr.length;
    if (holds) held.push(k);
    L.push(`| ${k.replace(/\|/g, ", ")}R | ${per.map((p) => `${p.n}, ${(100 * p.w).toFixed(1)}, ${p.R >= 0 ? "+" : ""}${p.R.toFixed(3)}`).join(" | ")} | ${Math.round(n / 7.85)}, ${((100 * tr.reduce((s, t) => s + t.w, 0)) / n).toFixed(1)}, ${(tr.reduce((s, t) => s + t.R, 0) / n).toFixed(3)}, ${accounts(tr)} | ${holds ? "yes" : "no"} |`);
  }
  L.push("", `Stories that hold: ${held.length} of ${cats.size}.`);
  fs.writeFileSync(path.join(__dirname, "../../../../docs/ideas/idea-01/round-p8-14.md"), L.join("\n") + "\n");
  console.log(L.join("\n"));
}

module.exports = { storiesOf };
if (require.main === module) main();
