# Idea 1, phase 2, round 4: every year a judge

Written by `node cockpit/research/ideas/idea-01/yearly.js r4` (2026-11-08T08:42 UTC) on the plays of rounds r1 and r3 on 2019 to 7 November 2026. 8012 events, 11967 slices of 100 trades or more tried. A slice counts when it wins above its break even in 7 of the 8 years, keeps 30 trades a year and beats the random entry: **156 count**. R on the order's risk, a stop -1R. Accounts in real order: 1 percent risk, +10 percent passes, -6 percent fails.

## The slices that count

| Years won | Entry | Stop, target | Filter | Trades | A year | Win rate | Break even | R a trade | Random entry | Accounts passed, failed | Win rate by year 2019 to 2026 |
|---|---|---|---|---|---|---|---|---|---|---|---|
| 8 of 8 | 15m close | half the extreme's distance, 2R | the 15m within 60 minutes, at most 1 other coins | 365 | 46 | 43 | 33.3 | 0.21 | 0.031 | 8, 2 | 50 40 39.5 50 45 38.1 40 42.6 |
| 8 of 8 | 15m close | half the extreme's distance, 2R | the trigger within 60 minutes of the touch | 573 | 73 | 41.9 | 33.3 | 0.184 | 0.055 | 16, 7 | 45 43.8 39.4 46.4 47.2 35.7 35.6 42.7 |
| 8 of 8 | 15m close | 60 percent of the sweep, 1.5R | the 15m within 60 minutes, at most 2 other coins | 442 | 56 | 48.6 | 40 | 0.153 | 0.009 | 8, 1 | 53.3 45.3 42.4 53.2 52.2 47.1 47 50 |
| 8 of 8 | 15m close | 60 percent of the sweep, 1.5R | the trigger within 60 minutes of the touch | 573 | 73 | 47.1 | 40 | 0.119 | 0.016 | 12, 5 | 45 45.3 43.7 49.5 51.7 47.1 42.5 49.3 |
| 8 of 8 | 15m close | 75 percent of the sweep, 1.3R | the 15m within 60 minutes, at most 2 other coins | 441 | 56 | 50.6 | 43.5 | 0.116 | 0.006 | 8, 3 | 60 47.2 44.1 53.2 53.7 52 48.5 51.9 |
| 8 of 8 | 15m close | 75 percent of the sweep, 1.5R | the trigger within 60 minutes of the touch | 571 | 73 | 46.1 | 40 | 0.108 | 0.028 | 11, 4 | 60 45.3 40.8 43.8 51.7 47.8 40.2 49.3 |
| 8 of 8 | 15m close | 75 percent of the sweep, 1.2R | the 15m within 60 minutes, at most 2 other coins | 441 | 56 | 51.9 | 45.5 | 0.096 | -0.001 | 6, 1 | 60 47.2 45.8 54.5 55.2 54 50 53.7 |
| 8 of 8 | 15m close | 75 percent of the sweep, 1.3R | the trigger within 60 minutes of the touch | 571 | 73 | 49.4 | 43.5 | 0.093 | 0.021 | 9, 3 | 60 48.4 46.5 50 52.8 50.7 43.7 50.7 |
| 8 of 8 | 15m close | half the extreme's distance, near levelR | the trigger within 60 minutes of the touch | 574 | 73 | 47.4 | 40.9 | 0.084 | 0.016 | 9, 5 | 45 45.3 43.1 54.6 52.8 45.7 42.5 45.3 |
| 8 of 8 | 15m close | 100 percent of the sweep, 1.1R | the 15m within 75 minutes, at most 0 other coins | 373 | 48 | 52.8 | 47.6 | 0.081 | 0.075 | 3, 1 | 52.6 48.9 52.2 51.7 55.4 57.4 52.9 50 |
| 8 of 8 | 15m close | half the extreme's distance, 1.5R | the trigger within 60 minutes of the touch | 574 | 73 | 45.8 | 40 | 0.074 | 0.013 | 9, 5 | 45 43.8 41.7 52.6 51.7 41.4 40.2 46.7 |
| 8 of 8 | 15m close | 50 percent of the sweep, 1.5R | the trigger within 60 minutes of the touch | 574 | 73 | 45.8 | 40 | 0.074 | 0.013 | 9, 5 | 45 43.8 41.7 52.6 51.7 41.4 40.2 46.7 |
| 8 of 8 | 15m close | half the extreme's distance, near levelR | the 15m within 75 minutes, at most 1 other coins | 568 | 72 | 46.7 | 40.8 | 0.063 | -0.01 | 6, 6 | 43.5 40.8 43.7 53.3 50.5 43.3 43.9 49.3 |
| 8 of 8 | 15m close | 60 percent of the sweep, 1.3R | the trigger within 60 minutes of the touch | 574 | 73 | 48.8 | 43.5 | 0.063 | 0.01 | 10, 6 | 45 45.3 44.4 52.6 55.1 48.6 43.7 50.7 |
| 8 of 8 | 15m close | half the extreme's distance, 1.2R | the 15m within 60 minutes, at most 2 other coins | 443 | 56 | 51.5 | 45.5 | 0.061 | -0.031 | 4, 3 | 66.7 50.9 46.7 63.6 52.2 47.1 45.5 46.3 |
| 8 of 8 | 15m close | 50 percent of the sweep, 1.2R | the 15m within 60 minutes, at most 2 other coins | 443 | 56 | 51.5 | 45.5 | 0.061 | -0.031 | 4, 3 | 66.7 50.9 46.7 63.6 52.2 47.1 45.5 46.3 |
| 8 of 8 | 15m close | half the extreme's distance, near levelR | the first 5m close after the touch beyond the level | 1442 | 184 | 45 | 40.7 | 0.028 | -0.03 | 21, 12 | 41.9 42.9 42.2 46.6 41.8 49.8 44.6 48.1 |
| 8 of 8 | 5m close | half the extreme's distance, 2R | no other coin at the same side | 2104 | 268 | 35.9 | 33.3 | -0.044 | -0.175 | 20, 39 | 36.3 37.3 33.7 34.8 36 34.5 40.2 34.4 |
| 8 of 8 | 5m close | half the extreme's distance, 2R | the first 5m close after the touch beyond the level | 3726 | 475 | 34.9 | 33.3 | -0.116 | -0.115 | 45, 37 | 33.6 36.8 33.7 33.4 35.1 34.3 35.3 37.1 |
| 7 of 8 | 15m close | half the extreme's distance, 2R | the 15m within 60 minutes, at most 0 other coins | 240 | 31 | 44.6 | 33.3 | 0.253 | 0.031 | 7, 2 | 45.5 40 36.4 58.1 44.2 46.7 48.6 25 |
| 7 of 8 | 15m close | half the extreme's distance, 2R | the 15m within 60 minutes, at most 2 other coins | 442 | 56 | 42.5 | 33.3 | 0.201 | 0.026 | 11, 4 | 53.3 45.3 37.3 50.6 46.3 33.3 37.9 40.7 |
| 7 of 8 | 15m close | 60 percent of the sweep, 1.5R | the 15m within 60 minutes, at most 1 other coins | 365 | 46 | 49.3 | 40 | 0.164 | 0.019 | 9, 4 | 50 40 46.5 53.1 51.7 52.4 45.5 53.2 |
| 7 of 8 | 15m close | half the extreme's distance, 2R | the 15m within 75 minutes, at most 0 other coins | 376 | 48 | 41.5 | 33.3 | 0.163 | 0.047 | 9, 7 | 42.1 38.3 31.9 51.7 46.2 38.8 41.2 36.8 |
| 7 of 8 | 15m close | 75 percent of the sweep, 1.3R | the 15m within 60 minutes, at most 0 other coins | 239 | 30 | 52.3 | 43.5 | 0.151 | 0.028 | 4, 1 | 54.5 40 45.5 58.1 51.2 58.6 60 45 |
| 7 of 8 | 15m close | 75 percent of the sweep, 1.2R | the 15m within 60 minutes, at most 0 other coins | 239 | 30 | 54 | 45.5 | 0.135 | 0.034 | 4, 2 | 54.5 40 48.5 58.1 53.5 58.6 62.9 50 |
| 7 of 8 | 15m close | 50 percent of the sweep, 1.3R | the 15m within 60 minutes, at most 0 other coins | 240 | 31 | 52.5 | 43.5 | 0.127 | 0.018 | 3, 1 | 54.5 44 45.5 67.4 48.8 53.3 57.1 40 |
| 7 of 8 | 15m close | 75 percent of the sweep, 1.5R | the 15m within 60 minutes, at most 2 other coins | 441 | 56 | 46.9 | 40 | 0.125 | 0.02 | 8, 3 | 60 45.3 39 45.5 52.2 50 43.9 50 |
| 7 of 8 | 15m close | the extreme, 1R | the 15m within 60 minutes, at most 0 other coins | 238 | 30 | 57.6 | 50 | 0.121 | 0.064 | 3, 1 | 54.5 40 56.3 60.5 55.8 65.5 65.7 55 |
| 7 of 8 | 15m close | 100 percent of the sweep, 1R | the 15m within 60 minutes, at most 0 other coins | 238 | 30 | 57.6 | 50 | 0.121 | 0.064 | 3, 1 | 54.5 40 56.3 60.5 55.8 65.5 65.7 55 |
| 7 of 8 | 15m close | 75 percent of the sweep, 1.1R | the 15m within 60 minutes, at most 0 other coins | 239 | 30 | 55.6 | 47.6 | 0.118 | 0.048 | 4, 1 | 54.5 40 51.5 60.5 55.8 58.6 65.7 50 |
| 7 of 8 | 15m close | 60 percent of the sweep, 1.3R | the 15m within 60 minutes, at most 0 other coins | 240 | 31 | 51.7 | 43.5 | 0.112 | 0.014 | 4, 1 | 45.5 40 45.5 60.5 53.5 50 60 45 |
| 7 of 8 | 15m close | 75 percent of the sweep, 1.3R | the 15m within 60 minutes, at most 1 other coins | 364 | 46 | 50.5 | 43.5 | 0.112 | 0.016 | 5, 2 | 57.1 42.5 46.5 51.6 51.7 56.1 47.3 55.3 |
| 7 of 8 | 15m close | 75 percent of the sweep, 1.5R | the 15m within 75 minutes, at most 0 other coins | 374 | 48 | 46.8 | 40 | 0.112 | 0.044 | 7, 5 | 52.6 38.3 44.7 48.3 50.8 51.1 47.1 42.1 |
| 7 of 8 | 15m close | 60 percent of the sweep, 1.5R | the 15m within 75 minutes, at most 0 other coins | 376 | 48 | 47.3 | 40 | 0.111 | 0.009 | 6, 4 | 47.4 40.4 38.3 53.3 52.3 49 47.1 47.4 |
| 7 of 8 | 15m close | the extreme, near levelR | the 15m within 60 minutes, at most 0 other coins | 237 | 30 | 48.1 | 41.8 | 0.11 | 0.051 | 3, 2 | 54.5 24 48.4 48.8 46.5 62.1 54.3 45 |
| 7 of 8 | 15m close | 75 percent of the sweep, 1.3R | the 15m within 75 minutes, at most 0 other coins | 375 | 48 | 50.4 | 43.5 | 0.103 | 0.022 | 6, 4 | 52.6 40.4 48.9 53.3 52.3 56.3 49 50 |
| 7 of 8 | 15m close | half the extreme's distance, 1.5R | the 15m within 60 minutes, at most 1 other coins | 366 | 47 | 47.3 | 40 | 0.102 | 0.01 | 5, 3 | 50 40 43.2 56.3 48.3 42.9 45.5 48.9 |
| 7 of 8 | 15m close | 50 percent of the sweep, 1.5R | the 15m within 60 minutes, at most 1 other coins | 366 | 47 | 47.3 | 40 | 0.102 | 0.01 | 5, 3 | 50 40 43.2 56.3 48.3 42.9 45.5 48.9 |
| 7 of 8 | 15m close | 60 percent of the sweep, 1.3R | the 15m within 60 minutes, at most 1 other coins | 366 | 47 | 50.8 | 43.5 | 0.1 | 0.021 | 5, 3 | 50 40 47.7 56.3 53.3 52.4 47.3 55.3 |
| 7 of 8 | 15m close | half the extreme's distance, 1.5R | daily, 4H and 1H all with the trade | 417 | 53 | 45.8 | 40 | 0.1 | 0.091 | 6, 4 | 17.6 40.4 48 44.4 46.2 42.4 49.2 60.9 |

