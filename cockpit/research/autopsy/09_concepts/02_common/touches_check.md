# The touch outcomes against a second script (item s3.4, 2026-10-27)

## The rerun after the stop fix (2026-10-27 05:24 Berlin, 00:24 New York): passed, 100 percent

**Result: 2,758 of 2,758 trades agree on every column, 3,040 of 3,040 plays agree on trade or none, 0 differ. The lowest column
share is 1.0000. Passed.**

`rules.md` section 2026-10-27 05:05 settled the reading this report found open: a stop is one tick past its extreme and never
rounded to a grid, the tick stays the first month's price step, and a stop on the wrong side of the entry is no trade.
`touches.js` followed it in two steps, both tested in `tests/concepts-touches.test.js` (15 tests, the two new ones fail on the
file of 03:24, kept as `concepts/v36b-touches.js.bak`):

1. **No rounding.** `stopsOf` no longer passes the stops P1 to P6 through `snapTo` (the nearest multiple of the tick). The N5
   and N8 limits are entries, not stops, and keep their place on the grid.
2. **No float error.** The rounding had also hidden the float error of the sum: 71.71 minus 0.01 is 71.69999999999999 in a
   double, so a 1m low at exactly 71.7 did not reach the stop and a fill at the stop's price played as a trade. The first
   rebuild without the rounding (05:06 to 05:14 Berlin, 00:06 to 00:14 New York, jobs `stopfix-touches-1` to 3 and
   `stopfix-reading-1` and 2, moved to `concepts/stopfix-a-build/`) showed it: CRV agreed, but 27 plays on LTC, XRP, SOL, DOT
   and BTC differed, each a stop reached one minute later or a stop at the fill played. `cleanPrice` now writes every stop with
   12 significant digits, far finer than any tick and never a grid, as the second script writes its own.

The second rebuild ran from 05:17 to 05:26 Berlin (00:17 to 00:26 New York) in the queue jobs `stopfix-b-touches-1` to 3 and
`stopfix-b-reading-1` and 2, all with exit code 0, every coin of the three sets. The build of 04:17 was moved, never deleted,
to `concepts/v36b-build/<set>/`. The script was run unchanged on the same 1,000 rows (seed 20261027), 60 seconds:

| Column | cont fill 0 | cont fill 2 | rev fill 0 | rev fill 2 | All | Share |
|---|---|---|---|---|---|---|
| trade or none | 793/793 | 793/793 | 727/727 | 727/727 | 3,040 of 3,040 | 1.0000 |
| fill minute | 704/704 | 653/653 | 714/714 | 687/687 | 2,758 of 2,758 | 1.0000 |
| fill price | 704/704 | 653/653 | 714/714 | 687/687 | 2,758 of 2,758 | 1.0000 |
| stop price | 704/704 | 653/653 | 714/714 | 687/687 | 2,758 of 2,758 | 1.0000 |
| exit minute 1.2R (lost trades) | 360/360 | 343/343 | 419/419 | 398/398 | 1,520 of 1,520 | 1.0000 |
| R 1.2R | 704/704 | 653/653 | 714/714 | 687/687 | 2,758 of 2,758 | 1.0000 |
| exit minute 1.5R | 704/704 | 653/653 | 714/714 | 687/687 | 2,758 of 2,758 | 1.0000 |
| R 1.5R | 704/704 | 653/653 | 714/714 | 687/687 | 2,758 of 2,758 | 1.0000 |
| exit minute 2R (lost trades) | 428/428 | 401/401 | 486/486 | 462/462 | 1,777 of 1,777 | 1.0000 |
| R 2R | 704/704 | 653/653 | 714/714 | 687/687 | 2,758 of 2,758 | 1.0000 |

The counts of the draw stay as below: 960 plays without a signal, 282 no trade in both scripts (the stop at or beyond the
fill, 102 at fill 0 and 180 at fill 2), 1.2R won 1,238 of 2,758, 1.5R 1,121, 2R 981. The record of this run is
`concepts/audit/touches_check.json`, the record of the first run is kept as `concepts/v36b-build/audit/touches_check.json`
and that of the rerun on the first rebuild as `concepts/stopfix-a-build/audit/touches_check.json`.

The sections below are the first run of 05:00 Berlin on the build of 04:18, kept as they were written.

