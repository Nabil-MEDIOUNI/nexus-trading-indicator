// Step 4 of LAB.md, the run: every case of the three setups on the facts half of the Study days, with the facts known
// at its touch (touch-facts.js), what price did after it to 23:59 (outcomes.js), and its three comparisons, each picked
// on the facts half of the Study days only:
//
//   a normal minute   the same market, the same minute of the setup's window on another day within 14 days (the same
//                     weekend or weekday), where no Asia line had been taken yet that day. Its path starts at that
//                     minute's open, measured in that day's Asia range
//   the same move     a 5m close of the same window within 14 days, no line taken yet, after a move of 30 minutes of the
//                     same sign and 0.75 to 1.25 times the case's own move to its 5m close
//   a line that means nothing  the case's own line moved by a seeded 25 to 75 percent of its Asia range, up or down, and
//                     the first minute of the setup's window that crosses it from below (from above for a low), after a
//                     like move. If its paths look the same, the Asia line adds nothing
//
// Each is read twice. From the line at the touch, as LAB.md writes the path. And from the alert: the 5m close where the
// case is known, from the price then, with the normal minutes and the meaningless lines read the same way (normalA,
// levelA, and the same move, which starts at a 5m close already). Read from the line, the minute of the touch is crossing
// a line while it moves, and a normal minute is not: that start alone makes a case go on more often.
// Up to three of each, picked by a seed. One line a case in runs/4-cases.jsonl. The sheets are made from it
// (step4-sheets.js). Read only: the history is opened read only, and Check and the exam year are never read past a touch.
//
//   node research/lab/step4.js [--coins BTC,ETH] [--out FILE]
"use strict";

const fs = require("fs");
const path = require("path");
const { DatabaseSync } = require("node:sqlite");
const ROOT = path.join(__dirname, "..", "..");
const { MARKETS } = require(path.join(ROOT, "cockpit/engine/markets.js"));
const { HISTORY_DB, DATA_HOME } = require(path.join(ROOT, "cockpit/tools/data-home.js"));
const SPLIT = require(path.join(ROOT, "cockpit/tools/history-split.js"));
const SIL = require(path.join(ROOT, "cockpit/engine/silences.js"));
const { rng } = require(path.join(ROOT, "cockpit/tools/paths.js"));
const { clocksOf } = require("./clocks.js");
const { halfOf } = require("./halves.js");
const { silencesIn } = require("./count.js");
const F = require("./touch-facts.js");
const O = require("./outcomes.js");

const MIN = 60000, M5 = 5 * MIN, DAY = 86400000;
const DISTANCES = [0.125, 0.25, 0.5];
const NEAR_DAYS = 14, PER = 3, LOOK = 6 * M5, SEED = 4;
const STEP = 5; // the path's closes kept every 5 minutes
const r3 = (x) => (x == null || !Number.isFinite(x) ? null : Math.round(x * 1000) / 1000);
const isoAdd = (d, n) => new Date(Date.parse(`${d}T12:00:00Z`) + n * DAY).toISOString().slice(0, 10);

// the price at a moment: the open of its own minute, or the close of the last minute before it. A quiet minute has no
// candle and is no hole (the family card), so the price then is the last one traded
function priceAt(bars, t) {
  let last = null;
  for (const b of bars) { if (b.time === t) return b.open; if (b.time > t) break; last = b; }
  return last ? last.close : null;
}

// the window of a setup on a day: [from, to)
const windowOf = (box, c) => (box === "early" ? [c.asia.to, c.london.from] : box === "london" ? [c.london.from, c.london.to] : [c.london.to, c.nyOpen]);

// one path measured: the races at each distance, the reach, the closes at the horizons
function measure(bars, from, side, line, range, c, touch) {
  const p = O.orient(bars.filter((b) => b.time >= from && b.time < c.dayEnd), side, line, range);
  if (!p || !p.length) return null;
  const races = {};
  for (const d of DISTANCES) { const r = O.race(p, d, d, touch); races[d] = [r.first, r.t == null ? null : (r.t - from) / MIN]; }
  const closeAt = (t) => { let k = -1; for (let i = 0; i < p.length && p[i].t < t; i++) k = i; return k < 0 ? null : r3(p[k].close); };
  // after the New York open: the same race from 15:30, for a case still undecided then
  const ny = p.filter((m) => m.t >= c.nyOpen);
  const after = {};
  if (ny.length) for (const d of DISTANCES) { const r = O.race(ny, d, d, false); after[d] = [r.first, r.t == null ? null : (r.t - c.nyOpen) / MIN]; }
  return {
    races, after,
    reach: { ny: O.reach(p, c.nyOpen), end: O.reach(p, c.dayEnd) },
    at: { m30: closeAt(from + 30 * MIN), h1: closeAt(from + 60 * MIN), h3: closeAt(from + 180 * MIN), ny: closeAt(c.nyOpen), end: closeAt(c.dayEnd) },
    minutes: p.length,
    path: p,
  };
}
const slim = (m, start, date) => m && { start, date, races: m.races, after: m.after, reach: { ny: { beyond: r3(m.reach.ny.beyond), inside: r3(m.reach.ny.inside) }, end: { beyond: r3(m.reach.end.beyond), inside: r3(m.reach.end.inside) } }, at: m.at, minutes: m.minutes };

