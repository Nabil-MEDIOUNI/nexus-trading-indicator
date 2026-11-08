# Idea 1: findings, each with its level

Every statement carries its level (observation, pattern, hypothesis, tested claim, verdict) and the command that
produced its numbers. The learning set is 2022-01-01 to 2025-11-06. The sealed year is not read before step 7.

## 2026-11-07, step 1: the event table

**Observation.** `node cockpit/research/ideas/idea-01/counts.js learning`. The learning set holds 18,378 coin days on 15
coins. 4,494 are events (24 percent), 2,259 on the Asia high and 2,235 on the Asia low. 1,149 calendar days hold at least
one event, and on 326 of them 5 or more coins touched the same side.

| Year | Events | Not reached | Set aside, both before London | Set aside, high before | Set aside, low before |
|---|---|---|---|---|---|
| 2022 | 1,132 | 833 | 45 | 1,260 | 1,109 |
| 2023 | 1,133 | 817 | 67 | 1,227 | 1,144 |
| 2024 | 1,163 | 803 | 108 | 1,584 | 1,418 |
| 2025 (to 6 Nov) | 1,066 | 639 | 69 | 1,466 | 1,295 |

By coin the event share runs from 21 percent (BNB, 198 days) to 27 percent (ETH). No coin is twice its neighbours.
The check set (17 October to 7 November 2026) has 330 coin days and 66 events, 20 percent, 2 days with 5 or more coins at
the same side (24 and 28 October).

**Observation, the data.** `python cockpit/research/ideas/idea-01/data_checks.py`. No duplicate minute and no candle
with a high under its low on any coin or year (the table has a primary key on pair and minute). The session clock agrees
with the New York clock computed apart on one day of each daylight state: 15 July 2025 (both on summer time, London 08:00
Berlin), 28 October 2025 (Europe on winter time first, London 07:00), 10 December 2024 (both on winter time, 08:00),
12 March 2025 (America on summer time first, 07:00).

**Limit.** Kraken writes a 1m candle only when a trade happened in that minute, so thin coins have many empty minutes:
BTC under 1.2 percent empty in every year, ETH 0.6 to 12 percent, SOL 0.6 to 29 percent, XRP 1 to 49 percent, but ALGO 53
to 65 percent, ATOM 42 to 67 percent, CRV 63 to 87 percent, JUP 67 to 75 percent and JTO 77 to 92 percent. A level is
touched only when a trade touched it, on the chart and in this study alike. The counts by coin group in later steps keep
the thin coins apart, and a result that rests on them is said so.

**Observation, the checks.** The three example days hold as unit tests (`node --test cockpit/tests/idea01-events.test.js`,
3 of 3). The second reading from the words alone agrees on 1,000 of 1,000 learning days and 330 of 330 check days
(`python cockpit/research/ideas/idea-01/second_reading.py learning`). The cut test: see below.
The cut test (`node cockpit/research/ideas/idea-01/cut.js learning`): 1,000 of 4,494 learning events rebuilt from candles
cut at the touch minute, 0 differences on any field known at the touch, 1,218 seconds. The event table leaks nothing.

## Step 3, the anatomy of the reversal (2026-11-08 01:43, read again 02:15)

Command: `node cockpit/research/ideas/idea-01/anatomy.js learning` (93 seconds). Every cell is in `anatomy.md` and
`anatomy.json`. The rules are in `rules.md` 2026-11-08 01:40 and 01:50, and the baseline of 01:57: the first run (01:41)
drew the random minute from the touch on, so it knew a change of character was coming, and its comparisons were biased
against the trade. That run is kept as `anatomy-baseline-before-trigger.json` and is not read. The numbers below are the
run with the random minute drawn from the trade's own moment. Learning years only.

**Not shown: the trader's 5m reversal reaches its targets before its stop above the break even.** In the trader's main
reading (the 5m path, entry at the close, stop at the sweep extreme, any moment, London to its close):

| Target | Trades | Days | Reach before the stop | Random minute after the trigger | Break even |
|---|---|---|---|---|---|
| 1R | 3,047 | 1,016 | 47.3 | 49.6 | 50.0 |
| 1.5R | 3,040 | 1,016 | 38.8 | 40.8 | 40.0 |
| 2R | 3,037 | 1,016 | 33.0 | 35.1 | 33.3 |
| 3R | 3,021 | 1,013 | 23.9 | 25.5 | 25.0 |

No cell of the 5m path, in either entry, window, stop or latest moment, has its day interval of the difference above 0.
The 5m trade sits 1 to 2 points under the random minute that follows the same trigger: at 1.5R -4.5 points in 2022,
-2.2 in 2023, -2.5 in 2024 and +1.4 in 2025, and under it in every coin group (majors -2.4, large -1.9, thin -2.2).

