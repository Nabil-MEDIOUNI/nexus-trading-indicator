# The Fibonacci of a clean higher timeframe CHoCH: the rules

## 2026-11-16 12:00 Berlin (06:00 New York): the study, written before the code and the run

**The data.** The Kraken 1m history and its aggregates (`cockpit/research/ideas/lib/find.js` load), the 73 markets of
`cockpit/engine/markets.js`, 2021-11-16 to 2026-11-15, each market from its first full day. Year 1 is 2021-11-16 to
2022-11-15 and so on. Year 5 (2025-11-16 to 2026-11-15) is sealed and not read. Every value is read on candles closed by
its moment.

**The event: a higher timeframe CHoCH.** On the 1H and on the 4H candles, a closed internal CHoCH
(`engine/market.js` internalStructureSeries, the Cockpit's sensitivity 1, `isChoch`), and apart from it the swing CHoCH
(swingStructureSeries, pivot 10, a bias flip). For a bullish one (a bearish one mirrors it):
- **The origin:** the lowest low from the broken pivot's candle to the CHoCH candle.
- **The leg's end:** the highest high from the origin to the CHoCH candle, then each new high while the leg runs on,
  until the fill or the origin's break (the Cockpit's rule in `engine/killzone-setups.js`: the fib follows the leg until
  the fill).
- **The 0.5:** origin plus half the leg, recomputed with the end.
- **A clean CHoCH**, two flags read at the CHoCH close and reported apart and together: **displacement** (the leg holds a
  fair value gap of its timeframe, `engine/fvg.js`, the Cockpit's gap) and **liquidity** (the origin took a level: below
  an earlier internal pivot low of that timeframe, unbroken until then, within the last 50 candles, or below the previous
  day's low, the previous 4H low or a session low, `engine/killzone-setups.js` dayLevels and sessionBoxes, untouched
  until then by `engine/level-ledger.js`).
- **Time limit:** 3 days on the 1H, 10 days on the 4H, from the CHoCH close.

**Q1, the come back.** The 0.5 is reached (a 1m wick) before the origin breaks (a 1m wick beyond it), before the time
limit. The share of events.

**Q2, the continuation from the 0.5.** From the fill, a new high beyond the leg's end (at the fill) before the origin
breaks. At the 0.5 both are the same distance away, so chance is 50 percent.

**Q3, the lower timeframe entry.** After the fill, while the origin holds, the first closed 5m internal CHoCH the leg's
way (bullish for a bullish leg), within 24 hours on the 1H and 72 on the 4H. Its 5m leg (origin the lowest low from its
broken pivot to it). Two entries: **market** at the next minute's open, and **come back** (a limit at the 0.5 of the 5m
leg, alive 4 hours, cancelled if the target trades first). The stop one tick beyond the 5m leg's origin. The target the
higher timeframe leg's end. A trade under 1R is skipped (the trader: never under 1R). Played by
`engine/position-play.js` strict, 36 hours at most. Chance: risk over risk plus reward.

**Q4, the context, the splits written now:** the daily and the 4H swing bias with the leg, against, mixed (`find.js`
biasAt). The fill inside a killzone (London 02:00 to 05:00, NY AM 09:30 to 11:00, NY PM 13:30 to 16:00 New York) or not.
The EMA fast against slow (8 and 14) on the CHoCH's timeframe at the fill with the leg or against. The clean flags.

**The random twin.** For each event, 5 seeded twins: the same timeframe, a random closed candle within the 30 days
before, the "leg" the same number of candles back from it, origin and end its extremes in the leg's direction, read by
the same rules (Q1 to Q3).

**The tries.** Q1 to Q4 are one try each. Any other version of a rule (another time limit, another entry, a 0.618) is a
new try, written here first, counted in the ledger.

**How it is judged.** Q2 and Q3 hold when, on years 1 to 3 together and on year 4 alone, the rate is above its chance and
its twin, with the 95 percent interval from whole days resampled above both. Q4's splits are read for the concept's how to
use, each with its count. A result that does not hold is written with its numbers.