## The first run (2026-10-27 05:00 Berlin, 00:00 New York): 53 plays differed

`02_common/touches_check.py` recomputes the N1 entry, the P1 stop and the targets 1.2R, 1.5R and 2R of 1,000 touch rows from
the 1m candles and compares them with the columns of `learning/touches-<coin>.f32`. It was written from the words alone:
`SPEC.md` section 2 and its section of 2026-10-27 03:15, `rules.md` sections 2 and 4, the bad print line of the delegation
table and the sections of 2026-10-27. It never opened `touches.js`, `events.js` or `touches.md`. Run on 2026-10-27 at 05:00
Berlin (00:00 New York) in the foreground, 49 seconds, commit `72924f8`, the history `kraken-history.sqlite` opened read only.
The tables were built at 04:18 Berlin by the same commit. The full record, every play with the table's columns, my values and
the second reading below, is `concepts/audit/touches_check.json` under `%LOCALAPPDATA%/nexus-cockpit/research/`.

**Result: 2,705 of 2,758 trades agree on every column, 53 differ, all 53 on CRV after 2025-05-08, all 53 from one rule read two
ways (the P1 stop placed on the tick grid). The lowest column share is 0.978 (the stop price, reversal at fill 0). Not passed:
the bar is 100 percent.**

## What the script reads and what it computes

From each row it reads only the facts: the coin, the level's side and price, the touch minute and the signal minute of N1 for
each side (`sig_cont_N1`, `sig_rev_N1`). Everything else comes from the 1m candles:

