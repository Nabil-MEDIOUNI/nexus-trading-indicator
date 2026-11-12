// The scorer of idea 1's phase 2 (docs/ideas/idea-01/prompt.md section 7, rules.md round sections): the plays of search.js read
// under every filter of the round, each slice with its trades, trades a year, win rate, R a trade, the random entry, the
// years above 0, the coins, and the share of prop accounts passed (engine/prop-math.js, the rules of step 4). Then the
// reading of the losers of the round's base trade, by how they lost. Every slice is a try and is counted.
//
// Run: node cockpit/research/ideas/idea-01/score.js <learning|sealed> <round> [--top 40]
//   Writes <data home>/idea-01/<set>/score-<round>.json and docs/ideas/idea-01/round-<round>.md.
"use strict";
const fs = require("fs");
const path = require("path");
const C = require("./common.js");
const PM = require("../../../engine/prop-math.js");

const SEED = 20261108, YEARS = ["2022", "2023", "2024", "2025"];
const ACCOUNT = { targetPct: 10, maxDrawdownPct: 6, dailyLossPct: 1, riskPct: 1, drawdownType: "static" };
const lines = (f) => fs.readFileSync(f, "utf8").split("\n").filter(Boolean).map((l) => JSON.parse(l));
const mean = (a) => (a.length ? a.reduce((s, x) => s + x, 0) / a.length : null);
const wilsonLow = (w, n) => { if (!n) return null; const z = 1.96, p = w / n, den = 1 + (z * z) / n; return (p + (z * z) / (2 * n) - z * Math.sqrt((p * (1 - p)) / n + (z * z) / (4 * n * n))) / den; };

// the filters of round 1 (rules.md, phase 2 round 1): x = { row, c, play, e } with c the case line and side the trade's side
const withT = (v, side) => (v === "up" ? side === 1 : v === "down" ? side === -1 : null);
const rsiPush = (v, side) => (v == null ? null : side === -1 ? v : 100 - v); // the push is up when the trade is short
const FILTERS = {
  r1: [
    ["every event", () => true],
    ["at most 3 other coins at the same side", (x) => x.c.london.same_side_by_now != null && x.c.london.same_side_by_now <= 3],
    ["at most 1 other coin at the same side", (x) => x.c.london.same_side_by_now != null && x.c.london.same_side_by_now <= 1],
    ["no other coin at the same side", (x) => x.c.london.same_side_by_now === 0],
    ["the touch in London's first 2 hours", (x) => x.c.london.minutes_in <= 120],
    ["the touch in London's first hour", (x) => x.c.london.minutes_in <= 60],
    ["the daily swing with the trade", (x) => withT(x.c.week.d_swing, x.row.side) === true],
    ["the 4H swing with the trade", (x) => withT(x.c.dayBefore.h4_swing, x.row.side) === true],
    ["the 1H swing with the trade", (x) => withT(x.c.night.h1_swing, x.row.side) === true],
    ["the 15m swing at the touch with the trade", (x) => withT(x.c.sweep.m15_swing, x.row.side) === true],
    ["daily, 4H and 1H all with the trade", (x) => ["d_swing", "h4_swing", "h1_swing"].every((k, i) => withT([x.c.week.d_swing, x.c.dayBefore.h4_swing, x.c.night.h1_swing][i], x.row.side) === true)],
    ["daily, 4H and 1H not all against the trade", (x) => ![x.c.week.d_swing, x.c.dayBefore.h4_swing, x.c.night.h1_swing].every((v) => withT(v, x.row.side) === false)],
    ["the touch volume 2 times the hour before or more", (x) => x.c.sweep.touch_vol_rel != null && x.c.sweep.touch_vol_rel >= 2],
    ["the touch volume 4 times the hour before or more", (x) => x.c.sweep.touch_vol_rel != null && x.c.sweep.touch_vol_rel >= 4],
    ["the 5m RSI at the touch 70 or more on the push's side", (x) => rsiPush(x.c.sweep.m5_rsi, x.row.side) >= 70],
    ["the 15m RSI at the touch 60 or more on the push's side", (x) => rsiPush(x.c.sweep.m15_rsi, x.row.side) >= 60],
    ["an RSI divergence against the push at the touch", (x) => { const ag = x.row.side === -1 ? "bearish" : "bullish"; return x.c.sweep.m5_div === ag || x.c.sweep.m15_div === ag; }],
    ["a straight path to the touch", (x) => x.c.london.path_to_touch === "straight"],
    ["no fake move first", (x) => x.c.london.path_to_touch !== "fake first"],
    ["the first 5m close after the touch back inside the box", (x) => x.c.happened.first5mClose === "inside"],
    ["the first 5m close after the touch beyond the level", (x) => x.c.happened.first5mClose === "beyond"],
    ["Asia's range under 1.25 times its median", (x) => x.c.night.asia_range_rel != null && x.c.night.asia_range_rel < 1.25],
    ["the trigger within 30 minutes of the touch", (x) => x.trigMin != null && x.trigMin <= 30],
    ["the trigger within 60 minutes of the touch", (x) => x.trigMin != null && x.trigMin <= 60],
    ["BTC's 1H swing with the trade", (x) => x.c.london.btc_swing_h1 === x.row.side],
    ["the sweep under 0.3 Asia ranges", (x) => x.c.sweep.depth_asia != null && x.c.sweep.depth_asia < 0.3],
    ["the 15m turned at the 5m trigger", (x) => /turned/.test(x.c.trigger.m15_state_at_choch || "")],
    ["the risk 0.2 percent of the price or more", (x) => x.play[6] >= 0.2],
    ["majors (BTC, ETH)", (x) => x.row.group === "majors"],
    ["large coins", (x) => x.row.group === "large"],
    ["thin coins", (x) => x.row.group === "thin"],
  ],
};

