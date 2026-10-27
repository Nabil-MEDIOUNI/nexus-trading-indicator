# The touch outcomes (item s2.3, 2026-10-26, rebuilt by item s2.2b on 2026-10-27)

## The stop fix of 2026-10-27 05:17 Berlin (00:17 New York): no stop on the tick grid

`rules.md` section 2026-10-27 05:05: a stop is one tick past its extreme, never rounded to a grid. `stopsOf` no longer rounds
P1 to P6 to the nearest multiple of the tick (`snapTo`) and writes each stop with 12 significant digits instead
(`cleanPrice`), which only removes the float error of the sum (71.71 minus 0.01 is 71.69999999999999), so a 1m candle at exactly
the stop's price still touches it. The N5 and N8 limits keep their place on the grid. Two new tests in
`tests/concepts-touches.test.js` (15 tests, both fail on the file of 03:24, kept as `concepts/v36b-touches.js.bak`). The second
script now agrees on every column of every compared play (`touches_check.md`, item s3.4 passed).

Rebuilt from 05:17 to 05:26 Berlin (00:17 to 00:26 New York) in the queue jobs `stopfix-b-touches-1` to 3 and
`stopfix-b-reading-1` and 2, all with exit code 0, every coin of the three sets. The build of 04:17 was moved, never deleted,
to `%LOCALAPPDATA%/nexus-cockpit/research/concepts/v36b-build/<set>/`, a first rebuild without the float fix to
`concepts/stopfix-a-build/`. The rows stay the same (268,653, 102,691 and 50,965). Plays at 1.5R:

| Set | Plays with a trade before | after | Reason 14 before | after |
|---|---|---|---|---|
| learning | 30,149,371 of 70,924,392 | 30,152,090 | 9,020,173 | 9,013,922 |
| validation | 11,686,400 of 27,110,424 | 11,686,599 | 3,311,602 | 3,311,233 |
| exam | 5,131,562 of 13,454,760 | 5,131,675 | 1,681,618 | 1,681,426 |

Most of the change sits on CRV after 2025-05-08, where Kraken prints in steps of 0.0001 while the tick stays 0.001, so the
rounding had moved the stop by up to half a tick: 2,332 of the 2,719 more learning trades are CRV, the rest spread over ten
coins (LTC 114, SOL 99, ALGO 70, LINK 34, ATOM 27, DOT 15, ADA 10, JUP 10, JTO 4, XRP 4), each a stop whose extreme lay off
the first month's grid. The validation gains 199 trades (CRV 105, LTC 35), the exam 113 (LTC 69). A stop that is reached one minute earlier also ends the first trade
earlier, which can move the reversal side's signal: on the learning set 24 plays gained a signal (reason 1 from 17,870,524 to
17,870,500). N1 with P1 at 1.5R moves by a handful of trades and no rate moves by 0.1 point: learning continuation 42.4 percent
of 186,469 (186,467 before), reversal 41.2 of 188,639 (188,629), the first side only 42.5 of 140,605 and 41.2 of 102,380, the
pre-check's subset 43.3 of 39,821 and 41.2 of 33,231. The validation and the exam keep every N1 P1 count. The reading tables
move by a few rows per state on the learning set for the same reason (`concepts/reading-counts.json`, the build of 04:17 in
`concepts/v36b-build/reading-counts.json`).

## The rebuild of 2026-10-27 (item s2.2b): the definitions made to match the Cockpit chart

`touches.js` now follows `rules.md` and `SPEC.md`, the sections of 2026-10-27 03:15 Berlin (2026-10-26 21:15 New York).
Rebuilt on 2026-10-27 from 03:41 to 03:50 Berlin (21:41 to 21:50 New York) in the queue jobs `fix-touches-1` to
`fix-touches-3`, all with exit code 0, on the events of `fix-events-1` and `fix-events-2` (events.md). The build of
2026-10-26 (v35) was moved, never deleted, to `%LOCALAPPDATA%/nexus-cockpit/research/concepts/v35-build/`. The sections
after this one describe the v35 build where they are not restated here. What changed:

1. **Bad prints (rule 9).** `prepare` cuts the 1m candles with `clean.js` at 10 percent and rebuilds the 5m and 15m candles
   from the cut minutes, so no stop, no N5 middle, no P6 depth and no play reads a bad print. Cut minutes among those loaded:
   109 on the learning set, 84 on the validation, 59 on the exam (`badPrints` in each summary). The gaps the chart draws read
   the candles as they are.