**Leans, on the learning years only: the 15m change of character soon after the touch.** 34 of the 640 cells beat the
random minute from whole days and clear their break even, all of them on the 15m path. The shuffled count: the largest
difference is 17.5 points, against 7.0 at the median and 12.7 at the 95th percentile of 200 shuffles (0.5 percent at or
above the real best), so the search found more than chance alone gives. The corner is narrow:

| 15m path, entry at the close, W0, stop 0.5 | Trades | Reach | Random | Day interval | Years above random |
|---|---|---|---|---|---|
| trigger within 30 minutes, 1R | 83 | 68.7 | 51.2 | 7.4 to 26.8 | 4 of 4 |
| trigger within 30 minutes, 1.5R | 83 | 56.6 | 44.5 | 3.6 to 21.4 | 4 of 4 |
| trigger within 60 minutes, 1.5R | 331 | 47.7 | 42.8 | 0.7 to 9.2 | 3 of 4 |
| any moment, 1.5R | 1,223 | 44.6 | 42.1 | 0.4 to 4.6 | 3 of 4 |

It is a lead, not a finding: the cells under 100 trades are the strongest, the stop is half the distance to the extreme,
and the 15m path is not the trader's trigger. The prompt says the 15m path replaces nothing unless the trader says so.

**Levels of the map (observation).** No level kind is reached before the stop more often from the 5m reversal entry than
from the random minute after the trigger: gap edges 51.1 against 52.3, the London open 50.0 against 52.2, swing points
40.6 against 43.1, the other Asia side 37.5 against 39.0.

**Hypotheses for the 5m path, none tested.**
1. The 5m change of character is an impulse candle and the price after it pulls back: the entry at the top of a short
   move, the stop a short distance behind. The entry at the line (a limit that waits for the pullback) is less bad than
   the entry at the close in 244 of 320 pairs, on the 5m path 139 of 160 (matched pairs of cells), which agrees but does not tell this story apart from the next.
2. The 5m trigger fires on the days where the sweep was weak and the move resumes (the traps of the case files: 19
   stopped by a tick, 11 by a second sweep). The 15m trigger, slower, filters some of them.
3. Chance: not for the 5m side (under the random minute in three of four years and every group), possibly for the 15m
   corner (one corner of a 640 cell search, 83 trades).
Which evidence tells 1 from 2: the trade's path in its first 15 minutes against a random minute after a 5m candle of the
same size, step 5's reading of the losers.

## Step 4, the trade on the strict player (2026-11-08 01:49, read again 02:15)

Commands: `python cockpit/research/ideas/idea-01/strict.py learning`, then `node cockpit/research/ideas/idea-01/strict-report.js`.
Every variant is in `strict.md` and `strict-report.json`. The rules are in `rules.md` 01:50 and 01:57. The first run's
random entry had the same flaw as step 3's and is kept apart (`strict-report-baseline-before-trigger.json`), not read.

**Not shown: the trader's trade.** The 5m trigger, entry at the line, stop at the sweep extreme, target at the nearest map
level of 1R or more (else 1.5R), any moment, London to its close, on the one strict player:

| Trades | Days | Win rate | Wilson low | Break even | R a trade | Day interval | t | Random entry | Difference |
|---|---|---|---|---|---|---|---|---|---|
| 2,163 | 898 | 33.4 | 31.4 | 39.5 | -0.115 | -0.243 to 0.002 | -1.80 | -0.048 | -0.067 (-0.179 to 0.038) |

By year -0.161R, -0.095R, -0.208R and +0.015R (2022 to 2025). By coin group majors -0.146R, large -0.022R, thin
-0.367R. 872 orders at the line were never filled before London closed. On the account (`engine/prop-math.js`, +10
percent before -6 percent static, 1 percent risk, 1 percent day stop, 2,000 runs on these R multiples): 24.4 percent pass,
75.6 percent fail. The entry at the close instead (question 1) does no better: 3,031 trades, 38.9 percent against a 40.0
break even, -0.084R a trade (-0.168 to -0.011).

**The screen.** 2 of the 480 variants pass it, both the 15m trigger within 30 minutes, entry at the close, stop 0.75, 2R,
on 82 and 81 trades (45.1 percent, +0.330R a trade, t 1.90). Both are under the 100 trade floor of the gate, under the t
of 3, and the search's largest difference against the random entry (0.412R) sits under the shuffled 95th percentile
(0.433R, 6.5 percent of the shuffles at or above it). The same 15m trade at any moment, 1,218 trades: 37.8 percent
against 33.3, +0.101R a trade (0.001 to 0.213), t 1.88, and level with the random entry (+0.052R, difference -0.006 to
0.103). Leans at most, and not the trader's trigger.