## 2026-11-16 12:08 Berlin (06:08 New York): the internal origin, from the calibration, before any outcome is read

The calibration (check 2) passed 13 of 20 legs: all 10 swing legs, 3 of 10 internal ones. The 7 misses all took the
internal origin from the wrong candle (the broken pivot's own candle, a later higher low, a one candle leg). A trader draws
it from the extreme since the last internal break the other way. So, for a bullish internal CHoCH: **the origin is the
lowest low from the last bearish internal break (BOS or CHoCH, its candle) to the CHoCH candle** (a bearish one mirrors it).
With no earlier break the other way the leg is skipped. Everything else stays. This is try 2 of the leg's definition,
counted. The calibration is run again on 10 new internal legs drawn by a new seed, plus the 7 that missed.

## 2026-11-16 12:40 Berlin (06:40 New York): Q3's stop too tight, after its first read

Q3's first read showed R a trade in the billions: some 5m legs put the stop one or two ticks from the entry, so one win
pays thousands of R. The rules set no smallest risk. That is a fault of the rule, not a market result. Try 2 of Q3, counted:
**a trade whose reward is more than 10R is skipped** (its stop is too tight to be a real 5m structure, the trader's trades
run 1R to 3R and more, never a stop of a tick). Q3's win rates of try 1 are kept in the ledger with their chance. Nothing
else changes. The read applies it, no new run is needed (every trade keeps its reward over risk).

## 2026-11-16 12:18 Berlin (06:18 New York): R in the order's risk

The come back entry still read in the billions: a limit filled at an open that jumped through it, close to the stop, and
the player counts R on that filled risk. The trader sizes at the order. So the read counts **R in the order's planned
risk: a target pays the trade's reward over risk, a stop costs 1R.** It is how the concept is read, not a new rule of the
trade. The 10R cap of 12:40 above stays (its heading time was mistyped, it was written at 12:15 Berlin).

## 2026-11-16 12:21 Berlin (06:21 New York): try 3, the trader's fib tool as it is

The trader, 2026-11-16, with a picture of the Cockpit's fib tool: "goes from 1 to 0, trade the retracement back to 0.5
and trade the 0.5 down to -0.236, and the same for the opposite direction". The tool's levels are 1, 0.5, 0, -0.236 and
-0.618 (`cockpit/web/draw-tools.js`). Tries 1 and 2 aimed the continuation at the 0 (the leg's end): that is not the
trader's trade, so Q2 and Q3 of tries 1 and 2 are not read for the concept. The trader's answers: test both stops, test
both retracement entries.

**The fib.** 1 is the leg's origin, 0 its end (the end follows the leg until the fill, as before). A level c is at
end + c times (origin minus end): 0.5 the middle, -0.236 and -0.618 beyond the end.

**Trade A, the continuation from the 0.5** (after the fill, the fib frozen at the fill), targets **-0.236** and **-0.618**:
- A1: the limit at the 0.5 itself, the stop one tick beyond the 1.
- A2: the first closed 5m internal CHoCH the leg's way after the fill (as Q3), entry at the next minute's open, the stop
  one tick beyond the 1.
- A3: the same entry as A2, the stop one tick beyond the retracement's extreme (the 5m leg's origin, the bounce's high
  on a bearish leg).

**Trade B, the retracement from the 0 back to the 0.5** (before the fill), target **the 0.5** of the fib at the entry,
the stop one tick beyond the 0 (the leg's end at the entry):
- B1: the first closed 5m internal CHoCH against the leg after the CHoCH close, while the 0.5 is not yet reached and the
  origin holds, entry at the next minute's open.
- B2: B1 only when the 0 took liquidity: beyond the previous UTC day's or the previous 4H candle's high (low on a bearish
  leg), untouched from its making until the 0.

Every trade: 1R to 10R at the order or skipped, R counted in the order's risk (a target pays reward over risk, a stop 1R),
played by the strict player, 36 hours at most, the windows of Q3 (24 hours on the 1H, 72 on the 4H). The context of Q4 is
read at each entry. The twins are read the same way. The judging of the 12:00 section holds: years 1 to 3 then year 4,
above chance and the twin. This is try 3, 5 trades by 2 targets, each counted.

## 2026-11-16 12:23 Berlin (06:23 New York): try 4, the 1 where the breaking leg starts, and the daily

The trader drew the fib on the Cockpit (BTC daily, 2026-10-09): **1 at the 2026-10-05 high 86973.6, 0 at the 2026-10-08
low 80328.6**, the CHoCH down closing on 2026-10-08, the 1 near the previous week's high. Try 2's origin (the extreme since
the last break the other way) would put the 1 at 87446.7 (2026-09-21): wrong. The 1 is **the start of the leg that broke
structure: the latest confirmed internal pivot the other way before the CHoCH candle (sensitivity 1, a high above the
candle before and after it on a bearish leg), with nothing beyond it from there to the CHoCH**. The 0 is the leg's extreme
from the 1 to the CHoCH, following the leg until the fill, as before. The same one miss of the second calibration (G13) is
this shape. The example is in the sealed year: it checks the definition only, never a result.

**The deciding check of the leg:** the code must draw exactly the trader's fib on BTC daily on 2026-10-08 (1 at 86973.6,
0 at 80328.6). Then 20 legs are checked again on the chart (all kinds, 1H, 4H, daily).

**The daily is added** (the trader drew this one on the daily): the time limit 30 days, the lower timeframe entry on the
15m internal CHoCH within 5 days (on the 1H and 4H the 5m as before). This is try 4 of the leg, counted. Trades A1 to A3
and B1, B2 stay as in try 3.

**Added 12:25 Berlin, the trader: "when you say break you mean internal choch? cause sometimes it matches the swing leg
of the same time frames or lower ones".** The break is the internal CHoCH of that timeframe. Each internal leg gets a flag
**swingToo**: the timeframes whose swing bias (pivot 10) flips the leg's way between the 1 and the CHoCH's close, the same
timeframe and the lower ones (for the daily: 1d, 4h, 1h, for the 4H: 4h, 1h, for the 1H: 1h). Read as a split of every
question, written now, before any try 4 number.

## 2026-11-16 12:28 Berlin (06:28 New York): understanding before any conclusion

The trader: "please analyze and understand it deeply with many examples, you can't conclude anything until you fully
understood it". So, in this order, and no conclusion is written before step 3:
1. **The definition:** 20 legs (1H, 4H, daily, internal and swing) checked on the chart, the fib where the trader draws it,
   19 of 20 or better.
2. **The atlas:** 60 legs from years 1 to 3 (year 4 stays the check), across markets, drawn by seed, half of them
   continuing to -0.236 and half not, the reader told no outcome before it has written what it saw at the 0.5. Each read
   top down and looking left on the Cockpit's replay chart: the 1 and the liquidity it took, the 0, the bias of the daily
   and 4H, the killzone, the EMAs, the FVGs inside the leg, how price came to the 0.5 and what it did there (a wick, a
   close beyond, a lower timeframe CHoCH), then what came after. Patterns are written as hypotheses with their counts.
3. **The numbers:** each hypothesis of the atlas, written as a rule before its run, tested on years 1 to 3 against the
   twin, then once on year 4.

## 2026-11-16 12:31 Berlin (06:31 New York): 1H up to the weekly, the entry methods

The trader: "should be working with 1h up to weekly, entry on lower timeframes confirmation as I said, mix of bias and EMAs
and market structure and liquidity, there's many to help you learn, and FVG at the same spot as 0.5, we are learning entry
methods here". Added before any try 4 number:

**The timeframes of the leg:** 1H, 4H, daily and **weekly** (weeks from Monday 00:00 UTC, built from the daily candles),
the weekly's time limit 90 days. **The lower timeframes of the confirmation**, each read: the 1H leg on the 5m and the 15m, the 4H
leg on the 15m and the 1H, the daily leg on the 1H and the 4H, the weekly leg on the 4H and the 1H.

**The entry methods, each counted, the study is about learning which holds and when:**
- E1: the limit at the 0.5.
- E2: the lower timeframe internal CHoCH the leg's way after the 0.5 is reached, at the next minute's open.
- E3: E2's CHoCH, then the come back into the gap it left (the limit at the near edge of its FVG, `engine/fvg.js` on that
  lower timeframe, alive 4 hours).