// round 2 (rules.md 2026-11-08 08:35): the conditions that helped in round 1, alone, in pairs and in threes, on round 1's plays
const R2 = [
  ["the trigger within 60 minutes", (x) => x.trigMin != null && x.trigMin <= 60],
  ["the trigger within 30 minutes", (x) => x.trigMin != null && x.trigMin <= 30],
  ["no other coin at the same side", (x) => x.c.london.same_side_by_now === 0],
  ["at most 1 other coin", (x) => x.c.london.same_side_by_now != null && x.c.london.same_side_by_now <= 1],
  ["at most 3 other coins", (x) => x.c.london.same_side_by_now != null && x.c.london.same_side_by_now <= 3],
  ["the first 5m close beyond the level", (x) => x.c.happened.first5mClose === "beyond"],
  ["daily, 4H and 1H with the trade", (x) => [x.c.week.d_swing, x.c.dayBefore.h4_swing, x.c.night.h1_swing].every((v) => withT(v, x.row.side) === true)],
  ["not all against", (x) => ![x.c.week.d_swing, x.c.dayBefore.h4_swing, x.c.night.h1_swing].every((v) => withT(v, x.row.side) === false)],
  ["the 15m swing with the trade", (x) => withT(x.c.sweep.m15_swing, x.row.side) === true],
  ["the touch in the first 2 hours", (x) => x.c.london.minutes_in <= 120],
  ["an RSI divergence against the push", (x) => { const ag = x.row.side === -1 ? "bearish" : "bullish"; return x.c.sweep.m5_div === ag || x.c.sweep.m15_div === ag; }],
  ["the touch volume 2 times or more", (x) => x.c.sweep.touch_vol_rel != null && x.c.sweep.touch_vol_rel >= 2],
];
const sameKind = (a, b) => (/coin/.test(a[0]) && /coin/.test(b[0])) || (/trigger/.test(a[0]) && /trigger/.test(b[0])) || (/daily|all against/.test(a[0]) && /daily|all against/.test(b[0]));
FILTERS.r2 = [["every event", () => true]];
for (let i = 0; i < R2.length; i++) {
  FILTERS.r2.push(R2[i]);
  for (let j = i + 1; j < R2.length; j++) {
    if (sameKind(R2[i], R2[j])) continue;
    FILTERS.r2.push([R2[i][0] + " + " + R2[j][0], (x) => R2[i][1](x) && R2[j][1](x)]);
    for (let k = j + 1; k < R2.length; k++) {
      if (sameKind(R2[i], R2[k]) || sameKind(R2[j], R2[k])) continue;
      FILTERS.r2.push([R2[i][0] + " + " + R2[j][0] + " + " + R2[k][0], (x) => R2[i][1](x) && R2[j][1](x) && R2[k][1](x)]);
    }
  }
}
// round 3 (rules.md 2026-11-08 08:40): the family of round 2 (the 15m within 60 minutes, at most 1 other coin), its edges
// moved one step each way, and every other condition of rounds 1 and 2 added on top of it one at a time
const fam = (tmax, coins) => (x) => x.trigMin != null && x.trigMin <= tmax && x.c.london.same_side_by_now != null && x.c.london.same_side_by_now <= coins;
FILTERS.r3 = [["every event", () => true]];
for (const t of [45, 60, 75]) for (const n of [0, 1, 2]) FILTERS.r3.push([`the 15m within ${t} minutes, at most ${n} other coins`, fam(t, n)]);
for (const [name, fn] of FILTERS.r1.concat(R2)) if (!/coin|trigger|every event/.test(name)) FILTERS.r3.push([`the family + ${name}`, (x) => fam(60, 1)(x) && fn(x)]);
// round 5 (rules.md 2026-11-08 09:13): G1's event and the skips its losers suggest
const rsiOk = (x) => { const v = x.row.side === -1 ? x.c.sweep.m15_rsi : 100 - x.c.sweep.m15_rsi; return v != null && v < 60; };
const volOk = (x) => x.c.sweep.touch_vol_rel != null && x.c.sweep.touch_vol_rel < 2;
const t60 = (x) => x.trigMin != null && x.trigMin <= 60;
FILTERS.r5 = [
  ["the 15m within 60 minutes", t60],
  ["... and the 15m RSI under 60 on the push's side", (x) => t60(x) && rsiOk(x)],
  ["... and the touch volume under 2 times", (x) => t60(x) && volOk(x)],
  ["... and both", (x) => t60(x) && rsiOk(x) && volOk(x)],
  ["... and at most 1 other coin", (x) => t60(x) && x.c.london.same_side_by_now != null && x.c.london.same_side_by_now <= 1],
  ["... and the RSI and at most 1 other coin", (x) => t60(x) && rsiOk(x) && x.c.london.same_side_by_now != null && x.c.london.same_side_by_now <= 1],
  ["the 15m within 30 minutes", (x) => x.trigMin != null && x.trigMin <= 30],
  ["the 15m within 30 minutes and the RSI under 60", (x) => x.trigMin != null && x.trigMin <= 30 && rsiOk(x)],
];
// round 6 (rules.md 2026-11-08 09:20): continuation, the trade's side is the push's
const crowd = (x) => x.c.london.same_side_by_now != null && x.c.london.same_side_by_now >= 4;
const openFar = (x) => { const p = x.c.london.london_open_pos; return p != null && (x.row.side === 1 ? p : 1 - p) < 0.33; };
const within = (m) => (x) => x.trigMin != null && x.trigMin <= m;
FILTERS.c1 = [
  ["every event", () => true],
  ["4 or more other coins at the same side", crowd],
  ["at most 3 other coins at the same side", (x) => x.c.london.same_side_by_now != null && x.c.london.same_side_by_now <= 3],
  ["a fake move first", (x) => x.c.london.path_to_touch === "fake first"],
  ["London opened in the third of the box far from the level", openFar],
  ["the touch volume 1 to 2 times the hour before", (x) => x.c.sweep.touch_vol_rel >= 1 && x.c.sweep.touch_vol_rel < 2],
  ["the touch volume 4 times or more", (x) => x.c.sweep.touch_vol_rel >= 4],
  ["daily, 4H and 1H with the push", (x) => [x.c.week.d_swing, x.c.dayBefore.h4_swing, x.c.night.h1_swing].every((v) => withT(v, x.row.side) === true)],
  ["the 15m swing at the touch with the push", (x) => withT(x.c.sweep.m15_swing, x.row.side) === true],
  ["the moment within 15 minutes of the touch", within(15)],
  ["the moment within 30 minutes of the touch", within(30)],
  ["the touch in London's first hour", (x) => x.c.london.minutes_in <= 60],
  ["the touch after 120 minutes", (x) => x.c.london.minutes_in > 120],
  ["the crowd and a fake move first", (x) => crowd(x) && x.c.london.path_to_touch === "fake first"],
  ["the crowd and the moment within 30 minutes", (x) => crowd(x) && within(30)(x)],
  ["the crowd and London opened far", (x) => crowd(x) && openFar(x)],
  ["the crowd and daily, 4H and 1H with the push", (x) => crowd(x) && [x.c.week.d_swing, x.c.dayBefore.h4_swing, x.c.night.h1_swing].every((v) => withT(v, x.row.side) === true)],
];
FILTERS.p1 = [["every event", () => true], ["the touch in London's first 2 hours", (x) => x.c.london.minutes_in <= 120]];
FILTERS.p2 = [["the 15m within 60 minutes", (x) => x.row.m15 != null && x.row.m15 <= 60], ["the 15m within 60 minutes, at most 1 other coin", (x) => x.row.m15 != null && x.row.m15 <= 60 && x.c.london.same_side_by_now != null && x.c.london.same_side_by_now <= 1]];
const PLAYS = { r1: "r1", r2: "r1", r3: "r3", r5: "r5", c1: "c1", p1: "p1", p2: "p2", p3: "p3" };
FILTERS.p3 = [["every event", () => true], ["a fake move first", (x) => x.c.london.path_to_touch === "fake first"]]; // the round whose plays a round reads

