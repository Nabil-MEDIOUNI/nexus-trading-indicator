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

## 2026-11-16 12:50 Berlin (06:50 New York): the internal origin, from the calibration, before any outcome is read

The calibration (check 2) passed 13 of 20 legs: all 10 swing legs, 3 of 10 internal ones. The 7 misses all took the
internal origin from the wrong candle (the broken pivot's own candle, a later higher low, a one candle leg). A trader draws
it from the extreme since the last internal break the other way. So, for a bullish internal CHoCH: **the origin is the
lowest low from the last bearish internal break (BOS or CHoCH, its candle) to the CHoCH candle** (a bearish one mirrors it).
With no earlier break the other way the leg is skipped. Everything else stays. This is try 2 of the leg's definition,
counted. The calibration is run again on 10 new internal legs drawn by a new seed, plus the 7 that missed.
