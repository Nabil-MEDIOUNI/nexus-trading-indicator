// Phase 5 of the session edge program (D137): each candidate of phase 4 on the check year (2025-10-17 to 2026-10-17), read here
// for the first time by this program; the setups it accepts; every trade of the four years of each setup and each candidate
// for the Found list; the trader's five reviewed trades against them. Writes v<N>/check.csv, setups.json, found.json (the
// Found list's findings), mine.csv, and one <setup>.md per setup with its rules and numbers.
//   SE_MINE=trades.json node cockpit/research/session-edge/05_setups/study.js
//
// DECISION RULES, written before the first run (do not edit after seeing results):
//  P5  A candidate is accepted when its expectancy on the check year is above 0 on at least 50 trades. The Found list gets every
//      trade of the four years of each accepted setup, and every trade of each candidate that failed the check, labelled
//      Candidate, did not hold on the check year. Comparisons: one per candidate.
"use strict";
const path = require("path"), fs = require("fs");
const H = require("../../lib/harness.js");
const S = require("../lib.js");

const DRY = process.env.SE_DRY;
const reg = DRY ? { hash: "dry" } : H.register("session-edge-p5", __filename, { source: "kraken", period: "2022-10-17..2026-10-17", check: "2025-10-17..2026-10-17" });
const OUT = DRY ? path.join(require("os").tmpdir(), "se-p5-dry") : S.outDir(__dirname, reg.hash);
fs.mkdirSync(OUT, { recursive: true });
const cands = JSON.parse(fs.readFileSync(path.join(__dirname, "..", "04_entry_models", "v1", "candidates.json"), "utf8"));
const FILTERS = require("../02_structure_layer/filters.js").concat(require("../03_levels_layer/filters.js"));
const all = S.rows({ keep: (r) => r.first !== 0 });
const KZ = { London: "London", NYAM: "New York AM", NYPM: "New York PM" }, REF = { Asia: "Asia", London: "London", NYAM: "New York AM" };
const TG = { opp: "the opposite side of the range", pd: "the previous day's high or low", p4: "the previous 4H high or low", "R1.5": "1.5R", R2: "2R", R3: "3R" };
const EN = { E1: "at the close of the confirming 5m candle", E2: "a limit just past the 0.5 of the leg", E3: "a limit at the near edge of the move's first FVG", E4: "a limit at the near edge of the move's order block" };
const BEFORE = { neither: "neither side taken before the open", high: "the high taken before the open (its level the new high)", low: "the low taken before the open (its level the new low)", both: "both sides taken before the open" };
const TGS = { opp: "range", pd: "previous day", p4: "previous 4H", "R1.5": "1.5R", R2: "2R", R3: "3R" };
const ENS = { E1: "CHoCH close entry", E2: "0.5 entry", E3: "FVG entry", E4: "order block entry" };