| Value | As the script reads the words |
|---|---|
| The tick | the smallest positive difference of the 1m prices in the set's first month (2022-04-25 to 2022-05-25, a coin that starts later reads its own first 30 days), rounded to the power of ten the float difference stands for. Equal to the table's tick on all 15 coins |
| The bad print cut | a 1m high more than 10 percent above the high of both the stored candle before and the one after is cut to the higher of those two highs, a low more than 10 percent below both neighbours' lows to the lower of the two, never inside the candle's own body. Applied to the stop, the fill and the play (rules.md 03:15 point 9 and 04:15 point 1) |
| Fill 0 | the open of the first stored 1m candle at or after the deciding 5m close (an empty minute fills at the next traded minute's open) |
| Fill 2 | the same at or after the close plus 2 minutes |
| P1 for a reversal | one tick past the extreme of the cut 1m candles from the touch minute to the signal (the signal candle excluded, it opens at the close) |
| P1 for a continuation | one tick past the far side of the 5m candle whose close is the signal (its five 1m candles, cut) |
| No trade | no signal on the side, no candle after the signal, or the stop at or beyond the fill on the trade's side |
| The play | from the fill candle on, 30 days of minutes at most. The stop counts on a touch and fills at the worse of its price and the open past it. A target at fill plus k times the risk counts when a high trades through it by one tick (a low for a short). A candle reaching both is the stop. No time exit |

The table's play columns are decoded as follows: `fill` the fill minute, `fillT`, `stopT` and `stopFillT` the fill, stop and
stop fill prices in ticks from the level, `stopAt` the stop minute, `g1At` the minute 1.5R was reached, `favT` the best price
before the stop minute. So 1.5R is won when `g1At` is set, 1.2R and 2R are won when `favT` trades through the target by a tick,
and a lost trade's R is the stop fill against the risk. The table holds no exit minute for a won 1.2R or 2R trade, so the
exit minute of those two targets is compared on the lost trades only, their R on every trade.

## The draw

The generator `numpy.random.default_rng(20261027)` draws 1,000 of the 268,653 rows of the 15 coins without repetition (ADA
88, ALGO 68, ATOM 72, BNB 15, BTC 80, CRV 86, DOGE 68, DOT 59, ETH 75, JTO 42, JUP 32, LINK 92, LTC 75, SOL 81, XRP 67). Each
row gives four plays (continuation and reversal, fill 0 and fill 2): 4,000 plays, 960 without a signal on the side in both
scripts (left out), 3,040 compared. Of those, 2,758 are trades in both scripts and 282 are no trade in both (the stop at or
beyond the fill, 102 at fill 0 and 180 at fill 2, the table's reason 14). Among the trades, 1.2R won 1,238 and lost 1,520,
1.5R won 1,121 and lost 1,637, 2R won 981 and lost 1,777, none was unresolved after 30 days.

## The agreement per column

| Column | cont fill 0 | cont fill 2 | rev fill 0 | rev fill 2 | All | Share |
|---|---|---|---|---|---|---|
| trade or none | 793/793 | 793/793 | 727/727 | 727/727 | 3,040 of 3,040 | 1.0000 |
| fill minute | 704/704 | 653/653 | 714/714 | 687/687 | 2,758 of 2,758 | 1.0000 |
| fill price | 704/704 | 653/653 | 714/714 | 687/687 | 2,758 of 2,758 | 1.0000 |
| stop price | 693/704 | 642/653 | 698/714 | 672/687 | 2,705 of 2,758 | 0.9808 |
| exit minute 1.2R (lost trades) | 356/360 | 340/343 | 417/419 | 396/398 | 1,509 of 1,520 | 0.9928 |
| R 1.2R | 700/704 | 649/653 | 710/714 | 683/687 | 2,742 of 2,758 | 0.9942 |
| exit minute 1.5R | 699/704 | 650/653 | 709/714 | 683/687 | 2,741 of 2,758 | 0.9938 |
| R 1.5R | 700/704 | 649/653 | 710/714 | 683/687 | 2,742 of 2,758 | 0.9942 |
| exit minute 2R (lost trades) | 424/428 | 397/401 | 484/486 | 460/462 | 1,765 of 1,777 | 0.9932 |
| R 2R | 700/704 | 649/653 | 710/714 | 683/687 | 2,742 of 2,758 | 0.9942 |

A price agrees within 1 percent of a tick, or within the error of the level stored as a 32 bit float (1.2e-7 of the level)
when that is larger. An R agrees within 0.001. 14 coins agree on every column of every play. The lowest share of a column is
0.9776 (the stop price of the reversal at fill 0, 698 of 714).

## Every differing play traced: the stop on the tick grid

All 53 differing plays are CRV, in 27 coin sides of 19 rows, every signal after 2025-05-08 16:07 UTC (18:07 Berlin, 12:07 New
York), the first CRV minute with a price off the 0.001 grid. From then Kraken prints CRV in steps of 0.0001: 34 percent of the
learning set's CRV candles carry a price off the grid, under 0.0003 percent on every other coin. The tick of the words stays
0.001, the first month's step, in both scripts.

The cause: the table's P1 stop is the extreme plus or minus a tick, rounded to the nearest whole multiple of 0.001 (as a
`Math.round` of price / tick does, a half decided by the float error of the sum). The script's second reading does exactly that
on every play and then agrees with the table on all 53 plays and every column (the record's `altGrid`). A stop the rounding
moves changes the risk, so the targets, the stop minute and the R move with it. 10 of the 63 CRV trades after the change
agree because their extreme already lay on the grid.

| Row | Signal day (UTC) | Side | Stop of the words | Stop of the table | Grid reading | What else differs |
|---|---|---|---|---|---|---|
| 16576 | 2025-06-18 | cont | 0.5973 | 0.5970 | 0.5970 | f0 and f2: every exit and R |
| 16576 | 2025-06-18 | rev | 0.6042 | 0.6040 | 0.6040 | the stop only |
| 16680 | 2025-06-25 | cont | 0.5706 | 0.5710 | 0.5710 | f0 and f2: every exit and R |
| 16680 | 2025-06-25 | rev | 0.5599 | 0.5600 | 0.5600 | the stop only |
| 16806 | 2025-07-04 | rev | 0.4974 | 0.4970 | 0.4970 | f0 and f2: the R of the three targets (the stop fill) |
| 16829 | 2025-07-06 | rev | 0.4908 | 0.4910 | 0.4910 | f0 and f2: the stop minute of the three targets |
| 17002 | 2025-07-18 | cont | 0.9471 | 0.9470 | 0.9470 | the stop only |
| 17002 | 2025-07-18 | rev | 0.9415 | 0.9420 | 0.9420 | the stop only (f0, f2 has no trade) |
| 17161 | 2025-07-29 | cont | 1.0283 | 1.0280 | 1.0280 | the stop only |
| 17161 | 2025-07-29 | rev | 1.0339 | 1.0340 | 1.0340 | the stop only |
| 17200 | 2025-07-31 | cont | 0.9704 | 0.9700 | 0.9700 | the stop only |
| 17265 | 2025-08-05 | cont | 0.8994 | 0.8990 | 0.8990 | f0 and f2: the stop minute of the three targets |
| 17265 | 2025-08-05 | rev | 0.8974 | 0.8970 | 0.8970 | f0 and f2: every exit and R |
| 17826 | 2025-09-14 | rev | 0.8034 | 0.8030 | 0.8030 | f0 and f2: the minute 1.5R is reached |
| 17939 | 2025-09-23 | cont | 0.6813 | 0.6810 | 0.6810 | f0 and f2: the R of the three targets |
| 17939 | 2025-09-23 | rev | 0.6739 | 0.6740 | 0.6740 | the stop only |
| 18515 | 2025-11-03 | rev | 0.4814 | 0.4810 | 0.4810 | the stop only |
| 18584 | 2025-11-07 | cont | 0.4754 | 0.4750 | 0.4750 | f0: the minute 1.5R is reached |
| 18967 | 2025-12-04 | cont | 0.4145 | 0.4140 | 0.4140 | f0: the stop minute of the three targets, f2: of 2R |
| 18967 | 2025-12-04 | rev | 0.4054 | 0.4050 | 0.4050 | f0 and f2: the R of the three targets |
| 19041 | 2025-12-10 | rev | 0.4017 | 0.4020 | 0.4020 | the stop only |
| 19169 | 2025-12-20 | cont | 0.3498 | 0.3500 | 0.3500 | f0 and f2: the R of the three targets |
| 19169 | 2025-12-20 | rev | 0.3488 | 0.3490 | 0.3490 | f0 and f2: the R of the three targets |
| 19226 | 2025-12-24 | rev | 0.3609 | 0.3610 | 0.3610 | f0: the minute 1.5R is reached |
| 19387 | 2026-01-05 | rev | 0.4165 | 0.4170 | 0.4170 | f0 and f2: the minute 1.5R is reached |
| 19449 | 2026-01-09 | cont | 0.4112 | 0.4110 | 0.4110 | the stop only |
| 19537 | 2026-01-15 | rev | 0.4147 | 0.4150 | 0.4150 | the stop only |

**Which side the words support.** SPEC section 2 says "one tick past the extreme" and defines the tick as the first month's
price step. Nothing in SPEC or rules.md rounds a stop to a grid. The words support the script: the stop sits exactly one tick
(0.001) past the extreme. The table's rounding puts it anywhere from half a tick to one and a half ticks past (row 19387: the
low 0.4175, the table's stop 0.4170). On every coin whose prices stay on the first month's grid the two readings are the
same, which is why only CRV shows it.

A second point the two scripts read the same way, written here for the owner of the rules: for CRV after 2025-05-08 the
first month's tick is ten real price steps. The stop sits ten steps past the extreme and a target must be traded through by
ten steps. The words say this, and both scripts follow them. A rule that read the price step at the trade's own time would
change both.

## Two readings the words leave open, read the same way by both scripts

1. **A stop on the wrong side of the entry.** SPEC section 2 says such a stop "gives the row's `yours` flag 0, the trade is
   still played for the system record". Both scripts play no trade (the table's reason 14): with the stop at or beyond the fill
   the risk is zero or negative and no R exists. 282 of the 3,040 plays (9.3 percent), 180 of them at fill 2, where the 2
   minutes of delay let the price run past a near stop. The words support playing it, but they give no R for it, so the words
   need a line here (for example: stopped at the fill, R minus 1, or no trade).
2. **The neighbours of a bad print.** The script reads them as the stored candles before and after (an empty minute has no
   prices). Its count of cut wicks in the learning years equals the table's `badPrints` on 13 coins and is one higher on BNB
   (13 against 12) and CRV (19 against 18). The table's count may cover a different span. No compared play differs on it.

## What is not checked here

The fills 1 and 5, the entries N2 to N8, the stops P2 to P6, the targets 2.5R, 3R and G3 to G6, the columns `favR`, `advR`,
`tieMin`, `minToTarget` and the order of the two sides (the script takes the table's signal minute of each side as given).
No play in the draw stayed unresolved for 30 days, so the cap is not tested.
