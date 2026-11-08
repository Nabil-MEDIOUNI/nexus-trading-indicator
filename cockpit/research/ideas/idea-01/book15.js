// Phase 8 round 15 (docs/ideas/idea-01/rules.md, 2026-11-08 18:29): the book of the families that hold, on the strict player.
// K1: the fake move continuation, the four entries (play3 K1-*). K2: the pullback reversal (London retraced first, the daily
// swing the trade's way), the 5m change of character at its close (play3 RVM10, RVM12 rows on those days). G1: the 15m
// reversal within 60 minutes, 2R. B1 = K1 1.2R and K2 1.2R. B2 = B1 and G1. B3 = K1 and K2 at 1.5R. One trade per coin and
// day, the first to fill.
//
// Run: node cockpit/research/ideas/idea-01/book15.js
//   Writes docs/ideas/idea-01/round-p8-15.md and play3-B1.jsonl, play3-B2.jsonl, play3-B3.jsonl in each set
"use strict";
const fs = require("fs");
const path = require("path");
const C = require("./common.js");

const SETS = ["unseen", "learning", "sealed"], MIN = 60000, TAGS = ["5c", "15c", "5b", "15b"];
const PERIODS = [["2019 to 2021", (d) => d < "2022-01-01", 3], ["2022 to Nov 2025", (d) => d >= "2022-01-01" && d < "2025-11-07", 3.85], ["the last year", (d) => d >= "2025-11-07", 1], ["every year", () => true, 7.85]];
const lines = (f) => (fs.existsSync(f) ? fs.readFileSync(f, "utf8").split("\n").filter(Boolean).map((l) => JSON.parse(l)) : []);
const berlinDay = (ms) => new Date(ms).toLocaleDateString("en-CA", { timeZone: "Europe/Berlin" });
const closed = (t) => t.exit === "target" || t.exit === "stop";

// the pullback reversal's days: London retraced first, the daily swing the trade's way (the case file)
function k2(set, setup) {
  const cases = new Map();
  for (const coin of C.COINS) for (const c of lines(path.join(C.dataRoot(set), `cases-${coin}.jsonl`))) cases.set(`${coin}|${c.day}`, c);
  const rel = (v, side) => (v === "up" ? (side === 1 ? "with" : "against") : v === "down" ? (side === -1 ? "with" : "against") : null);
  return lines(path.join(C.dataRoot(set), `play3-${setup}.jsonl`)).filter((t) => { const c = cases.get(`${t.coin}|${t.day}`); return closed(t) && c && c.london.path_to_touch === "retrace first" && rel(c.week.d_swing, t.side) === "with"; });
}

function accounts(tr, risk) {
  let eq = 0, day = null, dl = 0, p = 0, f = 0;
  for (const t of tr) { const d = berlinDay(t.fillAt); if (d !== day) { day = d; dl = 0; } if (dl <= -1) continue; const r = t.R * risk; eq += r; dl += Math.min(0, r); if (eq >= 10) { p++; eq = 0; } else if (eq <= -6) { f++; eq = 0; } }
  return `${p} passed, ${f} failed`;
}
function row(name, tr, yrs, locked) {
  const x = tr.slice().sort((a, b) => a.fillAt - b.fillAt), n = x.length, w = x.filter((t) => t.exit === "target").length, R = x.reduce((s, t) => s + t.R, 0);
  let run = 0, worst = 0; for (const t of x) { run = t.exit === "stop" ? run + 1 : 0; worst = Math.max(worst, run); }
  const fast = x.filter((t) => t.exitAt - t.fillAt <= 5 * MIN).length;
  const found = locked.filter((l) => x.some((t) => t.coin === l.coin && t.day === berlinDay(l.entryTime) && t.side === l.side && t.exit === "target" && Math.abs(t.fillAt - l.entryTime) <= 30 * MIN)).length;
  return `| ${name} | ${n} | ${Math.round(n / yrs)} | ${n ? ((100 * w) / n).toFixed(1) : ""} | ${n ? (R / n >= 0 ? "+" : "") + (R / n).toFixed(3) : ""} | ${accounts(x, 1)} | ${accounts(x, 0.5)} | ${worst} | ${n ? ((100 * fast) / n).toFixed(0) : ""} percent | ${found} of ${locked.length} |`;
}

