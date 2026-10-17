// The Found list of the second round (D139): every trade of 2019-01-01 to 2026-10-17 of each accepted setup, its position read again
// by the engine, named by its rules, with the facts the trader reviews. One coin at a time, then one file.
//   node cockpit/research/session-edge2/found.js <iteration name> [COIN ...]
// Writes v1/<iteration>/found-<coin>.json; with no coin given, joins them into v1/<iteration>/found.json.
"use strict";
const fs = require("fs"), path = require("path");
const { DatabaseSync } = require("node:sqlite");
const T = require("../../tools/find-setups.js");
const E = require("../../engine/session-edge2.js");
const S = require("../session-edge/lib.js");

const DAY = 864e5, FROM = Date.UTC(2017, 0, 1), TO = Date.UTC(2026, 9, 17), CHECK = Date.UTC(2025, 9, 17), EARLY = Date.UTC(2022, 9, 17), EARLY1 = Date.UTC(2019, 0, 1);
const name = process.argv[2] || "i2", dir = path.join(__dirname, process.env.SE2_V || "v2", name);
const acc = JSON.parse(fs.readFileSync(path.join(dir, "accepted.json"), "utf8"));
const WIN = { London: "London", NYAM: "New York AM", NYPM: "New York PM", Out1: "After London", Out2: "Between New York AM and PM", Out3: "After New York PM" };
const REF = { Asia: "Asia", London: "London", NYAM: "New York AM", NYPM: "New York PM" };
const FEAT = {
  topDown: "with the Weekly, Daily and 4H", topDownAgainst: "against the Weekly, Daily and 4H", d1IntWith: "with the Daily internal", h4IntWith: "with the 4H internal",
  rejected: "the take candle closed back", "!rejected": "the take candle did not close back", lateTake: "the take after the first 30 minutes", "!lateTake": "the take in the first 30 minutes",
  firstHalf: "confirmed in the first half", htfLevel: "the level is a higher timeframe level", liqLevel: "the level is a Liquidity Swings level", tightRef: "a tight reference range",
  clearPath: "a clear path to the target", "!clearPath": "a level in the way", refReversed: "the session before reversed", refContinued: "the session before continued", refNothing: "the session before took nothing",
  zone: "the sweep in a zone", zoneHTF: "the sweep in a 1H or 4H zone", zoneFvg: "the sweep in an FVG", zoneOb: "the sweep in a demand or supply zone", zoneSr: "the sweep in an S/R zone",
  premium: "entry in premium or discount", trendWith: "with the Daily and 4H", trendAgainst: "against the Daily and 4H", h1With: "with the 1H swing", m15With: "with the 15m internal",
  volTake: "the take on high volume", volConf: "the confirmation on high volume", volLeg: "the move off on more volume", shallow: "a shallow sweep", quick: "confirmed within 3 candles",
  disp: "a 5m FVG off the sweep", choch: "on a CHoCH", weekend: "weekends", "!weekend": "weekdays", takesPD: "the sweep took the previous day's level", takesP4: "the sweep took the previous 4H level", takesEq: "the sweep took equal highs or lows",
};
const STOP = { sweep: "stop past the sweep", zone: "stop past the zone", swing: "stop past the 15m swing" };
// the setup's name in a few words (at most 120 characters, the Review's name of a trade): the window, the level and what price did,
// the state before, the conditions, the entry, the stop, the target
const SHORT = { London: "London", NYAM: "NY AM", NYPM: "NY PM", Out1: "After London", Out2: "NY midday", Out3: "After NY PM" };
const RS = { Asia: "Asia", London: "London", NYAM: "NY AM", NYPM: "NY PM" };
const FS = { topDown: "with W D 4H", topDownAgainst: "against W D 4H", d1IntWith: "with D internal", h4IntWith: "with 4H internal", rejected: "closed back", "!rejected": "not closed back", lateTake: "late take", "!lateTake": "early take", firstHalf: "first half", htfLevel: "HTF level", liqLevel: "Liq level", tightRef: "tight range", clearPath: "clear path", "!clearPath": "level in the way", refReversed: "prior reversed", refContinued: "prior continued", refNothing: "prior quiet", zone: "in a zone", zoneHTF: "in a 1H or 4H zone", zoneFvg: "in an FVG", zoneOb: "in demand or supply", zoneSr: "in S/R", premium: "premium or discount", trendWith: "with Daily and 4H", trendAgainst: "against Daily and 4H", h1With: "with 1H", m15With: "with 15m", volTake: "high volume take", volConf: "high volume confirmation", volLeg: "more volume off", shallow: "shallow sweep", quick: "quick", disp: "5m FVG off the sweep", choch: "CHoCH", weekend: "weekends", "!weekend": "weekdays", takesPD: "took PD level", takesP4: "took 4H level", takesEq: "took equal levels" };
const SS = { sweep: "stop past sweep", zone: "stop past zone", swing: "stop past 15m swing" };
const nameOf = (c) => {
  const [w, ref] = c.pair.split("|"), r = RS[ref], side = c.first === 1 ? "high" : "low";
  const before = c.before === "any" ? "" : c.before === "neither" ? ", untouched before" : c.before === "both" ? ", both taken before" : `, ${c.before} taken before`;
  const [conf, , stop, target] = c.key.split("|");
  // a break has no sweep to turn from: its extreme is the pullback's, the most against the trade after the take
  const ss = c.kind === "cont" ? SS[stop].replace("sweep", "pullback") : SS[stop];
  return `${SHORT[w]}: ${r} ${side} ${c.kind === "rev" ? "reversal" : "break"}${before}, ${c.filters.map((f) => (c.kind === "cont" && f === "shallow" ? "shallow take" : FS[f] || f)).join(", ")}, ${conf === "c5" ? "5m" : "15m"} entry, ${ss}, ${target === "level" ? "next level" : target.slice(1) + "R"}`;
};
// the facts read as sentences: a window outside the killzones named in the middle of one, a day said as a day
const polish = (t) => t
  .replace(/^(After London|Between New York AM and PM|After New York PM) opened/, (m, w) => `The window ${w[0].toLowerCase() + w.slice(1)} opened`)
  .replace(/the first side (After London|Between New York AM and PM|After New York PM) took/, (m, w) => `the first side taken ${w[0].toLowerCase() + w.slice(1)}`)
  .replace(/^Weekends$/, "On a weekend").replace(/^Weekdays$/, "On a weekday");
