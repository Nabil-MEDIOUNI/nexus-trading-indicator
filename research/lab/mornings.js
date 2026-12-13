// The lab's reading of a morning (LAB.md Step 1): the Asia high and low, the London open, the minute each Asia line was first
// taken, the previous day by two clocks and the previous 4H candle at the London open. Read twice: once by the engine
// (engine/map-events.js on 1m candles, engine/market.js for the clock) and once from the 1m candles alone, with the clock
// worked out by the time zone database of Node (Intl), so neither reading leans on the other.
//
// Read only: the history opens with readOnly. No outcome is read: nothing after the first take is printed.
//
//   node research/lab/mornings.js COIN@UTC-MOMENT ...  [--out FILE]
//     COIN@UTC-MOMENT  a coin and a moment of the morning, as the chart's address gives it: BTC@2026-12-10T05:04Z
//     --out FILE       the sheet as JSON (the report builder reads it)
//
// Taken has two readings, and both are printed: "at" (a 1m candle reaches the line, a price at the line takes it, his word
// of 5 December) and "beyond" (a price beyond the line). The engine's reading is printed beside them: it took a line only
// beyond it until 13 December 2026, and at the price since (research/ideas/london/FAMILY-CARD.md, item 1). The sheet of
// 1.4 saved before that day shows the engine beyond.
"use strict";

const fs = require("fs");
const path = require("path");
const { DatabaseSync } = require("node:sqlite");
const ROOT = path.join(__dirname, "..", "..");
const MAP = require(path.join(ROOT, "cockpit/engine/map-events.js"));
const MARKET = require(path.join(ROOT, "cockpit/engine/market.js"));
const { HISTORY_DB } = require(path.join(ROOT, "cockpit/tools/data-home.js"));

const MIN = 60000, HOUR = 3600000, DAY = 86400000;

