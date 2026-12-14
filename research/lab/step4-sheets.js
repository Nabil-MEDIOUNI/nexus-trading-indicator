// Step 4 of LAB.md, the sheets: from the run's cases (runs/4-cases.jsonl, step4.js) one outcome sheet for each setup,
// and the sheet of the question that means nothing (board line 4.1). Each sheet twice: the whole Study history and its
// four recent years alone. Every share with its range of luck, built from whole days (paths.js luck).
//
// The reading (LAB.md Step 4): which came first, a quarter of the Asia range on beyond the line, or a quarter back inside,
// after 30 minutes, 1 hour, 3 hours, at the New York AM open (15:30, the window's end) and at 23:59. A minute that reached
// both is "order unknown", counted apart. The same with the distances one step lower (an eighth) and higher (a half).
//
// The cases read are the clean ones: a setup's cases on the facts half of the Study days, with a side, not thin and not
// young (shown apart, as the plan's defaults say), and with no hole after the touch (counted, not used).
//
// Checkpoint 1 (LAB.md): a setup goes on when one group differs from a normal minute of its hours (its range of luck clear
// of the normal minutes' range), and holds in three of the four recent years. Each sheet is read twice, from the line at
// the touch (as LAB.md writes the path) and from the alert (the 5m close where the case is known, every comparison read
// the same way). Checkpoint 1 is read from the line, as LAB.md writes it. The reading from the alert stands beside it as
// a warning, and decides nothing (your word of 14 December). It is read at 23:59. The reading at 15:30
// stands beside it and decides nothing alone. A group shows only with 100 cases on 50 days or more.
//
//   node research/lab/step4-sheets.js [--cases FILE] [--dir FOLDER]
"use strict";

const fs = require("fs");
const path = require("path");
const ROOT = path.join(__dirname, "..", "..");
const { DATA_HOME } = require(path.join(ROOT, "cockpit/tools/data-home.js"));
const { luck, quantile, rng } = require(path.join(ROOT, "cockpit/tools/paths.js"));
const { clocksOf, berlin } = require("./clocks.js");
const { RECENT_FROM } = require("./guard.js");
const { stamp } = require("./stamp.js");

const MIN = 60000, DAY = 86400000;
const D = "0.25", STEPS = ["0.125", "0.5"];
const HZ = ["m30", "h1", "h3", "ny", "end"];
const HZ_WORDS = { m30: "after 30 minutes", h1: "after 1 hour", h3: "after 3 hours", ny: "at 15:30, the New York open", end: "at 23:59" };
const MIN_CASES = 100, MIN_DAYS = 50, LOOK_ABOVE = 0.7, ROUNDS = 200, SEED = 4;
const SETUPS = { early: "Early Sweep", london: "London Sweep", late: "Late Sweep" };
// the four recent years, each from 1 November
const RECENT_YEARS = [0, 1, 2, 3].map((i) => ({ name: `${2021 + i}-11 to ${2022 + i}-10`, from: Date.UTC(2021 + i, 10, 1), to: Date.UTC(2022 + i, 10, 1) }));

const r3 = (x) => (x == null || !Number.isFinite(x) ? null : Math.round(x * 1000) / 1000);
const clocks = new Map();
const clockOf = (date) => { if (!clocks.has(date)) clocks.set(date, clocksOf(date)); return clocks.get(date); };

// the horizons of a measured moment, from its start and its day
function horizonsOf(m) {
  const c = clockOf(m.date);
  return { m30: m.start + 30 * MIN, h1: m.start + 60 * MIN, h3: m.start + 180 * MIN, ny: c.nyOpen, end: c.dayEnd };
}
// the race at distance d as known at horizon h: "on", "back", "unknown" or "neither"
function answer(m, d, h) {
  const [first, mins] = m.races[d];
  return mins != null && m.start + (mins + 1) * MIN <= h ? first : "neither";
}

const share = (k) => (xs) => (xs.length ? xs.filter((x) => x.v === k).length / xs.length : null);
const lk = (items, k, seed) => {
  const l = luck(items, share(k), { rounds: ROUNDS, seed });
  return l && { value: r3(l.value), low: r3(l.low), high: r3(l.high) };
};
const apart = (a, b) => Boolean(a && b && (a.low > b.high || a.high < b.low));

