# The chart reading (item s2.4, 2026-10-26, rebuilt by item s2.2b on 2026-10-27)

## The leak closed on 2026-10-27 (item s2.5): the typical stop read only from plays filled before the touch

The cut test of 2026-10-27 (`cut.md`) found `rTyp` and `sr15m_rev` read from the future on exam XRP, 2020-03-18 00:00 UTC.
`rTyp`, the typical stop, is the median reversal N1 P1 stop of the same window over the 20 Nexus days before, and it took every
play of those days with a trade, whenever it filled. A play of the day before can fill after the touch: there, two plays with
their reversal signal at 00:05 UTC and no trade in that minute filled at 00:06 UTC. Now `rTyp` reads **only the plays whose
fill minute (`rev_N1_P1_f0_fill`) is before the touch minute**. A play filled at the touch minute or later is left out. Every
column that reads `rTyp` (`fvg*_<side>`, `sr*_<side>`, `liq*_<side>`, through the reach of 1.5 times `rTyp`) follows.

The test `the typical stop reads only the plays filled before the touch minute` in `tests/concepts-reading.test.js` adds ten
plays of the day before with a 3 percent stop, five filled at the touch minute and five one minute after, and fails on the old
rule (`rTyp` 3 instead of 0.3). The same ten plays filled one minute before the touch do count. The nine London plays of the
hand made touch now carry their fill minute (08:06 of their day). The build reads the touch table through `slim` and its column list `TT_COLS`, which now holds the fill minute: the first
rebuild (jobs `leak-reading-1` and `leak-reading-2`, 04:26 to 04:30 Berlin) lacked it and gave every row a NaN typical stop.
The test `the touch table as the build slims it gives the same row as the full table` fails without it. The file now holds 8
tests, all pass.

Rebuilt on 2026-10-27 from 04:33 to 04:35 Berlin (22:33 to 22:35 New York on 26 October) in the queue jobs `leak-reading-1-b`
and `leak-reading-2-b`, both exit code 0, on the touch tables of the same day (byte for byte those of v36a). Against the v36a
build in `concepts/v36a-build/`, `rTyp` moved on 3,453 of 268,653 learning rows, 1,689 of 102,691 validation rows and 1,053 of
50,965 exam rows, and the zone states that read it on 261, 120 and 91 values. No other column moved. The traced row now holds
`rTyp` 0.9723 and `sr15m_rev` 0, the values the cut rebuild gave. The cut test on the new build finds 0 differences
(`cut.md`).

## The rebuild of 2026-10-27 (item s2.2b)

`reading.js` now follows `rules.md` and `SPEC.md`, the sections of 2026-10-27 03:15 Berlin (2026-10-26 21:15 New York).
Rebuilt on 2026-10-27 from 03:47 to 03:52 Berlin (21:47 to 21:52 New York) in the queue jobs `fix-reading-1` and
`fix-reading-2`, both with exit code 0, every coin's rows equal to its touch rows and no `row5` differing
(`concepts/reading-counts.json`, written again by `reading_counts.js`). The v35 build is in `concepts/v35-build/`. The rows
are 268,653, 102,691 and 50,965 (events.md). Three things changed, the rest of this page describes the v35 build:

1. **Factor 12 adds the Daily chart's own S/R channel (rule 8):** `engine/drawn.js` `srShown` on the last 330 Daily candles
   closed by the touch, a channel above or below counting while untouched (`level-ledger.js` `channelTouch`), the one the
   close sits in always (`dailyChannels`). `srReached` is now 1 on 44.5 percent of the learning rows (32.4 before),
   `srReachedSig_cont` 43.0 (34.3), `srReachedSig_rev` 35.4 (26.9).
2. **Factor 13 has no zone volume column (rule 8):** `liqVol15m` and `liqVol1h` are gone, 69 factor columns and 72 in all.
3. **Factor 24 reads the gaps the 5m chart draws (rule 2):** a 15m, 1H, 4H or Daily gap drawn at the last 5m close before
   the touch (`touches.js` `drawnFvgIndex`), in the move's direction, known in the 30 minutes before the touch. `moveFvg` is
   1 on 21.3 percent of the learning rows (45.9 with the 5m gaps before).

The test `tests/concepts-reading.test.js` holds 6 tests (3 of them fail on the v35 file), passed on 2026-10-27 03:54 Berlin.

## The build of 2026-10-26 (v35)

