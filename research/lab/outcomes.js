// What price did after a touch (LAB.md Step 4): the race and the distances of one case, in Asia ranges, turned so that
// "beyond the line" points up. Pure: candles in, numbers out.
//
// The path starts at the line. The minute of the touch came from inside the range, so its low (or its high, for a low
// touch) may have been made before the line was reached: only its part beyond the line is read. When that minute already
// reached the distance beyond, price went on first, unless the same minute also closed the distance back inside, when the
// order is not known. A touch minute that closed the distance back inside, and never reached beyond, came back first.
// From the next minute on, a minute that reaches both distances is "order unknown" too (LAB.md: the repo's firstHit gives
// a tie to the stop, here a tie is unknown). A moment that is no touch (a normal minute, the same move) reads its first
// minute whole, as every other.
//
//   orient(bars, side, line, range)  the minutes as { t, up, down, close } in ranges from the line, up = beyond
//   race(path, dOn, dBack, touch)    { first: "on" | "back" | "unknown" | "neither", t } (t: the minute it was decided)
//   reach(path, until)               { beyond, inside }: the furthest point each way up to `until` (inside as a positive)
//   firstAt(result, horizon)         the race's answer as known at a horizon: "on", "back", "unknown" or "neither"
//   beforeEnd(path, result)          how far price went the other way before the race was decided
"use strict";

const MIN = 60000;

function orient(bars, side, line, range) {
  if (!(range > 0)) return null;
  const s = side === "low" ? -1 : 1;
  return bars.map((b) => ({
    t: b.time,
    up: s === 1 ? (b.high - line) / range : (line - b.low) / range,
    down: s === 1 ? (b.low - line) / range : (line - b.high) / range,
    close: s === 1 ? (b.close - line) / range : (line - b.close) / range,
  }));
}

// path: the oriented minutes from the minute of the touch (its first) on
function race(path, dOn, dBack, touch = true) {
  if (!path || !path.length) return { first: "neither", t: null };
  let rest = path;
  if (touch) {
    const first = path[0];
    if (first.up >= dOn) return { first: first.close <= -dBack ? "unknown" : "on", t: first.t };
    if (first.close <= -dBack) return { first: "back", t: first.t }; // it closed back inside, after the touch, in its own minute
    rest = path.slice(1);
  }
  for (const m of rest) {
    const on = m.up >= dOn, back = m.down <= -dBack;
    if (on && back) return { first: "unknown", t: m.t };
    if (on) return { first: "on", t: m.t };
    if (back) return { first: "back", t: m.t };
  }
  return { first: "neither", t: null };
}

function reach(path, until = Infinity) {
  let beyond = 0, inside = 0;
  path.forEach((m, i) => {
    if (m.t >= until) return;
    beyond = Math.max(beyond, m.up);
    // the minute of the touch: only its close says where price went inside after the touch
    inside = Math.max(inside, i === 0 ? -Math.min(0, m.close) : -m.down);
  });
  return { beyond, inside };
}

// a race decided by the minute that opens before the horizon (its candle closes at most at the horizon) is known there
const firstAt = (r, horizon) => (r.t != null && r.t + MIN <= horizon ? r.first : "neither");

// how far price went the other way before the race was decided: beyond the line for a case that came back, inside for a
// case that went on. The stop of Step 5 reads it
function beforeEnd(path, r) {
  if (r.first !== "on" && r.first !== "back") return null;
  const upto = path.filter((m) => m.t < r.t);
  if (r.first === "back") return Math.max(0, ...upto.map((m) => m.up));
  return Math.max(0, ...upto.map((m, i) => (i === 0 ? -Math.min(0, m.close) : -m.down)));
}

module.exports = { orient, race, reach, firstAt, beforeEnd };
