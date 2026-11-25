// The moments every test world run passes through (PLAN.md Chapter 15, part 2): the daily loss reset at 00:30 UTC,
// midnight in Berlin, both clock changes of Berlin and of New York (the sessions follow New York), a week's end, a
// year's end, a leap day, and the first and last minute of each session window. A run moves its mock clock across each
// one and checks what must hold there.
//
//   moments(from, to, { every }) -> [{ t, what }] in time order, inside [from, to)
//     every   false (the default): the first moment of each kind in the span, and every clock change
//             true: every moment of every kind (for a short span)
"use strict";
const MK = require("../../engine/market.js");

const MIN = 60000, HOUR = 60 * MIN, DAY = 24 * HOUR;
// the engine's windows, in New York hours (engine/market.js SESSION_WINDOWS)
const SESSIONS = [["Asia", 20, 24], ["London", 2, 5], ["NYAM", 9.5, 11], ["NYLunch", 12, 13], ["NYPM", 13.5, 16]];

const lastSunday = (y, m) => { const d = new Date(Date.UTC(y, m + 1, 0)); return d.getUTCDate() - d.getUTCDay(); };
const nthSunday = (y, m, n) => 1 + ((7 - new Date(Date.UTC(y, m, 1)).getUTCDay()) % 7) + 7 * (n - 1);
const berlinDate = (t) => new Date(t).toLocaleString("sv-SE", { timeZone: "Europe/Berlin" }).slice(0, 10);

function moments(from, to, { every = false } = {}) {
  const out = [], seen = new Set();
  const add = (t, what, kind, always) => {
    if (t < from || t >= to) return;
    if (!every && !always && seen.has(kind)) return;
    seen.add(kind);
    out.push({ t, what });
  };
  const y0 = new Date(from).getUTCFullYear(), y1 = new Date(to).getUTCFullYear();
  for (let y = y0; y <= y1; y++) {
    // Berlin changes at 01:00 UTC on the last Sundays of March and October, New York at 07:00 and 06:00 UTC on the
    // second Sunday of March and the first of November: every one is passed, each is rare
    add(Date.UTC(y, 2, lastSunday(y, 2), 1), "Berlin to summer time", "berlin-spring", true);
    add(Date.UTC(y, 9, lastSunday(y, 9), 1), "Berlin to winter time", "berlin-autumn", true);
    add(Date.UTC(y, 2, nthSunday(y, 2, 2), 7), "New York to summer time", "ny-spring", true);
    add(Date.UTC(y, 10, nthSunday(y, 10, 1), 6), "New York to winter time", "ny-autumn", true);
    add(Date.UTC(y, 0, 1), "a year's end (00:00 UTC)", "year");
    if (new Date(Date.UTC(y, 1, 29)).getUTCMonth() === 1) add(Date.UTC(y, 1, 29), "a leap day (00:00 UTC)", "leap");
  }
  for (let d = from - (from % DAY); d < to; d += DAY) {
    add(d + 30 * MIN, "the daily loss resets (00:30 UTC)", "reset");
    // Berlin's next midnight falls on this UTC day, at 23:00 UTC in winter time and 22:00 UTC in summer time
    for (const h of [22, 23]) { const t = d + h * HOUR; if (berlinDate(t) !== berlinDate(t - 1)) add(t, "midnight in Berlin", "berlin-midnight"); }
    if (new Date(d).getUTCDay() === 1) add(d, "a week's end (Monday 00:00 UTC)", "week");
    // each session's first and last minute on this New York day
    for (const [name, a, b] of SESSIONS) {
      const off = MK.nyOffsetHours(d + 12 * HOUR); // New York's offset that day, taken at noon UTC
      const first = d + (a + off) * HOUR, last = d + (b + off) * HOUR - MIN;
      add(first, `${name}'s first minute`, `${name}-first`);
      add(last, `${name}'s last minute`, `${name}-last`);
    }
  }
  return out.sort((x, y) => x.t - y.t);
}

module.exports = { moments, SESSIONS };