2. **N6 (rule 2).** The limit sits at the near edge of the nearest gap the 5m chart draws in the trade's direction at the
   signal: the 15m, 1H, 4H and Daily gaps of `engine/fvg.js`, valid, fresh (no 5m candle came back into it, `drawn.js`
   D133), at least 0.25 ATR 14 tall, the nearest per side per timeframe (`drawnFvgIndex`, the rules of `drawn.js`
   `fvgShown`). The 5m gap no longer counts. The 1H, 4H and Daily candles are read 60, 200 and 800 days before the set.
3. **N8 and G6 (rule 3).** The leg is the 1H leg of the master row at the last 1H close before the touch when it moves
   toward the level, its end the extreme of the minutes up to the touch minute (`legInto`). Without such a leg there is no
   N8 and no G6 (reason 5). G6 lies beyond the leg's end, so it serves the continuation, and for the reversal only a fill
   already past it.
4. **P3 and P4 (rule 4).** The last 5m and 15m swing point the chart draws, the labels of `engine/market.js`
   `swingStructureSeries` with length 10 confirmed by the signal (`swingPointsOf`), not the TradingView pivot of 10.
5. **P5 (rule 5).** The far end of the 1H leg on the trade's protective side: the origin for a trade with the leg, the
   running extreme up to the signal for a trade against it. Before, a trade against the leg had its stop on the wrong side.
6. **G5 (rule 6).** No change: the 15m and 1H Liquidity Swings columns of the master table are the live, untouched levels
   the chart draws, with the equal highs and lows beside them. The 4H waits for `features.js` (an engine change, not here).

The test `tests/concepts-touches.test.js` holds 13 tests (7 of them fail on the v35 file), passed on 2026-10-27 03:54 Berlin.
The cut test of `cut.js` on the rebuilt BTC learning table (byte for byte the same build as a scratch build of 03:30)
compared 42,291,119 values and found 0 differing (`concepts/audit/s22b-cut-BTC.json`).

**The counts per set after the rebuild** (plays at 1.5R, 264 a row):

| Set | Rows before | Rows after | Plays with a trade before | after | Size after |
|---|---|---|---|---|---|
| learning | 275,640 | 268,653 | 28,516,132 of 72,768,960 | 30,149,371 of 70,924,392 | 3.51 GB |
| validation | 105,555 | 102,691 | 11,089,487 of 27,866,520 | 11,686,400 of 27,110,424 | 1.34 GB |
| exam | 52,440 | 50,965 | 4,845,837 of 13,844,160 | 5,131,562 of 13,454,760 | 0.66 GB |

The rows fall with the touches (events.md: the 4H, Daily and Weekly levels now die at the end of their own candle). The
trades rise because P5 now has a stop against the leg and N6 nearly always finds a drawn gap (reason 3 fell from 2,732,572
to 81,508 learning plays), while N8 lost the touches without a leg into the level (reason 5 now 2,078,740 learning plays).

**The raw rate of N1 with P1 at 1.5R, before and after** (the market at the next 1m open, the target traded through by one
tick, 15 coins):

| Set | Continuation before | after | Reversal before | after |
|---|---|---|---|---|
| learning, every trade of the side | 42.4 of 191,768 | 42.4 of 186,467 | 41.2 of 192,800 | 41.2 of 188,629 |
| learning, the first side only | 42.5 of 144,887 | 42.5 of 140,603 | 41.3 of 104,576 | 41.2 of 102,373 |
| learning, the pre-check's subset | 43.3 of 39,811 | 43.3 of 39,818 | 41.2 of 33,259 | 41.2 of 33,226 |
| validation, every trade | 42.5 of 73,857 | 42.5 of 71,631 | 42.6 of 74,081 | 42.6 of 72,384 |
| exam, every trade | 44.1 of 31,913 | 44.0 of 30,935 | 43.0 of 33,964 | 43.0 of 33,159 |

