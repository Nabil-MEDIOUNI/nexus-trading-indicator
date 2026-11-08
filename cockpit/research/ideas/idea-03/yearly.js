// Idea 3's phase 2 round 4 and later (docs/ideas/idea-03/rules.md 2026-11-08 09:02): every slice judged year by year over
// 2019 to 2026. The plays of search.js on the sets unseen, learning and sealed, merged per event; the filters of
// score.js; a slice counts when its win rate beats its break even in 7 of the 8 years, it beats the random entry over all
// years and keeps 30 trades a year or more. The accounts in real order beside each (1 percent risk, the day stop at 1
// percent, +10 percent passes, -6 percent fails, the next account starts with the next trade).
//
// Run: node cockpit/research/ideas/idea-03/yearly.js <round> [--plays r1,r3] [--top 40]
//   Writes <data home>/idea-03/yearly-<round>.json and docs/ideas/idea-03/round-<n>.md.
"use strict";
const fs = require("fs");
const path = require("path");
const C = require("./common.js");
const { FILTERS } = require("./score.js");

const SETS = ["unseen", "learning", "sealed"], YEARS = ["2019", "2020", "2021", "2022", "2023", "2024", "2025", "2026"];
const SPAN = (Date.parse("2026-11-08") - Date.parse("2019-01-01")) / (365.25 * 86400000), NEED_YEARS = 7, NEED_PER_YEAR = 30;
const lines = (f) => fs.readFileSync(f, "utf8").split("\n").filter(Boolean).map((l) => JSON.parse(l));
const mean = (a) => (a.length ? a.reduce((s, x) => s + x, 0) / a.length : null);
const berlinDay = (ms) => new Date(ms).toLocaleDateString("en-CA", { timeZone: "Europe/Berlin" });

function accountsInOrder(seq) {
  let eq = 0, day = null, dayLoss = 0, passed = 0, failed = 0;
  for (const t of seq) {
    const d = berlinDay(t.at);
    if (d !== day) { day = d; dayLoss = 0; }
    if (dayLoss <= -1) continue;
    eq += t.R; dayLoss += Math.min(0, t.R);
    if (eq >= 10) { passed++; eq = 0; } else if (eq <= -6) { failed++; eq = 0; }
  }
  return { passed, failed, open: Math.round(eq * 10) / 10 };
}

// the events of every set with their plays merged over the rounds named
function load(plays) {
  const rows = new Map(), cases = new Map();
  for (const set of SETS) {
    const dir = C.dataRoot(set);
    for (const coin of C.COINS) {
      const cf = path.join(dir, `cases-${coin}.jsonl`); if (!fs.existsSync(cf)) continue;
      for (const c of lines(cf)) cases.set(`${coin}|${c.day}`, c);
      for (const p of plays) {
        const f = path.join(dir, `search-${p}-${coin}.jsonl`); if (!fs.existsSync(f)) continue;
        for (const r of lines(f)) {
          const k = `${coin}|${r.day}`, have = rows.get(k);
          if (!have) { rows.set(k, r); continue; }
          for (const [e, pl] of Object.entries(r.plays)) { if (!have.plays[e]) have.plays[e] = pl; else if (pl.res && have.plays[e].res) Object.assign(have.plays[e].res, pl.res); }
        }
      }
    }
  }
  return { rows: Array.from(rows.values()).filter((r) => YEARS.includes(r.year)), cases };
}

