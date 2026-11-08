# Idea 3, phase 2, round 4: every year a judge

Written by `node cockpit/research/ideas/idea-03/yearly.js r4` (2026-11-08T08:05 UTC) on the plays of rounds r1 and r3 on 2019 to 7 November 2026. 8012 events, 11969 slices of 100 trades or more tried. A slice counts when it wins above its break even in 7 of the 8 years, keeps 30 trades a year and beats the random entry: **154 count**. R on the order's risk, a stop -1R. Accounts in real order: 1 percent risk, +10 percent passes, -6 percent fails.

## The slices that count

| Years won | Entry | Stop, target | Filter | Trades | A year | Win rate | Break even | R a trade | Random entry | Accounts passed, failed | Win rate by year 2019 to 2026 |
|---|---|---|---|---|---|---|---|---|---|---|---|
| 8 of 8 | 15m close | half the extreme's distance, 2R | the 15m within 60 minutes, at most 1 other coins | 372 | 47 | 43.3 | 33.3 | 0.298 | 0.091 | 11, 1 | 46.7 39 38.6 50.8 45.9 38.1 42.1 42.6 |
| 8 of 8 | 15m close | half the extreme's distance, 2R | the trigger within 60 minutes of the touch | 582 | 74 | 41.9 | 33.3 | 0.258 | 0.107 | 18, 3 | 42.9 43.1 38.4 46.9 47.8 35.7 36.7 42.7 |
| 8 of 8 | 15m close | 60 percent of the sweep, 1.5R | the 15m within 60 minutes, at most 2 other coins | 449 | 57 | 48.8 | 40 | 0.219 | 0.063 | 12, 3 | 50 44.4 41.7 53.8 52.9 47.1 48.5 50 |
| 8 of 8 | 15m close | 60 percent of the sweep, 1.5R | the trigger within 60 minutes of the touch | 582 | 74 | 47.1 | 40 | 0.177 | 0.061 | 13, 1 | 42.9 44.6 42.5 50 52.2 47.1 43.3 49.3 |
| 8 of 8 | 15m close | half the extreme's distance, near levelR | the trigger within 60 minutes of the touch | 583 | 74 | 47.3 | 40.8 | 0.154 | 0.062 | 13, 4 | 42.9 44.6 41.9 55.1 53.3 45.7 43.3 45.3 |
| 8 of 8 | 15m close | half the extreme's distance, 1.5R | the trigger within 60 minutes of the touch | 583 | 74 | 45.8 | 40 | 0.145 | 0.058 | 13, 4 | 42.9 43.1 40.5 53.1 52.2 41.4 41.1 46.7 |
| 8 of 8 | 15m close | 50 percent of the sweep, 1.5R | the trigger within 60 minutes of the touch | 583 | 74 | 45.8 | 40 | 0.145 | 0.058 | 13, 4 | 42.9 43.1 40.5 53.1 52.2 41.4 41.1 46.7 |
| 8 of 8 | 15m close | half the extreme's distance, 1.2R | the 15m within 60 minutes, at most 2 other coins | 450 | 57 | 51.6 | 45.5 | 0.134 | 0.016 | 7, 2 | 62.5 50 45.9 64.1 52.9 47.1 47.1 46.3 |
| 8 of 8 | 15m close | 50 percent of the sweep, 1.2R | the 15m within 60 minutes, at most 2 other coins | 450 | 57 | 51.6 | 45.5 | 0.134 | 0.016 | 7, 2 | 62.5 50 45.9 64.1 52.9 47.1 47.1 46.3 |
| 8 of 8 | 15m close | 75 percent of the sweep, 1.3R | the trigger within 60 minutes of the touch | 580 | 74 | 49.3 | 43.5 | 0.134 | 0.054 | 11, 1 | 57.1 47.7 45.2 50.5 53.3 50.7 44.4 50.7 |
| 8 of 8 | 15m close | 100 percent of the sweep, 1.1R | the 15m within 75 minutes, at most 0 other coins | 379 | 48 | 52.8 | 47.6 | 0.108 | 0.094 | 4, 0 | 50 47.9 52.2 52.5 54.5 57.4 54.7 50 |
| 8 of 8 | 15m close | 75 percent of the sweep, 1.2R | the trigger within 60 minutes of the touch | 580 | 74 | 50.3 | 45.5 | 0.108 | 0.038 | 11, 3 | 57.1 47.7 46.6 51.5 54.4 52.2 45.6 52 |
| 8 of 8 | 15m close | half the extreme's distance, near levelR | the first 5m close after the touch beyond the level | 1442 | 184 | 45 | 40.7 | 0.097 | 0.032 | 25, 6 | 41.9 42.9 42.2 46.6 41.8 49.8 44.6 48.1 |
| 8 of 8 | 5m close | half the extreme's distance, 2R | no other coin at the same side | 2104 | 268 | 35.9 | 33.3 | 0.077 | 0.076 | 30, 30 | 36.3 37.3 33.7 34.8 36 34.5 40.2 34.4 |
| 8 of 8 | 15m close | beyond the next level, within 3 times, 1.2R | the 15m within 60 minutes, at most 2 other coins | 332 | 42 | 48.5 | 45.5 | 0.067 | 0.06 | 2, 0 | 58.3 47.1 46.9 45.6 45.5 55 45.6 53.8 |
| 7 of 8 | 15m close | half the extreme's distance, 2R | the 15m within 60 minutes, at most 0 other coins | 245 | 31 | 44.9 | 33.3 | 0.347 | 0.097 | 10, 4 | 41.7 38.5 36.4 59.1 44.2 46.7 51.4 25 |
| 7 of 8 | 15m close | half the extreme's distance, 2R | the 15m within 60 minutes, at most 2 other coins | 449 | 57 | 42.8 | 33.3 | 0.283 | 0.085 | 14, 3 | 50 44.4 36.7 51.3 47.1 33.3 39.7 40.7 |
| 7 of 8 | 15m close | half the extreme's distance, 2R | the 15m within 75 minutes, at most 0 other coins | 382 | 49 | 41.6 | 33.3 | 0.249 | 0.104 | 12, 6 | 40 37.5 31.9 52.5 45.5 38.8 43.4 36.8 |
| 7 of 8 | 15m close | 60 percent of the sweep, 1.5R | the 15m within 60 minutes, at most 1 other coins | 372 | 47 | 49.5 | 40 | 0.237 | 0.078 | 9, 0 | 46.7 39 45.5 53.8 52.5 52.4 47.4 53.2 |
| 7 of 8 | 15m close | 75 percent of the sweep, 1.3R | the 15m within 60 minutes, at most 0 other coins | 244 | 31 | 52.5 | 43.5 | 0.207 | 0.077 | 5, 1 | 50 38.5 45.5 59.1 51.2 58.6 62.2 45 |
| 7 of 8 | 15m close | 40 percent of the sweep, 1.5R | the 15m within 60 minutes, at most 1 other coins | 373 | 48 | 48 | 40 | 0.2 | 0.069 | 9, 4 | 60 39 42.2 55.4 47.5 52.4 45.6 46.8 |
| 7 of 8 | 15m close | 75 percent of the sweep, 1.2R | the 15m within 60 minutes, at most 0 other coins | 244 | 31 | 54.1 | 45.5 | 0.19 | 0.079 | 4, 0 | 50 38.5 48.5 59.1 53.5 58.6 64.9 50 |
| 7 of 8 | 15m close | half the extreme's distance, 1.5R | the 15m within 60 minutes, at most 1 other coins | 373 | 48 | 47.5 | 40 | 0.186 | 0.061 | 8, 2 | 46.7 39 42.2 56.9 49.2 42.9 47.4 48.9 |
| 7 of 8 | 15m close | 50 percent of the sweep, 1.5R | the 15m within 60 minutes, at most 1 other coins | 373 | 48 | 47.5 | 40 | 0.186 | 0.061 | 8, 2 | 46.7 39 42.2 56.9 49.2 42.9 47.4 48.9 |
| 7 of 8 | 15m close | half the extreme's distance, near levelR | the 15m within 60 minutes, at most 1 other coins | 373 | 48 | 48.8 | 40.9 | 0.183 | 0.062 | 6, 1 | 46.7 39 44.4 58.5 50.8 47.6 49.1 46.8 |
| 7 of 8 | 15m close | 40 percent of the sweep, 1.5R | the 15m within 60 minutes, at most 2 other coins | 450 | 57 | 47.3 | 40 | 0.183 | 0.032 | 11, 3 | 62.5 46.3 39.3 56.4 50 45.1 44.1 42.6 |
| 7 of 8 | 15m close | 75 percent of the sweep, 1.5R | the 15m within 60 minutes, at most 2 other coins | 448 | 57 | 47.1 | 40 | 0.177 | 0.063 | 10, 2 | 56.3 44.4 38.3 46.2 52.9 50 45.6 50 |
| 7 of 8 | 15m close | 60 percent of the sweep, 1.3R | the 15m within 60 minutes, at most 1 other coins | 373 | 48 | 50.9 | 43.5 | 0.172 | 0.075 | 7, 2 | 46.7 39 46.7 56.9 54.1 52.4 49.1 55.3 |
| 7 of 8 | 15m close | 40 percent of the sweep, 1.3R | the 15m within 60 minutes, at most 1 other coins | 373 | 48 | 50.9 | 43.5 | 0.172 | 0.058 | 8, 3 | 66.7 39 44.4 60 50.8 54.8 49.1 48.9 |
| 7 of 8 | 15m close | 75 percent of the sweep, 1.5R | the 15m within 75 minutes, at most 0 other coins | 380 | 48 | 46.8 | 40 | 0.171 | 0.09 | 7, 2 | 50 37.5 44.7 49.2 50 51.1 49.1 42.1 |
| 7 of 8 | 15m close | 75 percent of the sweep, 1.1R | the 15m within 60 minutes, at most 0 other coins | 244 | 31 | 55.7 | 47.6 | 0.17 | 0.088 | 4, 0 | 50 38.5 51.5 61.4 55.8 58.6 67.6 50 |
| 7 of 8 | 15m close | half the extreme's distance, near levelR | the 15m within 60 minutes, at most 2 other coins | 450 | 57 | 48 | 40.8 | 0.168 | 0.048 | 10, 4 | 50 46.3 41 59 51.5 41.2 47.1 44.4 |
| 7 of 8 | 15m close | 75 percent of the sweep, 1.3R | the 15m within 60 minutes, at most 1 other coins | 371 | 47 | 50.7 | 43.5 | 0.165 | 0.061 | 6, 1 | 53.3 41.5 45.5 52.3 52.5 56.1 49.1 55.3 |
| 7 of 8 | 15m close | 50 percent of the sweep, 1.3R | the 15m within 60 minutes, at most 1 other coins | 373 | 48 | 50.7 | 43.5 | 0.165 | 0.044 | 6, 2 | 53.3 41.5 48.9 61.5 49.2 50 49.1 48.9 |
| 7 of 8 | 15m close | 75 percent of the sweep, 1.3R | the 15m within 60 minutes, at most 2 other coins | 448 | 57 | 50.7 | 43.5 | 0.165 | 0.047 | 9, 2 | 56.3 46.3 43.3 53.8 54.4 52 50 51.9 |
| 7 of 8 | 15m close | 75 percent of the sweep, 1.3R | the 15m within 75 minutes, at most 0 other coins | 381 | 49 | 50.4 | 43.5 | 0.159 | 0.068 | 7, 2 | 50 39.6 48.9 54.1 51.5 56.3 50.9 50 |
| 7 of 8 | 15m close | 40 percent of the sweep, 1.3R | the 15m within 60 minutes, at most 2 other coins | 450 | 57 | 50.2 | 43.5 | 0.155 | 0.032 | 7, 1 | 68.8 46.3 42.6 60.3 52.9 47.1 48.5 44.4 |
| 7 of 8 | 15m close | the extreme, near levelR | the 15m within 60 minutes, at most 0 other coins | 242 | 31 | 48.3 | 41.8 | 0.155 | 0.078 | 4, 2 | 50 23.1 48.4 50 46.5 62.1 56.8 45 |
| 7 of 8 | 15m close | 40 percent of the sweep, 1.2R | the 15m within 60 minutes, at most 2 other coins | 450 | 57 | 52.4 | 45.5 | 0.154 | 0.019 | 8, 3 | 68.8 50 44.3 62.8 57.4 47.1 50 46.3 |
| 7 of 8 | 15m close | 75 percent of the sweep, 1.5R | the trigger within 60 minutes of the touch | 580 | 74 | 46 | 40 | 0.151 | 0.062 | 12, 1 | 57.1 44.6 39.7 44.3 52.2 47.8 41.1 49.3 |