- E4: **the FVG at the 0.5**: a fair value gap of the leg's own timeframe, inside the leg, untouched, that holds the 0.5
  (its low under it and its high over it). The limit at its near edge.
- E5: E2 only when E4's FVG holds the 0.5.
Each with the stop beyond the 1 and beyond the retracement's extreme, the targets -0.236 and -0.618, 1R to 10R, R in the
order's risk. The retracement trade B (0 back to 0.5) stays as in try 3, its confirmation on the same lower timeframes.

**Every entry is read with its context, all at the entry:** the weekly, daily and 4H swing bias, the EMA on the leg's
timeframe and on the confirmation's, the liquidity the 1 took (swept a level or a pivot), swingToo, the killzone, the FVG
at the 0.5. The atlas reads them on the chart first, the numbers come after.

## 2026-11-16 13:13 Berlin (07:13 New York): the atlas's hypotheses, written before their numbers

The atlas (52 legs of years 1 to 3, 26 that reached -0.236 before the 1 and 26 that did not, read blind on the chart, notes
in the data home `concepts/fib/atlas-notes.json`) named these. Each is tested on years 1 to 3 against its own complement and
the twin, then once on year 4, by the judging of 12:00. The counts below are the atlas's, a small sample.

- **H1, the first reaction holds the 0.5** (19 of 26 that reached against 9 of 26): after the fill, price trades back to the
  0.382 before the 0.618. Tested as **E6**: the entry at the 0.382 when it is reached before the 0.618 (the next minute's
  open), the stop beyond the 1, the targets -0.236 and -0.618.
