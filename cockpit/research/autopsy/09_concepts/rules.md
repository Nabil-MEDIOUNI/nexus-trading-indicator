# The rules of the killzone research

Every fixed value of `00_program.md` (version 35), in one place, written before any map is built. The trader signs it off
below the sign off line. The fingerprint `check.py` writes into `ledger.md` is the SHA-256 of everything above that line.
A change after the sign off is a new dated section at the end with its reason and the trader's word, never an edit above.
Plain English, no dash as punctuation, no semicolon, everything in R, Berlin time with New York beside it.

Where a threshold is given as three values, the middle one is the rule. A rule must hold with the threshold moved to each
neighbour, every neighbour within 3 points of win rate (3, with 2 and 4 as its own neighbours).

## 1. The criteria

| Rule | Value |
|---|---|
| A family's win rate at 1.5R | 60 percent or more. 55 to 60 is low trust, written as such everywhere. Under 55 is never a family |
| Reported beside every result, never selected for | 70 and 80 percent |
| The whole system | 60 percent or more, shown per target with its R per trade |
| Distinct days with trades for a family | 80 or more (60, 80, 100) |
| Passes per year | about 50 on your trades, about 200 in the four learning years |
| Longest losing streak | under 6 |
| Deepest drop in R from a high | under 6R |
| Trades per day on your trades | about 3 |
| Each year apart | no year under the bar minus 5, with 20 trades or more in the year. The last learning year must reach the bar on its own |
| The account | 1 percent a trade, one trade at a time, the day stopped after 1R lost from midnight Berlin, pass at +10 percent, static floor 6 percent under the start, the next account on the next trade |
| The reference count | 65,700 trades in four years on 15 coins, a reference and never a number to force |

## 2. The trade

| Rule | Value |
|---|---|
| Deciding close | the 5m close (entries N1, N3, N4, N5, N6, N7, N8), the 15m close (entry N2) |
| Stop and target | one of each, set before entry, never moved. No break even, no partials, no trailing, no time exit |
| Default target | 1.5R, the first column of every table |
| Smallest target | 1.2R. A level target under 1.2R away skips the trade |
| The stop counts | on a touch, to the tick |
| The target counts | on a trade through by one tick (the touch count written beside it) |
| A 1m candle touching both | the stop |
| Market entry | fills at the next 1m open |
| Limit entry | fills only on a trade through its price |
| A stop fill | the worse of the stop price and the 1m open past it |
| Largest stop | 3 percent of the entry. Beyond it the trade is not one of yours |
| Trade unresolved | 30 days of candles (8,640 of 5m, 43,200 of 1m), then no result |

## 3. The levels and the chart

| Rule | Value |
|---|---|
| A level is used | the moment a 1m wick reaches it, on every timeframe, dead for good. An exact touch is a touch |
| A zone or S/R channel | used on its first touch |
| One reader of a level's state | `engine/level-ledger.js` |
| Structure | the last leg and the one before it, pivots of 10 on every timeframe. HH and HL up, LH and LL down, a live leg that breaks the prior extreme overrides |
| CHoCH and BOS | internal structure, pivots of 1, counted on a closed candle only |
| EMA channel | fast 8, slow 14, on the close, confluence never bias |
| FVG | strong middle candle (body at least 1.3 times the average of 20), gap at least 0.1 percent of price, at least 0.25 ATR 14 tall, fresh, nearest per side, holds until a close through it. Timeframes: the chart's plus 15m, 1H, 4H and Daily on lower charts |
| Liquidity Swings | pivot lookback 14, wick extremity, filter by count, 15m, 1H and 4H on lower charts, live and not swept, nearest per side |
| S/R channels | pivot period 10, source high and low, channel width at most 5 percent, minimum strength 1, at most 6 channels, loopback 290, 15m, 1H and 4H on lower charts, nearest per side |
| Equal highs and lows | pivots of 3 within 0.1 ATR |
| Daily levels | previous Daily, 4H and Weekly high and low. The Daily candle starts at 00:00 UTC, the week at Monday 00:00 UTC |
| RSI | 14, bands 70 and 30, regular divergence |
| Killzone boxes | each window's high and low, alive until price trades through |
| Order blocks | not used (the trader, 2026-10-26) |
| Features allowed | an indicator the chart draws and matches TradingView, or a drawing tool with an approved rule that passed the blind test. Nothing else is computed from the candles except the entry, the stop and the target |