**The leak check of the 15m path** (step 4's rule, for the 25 variants with no losing year at 2R or more): the cut test
`node cockpit/research/ideas/idea-01/cut-paths.js learning` rebuilt all 1,459 15m records from candles cut at the
trigger's close, 0 differences, and ten trades replayed by hand on the raw minutes agreed with the strict player 10 of 10.

## Step 5, learning from the losers (2026-11-08 02:12)

Rules in `rules.md` 2026-11-08 02:10 and 02:12. Command `node cockpit/research/ideas/idea-01/losers.js`, report
`losers.md`. Learning years only.

**The sort of the trader's 1,441 losers** (5m path, the trade of step 4):

| Kind | Losers | Winners | R a trade (fill's risk) | R a trade (order's risk) |
|---|---|---|---|---|
| A rule not followed: the fill in London's first 30 or last 10 minutes | 113 | 66 | +0.034 | +0.026 |
| A rule not followed: a target with no level (1.5R fallback) | 49 | 27 | -0.886 | -0.792 |
| The stop inside the sweep, the entry outside London | 0 | 0 | not possible in this trade | |
| The rules followed and the market went the other way | 1,279 | 629 | -0.098 | -0.064 |

So 1,279 of the 1,441 losers, 89 percent, followed every rule. Breaking a rule is not why the trade loses.

**Shown: a few trades lose far more than 1R, and they come from tiny risks.** On the strict player's R (from the fill),
43 of 2,163 trades lose more than 1.5R, 232.3R together, the worst 80.5R (JTO 2024-05-14, a limit filled at a gapped
open two ticks above the stop). Measured on the order's risk, the line to stop distance a trader sizes on, 7 trades lose
more than 1.5R, 64.6R together, the worst 51.9R (LINK 2023-08-06, a risk of 0.0013 percent of the price). By the risk's
share of the price:

| Risk, percent of price | Trades | R a trade (fill's risk) | R a trade (order's risk) |
|---|---|---|---|
| under 0.05 | 14 | -0.337 | -3.530 |
| 0.05 to 0.1 | 56 | -0.259 | -0.217 |
| 0.1 to 0.3 | 475 | -0.127 | -0.075 |
| 0.3 or more | 1,618 | -0.104 | -0.050 |

Every band loses on both measures. On the order's risk the trade loses 0.082R a trade (by year 0.119, 0.109, 0.039 and
0.055R), still below the random entry's 0.048R loss. The win rate, 33.4 percent against a 39.5 break even, does not
depend on the measure. The tail makes the loss look larger. It does not hide a winner.

**Not shown: a feature known at the trigger that tells the followed losers from the winners.** Seven features, 17
buckets, each against the rest with a day interval, and the largest difference against 200 shuffles of the results
within each day:

| Path, measure | Buckets clear of 0 | Largest difference | Shuffled median | Shuffled 95th percentile |
|---|---|---|---|---|
| 5m, fill's risk | 2 | 0.449R | 0.411R | 0.549R |
| 5m, order's risk | 3 | 0.157R | 0.197R | 0.388R |
| 15m, close entry | 0 | 0.299R | 0.343R | 0.590R |

