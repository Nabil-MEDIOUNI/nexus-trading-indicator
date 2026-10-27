// The engine's reading of one trading day's levels (item s1.3, the level ledger audit rerun on 2020 data). It rebuilds the
// audit's mine_levels.js, which was never committed: every level the system reads on a New York trading day, with its price and
// birth from the engine's own builders and its first 1m touch from the one ledger (engine/level-ledger.js). It prints the same
// rows as the independent calculator (research/audit/check/second_calc.py) so the two can be compared level by level.
//   node cockpit/research/autopsy/09_concepts/01_audit/ledger_2020_mine.js COIN YYYY-MM-DD [DAYS_AFTER=10]   -> JSON on stdout
// Where each level comes from:
//   asia, london, nyam, nypm   engine/killzone-setups.js sessionBoxes on the 5m candles (price the box's high or low, born its end)
//   pday                       yesterday's whole range, its Asia box open to its New York PM box end, as engine/session-edge2.js days
//   utcday                     engine/killzone-setups.js dayLevels (the previous UTC day), born at its midnight
//   h4                         the six 4H aggregate candles of the UTC day, born at each close, as engine/features.js reads p4h and p4l
//   week                       the previous week's aggregate candle (Monday 00:00 UTC), born at its close, as features.js reads pwh and pwl
// The touch: ledger(b5, minutes).touch(price, high, born), the first 1m candle at or after the birth whose wick reaches the level,
// searched up to UTC midnight after the day plus DAYS_AFTER. The history is opened read only and never written.
"use strict";
const { DatabaseSync } = require("node:sqlite");
const path = require("path");
const T = require(path.join(__dirname, "..", "..", "..", "..", "tools", "find-setups.js"));
const K = require(path.join(__dirname, "..", "..", "..", "..", "engine", "killzone-setups.js"));
const M = require(path.join(__dirname, "..", "..", "..", "..", "engine", "market.js"));
const LG = require(path.join(__dirname, "..", "..", "..", "..", "engine", "level-ledger.js"));

const MIN = 60000, HOUR = 60 * MIN, DAY = 24 * HOUR;
const [coin, day, after = "10"] = process.argv.slice(2);
if (!coin || !day) { console.error("usage: node ledger_2020_mine.js COIN YYYY-MM-DD [DAYS_AFTER]"); process.exit(2); }
const D = Date.parse(day + "T00:00:00Z");
const until = D + (1 + Number(after)) * DAY;
const iso = (t) => (t == null ? null : new Date(t).toISOString().slice(0, 19) + "Z");
const nyDate = (t) => new Date(t - M.nyOffsetHours(t) * HOUR).toISOString().slice(0, 10);
const dateOf = (t) => new Date(t).toISOString().slice(0, 10);
const prev = dateOf(D - DAY);

const db = new DatabaseSync(T.HISTORY, { readOnly: true });
const b5 = T.load(db, coin, "5m", D - 9 * DAY, until);
const m1 = db.prepare("SELECT t, o, h, l, c, v FROM m1 WHERE pair=? AND t>=? AND t<? ORDER BY t");
const minutes = (a, z) => m1.all(coin, a, z).map((r) => ({ time: r.t, open: r.o, high: r.h, low: r.l, close: r.c, volume: r.v }));
const L = LG.ledger(b5, minutes);

const out = [];
function emit(kind, owner, high, low, highAt, lowAt, born) {
  for (const [side, price, made] of [["high", high, highAt], ["low", low, lowAt]]) {
    const touched = born < until ? L.touch(price, side === "high", born) : null;
    out.push({ coin, kind: `${kind}_${side}`, owner, price, made_at: made, made_at_iso: iso(made), born_at: born, born_at_iso: iso(born), touched_at: touched, touched_at_iso: iso(touched) });
  }
}

// the sessions of the trading day: Asia starts the evening before (its New York date is the day before), the others on the day
const boxes = K.sessionBoxes(b5);
const KIND = { Asia: "asia", London: "london", NYAM: "nyam", NYPM: "nypm" };
const ownDay = (x) => (x.key === "Asia" ? dateOf(Date.parse(nyDate(x.start) + "T00:00:00Z") + DAY) : nyDate(x.start));
for (const x of boxes) {
  if (!KIND[x.key] || ownDay(x) !== day) continue;
  emit(KIND[x.key], day, x.high, x.low, x.highAt, x.lowAt, x.end);
}

// yesterday's whole range, as session-edge2.js days(): the Asia box open to the New York PM box end of the previous trading day
const yAsia = boxes.find((x) => x.key === "Asia" && ownDay(x) === prev), yPM = boxes.find((x) => x.key === "NYPM" && ownDay(x) === prev);
if (yAsia && yPM) {
  const i0 = L.at(yAsia.start), i1 = L.at(yPM.end);
  let hi = -Infinity, lo = Infinity, hiAt = null, loAt = null;
  for (let i = i0; i < i1; i++) { if (b5[i].high > hi) { hi = b5[i].high; hiAt = b5[i].time; } if (b5[i].low < lo) { lo = b5[i].low; loAt = b5[i].time; } }
  if (i1 > i0) emit("pday", prev, hi, lo, hiAt, loAt, yPM.end);
}

// the previous UTC day
const d = K.dayLevels(b5).find((q) => q.day === D - DAY);
if (d) emit("utcday", prev, d.high, d.low, d.day, d.day, D);

// the six 4H candles of the UTC day, born at their close
for (const c of T.load(db, coin, "4h", D, D + DAY)) emit("h4", iso(c.time), c.high, c.low, c.time, c.time, c.time + 4 * HOUR);

// the previous week, Monday 00:00 UTC to Monday 00:00 UTC, born at its close
const monday = D - ((new Date(D).getUTCDay() + 6) % 7) * DAY;
for (const c of T.load(db, coin, "1w", monday - 7 * DAY, monday)) emit("week", dateOf(c.time), c.high, c.low, c.time, c.time, c.time + 7 * DAY);

db.close();
process.stdout.write(JSON.stringify(out, null, 1) + "\n");