## The highest win rates (30 trades a year or more)

| Win rate | Years won | Entry | Stop, target | Filter | Trades | R a trade | Random entry |
|---|---|---|---|---|---|---|---|
| 58 | 5 of 8 | 15m close | half the extreme's distance, 1R | the 15m within 60 minutes, at most 0 other coins | 245 | 0.159 | 0.026 |
| 58 | 5 of 8 | 15m close | 50 percent of the sweep, 1R | the 15m within 60 minutes, at most 0 other coins | 245 | 0.159 | 0.026 |
| 57.6 | 6 of 8 | 15m close | the extreme, 1R | the 15m within 60 minutes, at most 0 other coins | 243 | 0.152 | 0.089 |
| 57.6 | 6 of 8 | 15m close | 100 percent of the sweep, 1R | the 15m within 60 minutes, at most 0 other coins | 243 | 0.152 | 0.089 |
| 57.6 | 5 of 8 | 15m close | 40 percent of the sweep, 1R | the 15m within 60 minutes, at most 0 other coins | 245 | 0.151 | 0.039 |
| 57.6 | 6 of 8 | 15m close | 60 percent of the sweep, 1R | the 15m within 60 minutes, at most 0 other coins | 245 | 0.151 | 0.041 |
| 57.4 | 6 of 8 | 15m close | 75 percent of the sweep, 1R | the 15m within 60 minutes, at most 0 other coins | 244 | 0.148 | 0.072 |
| 56.7 | 6 of 8 | 15m close | 40 percent of the sweep, 1.1R | the 15m within 60 minutes, at most 0 other coins | 245 | 0.191 | 0.067 |
| 56.3 | 5 of 8 | 15m close | 50 percent of the sweep, 1.1R | the 15m within 60 minutes, at most 0 other coins | 245 | 0.183 | 0.046 |
| 56 | 6 of 8 | 15m close | 40 percent of the sweep, 1R | the 15m within 60 minutes, at most 1 other coins | 373 | 0.121 | 0.023 |
| 55.9 | 6 of 8 | 15m close | 60 percent of the sweep, 1.1R | the 15m within 60 minutes, at most 0 other coins | 245 | 0.174 | 0.059 |
| 55.8 | 7 of 8 | 15m close | 60 percent of the sweep, 1R | the 15m within 60 minutes, at most 1 other coins | 373 | 0.115 | 0.031 |
| 55.7 | 7 of 8 | 15m close | 75 percent of the sweep, 1.1R | the 15m within 60 minutes, at most 0 other coins | 244 | 0.17 | 0.088 |
| 55.5 | 5 of 8 | 15m close | 30 percent of the sweep, 1R | the 15m within 60 minutes, at most 0 other coins | 245 | 0.11 | 0.051 |
| 55.5 | 5 of 8 | 15m close | 40 percent of the sweep, 1.2R | the 15m within 60 minutes, at most 0 other coins | 245 | 0.221 | 0.062 |
