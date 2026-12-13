// What the engine can say about a chart at a 5m close, and what it cannot say yet (docs/simulator-design.md, From a line to
// a condition). A condition of a setup can only name a fact of this list. tests/fact-catalogue.test.js holds the list to
// the kit both ways: a fact named here is given by tools/rule-kit.js at(), and a fact the kit gives is named here.
//
//   FACTS     what at(candles, t) gives. `gives` is what a condition can do with it:
//               word       one of the names in `values`   a check: is it this one
//               direction  1 up, -1 down, 0 neither       a check
//               price      a price of the market          a level: an entry, a stop or a target can sit on it, with an offset
//               moment     when it became known           a check of order: this before that, or how long ago
//             `each` says the fact is given for each timeframe of TIMEFRAMES, or only for those in `only` (an empty list
//             on the others). `list` is the most it holds, newest first unless `says` names another order. `upTo` says
//             the list is bounded by what it is (one a side, three sessions of each kind), not cut to that size.
//             `seenIn` names the test that shows the fact with a value when the made up history never does.
//   MISSING   what the kit does not give. Each becomes a fact only with its own no lookahead test, and leaves this list in
//             the same change.
//   NOT_A_FACT  what a chart cannot give as a number today. A line that rests on one is shown as "What the system cannot
//               check yet".
"use strict";

const TIMEFRAMES = ["5m", "15m", "1h", "4h", "1d"];
const WINDOWS = ["Asia", "London", "Out1", "NYAM", "Out2", "NYPM", "Out3"]; // the stretches of a day, by the New York clock
const SESSIONS = ["Asia", "London", "NYAM", "NYLunch", "NYPM"]; // the sessions whose high and low the engine draws
const SIDES = ["high", "low"];

const FACTS = [
  { name: "t", gives: "moment", says: "The 5m close the chart is read at" },
  { name: "session", gives: "word", values: WINDOWS, says: "The window the close falls in" },
  { name: "price", gives: "price", says: "The last 5m close" },
  { name: "day", orNull: true, fields: { high: "price", low: "price", prevHigh: "price", prevLow: "price" }, says: "Today's high and low so far and the previous day's, by the Berlin day" },
  { name: "weekly", orNull: true, fields: { swingBias: "direction", internal: "direction" }, says: "The structure of the weekly timeframe: its swing direction and the direction of its last CHoCH or BOS" },
  { name: "swingBias", each: true, gives: "direction", says: "The swing structure's direction" },
  { name: "internal", each: true, gives: "direction", says: "The direction of the last CHoCH or BOS" },
  { name: "ema", each: true, gives: "direction", orNull: true, says: "The EMA state: bullish, bearish or neutral" },
  { name: "lastBreak", each: true, orNull: true, says: "The last CHoCH or BOS", fields: { kind: "word", dir: "direction", level: "price", at: "moment" }, values: { kind: ["choch", "bos"] } },
  { name: "swings", each: true, list: 4, says: "The last confirmed swing points", fields: { label: "word", side: "word", price: "price", at: "moment" }, values: { label: ["HH", "HL", "LH", "LL", "High", "Low"], side: SIDES } },
  {
    name: "gaps", each: true, list: 6, fields: { dir: "direction", lo: "price", hi: "price", at: "moment", touched: "word", size: "percent" }, values: { touched: ["yes", "no"] },
    says: "The fair value gaps not closed through, among the last 300 of the timeframe, and whether the price traded into each since. The one whose nearer edge is closest to that timeframe's own last close comes first",
  },
  {
    name: "taken", each: true, only: ["5m", "15m"], list: 8, within: 6 * 3600000,
    seenIn: "tests/rule-kit-facts.test.js", // a touch at the price takes a line, and the made up history then takes 6 at most in 6 hours
    fields: { key: "word", side: "word", price: "price", at: "moment", of: "moment" }, values: { key: SESSIONS, side: SIDES },
    says: "Session highs and lows taken in the last six hours, of the three most recent sessions of each kind, with when the session they were of began",
  },
  {
    name: "open", each: true, only: ["5m", "15m"], list: 30, upTo: true, fields: { key: "word", side: "word", price: "price", of: "moment" }, values: { key: SESSIONS, side: SIDES },
    says: "Session highs and lows not taken yet, of the three most recent sessions of each kind, with when their session began",
  },
  {
    name: "sessions", each: true, only: ["5m", "15m"], list: 5, fields: { key: "word", high: "price", low: "price", of: "moment", end: "moment" }, values: { key: SESSIONS },
    says: "The last ended session of each kind: its own high and low, when it began and when it ended",
  },
  { name: "equal", each: true, list: 2, says: "The last equal highs or lows", fields: { side: "word", price: "price", at: "moment" }, values: { side: SIDES } },
  { name: "candle", each: true, orNull: true, fields: { open: "price", high: "price", low: "price", close: "price", at: "moment" }, says: "The last closed candle of the timeframe and when it closed. On 4H it is the previous 4H candle" },
  {
    name: "leg", each: true, orNull: true, fields: { high: "price", low: "price", half: "price", dir: "direction", at: "moment", size: "percent" },
    // plan-additions A2: a ref may name the kind (the swing leg or the internal leg) and the pivot length, and a level may
    // take any fib ratio of it (condition-reader.js)
    options: { kind: ["swing", "internal"], pivot: "a whole number of candles, 2 to 50" },
    says: "The last leg: the two newest swings, its half, up when it ends on the high. Also the swing or the internal leg at a chosen pivot length, and any fib level of it, extensions included",
  },
  {
    name: "liquidity", each: true, list: 2, upTo: true, fields: { side: "word", price: "price", at: "moment" }, values: { side: SIDES },
    seenIn: "tests/rule-kit-facts.test.js", // the made up history shows each level only once it is closed through
    says: "The Liquidity Swings levels shown and not closed through, one a side",
  },
  { name: "emaPrices", each: true, orNull: true, fields: { fast: "price", slow: "price" }, says: "The prices of the two EMAs" },
  { name: "biasSince", each: true, orNull: true, gives: "moment", says: "When the swing structure's direction last changed" },
];

const MISSING = []; // every fact phase 0 found missing is given now (the old plan (git 118643b9^), phase 6)

const NOT_A_FACT = [
  { name: "news", says: "A day with a major announcement", why: "The Cockpit holds no calendar" },
  { name: "look", says: "How a candle or a move looks", why: "It needs a measure first" },
  { name: "tested", says: "A level that is well tested", why: "It needs a definition first" },
  { name: "earlier", says: "The result of an earlier trade of the same day", why: "It would make the system's trades depend on each other" },
];

// the pivot length a leg is read at when a condition names none: the one the market map reads its swings at
// (engine/map-events.js, the overlay's settings: the trader's chart uses 10 on every timeframe)
const O = require("../engine/nexus-overlay.js");
const TF_MIN = { "5m": 5, "15m": 15, "1h": 60, "4h": 240, "1d": 1440 };
const pivotOf = (tf) => (TF_MIN[tf] < 60 ? O.SETTINGS.lowerLen : O.SETTINGS.swingLen);

module.exports = { FACTS, MISSING, NOT_A_FACT, TIMEFRAMES, WINDOWS, SESSIONS, pivotOf };