The drawing tools with a rule: the fib retracement on the swing leg into the touch, from its start to its end, the 0.5 as an
entry, the extensions 0.236 and 0.618 beyond the end as targets. The liquidity line is the Liquidity Swings levels and the
equal highs and lows. The demand and supply zones are the S/R channels, below price demand, above price supply. The FVG
rectangles are the FVG indicator. The structure paths are the swing structure. The position tool is the trade itself.

## 4. The two records

| Record | Rule |
|---|---|
| The system record | every signal at every hour, every day, no limits, each flagged with what would keep it from being yours |
| Your trades | entries from 06:00 to 24:00 Berlin (00:00 to 18:00 New York, 01:00 to 19:00 in the clock change weeks). A trade that runs past midnight stays yours. One trade at a time, the day stop, the 3 percent stop limit, pass and floor apply here only |
| The delay | the entry comes 2 minutes after the signal's close, 1 and 5 minutes reported beside it. A limit placed within 2 minutes, so a limit that would have filled inside those minutes is no fill |
| Two signals in the same minute | the earlier signal, then the tighter stop, then the coin's name |
| A family becomes yours | only when it passes on both records |

## 5. The data

| Set | Dates (UTC) | Read |
|---|---|---|
| Learning | 2022-04-25 to 2026-04-25 | freely |
| Validation | 2020-07-01 to 2022-04-24 | once per round, three rounds at most, 20 families a round at most, each with all its variants |
| Final exam | 2019-01-01 to 2020-06-30 | once, at the end |
| New weeks | from 2026-10-26, week by week | backtested as they come, unread data |
| Used up | 2026-04-25 to 2026-10-25 | never as evidence |

Kraken spot 1m candles, the 15 coins BTC, ETH, SOL, XRP, DOGE, LTC, ADA, ALGO, BNB, DOT, JUP, ATOM, CRV, LINK, JTO. An empty
minute is a quiet market, filled with the previous close. An outage is a run of at least 10 consecutive minutes (5, 10, 20)
with no BTC candle: the exchange was down and every coin shares it. A coin year with more than 1 percent of its minutes in
outages leaves the set (0.5, 1, 2 percent). Missing minutes on a coin while BTC traded are a quiet market, not an outage. A
coin year with under 50 percent (40, 50, 60) of its minutes traded is thin and reported apart. A rule's slowest feature must be warm before a coin
year counts. The futures candles move the learning years to perpetuals only above 2 percent of takes differing (1, 2, 3) and
with the trader's word.

## 6. Time

| Window | New York | Berlin (most of the year, one hour earlier from 25 to 31 October 2026 and in the March weeks) |
|---|---|---|
| Asia | 20:00 to 24:00 | 02:00 to 06:00 |
| Gap before London | 00:00 to 02:00 | 06:00 to 08:00 |
| London | 02:00 to 05:00 | 08:00 to 11:00 |
| After London | 05:00 to 09:30 | 11:00 to 15:30 |
| New York AM | 09:30 to 11:00 | 15:30 to 17:00 |
| Before Lunch | 11:00 to 12:00 | 17:00 to 18:00 |
| New York Lunch | 12:00 to 13:00 | 18:00 to 19:00 |
| Before PM | 13:00 to 13:30 | 19:00 to 19:30 |
| New York PM | 13:30 to 16:00 | 19:30 to 22:00 |
| After New York PM | 16:00 to 20:00 | 22:00 to 02:00 |