function main() {
  const args = process.argv.slice(2), opt = (k, d) => { const i = args.indexOf(k); return i >= 0 ? args.splice(i, 2)[1] : d; };
  const top = Number(opt("--top", 40)), [set, round] = args;
  if (!C.SETS[set] || !FILTERS[round]) { console.error("usage: node cockpit/research/ideas/idea-01/score.js <learning|sealed> <round> [--top 40]"); process.exit(2); }
  const dir = C.dataRoot(set), years = (Date.parse(C.SETS[set].to) - Date.parse(C.SETS[set].from)) / (365.25 * 86400000);
  const rows = [], cases = new Map();
  for (const coin of C.COINS) {
    const f = path.join(dir, `search-${PLAYS[round] || round}-${coin}.jsonl`); if (!fs.existsSync(f)) continue;
    rows.push(...lines(f));
    for (const c of lines(path.join(dir, `cases-${coin}.jsonl`))) cases.set(`${coin}|${c.day}`, c);
  }
  // every slice: entry x stop x target x filter
  const keys = new Map();
  for (const r of rows) for (const [e, pl] of Object.entries(r.plays)) if (pl.res) for (const k of Object.keys(pl.res)) keys.set(`${e}|${k}`, [e, k]);
  const slices = [];
  for (const [id, [e, k]] of keys) {
    const items = [];
    for (const r of rows) { const pl = r.plays[e]; if (!pl || !pl.res || !pl.res[k]) continue; const play = pl.res[k]; if (play[0] !== "w" && play[0] !== "l") continue; const trigMin = e.startsWith("15m") ? r.m15 : r.m5; items.push({ row: r, c: cases.get(`${r.coin}|${r.day}`), play, pl, trigMin, at: pl.fillAt }); }
    for (const [fname, fn] of FILTERS[round]) {
      const s = items.filter((x) => x.c && fn(x));
      if (s.length < 30) continue;
      const Rs = s.map((x) => (x.play[7] != null ? x.play[7] : x.play[0] === "w" ? x.play[1] : -1)), wins = s.filter((x) => x.play[0] === "w").length, tR = mean(s.map((x) => x.play[1]));
      const bs = s.filter((x) => x.play[4] != null);
      const byYear = Object.fromEntries(YEARS.map((y) => { const q = s.filter((x) => x.row.year === y); return [y, { n: q.length, R: mean(q.map((x) => (x.play[7] != null ? x.play[7] : x.play[0] === "w" ? x.play[1] : -1))) }]; }));
      slices.push({ entry: e, rule: k, filter: fname, n: s.length, perYear: s.length / years, winRate: wins / s.length, wilsonLow: wilsonLow(wins, s.length), breakEven: 1 / (1 + tR), R: mean(Rs), randomR: mean(bs.map((x) => x.play[4])), diff: mean(bs.map((x) => (x.play[7] != null ? x.play[7] : x.play[0] === "w" ? x.play[1] : -1) - x.play[4])), yearsUp: YEARS.filter((y) => byYear[y].n && byYear[y].R > 0).length, byYear, _s: s });
    }
  }
  // the account for the slices worth it: above break even, 100 trades or more
  const worth = slices.filter((x) => x.n >= 100 && x.R > 0).sort((a, b) => b.R - a.R);
  for (const x of worth.slice(0, 400)) { const sorted = x._s.slice().sort((a, b) => a.at - b.at); const acc = PM.simulate({ sample: sorted.map((q) => (q.play[0] === "w" ? q.play[1] : -1)), rules: ACCOUNT, runs: 500, seed: SEED, order: "bootstrap" }); x.pass = acc.passRate; x.medianToPass = acc.medianTradesToPass; }
  // by coin for the best slices
  const best = worth.filter((x) => x.pass != null).sort((a, b) => b.pass - a.pass || b.R - a.R).slice(0, top);
  for (const x of best) { const by = {}; for (const q of x._s) { const o = by[q.row.coin] || { n: 0, w: 0 }; o.n++; if (q.play[0] === "w") o.w++; by[q.row.coin] = o; } x.coins = by; }
  // the reading of the losers of the round's base trade: the trader's 5m line, the stop at the extreme, 1.5R, every event
  const base = slices.find((x) => x.entry === "5m line" && x.rule === "the extreme|1.5" && x.filter === "every event");
  const losers = base ? base._s.filter((x) => x.play[0] === "l") : [];
  const kinds = {
    "the target traded after the stop (the stop was in the way)": losers.filter((x) => x.play[5] === 1).length,
    "reached 1R or more first, then the stop": losers.filter((x) => x.play[3] >= 1).length,
    "never went 0.5R the trade's way": losers.filter((x) => x.play[3] < 0.5).length,
    "filled 30 minutes or more after the trigger": losers.filter((x) => x.pl.wait >= 30).length,
  };
  const winnersBase = base ? base._s.filter((x) => x.play[0] === "w").length : 0;
  const out = { idea: 3, round, set, run: new Date().toISOString(), years, events: rows.length, tries: slices.length, base: base ? strip(base) : null, losers: losers.length, winners: winnersBase, kinds, best: best.map(strip), topByWinRate: slices.filter((x) => x.n >= 150).sort((a, b) => b.winRate - a.winRate).slice(0, 20).map(strip) };
  fs.writeFileSync(path.join(dir, `score-${round}.json`), JSON.stringify(out, null, 1));
  write(out);
  console.log(`${round} on ${set}: ${rows.length} events, ${slices.length} slices tried, ${worth.length} above 0R with 100 trades or more`);
  if (base) console.log(`base (5m line, the extreme, 1.5R): ${base.n} trades, ${(100 * base.winRate).toFixed(1)} percent, ${base.R.toFixed(3)}R; losers ${losers.length}: ${JSON.stringify(kinds)}`);
  for (const x of best.slice(0, 10)) console.log(`pass ${(100 * x.pass).toFixed(1)} | ${x.entry} | ${x.rule} | ${x.filter} | ${x.n} trades, ${x.perYear.toFixed(0)} a year, ${(100 * x.winRate).toFixed(1)} percent, ${x.R.toFixed(3)}R, random ${x.randomR.toFixed(3)}, years up ${x.yearsUp}`);
}
const strip = (x) => { const { _s, ...o } = x; return o; };

