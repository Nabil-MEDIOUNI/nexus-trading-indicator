// The accepted setups of an iteration as one readable file: each setup's rules in words and its numbers on the training years,
// 2019 to 2022 and the check year, and all of them together (portfolio.json). Description only.
//   node cockpit/research/session-edge2/setups.js <iteration name>  -> v1/<iteration>/setups.md
"use strict";
const fs = require("fs"), path = require("path");
const name = process.argv[2] || "i2", dir = path.join(__dirname, process.env.SE2_V || "v2", name);
const acc = JSON.parse(fs.readFileSync(path.join(dir, "accepted.json"), "utf8"));
const pf = JSON.parse(fs.readFileSync(path.join(dir, "portfolio.json"), "utf8"));
const found = JSON.parse(fs.readFileSync(path.join(dir, "found.json"), "utf8"));
const WIN = { London: "London (08:00 to 11:00 Berlin)", NYAM: "New York AM (15:30 to 17:00)", NYPM: "New York PM (19:30 to 22:00)", Out1: "after London (11:00 to 15:30)", Out2: "between New York AM and PM (17:00 to 19:30)", Out3: "after New York PM (22:00 to 02:00)" };
const REF = { Asia: "Asia", London: "London", NYAM: "New York AM", NYPM: "New York PM" };
const F = {
  zone: "the sweep's extreme reached into a zone of 15m, 1H or 4H (FVG, demand or supply, S/R channel)", zoneSr: "the sweep's extreme reached into an S/R channel (15m, 1H or 4H)", zoneHTF: "the sweep's extreme reached into a 1H or 4H zone",
  disp: "a 5m FVG formed in the move off the sweep's extreme", choch: "the confirmation is a change of character", shallow: "a shallow sweep (under a quarter of the 1H ATR past the level)",
  trendWith: "the Daily and 4H swing point the trade's way", "!weekend": "a weekday", weekend: "a Saturday or Sunday",
  lateTake: "the take came after the window's first 30 minutes (not the fake move)", "!lateTake": "the take came in the window's first 30 minutes",
  clearPath: "a clear path: no standing level the trade's way nearer than 1.5 times the risk (the next session high or low, PDH or PDL, the previous 4H high or low, equal highs or lows, a zone's near edge, an S/R channel's edge, a 15m swing point)", "!clearPath": "a level in the way before 1.5R",
  h4IntWith: "the 4H internal structure points the trade's way", d1IntWith: "the Daily internal structure points the trade's way",
  volTake: "the take candle's volume at least 1.5 times the average of the 20 before it", refReversed: "the session before this window reversed against its own reference (London reversed at Asia's level when New York AM trades)",
  refContinued: "the session before continued through its reference", refNothing: "the session before took neither side of its reference",
  topDown: "the Weekly, Daily and 4H swing point the trade's way", liqLevel: "the level is a Liquidity Swings level on 15m or 1H", htfLevel: "the level is also a previous day, previous 4H or previous week high or low",
};
const STOP = { sweep: "just past the sweep's extreme", zone: "just past the far edge of the zone the sweep reached into", swing: "just past the last 15m swing point beyond the sweep" };
const p0 = (x) => `${Math.round(100 * x)}%`, f2 = (x) => (x >= 0 ? "+" : "") + x.toFixed(2) + "R";
const lines = ["# The second round's setups (D139)", "", `Iteration ${name}, 2026-10-17. Each held on the hold outs (S2 of its iteration), chosen on the training years only. R without fees, one trade per coin at a time, every trade closed 36 hours after its fill at the latest. Every trade is in the Found list under the setup's name.`, ""];
acc.forEach((c, k) => {
  const [w, ref] = c.pair.split("|"), r = REF[ref], side = c.first === 1 ? "high" : "low", [conf, , stop] = c.key.split("|");
  const nm = found.find((x) => x.id.endsWith(`|${name}s${k + 1}`) || x.id.endsWith(`|e2s${k + 1}`));
  const p = pf.per[k];
  const trade = c.kind === "rev" ? (c.first === 1 ? "sell" : "buy") : (c.first === 1 ? "buy" : "sell");
  lines.push(`## ${k + 1}. ${nm ? nm.setup : c.pair}`, "",
    `1. **Window:** ${WIN[w]}, read against ${r}'s range.`,
    `2. **Before the window:** ${c.before === "any" ? "anything" : c.before === "neither" ? `neither side of ${r} taken` : c.before === "both" ? `both sides of ${r} taken` : `${r}'s ${c.before} taken (the level is the new extreme)`}.`,
    `3. **The take:** the first side the window reaches is the ${side}.`,
    `4. **The trade:** ${c.kind === "rev" ? `a reversal, ${trade}` : `a continuation through the level, ${trade}`}.`,
    ...c.filters.map((f, j) => `${5 + j}. **Condition:** ${c.kind === "cont" ? (F[f] || f).replace("the sweep's extreme", "the pullback's extreme (the most against the trade after the take)").replace("a shallow sweep", "a shallow take") : F[f] || f}.`),
    `${5 + c.filters.length}. **Confirmation and entry:** the first closed ${conf === "c5" ? "5m" : "15m"} internal CHoCH or BOS the trade's way after the take, inside the window. Enter at its close. Not in the window's first 30 or last 10 minutes.`,
    `${6 + c.filters.length}. **Stop:** ${c.kind === "cont" ? STOP[stop].replace("the sweep's extreme", "the pullback's extreme").replace("beyond the sweep", "beyond the pullback") : STOP[stop]}, plus 0.01 percent. **Target:** 1.5R. Closed after 36 hours if neither is hit.`, "",
    "| | Trades | Won | R a trade |", "|---|---|---|---|",
    `| Training 2022-10 to 2025-10 | ${c.n} | ${p0(c.win)} | ${f2(c.avgR)} |`,
    ...(c.early1 ? [`| Hold out 2017-01 to 2018-12 (four coins${c.early1.n < 30 ? ", under 30 trades: read, not counted" : ""}) | ${c.early1.n} | ${p0(c.early1.win)} | ${f2(c.early1.avgR)} |`] : []),
    `| Hold out 2019-01 to 2022-10 | ${c.early.n} | ${p0(c.early.win)} | ${f2(c.early.avgR)} |`,
    `| Check year 2025-10 to 2026-10 | ${c.check.n} | ${p0(c.check.win)} | ${f2(c.check.avgR)} |`,
    `| All years | ${p.n} | ${p0(p.win)} | ${f2(p.avgR)} |`, "",
    `Deepest fall ${p.maxDrawdownR.toFixed(1)}R, longest losing run ${p.longestLosing}, median length ${p.medianHours.toFixed(1)} hours.`, "");
});
const t = pf.together;
lines.push(`## All ${acc.length} together`, "", `One trade per coin at a time (the first order wins): ${t.n} trades, ${p0(t.win)} won, ${f2(t.avgR)} a trade, ${t.sumR.toFixed(0)}R over the years, the deepest fall ${t.maxDrawdownR.toFixed(1)}R, the longest losing run ${t.longestLosing}.`, "", "| Year | Trades | Won | R |", "|---|---|---|---|",
  ...Object.entries(t.years).map(([y, v]) => `| ${y} | ${v.n} | ${p0(v.win)} | ${v.R.toFixed(1)} |`), "");
fs.writeFileSync(path.join(dir, "setups.md"), lines.join("\n"));
console.log(lines.slice(0, 30).join("\n"));
