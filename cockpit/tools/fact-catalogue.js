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
//             on the others). `list` is the most it holds, newest first unless `says` names another order.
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
  { name: "swingBias", each: true, gives: "direction", says: "The swing structure's direction" },
  { name: "internal", each: true, gives: "direction", says: "The direction of the last CHoCH or BOS" },
  { name: "ema", each: true, gives: "direction", orNull: true, says: "The EMA state: bullish, bearish or neutral" },
  { name: "lastBreak", each: true, orNull: true, says: "The last CHoCH or BOS", fields: { kind: "word", dir: "direction", level: "price", at: "moment" }, values: { kind: ["choch", "bos"] } },
  { name: "swings", each: true, list: 4, says: "The last confirmed swing points", fields: { label: "word", side: "word", price: "price", at: "moment" }, values: { label: ["HH", "HL", "LH", "LL", "High", "Low"], side: SIDES } },
  {
    name: "gaps", each: true, list: 6, fields: { dir: "direction", lo: "price", hi: "price", at: "moment" },
    says: "The fair value gaps not closed through, among the last 300 of the timeframe. The one whose nearer edge is closest to that timeframe's own last close comes first",
  },
  {
    name: "taken", each: true, only: ["5m", "15m"], list: 8, within: 6 * 3600000, fields: { key: "word", side: "word", price: "price", at: "moment" }, values: { key: SESSIONS, side: SIDES },
    says: "Session highs and lows taken in the last six hours, of the three most recent sessions of each kind. It does not say which session the level was of",
  },
  { name: "equal", each: true, list: 2, says: "The last equal highs or lows", fields: { side: "word", price: "price", at: "moment" }, values: { side: SIDES } },
];

const MISSING = [
  { name: "open", says: "A session's high or low that has not been taken yet", needs: "The engine tracks it inside map-events and the kit gives only the taken ones" },
  { name: "takenOf", says: "Which session a taken level was of", needs: "The engine knows the session's start and the kit drops it" },
  { name: "sessionRange", says: "A session's own high and low and when it ended", needs: "The engine has the session events and the kit drops them" },
  { name: "dayRange", says: "Today's high and low so far, and the previous day's, by the Berlin day", needs: "The engine draws previous periods by the candle's own day, which is not the Berlin day, and the kit does not read them" },
  { name: "previous4h", says: "The high and low of the 4H candle before the one that is forming", needs: "The engine draws it as a previous period and the kit does not read it" },
  { name: "candle", says: "The last closed candle of 15m and above: where it opened and closed", needs: "The kit gives the closed 5m candle through closes() and no other timeframe's" },
  { name: "weekly", says: "The structure of the weekly timeframe", needs: "The kit reads 5m to 1d" },
  { name: "gapTouched", says: "Whether the price has traded into a gap since it formed", needs: "A gap is given until it is closed through, touched or not" },
  { name: "leg", says: "The two ends of the last leg and its half", needs: "The swings are given, the leg they make is not" },
  { name: "liquidity", says: "The levels of the Liquidity Swings layer", needs: "engine/liquidity-swings.js draws them and the kit does not read them" },
  { name: "emaPrice", says: "The prices of the two EMAs", needs: "The engine has both and the kit gives only their state" },
  { name: "biasSince", says: "When the swing structure's direction last changed", needs: "The kit gives the direction and not its moment" },
];

const NOT_A_FACT = [
  { name: "news", says: "A day with a major announcement", why: "The Cockpit holds no calendar" },
  { name: "look", says: "How a candle or a move looks", why: "It needs a measure first" },
  { name: "tested", says: "A level that is well tested", why: "It needs a definition first" },
  { name: "earlier", says: "The result of an earlier trade of the same day", why: "It would make the system's trades depend on each other" },
];

module.exports = { FACTS, MISSING, NOT_A_FACT, TIMEFRAMES, WINDOWS, SESSIONS };