const pc = (x) => (x == null ? "" : `${Math.round(x * 1000) / 10}`);
const r3 = (x) => (x == null ? "" : `${Math.round(x * 1000) / 1000}`);
function write(o) {
  const L = [`# Idea 1, phase 2, round ${o.round.slice(1)} (${o.set})`, ""];
  L.push(`Written by \`node cockpit/research/ideas/idea-01/score.js ${o.set} ${o.round}\` (${o.run.slice(0, 16)} UTC) on the plays of \`search.js\`. ${o.events} events, ${o.tries} slices tried (entry, stop, target and filter), every one counted. R on the order's risk, a stop is -1R.`, "");
  if (o.base) {
    L.push("## The losers of the base trade (your 5m entry at the line, the stop at the sweep extreme, 1.5R)", "");
    L.push(`${o.base.n} trades, ${pc(o.base.winRate)} percent won, ${r3(o.base.R)}R a trade. ${o.losers} losers, ${o.winners} winners. A loser can be in more than one kind.`, "");
    L.push("| How it lost | Losers |", "|---|---|");
    for (const [k, v] of Object.entries(o.kinds)) L.push(`| ${k} | ${v} |`);
    L.push("");
  }
  L.push("## The best slices by the share of accounts passed (100 trades or more, above 0R)", "");
  L.push("| Accounts passed | Entry | Stop and target | Filter | Trades | A year | Win rate | Break even | R a trade | Random entry | Years above 0 |", "|---|---|---|---|---|---|---|---|---|---|---|");
  for (const x of o.best) L.push(`| ${pc(x.pass)} | ${x.entry} | ${x.rule.replace("|", ", ")}R | ${x.filter} | ${x.n} | ${Math.round(x.perYear)} | ${pc(x.winRate)} | ${pc(x.breakEven)} | ${r3(x.R)} | ${r3(x.randomR)} | ${x.yearsUp} of 4 |`);
  L.push("", "## The highest win rates (150 trades or more)", "");
  L.push("| Win rate | Entry | Stop and target | Filter | Trades | A year | Break even | R a trade | Random entry |", "|---|---|---|---|---|---|---|---|---|");
  for (const x of o.topByWinRate) L.push(`| ${pc(x.winRate)} | ${x.entry} | ${x.rule.replace("|", ", ")}R | ${x.filter} | ${x.n} | ${Math.round(x.perYear)} | ${pc(x.breakEven)} | ${r3(x.R)} | ${r3(x.randomR)} |`);
  fs.writeFileSync(path.join(__dirname, `../../../../docs/ideas/idea-01/round-${o.round.slice(1)}.md`), L.join("\n") + "\n");
}

module.exports = { FILTERS };
if (require.main === module) main();