function main() {
  const args = process.argv.slice(2), opt = (k, d) => { const i = args.indexOf(k); return i >= 0 ? args.splice(i, 2)[1] : d; };
  const plays = opt("--plays", "r1,r3").split(","), top = Number(opt("--top", 40)), round = args[0];
  const filters = FILTERS[round] || FILTERS.r1.concat(FILTERS.r3.filter(([n]) => /^the 15m within/.test(n)));
  const { rows, cases } = load(plays);
  const keys = new Map();
  for (const r of rows) for (const [e, pl] of Object.entries(r.plays)) if (pl.res) for (const k of Object.keys(pl.res)) keys.set(`${e}|${k}`, [e, k]);
  const slices = [];
  for (const [, [e, k]] of keys) {
    const items = [];
    for (const r of rows) { const pl = r.plays[e]; if (!pl || !pl.res || !pl.res[k]) continue; const play = pl.res[k]; if (play[0] !== "w" && play[0] !== "l" && play[0] !== "s") continue; items.push({ row: r, c: cases.get(`${r.coin}|${r.day}`), play, pl, trigMin: r.moments && ("first close" in r.moments || "break" in r.moments) ? r.moments[e.includes("break") ? "break" : "first close"] : e.startsWith("15m") ? r.m15 : r.m5, at: pl.fillAt }); }
    for (const [fname, fn] of filters) {
      const s = items.filter((x) => x.c && fn(x));
      if (s.length < 100) continue;
      const Rof = (x) => (x.play[7] != null ? x.play[7] : x.play[0] === "w" ? x.play[1] : x.play[0] === "s" ? 0 : -1), win = (x) => (x.play[0] === "w" ? 1 : 0);
      const by = YEARS.map((y) => { const q = s.filter((x) => x.row.year === y); return { y, n: q.length, win: q.length ? mean(q.map(win)) : null, be: q.length ? 1 / (1 + mean(q.map((x) => x.play[1]))) : null, R: q.length ? mean(q.map(Rof)) : null }; });
      const yearsWon = by.filter((b) => b.n && (round === "r4" ? b.win > b.be : b.R > 0)).length, scratches = s.filter((x) => x.play[0] === "s").length, bs = s.filter((x) => x.play[4] != null);
      slices.push({ entry: e, rule: k, filter: fname, n: s.length, perYear: s.length / SPAN, winRate: mean(s.map(win)), breakEven: 1 / (1 + mean(s.map((x) => x.play[1]))), R: mean(s.map(Rof)), randomR: mean(bs.map((x) => x.play[4])), diff: mean(bs.map((x) => Rof(x) - x.play[4])), yearsWon, scratches, by, _s: s });
    }
  }
  const counts = slices.filter((x) => x.yearsWon >= NEED_YEARS && x.perYear >= NEED_PER_YEAR && x.diff > 0);
  const rank = (a, b) => b.yearsWon - a.yearsWon || b.R - a.R;
  const best = (counts.length ? counts : slices.filter((x) => x.perYear >= NEED_PER_YEAR)).slice().sort(rank).slice(0, top);
  for (const x of best) x.accounts = accountsInOrder(x._s.map((q) => ({ at: q.at, R: q.play[7] != null ? q.play[7] : q.play[0] === "w" ? q.play[1] : q.play[0] === "s" ? 0 : -1 })).sort((a, b) => a.at - b.at));
  const byWin = slices.filter((x) => x.perYear >= NEED_PER_YEAR).sort((a, b) => b.winRate - a.winRate).slice(0, 15);
  const strip = (x) => { const { _s, ...o } = x; return o; };
  const out = { idea: 3, round, plays, run: new Date().toISOString(), events: rows.length, tries: slices.length, counting: counts.length, best: best.map(strip), byWin: byWin.map(strip) };
  fs.writeFileSync(C.dataRoot(`yearly-${round}.json`), JSON.stringify(out, null, 1));
  write(out);
  console.log(`${round}: ${rows.length} events 2019 to 2026, ${slices.length} slices of 100 trades or more, ${counts.length} win in ${NEED_YEARS} of 8 years with ${NEED_PER_YEAR} a year and beat the random entry`);
  for (const x of best.slice(0, 12)) console.log(`${x.yearsWon}/8 | scratches ${x.scratches} | ${(100 * x.winRate).toFixed(1)} (be ${(100 * x.breakEven).toFixed(1)}) | ${x.n} (${x.perYear.toFixed(0)}/y) | R ${x.R.toFixed(3)} rand ${x.randomR.toFixed(3)} | acc ${x.accounts.passed}/${x.accounts.failed} | ${x.entry} | ${x.rule} | ${x.filter}`);
}

const pc = (x) => (x == null ? "" : `${Math.round(x * 1000) / 10}`);
const r3 = (x) => (x == null ? "" : `${Math.round(x * 1000) / 1000}`);
function write(o) {
  const L = [`# Idea 3, phase 2, round ${({ r4: "4", r5: "5", c1: "6, continuation" })[o.round] || o.round}: every year a judge`, ""];
  L.push(`Written by \`node cockpit/research/ideas/idea-03/yearly.js ${o.round}\` (${o.run.slice(0, 16)} UTC) on the plays of rounds ${o.plays.join(" and ")} on 2019 to 7 November 2026. ${o.events} events, ${o.tries} slices of 100 trades or more tried. A slice counts when it wins above its break even in ${NEED_YEARS} of the 8 years, keeps ${NEED_PER_YEAR} trades a year and beats the random entry: **${o.counting} count**. R on the order's risk, a stop -1R. Accounts in real order: 1 percent risk, +10 percent passes, -6 percent fails.`, "");
  L.push(`## ${o.counting ? "The slices that count" : "No slice counts. The closest (30 trades a year or more), by the years won"}`, "");
  L.push("| Years won | Entry | Stop, target | Filter | Trades | A year | Win rate | Break even | R a trade | Random entry | Accounts passed, failed | Win rate by year 2019 to 2026 |", "|---|---|---|---|---|---|---|---|---|---|---|---|");
  for (const x of o.best) L.push(`| ${x.yearsWon} of 8 | ${x.entry} | ${x.rule.replace("|", ", ")}R | ${x.filter} | ${x.n} | ${Math.round(x.perYear)} | ${pc(x.winRate)} | ${pc(x.breakEven)} | ${r3(x.R)} | ${r3(x.randomR)} | ${x.accounts.passed}, ${x.accounts.failed} | ${x.by.map((b) => (b.n ? pc(b.win) : "")).join(" ")} |`);
  L.push("", "## The highest win rates (30 trades a year or more)", "", "| Win rate | Years won | Entry | Stop, target | Filter | Trades | R a trade | Random entry |", "|---|---|---|---|---|---|---|---|");
  for (const x of o.byWin) L.push(`| ${pc(x.winRate)} | ${x.yearsWon} of 8 | ${x.entry} | ${x.rule.replace("|", ", ")}R | ${x.filter} | ${x.n} | ${r3(x.R)} | ${r3(x.randomR)} |`);
  const NUMBER = { r4: "4", r5: "5", c1: "6", p1: "p3-1", p2: "p3-2", p3: "p3-3" }; // the round each name reads as (c1 is round 6, it wrote over round-1.md once)
  fs.writeFileSync(path.join(__dirname, `../../../../docs/ideas/idea-03/round-${NUMBER[o.round] || o.round}.md`), L.join("\n") + "\n");
}

if (require.main === module) main();
