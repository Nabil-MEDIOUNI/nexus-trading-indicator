// The walk-forward reading of idea 1's phase 3 (docs/ideas/idea-01/rules.md, 2026-11-08 10:41): the skips a setup's
// losers suggest, chosen only on the years before each test year and applied to it, 2022 to 2026. The test years
// together are the result, beside the same years with no skip.
//
// Run: node cockpit/research/ideas/idea-01/walkforward.js <setup>
"use strict";
const fs = require("fs");
const path = require("path");
const C = require("./common.js");

const SETS = ["unseen", "learning", "sealed"], TEST = ["2022", "2023", "2024", "2025", "2026"], GAP = 0.05, MIN_LOSERS = 30;
const withT = (v, side) => (v === "up" ? side === 1 : v === "down" ? side === -1 : null);
const SKIPS = {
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
const berlinDay = (ms) => new Date(ms).toLocaleDateString("en-CA", { timeZone: "Europe/Berlin" });
function accounts(trades, riskPct) {
  let eq = 0, day = null, dayLoss = 0, passed = 0, failed = 0;
  for (const t of trades) { const d = berlinDay(t.fillAt); if (d !== day) { day = d; dayLoss = 0; } if (dayLoss <= -1) continue; const r = t.R * riskPct; eq += r; dayLoss += Math.min(0, r); if (eq >= 10) { passed++; eq = 0; } else if (eq <= -6) { failed++; eq = 0; } }
  return `${passed} passed, ${failed} failed`;
}
const mean = (a) => (a.length ? a.reduce((s, x) => s + x, 0) / a.length : null);

function main() {
  const setup = process.argv[2], trades = [], cases = new Map();
  for (const s of SETS) {
    const dir = C.dataRoot(s), f = path.join(dir, `play3-${setup}.jsonl`); if (!fs.existsSync(f)) continue;
    for (const l of fs.readFileSync(f, "utf8").split("\n")) if (l.trim()) { const t = JSON.parse(l); if (t.exit === "target" || t.exit === "stop") trades.push(t); }
    for (const coin of C.COINS) { const cf = path.join(dir, `cases-${coin}.jsonl`); if (fs.existsSync(cf)) for (const l of fs.readFileSync(cf, "utf8").split("\n")) if (l.trim()) { const c = JSON.parse(l); cases.set(`${coin}|${c.day}`, c); } }
  }
  for (const t of trades) t.c = cases.get(`${t.coin}|${t.day}`);
  const ok = trades.filter((t) => t.c).sort((a, b) => a.fillAt - b.fillAt);
  const kept = [], plain = [];
  for (const Y of TEST) {
    const before = ok.filter((t) => t.year < Y), L = before.filter((t) => t.exit === "stop"), W = before.filter((t) => t.exit === "target");
    const chosen = L.length >= MIN_LOSERS ? Object.entries(SKIPS).filter(([, f]) => L.filter(f).length / L.length - W.filter(f).length / W.length >= GAP).map(([k]) => k) : [];
    const test = ok.filter((t) => t.year === Y), after = test.filter((t) => !chosen.some((k) => SKIPS[k](t)));
    plain.push(...test); kept.push(...after);
    const win = (a) => (a.length ? (100 * a.filter((t) => t.exit === "target").length / a.length).toFixed(1) : "");
    console.log(`${Y}: skips chosen on the years before: ${chosen.length ? chosen.join("; ") : "none"} | no skip ${test.length} trades ${win(test)} percent ${mean(test.map((t) => t.R)).toFixed(3)}R | with the skips ${after.length} trades ${win(after)} percent ${after.length ? mean(after.map((t) => t.R)).toFixed(3) : ""}R`);
  }
  const sum = (a) => `${a.length} trades (${Math.round(a.length / 4.85)} a year), ${(100 * a.filter((t) => t.exit === "target").length / a.length).toFixed(1)} percent, ${mean(a.map((t) => t.R)).toFixed(3)}R, at 1 percent ${accounts(a, 1)}, at 0.5 percent ${accounts(a, 0.5)}`;
  console.log(`${setup} test years 2022 to 2026, no skip: ${sum(plain)}`);
  console.log(`${setup} test years 2022 to 2026, the skips chosen walk-forward: ${sum(kept)}`);
}

if (require.main === module) main();