// the shares of a list of moments (each { m, day }) at a distance, at each horizon asked
function shares(list, d = D, hz = HZ, seed = SEED) {
  const out = {};
  for (const h of hz) {
    const items = list.map(({ m, day }) => ({ day, v: answer(m, d, horizonsOf(m)[h]) }));
    const n = items.length || 1, count = (k) => items.filter((x) => x.v === k).length;
    out[h] = { on: lk(items, "on", seed), back: lk(items, "back", seed + 1), unknown: r3(count("unknown") / n), neither: r3(count("neither") / n) };
  }
  return out;
}

const caseItems = (rows) => rows.map((r) => ({ m: r.out, day: r.date }));
// the comparisons of a list of cases, each moment carrying its case's day (the luck is drawn by the case's days)
const compareItems = (rows, kind) => rows.flatMap((r) => r.compare[kind].map((m) => ({ m, day: r.date })));
const daysOf = (rows) => new Set(rows.map((r) => r.date)).size;

// a group differs from the normal minutes of its own cases at 23:59: on first or back first, its range clear of theirs
function checkpoint(rows, seed = SEED) {
  const mine = shares(caseItems(rows), D, ["end", "ny"], seed), normal = shares(compareItems(rows, "normal"), D, ["end", "ny"], seed);
  const which = apart(mine.end.on, normal.end.on) ? "on" : apart(mine.end.back, normal.end.back) ? "back" : null;
  let held = 0;
  const years = RECENT_YEARS.map((y) => {
    const ys = rows.filter((r) => r.at >= y.from && r.at < y.to);
    if (!ys.length || !which) return { year: y.name, cases: ys.length, holds: null };
    const a = shares(caseItems(ys), D, ["end"], seed).end[which], b = shares(compareItems(ys, "normal"), D, ["end"], seed).end[which];
    const sign = Math.sign(mine.end[which].value - normal.end[which].value);
    const holds = Boolean(a && b && Math.sign(a.value - b.value) === sign);
    if (holds) held++;
    return { year: y.name, cases: ys.length, share: a && a.value, normal: b && b.value, holds };
  });
  return { differs: which, at15_30: apart(mine.ny.on, normal.ny.on) ? "on" : apart(mine.ny.back, normal.ny.back) ? "back" : null, normal: { end: normal.end, ny: normal.ny }, recentYears: years, heldIn: held, goesOn: Boolean(which && held >= 3) };
}

// three sample mornings, picked by a seed
function samples(rows, seed) {
  const r = rng(seed), left = [...rows], out = [];
  while (out.length < 3 && left.length) { const x = left.splice(Math.floor(r() * left.length), 1)[0]; out.push({ coin: x.coin, date: x.date, at: berlin(x.at), side: x.side }); }
  return out;
}

// first one way, then the other (the trader, 14 December: a reversal may go on a little first): of the cases that went
// on first, how many came back a quarter and a whole range inside by 23:59, and the other way round. And how many moved
// half a range both ways. Only describes: what came after is an outcome, never a condition
function bothWays(rows) {
  const first = (r) => r.out.races[D][0];
  const on = rows.filter((r) => first(r) === "on"), back = rows.filter((r) => first(r) === "back");
  const sh = (xs, f) => (xs.length ? r3(xs.filter(f).length / xs.length) : null);
  return {
    wentOnFirst: on.length, cameBackFirst: back.length,
    onThenBackQuarter: sh(on, (r) => r.out.reach.end.inside >= 0.25), onThenBackWhole: sh(on, (r) => r.out.reach.end.inside >= 1),
    backThenOnQuarter: sh(back, (r) => r.out.reach.end.beyond >= 0.25), backThenOnWhole: sh(back, (r) => r.out.reach.end.beyond >= 1),
    halfBothWays: sh(rows, (r) => r.out.reach.end.inside >= 0.5 && r.out.reach.end.beyond >= 0.5),
  };
}

// the sample of single mornings the report draws (LAB.md, In the report): 90 cases picked by a seed, each path's closes
// every 5 minutes from the touch, in Asia ranges with beyond the line up, the minute of 15:30 on it, and what came first
const SAMPLE_PATHS = 90;
function pathsOf(rows, seed) {
  const r = rng(seed), left = rows.filter((x) => x.closes && x.closes.length), out = [];
  while (out.length < SAMPLE_PATHS && left.length) {
    const x = left.splice(Math.floor(r() * left.length), 1)[0];
    out.push({ coin: x.coin, date: x.date, at: berlin(x.at), side: x.side, toNewYork: Math.round((clockOf(x.date).nyOpen - x.at) / MIN), first: answer(x.out, D, horizonsOf(x.out).end), closes: x.closes.map((c) => Math.round(c * 100) / 100) });
  }
  return out;
}