The win rate in percent of the trades. N1 with P1 hardly moves: its entry and stop read neither the gaps nor the legs, and
the bad prints are 109 minutes in four years. Break even at 1.5R stays 40 percent. Per window the learning rates move by 0.3
points at most, except After London, the window that lost the most 4H touches: continuation 42.4 to 42.7 percent (13,857
then 11,358 trades), reversal as the first side 42.3 to 41.1 (5,081 then 4,005).

**The plays the change moved** (learning, the fill at the signal, win rate in percent of the trades,
`02_common/s22b_counts.js`, `concepts/s22b-counts.json`):

| Play at 1.5R | Continuation before | after | Reversal before | after |
|---|---|---|---|---|
| N1 P3 | 41.0 of 216,791 | 40.9 of 211,352 | 41.7 of 130,277 | 41.6 of 129,838 |
| N1 P4 | 41.1 of 213,888 | 41.0 of 209,472 | 41.3 of 150,588 | 41.4 of 138,913 |
| N1 P5 | 41.5 of 138,238 | 41.0 of 210,238 | 40.3 of 73,783 | 40.7 of 190,468 |
| N5 P1 | 35.4 of 42,041 | 35.4 of 40,311 | 37.1 of 57,481 | 37.2 of 56,354 |
| N6 P1 | 17.9 of 3,252 | 20.0 of 70 | 39.2 of 28,179 | 41.6 of 6,887 |
| N6 P2 | 36.4 of 25,096 | 6.9 of 248 | 36.5 of 10,640 | 10.4 of 96 |
| N8 P1 | 36.6 of 254 | 50.3 of 143 | 39.7 of 14,644 | 42.6 of 1,824 |
| N8 P2 | 36.6 of 1,097 | 41.6 of 293 | 37.5 of 6,412 | 38.5 of 684 |
| N1 P1, G6a | 33.3 of 28,401 | 21.9 of 80,596 | 29.3 of 12,690 | none |
| N1 P1, G6b | 27.7 of 88,565 | 13.3 of 96,544 | 28.0 of 13,513 | none |

A drawn gap of 15m and up lies far from the signal, so its limit sits past the P1 and P2 stops on most touches (reason 14)
and N6 makes few trades. These are pooled counts of the data, never a finding: stage 4 reads the cells.

## The build of 2026-10-26 (v35)

`02_common/touches.js` builds section 2 of `SPEC.md` for one set and one coin. The half built file an earlier agent left was
read against SPEC and rewritten: it called a function that did not exist, took the fill 2 minutes late as the reference trade,
let N3 skip a 15m close that did not confirm, and kept R values in Float32 so a target passed by exactly one tick could flip.
The range trees, the pivots, the tick and the Berlin clock were kept.

Built on 2026-10-26 from 22:59 to 23:03 Berlin (17:59 to 18:03 New York) through the queue, four jobs `touches-1` to
`touches-4` (their `.cmd`, `.out`, `.err` and `.done` under `%LOCALAPPDATA%/nexus-cockpit/research/concepts/jobs/`), all four
with exit code 0. Commit `72924f8`, the history `kraken-history.sqlite` of 3,175,030,784 bytes last changed 2026-10-26 22:58
Berlin, opened read only, the master table `research/edge/v2`, no seed (the build is deterministic). The counts come from
`02_common/touches_counts.js`, which reads the 45 summaries and writes `concepts/touches-counts.json`. The test
`tests/concepts-touches.test.js` passed 8 of 8 on 2026-10-26 22:58 Berlin (17:58 New York).

## What a row holds