The buckets clear of 0 on the 5m path lean the same way on both measures: no other coin at the same Asia side by the
touch (+0.139R against the rest on the order's risk, 0.017 to 0.262, 741 trades, still only +0.021R a trade), four or
more coins already there (-0.148R), and the first 5m close after the touch beyond the level (+0.157R, 0.031 to 0.292)
against inside the box (-0.157R). None is above the shuffled 95th percentile. On the order's risk the real largest is
below the shuffled median: shuffling the results among a day's trades gives differences this large by chance.

**No refinement.** The step's rules allow one for each path, read from these numbers. None is chosen: no bucket passed
the shuffle on any measure, and a condition picked from a bucket that chance matches would be fit to the noise. The
first 5m close beyond the level and the lonely coin are written as leads for the trader (question 13), not as rules.

## Step 6, the continuation story (2026-11-08 02:40)

Rules in `rules.md` 2026-11-08 02:22 and 02:31. The story is `continuation.md`, the numbers `continuation-numbers.md`.

- **Shown:** 2,200 of 4,494 events (49.0 percent) are continuation days, 46.7 to 50.9 percent by year.
- **Not shown:** a candidate of the trader that tells continuation days at the touch. None of 10 counts. The largest
  that held all four years, touch volume 1 to 2 times the hour before, is 8.5 points against a shuffled 95th percentile of
  23.5.
- **Shown, and mostly from the definition:** a touch over 120 minutes into London is a continuation day 76.2 percent of
  the time (953 events, 34.6 points over the rest). The rule it gives is right 60.2 to 64.2 percent by year against 50.6
  to 53.3 for the more common kind.
- **Not shown:** a continuation trade. 0 of 120 variants pass the screen on 7,727 moments. The market at the first 5m
  close beyond the level, the level target, 3,630 trades, 43.3 percent against a 40.0 break even, -0.001R a trade (-0.150 to
  0.132), random entry -0.055R. Inside the late touch bucket also 0 of 120.

## Step 7, the sealed year, read once (2026-11-08 02:49)

Rules in `rules.md` 2026-11-08 02:42. Command `node cockpit/research/ideas/idea-01/sealed-report.js`, report
`sealed.md`. 2025-11-07 to 2026-11-07, read once.

**Did not hold: the trader's trade.**

| Record | Trades | Win rate | Break even | R a trade | Day interval | Random entry | Difference | Holds |
|---|---|---|---|---|---|---|---|---|
| 5m, entry at the line (the trader's trade) | 632 | 33.1 | 39.5 | -0.062 | -0.207 to 0.092 | -0.082 | +0.019 (-0.089 to 0.129) | no |
| 15m, entry at the close (beside) | 299 | 45.8 | 40.0 | +0.109 | -0.077 to 0.294 | +0.081 | +0.025 (-0.052 to 0.096) | no |

The trader's trade won 33.1 percent of its trades, the same as on the learning years (33.4), under the 39.5 it needs.
On the order's risk it lost 0.052R a trade. By quarter -0.392, +0.009, +0.035, -0.075 and +0.213R (the last quarter
holds 53 trades). On the account 28.8 percent pass, 71.2 percent fail.

The 15m record earned +0.109R a trade on the sealed year. The same record (entry at the close, stop 1, the level rule)
earned +0.046R on the learning years (1,215 trades, -0.046 to 0.135), the random entry +0.030R. On both the random entry
after the same moment earned almost as much (+0.081R here), so the 15m change of character adds no more than being in
the market after it. It leans, it is not shown. (First written at 02:49 against +0.101R, which is the stop 0.75 and 2R
variant of step 4, not this record. Corrected at 02:53.)

**The examples, a check of the event:** 20 of 27 found as the code trades them. 2 were days the code saw no 5m change of
character inside London, 5 were lines the strict player's limit never filled inside London while the trader's drawn
entry did. The event and the trigger are read as the trader reads them in most cases. The examples count no result.

## Phase 2, rounds 0 to 4 and the judges (2026-11-08 09:10)

Rules in `rules.md` 08:30, 08:35, 08:40, 08:42, 09:02 and 09:10. Reports `round-1.md` to `round-4.md`, `judge.md`,
`judge-g.md`. R on the strict player unless the line says the racer.

- **Bug fixed (round 0).** The case map rounded prices to 4 decimals, moving the stop on 1,225 of 3,191 5m trades of the
  search years. Fixed with a test, every case and path built again.
- **Shown: the entry at the 15m close beats waiting for the line.** In every round the market at the 15m change of
  character's close leads, and the limit back at the 15m or 5m line loses inside the same family (47.6 and 40.2 percent
  at 1R against 59.1 for the close, round 2).
- **Not shown: the round 3 finalists.** Chosen on 2022 to 2025 (54.7 to 60.3 percent at 1.2R), they failed the year
  read in step 7 (41.9 to 48.2 percent) and the unseen years 2019 to 2021, read once (39.1 to 47.0 percent, 0 to 2
  accounts failed and none passed). The coin filters fit the search years.
- **Holds on 2019 to 2026, year by year: G1.** The 15m change of character against the sweep within 60 minutes of the
  touch, a market at its close, the stop at half the distance to the sweep's extreme, 2R. On the strict player: 571
  trades, about 73 a year, 41.5 percent won against a 33.3 break even, above it in all 8 years, +0.173R a trade against
  +0.028R for the random entry, 15 accounts passed and 8 failed in real order. G4 (at most 1 other coin): 364 trades, 42.6
  percent, 8 of 8 years, 9 passed and 4 failed. G2 (stop 60 percent, 1.5R): 46.8 percent, 7 of 8, 11 passed and 4 failed.
  These years also chose G1 (round 4), so they are not a clean test.
- **Unknown: the old years.** Kraken's 1m history before 2017 is too sparse to hold events (12,140 BTC candles in 2014).
  The set `old` held 21 G1 trades in 2017 and 2018, 42.9 percent at 2R, too few to judge.
- **The losers of G1 (racer, 338 of 582):** 195 stopped and then saw the 2R target trade (a wider stop does not fix them:
  the extreme saves 47 and loses 70 winners), 193 never went 0.5R the trade's way (they lean to a stretched 15m RSI, 44
  percent against 35 of the winners), 71 went 1R or more first and came back. Round 5 reads them.
