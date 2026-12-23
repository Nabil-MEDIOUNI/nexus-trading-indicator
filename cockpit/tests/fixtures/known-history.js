// A made up history where every right answer is known (the old plan (git 118643b9^), phase 0). Each phase's deciding test
// stands on it and adds what it needs. Nothing here is the trader's: the days are planted market events, a session's low
// taken or left alone, a gap left open, at minutes fixed by the script below.
//
//   build(dir) -> { file, markets, from, to, days }
//     file      the sqlite history (the tables the Kraken history has: m1 and agg), read with NEXUS_KRAKEN_DB
//     from, to  the planted span: three weeks from Monday 8 January 2024, as moments (ms)
//     days      the answer key, one a market and a weekday of the span. Every moment in it is the start of a minute:
//       coin, start      the market, and the start of the day the script plants (01:00 Berlin)
//       berlinStart      the start of the Berlin day it falls in (00:00 Berlin, one hour before `start`)
//       kind             "taken"  London trades under the Asia low and comes back above it
//                        "near"   London turns in front of the Asia low without taking it
//                        "none"   London never comes near it, and leaves a 5m gap open on its way up
//       asiaLow, asiaHigh  the Asia session's range
//       low, high        the lowest and the highest price of the day
//       lowAt            the first minute whose low is the day's low
//       takenAt          the first minute whose low is under the Asia low (taken days, else null)
//       backAt           the first minute after the low that closes back above the Asia low (taken days, else null)
//       gap              { lo, hi, knownAt }: the 5m gap a "none" day leaves, known at the close of its third candle
//       evening          what the day plants late, for the tests of a plan (each price is the market's own, each moment
//                        the start of a minute):
//                          taken  { kind: "open away", at, from, to }   the minute `at` opens at `to`, away from the last
//                                 close `from`: a buy waiting between them fills at that open
//                          near   { kind: "fast", at, from, to }        one minute falls from `from` to `to`: an entry and a
//                                 stop between them are both reached in it
//                          none   { kind: "last minute", at, from, to } the last minute of the Berlin day (23:59) falls
//                                 from `from` to `to`
//
//   node known-history.js <dir>   builds it there and prints the same answer as JSON, for the server's tests
//
// A day also takes levels of the days before it, and every weekday takes Asia highs: the key above names only what is
// planted on purpose. tests/known-history.test.js checks the engine's whole list of taken levels against a second reading
// of the candles, so nothing a day takes is left unsaid.
//
// Every candle is built from its own minutes: a 5m candle is exactly its five 1m candles, with no made up wick, and a
// week starts on Monday as in the real history. In January the engine's Asia session (20:00 to 24:00 New York) is 02:00 to
// 06:00 Berlin and London (02:00 to 05:00 New York) is 08:00 to 11:00 Berlin. A taken day goes under its Asia low at 08:24
// Berlin, makes its low at 08:39 and closes back above the Asia low at 08:56. The evening's plants are at 22:00 Berlin
// (the open away), 22:40 (the fast minute) and 23:59 (the last minute).
"use strict";
const fs = require("fs");
const path = require("path");
const { DatabaseSync } = require("node:sqlite");

const MIN = 60000, HOUR = 60 * MIN, DAY = 24 * HOUR;
const FROM = Date.UTC(2024, 0, 8), DAYS = 21, TO = FROM + DAYS * DAY;
const MARKETS = { BTC: { base: 100, shift: 0 }, ETH: { base: 50, shift: 2 } };
const STEP = 0.05; // each day sits this much higher than the one before, so every day's Asia low is its own price
const KINDS = ["taken", "none", "near", "taken", "none"];
const TF = { "5m": 5 * MIN, "15m": 15 * MIN, "1h": HOUR, "4h": 4 * HOUR, "1d": DAY, "1w": 7 * DAY };
const BACK = { "5m": 60 * DAY, "15m": 80 * DAY, "1h": 150 * DAY, "4h": 700 * DAY, "1d": 700 * DAY, "1w": 700 * DAY };
const MONDAY = 4 * DAY; // the first Monday after the start of the clock: a week's candle starts there

// a day's path as offsets from its base, by minute of the script's day, straight lines between the points
const ASIA = [[0, 0], [60, 0], [120, 0.3], [180, -0.3], [240, 0.3], [300, 0], [420, 0]];
// two points at one minute are a jump: the minute before closes at the first, the minute itself opens at the second
const LONDON = {
  // the evening: at minute 1260 the price is 0.2 lower than the last close, then it comes back
  taken: [[460, -0.5], [485, -0.2], [720, 0.6], [1200, 0], [1260, 0], [1260, -0.2], [1320, 0]],
  // the evening: the minute 1300 falls 0.2, the next brings it back
  near: [[460, -0.25], [485, 0], [720, 0.4], [1200, 0], [1300, 0], [1301, -0.2], [1302, 0]],
  // one 5m candle (minute 600 to 605) carries the price from 0.15 to 0.55: the candles before and after it leave a gap.
  // The evening: the last minute of the Berlin day (1379) falls 0.08
  none: [[460, 0.1], [600, 0.15], [605, 0.55], [720, 0.6], [1200, 0], [1379, 0.04], [1380, -0.04]],
};
const pathOf = (kind) => ASIA.concat(LONDON[kind], [[1440, STEP]]);
const QUIET = [[0, 0], [360, 0.05], [720, 0], [1080, -0.05], [1440, STEP]]; // a weekend day: nothing planted on purpose

