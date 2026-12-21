// The map of the London family (LAB.md Step 2, board line 2.3): the one rule that puts every morning of one market in one
// box, from the trader's answers of 12 and 13 December. A fact known at a candle's close: no outcome is read here.
//
//   no box     no whole Asia session: the market had not started, or the exchange was silent in Asia
//   unknown    a silence of the exchange between the Asia close and the touch (case D): left out, counted as a hole
//   inside     no Asia line touched by the New York AM open: no case
//   early      a line first touched from the Asia close to the London open: Early Sweep
//   london     a line first touched in the London session: London Sweep
//   late       a line first touched from the London close to the New York AM open: Late Sweep
//
// Taken: a 1m candle reaches the line. A price exactly at the line takes it (the trader's word of 5 December), and such a
// touch is tagged "at the line" so every tie with the chart is listed. The box is the minute of the touch: the candle that
// opens on the hour belongs to the later box. One case at most for a market and a day. The tags show a case apart and
// never drop it: weekend, thin (a quarter of the Asia range under 5 ticks), young (the market's first 90 days), late (the
// last hour of Late Sweep), both taken (the two lines before the London open), both sides (the other line later, to
// 23:59), no side (one candle took both lines). An Early Sweep says where price stood at the London open: still beyond
// the line, or back inside the box.
//
// The one reader decides at 5m closes: a touch is known at the close of its 5m candle, the alert leaves 40 seconds later.
// A touch known only when the window ends can have no trade.
"use strict";

const { clocksOf } = require("./clocks.js");

const MIN = 60000, M5 = 5 * MIN, DAY = 86400000;
const YOUNG_DAYS = 90, THIN_TICKS = 5;

const overlaps = (sil, a, b) => sil.some(([x, y]) => x < b && y > a);

// bars: 1m candles {time, open, high, low, close} in time order, from the Asia open to the end of the Berlin day at least
// date: the Berlin date of the morning. tick: the market's tick. firstTradeAt: the market's first stored minute.
// silences: the exchange's silences [[from, to]] (engine/silences.js)
function classify({ bars, date, tick, firstTradeAt, silences = [] }) {
  const c = clocksOf(date);
  const base = { date, weekend: c.weekend };
  const asia = bars.filter((b) => b.time >= c.asia.from && b.time < c.asia.to);
  if (firstTradeAt == null || firstTradeAt > c.asia.from || !asia.length) return { ...base, box: "no box", why: "the market had not started" };
  if (overlaps(silences, c.asia.from, c.asia.to)) return { ...base, box: "no box", why: "a silence of the exchange in Asia" };
  const high = Math.max(...asia.map((b) => b.high)), low = Math.min(...asia.map((b) => b.low));
  const lines = { high, low, range: high - low };

  let touch = null;
  for (const b of bars) {
    if (b.time < c.asia.to) continue;
    if (b.time >= c.nyOpen) break;
    if (overlaps(silences, c.asia.to, b.time + MIN)) return { ...base, ...lines, box: "unknown", why: "a silence of the exchange before the touch" };
    const hi = b.high >= high, lo = b.low <= low;
    if (hi || lo) { touch = { b, side: hi && lo ? null : hi ? "high" : "low" }; break; }
  }
  if (!touch) {
    if (overlaps(silences, c.asia.to, c.nyOpen)) return { ...base, ...lines, box: "unknown", why: "a silence of the exchange in the window" };
    return { ...base, ...lines, box: "inside" };
  }

  const t = touch.b.time, side = touch.side;
  const box = t < c.london.from ? "early" : t < c.london.to ? "london" : "late";
  const tags = [];
  if (c.weekend) tags.push("weekend");
  if (tick > 0 && (high - low) / 4 < THIN_TICKS * tick) tags.push("thin");
  if (t - firstTradeAt < YOUNG_DAYS * DAY) tags.push("young");
  if (box === "late" && t >= c.lateHour.from) tags.push("late");
  if (side === null) tags.push("no side");
  else {
    const line = side === "high" ? high : low;
    const far = side === "high" ? touch.b.high : touch.b.low;
    if (far === line) tags.push("at the line");
    const other = (b) => (side === "high" ? b.low <= low : b.high >= high);
    const later = bars.find((b) => b.time > t && b.time < c.dayEnd && other(b));
    if (later) tags.push(later.time < c.london.from && box === "early" ? "both taken" : "both sides");
  }

  const knownAt = Math.floor(t / M5) * M5 + M5;
  const out = { ...base, ...lines, box, side, at: t, knownAt, alertAt: knownAt + 40000, tradable: knownAt < c.nyOpen, tags };
  if (box === "early" && side !== null) {
    const before = bars.filter((b) => b.time < c.london.from && b.time >= t);
    const close = before.length ? before[before.length - 1].close : null;
    out.atLondonOpen = close == null ? null : (side === "high" ? close > high : close < low) ? "still beyond" : "back inside";
  }
  return out;
}

module.exports = { classify, YOUNG_DAYS, THIN_TICKS };