- **H2, the killzone** (touch inside 6 of 26 against 13, New York 2 against 10): E1 split by the fill's killzone (London,
  NY AM, NY PM, none).
- **H3, the bias** (with 13 against 9, against 7 against 11): E1 split by the daily and 4H swing bias at the fill: both with
  the leg, both against, mixed. **H3b:** both with and the fill outside a killzone (11 against 3).
- **H4, the lower timeframe CHoCH before the 0.618** (14 against 7): E2 split by whether price reached the 0.618 between the
  fill and the CHoCH.
- **H5, the stop:** E2 beyond the 1 against beyond the retracement (winners went to 0.73 to 0.89 and held the 1).
- **H6, expected not to help** (the atlas saw no difference): the sweep at the 1, the FVG at the 0.5 (E4), the EMA. Read
  to confirm.
News candles were seen in 5 of 52 and are not tested (no news data in the Cockpit).

## 2026-11-16 13:43 Berlin (07:43 New York): the fresh review, and what it corrects

Written after every number of the study was seen, as a record, not a new rule. A reviewer who never saw the work found:

- **The two readings of R** (12:15, the 10R cap, and 12:18, R in the order's risk) were written after Q3's first read
  showed the fault, not before. They are counted as tries 2 and 3 of the reading of Q3.
- **By this study's own rule (12:00, "above its chance and its twin")** the 5m CHoCH entry at the 0.5 of a 1H leg does not
  hold: it beats its chance but not the random leg. The lesson says so. The skill's gate of 2026-11-16 (the twin a label)
  belongs to the trader's ideas and is not applied to this concept study after the fact.
- **E5** (12:31, E2 only when an FVG holds the 0.5) was written and never run: it stays a counted try with no result.
- **The liquidity flag "previous 4H"** skips the untouched check the 12:00 section asks for. Nothing in the lesson rests on
  that flag (the sweep at the 1 moved nothing either way).
- **Numbers the lesson quoted from a check outside `read.js`** are now printed by `read.js` (the come back, the trades
  still open after 36 hours, swingToo), from the data rebuilt by the same code.
