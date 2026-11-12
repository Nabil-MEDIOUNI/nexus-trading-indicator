// Idea 1's phase 3 concept 5 (docs/ideas/idea-01/prompt.md section 8): the losers of a setup on play_strict (play3.py trades, 2019
// to 2026) sorted by how they lost, read on the 1m candles: stopped and then the target traded within 24 hours (the stop
// in the way), went 1R or more first and came back, never went 0.5R the trade's way (wrong from the start), stopped within
// 15 minutes. Beside each kind, the share of the losers and of the winners that had each condition known at the order.
//
// Run: node cockpit/research/ideas/idea-01/losers3.js <setup>
"use strict";
const fs = require("fs");
const path = require("path");
const { DatabaseSync } = require("node:sqlite");
const C = require("./common.js");

const MIN = 60000, DAY = 86400000, SETS = ["unseen", "learning", "sealed"];
const at = (bars, t) => { let lo = 0, hi = bars.length; while (lo < hi) { const m = (lo + hi) >> 1; if (bars[m].t < t) lo = m + 1; else hi = m; } return lo; };

function main() {
  const setup = process.argv[2];
  const trades = [], cases = new Map();
  for (const s of SETS) {
    const dir = C.dataRoot(s), f = path.join(dir, `play3-${setup}.jsonl`);
    if (!fs.existsSync(f)) continue;
    for (const l of fs.readFileSync(f, "utf8").split("\n")) if (l.trim()) { const t = JSON.parse(l); if (t.exit === "target" || t.exit === "stop") trades.push(t); }
    for (const coin of C.COINS) { const cf = path.join(dir, `cases-${coin}.jsonl`); if (fs.existsSync(cf)) for (const l of fs.readFileSync(cf, "utf8").split("\n")) if (l.trim()) { const c = JSON.parse(l); cases.set(`${coin}|${c.day}`, c); } }
  }
  const db = new DatabaseSync(require("../../../tools/data-home.js").historyDb(), { readOnly: true });
  try {
    for (const coin of C.COINS) {
      const mine = trades.filter((t) => t.coin === coin); if (!mine.length) continue;
      const lo = Math.min(...mine.map((t) => t.fillAt)), hi = Math.max(...mine.map((t) => t.exitAt));
      const m1 = db.prepare("SELECT t,h,l FROM m1 WHERE pair=? AND t>=? AND t<? ORDER BY t").all(coin, lo - MIN, hi + 2 * DAY);
      for (const t of mine) {
        const risk = t.side * (t.entry - t.stop);
        let best = 0;
        for (let i = at(m1, t.fillAt); i < m1.length && m1[i].t < t.exitAt; i++) best = Math.max(best, t.side * ((t.side === 1 ? m1[i].h : m1[i].l) - t.entry) / risk);
        t.best = best;
        t.after = false;
        if (t.exit === "stop") for (let i = at(m1, t.exitAt + MIN); i < m1.length && m1[i].t < t.exitAt + DAY; i++) if (t.side === 1 ? m1[i].h > t.target : m1[i].l < t.target) { t.after = true; break; }
        t.c = cases.get(`${coin}|${t.day}`);
      }
    }
  } finally { db.close(); }
  const L = trades.filter((t) => t.exit === "stop"), W = trades.filter((t) => t.exit === "target");
  const pc = (a, b) => `${Math.round((1000 * a) / b) / 10}`;
  console.log(`${setup}: ${trades.length} trades, ${W.length} won, ${L.length} lost`);
  const kinds = {
    "the stop hit, then the target traded within 24 hours (the stop in the way)": (t) => t.after,
    "went 1R or more first, then back to the stop": (t) => t.best >= 1,
    "never went 0.5R the trade's way (wrong from the start)": (t) => t.best < 0.5,
    "stopped within 15 minutes": (t) => t.exitAt - t.fillAt <= 15 * MIN,
  };
  for (const [k, f] of Object.entries(kinds)) console.log(`  ${L.filter(f).length} of ${L.length} (${pc(L.filter(f).length, L.length)} percent): ${k}`);
  const withT = (v, side) => (v === "up" ? side === 1 : v === "down" ? side === -1 : null);
  const tests = {
    "4 or more other coins at the same side": (t) => t.c.london.same_side_by_now >= 4,
    "no other coin at the same side": (t) => t.c.london.same_side_by_now === 0,
    "the touch volume 2 times the hour before or more": (t) => t.c.sweep.touch_vol_rel >= 2,
    "the 15m RSI 60 or more in the trade's way": (t) => (t.side === 1 ? t.c.sweep.m15_rsi : 100 - t.c.sweep.m15_rsi) >= 60,
    "the 15m RSI 60 or more against the trade": (t) => (t.side === -1 ? t.c.sweep.m15_rsi : 100 - t.c.sweep.m15_rsi) >= 60,
    "daily, 4H and 1H with the trade": (t) => [t.c.week.d_swing, t.c.dayBefore.h4_swing, t.c.night.h1_swing].every((v) => withT(v, t.side) === true),
    "daily, 4H and 1H against the trade": (t) => [t.c.week.d_swing, t.c.dayBefore.h4_swing, t.c.night.h1_swing].every((v) => withT(v, t.side) === false),
    "the 1H swing with the trade": (t) => withT(t.c.night.h1_swing, t.side) === true,
    "the touch in London's first hour": (t) => t.c.london.minutes_in <= 60,
    "the touch after 120 minutes": (t) => t.c.london.minutes_in > 120,
    "Asia's range over 1.25 times its median": (t) => t.c.night.asia_range_rel > 1.25,
    "the risk over 1 percent of the price": (t) => t.riskPct > 1,
    "BTC's 1H swing with the trade": (t) => t.c.london.btc_swing_h1 === t.side,
    "a majors coin (BTC, ETH)": (t) => t.coin === "BTC" || t.coin === "ETH",
  };
  const wrong = L.filter((t) => t.best < 0.5), way = L.filter((t) => t.after);
  console.log("  share with the condition: wrong from the start | stop in the way | all losers | winners");
  const rows = Object.entries(tests).map(([k, f]) => { const g = (a) => (a.length ? a.filter((t) => t.c && f(t)).length / a.length : 0); return { k, w: g(wrong), s: g(way), l: g(L), win: g(W) }; });
  for (const r of rows.sort((a, b) => Math.abs(b.l - b.win) - Math.abs(a.l - a.win))) console.log(`  ${pc(r.w, 1)} | ${pc(r.s, 1)} | ${pc(r.l, 1)} | ${pc(r.win, 1)} percent: ${r.k}`);
}

if (require.main === module) main();