One row per touch event of `events-<coin>.jsonl`, in the file's order, so stage 3 joins the chart reading by the index. The
file `touches-<coin>.f32` holds Float32 values, `n` rows times 3,262 columns, the names in `touches-<coin>.json` `cols`.
Every price is stored in ticks from the level's price, `(price - level) / tick`, which keeps a price on the tick grid exact.
Every time is in minutes since 2017-01-01 UTC (the master table's `tmin`), the day in days since 2017-01-01.

**The facts (30 columns):** `coin` (the index in the coin list), `set` (1 learning, 2 validation, 3 exam), `day` (the Nexus
trading day), `w` (the window the touch fell in, codes of SPEC section 1), `wPlay` (the window the trade plays in: the
killzone for a `before` touch, else `w`), `rel` (0 none, 1 before, 2 within, 3 after), `fromKz`, `levelKind` (1 box, 2 daily),
`levelName` (1 Asia high to 16 PWL in the order of `NAMES`), `side` (1 a high, -1 a low), `levelPrice`, `tick`, `tTouch`,
`tWinOpen`, `tWinClose`, `minIntoWindow`, `tSignal5` and `tSignal15` (the first deciding closes), `beyond5` and `beyond15`,
`firstSide` and `firstSide15` (1 continuation, 2 reversal), `outcome` (1 continuation, 2 reversal, 3 whipsaw, 0 neither),
`whipsaw` and `whipsaw15`, `yours`, `row5` (the master table's 5m row at the last close at or before the touch), `g3T` (the
other side of the box, for a daily level the other side of the previous day's range), `g6aT` and `g6bT` (the leg's end plus
0.236 and 0.618 of the 5m leg into the touch).

**Per side and entry (64 columns):** `sig_<side>_<entry>` (the signal minute), `limT_<side>_<entry>` (a limit's price),
`g4T_<side>_<entry>` (the next untouched level in the trade's direction alive at the signal), `g5T_<side>_<entry>` (the
nearest Liquidity Swings 15m or 1H level or equal highs or lows from the 5m row at the signal).

**Per side, entry, stop and fill, a block of 12 columns** `<side>_<entry>_<stop>_f<delay>_<field>`: `why` (0 a trade),
`fill`, `fillT`, `stopT`, `stopFillT` (the worse of the stop and the open of the stop minute), `stopAt` (the first minute
whose wick reaches the stop), `favT` (the best price for the trade before the stop minute), `stopMinFavT` (the stop minute's
own best price), `preFillFavT` (a limit's best price between the order and the fill), `g1At` (the minute 1.5R traded through
by one tick), `advG1T` (the worst price against the trade before that exit), `yours`. The continuation plays P1 to P6, the
reversal P1 to P5. A market entry (N1, N2, N3, N7) has the fills 0, 1, 2 and 5 minutes after the signal, a limit (N4, N5,
N6, N8) the order at the signal and 2 minutes after it. That is 264 blocks a row.

**Every target from one block.** The block holds the whole path up to the stop, so `resolve` in `touches.js` gives the result
at any target exactly: won when `favT` passes the target by one tick, else lost at `stopFillT`, a tie when the stop minute
passed the target too (the stop counts), cancelled when a limit's `preFillFavT` passed it first, unresolved when no stop came
within 43,200 minutes. `playOf(tab, row, side, entry, stop, fill, target)` reads the ten targets G1, G2 at 1.2, 2, 2.5 and 3R,
G3, G4, G5, G6a and G6b, a price target under 1.2R or against the trade gives no trade, and adds `boxOtherSide` and
`nextLevelReached` (reached before the stop) and `minToTarget` (1.5R only).

## The counts per set

Plays are counted at 1.5R, 264 a row.

| Set | Coins with rows | Rows | Plays | With a trade | No trade | Rows yours | Continuation | Reversal | Whipsaw | Neither |
|---|---|---|---|---|---|---|---|---|---|---|
| learning (2022-04-25 to 2026-04-25) | 15 of 15 | 275,640 | 72,768,960 | 28,516,132 | 44,252,828 | 187,431 | 109,052 | 69,729 | 96,774 | 85 |
| validation (2020-07-01 to 2022-04-25) | 12 of 15 | 105,555 | 27,866,520 | 11,089,487 | 16,777,033 | 68,896 | 41,523 | 27,253 | 36,749 | 30 |
| exam (2019-01-01 to 2020-07-01) | 9 of 15 | 52,440 | 13,844,160 | 4,845,837 | 8,998,323 | 32,167 | 24,183 | 14,040 | 13,973 | 244 |

The coins without rows are those without candles in the set (events.md): BNB, JUP and JTO on the validation, SOL, BNB, DOT,
JUP, CRV and JTO on the exam. Their files exist with 0 rows. The tables take 3.60 GB, 1.38 GB and 0.68 GB under
`%LOCALAPPDATA%`, nothing in OneDrive.

Why a play makes no trade at 1.5R:

| Reason | Learning | Validation | Exam |
|---|---|---|---|
| 1 no signal on this side inside the window | 18,395,304 | 7,180,416 | 3,969,464 |
| 14 the stop on the wrong side of the entry | 9,983,446 | 3,783,847 | 1,853,886 |
| 4 N7: no 1m CHoCH in the trade's direction within 30 minutes | 3,846,260 | 1,312,556 | 964,144 |
| 7 a limit not filled before the window's close plus 60 minutes | 2,835,970 | 1,101,732 | 578,344 |
| 3 N6: no live 5m FVG in the trade's direction since the touch candle | 2,732,572 | 975,018 | 535,590 |
| 6 a limit at or beyond the signal's close on the trade's side | 2,708,398 | 984,618 | 518,876 |
| 2 N3: the next 15m close not on the same side or after the window | 2,222,108 | 833,060 | 361,064 |
| 10 a limit cancelled, 1.5R reached before the fill | 1,480,144 | 586,396 | 207,700 |
| 12 unresolved within 30 days of candles | 47,182 | 18,636 | 6,953 |
| 9 no stop (no swing point or leg) | 1,348 | 754 | 2,060 |
| 5 N8: no 5m swing leg at the touch | 96 | 0 | 242 |

Reason 1 is mostly the second side: it triggers only after the first trade ended and inside the window. Reason 14 is
mostly geometry, a stop of one kind that sits beyond an entry of another (BTC learning: P5 275,565 of its 657,037, the 1H
leg's origin above a long). Reason 8 (a 1m close past the stop before a limit fills) never fires: a candle that closes past
a stop on the right side has traded through the limit first, which the random test confirms on 1,000 plays.

The trades per target on the learning set, all geometries together: G1 28,516,132 (won 40.9 percent), G2 1.2R 45.7, 2R 34.8,
2.5R 30.3, 3R 26.9, G3 7,624,193 (18.9), G4 16,700,371 (21.7), G5 21,997,597 (17.4), G6a 1,902,080 (28.9), G6b 4,321,195
(26.5). These pool every entry, stop and fill and are no finding.

## The first honest numbers: N1 with P1 at 1.5R

The raw win rate of N1 (the deciding 5m close, the market at the next 1m open) with P1, the target traded through by one
tick, the stop on a touch, both in one minute the stop. Learning set, 15 coins.

| Subset | Continuation | Reversal |
|---|---|---|
| every trade of the side (first or second) | 42.4 percent of 191,768 | 41.2 percent of 192,800 |
| the side as the first side only | 42.5 percent of 144,887 | 41.3 percent of 104,576 |
| the pre-check's subset (a box level or PDH and PDL, touched inside a killzone), every trade | 43.3 percent of 39,811 | 41.2 percent of 33,259 |
| the same, first side only | 43.4 percent of 30,867 | 40.8 percent of 14,970 |

The pre-check of the program gave 43.3 percent for continuation and 41.3 for reversal. The same subset here gives 43.3 and
41.2. The counts are larger than the pre-check's (27,559 and 11,200) because every coin, both sides and the touches before
and after the killzone are played. The validation reads 42.5 and 42.6 percent (73,857 and 74,081 trades), the exam 44.1 and
43.0 (31,913 and 33,964). Break even at 1.5R is 40 percent, so both sides sit near it raw, as the program expected.

Per window the trade plays in (learning, N1 with P1 at 1.5R, the win rate in percent and the trades):

| Window | Continuation, every trade | Continuation, first side | Reversal, every trade | Reversal, first side |
|---|---|---|---|---|
| 1 Asia | 42.0 of 39,159 | 41.8 of 28,809 | 41.9 of 41,924 | 41.3 of 21,873 |
| 2 Gap | 44.8 of 2,746 | 45.6 of 2,238 | 42.0 of 2,103 | 40.9 of 938 |
| 3 London | 44.3 of 32,259 | 44.0 of 24,491 | 41.2 of 31,783 | 40.7 of 16,790 |
| 4 AfterLondon | 42.4 of 13,857 | 42.4 of 10,612 | 41.1 of 12,276 | 42.3 of 5,081 |
| 5 NYAM | 40.6 of 29,533 | 40.8 of 22,034 | 40.5 of 35,043 | 41.1 of 23,215 |
| 6 BeforeLunch | 43.5 of 3,078 | 44.0 of 2,472 | 39.9 of 2,327 | 40.7 of 1,407 |
| 7 Lunch | 41.9 of 19,257 | 42.0 of 15,220 | 41.6 of 20,356 | 42.1 of 13,095 |
| 8 BeforePM | 42.4 of 2,811 | 42.9 of 2,454 | 42.1 of 1,771 | 41.4 of 1,173 |
| 9 NYPM | 43.4 of 29,406 | 43.8 of 21,617 | 40.3 of 27,726 | 40.3 of 13,919 |
| 10 AfterPM | 41.7 of 19,662 | 41.4 of 14,940 | 42.1 of 17,491 | 42.8 of 7,085 |

The windows between the killzones hold few trades because a touch before a killzone plays in that killzone (the program's
5.2). The days behind each number are in `touches-counts.json` (`days`, summed over the coins, so coin days).

**The loss tail.** A stop fills at the worse of its price and the open of the stop minute, so a loss can be larger than 1R.
On BTC learning 19 of the 17,366 losses of N1 with P1 are worse than 2R (the worst 103.5R, a risk of a few ticks and a gap).
On JTO 1,323 of 6,839 are, the worst 3,585R (2024-03-19 00:18 UTC, a stop one tick above the fill and the open 1 percent past
it three minutes later). The win rates do not depend on it, a mean R does, so stage 4 reads it with the risk in ticks beside it.

## The runtime

One coin on the learning set takes 8 to 49 seconds (BNB 8.0 with 5,166 rows, ETH 48.7 with 20,062, BTC 42.0 of which 15.3 load
the candles and 16.8 play the rows, the first timing run of BTC alone took 31.8), far under
the 20 minutes the plan allowed. The learning set took 511 seconds of compute, the three sets 764, in four jobs that ran 4
minutes and 30 seconds.

## What SPEC left open and how it was read

1. **The table's shape.** SPEC says one row per touch, side, entry, stop and target, each play with its own exit, minutes and
   runs. Written out that is about 26,000 columns a touch, 29 GB for the learning set. The block of 12 columns a side, entry,
   stop and fill gives every target's result, R, tie, touch count, the box's other side and the next level exactly, at 3.6 GB.
   What it cannot give is the exit minute, the minutes to the target and the run against for a won target other than 1.5R.
   Those are stored for 1.5R only (`g1At`, `advG1T`). A later stage that needs them for another target replays that target
   with `playOne` on the same minutes.
2. **The first trade that frees the other side.** Every geometry has its own first trade. The row uses one: N1 with P1 at the
   next 1m open and 1.5R on the 5m (N2 with P1 on the 15m). The other side's signal is the first 5m close on its side at or
   after the minute after that trade's exit, inside the window. When that trade is unresolved the other side makes no trade.
   When it makes no trade the other side may trigger from the next close.
3. **A stop on the wrong side of the entry.** SPEC says it gives `yours` 0 and is still played. It cannot be played (it is
   hit at the fill), so it is no trade with reason 14. A stop beyond 3 percent is played with `yours` 0.
4. **A close at the level** counts as back inside, as `events.js` counts it (`beyond` needs the close past the level).
5. **The fill minute of a limit.** Inside one minute the order of the high and the low is unknown, so the fill minute's best
   price does not count for the target (a gap fill at the open does count), and its worst price does count for the stop.
6. **The limit's cancel by the target** is read per target from `preFillFavT` against the target taken from the fill price
   (the limit's price unless the open gapped through it).
7. **Prices on the tick grid.** The stops (P5 from a Float32 leg, P6) and the limits of N5 and N8 are snapped to the tick, as
   an order is. The 1.5R target counts at the target plus one tick with a tolerance of 0.02 tick for the Float32 rounding.
8. **G3 of a daily level** is the other side of the previous UTC day's range standing at the touch, as SPEC says (for a 4H or
   weekly high it is the PDL), not the other side of its own candle.
9. **The levels before the set.** G4 reads the levels of the set's own events file, so in the set's first week the levels
   born before `from` are missing from it.
10. **The `beyond5` fact of a `before` touch** is the killzone's first deciding close, the one the trade plays on (the touch's
    own close stays in the events file).

## Not touched

The trader's server on 8000, the detector, `04_setups/`, `cockpit/web/`, `cockpit/server/` and `cockpit/engine/` were not
touched. No commit, no checkout. The history was opened read only (`new DatabaseSync(path, { readOnly: true })`).
