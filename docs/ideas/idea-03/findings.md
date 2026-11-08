# Idea 3: findings, each with its level

Every statement carries its level (observation, pattern, hypothesis, tested claim, verdict) and the command that
produced its numbers. The learning set is 2022-01-01 to 2025-11-06. The sealed year is not read before step 7.

## 2026-11-07, step 1: the event table

**Observation.** `node cockpit/research/ideas/idea-03/counts.js learning`. The learning set holds 18,378 coin days on 15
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

**Observation, the data.** `python cockpit/research/ideas/idea-03/data_checks.py`. No duplicate minute and no candle
with a high under its low on any coin or year (the table has a primary key on pair and minute). The session clock agrees
with the New York clock computed apart on one day of each daylight state: 15 July 2025 (both on summer time, London 08:00
Berlin), 28 October 2025 (Europe on winter time first, London 07:00), 10 December 2024 (both on winter time, 08:00),
12 March 2025 (America on summer time first, 07:00).

**Limit.** Kraken writes a 1m candle only when a trade happened in that minute, so thin coins have many empty minutes:
BTC under 1.2 percent empty in every year, ETH 0.6 to 12 percent, SOL 0.6 to 29 percent, XRP 1 to 49 percent, but ALGO 53
to 65 percent, ATOM 42 to 67 percent, CRV 63 to 87 percent, JUP 67 to 75 percent and JTO 77 to 92 percent. A level is
touched only when a trade touched it, on the chart and in this study alike. The counts by coin group in later steps keep
the thin coins apart, and a result that rests on them is said so.

**Observation, the checks.** The three example days hold as unit tests (`node --test cockpit/tests/idea03-events.test.js`,
3 of 3). The second reading from the words alone agrees on 1,000 of 1,000 learning days and 330 of 330 check days
(`python cockpit/research/ideas/idea-03/second_reading.py learning`). The cut test: see below.
The cut test (`node cockpit/research/ideas/idea-03/cut.js learning`): 1,000 of 4,494 learning events rebuilt from candles
cut at the touch minute, 0 differences on any field known at the touch, 1,218 seconds. The event table leaks nothing.

## Step 3, the anatomy of the reversal (2026-11-08 01:43)

Command: `node cockpit/research/ideas/idea-03/anatomy.js learning` (94 seconds). Every cell is in `anatomy.md` and
`anatomy.json`. The rules are in `rules.md` 2026-11-08 01:40 and 01:50. Learning years only.

**Not shown: the reversal entry beats a random minute after the same touch.** None of the 640 cells has both its day
interval of the difference above 0 and its Wilson lower bound above its break even. In the trader's main reading (the
5m path, entry at the close, stop at the sweep extreme, any moment, London to its close):

| Target | Trades | Days | Reach before the stop | Random minute | Break even |
|---|---|---|---|---|---|
| 1R | 3,047 | 1,016 | 47.3 | 53.6 | 50.0 |
| 1.5R | 3,040 | 1,016 | 38.8 | 43.6 | 40.0 |
| 2R | 3,037 | 1,016 | 33.0 | 36.9 | 33.3 |
| 3R | 3,021 | 1,013 | 23.9 | 26.6 | 25.0 |

**Pattern: the trade is below the random minute in every year.** At 1.5R the difference is -7.5 points in 2022, -4.7 in
2023, -4.6 in 2024 and -1.9 in 2025. It is below in every coin group (majors -5.1, large -4.5, thin -5.3), at every
latest moment (30, 60, 90 minutes, any) and in both windows (W0 and the trading rules' W1). 80 of the 640 cells have a
positive difference, 77 of them on the 15m path, split evenly between the two entries and spread over the five stops,
and their largest is 8.6 points. 70 of the 77 are the 15m change of character within 30 minutes of the touch, a cell
of 46 to 436 trades. That is a lead for step 5, not a finding: it is one corner of a 640 cell search.
The shuffled count: the same search on outcomes swapped with their baselines within each day finds a largest difference
of 6.5 points at the median and 11.8 at the 95th percentile. The real best sits under the shuffled 95th percentile:
what the search finds when there is nothing to find.

**Observation: the random minute after the touch is above the break even.** In the reversal's direction a random minute
from the touch reaches 1R before 1R against 53.6 percent of the time, and 1.5R 43.6 percent. A coin flip would give 50
and 40. So the direction of the reversal holds a little after the touch, and the entry on the 5m change of character
gives that back and more.

**Hypotheses, none tested.**
1. The change of character is an impulse candle in the trade's direction, and the price after an impulse pulls back:
   the entry is placed at the top of a short move and the stop, a short distance behind it, is the first thing reached.
   The entry at the line (a limit that waits for that pullback) is less bad than the entry at the close in 39 of the 40
   pairs of cells of window W0 at any moment, and in 283 of all 320 pairs, which agrees, but it does not tell this story
   apart from the next.
2. The trigger selects the days where the sweep was weak and the move is about to resume (the traps of the case files:
   19 stopped by a tick, 11 by a second sweep), and the random minute does not select.
3. Chance, given 640 cells. The shuffled count says the positive cells are chance, and the negative pattern is in every
   year, so chance does not explain the negative side.
Which evidence tells 1 from 2: the trade's path in its first 15 minutes (how far it went against before its best), and
the same for a random minute that follows a 5m candle of the same size in the same direction. That is step 5's reading
of the losers, not a new search.

**Levels of the map (observation).** No level kind is reached before the stop more often from the reversal entry than from
the random minute: gap edges 51.1 against 51.9, the London open 50.0 against 52.5, swing points 40.6 against 43.8, the
other Asia side 37.5 against 39.9.

**What this means for step 4.** Step 4 still plays the trader's trade on the strict player, as the prompt says, with the
target rule written first. The anatomy says what to expect: at every R the trade sits a few points under the random entry
and under its break even. A step 4 result above the break even would contradict step 3 and would be checked for a leak
before it is read.
