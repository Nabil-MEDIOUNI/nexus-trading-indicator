// The hand-made cases of LAB.md Step 2, A to L and the edge cases, as data: one quiet winter day where Asia made 100 to
// 110, each case a few minutes changed by hand, and the answer LAB.md writes for it. The test checks every answer, and
// the sheet of Step 2 saves the answers the map gave. Cases M and N are about a trade, and live in the test.
"use strict";

const { clocksOf } = require("./clocks.js");
const { zoneInstant } = require("./mornings.js");

const MIN = 60000, DAY = 86400000;
const DATE = "2026-01-14"; // a Wednesday in winter
const C = clocksOf(DATE);
const FIRST = Date.UTC(2020, 0, 1);
const at = (hm, date = DATE) => { const [h, m] = hm.split(":").map(Number); return zoneInstant(date, h, m, "Europe/Berlin"); };

// a quiet day at 105, from the Asia open to the next morning, with Asia's high 110 at 03:00 and low 100 at 04:00
function day(patch = {}, { drop = [], after } = {}) {
  const bars = [];
  for (let t = C.asia.from; t < C.dayEnd + 12 * 60 * MIN; t += MIN) {
    if (drop.some(([a, b]) => t >= a && t < b)) continue;
    bars.push({ time: t, open: 105, high: 105.5, low: 104.5, close: 105 });
  }
  const set = (t, o) => { const b = bars.find((x) => x.time === t); Object.assign(b, o); };
  set(at("03:00"), { high: 110 });
  set(at("04:00"), { low: 100 });
  for (const [hm, o] of Object.entries(patch)) set(at(hm), o);
  if (after) for (const b of bars) if (b.time > at(after.from) && b.time < at(after.to)) Object.assign(b, after.bar);
  return bars;
}

const hole = [at("06:30"), at("06:50")];
const asiaHole = [at("03:10"), at("03:40")];

// id, the words of LAB.md, the day, the map's inputs beyond the day, the answer
const CASES = [
  { id: "A", words: "London's high is exactly 110.", bars: () => day({ "09:12": { high: 110 } }), want: { box: "london", side: "high", tag: "at the line" }, says: "Taken. A London Sweep, tagged at the line: a tie with today's chart." },
  { id: "B", words: "A high of 110.1 before London opens.", bars: () => day({ "07:30": { high: 110.1 } }), want: { box: "early", side: "high", atLondonOpen: "back inside" }, says: "An Early Sweep. Back inside the box at 08:00." },
  { id: "C", words: "Both lines alive. London trades 99.9 and keeps falling.", bars: () => day({ "08:20": { low: 99.9 } }, { after: { from: "08:20", to: "12:00", bar: { open: 99, high: 99.4, low: 98.6, close: 99 } } }), want: { box: "london", side: "low" }, says: "A London Sweep on the low side. It needs no reversal." },
  { id: "D", words: "The exchange is silent for some minutes between Asia and London.", bars: () => day({ "08:20": { low: 99.9 } }, { drop: [hole] }), more: { silences: [hole] }, want: { box: "unknown" }, says: "Unknown. Left out, and counted as a hole." },
  { id: "D2", words: "The same minutes with no trade, the exchange not silent.", bars: () => day({ "08:20": { low: 99.9 } }, { drop: [hole] }), want: { box: "london", side: "low" }, says: "A quiet minute is not a hole. A London Sweep." },
  { id: "E", words: "One London candle spans 99 to 111.", bars: () => day({ "09:00": { high: 111, low: 99 } }), want: { box: "london", side: null, tag: "no side" }, says: "A London Sweep with no known side. Counted apart." },
  { id: "F", words: "London's high is 110.1.", bars: () => day({ "10:00": { high: 110.1 } }), want: { box: "london", side: "high" }, says: "A London Sweep on the high side." },
  { id: "G", words: "A high of 110.1 in the candle that opens at 08:00.", bars: () => day({ "08:00": { high: 110.1 } }), want: { box: "london", side: "high" }, says: "A London Sweep. That candle belongs to London." },
  { id: "G2", words: "A high of 110.1 in the candle that opens at 07:59.", bars: () => day({ "07:59": { high: 110.1 } }), want: { box: "early", side: "high" }, says: "An Early Sweep. One minute earlier, one box earlier." },
  { id: "H", words: "Nothing in London. A low of 99.9 in the candle that opens at 11:00.", bars: () => day({ "11:00": { low: 99.9 } }), want: { box: "late", side: "low" }, says: "A Late Sweep." },
  { id: "I", words: "Nothing is taken by 15:30.", bars: () => day({ "15:30": { high: 112 } }), want: { box: "inside" }, says: "An inside morning. No case." },
  { id: "J", words: "Both lines are taken before 08:00.", bars: () => day({ "06:10": { high: 110.1 }, "07:20": { low: 99.9 } }), want: { box: "early", side: "high", tag: "both taken" }, says: "An Early Sweep with the tag both taken." },
  { id: "J2", words: "The other line is taken later, at 17:00.", bars: () => day({ "09:00": { high: 110.1 }, "17:00": { low: 99.9 } }), want: { box: "london", side: "high", tag: "both sides" }, says: "Still one case, tagged both sides." },
  { id: "K", words: "A high of 110.1 at 10:58. Its 5m candle closes at 11:00.", bars: () => day({ "10:58": { high: 110.1 } }), want: { box: "london", side: "high", knownAt: "11:00", tradable: true }, says: "A London Sweep by the minute of the touch. Known at 11:00, the alert at 11:00:40." },
  { id: "L", words: "A low of 99.9 at 15:27. Its 5m candle closes at 15:30.", bars: () => day({ "15:27": { low: 99.9 } }), want: { box: "late", side: "low", tag: "late", knownAt: "15:30", tradable: false }, says: "A Late Sweep, counted and tagged late. Known when the window ends, so no trade." },
  { id: "edge 1", words: "A line taken in the first minute after 06:00.", bars: () => day({ "06:00": { low: 99.9 } }), want: { box: "early", side: "low" }, says: "An Early Sweep like any other." },
  { id: "edge 2", words: "The market started inside Asia.", bars: () => day(), more: { firstTradeAt: at("03:30") }, want: { box: "no box" }, says: "No whole Asia session. No case." },
  { id: "edge 3", words: "The exchange is silent inside Asia.", bars: () => day({}, { drop: [asiaHole] }), more: { silences: [asiaHole] }, want: { box: "no box" }, says: "No whole Asia session. No case." },
];

module.exports = { CASES, DATE, C, FIRST, at, day, MIN, DAY };