## The highest win rates (30 trades a year or more)

| Win rate | Years won | Entry | Stop, target | Filter | Trades | R a trade | Random entry |
|---|---|---|---|---|---|---|---|
| 57.6 | 7 of 8 | 15m close | the extreme, 1R | the 15m within 60 minutes, at most 0 other coins | 238 | 0.121 | 0.064 |
| 57.6 | 7 of 8 | 15m close | 100 percent of the sweep, 1R | the 15m within 60 minutes, at most 0 other coins | 238 | 0.121 | 0.064 |
| 57.5 | 5 of 8 | 15m close | half the extreme's distance, 1R | the 15m within 60 minutes, at most 0 other coins | 240 | 0.07 | -0.022 |
| 57.5 | 5 of 8 | 15m close | 50 percent of the sweep, 1R | the 15m within 60 minutes, at most 0 other coins | 240 | 0.07 | -0.022 |
| 57.5 | 6 of 8 | 15m close | 60 percent of the sweep, 1R | the 15m within 60 minutes, at most 0 other coins | 240 | 0.075 | -0.013 |
| 57.3 | 7 of 8 | 15m close | 75 percent of the sweep, 1R | the 15m within 60 minutes, at most 0 other coins | 239 | 0.096 | 0.033 |
| 57.1 | 5 of 8 | 15m close | 40 percent of the sweep, 1R | the 15m within 60 minutes, at most 0 other coins | 240 | 0.016 | -0.038 |
| 56.3 | 6 of 8 | 15m close | 40 percent of the sweep, 1.1R | the 15m within 60 minutes, at most 0 other coins | 240 | 0.054 | -0.004 |
| 55.8 | 5 of 8 | 15m close | 50 percent of the sweep, 1.1R | the 15m within 60 minutes, at most 0 other coins | 240 | 0.092 | -0.003 |
| 55.8 | 6 of 8 | 15m close | 60 percent of the sweep, 1.1R | the 15m within 60 minutes, at most 0 other coins | 240 | 0.097 | 0.003 |
| 55.7 | 6 of 8 | 15m close | 40 percent of the sweep, 1R | the 15m within 60 minutes, at most 1 other coins | 366 | 0.01 | -0.046 |
| 55.7 | 7 of 8 | 15m close | 60 percent of the sweep, 1R | the 15m within 60 minutes, at most 1 other coins | 366 | 0.047 | -0.019 |
| 55.6 | 7 of 8 | 15m close | 75 percent of the sweep, 1.1R | the 15m within 60 minutes, at most 0 other coins | 239 | 0.118 | 0.048 |
| 55.3 | 7 of 8 | 15m close | the extreme, 1R | the 15m within 75 minutes, at most 0 other coins | 374 | 0.079 | 0.062 |
| 55.3 | 7 of 8 | 15m close | 100 percent of the sweep, 1R | the 15m within 75 minutes, at most 0 other coins | 374 | 0.079 | 0.062 |