const isWeekday = (start) => { const d = new Date(start).getUTCDay(); return d !== 0 && d !== 6; };
function kindOf(coin, dayIndex) {
  const start = FROM + dayIndex * DAY;
  if (!isWeekday(start)) return null;
  let weekdays = 0;
  for (let i = 0; i < dayIndex; i++) if (isWeekday(FROM + i * DAY)) weekdays++;
  return KINDS[(weekdays + MARKETS[coin].shift) % KINDS.length];
}
// the path at a minute. At a jump: its value before it (`closing`, what the minute before closes at) or after it
function along(points, minute, closing) {
  for (let i = 1; i < points.length; i++) {
    const [a, x] = points[i - 1], [b, y] = points[i];
    if (a === b) continue; // a jump: the lines on its two sides give its two values
    if (minute < b || (closing && minute === b)) return x + ((y - x) * (minute - a)) / (b - a);
  }
  return points[points.length - 1][1];
}
// the price of a market at a moment: the planted days inside the span, a slow wave outside it that meets it at both ends
function price(coin, t, closing) {
  const m = MARKETS[coin];
  if (t < FROM) return m.base + 2 * Math.sin((t - FROM) / (37 * HOUR));
  if (t >= TO) return m.base + STEP * DAYS + 2 * Math.sin((t - TO) / (37 * HOUR));
  const dayIndex = Math.floor((t - FROM) / DAY), kind = kindOf(coin, dayIndex);
  return m.base + STEP * dayIndex + along(kind ? pathOf(kind) : QUIET, (t - FROM - dayIndex * DAY) / MIN, closing);
}
const round = (x) => Math.round(x * 1e6) / 1e6;
const minute = (coin, t) => { const o = round(price(coin, t)), c = round(price(coin, t + MIN, t + MIN < TO)); return { t, o, h: Math.max(o, c), l: Math.min(o, c), c }; };

// the answer key, written from the script by hand (the test checks each number against the minutes that were written)
function days() {
  const out = [];
  for (const coin of Object.keys(MARKETS)) {
    for (let i = 0; i < DAYS; i++) {
      const kind = kindOf(coin, i);
      if (!kind) continue;
      const start = FROM + i * DAY, base = MARKETS[coin].base + STEP * i, at = (m) => start + m * MIN;
      const row = { coin, start, berlinStart: start - HOUR, kind, asiaLow: round(base - 0.3), asiaHigh: round(base + 0.3), low: round(base - 0.3), high: round(base + 0.6), lowAt: at(179), takenAt: null, backAt: null, gap: null, evening: null };
      if (kind === "taken") {
        // down from 0 at minute 420 to -0.5 at minute 460: under -0.3 after minute 444, so the minute 444 closes under the
        // Asia low and the minute 459 ends at the low. Up to -0.2 by minute 485: above -0.3 from 476 and two thirds, so
        // the minute 476 is the first to close above it
        Object.assign(row, { low: round(base - 0.5), lowAt: at(459), takenAt: at(444), backAt: at(476) });
        row.evening = { kind: "open away", at: at(1260), from: round(base), to: round(base - 0.2) };
      } else if (kind === "near") {
        row.high = round(base + 0.4);
        row.evening = { kind: "fast", at: at(1300), from: round(base), to: round(base - 0.2) };
      } else {
        // the candle before the push ends at 0.15, the candle after it starts at 0.55: known when that third candle closes
        row.gap = { lo: round(base + 0.15), hi: round(base + 0.55), knownAt: at(610) };
        row.evening = { kind: "last minute", at: at(1379), from: round(base + 0.04), to: round(base - 0.04) };
      }
      out.push(row);
    }
  }
  return out;
}

function build(dir) {
  // a folder an older run left behind, under the same process number, can hold one already: never into that one
  let file = path.join(dir, "known-history.sqlite"); for (let i = 2; fs.existsSync(file); i++) file = path.join(dir, `known-history-${i}.sqlite`);
  const db = new DatabaseSync(file);
  db.exec("CREATE TABLE agg (pair TEXT, tf TEXT, t INTEGER, o REAL, h REAL, l REAL, c REAL, v REAL)");
  db.exec("CREATE TABLE m1 (pair TEXT, t INTEGER, o REAL, h REAL, l REAL, c REAL, v REAL)");
  const m1 = db.prepare("INSERT INTO m1 VALUES (?, ?, ?, ?, ?, ?, 1)"), agg = db.prepare("INSERT INTO agg VALUES (?, ?, ?, ?, ?, ?, ?, 1)");
  db.exec("BEGIN");
  for (const coin of Object.keys(MARKETS)) {
    for (let t = FROM - 2 * DAY; t < TO + DAY; t += MIN) { const b = minute(coin, t); m1.run(coin, b.t, b.o, b.h, b.l, b.c); }
    for (const [tf, ms] of Object.entries(TF)) {
      const shift = tf === "1w" ? MONDAY : 0;
      for (let t = Math.floor((FROM - BACK[tf] - shift) / ms) * ms + shift; t + ms <= TO + DAY; t += ms) {
        // inside the span a candle is its own minutes. Before it, the slow wave sampled every five minutes is enough
        const inside = t >= FROM - 2 * DAY, step = inside ? MIN : 5 * MIN;
        let h = -Infinity, l = Infinity;
        for (let u = t; u < t + ms; u += step) { const b = minute(coin, u); if (b.h > h) h = b.h; if (b.l < l) l = b.l; }
        const o = round(price(coin, t)), c = round(price(coin, t + ms, inside && t + ms < TO));
        agg.run(coin, tf, t, o, Math.max(h, o, c), Math.min(l, o, c), c);
      }
    }
  }
  db.exec("COMMIT");
  db.close();
  return { file, markets: Object.keys(MARKETS), from: FROM, to: TO, days: days() };
}

if (require.main === module) process.stdout.write(JSON.stringify(build(path.resolve(process.argv[2] || "."))));
module.exports = { build, days, price, FROM, TO, MIN, HOUR, DAY, TF };
