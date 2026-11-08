# Idea 3, step 7: the sealed year, read once

Written by `node cockpit/research/ideas/idea-03/sealed-report.js` (2026-11-08T01:48 UTC), the one read of 2025-11-07 to 2026-11-08 (exclusive). The rules are in `rules.md` 2026-11-08 02:42. Intervals from whole days resampled.

## the trader's trade, 5m, entry at the line (`line|W0|1.0|level`)

| Trades | Days | Win rate | Wilson low | Break even | R a trade | Interval | t | Random entry | Difference | Interval | Holds |
|---|---|---|---|---|---|---|---|---|---|---|---|
| 632 | 236 | 33.1 | 29.5 | 39.5 | -0.062 | -0.207 to 0.092 | -0.837 | -0.082 | 0.019 | -0.089 to 0.129 | no |

On the order's risk: -0.052R a trade (-0.178 to 0.09), difference against the random entry 0.03 (-0.057 to 0.124).

Not traded: {"none":27,"not triggered":219,"unknown":12,"no trade":4}.

| Slice | Trades | Win rate | R a trade | Random entry |
|---|---|---|---|---|
| 2025 Q4 | 109 | 22.9 | -0.392 | -0.118 |
| 2026 Q1 | 152 | 36.2 | 0.009 | -0.051 |
| 2026 Q2 | 132 | 34.8 | 0.035 | -0.129 |
| 2026 Q3 | 186 | 32.8 | -0.075 | -0.14 |
| 2026 Q4 | 53 | 41.5 | 0.213 | 0.226 |
| majors | 101 | 35.6 | -0.058 | -0.106 |
| large | 383 | 32.6 | -0.078 | -0.08 |
| thin | 148 | 32.4 | -0.023 | -0.069 |

## the 15m record beside it, entry at the close (`close|W0|1.0|level`)

| Trades | Days | Win rate | Wilson low | Break even | R a trade | Interval | t | Random entry | Difference | Interval | Holds |
|---|---|---|---|---|---|---|---|---|---|---|---|
| 299 | 172 | 45.8 | 40.3 | 40 | 0.109 | -0.077 to 0.294 | 1.14 | 0.081 | 0.025 | -0.052 to 0.096 | no |

Not traded: {"none":43,"unknown":4}.

| Slice | Trades | Win rate | R a trade | Random entry |
|---|---|---|---|---|
| 2025 Q4 | 42 | 47.6 | 0.143 | 0.238 |
| 2026 Q1 | 84 | 42.9 | 0.057 | 0.06 |
| 2026 Q2 | 69 | 49.3 | 0.184 | 0.108 |
| 2026 Q3 | 76 | 44.7 | 0.076 | 0.046 |
| 2026 Q4 | 28 | 46.4 | 0.122 | -0.058 |
| majors | 39 | 46.2 | 0.102 | 0.009 |
| large | 170 | 45.3 | 0.097 | 0.041 |
| thin | 90 | 46.7 | 0.135 | 0.188 |

## The account

The trader's trade's sealed R multiples, bootstrap order, 2,000 runs, +10 percent before -6 percent static, 1 percent risk, 1 percent day stop: pass 28.8 percent, fail 71.2 percent, undecided 0 percent.

## The trader's 27 examples beside the sealed trades

A check of the event, never a result: the examples were drawn knowing the outcome.

| Coin | Day | Side | Found | Why | Line off in R | Trader's R | Sealed R |
|---|---|---|---|---|---|---|---|
| XRP | 2026-10-17 | short | found |  | 0 | 2.032 | 2.432 |
| SOL | 2026-10-17 | short | found |  | 0 | 1.147 | 2.929 |
| ETH | 2026-10-17 | short | found |  | 0.01 | -1 | -1 |
| BTC | 2026-10-17 | short | found |  | 0 | 1.502 | 1.204 |
| LINK | 2026-10-18 | long | found differently | the line was not filled inside London |  | 1.498 |  |
| ETH | 2026-10-19 | short | found |  | 0 | -1 | -1 |
| LINK | 2026-10-19 | short | found |  | 0 | 1.254 | 1.534 |
| XRP | 2026-10-19 | short | found |  | 0 | 1.497 | 1.719 |
| BTC | 2026-10-26 | short | found differently | an event at the Asia high, no 5m change of character inside London |  | -1 |  |
| DOGE | 2026-10-27 | long | found |  | 0.03 | 1.498 | -1.085 |
| LINK | 2026-10-27 | short | found differently | the line was not filled inside London |  | 1.113 |  |
| LINK | 2026-10-28 | short | found differently | an event at the Asia high, no 5m change of character inside London |  | 1.247 |  |
| ALGO | 2026-10-29 | long | found |  | 0 | 1.503 | 3.615 |
| JTO | 2026-10-29 | long | found |  | 0.02 | 1.497 | 1.611 |
| ETH | 2026-10-30 | short | found differently | the line was not filled inside London |  | 1.076 |  |
| JTO | 2026-10-30 | short | found |  | 0 | 1.501 | 2.631 |
| ETH | 2026-11-01 | short | found differently | the line was not filled inside London |  | 1.242 |  |
| BTC | 2026-11-02 | long | found |  | 0 | 1.498 | -1 |
| ALGO | 2026-11-05 | long | found |  | 0.01 | 1.5 | -1.067 |
| ATOM | 2026-11-05 | short | found |  | 0 | 1.042 | 1.745 |
| SOL | 2026-11-05 | short | found |  | 0 | 1.337 | 1.024 |
| XRP | 2026-11-05 | short | found |  | 0.01 | 1.738 | 1.772 |
| ATOM | 2026-11-06 | long | found |  | 0 | 1.127 | 1.439 |
| JTO | 2026-11-06 | long | found differently | the line was not filled inside London |  |  |  |
| XRP | 2026-11-07 | short | found |  | 0.01 | 1.497 | 1.348 |
| ETH | 2026-11-07 | short | found |  | 0 | 1.322 | 1.389 |
| BTC | 2026-11-07 | short | found |  | 0 | 1.497 | 1.015 |

Found 20, found differently 7, not found 0.