The killzone chain uses the Nexus trading day, which starts with Asia. The daily levels use the Daily candle from 00:00 UTC.
The account uses midnight Berlin. The killzones follow the New York clock with the real US calendar (`engine/market.js`).

## 7. The cases

The levels each window reads are the table of section 5.1 of the program: nothing older than yesterday, a window never
reads its own box of yesterday, a level counts only while the level ledger says it is alive. The touch times: before, within,
after, never (5.2). The outcomes: continuation, reversal, whipsaw, neither, decided by the first deciding close after the
touch, the other side counted only after the first trade ended (5.3). The geometries: entries N1 to N8, stops P1 to P6 (P6
continuation only), targets G1 to G6, G2 being 1.2R, 2R, 2.5R and 3R (5.4). The factors and their states are the table of
section 5.5, 28 factors, none outside it. The killzone as a whole (5.6) is context only for the killzones after it. The
higher timeframe chain (5.7): the zone is a 1H, 4H or Daily S/R channel, the CHoCH closes on the 1H or 4H away from the zone,
the limit sits at the fib 0.5, at the leg's FVG, or at the two together, placed at the CHoCH close and filled on the 1m, the
stop past the leg's origin, cancelled when the target is reached before the fill, when a close passes the stop before the
fill, or when structure turns back before the fill. The other chart levels and moves (5.8) are built in the same pass.

The factor distances "near, one of three" are 0.25, 0.5 and 1.0 percent of price. The level's age bands are under 15, 15 to
60 and over 60 minutes, and born yesterday. The minute into the window bands are the first 30 minutes, the middle, the last 10
minutes. The box's range against its last 20 days: tight under the 33rd percentile, wide over the 67th, normal between.
Volume high: over 1.5 times the average of 20 candles (1.3, 1.5, 2.0). The typical stop of a killzone is the median sweep stop
of the same killzone over the 20 days before.

## 8. The statistics

