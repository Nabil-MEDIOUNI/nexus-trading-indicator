// Phase 8 (docs/ideas/idea-01/rules.md, 2026-11-08 14:13): the reading of a screen. The choices against the luck level,
// the categories that held (55 percent or more in 4 of the 5 test years), one per story (the best R of the stop and target
// variants of the same entry and facts), the book of the kept categories (one trade per coin and day, the first to fill),
// its accounts in real order, and the trader's locked trades found.
//
// Run: node cockpit/research/ideas/idea-01/read8.js round-p8-1
//   Writes docs/ideas/idea-01/<round>.md
"use strict";
const fs = require("fs");
const path = require("path");
const C = require("./common.js");

const TEST = ["2022", "2023", "2024", "2025", "2026"], MIN = 60000;
const berlinDay = (ms) => new Date(ms).toLocaleDateString("en-CA", { timeZone: "Europe/Berlin" });
const pc = (x) => (x == null ? "" : (100 * x).toFixed(1));
const r3 = (x) => (x == null ? "" : (x >= 0 ? "+" : "") + x.toFixed(3));

function accounts(trades, risk) {
  let eq = 0, day = null, dl = 0, p = 0, f = 0;
  for (const t of trades.slice().sort((a, b) => a.fillAt - b.fillAt)) { const d = berlinDay(t.fillAt); if (d !== day) { day = d; dl = 0; } if (dl <= -1) continue; const r = t.R * risk; eq += r; dl += Math.min(0, r); if (eq >= 10) { p++; eq = 0; } else if (eq <= -6) { f++; eq = 0; } }
  return { passed: p, failed: f };
}
function lockedTrades() {
  const f = path.join(__dirname, "../../../data/lab/trades.json");
  if (!fs.existsSync(f)) return [];
  const raw = JSON.parse(fs.readFileSync(f, "utf8")), all = Array.isArray(raw) ? raw : Object.values(raw.trades || raw);
  return all.filter((t) => t.locked && !t.deletedAt && t.result && t.result.exit === "target" && t.entryTime).map((t) => ({ coin: t.coin, day: berlinDay(t.entryTime), side: t.side, at: t.entryTime, claude: (t.tags || []).includes("drawn by Claude") }));
}
// the story of a choice: its entry and its facts, the stop and target are its variants
const storyOf = (c) => `${c.cell.split("|")[0]}${c.facts.length ? " | " + c.facts.join(" & ") : ""}`;
const entryWords = (c) => c.cell.split("|")[0];
const stopWords = (c) => c.cell.split("|")[1];
const targetWords = (c) => { const t = c.cell.split("|")[2]; return /^[0-9.]+$/.test(t) ? `${t}R` : t; };
const slopWords = (c) => { const s = Number(c.cell.split("|")[3]); return s ? `risk of ${s} ATR or more` : "any risk"; };

