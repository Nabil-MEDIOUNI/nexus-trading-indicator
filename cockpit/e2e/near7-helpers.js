// NEAR7's rows as its module gives them (cockpit/setups/near7/live.js), on made-up minutes around a range that closes at T:
// every coin quiet at 100 with a range from 99.8 to 100.2, the closes after the range as asked. For the Live tests.
"use strict";
const N = require("../setups/near7/live.js");
const MIN = 60000, HOUR = 60 * MIN;

function sessionAt(T) { return { date: new Date(T).toISOString().slice(0, 10), name: "W", S: T - 15 * MIN, T, O: T + 3 * MIN, E: T + 75 * MIN }; }
function minutesOf(ses, p) {
  const out = [], add = (t, o, h, l, c) => out.push({ time: t, open: o, high: h, low: l, close: c });
  for (let t = ses.S - 80 * HOUR; t < ses.S; t += MIN) add(t, 100, 100.1, 99.9, 100);
  for (let t = ses.S; t < ses.T; t += MIN) add(t, 100, t === ses.S ? 100.2 : Math.max(100, p), t === ses.S + MIN ? 99.8 : Math.min(100, p), t === ses.T - MIN ? p : 100);
  for (let k = 0; k < 3; k++) add(ses.T + k * MIN, p, p, p, p);
  return out;
}
// the detector's rows of every coin at `now`, as tools/detect-live.js imports them
function near7Rows(T, closes, now) {
  const ses = sessionAt(T), mins = Object.fromEntries(N.DEFAULTS.coins.map((c) => [c, minutesOf(ses, closes[c] || 100)]));
  const cOf = (c) => ({ storedTo: now, minutes: (a, z) => mins[c].filter((r) => r.time >= a && r.time < Math.min(z, now)) });
  const d = N.decide(ses, cOf, now);
  return N.DEFAULTS.coins.flatMap((coin) => N.rowsOf(coin, d, N.DEFAULTS).map((f) => Object.assign({ coin, tf: "5m", source: "live", setup: "NEAR7" }, f, { id: `live|${coin}|near7|${f.key}` })));
}
module.exports = { near7Rows, sessionAt };