function main(argv) {
  const pick = argv.includes("--coins") ? argv[argv.indexOf("--coins") + 1].split(",") : null;
  const out = argv.includes("--out") ? argv[argv.indexOf("--out") + 1] : path.join(DATA_HOME, "lab", "runs", "4-cases.jsonl");
  const split = SPLIT.load(), examFrom = Date.parse(split.exam.from);
  const db = new DatabaseSync(process.env.NEXUS_KRAKEN_DB || HISTORY_DB, { readOnly: true });
  const map = JSON.parse(fs.readFileSync(path.join(DATA_HOME, "lab", "sheets", "3-map.json"), "utf8"));
  const col = Object.fromEntries(map.columns.map((k, i) => [k, i]));
  const say = (s) => process.stdout.write(`${new Date().toISOString().slice(11, 19)} ${s}\n`);

  // the map's mornings of each market, by date: every morning's box and touch, to know when a line was first taken
  const days = new Map();
  for (const r of map.rows) {
    const coin = r[col.coin];
    if (!days.has(coin)) days.set(coin, new Map());
    days.get(coin).set(r[col.date], { box: r[col.box], side: r[col.side], at: r[col.at], tags: r[col.tags] ? r[col.tags].split("|") : [], range: r[col.range], atLondonOpen: r[col.atLondonOpen], weekend: r[col.weekend] === 1, part: r[col.part] });
  }
  const facts = (d) => halfOf(d, split) === "facts";

  // the exchange's silences, once
  const times = (coin) => db.prepare("SELECT t FROM m1 WHERE pair=? ORDER BY t").all(coin).map((r) => r.t);
  const btc = times("BTC"), eth = times("ETH");
  const silences = SIL.silencesOfBoth(btc, eth, btc[0], btc[btc.length - 1] + MIN).sort((a, b) => a[0] - b[0]);
  const longest = Math.max(0, ...silences.map(([a, b]) => b - a));
  const silent = (a, b) => silencesIn(silences, a, b, longest).length > 0;
  say(`silences: ${silences.length}`);

  fs.mkdirSync(path.dirname(out), { recursive: true });
  const tmp = `${out}.${process.pid}.tmp`;
  const fd = fs.openSync(tmp, "w");
  const q = db.prepare("SELECT t, o, h, l, c FROM m1 WHERE pair=? AND t>=? AND t<? ORDER BY t");
  const total = { cases: 0, unclean: 0, noSide: 0, rangeDiffers: 0 };

  for (const m of MARKETS) {
    if (pick && !pick.includes(m.coin)) continue;
    const mine = days.get(m.coin);
    if (!mine) continue;
    const list = [...mine].filter(([d, x]) => x.part === "study" && facts(d) && ["early", "london", "late"].includes(x.box)).sort((a, b) => (a[0] < b[0] ? -1 : 1));
    if (!list.length) continue;
    const t0 = Date.now();
    const P = F.prepare(db, m.coin, examFrom);
    const prep = Date.now() - t0;
    const five = P.tf["5m"].bars, d1 = P.tf["1d"].bars;
    const cache = new Map();
    const barsOf = (d) => {
      if (!cache.has(d)) { const c = clocksOf(d); cache.set(d, q.all(m.coin, c.asia.from, c.dayEnd).map((r) => ({ time: r.t, open: r.o, high: r.h, low: r.l, close: r.c }))); }
      return cache.get(d);
    };
    const closeAt = (t) => { const i = F.lastClosed(five, M5, t); return i >= 0 && five[i].time + M5 === t ? five[i].close : null; };
    const moveAt = (t) => { const a = closeAt(t - LOOK), b = closeAt(t); return a && b ? (b - a) / a : null; };
    let n = 0;
    for (const [date, x] of list) {
      const c = clocksOf(date), rnd = rng(SEED + Date.parse(date) / DAY + m.coin.charCodeAt(0));
      for (const d of [...cache.keys()]) if (d < isoAdd(date, -NEAR_DAYS - 1)) cache.delete(d);
      const row = { coin: m.coin, date, box: x.box, side: x.side, at: x.at, tags: x.tags, weekend: x.weekend, atLondonOpen: x.atLondonOpen, year: Number(date.slice(0, 4)) };
      total.cases++;
      if (x.side == null) { total.noSide++; row.skip = "no side"; fs.writeSync(fd, JSON.stringify(row) + "\n"); continue; }
      const bars = barsOf(date);
      const asia = bars.filter((b) => b.time < c.asia.to);
      const high = Math.max(...asia.map((b) => b.high)), low = Math.min(...asia.map((b) => b.low)), range = high - low;
      if (Math.abs(range - x.range) > 1e-6 * Math.max(1, x.range)) { total.rangeDiffers++; row.skip = "the range differs from the map"; fs.writeSync(fd, JSON.stringify(row) + "\n"); continue; }
      const line = x.side === "high" ? high : low;
      row.range = range; row.rangePct = r3((range / low) * 100);
      // the facts known at the touch
      const pd = d1.find((b) => b.time === c.previousDay.from);
      row.facts = F.factsAt(P, { t: x.at, side: x.side, line, range, asiaFrom: c.asia.from, asiaTo: c.asia.to, prevDay: pd ? { high: pd.high, low: pd.low, to: c.previousDay.to } : null });
      // a hole after the touch: counted, not used
      if (silent(x.at, c.dayEnd)) { total.unclean++; row.unclean = true; fs.writeSync(fd, JSON.stringify(row) + "\n"); continue; }
      const me = measure(bars, x.at, x.side, line, range, c, true);
      if (!me) { total.noPath = (total.noPath || 0) + 1; row.skip = `no path: range ${range}, ${bars.filter((b) => b.time >= x.at).length} minutes after the touch`; fs.writeSync(fd, JSON.stringify(row) + "\n"); continue; }
      row.out = slim(me, x.at, date);
      // Early Sweep's split by price at 08:00 is known only at 08:00: its race is read from 08:00 and from the price at
      // 08:00, and set beside normal minutes taken at 08:00 (below). Read from the touch, or from the line, the split
      // would pick its groups by the outcome (a case still beyond at 08:00 often stood a quarter beyond already)
      if (x.box === "early") { const p8 = priceAt(bars, c.london.from); row.from8 = p8 != null ? slim(measure(bars, c.london.from, x.side, p8, range, c, false), c.london.from, date) : null; }
      // Early Sweep's own reading (LAB.md Step 2, the path of Early Sweep: it starts at 08:00, from the taken line). The
      // touch is context. Nothing can be traded before the London open, so its clock starts at 08:00, with its closes
      if (x.box === "early") {
        const m8 = measure(bars, c.london.from, x.side, line, range, c, false);
        row.from8Line = m8 ? slim(m8, c.london.from, date) : null;
        row.closes8 = m8 ? m8.path.filter((_, i) => i % STEP === 0).map((p) => r3(p.close)) : null;
        // how far price went the other way before the race from 08:00 was decided: the stop figures of Early Sweep
        row.beforeEnd8 = m8 ? r3(O.beforeEnd(m8.path, O.race(m8.path, 0.25, 0.25, false))) : null;
      }
      row.closes = me.path.filter((_, i) => i % STEP === 0).map((p) => r3(p.close));
      const r25 = O.race(me.path, 0.25, 0.25, true);
      row.beforeEnd = r3(O.beforeEnd(me.path, r25));
      const known = x.at - (x.at % M5) + M5;
      row.moveAt = r3(moveAt(known));
      // the reading from the alert: the 5m close where the case is known, from the price then. Every comparison is read
      // the same way (normalA, move, levelA), so no reading starts in a minute that is crossing a line
      const pk = closeAt(known);
      row.alert = pk ? slim(measure(bars, known, x.side, pk, range, c, false), known, date) : null;
      // the comparisons
      const [wFrom] = windowOf(x.box, c), off = x.at - wFrom, own = row.moveAt;
      const choose = (arr) => { const left = [...arr], got = []; while (got.length < PER && left.length) got.push(left.splice(Math.floor(rnd() * left.length), 1)[0]); return got; };
      const freeAt = (d, t) => { const y = mine.get(d); return y && facts(d) && y.part === "study" && y.range > 0 && !["no box", "unknown"].includes(y.box) && (y.at == null || y.at > t); };
      const normal = [], move = [], level = [], normalA = [], levelA = [];
      const near = [];
      for (let k = -NEAR_DAYS; k <= NEAR_DAYS; k++) if (k) { const d = isoAdd(date, k); if (mine.has(d) && facts(d) && mine.get(d).weekend === x.weekend) near.push(d); }
      for (const d of choose(near.filter((d) => { const cd = clocksOf(d), t = windowOf(x.box, cd)[0] + off; return freeAt(d, t) && !silent(t, cd.dayEnd); }))) {
        const cd = clocksOf(d), t = windowOf(x.box, cd)[0] + off, bs = barsOf(d), b0 = bs.find((b) => b.time === t);
        if (!b0) continue;
        const mm = measure(bs, t, x.side, b0.open, mine.get(d).range, cd, false);
        if (mm) normal.push(slim(mm, t, d));
        const tA = t - (t % M5) + M5, pA = closeAt(tA);
        if (pA && freeAt(d, tA)) { const ma = measure(bs, tA, x.side, pA, mine.get(d).range, cd, false); if (ma) normalA.push(slim(ma, tA, d)); }
      }
      if (own) {
        const like = [];
        for (const d of near) {
          const cd = clocksOf(d), [a, b] = windowOf(x.box, cd);
          for (let t = a - (a % M5) + M5; t < b; t += M5) {
            if (!freeAt(d, t)) break;
            const mv = moveAt(t);
            if (mv && Math.sign(mv) === Math.sign(own) && Math.abs(mv) >= 0.75 * Math.abs(own) && Math.abs(mv) <= 1.25 * Math.abs(own)) like.push([d, t]);
          }
        }
        for (const [d, t] of choose(like)) {
          const cd = clocksOf(d);
          if (silent(t, cd.dayEnd)) continue;
          const mm = measure(barsOf(d), t, x.side, closeAt(t), mine.get(d).range, cd, false);
          if (mm) move.push(slim(mm, t, d));
        }
        // a line that means nothing, on the case's own day
        const [a, b] = windowOf(x.box, c), took = new Set();
        for (let k = 0; k < 12 && took.size < PER; k++) {
          const u = (0.25 + 0.5 * rnd()) * (rnd() < 0.5 ? -1 : 1), L = line + u * range;
          let prev = null, hit = null;
          for (const bar of bars) {
            if (bar.time >= b) break;
            if (bar.time >= a && prev && (x.side === "high" ? prev.high < L && bar.high >= L : prev.low > L && bar.low <= L)) { hit = bar; break; }
            if (bar.time >= c.asia.to) prev = bar;
          }
          if (!hit) continue;
          const t5 = hit.time - (hit.time % M5) + M5, mv = moveAt(t5);
          if (!mv || Math.sign(mv) !== Math.sign(own) || Math.abs(mv) < 0.75 * Math.abs(own) || Math.abs(mv) > 1.25 * Math.abs(own) || took.has(hit.time)) continue;
          took.add(hit.time);
          const mm = measure(bars, hit.time, x.side, L, range, c, true);
          if (mm) level.push(slim(mm, hit.time, date));
          const tA = hit.time - (hit.time % M5) + M5, pA = closeAt(tA);
          if (pA) { const ma = measure(bars, tA, x.side, pA, range, c, false); if (ma) levelA.push(slim(ma, tA, date)); }
        }
      }
      row.compare = { normal, move, level, normalA, levelA };
      if (x.box === "early") {
        // normal minutes at 08:00: the same days as the normal minutes, at the London open, no line taken by then
        row.compare.normal8 = [];
        for (const m8 of normal) {
          const cd = clocksOf(m8.date), t = cd.london.from, bs = barsOf(m8.date), p0 = priceAt(bs, t);
          if (p0 == null || !freeAt(m8.date, t) || silent(t, cd.dayEnd)) continue;
          const mm = measure(bs, t, x.side, p0, mine.get(m8.date).range, cd, false);
          if (mm) row.compare.normal8.push(slim(mm, t, m8.date));
        }
      }
      fs.writeSync(fd, JSON.stringify(row) + "\n");
      n++;
    }
    say(`${m.coin}: ${list.length} cases, ${n} measured, prepared in ${Math.round(prep / 1000)} s, all in ${Math.round((Date.now() - t0) / 1000)} s`);
  }
  fs.closeSync(fd);
  fs.renameSync(tmp, out);
  say(`done: ${JSON.stringify(total)}`);
  db.close();
}

if (require.main === module) main(process.argv.slice(2));

module.exports = { priceAt, measure, windowOf, DISTANCES };
