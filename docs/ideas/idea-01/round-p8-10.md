# Idea 1, round 10: a few categories built by hand from understanding

Written by `node cockpit/research/ideas/idea-01/handcat.js` (rules.md 2026-11-08 17:09). The stops are measured on 2019 to 2023, the categories read once on 2024 to 2026-11-08. 16 categories, 16 tries. The trader's floor (a risk of 0.1 percent of the price or more).

## The measured stops (the 80th percentile of the worst move before the target, among the 2019 to 2023 trades that reached it)

| Timeframe and day reading | Target | Trades that reached it | Stop past the entry |
|---|---|---|---|
| 5m D1 | 1H internal 0 | 462 | 4.65 ATR |
| 5m D1 | Asia middle | 529 | 3.91 ATR |
| 5m D2 | 1H internal 0 | 103 | 4.30 ATR |
| 5m D2 | Asia middle | 115 | 3.70 ATR |
| 15m D1 | 1H internal 0 | 221 | 3.67 ATR |
| 15m D1 | Asia middle | 195 | 3.65 ATR |
| 15m D2 | 1H internal 0 | 57 | 2.23 ATR |
| 15m D2 | Asia middle | 43 | 1.81 ATR |

## The categories on 2024 to 2026

| Category | Trades | A year | Win rate | Target in R | R a trade | Accounts at 1 percent | Closed within 5 min | The trader's locked winners found |
|---|---|---|---|---|---|---|---|---|
| 5m D1 A (measured stop, 1H internal 0) | 576 | 202 | 56.9 | 0.73 | -0.066 | 2 passed, 4 failed | 1 percent | 7 of 23 |
| 5m D1 B (measured stop, Asia middle) | 562 | 197 | 64.4 | 0.53 | -0.062 | 1 passed, 4 failed | 5 percent | 7 of 23 |
| 5m D1 C (past the 1H internal point, 1H internal 0) | 33 | 12 | 54.5 | 1.08 | -0.001 | 0 passed, 0 failed | 0 percent | 1 of 23 |
| 5m D1 E (after the second sweep, 1H internal 0) | 134 | 47 | 27.6 | 5.94 | +0.154 | 3 passed, 2 failed | 12 percent | 0 of 23 |
| 5m D2 A (measured stop, 1H internal 0) | 100 | 35 | 59.0 | 0.79 | +0.017 | 0 passed, 0 failed | 2 percent | 2 of 23 |
| 5m D2 B (measured stop, Asia middle) | 98 | 34 | 69.4 | 0.52 | +0.011 | 0 passed, 0 failed | 5 percent | 1 of 23 |
| 5m D2 C (past the 1H internal point, 1H internal 0) | 3 | 1 | 33.3 | 1.43 | -0.569 | 0 passed, 0 failed | 0 percent | 0 of 23 |
| 5m D2 E (after the second sweep, 1H internal 0) | 24 | 8 | 16.7 | 6.61 | -0.515 | 0 passed, 2 failed | 21 percent | 0 of 23 |
| 15m D1 A (measured stop, 1H internal 0) | 227 | 80 | 66.5 | 0.65 | +0.029 | 1 passed, 0 failed | 8 percent | 2 of 23 |
| 15m D1 B (measured stop, Asia middle) | 178 | 62 | 71.9 | 0.44 | -0.033 | 0 passed, 1 failed | 13 percent | 2 of 23 |
| 15m D1 C (past the 1H internal point, 1H internal 0) | 14 | 5 | 64.3 | 0.44 | -0.097 | 0 passed, 0 failed | 0 percent | 0 of 23 |
| 15m D1 E (after the second sweep, 1H internal 0) | 17 | 6 | 23.5 | 5.54 | -0.397 | 0 passed, 1 failed | 29 percent | 0 of 23 |
| 15m D2 A (measured stop, 1H internal 0) | 42 | 15 | 59.5 | 1.02 | +0.130 | 0 passed, 0 failed | 7 percent | 0 of 23 |
| 15m D2 B (measured stop, Asia middle) | 32 | 11 | 71.9 | 0.75 | +0.096 | 0 passed, 0 failed | 22 percent | 0 of 23 |
| 15m D2 C (past the 1H internal point, 1H internal 0) | 1 | 0 | 0.0 | 0.82 | -1.000 | 0 passed, 0 failed | 0 percent | 0 of 23 |
| 15m D2 E (after the second sweep, 1H internal 0) | 0 | 0 |  | 0.00 |  | 0 passed, 0 failed |  percent | 0 of 23 |