const q3 = (xs) => (xs.length ? { middle: r3(quantile(xs, 0.5)), half: [r3(quantile(xs, 0.25)), r3(quantile(xs, 0.75))], nineInTen: r3(quantile(xs, 0.9)) } : null);

// the splits named before the run (LOG.md, 13 December), each with its reason, and its groups
const SPLITS = [
  { key: "bias", reason: "The plan's default, your word of 13 December: the swing on the daily, the 4H and the 1H. With when all three point the touch's way, against when all three point the other way, mixed for the rest.", of: (r) => r.facts.bias },
  ...[["1d", "daily"], ["4h", "4H"], ["1h", "1H"]].map(([tf, w]) => ({ key: `swing ${w} alone`, reason: `Your notes of 5 December, each timeframe alone: the ${w} swing, the touch's way or the other way.`, of: (r) => (r.facts.tf[tf] ? (r.facts.tf[tf].swing === 1 ? "the touch's way" : r.facts.tf[tf].swing === -1 ? "the other way" : "none") : null) })),
  ...[["5m", "5m"], ["15m", "15m"], ["1h", "1H"], ["4h", "4H"], ["1d", "daily"]].map(([tf, w]) => ({ key: `EMAs ${w}`, reason: `Your notes of 5 December, the EMAs, on your card's timeframes: the line against the two EMAs of the ${w}.`, of: (r) => (r.facts.tf[tf] ? (r.facts.tf[tf].ema === 1 ? "beyond both, the touch's side" : r.facts.tf[tf].ema === -1 ? "behind both, the other side" : "between them") : null) })),
  { key: "board of levels", reason: "The plan's default: an alive level within half an Asia range beyond the line, the previous day or a liquidity level of the 15m, 1H or 4H.", of: (r) => (r.facts.board.half ? "a level near beyond" : "nothing near beyond") },
  { key: "higher timeframe level taken with the touch", reason: "Your notes of 5 December, a higher timeframe liquidity level: a 15m, 1H or 4H level within a tenth of the Asia range of the line, so the touch takes it too.", of: (r) => (["4h", "1h", "15m"].find((tf) => r.facts.levels[tf].status === "at the line") || "none") },
  { key: "previous day", reason: "The card's levels: where the previous exchange day's high or low stood at the touch.", of: (r) => r.facts.levels.prevDay.status },
  { key: "price at 08:00", only: "early", from8: true, reason: "The plan's default for Early Sweep: price still beyond the line at 08:00, or back inside. Known only at 08:00, so its race is read from 08:00 and from the price at 08:00, beside normal minutes taken at 08:00.", of: (r) => r.atLondonOpen },
];
// the board of levels one step nearer and one further: a quarter and a whole range
const BOARD_STEPS = [["a quarter", (r) => r.facts.board.quarter], ["a whole range", (r) => r.facts.board.whole]];

function groupOf(rows, label, seed) {
  const n = rows.length, days = daysOf(rows);
  if (n < MIN_CASES || days < MIN_DAYS) return { label, cases: n, days, shown: false };
  return { label, cases: n, days, shown: true, shares: shares(caseItems(rows), D, ["h1", "ny", "end"], seed), checkpoint: checkpoint(rows, seed), samples: samples(rows, seed) };
}