| Rule | Value |
|---|---|
| One trade per coin at a time | in every number |
| Every rate carries | its cases, its distinct days, its largest day |
| Largest day | no day holds more than 3 percent of a cell's cases (2, 3, 5) |
| The bar | 3 standard errors above the break even rate (2.5, 3, 3.5), the standard error from resampling whole days 2,000 times |
| Break even rate at target T | 1 / (1 + T), so 40 percent at 1.5R, 45.5 at 1.2R, 33.3 at 2R |
| Days to plan for | 9 × b × (1 − b) / (w − b)², b the break even rate, w the win rate |
| Fewest distinct days for a family | 80 (60, 80, 100) |
| Each learning year | the bar minus 5 in every year with 20 trades or more, the last learning year at the bar on its own, a falling rate flagged |
| The shuffled control | whole days shuffled inside window, side and year, the same map, the same trades, the same count of tries, beside every result |
| The random entry baseline | random 5m entries in the same windows and sides, the same stop and target, the same simulator. A cell that does not beat it by 3 points stops (2, 3, 4) |
| The pruned tree | a factor is added only when the parent cell has 80 distinct days or more and the factor lifts it by 2 points or more (1, 2, 3), three factors deep at most (2, 3, 4). A cell under 80 days is not shown |
| False discoveries | every cell's p value through the Benjamini, Hochberg and Yekutieli correction across every cell of every case at once, at 5 percent. Strong means passing it and the bar |
| Pulled rates | each cell's rate pulled toward its parent's by its days (the beta prior with the parent's rate and a weight of 80 days). The ranking uses the pulled rate |
| Tie minutes | a cell whose wins come more than 5 percent from minutes that touched both stop and target is not trusted (3, 5, 8) |
| The validation | answers held or failed and nothing more. No loss of the validation is studied. A failed rule is never reused |
| Not judged | a family under 80 days or under 30 trades on the validation or the exam goes to the new weeks |
| A null result | reported with the best low trust candidates, and stage 12 goes on |

## 9. The new weeks (stage 12)

Wald's sequential probability ratio test per family on the backtest of each new week, between the break even rate at its
target (H0) and its bar (H1), errors 5 percent each way, never judged before 30 trades. The exact rule and its test are
`08_loop/wald.py` and `tests/concepts-wald.test.py` (item s0.10). A family that passes on unread weeks passes a second fresh
period of the same length before it goes to the trader.

## 10. The guards

| Rule | Value |
|---|---|
| Long jobs | detached through `run_detached.ps1`, a job only while 4 GB stay free, at most 4 jobs of the queue at once, at most 8 agents, heavy compute never inside an agent |
| Servers | one only, the trader's on 8000, never touched by the research. A probe server runs with `NEXUS_WARM=0` and a data copy and is stopped when done |
| Detector | never started by the research |
| `04_setups/` and the Cockpit pages | never changed before stage 10 and the trader's word |
| Backups | before any destructive step, outside OneDrive, data moved never deleted |
| Reports on the Research page | under 2,000,000 bytes. Large outputs in `%LOCALAPPDATA%/nexus-cockpit/research/concepts/` |
| Every result carries | the git commit, a data fingerprint and the seed |
| Every deciding number | recomputed by a second independent script from the definition alone |
| Commits | at the end of each stage on `concepts-research`, only when every suite is green, never pushed |
| A session with a stop time | the clock checked before every step, nothing new from 45 minutes before the stop that would not finish, the Handoff written at the stop |

## Changes before the sign off

- 2026-10-26 19:20 Berlin (14:20 New York), section 5, the outage. The first reading (any run of 10 missing minutes) read
  the quiet minutes of the thin coins as outages and left the exam with BTC and ETH only (`01_audit/candles.md`), while the
  program says an empty minute is a quiet market. The runs shared by every coin (2019-07-14, 2020-10-24, 2021-07-22,
  2022-05-26, 2023-02-22, 2024-04-14, 2025-11-01, 2026-02-04) are the exchange's outages, so an outage is now a run with no
  BTC candle, and a thin coin year is reported apart. Written before the sign off, so no fingerprint changed.

## The decisions taken by delegation (2026-10-26 23:00 Berlin, 18:00 New York)

The trader, 2026-10-26: "no html file, instead let Claude decide based on the Cockpit's actual chart and features, no manual
work for me". Each decision stands until the trader says otherwise, `00_program.md` section 0.3 holds the reasons.

| Decision | Value |
|---|---|
| The validation and exam years | stay as section 5 sets them, every result on them carries the line that three retired programs read them (`01_audit/unread.md`) |
| The price | Kraken spot 1m candles for every set. A family that holds at stage 9 is run again on perpetual 1m candles for the learning years and the new weeks and must hold there too |
| A bad print | a 1m wick more than 10 percent (5, 10, 20) beyond both its neighbours' prices is cut to the larger range of the minute before and after, for the touches only |
| One trade at a time and the day stop | read the entry minute, as `server/trader_book.py` does |
| An empty entry minute | fills at the next traded minute's open |
| The chart reader | a Claude agent reading the Cockpit's own chart (`/chart/<COIN>/<tf>?at=<minute>` on a probe server) replaces every reading by the trader. It never decides a trade |
| The aim | 50 passes a year stays the reference. The real pace at 60 percent and 1.5R with three signals a day is about 22 (`01_audit/aim.md`), reported beside it |

---- sign off ----

Signed off by the trader: 2026-10-26, by delegation (the trader's words above: no manual work, Claude decides from the Cockpit's chart).


## 2026-10-27 03:15 Berlin (2026-10-26 22:15 New York): the definitions made to match the Cockpit chart

By the trader's delegation of 2026-10-26. Reason: the check of every definition against the engine and 105 moments of the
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


## 2026-10-27 03:40 Berlin (2026-10-26 22:40 New York): the bar is the random rate, not break even

By the trader's delegation. Reason: the random entry test (`02_common/random.md`, 100,000 random 5m closes in the ten windows
of the learning years, both sides, the stop one tick past the 15 minute extreme) wins 41.95 percent at 1.5R with real fills,
1.95 points over the break even rate of 40, and beats break even at every target in every window (7.6 to 48.4 standard
errors at touch fills). The 15 minute stop is often closer than the move that follows, so a random trade is not a fair
coin. The item's bar (within two standard errors of break even) fails, and that failure is the finding.