`02_common/reading.js` builds section 3 of `SPEC.md` for one set and one coin: one row per touch, row i being touch event i of
`events-<coin>.jsonl` and row i of `touches-<coin>.f32`, the 28 factors of program 5.5 as coded states in 71 columns, plus
three helpers (`tTouch`, `row5`, `rTyp`). Built on 2026-10-26 from 23:22 to 23:25 Berlin (18:22 to 18:25 New York) through the
queue, four jobs `reading-1` to `reading-4` (their `.cmd`, `.out`, `.err` and `.done` under
`%LOCALAPPDATA%/nexus-cockpit/research/concepts/jobs/`), all four with exit code 0. Commit `72924f8`, the history
`kraken-history.sqlite` of 3,175,059,456 bytes last changed 2026-10-26 22:15 UTC, opened read only, the master table
`research/edge/v2`, no seed (the build is deterministic). The counts come from `02_common/reading_counts.js`, which reads the 45
summaries and writes `concepts/reading-counts.json`. The test `tests/concepts-reading.test.js` passed 5 of 5 on 2026-10-26
23:30 Berlin (18:30 New York), and failed 4 of 5 with the reading moved onto the touch candle (a scratch copy, removed).

## What a row holds

`reading-<coin>.f32` holds Float32 values, `n` rows times 74 columns, the names in `reading-<coin>.json` `cols`, the factors
with their columns and states in `factors`, the count of every state of every column in `counts`. Every state is read at the
touch minute:

- The master rows are the last 5m, 15m and Daily rows closed at or before the touch minute (`touches.js` `lastRow`). The touch
  candle is still forming at the touch, so the row read is the one before it. `row5` equals the touch table's `row5` on all
  433,635 rows of the three sets.
- An earlier touch counts only from the minute it became known: its outcome from its first deciding 5m close (`tSignal5`), its
  whipsaw from the other side's N1 signal, a level as dead only when touched before the touch minute.
