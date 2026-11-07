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