1. **The baseline of every cell** is the random rate of its own window, side and target with the same stop rule, taken from
   `concepts/audit/random.json` (copied there from the learning build so a rebuild never moves it), never the break even rate. A cell must beat it by 3 points (2, 3, 4), as section 8 of the program
   says, and the bar of 3 standard errors is read above the random rate.
2. **R per trade** is shown beside every win rate, because a stop placed past a near extreme can win often and still pay
   little.
3. Item s2.6 is closed on this decision: the test was run, its result is the baseline.


## 2026-10-27 04:15 Berlin (2026-10-26 23:15 New York): the five readings of the rebuild confirmed

By the trader's delegation. The rebuild that made the definitions match the chart (`results/s2.2b.json`) had to read five
cases the 03:15 section left open. Each is confirmed as built, for the reason beside it:

1. **The play reads the cut minutes too**, not only the touches and the stops: a bad print never fills or stops a trade.
2. **N6 takes the nearest drawn gap** at the signal, with no condition that it was born after the touch: the chart shows
   the trader that gap, whenever it was born.
3. **The 1H leg's end includes the touch minute**: the extreme at the touch is the leg's end the chart labels next.
4. **P5 against the leg** uses the leg's running extreme up to the signal, known at the signal.
5. **G5 keeps the equal highs and lows** beside the Liquidity Swings, as section 5.4 of the program names both.


## 2026-10-27 04:25 Berlin (2026-10-26 23:25 New York): the chart reader's questions reworded after round 1

By the trader's delegation. Round 1 of the chart reader (`03_reader/s32.md`, 60 moments, 13 questions) reached 0.8 on Time
(1.00) and missed it on Bias (lowest 0.79, the 15m EMA), Location (0.53, the 15m FVG) and Approach (0.73, the candle's
volume). 15 of the 52 disagreements came from the Nexus direction table covering the last candles in the pictures, 12 from
the machine reading gaps the chart does not draw (the build of round 1 predates the 03:15 section), 7 from unclear words.
As section 0.1 of the program says, the questions are reworded and read again blind on new moments:

1. **Which kappa governs a step:** the lowest kappa of its questions, never the pooled one.
2. **The pictures** are taken with the direction table switched off in the reader's browser (the trader's chart is
   unchanged), so nothing covers the last candles.
3. **The FVG question** gives the reader the price 1.5R away from the level, so "between the level and the target" is
   readable, and the machine reads the gaps the chart draws (the 03:15 section).
4. **"Too close to tell"** is a fixed answer for the EMA, the volume and the FVG distance questions, for a close within one
   pixel of a line or a ratio within 10 percent of its threshold. It is left out of kappa and counted apart. A question
   whose "too close" share passes 15 percent fails its step.
5. **Equal highs or lows** count only while standing: a mark a later wick swept is no longer at the level.
6. **A lone High or Low label** (a coin's first days) reads as the engine reads it: a Low after a High is down, a High after
   a Low is up.


## 2026-10-27 05:05 Berlin (00:05 New York): the stop is never rounded, a wrong side stop is no trade

By the trader's delegation. The second independent script (`02_common/touches_check.md`, 1,000 rows, 15 coins) agreed with
the touch table on 14 coins and differed on CRV after 2025-05-08, where the builder rounded the P1 stop to the tick grid.

1. **A stop is one tick past its extreme, never rounded** to a grid. The words support the second script, the builder
   follows them.
2. **The tick** stays the coin's price step read from the set's first month, as both scripts read it.
3. **A stop on the wrong side of the entry** (the price already past it at the fill) is no trade on that column, as both
   scripts play it, and the row counts it apart.
