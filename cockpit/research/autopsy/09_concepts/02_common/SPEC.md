# The common data: the specification

Written 2026-10-26 19:10 Berlin (14:10 New York), before any of it is built. The builders implement this page and nothing
else. A change is a new dated section at the end with its reason. The fixed values are those of `../rules.md`.

## What is reused

- The 1m candles: `%LOCALAPPDATA%/nexus-cockpit/kraken-history.sqlite`, table `m1`, read only. The 5m, 15m, 1H, 4H, Daily
  and Weekly candles come from `tools/find-setups.js` `T.load(db, coin, tf, from, to)` (built from the same minutes, UTC
  boundaries), as every engine caller loads them.
- The master tables `research/edge/v2/<coin>-<tf>.f32` (`engine/features.js` COLUMNS, 127 columns, every value known at the
  candle's close, 2017 to 2026-10-25), read with `research/edge/lib/edge-lib.js` `L.read(coin, tf)`. The chart reading of a
  touch is the 5m row at the last 5m close at or before the touch minute, and the 15m, 1H and 4H rows the same way.
- The engine modules: `engine/market.js` (structure, EMA, RSI, the New York offset), `engine/level-ledger.js` (the one reader
  of a level's state), `engine/killzone-setups.js` (`sessionBoxes`, `dayLevels`), `engine/fvg.js`, `engine/drawn.js`,
  `engine/liquidity-swings.js`, `engine/sr-channels.js`, `engine/concepts.js` (equal highs and lows).
- The families' trades `04_setups/found.json` (read only, never rebuilt here).

## The three sets

Each builder takes a set name and writes under `%LOCALAPPDATA%/nexus-cockpit/research/concepts/<set>/`:

| Set | From (UTC) | To (UTC, excluded) |
|---|---|---|
| learning | 2022-04-25 | 2026-04-25 |
| validation | 2020-07-01 | 2022-04-25 |
| exam | 2019-01-01 | 2020-07-01 |

The warm up before `from` is read, never written. A trade that starts inside the set may end after `to` (30 days of
candles at most). The same code builds the three sets in the same pass. Every analysis script of stages 4 to 7 reads the
`learning` folder through one constant, `SET = "learning"`, and the ledger logs every reader of the other two folders.

## 1. The events table: `events.js`

    node cockpit/research/autopsy/09_concepts/02_common/events.js <set> <coin>
      -> <set>/events-<coin>.jsonl (one JSON object a line, sorted by knownAt), <set>/events-<coin>.json (the counts)

Every event carries `t` (the minute it happened, ms UTC, the 1m candle's open) and `knownAt` (the minute it became known:
a touch is known at its minute, a close at the candle's close, a box at its end). Nothing in an event reads a candle after
`knownAt`. The kinds:

| kind | fields | known at |
|---|---|---|
| `window` | `w` (the window code below), `open`, `close` (ms), `high`, `low`, `open price`, `close price`, `day` (the Nexus trading day, the UTC date of the Asia start) | the window's close for high, low and close price. The open is a separate event at the open |
| `level` | `id`, `kind` (`kz` or `daily`), `name` (`Asia high`, `London low`, `NYAM high`, `Lunch low`, `NYPM high`, `PDH`, `PDL`, `P4HH`, `P4HL`, `PWH`, `PWL`), `price`, `side` (1 a high, -1 a low), `born`, `ownerDay` or `ownerStart` | born |
| `touch` | `level` (its id), `w` (the window the touch fell in), `rel` (`before`, `within`, `after`, see 5.2 below), `tTouch`, `close5` (the first 5m close at or after the touch minute: its time and price), `beyond5` (1 when that close is beyond the level in the touch's direction, 0 back inside), `close15` and `beyond15` the same on the 15m | tTouch for the touch, the candle's close for the closes |
| `bos`, `choch` | `tf` (`5m`, `15m`, `1h`, `4h`, `1d`), `dir` (1 up, -1 down), `level` (the price broken), `structure` (`internal` pivots of 1, or `swing` pivots of 10) | the candle's close |
| `fvg` | `tf`, `dir`, `lo`, `hi`, `event` (`born` or `ended`), `id` | the candle's close |
| `never` | `level`, `w`: the level stood untouched through a window that reads it | the window's close |

**The windows** on the New York clock with the real US calendar (`engine/market.js` gives the offset), the codes:

| code | key | New York |
|---|---|---|
| 1 | Asia | 20:00 to 24:00 |
| 2 | Gap | 00:00 to 02:00 |
| 3 | London | 02:00 to 05:00 |
| 4 | AfterLondon | 05:00 to 09:30 |
| 5 | NYAM | 09:30 to 11:00 |
| 6 | BeforeLunch | 11:00 to 12:00 |
| 7 | Lunch | 12:00 to 13:00 |
| 8 | BeforePM | 13:00 to 13:30 |
| 9 | NYPM | 13:30 to 16:00 |
| 10 | AfterPM | 16:00 to 20:00 |

The Nexus trading day starts with Asia at 20:00 New York and is named by the UTC date of the next New York midnight. A box
(its high and low) is born at the window's close. Only the five killzones (Asia, London, NYAM, Lunch, NYPM) make levels.

**The daily levels:** the previous UTC day's high and low (born at 00:00 UTC, from the Daily candle), the previous 4H
candle's high and low (born at its close, every 4 hours from 00:00 UTC), the previous week's high and low (born Monday
00:00 UTC). Every level is dead at its first 1m touch (`level-ledger.js` `touch`), an exact touch is a touch.

**The levels each window reads** (program 5.1): Asia reads yesterday's NYPM high and low. Gap and London read today's Asia.
AfterLondon and NYAM read today's London and Asia. BeforeLunch and Lunch read today's NYAM, London and Asia. BeforePM and
NYPM read today's Lunch, NYAM, London and Asia. AfterPM reads today's NYPM, Lunch, NYAM, London and Asia. Every window reads
the daily levels standing at the time. Nothing older than yesterday, a window never reads its own box of yesterday.

**The touch time** (program 5.2), for a level a window W reads: `within` when the first touch minute falls inside W.
`before` when the first touch fell after the level's birth and before W opened, and W is the first killzone that reads the
level after the touch (the trade starts at W's first deciding close after the open). `after` when the level's killzone W0
ended untouched and the first touch fell in a later window W1 that reads it (the touch belongs to W1 with `rel` `after` and
`fromKz` W0). `never` when the level stood untouched through W. Every first touch of a level is counted exactly once, in
the window where it fell.

**The deciding close** (program 5.3): the first 5m close at or after the touch minute (for N2 the first 15m close). Beyond
the level in the touch's direction is `continuation`, back inside is `reversal`. `neither` when no deciding close falls
inside the window (the window closed first).

## 2. The touch outcomes: `touches.js`

    node cockpit/research/autopsy/09_concepts/02_common/touches.js <set> <coin>
      -> <set>/touches-<coin>.f32 and .json (the columns), one row per touch, side, entry, stop and target

For every `touch` event with a deciding close, both sides are played: `cont` (the trade in the touch's direction, entered
on a deciding close beyond the level) and `rev` (against it, entered on a deciding close back inside). A side whose deciding
close does not match is played on the first later 5m close that does, within the window, else no trade. The other side
counts only after the first trade has ended (program 5.3): the row carries `firstSide` and `whipsaw` (1 when the first
side was stopped and the other side then triggered inside the window).

**The entries** (program 5.4). Every entry's `signalAt` is the close that signals it. A market entry fills at the next 1m
open, and beside it at the 1m open 1, 2 and 5 minutes later (`fill0`, `fill1`, `fill2`, `fill5`). A limit fills on the first
1m candle trading through its price after `signalAt` (and `fill2` beside it: a limit placed 2 minutes after the signal that
fills only from then, a fill in the first two minutes is no fill). A limit not filled before the window's close plus 60
minutes, or before the target is reached, or before a close passes the stop, is cancelled, no trade.

| entry | signalAt | price |
|---|---|---|
| N1 | the deciding 5m close | market |
| N2 | the deciding 15m close | market |
| N3 | the deciding 5m close confirmed by the next 15m close on the same side | market at that 15m close |
| N4 | the deciding 5m close | limit at the level's price (the retest) |
| N5 | the deciding 5m close | limit at the middle of the sweep or breakout candle (the 5m candle that touched the level: (high + low) / 2) |
| N6 | the deciding 5m close | limit at the near edge of the FVG the move left, if a 5m FVG (fvg.js, the trader's definition) was born between the touch candle and the deciding close in the trade's direction, else no trade |
| N7 | the deciding 5m close | market at the first 1m internal CHoCH (market.js, pivots of 1 on the 1m candles) in the trade's direction after the deciding close, within 30 minutes, else no trade |
| N8 | the deciding 5m close | limit at the fib 0.5 of the swing leg into the touch: the 5m live leg from the master table's 5m row at the last close before the touch (`swLegFrom` to `swLegTo`), the 0.5 between them |

**The stops**, set at the signal, never moved:

| stop | price |
|---|---|
| P1 | reversal: one tick past the extreme of price from the touch minute to the signal. continuation: one tick past the far side of the breakout candle (the 5m candle whose close is the deciding close) |
| P2 | one tick past the far side of the 15 minutes before the signal (the three 5m candles ending at the signal) |
| P3 | one tick past the last 5m swing point against the trade (pivots of 10 on the 5m candles, confirmed by the signal) |
| P4 | one tick past the last 15m swing point against the trade (pivots of 10 on the 15m candles, confirmed by the signal) |
| P5 | one tick past the origin of the 1H swing leg (the 1H row's `swLegFrom` at the last 1H close before the signal) |
| P6 | continuation only: back inside the level by the sweep's depth (the level's price minus the distance from the level to the extreme of the touch candle, against the trade) |

One tick is the coin's price step read from the 1m candles (the smallest positive difference of prices in the set's first
month). A stop on the wrong side of the entry, or beyond 3 percent of the entry, gives the row's `yours` flag 0, the trade
is still played for the system record.

**The targets**:

| target | price |
|---|---|
| G1 | 1.5R |
| G2 | 1.2R, 2R, 2.5R, 3R (four columns) |
| G3 | the other side of the box of the level's killzone (a daily level: the other side of the previous day's range) |
| G4 | the next untouched level in the trade's direction among the levels of section 1 alive at the signal |
| G5 | the nearest liquidity in the trade's direction: the Liquidity Swings 15m or 1H level or the equal highs or lows (5m, 15m, 1H) from the master table's 5m row at the signal, whichever is nearest |
| G6 | the fib extension of the swing leg of N8: the leg's end plus 0.236 and 0.618 of the leg (two columns) |

A level target under 1.2R away gives no trade on that column. The target counts on a trade through by one tick, the stop
on a touch, both in one 1m candle the stop. Each play writes: `fill` (ms), `fillPrice`, `exit` (ms), `R` (NaN when no
trade), `tieMin` (1 when the exit candle touched both), `minToTarget`, `favR` and `advR` (the run for and against in R
before the exit), `boxOtherSide` (1 when the other side of the box was reached before the stop), `nextLevelReached`.

The row also carries the touch's facts: `coin`, `set`, `day`, `w`, `rel`, `fromKz`, `levelKind`, `levelName`, `side` of the
level, `tTouch`, `tSignal5`, `tSignal15`, `beyond5`, `beyond15`, `outcome` (1 continuation, 2 reversal, 3 whipsaw, 0
neither), `firstSide`, `minIntoWindow`, `yours` (the entry minute inside 06:00 to 24:00 Berlin, the stop within 3 percent),
and the pointer to the master table's 5m row (`row5`).

**The play on the 1m candles** must use a range tree (the first minute at or after the fill whose low reaches the stop or
whose high reaches the target, `level-ledger.js` shows the way) so a play costs log(n), and a naive walk in the tests
confirms it on 1,000 random plays.

## 3. The chart reading: `reading.js`

    node cockpit/research/autopsy/09_concepts/02_common/reading.js <set> <coin>
      -> <set>/reading-<coin>.f32 and .json, one row per touch (joined by the touch's index in touches), the 28 factors of
         program 5.5 as coded states, read at the touch minute from what was known then

| factor | from | states |
|---|---|---|
| swing structure 1W, 1D, 4H, 1H, 15m | master 5m row `sw_1w`, `sw_1d`, `sw_4h`, `sw_1h`, `sw_15m` | 1 up, -1 down, 0 mixed |
| internal structure on the same | `in_*` | 1, -1, 0 |
| EMA channel on the same | `ema_*` | 1, -1, 0 |
| alignment of the 1D, 4H, 1H, 15m swing | count of the four equal to the majority sign | 0 to 4 |
| swing against internal on 4H and 1H | `sw_4h` against `in_4h`, `sw_1h` against `in_1h` | 1 agree, 0 disagree, per timeframe |
| price in yesterday's range | `dayPos` | 0 below, 1 lower half, 2 upper half, 3 above |
| price in today's range so far | `todayPos` | the same |
| price against the box's middle, with the bias | the level's box middle against the close, with the 1H swing | 1 discount, 2 premium |
| previous Daily, 4H, Weekly level near | `pdhDist`, `pdlDist`, `p4hDist`, `p4lDist`, `pwhDist`, `pwlDist` | 0 far, 1 within 1.0 percent, 2 within 0.5, 3 within 0.25 (the nearest alive one) |
| FVG 15m, 1H, 4H, Daily | `fvgAbove_own` and `fvgBelow_own` on the 15m row, `fvgAbove_1h`, `fvgAbove_4h`, the Daily from the 1d row | 0 none, 1 at the level (within 0.25 percent), 2 between the level and 1.5R |
| S/R channel 15m, 1H, 4H | `srAbove_*`, `srBelow_*`, `srInside_*` | the same three states |
| a 1H, 4H or Daily S/R channel reached | `srInside_1h`, `srInside_4h` on the touch row, or reached between the touch and the signal | 1 reached, 0 not |
| Liquidity Swings 15m, 1H | `liqAbove_*`, `liqBelow_*` | the same three states (the zone volume high or low needs the volume, written as a later column when `drawn.js` gives it) |
| equal highs or lows | `eqhDist_*`, `eqlDist_*` | 1 at the level (within 0.25 percent), 0 none |
| nearest untouched level with the bias and against it | the levels of section 1 alive at the touch | distance band 1 to 3 as above, 0 none |
| the level's age | minutes from the level's birth to the touch | 1 under 15, 2 15 to 60, 3 over 60, 4 born yesterday |
| the minute into the window | `minIntoWindow` | 1 first 30 minutes, 2 middle, 3 last 10 minutes |
| the sequence | the `window` events of the ended killzones today and yesterday's NYPM: what each did against its reference (took one side, both, neither, continued, reversed) | one coded column per killzone |
| a level taken in the window just before the open | the `touch` events of the previous window | 0 none, 1 with the bias, 2 against |
| whipsaws today so far | the touches of the day before this one with `whipsaw` 1 | 0, 1, 2 or more |
| the day of the week | `weekday` | 0 weekday, 1 Saturday, 2 Sunday |
| the last take today before this one | the previous touch of the day | 0 none, 1 continuation, 2 reversal |
| levels taken on the way to the touch | the levels of section 1 touched between the window's open and the touch | 0, 1, 2 or more |
| the move into the level left an FVG | a 5m FVG born in the 30 minutes before the touch in the move's direction | 1 yes, 0 no |
| the box's range against its last 20 days | the level's killzone box range against the same killzone's ranges over the 20 days before | 1 tight (under the 33rd percentile), 2 normal, 3 wide (over the 67th) |
| the killzone's opening range so far | the first 30 minutes' high and low of the window, at the touch | 0 inside, 1 broken up, 2 broken down |
| the touch candle's volume | the 5m touch candle's volume against the mean of the 20 before | 1 high (over 1.5), 0 normal |
| RSI 15m and its divergence | the 15m row's `rsi`, the divergence from `engine/rsi-divergence.js` on the 15m candles | 1 above 70, -1 below 30, 0 between, and 1 with, -1 against, 0 none |

Every state is read at the touch minute from candles closed by then. The 5m row is the last 5m close at or before the
touch minute (the touch candle itself is still forming at the touch, so the row before it).

## 4. The cut test: `cut.js`

For 20 random touches per coin (seeded 20261026), the events, the touch row and the reading row are rebuilt from candles
cut at the signal's close plus one minute. Every value known by then must be identical. The result: `<set>/cut-<coin>.json`
with the count compared and the count differing, 0 is the bar.

## 5. The random entry baseline: `random.js`

100,000 random 5m closes inside the windows of the learning set over the 15 coins (seeded), each played both sides with
the P1 like stop (one tick past the extreme of the 15 minutes before) and the targets G1 and G2, first with touch fills
(the target counts on a touch) then with real fills (a trade through by one tick). `learning/random.json`: the win rate per
target with its standard error, the break even rate beside it. The bar: within two standard errors of break even at touch
fills.

## 6. The accuracy test: `plant.py`

Copies of the learning touches with planted edges: for a set of cells (a window, a level, a side, and one context state),
the outcome column is replaced so the cell wins at 50, 55, 60 or 65 percent at 1.5R on 80, 150 or 300 distinct days, the
rest untouched. The whole map pipeline of stage 4 runs on each copy and on a copy with nothing planted. Reported: how often
each planted edge is found as strong, how often a false one appears, and whether the validation step confirms the planted
ones. Written as the plan here, run when the map pipeline of stage 4 exists.


## Change of 2026-10-27 03:15 Berlin (2026-10-26 22:15 New York): the definitions made to match the Cockpit chart

Follows `rules.md`, the section of the same time. Every section above that reads otherwise follows this one. Reason: the check of every definition against the engine and 105 moments of the
Cockpit chart (`01_audit/definitions.md`) found 11 of 35 definitions differing from what the chart draws. The engine is the
truth for what the chart shows, so the research follows the chart:

1. **The previous 4H, Daily and Weekly levels** are read from their birth to the end of their own candle as the chart draws
   them (the 4H level for 4 hours, the Daily to the next 00:00 UTC, the Weekly to the next Monday 00:00 UTC).
2. **The FVG of an entry (N6) and of the approach factor** is a gap the chart draws: on a 5m chart the 15m, 1H, 4H and Daily
   gaps, fresh, at least 0.25 ATR 14, the nearest per side (`engine/drawn.js` `fvgShown`). The 5m chart draws no 5m gap.
3. **The swing leg of N8 and G6** is the 1H leg the chart labels that ran into the level, its end the extreme at the touch.
   No N8 or G6 trade without such a leg. The extensions 0.236 and 0.618 lie beyond the leg's end.
4. **P3 and P4** sit past the last 5m and 15m swing point the chart draws (`swingStructureSeries`, length 10).
5. **P5** sits past the far end of the 1H swing leg on the trade's protective side: its origin for a trade with the leg, its
   running extreme for a trade against it.
6. **G5 and the liquidity factor** read the Liquidity Swings the chart draws. 15m and 1H now. The 4H joins when `features.js`
   carries it (an engine change with a failing test first, then the master tables rebuilt).
7. **The chart reading** reads the last closed candle of every timeframe. The chart's direction table is live, so the chart
   reader reads the closed candles, never the table.
8. **The S/R factor** adds the Daily chart's own channel. The Liquidity Swings zone volume leaves the factor list (no
   threshold in the program, no column today).
9. **Bad prints** are cut for the stops and the N5 middle too, not only the touches: no stop sits on a bad print.