const label = (c) => `${c.pair}|${c.before}|${c.first}|${c.kind}|${c.filters.join("+")}|${c.key}`;


function runCoin(coin) {
  const db = new DatabaseSync(T.HISTORY, { readOnly: true });
  const m1 = db.prepare("SELECT t, o, h, l, c FROM m1 WHERE pair=? AND t>=? AND t<? ORDER BY t");
  const minutes = (a, z) => m1.all(coin, a, z).map((r) => ({ time: r.t, open: r.o, high: r.h, low: r.l, close: r.c }));
  const pairs = new Set(acc.map((c) => c.pair)), by = new Map(acc.map((c) => [label(c), []]));
  for (let a = FROM; a < TO; a += 183 * DAY) {
    const z = Math.min(TO, a + 183 * DAY);
    const bars = { b5: T.load(db, coin, "5m", a - 20 * DAY, z + 3 * DAY), b15: T.load(db, coin, "15m", a - 40 * DAY, z + 3 * DAY), b1h: T.load(db, coin, "1h", a - 130 * DAY, z + 3 * DAY), b4h: T.load(db, coin, "4h", a - 420 * DAY, z + 3 * DAY), b1d: T.load(db, coin, "1d", a - 600 * DAY, z + 3 * DAY), b1w: T.load(db, coin, "1w", a - 1500 * DAY, z + 3 * DAY) };
    if (bars.b5.length < 2000) continue;
    const ctx = E.prepare(bars, minutes);
    for (const d of E.days(ctx)) for (const p of E.PAIRS) {
      if (!pairs.has(p.key)) continue;
      const kz = d[p.kz];
      if (!kz || kz.start < a || kz.start >= z) continue;
      for (const c of acc.filter((x) => x.pair === p.key)) {
        const got = E.position(ctx, d, p, c.kind, c.key);
        if (!got) continue;
        const { row, f, side, res } = got;
        if (row.first !== c.first || (c.before !== "any" && row.before !== c.before) || !c.filters.every((q) => E.feature({ f }, q, c.key))) continue;
        const [R, , , entry, stop, target, orderAt, exit, filledAt, exitAt] = res;
        if (R == null) continue;
        by.get(label(c)).push({ c, coin, row, f, side, R, entry, stop, target, orderAt, exit, filledAt, exitAt, kz: p.kz });
      }
    }
  }
  db.close();
  const out = [];
  for (const [k, list] of by) {
    if (!list.length) continue;
    const c = list[0].c, setup = nameOf(c), idx = acc.findIndex((x) => label(x) === k) + 1;
    for (const t of S.oneAtATime(list)) {
      const r = t.row, said = (p) => +(+p).toPrecision(8), [w, ref] = c.pair.split("|"), rn = REF[ref], lvSide = c.first === 1 ? "high" : "low";
      const facts = [
        { t: r.start, text: `${WIN[w]} opened with ${rn}'s high at ${said(r.H)} and low at ${said(r.L)}${r.before === "neither" ? ", neither taken before" : r.before === "both" ? ", both taken before" : `, the ${r.before} taken before`}` },
        { t: r.touchAt, text: `Price reached the ${lvSide} (${said(c.first === 1 ? r.H : r.L)}), the first side ${WIN[w]} took` },
        ...c.filters.map((q) => ({ t: t.orderAt, text: (FEAT[q] || q).replace(/^./, (x) => x.toUpperCase()) })),
        { t: t.orderAt, text: `${c.key.startsWith("c5") ? "5m" : "15m"} ${E.feature(t, "choch", c.key) ? "change of character" : "break of structure"} ${t.side === 1 ? "up" : "down"} closed: entry at its close, ${STOP[c.key.split("|")[2]]} (${said(t.stop)}), target 1.5R (${said(t.target)})` },
        { t: t.orderAt, text: `The study: ${(100 * c.win).toFixed(0)} percent won on ${c.n} training trades${c.early1 ? `, ${(100 * c.early1.win).toFixed(0)} percent on 2017 to 2018` : ""}, ${(100 * c.early.win).toFixed(0)} percent on 2019 to 2022, ${(100 * c.check.win).toFixed(0)} percent on the check year` },
      ];
      out.push({
        id: `found|${coin}|${t.filledAt}|${t.side}|${name}s${idx}`, coin, tf: c.key.startsWith("c5") ? "5m" : "15m", side: t.side, kz: t.kz, setup,
        orderAt: t.orderAt, touchAt: r.touchAt, entry: t.entry, stop: t.stop, target: t.target, facts,
        study: `Session edge, second round (D139): held on ${c.early1 ? "2017 to 2018, " : ""}2019 to 2022 and the check year. ${t.filledAt >= CHECK ? "This trade is in the check year." : t.filledAt < EARLY1 ? "This trade is in 2017 to 2018, the clean hold out." : t.filledAt < EARLY ? "This trade is in 2019 to 2022, a hold out." : "This trade is in the training years."}`,
        outcome: { filled: true, exit: t.exit, R: t.R, exitAt: t.exitAt, filledAt: t.filledAt },
      });
    }
  }
  fs.writeFileSync(path.join(dir, `found-${coin}.json`), JSON.stringify(out));
  return out.length;
}