- Two kinds of columns are known only at the signal and are listed in the summary's `atSignal`: `volTouch` (the touch candle's
  own volume, known at its close, the first deciding 5m close) and `srReachedSig_cont`, `srReachedSig_rev` (the channel reached
  by the side's N1 signal). The cut test of item s2.5 compares them at the signal's close plus one minute, every other column at
  the touch minute.

The zone factors (FVG, S/R channel, Liquidity Swings) depend on the trade's side, so each has a `_cont` and a `_rev` column:
"between the level and 1.5R" is read from the level in the trade's direction over 1.5 times `rTyp`, the typical stop of
rules.md section 7 (the median reversal P1 stop, N1 at the next 1m open, of the same window over the 20 days before, in
percent of the level), which is known at the touch.

## The counts per set

| Set | Coins with rows | Rows | Touch rows | `row5` differing | Size mismatches | Compute |
|---|---|---|---|---|---|---|
| learning (2022-04-25 to 2026-04-25) | 15 of 15 | 275,640 | 275,640 | 0 | 0 | 110.9 s |
| validation (2020-07-01 to 2022-04-25) | 12 of 15 | 105,555 | 105,555 | 0 | 0 | 63.2 s |
| exam (2019-01-01 to 2020-07-01) | 9 of 15 | 52,440 | 52,440 | 0 | 0 | 40.6 s |

The coins without rows are those without candles in the set (`events.md`): BNB, JUP and JTO on the validation, SOL, BNB, DOT,
JUP, CRV and JTO on the exam. Their files exist with 0 rows. The 45 files take 123 MB under `%LOCALAPPDATA%`, nothing in
OneDrive. All 28 factors hold data on the learning set. Two of the 71 factor columns, the Liquidity Swings zone volume, are
NaN on every row (point 7 below).

## Each factor on the learning set

Shares in percent of the 275,640 rows of the 15 coins, "no data" being NaN (no master row, no box candles, a killzone not yet
ended, the 1H swing missing). The states are those of `rules.md` and SPEC section 3, the codes in `factors` of every summary.

| # | Step | Factor | Column | States and their shares in percent of the rows |
|---|---|---|---|---|
| 1 | Bias | swing structure 1W, 1D, 4H, 1H, 15m | `sw_1w` | -1 55.4, 1 44.5, no data 0.1 |
| 1 | Bias | swing structure 1W, 1D, 4H, 1H, 15m | `sw_1d` | -1 55.4, 1 44.6, no data 0.0 |
| 1 | Bias | swing structure 1W, 1D, 4H, 1H, 15m | `sw_4h` | -1 51.2, 1 48.8, no data 0.0 |
| 1 | Bias | swing structure 1W, 1D, 4H, 1H, 15m | `sw_1h` | -1 50.8, 1 49.2 |
| 1 | Bias | swing structure 1W, 1D, 4H, 1H, 15m | `sw_15m` | -1 50.4, 1 49.6 |
| 2 | Bias | internal structure on the same | `in_1w` | -1 52.7, 0 1.4, 1 45.9, no data 0.1 |
| 2 | Bias | internal structure on the same | `in_1d` | -1 51.5, 0 0.1, 1 48.4, no data 0.0 |
| 2 | Bias | internal structure on the same | `in_4h` | -1 50.8, 0 0.0, 1 49.1, no data 0.0 |
| 2 | Bias | internal structure on the same | `in_1h` | -1 50.0, 0 0.0, 1 50.0 |
| 2 | Bias | internal structure on the same | `in_15m` | -1 49.7, 0 0.0, 1 50.3 |
| 3 | Bias | EMA channel on the same | `ema_1w` | -1 49.8, 0 25.0, 1 25.2, no data 0.1 |
| 3 | Bias | EMA channel on the same | `ema_1d` | -1 43.8, 0 26.0, 1 30.2, no data 0.0 |
| 3 | Bias | EMA channel on the same | `ema_4h` | -1 38.6, 0 26.3, 1 35.1, no data 0.0 |
| 3 | Bias | EMA channel on the same | `ema_1h` | -1 35.9, 0 28.9, 1 35.2 |
| 3 | Bias | EMA channel on the same | `ema_15m` | -1 40.1, 0 19.9, 1 40.0 |
| 4 | Bias | alignment of the 1D, 4H, 1H and 15m swing | `align` | 2 28.0, 3 46.8, 4 25.1, no data 0.0 |
| 4 | Bias | alignment of the 1D, 4H, 1H and 15m swing | `alignDir` | -1 38.5, 0 28.0, 1 33.5, no data 0.0 |
| 5 | Bias | swing against internal on 4H and 1H | `agree_4h` | 0 38.0, 1 62.0, no data 0.0 |
| 5 | Bias | swing against internal on 4H and 1H | `agree_1h` | 0 39.7, 1 60.3 |
| 6 | Location | price in yesterday's range | `dayPos` | 0 13.1, 1 36.8, 2 36.8, 3 13.3, no data 0.0 |
| 7 | Location | price in today's range so far | `todayPos` | 1 50.2, 2 49.6, no data 0.2 |
| 8 | Location | price against the box's middle, with the bias | `boxPD` | 1 49.4, 2 50.6 |
| 8 | Location | price against the box's middle, with the bias | `boxPDBias` | 0 51.8, 1 48.2 |
| 9 | Location | previous Daily, 4H, Weekly level near | `dailyNear` | 0 52.1, 1 14.6, 2 7.3, 3 26.0 |
| 10 | Location | FVG of 15m, 1H, 4H, Daily | `fvg15m_cont` | 0 71.5, 1 10.7, 2 17.0, no data 0.7 |
| 10 | Location | FVG of 15m, 1H, 4H, Daily | `fvg15m_rev` | 0 70.6, 1 10.7, 2 18.0, no data 0.7 |
| 10 | Location | FVG of 15m, 1H, 4H, Daily | `fvg1h_cont` | 0 82.7, 1 6.2, 2 10.4, no data 0.8 |
| 10 | Location | FVG of 15m, 1H, 4H, Daily | `fvg1h_rev` | 0 87.6, 1 6.2, 2 5.5, no data 0.8 |
| 10 | Location | FVG of 15m, 1H, 4H, Daily | `fvg4h_cont` | 0 87.7, 1 5.8, 2 5.7, no data 0.8 |
| 10 | Location | FVG of 15m, 1H, 4H, Daily | `fvg4h_rev` | 0 92.2, 1 5.8, 2 1.3, no data 0.8 |
| 10 | Location | FVG of 15m, 1H, 4H, Daily | `fvg1d_cont` | 0 94.5, 1 3.0, 2 1.7, no data 0.8 |
| 10 | Location | FVG of 15m, 1H, 4H, Daily | `fvg1d_rev` | 0 95.4, 1 3.0, 2 0.8, no data 0.8 |
| 11 | Location | S/R channel of 15m, 1H, 4H | `sr15m_cont` | 0 47.5, 1 35.8, 2 16.3, no data 0.5 |
| 11 | Location | S/R channel of 15m, 1H, 4H | `sr15m_rev` | 0 52.7, 1 35.8, 2 11.1, no data 0.5 |
| 11 | Location | S/R channel of 15m, 1H, 4H | `sr1h_cont` | 0 73.1, 1 16.5, 2 9.8, no data 0.6 |
| 11 | Location | S/R channel of 15m, 1H, 4H | `sr1h_rev` | 0 75.7, 1 16.5, 2 7.2, no data 0.6 |
| 11 | Location | S/R channel of 15m, 1H, 4H | `sr4h_cont` | 0 85.1, 1 11.8, 2 2.4, no data 0.7 |
| 11 | Location | S/R channel of 15m, 1H, 4H | `sr4h_rev` | 0 81.8, 1 11.8, 2 5.7, no data 0.7 |
| 12 | Location | a 1H or 4H S/R channel reached | `srReached` | 0 67.6, 1 32.4 |
| 12 | Location | a 1H or 4H S/R channel reached | `srReachedSig_cont` | 0 44.7, 1 34.3, no data 21.0 |
| 12 | Location | a 1H or 4H S/R channel reached | `srReachedSig_rev` | 0 45.2, 1 26.9, no data 28.0 |
| 13 | Location | Liquidity Swings level of 15m, 1H, and its zone volume | `liq15m_cont` | 0 81.7, 1 11.1, 2 6.9, no data 0.3 |
| 13 | Location | Liquidity Swings level of 15m, 1H, and its zone volume | `liq15m_rev` | 0 86.9, 1 11.1, 2 1.7, no data 0.3 |
| 13 | Location | Liquidity Swings level of 15m, 1H, and its zone volume | `liq1h_cont` | 0 92.6, 1 2.7, 2 4.2, no data 0.5 |
| 13 | Location | Liquidity Swings level of 15m, 1H, and its zone volume | `liq1h_rev` | 0 96.4, 1 2.7, 2 0.4, no data 0.5 |
| 13 | Location | Liquidity Swings level of 15m, 1H, and its zone volume | `liqVol15m` | no data 100.0 |
| 13 | Location | Liquidity Swings level of 15m, 1H, and its zone volume | `liqVol1h` | no data 100.0 |
| 14 | Location | equal highs or lows | `eq` | 0 85.1, 1 14.9 |
| 15 | Location | the nearest untouched level with the bias and against it | `levelWith` | 0 66.6, 1 16.0, 2 7.8, 3 9.6 |
| 15 | Location | the nearest untouched level with the bias and against it | `levelAgainst` | 0 64.8, 1 17.0, 2 8.2, 3 9.9 |
| 16 | Location | the level's age | `age` | 1 21.7, 2 21.0, 3 42.8, 4 14.5 |
| 17 | Time | the window and the minute into it | `w` | 1 11.2, 2 8.3, 3 9.8, 4 19.6, 5 4.7, 6 8.0, 7 4.9, 8 6.2, 9 9.3, 10 18.0 |
| 17 | Time | the window and the minute into it | `minBand` | 1 37.4, 2 59.1, 3 3.5 |
| 18 | Time | the sequence | `seq_pNYPM` | -2 12.1, -1 9.5, 0 50.8, 1 9.4, 2 12.6, 3 4.9, no data 0.6 |
| 18 | Time | the sequence | `seq_Asia` | -2 5.0, -1 5.2, 0 68.5, 1 4.7, 2 4.7, 3 0.6, no data 11.4 |
| 18 | Time | the sequence | `seq_London` | -2 5.5, -1 5.0, 0 48.8, 1 5.0, 2 5.6, 3 0.7, no data 29.4 |
| 18 | Time | the sequence | `seq_NYAM` | -2 2.0, -1 2.1, 0 38.8, 1 1.6, 2 1.7, 3 0.2, no data 53.6 |
| 18 | Time | the sequence | `seq_Lunch` | -2 1.6, -1 1.6, 0 27.1, 1 1.4, 2 1.5, 3 0.1, no data 66.6 |
| 18 | Time | the sequence | `seq_NYPM` | -2 1.9, -1 1.8, 0 9.5, 1 1.8, 2 2.1, 3 0.8, no data 82.1 |
| 19 | Time | a level taken in the window just before | `prevWin` | 0 38.3, 1 34.0, 2 27.7, no data 0.0 |
| 20 | Time | whipsaws today so far | `whipsaws` | 0 27.3, 1 17.6, 2 55.1 |
| 21 | Time | the day of the week | `weekday` | 0 71.3, 1 13.6, 2 15.2 |
| 22 | Time | the last take today before this one | `lastTake` | 0 10.4, 1 54.5, 2 35.0 |
| 23 | Approach | levels taken on the way to the touch | `onTheWay` | 0 64.8, 1 18.6, 2 16.6 |
| 24 | Approach | the move into the level left an FVG | `moveFvg` | 0 54.1, 1 45.9 |
| 25 | Approach | the box's range against its own last 20 | `boxRange` | 1 41.7, 2 29.6, 3 28.6, no data 0.2 |
| 26 | Approach | the window's opening range so far | `openRange` | 0 47.1, 1 25.5, 2 25.8, no data 1.6 |
| 27 | Approach | the touch candle's volume against its average | `vol` | 0 76.6, 1 23.4, no data 0.0 |
| 27 | Approach | the touch candle's volume against its average | `volTouch` | 0 52.0, 1 48.0, no data 0.0 |
| 28 | Approach | RSI 15m and its divergence | `rsi15` | -1 3.2, 0 93.4, 1 3.3, no data 0.0 |
| 28 | Approach | RSI 15m and its divergence | `rsiDiv` | -1 7.0, 0 84.6, 1 8.3 |

The codes: structure and EMA 1 up, -1 down, 0 mixed. `dayPos` and `todayPos` 0 below, 1 lower half, 2 upper half, 3 above.
`boxPD` 1 discount, 2 premium, `boxPDBias` 1 with the 1H swing. Bands 3 within 0.25 percent, 2 within 0.5, 1 within 1.0, 0
far or none. Zones 1 at the level, 2 between the level and 1.5R, 0 none. `age` 1 under 15 minutes, 2 15 to 60, 3 over 60, 4
born yesterday. `minBand` 1 first 30 minutes, 2 middle, 3 last 10. The sequence 0 neither side of its reference taken, 1 took
the high and closed back inside, 2 took the high and closed beyond it, -1 and -2 the same on the low, 3 both. `prevWin` 1 with
the bias, 2 against. `lastTake` 1 continuation, 2 reversal. `boxRange` 1 tight, 2 normal, 3 wide. `openRange` 1 broken up, 2
broken down. `rsi15` 1 above 70, -1 below 30. `rsiDiv` 1 with the move into the level, -1 against it.

What the shares say, as facts for stage 4 and not as findings: the master's swing bias holds no mixed state on any timeframe
(the swing trend is always up or down), so the alignment never reads 0 or 1 and the box against the bias is never NaN. The
selection of touched levels shows in the box range (41.7 percent tight against the 33 a random box gives) and in the
previous Daily, 4H or Weekly level within 0.25 percent of the touched one (26.0 percent, the 4H levels sitting near the boxes).
More than half the touches (55.1 percent) come after two or more whipsaws the same Nexus day.

## The runtime

A coin takes 2.3 to 9.5 s on the learning set, of which 1.4 to 7.6 s load the candles and the master rows and 0.6 to 2.3 s
read the touches. The three sets took 214.7 s of compute in four queue jobs that ran from 23:22:56 to 23:24:56 Berlin
(18:22 to 18:24 New York). A rebuild of one coin runs in the foreground in under ten seconds.

## What SPEC left open and how it was read

1. **The bias.** SPEC names the 1H swing for the box's middle. The same 1H swing (`sw_1h`) is the bias of every factor that
   reads "with the bias": the box's middle, the nearest level with and against it, the level taken in the window before.
2. **The box's middle with the bias.** Two columns: `boxPD` the absolute side (1 below the middle, 2 at or above it) and
   `boxPDBias` 1 when it suits the bias (discount and up, premium and down). The box of a daily level is the candle that made it
   (the previous Daily, 4H or Weekly candle), of a killzone level its window, both from the candles.
3. **The previous Daily, 4H, Weekly level near.** The distance is measured from the touched level, not from the close, and the
   touched level itself is left out (a PDH touch would else always read near). Only levels still standing (`*Taken` 0) count.
4. **"Between the level and 1.5R".** 1.5R needs a stop, and the trade's own stop is known only at the signal. The typical stop of
   rules.md section 7 (the median sweep stop of the same window over the 20 days before) is known at the touch, so it sets the
   reach, read per side. With no earlier stop in the 20 days the state is NaN unless the zone is at the level.
5. **The zones as prices.** The FVG of 15m is the 15m row's own, 1H and 4H the 5m row's `_1h` and `_4h`, the Daily the Daily row's
   own, each with its height, so a zone at the level is one within 0.25 percent of it or holding it. The master gives an S/R
   channel only as its near edge (no height), so a channel is at the level when its edge is within 0.25 percent, or when the
   close is inside one and the close is within 0.25 percent of the level. The Liquidity Swings levels are points.
6. **A channel reached.** No Daily S/R channel exists in the master table (15m, 1H, 4H only), so the factor reads 1H and 4H.
   `srReached` is 1 when the close sits inside one or the near edge on the touch's side lies at or before the level (the touch
   wick reaches it). "Or reached between the touch and the signal" is the inside flag at the side's N1 signal row, in the two
   `atSignal` columns.