function main() {
  const raw = JSON.parse(fs.readFileSync(path.join(__dirname, "../../../data/lab/trades.json"), "utf8")), all = Array.isArray(raw) ? raw : Object.values(raw.trades || raw);
  const locked = all.filter((t) => t.locked && !t.deletedAt && t.result && t.result.exit === "target" && t.entryTime && !(t.tags || []).includes("drawn by Claude"));
  const parts = { K1_12: [], K1_15: [], K2_12: [], K2_15: [], G1: [], K3: [] };
  for (const s of SETS) {
    for (const tag of TAGS) { parts.K1_12.push(...lines(path.join(C.dataRoot(s), `play3-K1-${tag}-1.2.jsonl`)).filter(closed).map((t) => ({ ...t, cat: `K1-${tag}`, set: s }))); parts.K1_15.push(...lines(path.join(C.dataRoot(s), `play3-K1-${tag}-1.5.jsonl`)).filter(closed).map((t) => ({ ...t, cat: `K1-${tag}`, set: s }))); }
    // round 18 (rules.md 19:05): the first 5m close beyond without the wide Asia skip
    parts.K1W = (parts.K1W || []).concat(lines(path.join(C.dataRoot(s), "play3-K1W-5c-1.2.jsonl")).filter(closed).map((t) => ({ ...t, cat: "K1W-5c", set: s })));
    parts.K2_12.push(...k2(s, "RVM12").map((t) => ({ ...t, cat: "K2", set: s })));
    // K2 at 1.5R: the 1.5R play of the same trades does not exist as a setup, the nearest level stands in on the R side
    parts.K2_15.push(...k2(s, "RVM").map((t) => ({ ...t, cat: "K2 level", set: s })));
    parts.G1.push(...lines(path.join(C.dataRoot(s), "play3-G1.jsonl")).filter(closed).map((t) => ({ ...t, cat: "G1", set: s })));
    // round 17 (rules.md 18:53): K3, G1 on the days London did not go straight to the level
    const paths = new Map(); for (const coin of C.COINS) for (const c of lines(path.join(C.dataRoot(s), `cases-${coin}.jsonl`))) paths.set(`${coin}|${c.day}`, c.london.path_to_touch);
    parts.K3.push(...lines(path.join(C.dataRoot(s), "play3-G1.jsonl")).filter((t) => closed(t) && paths.get(`${t.coin}|${t.day}`) && paths.get(`${t.coin}|${t.day}`) !== "straight").map((t) => ({ ...t, cat: "K3", set: s })));
  }
  const bookOf = (rows) => { const one = new Map(); for (const t of rows.slice().sort((a, b) => a.fillAt - b.fillAt)) { const k = `${t.coin}|${t.day}`; if (!one.has(k)) one.set(k, t); } return [...one.values()]; };
  const books = { B1: bookOf([...parts.K1_12, ...parts.K2_12]), B2: bookOf([...parts.K1_12, ...parts.K2_12, ...parts.G1]), B3: bookOf([...parts.K1_15, ...parts.K2_15]), B4: bookOf([...parts.K1_12, ...parts.K2_12, ...parts.K3]), B5: bookOf([...parts.K1_12.filter((t) => t.cat !== "K1-5c"), ...parts.K1W, ...parts.K2_12, ...parts.K3]), B6: bookOf([...parts.K1_12.filter((t) => t.cat !== "K1-5c"), ...parts.K1W, ...parts.K2_15, ...parts.K3]) };
  // the pullback reversal on its own, for the Backtest page (post3.py)
  for (const s of SETS) fs.writeFileSync(path.join(C.dataRoot(s), "play3-K2.jsonl"), parts.K2_12.filter((t) => t.set === s).map(({ set, ...t }) => JSON.stringify({ ...t, setup: "K2" })).join("\n") + "\n");
  for (const [name, b] of Object.entries(books)) for (const s of SETS) fs.writeFileSync(path.join(C.dataRoot(s), `play3-${name}.jsonl`), b.filter((t) => t.set === s).map(({ set, ...t }) => JSON.stringify({ ...t, setup: name })).join("\n") + "\n");
  const head = "| Book | Trades | A year | Win rate | R a trade | Accounts at 1 percent | At 0.5 percent | Longest losing run | Closed within 5 min | The trader's locked winners found |\n|---|---|---|---|---|---|---|---|---|---|";
  const L = ["# Idea 1, round 15: the book of the families that hold", "", "Written by `node cockpit/research/ideas/idea-01/book15.js` (rules.md 2026-11-08 18:29), the strict player. B1: the fake move continuation (four entries) and the pullback reversal at 1.2R. B2: B1 and G1 (the 15m reversal, 2R). B3: both families on the R side (1.5R, the reversal at its nearest level). One trade per coin and day. Three tries.", ""];
  for (const [lab, keep, yrs] of PERIODS) {
    L.push(`## ${lab}`, "", head);
    for (const [name, b] of Object.entries(books)) L.push(row(name, b.filter((t) => keep(t.day)), yrs, locked));
    L.push("");
  }
  L.push("## B1 by category, every year", "", head);
  for (const cat of ["K1-5c", "K1-15c", "K1-5b", "K1-15b", "K2"]) L.push(row(cat, books.B1.filter((t) => t.cat === cat), 7.85, locked));
  L.push("", "## B4 by category, every year", "", head);
  for (const cat of ["K1-5c", "K1-15c", "K1-5b", "K1-15b", "K2", "K3"]) L.push(row(cat, books.B4.filter((t) => t.cat === cat), 7.85, locked));
  L.push("", "## B5 by category, every year", "", head);
  for (const cat of ["K1W-5c", "K1-15c", "K1-5b", "K1-15b", "K2", "K3"]) L.push(row(cat, books.B5.filter((t) => t.cat === cat), 7.85, locked));
  fs.writeFileSync(path.join(__dirname, "../../../../docs/ideas/idea-01/round-p8-15.md"), L.join("\n") + "\n");
  console.log(L.join("\n"));
}

if (require.main === module) main();