// what was different before a case that went on and one that came back, on the facts known at the touch
function differences(rows, seed) {
  const on = rows.filter((r) => answer(r.out, D, horizonsOf(r.out).end) === "on"), back = rows.filter((r) => answer(r.out, D, horizonsOf(r.out).end) === "back");
  const feats = [["bias", (r) => r.facts.bias], ...["5m", "15m", "1h", "4h", "1d"].flatMap((tf) => ["swing", "internal", "channel", "ema"].map((k) => [`${k} ${tf}`, (r) => (r.facts.tf[tf] ? r.facts.tf[tf][k] : null)])), ["board of levels", (r) => r.facts.board.half], ["previous day", (r) => r.facts.levels.prevDay.status]];
  const out = [];
  for (const [name, f] of feats) {
    const values = [...new Set(rows.map(f))].filter((v) => v != null);
    for (const v of values) {
      const a = luck(on.map((r) => ({ day: r.date, v: f(r) === v })), (xs) => xs.filter((x) => x.v).length / (xs.length || 1), { rounds: ROUNDS, seed });
      const b = luck(back.map((r) => ({ day: r.date, v: f(r) === v })), (xs) => xs.filter((x) => x.v).length / (xs.length || 1), { rounds: ROUNDS, seed: seed + 1 });
      if (!a || !b) continue;
      const A = { value: r3(a.value), low: r3(a.low), high: r3(a.high) }, B = { value: r3(b.value), low: r3(b.low), high: r3(b.high) };
      out.push({ fact: name, value: v, wentOn: A, cameBack: B, differs: apart(A, B) });
    }
  }
  return { wentOn: on.length, cameBack: back.length, facts: out.filter((x) => x.differs), checked: out.length };
}

// the year check: the other years must predict each year (paths.js yearCheck, read on this sheet's own race)
function yearCheck(rows, seed) {
  const by = new Map();
  for (const r of rows) { if (!by.has(r.year)) by.set(r.year, []); by.get(r.year).push(r); }
  const enough = [...by].filter(([, rs]) => rs.length >= 30 && daysOf(rs) >= 15).map(([y]) => y).sort();
  if (enough.length < 2) return { word: "too few to say", years: enough };
  const years = enough.map((y) => {
    const mine = by.get(y), rest = rows.filter((r) => r.year !== y);
    const cells = ["on", "back"].map((k) => {
      const a = luck(caseItems(rest).map(({ m, day }) => ({ day, v: answer(m, D, horizonsOf(m).end) })), share(k), { rounds: ROUNDS, seed, tail: 0.05 });
      const b = luck(caseItems(mine).map(({ m, day }) => ({ day, v: answer(m, D, horizonsOf(m).end) })), share(k), { rounds: ROUNDS, seed: seed + 1, tail: 0.05 });
      return a.low <= b.high + 1e-9 && b.low <= a.high + 1e-9;
    });
    const bands = ["m30", "h1", "end"].map((h) => {
      const others = rest.map((r) => r.out.at[h]).filter(Number.isFinite), own = mine.map((r) => r.out.at[h]).filter(Number.isFinite);
      if (others.length < 30 || own.length < 30) return null;
      const lo = quantile(others, 0.1), hi = quantile(others, 0.9), inside = own.filter((v) => v >= lo && v <= hi).length / own.length;
      return { at: h, inside: r3(inside), holds: Math.abs(inside - 0.8) <= 2 * Math.sqrt(0.16 / own.length) + 0.05 };
    }).filter(Boolean);
    return { year: y, cases: mine.length, days: daysOf(mine), cellsHeld: cells.filter(Boolean).length, holds: cells.every(Boolean) && bands.every((b) => b.holds), bands };
  });
  return { word: years.every((y) => y.holds) ? "confirmed" : "unstable", years };
}

const summer = (date) => new Intl.DateTimeFormat("en-GB", { timeZone: "Europe/Berlin", timeZoneName: "short" }).format(new Date(`${date}T12:00:00Z`)).includes("+2");