7. **The Liquidity Swings zone volume.** `engine/liquidity-swings.js` and `engine/drawn.js` give the volume only as the label text
   of a whole series run, never as a number as it stood at a moment, and rules.md fixes no threshold for high or low. The two
   columns `liqVol15m` and `liqVol1h` are NaN on every row. The master holds no 4H Liquidity Swings, so the factor reads 15m and
   1H as SPEC says.
8. **The equal highs and lows.** Any of the six master columns (own, 15m, 1H, highs and lows) within 0.25 percent of the level.
9. **The level's age.** "Born yesterday" is a birth at or before the open of the touch's Nexus day (its Asia open). A previous
   day's level born at 00:00 UTC is then always yesterday's, in summer (00:00 UTC is the Asia open) and in winter alike.
10. **The minute into the window.** The first 30 minutes come first, then the last 10, so a 30 minute window (Before PM) is all
    "first" and a 60 minute window has its middle from 30 to 50.
11. **The sequence.** Each killzone against the box before it (program 5.6): yesterday's New York PM against yesterday's Lunch,
    Asia against yesterday's New York PM, London against Asia, New York AM against London, Lunch against New York AM, New York
    PM against Lunch. "Took" is the level ledger's touch inside the killzone (a reference level taken before the killzone opened
    is dead and is not the killzone's take). "Continued" is the killzone's last close beyond the taken side, "reversed" back
    inside. NaN while the killzone has not ended, before the set's first day, or when its window holds no candle.