// ---- the clock from the time zone database alone
const FORMATS = new Map(); // one formatter a zone: building one is far slower than using it
function zoneParts(t, zone) {
  let f = FORMATS.get(zone);
  if (!f) { f = new Intl.DateTimeFormat("en-GB", { timeZone: zone, hourCycle: "h23", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit" }); FORMATS.set(zone, f); }
  const p = Object.fromEntries(f.formatToParts(new Date(t)).map((x) => [x.type, x.value]));
  return { date: `${p.year}-${p.month}-${p.day}`, h: +p.hour, m: +p.minute };
}
// the UTC instant of a wall clock time in a zone (searched minute by minute around a guess: exact, and no DST maths of ours)
function zoneInstant(date, h, m, zone, skipped = false) {
  const guess = Date.parse(`${date}T${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}:00Z`);
  for (let off = -14 * 60; off <= 14 * 60; off += 15) {
    const t = guess - off * MIN, p = zoneParts(t, zone);
    if (p.date === date && p.h === h && p.m === m) return t;
  }
  // a wall time in the hour the clocks skip (New York, 02:00 on the day it moves forward) does not exist: the session starts
  // at the first minute after the skip, as engine/market.js starts it. That minute is the one the same wall time an hour
  // later names
  if (!skipped) return zoneInstant(date, h + 1, m, zone, true);
  throw new Error(`no instant for ${date} ${h}:${m} in ${zone}`);
}
const berlin = (t) => { const p = zoneParts(t, "Europe/Berlin"); return `${p.date} ${String(p.h).padStart(2, "0")}:${String(p.m).padStart(2, "0")}`; };
const shiftDate = (date, days) => new Date(Date.parse(date + "T00:00:00Z") + days * DAY).toISOString().slice(0, 10);

function m1(db, coin, from, to) {
  return db.prepare("SELECT t, o, h, l, c FROM m1 WHERE pair=? AND t>=? AND t<? ORDER BY t").all(coin, from, to)
    .map((r) => ({ time: r.t, open: r.o, high: r.h, low: r.l, close: r.c }));
}
function agg(db, coin, tf, from, to) {
  return db.prepare("SELECT t, o, h, l, c FROM agg WHERE pair=? AND tf=? AND t>=? AND t<? ORDER BY t").all(coin, tf, from, to)
    .map((r) => ({ time: r.t, open: r.o, high: r.h, low: r.l, close: r.c }));
}
const hiLo = (bars) => bars.length ? { high: Math.max(...bars.map((b) => b.high)), low: Math.min(...bars.map((b) => b.low)), candles: bars.length } : null;

// the first minute at or after `from` that takes a line: "at" reaches it, "beyond" passes it
function firstTake(bars, from, line, side, mode, to = Infinity) {
  for (const b of bars) {
    if (b.time < from) continue;
    if (b.time >= to) return null;
    const hit = side === "high" ? (mode === "at" ? b.high >= line : b.high > line) : (mode === "at" ? b.low <= line : b.low < line);
    if (hit) return b.time;
  }
  return null;
}
const boxOf = (t, londonOpen, lateFrom, nyAm) => t == null ? "not taken by 15:30" : t < londonOpen ? "before 08:00 (Early)" : t < lateFrom ? "London (London)" : t < nyAm ? "after 11:00 (Late)" : "after the NY AM open";

function morning(db, coin, moment) {
  const day = zoneParts(moment, "Europe/Berlin").date; // his Berlin day
  // ---- the clock, from Intl alone: Asia is 20:00 to 24:00 New York, the night before; London opens 02:00 New York
  const nyDay = zoneParts(zoneInstant(day, 12, 0, "Europe/Berlin"), "America/New_York").date;
  const asiaFrom = zoneInstant(shiftDate(nyDay, -1), 20, 0, "America/New_York");
  const asiaTo = zoneInstant(nyDay, 0, 0, "America/New_York");
  const londonOpen = zoneInstant(nyDay, 2, 0, "America/New_York");
  const lateFrom = zoneInstant(nyDay, 5, 0, "America/New_York");
  const nyAm = zoneInstant(nyDay, 9, 30, "America/New_York");
  
  // the candles end at the NY AM open, the end of the family's window: nothing after it is read (an outcome)
  const bars = m1(db, coin, asiaFrom - 4 * DAY, nyAm);
  const asiaBars = bars.filter((b) => b.time >= asiaFrom && b.time < asiaTo);
  const own = hiLo(asiaBars);
  const ownTakes = {};
  for (const side of ["high", "low"]) for (const mode of ["at", "beyond"]) {
    const t = firstTake(bars, asiaTo, own[side], side, mode, nyAm); // never past the window: what came after is an outcome
    ownTakes[`${side}-${mode}`] = t;
  }
  // the minutes Asia should hold, and the ones it does: a hole is a minute with no candle (a quiet minute or a silence)
  const asiaMinutes = (asiaTo - asiaFrom) / MIN;

  // ---- the engine: its session events on the same 1m candles, its clock (engine/market.js)
  const ev = MAP.events(bars, "1m");
  const sess = ev.find((e) => e.layer === "session" && e.kind === "session" && e.key === "Asia" && e.drawnAt >= asiaFrom - 60 * MIN && e.drawnAt < asiaTo);
  const engTaken = {};
  for (const side of ["high", "low"]) {
    const tk = sess && ev.find((e) => e.kind === "taken" && e.key === "Asia" && e.sessionStart === sess.drawnAt && e.side === side);
    engTaken[side] = tk ? tk.drawnAt : null;
  }
  const engine = sess ? { asiaFrom: sess.drawnAt, asiaLast: sess.end - MIN, high: sess.high, low: sess.low, highAt: sess.highAt, lowAt: sess.lowAt, knownAt: sess.knownAt, taken: engTaken } : null;
  const engLondon = bars.find((b) => b.time >= asiaTo && MARKET.sessionOf(b.time) === "London");

  // ---- the previous day, by two clocks, and the previous 4H candle at the London open
  const berlinPrev = hiLo(m1(db, coin, zoneInstant(shiftDate(day, -1), 0, 0, "Europe/Berlin"), zoneInstant(day, 0, 0, "Europe/Berlin")));
  const utcDayOfOpen = Math.floor(londonOpen / DAY) * DAY;
  const utcPrev = hiLo(m1(db, coin, utcDayOfOpen - DAY, utcDayOfOpen));
  const h4OfOpen = Math.floor(londonOpen / (4 * HOUR)) * 4 * HOUR;
  const prev4h = hiLo(m1(db, coin, h4OfOpen - 4 * HOUR, h4OfOpen));
  // the engine's own: the last closed 1d and 4h candle of the stored higher timeframes known at the London open
  const lastClosed = (tf, len) => { const r = agg(db, coin, tf, londonOpen - 3 * len, londonOpen).filter((b) => b.time + len <= londonOpen); return r[r.length - 1] || null; };
  const d1 = lastClosed("1d", DAY), h4 = lastClosed("4h", 4 * HOUR);

  return {
    coin, moment, momentBerlin: berlin(moment), day,
    clock: { asiaFrom: berlin(asiaFrom), asiaTo: berlin(asiaTo), londonOpen: berlin(londonOpen), lateFrom: berlin(lateFrom), nyAmOpen: berlin(nyAm), engineLondonFirstCandle: engLondon ? berlin(engLondon.time) : null },
    asia: { candles: asiaBars.length, minutes: asiaMinutes, missing: asiaMinutes - asiaBars.length, own: { high: own.high, low: own.low }, engine: engine && { high: engine.high, low: engine.low, from: berlin(engine.asiaFrom), last: berlin(engine.asiaLast), knownAt: berlin(engine.knownAt) } },
    taken: {
      high: { at: ownTakes["high-at"] && berlin(ownTakes["high-at"]), beyond: ownTakes["high-beyond"] && berlin(ownTakes["high-beyond"]), engine: engine && engine.taken.high && berlin(engine.taken.high), box: boxOf(ownTakes["high-at"], londonOpen, lateFrom, nyAm) },
      low: { at: ownTakes["low-at"] && berlin(ownTakes["low-at"]), beyond: ownTakes["low-beyond"] && berlin(ownTakes["low-beyond"]), engine: engine && engine.taken.low && berlin(engine.taken.low), box: boxOf(ownTakes["low-at"], londonOpen, lateFrom, nyAm) },
    },
    previousDay: {
      berlinDay: berlinPrev && { day: shiftDate(day, -1), high: berlinPrev.high, low: berlinPrev.low },
      exchangeDay: utcPrev && { day: new Date(utcDayOfOpen - DAY).toISOString().slice(0, 10) + " UTC", high: utcPrev.high, low: utcPrev.low, engine1d: d1 && { high: d1.high, low: d1.low } },
    },
    previous4h: prev4h && { from: berlin(h4OfOpen - 4 * HOUR), to: berlin(h4OfOpen), high: prev4h.high, low: prev4h.low, engine4h: h4 && { from: berlin(h4.time), high: h4.high, low: h4.low } },
  };
}

function main(argv) {
  const out = argv.includes("--out") ? argv[argv.indexOf("--out") + 1] : null;
  const asks = argv.filter((a, i) => a.includes("@") && argv[i - 1] !== "--out");
  const db = new DatabaseSync(process.env.NEXUS_KRAKEN_DB || HISTORY_DB, { readOnly: true });
  const sheet = { sheet: "1.4 three mornings", ...require("./stamp.js").stamp(), history: process.env.NEXUS_KRAKEN_DB || HISTORY_DB, mornings: asks.map((a) => { const [coin, m] = a.split("@"); return morning(db, coin, Date.parse(m)); }) };
  if (out) { fs.mkdirSync(path.dirname(out), { recursive: true }); fs.writeFileSync(out, JSON.stringify(sheet, null, 1)); }
  process.stdout.write(JSON.stringify(sheet, null, 1) + "\n");
}

if (require.main === module) main(process.argv.slice(2));
module.exports = { morning, zoneInstant, zoneParts, firstTake };