// one span of one setup
function read(rows, setup, seed) {
  const all = caseItems(rows);
  const mine = shares(all, D, HZ, seed);
  const comparisons = { normal: shares(compareItems(rows, "normal"), D, HZ, seed), move: shares(compareItems(rows, "move"), D, HZ, seed), level: shares(compareItems(rows, "level"), D, HZ, seed) };
  const counts = { normal: compareItems(rows, "normal").length, move: compareItems(rows, "move").length, level: compareItems(rows, "level").length };
  const stands = (k) => ["on", "back"].some((x) => apart(mine.end[x], comparisons[k].end[x]));
  // the New York open: the cases still undecided at 15:30, and what came first after it, beside normal minutes undecided then
  const undecided = (list) => list.filter(({ m }) => answer(m, D, horizonsOf(m).ny) === "neither" && m.after && m.after[D]);
  const afterOf = (list) => {
    const items = list.map(({ m, day }) => ({ day, v: m.after[D][0] }));
    return { cases: items.length, on: lk(items, "on", seed), back: lk(items, "back", seed + 1), unknown: r3(items.filter((x) => x.v === "unknown").length / (items.length || 1)), neither: r3(items.filter((x) => x.v === "neither").length / (items.length || 1)) };
  };
  const decided = (k) => rows.filter((r) => r.out.races[D][0] === k && r.beforeEnd != null).map((r) => r.beforeEnd);
  // the fan: the middle path and its bands every 15 minutes, while 30 paths or more are left
  const fan = [];
  for (let i = 0; ; i += 3) {
    const xs = rows.map((r) => r.closes[i]).filter(Number.isFinite);
    if (xs.length < 30) break;
    fan.push({ minute: i * 5, paths: xs.length, p10: r3(quantile(xs, 0.1)), p25: r3(quantile(xs, 0.25)), p50: r3(quantile(xs, 0.5)), p75: r3(quantile(xs, 0.75)), p90: r3(quantile(xs, 0.9)) });
  }
  const normalAt = Object.fromEntries(HZ.map((h) => { const xs = compareItems(rows, "normal").map(({ m }) => m.at[h]).filter(Number.isFinite); return [h, xs.length ? { p10: r3(quantile(xs, 0.1)), p50: r3(quantile(xs, 0.5)), p90: r3(quantile(xs, 0.9)) } : null]; }));
  const splits = SPLITS.filter((s) => !s.only || s.only === setup).map((s, i) => {
    // a split known only at 08:00 reads its race from 08:00 (step4.js from8), beside normal minutes at 08:00
    const base = s.from8 ? rows.filter((r) => r.from8).map((r) => ({ ...r, out: r.from8, compare: { ...r.compare, normal: r.compare.normal8 || [] } })) : rows;
    const groups = new Map();
    for (const r of base) { const g = s.of(r); if (g == null) continue; if (!groups.has(g)) groups.set(g, []); groups.get(g).push(r); }
    return { split: s.key, reason: s.reason, readFrom: s.from8 ? "08:00" : "the touch", groups: [...groups].sort((a, b) => b[1].length - a[1].length).map(([g, rs]) => groupOf(rs, String(g), seed + 10 * i)) };
  });
  const boardSteps = BOARD_STEPS.map(([w, f], i) => ({ distance: w, groups: [groupOf(rows.filter(f), "a level near beyond", seed + 100 + i), groupOf(rows.filter((r) => !f(r)), "nothing near beyond", seed + 200 + i)] }));
  const view = (rs, s) => (rs.length ? { cases: rs.length, days: daysOf(rs), shares: shares(caseItems(rs), D, ["ny", "end"], s) } : { cases: 0 });
  const oneEach = (() => { const r = rng(seed), by = new Map(); for (const x of rows) { if (!by.has(x.date)) by.set(x.date, []); by.get(x.date).push(x); } return [...by.values()].map((xs) => xs[Math.floor(r() * xs.length)]); })();
  const whole = checkpoint(rows, seed);
  const shown = splits.flatMap((s) => s.groups.filter((g) => g.shown).map((g) => ({ split: s.split, ...g })));
  const flags = [];
  for (const g of [{ split: "all cases", label: "all", shares: mine }, ...shown]) for (const h of Object.keys(g.shares)) for (const k of ["on", "back"]) if (g.shares[h][k] && g.shares[h][k].value > LOOK_ABOVE) flags.push(`${g.split}, ${g.label}: ${k === "on" ? "on beyond" : "back inside"} first ${HZ_WORDS[h]} in ${Math.round(g.shares[h][k].value * 100)} of 100. Look for a leak first.`);
  if (!stands("normal")) flags.push("A normal minute shows the same shares as all the cases: the touch alone says nothing there.");
  const yc = yearCheck(rows, seed);
  if (yc.word === "unstable") flags.push("The year check says unstable.");
  return {
    cases: rows.length, days: daysOf(rows), markets: new Set(rows.map((r) => r.coin)).size,
    whichCameFirst: mine,
    steps: Object.fromEntries(STEPS.map((d) => [d, shares(all, d, ["ny", "end"], seed)])),
    comparisons: { counts, ...comparisons, standsApartFrom: { normal: stands("normal"), move: stands("move"), level: stands("level") }, moveExplains: stands("normal") && !stands("move"), lineAddsNothing: !stands("level") },
    checkpoint1: { all: whole, groupsThatGoOn: shown.filter((g) => g.checkpoint.goesOn).map((g) => `${g.split}: ${g.label}`) },
    howFar: { beyond: { by15_30: q3(rows.map((r) => r.out.reach.ny.beyond)), by23_59: q3(rows.map((r) => r.out.reach.end.beyond)) }, inside: { by15_30: q3(rows.map((r) => r.out.reach.ny.inside)), by23_59: q3(rows.map((r) => r.out.reach.end.inside)) } },
    newYorkOpen: { cases: afterOf(undecided(all)), normal: afterOf(undecided(compareItems(rows, "normal"))) },
    stop: { beyondBeforeComingBack: q3(decided("back")), insideBeforeGoingOn: q3(decided("on")) },
    bothWays: bothWays(rows),
    fan, normalAt,
    paths: pathsOf(rows, seed + 900),
    splits, boardSteps,
    differences: differences(rows, seed),
    yearCheck: yc,
    views: { oneMarketEachMorning: view(oneEach, seed), bitcoinAlone: view(rows.filter((r) => r.coin === "BTC"), seed), summer: view(rows.filter((r) => summer(r.date)), seed), winter: view(rows.filter((r) => !summer(r.date)), seed), weekends: view(rows.filter((r) => r.weekend), seed), weekdays: view(rows.filter((r) => !r.weekend), seed) },
    lookAt: flags,
  };
}