function main() {
  const name = process.argv[2] || "round-p8-1";
  const { summary, choices } = JSON.parse(fs.readFileSync(path.join(C.dataRoot(), `screen-${name}.json`), "utf8"));
  const luckMean = Object.fromEntries(TEST.map((Y) => [Y, summary.luck.length ? summary.luck.reduce((s, l) => s + l[Y], 0) / summary.luck.length : null]));
  const luckMax = Object.fromEntries(TEST.map((Y) => [Y, summary.luck.length ? Math.max(...summary.luck.map((l) => l[Y])) : null]));
  // out of sample: how the choices of each test year did in that year (every choice with 10 trades or more)
  const oos = Object.fromEntries(TEST.map((Y) => { const ys = choices.filter((c) => c.facts.length && c.years[Y] && c.years[Y].n >= 10).map((c) => c.years[Y]); return [Y, { n: ys.length, held: ys.filter((y) => y.w / y.n >= 0.55).length, win: ys.length ? ys.reduce((s, y) => s + y.w / y.n, 0) / ys.length : null }]; }));
  // the categories that held: one per story, the best R a trade of its variants
  const held = choices.filter((c) => c.held >= 4);
  const byStory = new Map();
  for (const c of held) { const k = storyOf(c); if (!byStory.has(k) || c.R > byStory.get(k).R) byStory.set(k, c); }
  const cats = [...byStory.values()].sort((a, b) => b.win - a.win);
  // the book: every kept category's test trades, one per coin and day, the first to fill
  const one = new Map();
  for (const c of cats) for (const [k, side, w, R, fillAt] of c.trades) { const t = { k, side, w, R, fillAt, cat: storyOf(c) }; if (!one.has(k) || fillAt < one.get(k).fillAt) one.set(k, t); }
  const book = [...one.values()], bn = book.length, bw = book.reduce((s, t) => s + t.w, 0), bR = book.reduce((s, t) => s + t.R, 0);
  const a1 = accounts(book, 1), a05 = accounts(book, 0.5);
  const locked = lockedTrades(), found = (list) => list.filter((l) => book.some((t) => { const [coin, day] = t.k.split("|"); return coin === l.coin && day === l.day && t.side === l.side && t.w && Math.abs(t.fillAt - l.at) <= 30 * MIN; }));
  const mine = locked.filter((l) => !l.claude), claudes = locked.filter((l) => l.claude);
  const L = [`# Idea 1, phase 8: ${name}`, "", `Written by \`node cockpit/research/ideas/idea-01/read8.js ${name}\` from \`screen.js\` (rules.md 2026-11-08 14:13). Plays: ${summary.plays.join(" reversal, ")} continuation. ${summary.facts} facts. ${summary.tries.toLocaleString("en")} tries (a cell, a cell with a fact or a pair, for one test year).`, ""];
  L.push("## The choices against luck", "", "A choice: a cell with one or two facts that reached the bar on the years before the test year. Luck: the same screen with the facts shuffled across the days of each year.", "", "| Test year | Choices | Luck, mean of the shuffles | Luck, the most | Choices with 10 test trades or more | Of those at 55 percent or more in the test year | Their mean win rate in the test year |", "|---|---|---|---|---|---|---|");
  for (const Y of TEST) L.push(`| ${Y} | ${summary.perYear[Y]} | ${luckMean[Y] == null ? "" : Math.round(luckMean[Y])} | ${luckMax[Y] ?? ""} | ${oos[Y].n} | ${oos[Y].held} | ${pc(oos[Y].win)} |`);
  L.push("", `## The categories that held (${cats.length} stories, ${held.length} variants)`, "", "55 percent or more in 4 of the 5 test years, each year with 5 trades or more, the test trades only.", "", "| Entry | Facts | Stop | Target | Slop rule | Test trades | A year | Win rate | R a trade |", "|---|---|---|---|---|---|---|---|---|");
  for (const c of cats.slice(0, 60)) L.push(`| ${entryWords(c)} | ${c.facts.join(" and ") || "none"} | ${stopWords(c)} | ${targetWords(c)} | ${slopWords(c)} | ${c.n} | ${Math.round(c.n / 4.85)} | ${pc(c.win)} | ${r3(c.R)} |`);
  if (cats.length > 60) L.push("", `${cats.length - 60} more in the screen file.`);
  L.push("", "## The book of the categories that held (chosen by their test years, not a result)", "", `${bn} test trades (${Math.round(bn / 4.85)} a year), ${pc(bn ? bw / bn : null)} percent, ${r3(bn ? bR / bn : null)}R a trade. Accounts at 1 percent: ${a1.passed} passed, ${a1.failed} failed. At 0.5 percent: ${a05.passed} passed, ${a05.failed} failed.`, "", `The trader's locked winners found: ${found(mine).length} of ${mine.length}. Claude's drawn winners found: ${found(claudes).length} of ${claudes.length}. Found: the same coin, day and side, filled within 30 minutes of the locked entry, a winner.`);
  // the honest book (rules.md 2026-11-08 14:59): for a book year, a choice made on the years before it that also held 55
  // percent in two earlier test years or more, its trades of the book year only
  const yearOf = (k) => k.split("|")[1].slice(0, 4), hb = [], perY = {};
  for (const Y of ["2024", "2025", "2026"]) {
    const ok = choices.filter((c) => c.facts.length && c.years[Y] && TEST.filter((y) => y < Y && c.years[y] && c.years[y].n >= 5 && c.years[y].w / c.years[y].n >= 0.55).length >= 2);
    const one = new Map();
    for (const c of ok) for (const [k, side, w, R, fillAt] of c.trades) if (yearOf(k) === Y && (!one.has(k) || fillAt < one.get(k).fillAt)) one.set(k, { k, side, w, R, fillAt, cat: storyOf(c) });
    perY[Y] = { cats: ok.length, trades: [...one.values()] };
    hb.push(...one.values());
  }
  const hn = hb.length, hw = hb.reduce((s, t) => s + t.w, 0), hR = hb.reduce((s, t) => s + t.R, 0), h1 = accounts(hb, 1), h05 = accounts(hb, 0.5);
  const hFound = (list) => list.filter((l) => hb.some((t) => { const [coin, day] = t.k.split("|"); return coin === l.coin && day === l.day && t.side === l.side && t.w && Math.abs(t.fillAt - l.at) <= 30 * MIN; }));
  L.push("", "## The honest book (nested walk-forward, rules.md 14:59)", "", "The book above chooses its categories by their test years and is not a result. Here a category counts in a year only when it was chosen on the years before it and held 55 percent in two earlier test years or more.", "", "| Book year | Choices taken | Trades | Win rate | R a trade |", "|---|---|---|---|---|");
  for (const [Y, v] of Object.entries(perY)) { const n = v.trades.length, w = v.trades.reduce((s, t) => s + t.w, 0), R = v.trades.reduce((s, t) => s + t.R, 0); L.push(`| ${Y} | ${v.cats} | ${n} | ${pc(n ? w / n : null)} | ${r3(n ? R / n : null)} |`); }
  L.push("", `Together: ${hn} trades (${Math.round(hn / 2.85)} a year over 2024 to 2026), ${pc(hn ? hw / hn : null)} percent, ${r3(hn ? hR / hn : null)}R a trade. Accounts at 1 percent: ${h1.passed} passed, ${h1.failed} failed. At 0.5 percent: ${h05.passed} passed, ${h05.failed} failed. The trader's locked winners found: ${hFound(mine).length} of ${mine.length}, Claude's ${hFound(claudes).length} of ${claudes.length}.`);
  fs.writeFileSync(path.join(__dirname, `../../../../docs/ideas/idea-01/${name}.md`), L.join("\n") + "\n");
  console.log(L.slice(4).join("\n").slice(0, 6000));
}

if (require.main === module) main();
module.exports = { accounts };