const coins = process.argv.slice(3);
if (coins.length) for (const c of coins) console.log(c, runCoin(c));
else {
  const K = require("../../engine/killzone-setups.js"), W = { London: [120, 300], NYAM: [570, 660], NYPM: [810, 960], Out1: [300, 570], Out2: [660, 810], Out3: [960, 1200] };
  const all = fs.readdirSync(dir).filter((x) => /^found-.*\.json$/.test(x)).flatMap((f) => JSON.parse(fs.readFileSync(path.join(dir, f), "utf8")))
    .map((x) => { const c = acc[+x.id.split(`|${name}s`)[1] - 1], cont = c.kind === "cont"; return { ...x, setup: nameOf(c), facts: x.facts.map((q) => ({ ...q, text: cont ? polish(q.text).replace(/^The sweep in/, "The pullback in").replace(/^A shallow sweep$/, "A shallow take").replace(/stop past the sweep/, "stop past the pullback") : polish(q.text) })) }; })
    // the morning the US clocks change, a session's start can fall an hour off the New York clock: such an order is left out
    .filter((x) => { const m = K.nyMin(x.orderAt); return m >= W[x.kz][0] && m <= W[x.kz][1]; });
  fs.writeFileSync(path.join(dir, "found.json"), JSON.stringify(all));
  const by = {};
  for (const x of all) { const s = (by[x.setup] ||= { n: 0, won: 0, R: 0 }); s.n++; s.R += x.outcome.R; if (x.outcome.R > 0) s.won++; }
  for (const [k, s] of Object.entries(by)) console.log(`${k.length} ${k}\n   ${s.n} trades, ${(100 * s.won / s.n).toFixed(0)}% won, ${(s.R / s.n).toFixed(3)}R`);
  console.log("total", all.length);
}