// Early Sweep is read from 08:00 (LAB.md Step 2, the path of Early Sweep, and the family card: the touch is context, the
// clock starts at the London open). From the line: the clock from 08:00, the distances from the taken line. From the
// alert: from the price at 08:00, the first moment a trade can be taken. Beside it, normal minutes taken at 08:00 on the
// same days. The same move and the line that means nothing are read at the touch only, so they are left out here
function atEight(r) {
  if (!r.out) return r;
  if (!r.from8Line || !r.from8) return { ...r, out: null, skip: r.skip || "no candle at 08:00" };
  const n8 = r.compare.normal8 || [];
  return { ...r, touchOut: r.out, out: r.from8Line, closes: r.closes8 || [], beforeEnd: r.beforeEnd8 == null ? null : r.beforeEnd8, alert: r.from8, compare: { ...r.compare, normal: n8, normalA: n8, move: [], level: [], levelA: [] } };
}

const clean = (r) => r.out && r.side && !r.tags.includes("thin") && !r.tags.includes("young");

// the reading from the alert (step4.js): each case and each comparison from the 5m close where it is known, from the
// price then. The fan and the stop's distances are the line's, so they are read from the line only
const fromAlert = (rows) => rows.filter((r) => r.alert).map((r) => ({ ...r, out: r.alert, closes: [], beforeEnd: null, compare: { ...r.compare, normal: r.compare.normalA || [], level: r.compare.levelA || [] } }));

// both readings of one span. Checkpoint 1 is the plan's, read from the line. The groups that pass from the alert too
// are listed beside it, as a warning only (your word of 14 December, LOG.md)
function both(rows, setup, seed) {
  const line = read(rows, setup, seed), alert = read(fromAlert(rows), setup, seed + 500);
  const passes = (x) => new Set(x.checkpoint1.groupsThatGoOn);
  const a = passes(line), b = passes(alert);
  return {
    fromTheLine: line, fromTheAlert: alert,
    checkpoint1: { allCasesGoOn: line.checkpoint1.all.goesOn, groupsThatGoOn: [...a], warning: { allCasesFromTheAlert: alert.checkpoint1.all.goesOn, groupsAlsoFromTheAlert: [...a].filter((g) => b.has(g)), onlyFromTheLine: [...a].filter((g) => !b.has(g)) } },
  };
}

// board line 4.1: normal minutes of the same hours, cut in two halves at random by day, must show the same shares
function meaningless(rows, seed) {
  const items = rows.flatMap((r) => r.compare.normal.map((m) => ({ m, day: r.date })));
  const days = [...new Set(items.map((x) => x.day))], r = rng(seed), half = new Set(days.filter(() => r() < 0.5));
  const a = shares(items.filter((x) => half.has(x.day)), D, HZ, seed), b = shares(items.filter((x) => !half.has(x.day)), D, HZ, seed + 7);
  const cells = HZ.flatMap((h) => ["on", "back"].map((k) => ({ at: HZ_WORDS[h], first: k, one: a[h][k], other: b[h][k], same: !apart(a[h][k], b[h][k]) })));
  return { moments: items.length, days: days.length, cells, holds: cells.every((c) => c.same) };
}