const nameOf = (c) => {
  const [kz, ref] = c.pair.split("|");
  const f = c.filters.map((x) => x.replace(/^The sweep also took the /, "took the ").replace(/ the trade$/, "").replace(/^Daily and 4H swing against$/, "Daily and 4H against"));
  const rn = { Asia: "Asia", London: "London", NYAM: "AM" }[ref];
  return `${KZ[kz]}, ${rn} ${c.first === 1 ? "high" : "low"} reversal${c.before !== "neither" ? `, ${rn} ${c.before} taken before` : ""}${f.length ? ", " + f.join(", ") : ""}, ${ENS[c.entry]}, target ${TGS[c.target]}`;
};
const f2 = (x) => (x == null ? "-" : x.toFixed(3)), p0 = (x) => (x == null ? "-" : `${Math.round(100 * x)}%`);
const checks = [], setups = [], found = [];
for (const c of cands) {
  const rows = all.filter(S.inScenario(c)).filter((r) => c.filters.every((f) => FILTERS.find((x) => x.name === f).test(r, c.trade)));
  const key = `${c.entry}|${c.target}`, tr = S.tradesOf(rows, "rev", key);
  const chk = S.measure(tr.filter((t) => t.w === "check").map((t) => t.R)), tot = S.measure(tr.map((t) => t.R)), trn = S.measure(tr.filter((t) => t.w !== "check").map((t) => t.R));
  const accepted = chk.n >= 50 && chk.avgR > 0, name = nameOf(c);
  const byYear = [0, 1, 2, "check"].map((w) => S.measure(tr.filter((t) => t.w === w).map((t) => t.R)));
  const g = (k) => S.measure(tr.filter((t) => t.group === k).map((t) => t.R)), wk = (b) => S.measure(tr.filter((t) => t.weekend === b).map((t) => t.R));
  checks.push({ setup: name, accepted, checkN: chk.n, checkWin: chk.win, checkR: chk.avgR, trainN: trn.n, trainR: trn.avgR, allN: tot.n, allWin: tot.win, allR: tot.avgR, maxLosing: tot.maxLosing });
  setups.push({ name, accepted, ...c, key, counts: { train: trn, check: chk, all: tot, byYear, groupA: g("A"), groupB: g("B"), weekday: wk(false), weekend: wk(true) } });
  // the setup's file
  const line = (l, m) => `| ${l} | ${m.n} | ${p0(m.win)} | ${f2(m.avgR)} | ${m.maxLosing} |`;
  const md = [`# ${name}`, "", `${accepted ? "**Accepted**: held on the check year." : "**Candidate, did not hold on the check year.**"} Session edge program, D137, phases 1 to 5 (written ${new Date().toISOString().slice(0, 10)}).`, "",
    "## Rules", "",
    `1. **Killzone:** ${KZ[c.kz]}, read against ${REF[c.pair.split("|")[1]]}'s range (New York clock, the Cockpit's sessions).`,
    `2. **Before the open:** ${BEFORE[c.before]}.`,
    `3. **The sweep:** the first side ${KZ[c.kz]} reaches is the ${c.first === 1 ? "high" : "low"} (a touch counts).`,
    `4. **Direction:** ${c.trade === 1 ? "buy" : "sell"}, against the sweep.`,
    ...c.filters.map((f, k) => `${5 + k}. **Filter:** ${f}, known when the order is set.`),
    `${5 + c.filters.length}. **Confirmation:** the first closed 5m internal CHoCH or BOS the trade's way after the touch, inside the killzone.`,
    `${6 + c.filters.length}. **Entry:** ${EN[c.entry]}. No fill in the killzone's first 30 or last 10 minutes. The order is cancelled when the target is reached before the fill or the killzone ends.`,
    `${7 + c.filters.length}. **Stop:** just past the sweep's extreme (0.01 percent).`,
    `${8 + c.filters.length}. **Target:** ${TG[c.target]}${c.target[0] === "R" ? "" : ", just before it, at least 1.5R"}. No time exit, one trade per coin at a time.`, "",
    "## Numbers (R without fees)", "", "| Window | Trades | Win | Average R | Longest losing run |", "|---|---|---|---|---|",
    line("Training year 1 (2022-10 to 2023-10)", byYear[0]), line("Training year 2", byYear[1]), line("Training year 3", byYear[2]), line("**Check year (2025-10 to 2026-10)**", byYear[3]),
    line("All four years", tot), line("Coin group A (BTC ETH SOL XRP DOGE LTC ADA ALGO)", g("A")), line("Coin group B", g("B")), line("Weekdays", wk(false)), line("Weekends", wk(true)), "",
    `Phase 1: this scenario reversed ${c.share.toFixed(1)}% of ${c.n} training cases, a random range of the same distance ${c.shadow.toFixed(1)}%.`, ""];
  fs.writeFileSync(path.join(OUT, name.replace(/[^A-Za-z0-9.]+/g, "_").replace(/_+$/, "") + ".md"), md.join("\n"));
  // the Found list: every trade of the four years
  for (const t of tr) {
    const r = t.row, said = (p) => +p.toPrecision(8), lvSide = c.first === 1 ? "high" : "low", rv = r.trades.rev;
    const ref = REF[c.pair.split("|")[1]], refs = `${ref}${ref.endsWith("s") ? "'" : "'s"}`, kzn = KZ[c.kz], up = c.trade === 1 ? "high" : "low";
    const opened = {
      neither: `${refs} high (${said(r.H)}) and low (${said(r.L)}) stood untaken when ${kzn} opened`,
      high: `${refs} high was taken before ${kzn} opened, so the level is the new high (${said(r.H)}), the low ${said(r.L)}`,
      low: `${refs} low was taken before ${kzn} opened, so the level is the new low (${said(r.L)}), the high ${said(r.H)}`,
      both: `Both sides of ${ref} were taken before ${kzn} opened, so the levels are the new high (${said(r.H)}) and low (${said(r.L)})`,
    }[c.before];
    const tgt = { opp: `the other side of the range (${said(c.trade === 1 ? r.H : r.L)})`, pd: `the previous day's ${up}`, p4: `the previous 4H ${up}`, "R1.5": "1.5R", R2: "2R", R3: "3R" }[c.target];
    const facts = [
      { t: r.start, text: opened },
      { t: r.touchAt, text: `Price reached the ${lvSide} (${said(c.first === 1 ? r.H : r.L)}), the first side ${kzn} took` },
      ...c.filters.map((f) => ({ t: rv.confirmAt, text: f })),
      { t: rv.confirmAt, text: `5m ${rv.choch ? "change of character" : "break of structure"} ${c.trade === 1 ? "up" : "down"} closed, ${rv.bars} candles from the touch` },
      { t: rv.confirmAt, text: `Entry ${EN[c.entry].replace(/^a limit /, "")}, stop just past the sweep's ${c.first === 1 ? "high" : "low"} (${said(rv.ext)}), target ${tgt}` },
      { t: rv.confirmAt, text: `In the study this case reversed ${c.share.toFixed(0)} percent of ${c.n} times, a random level at the same distance ${c.shadow.toFixed(0)} percent` },
    ];
    // the setup in the id: two setups can take one trade
    found.push({
      id: `found|${t.coin}|${t.filledAt}|${t.side}|se${cands.indexOf(c) + 1}`, coin: t.coin, tf: "5m", side: t.side, kz: c.kz, setup: accepted ? name : `${name} (candidate)`,
      orderAt: rv.confirmAt, touchAt: r.touchAt, entry: t.entry, stop: t.stop, target: t.target, facts,
      study: `Session edge program (D137): ${accepted ? "accepted on the check year" : "a candidate that did not hold on the check year"}. Four years ${tot.n} trades, ${p0(tot.win)} won, ${f2(tot.avgR)}R a trade.${t.w === "check" ? " This trade is in the check year." : ""}`,
      outcome: t.R == null ? { filled: true } : { filled: true, exit: t.R > 0 ? "target" : "stop", R: t.R, exitAt: t.exitAt },
    });
  }
}
S.csv(path.join(OUT, "check.csv"), checks);
fs.writeFileSync(path.join(OUT, "setups.json"), JSON.stringify(setups, null, 1));
fs.writeFileSync(path.join(OUT, "found.json"), JSON.stringify(found));
// the trader's five reviewed trades: which setup caught each (the same coin and side, the order within 3 hours of the entry)
if (process.env.SE_MINE) {
  const mine = JSON.parse(fs.readFileSync(process.env.SE_MINE, "utf8"));
  const rows = mine.map((m) => {
    const hit = found.filter((f) => f.coin === m.coin && f.side === m.side && Math.abs(f.orderAt - m.entryTime) <= 3 * 3600000);
    const day = all.find((r) => r.coin === m.coin && r.pair === "London|Asia" && Math.abs(r.start - m.entryTime) < 5 * 3600000);
    return { trade: `${m.coin} ${new Date(m.entryTime).toISOString().slice(0, 10)} ${m.side === 1 ? "buy" : "sell"}`, setup: m.name, caughtBy: hit.map((f) => f.setup).join(" and ") || "none", londonBefore: day ? day.before : "", londonFirst: day ? (day.first === 1 ? "high" : day.first === -1 ? "low" : "none") : "", londonDuring: day ? day.during : "" };
  });
  S.csv(path.join(OUT, "mine.csv"), rows);
  console.log(rows);
}
const res = { candidates: cands.length, accepted: checks.filter((c) => c.accepted).map((c) => `${c.setup}: check ${c.checkR.toFixed(3)}R on ${c.checkN}`), failed: checks.filter((c) => !c.accepted).map((c) => `${c.setup}: check ${c.checkR == null ? "-" : c.checkR.toFixed(3)}R on ${c.checkN}`), found: found.length };
if (!DRY) H.record("session-edge-p5", res);
console.log(JSON.stringify(res, null, 1), "\n", checks);