12. **A level taken in the window just before.** The window before the one the touch fell in (Asia's is yesterday's After PM), its
    last touch read against the bias. NaN when it took one and the bias is missing.
13. **Whipsaws and the last take.** The touches of the same Nexus day before this one. The last take is the latest earlier touch
    whose deciding close came by the touch minute.
14. **The move into the level left an FVG.** A 5m FVG in the touch's direction known in the 30 minutes before the touch (known
    after the touch minute minus 30, at or before it).
15. **The box's range against its last 20.** The range in percent of its low against the 20 boxes of the same killzone before it
    (outage days skipped), the percentiles by linear interpolation. A daily level reads its own candle against the 20 candles
    of the same timeframe before it.
16. **The opening range.** The window the touch fell in, its first 30 minutes' 5m high and low, the first 5m close beyond either
    after them and by the touch minute. A touch inside the first 30 minutes reads inside.
17. **The touch candle's volume.** SPEC asks for the touch candle, which is still forming at the touch. `vol` reads the last
    closed 5m candle (the row before the touch candle) and keeps the touch minute rule, `volTouch` the touch candle at its close
    (an `atSignal` column).
18. **The RSI divergence.** `engine/rsi-divergence.js` on the 15m candles from 40 days before the set, the latest divergence
    known in the 3 hours before the touch (the span of the engine's own `conditions.js` rule), 1 when it points the way of the
    move into the level (a bull at a high), -1 against it.
19. **Swing against internal.** 1 when the two states are equal, 0 otherwise.

## Not touched

The trader's server on 8000, the detector, `04_setups/`, `cockpit/web/`, `cockpit/server/` and `cockpit/engine/` were not
touched. No commit, no checkout. The history was opened read only (`new DatabaseSync(path, { readOnly: true })` through
`tools/find-setups.js` `load`).