function main(argv) {
  const file = argv.includes("--cases") ? argv[argv.indexOf("--cases") + 1] : path.join(DATA_HOME, "lab", "runs", "4-cases.jsonl");
  const dir = argv.includes("--dir") ? argv[argv.indexOf("--dir") + 1] : path.join(DATA_HOME, "lab", "sheets");
  const rows = fs.readFileSync(file, "utf8").trim().split("\n").map((l) => JSON.parse(l));
  const st = stamp();
  const test41 = { sheet: "4.1 the question that means nothing", ...st, note: "Normal minutes of the setups' hours, cut in two halves at random by day. Their shares must not differ: else the method itself makes differences.", all: meaningless(rows.filter(clean), SEED), bySetup: {} };
  for (const [box, name] of Object.entries(SETUPS)) {
    const mine = rows.filter((r) => r.box === box).map((r) => (box === "early" ? atEight(r) : r));
    const used = mine.filter(clean);
    const recent = used.filter((r) => r.at >= RECENT_FROM);
    test41.bySetup[name] = meaningless(used, SEED + 1);
    const sheet = {
      sheet: `4 what price did after ${name}`, setup: name, ...st,
      note: "The facts half of the Study days. In Asia ranges from the line, beyond the line counted up. A quarter of the range on beyond, or a quarter back inside: which came first. A minute that reached both is order unknown. Every share with its range of luck from whole days. Groups under 100 cases on 50 days are not shown.",
      counted: { inTheBox: mine.length, used: used.length, noSide: mine.filter((r) => r.skip === "no side").length, holeAfterTheTouch: mine.filter((r) => r.unclean).length, thin: mine.filter((r) => r.out && r.tags.includes("thin")).length, young: mine.filter((r) => r.out && r.tags.includes("young")).length, rangeDiffers: mine.filter((r) => r.skip && r.skip.startsWith("the range")).length },
      whole: both(used, box, SEED),
      recent: both(recent, box, SEED + 1000),
    };
    const out = path.join(dir, `4-${box}.json`);
    fs.writeFileSync(`${out}.tmp`, JSON.stringify(sheet, null, 1) + "\n");
    fs.renameSync(`${out}.tmp`, out);
    for (const [k, w] of Object.entries({ "from the line": sheet.whole.fromTheLine, "from the alert": sheet.whole.fromTheAlert })) {
      process.stdout.write(`${name}, ${k}: ${w.cases} cases on ${w.days} days. At 23:59 on ${w.whichCameFirst.end.on.value}, back ${w.whichCameFirst.end.back.value}. Normal on ${w.comparisons.normal.end.on.value}, same move on ${w.comparisons.move.end.on ? w.comparisons.move.end.on.value : "not read"}, meaningless line on ${w.comparisons.level.end.on ? w.comparisons.level.end.on.value : "not read"}. Checkpoint 1: ${w.checkpoint1.all.goesOn ? "goes on" : "not on its own"}, groups: ${w.checkpoint1.groupsThatGoOn.length}. Year check: ${w.yearCheck.word}. Look at: ${w.lookAt.length}\n`);
    }
    const c1 = sheet.whole.checkpoint1;
    process.stdout.write(`${name}, Checkpoint 1 (from the line): all cases ${c1.allCasesGoOn ? "go on" : "do not go on"}, groups that go on: ${c1.groupsThatGoOn.length}. Warning, from the alert: all cases ${c1.warning.allCasesFromTheAlert ? "go on" : "do not go on"}, groups that hold there too: ${c1.warning.groupsAlsoFromTheAlert.join(", ") || "none"}\n`);
  }
  fs.writeFileSync(path.join(dir, "4.1-meaningless.json"), JSON.stringify(test41, null, 1) + "\n");
  process.stdout.write(`4.1: ${test41.all.holds ? "holds" : "DIFFERS"}, ${Object.entries(test41.bySetup).map(([k, v]) => `${k} ${v.holds ? "holds" : "differs"}`).join(", ")}\n`);
}

if (require.main === module) main(process.argv.slice(2));

module.exports = { bothWays, atEight, answer, horizonsOf, shares, checkpoint, read, both, fromAlert, meaningless, clean, SPLITS };
