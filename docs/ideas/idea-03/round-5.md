# Idea 3, phase 2, round 5: every year a judge

Written by `node cockpit/research/ideas/idea-03/yearly.js r5` (2026-11-08T08:42 UTC) on the plays of rounds r5 on 2019 to 7 November 2026. 8012 events, 126 slices of 100 trades or more tried. A slice counts when it wins above its break even in 7 of the 8 years, keeps 30 trades a year and beats the random entry: **13 count**. R on the order's risk, a stop -1R. Accounts in real order: 1 percent risk, +10 percent passes, -6 percent fails.

## The slices that count

| Years won | Entry | Stop, target | Filter | Trades | A year | Win rate | Break even | R a trade | Random entry | Accounts passed, failed | Win rate by year 2019 to 2026 |
|---|---|---|---|---|---|---|---|---|---|---|---|
| 7 of 8 | 15m close | 60 percent of the sweep, 2.5R | ... and at most 1 other coin | 371 | 47 | 37.7 | 28.6 | 0.246 | 0.089 | 11, 6 | 46.7 24.4 34.9 40 44.3 42.9 31.6 40.4 |
| 7 of 8 | 15m close | 50 percent of the sweep, 2R | ... and at most 1 other coin | 372 | 47 | 43.3 | 33.3 | 0.217 | 0.035 | 11, 6 | 46.7 39 38.6 50.8 45.9 38.1 42.1 42.6 |
| 7 of 8 | 15m close | 50 percent of the sweep, 2.5R | ... and at most 1 other coin | 372 | 47 | 37.1 | 28.6 | 0.211 | 0.05 | 12, 8 | 46.7 26.8 31.8 43.1 42.6 35.7 35.1 36.2 |
| 7 of 8 | 15m close | 60 percent of the sweep, to the entry at +0.8R, 2.5R | ... and the RSI and at most 1 other coin | 245 | 31 | 27.3 | 28.6 | 0.207 | 0.134 | 8, 6 | 36.4 12.1 20.6 26.2 33.3 41.7 35.3 21.4 |
| 7 of 8 | 15m close | 50 percent of the sweep, 2.5R | the 15m within 60 minutes | 582 | 74 | 36.3 | 28.6 | 0.192 | 0.063 | 16, 6 | 42.9 33.8 30.1 38.8 45.6 31.4 31.1 38.7 |
| 7 of 8 | 15m close | 60 percent of the sweep, 2R | ... and at most 1 other coin | 372 | 47 | 41.9 | 33.3 | 0.185 | 0.053 | 9, 5 | 46.7 29.3 38.6 43.1 47.5 47.6 38.6 44.7 |
| 7 of 8 | 15m close | 50 percent of the sweep, 2R | the 15m within 60 minutes | 582 | 74 | 41.9 | 33.3 | 0.185 | 0.054 | 15, 5 | 42.9 43.1 38.4 46.9 47.8 35.7 36.7 42.7 |
| 7 of 8 | 15m close | 50 percent of the sweep, to the entry at +1R, 2.5R | ... and the RSI and at most 1 other coin | 245 | 31 | 27.8 | 28.6 | 0.174 | 0.084 | 7, 5 | 36.4 12.1 23.5 26.2 35.9 41.7 32.4 21.4 |
| 7 of 8 | 15m close | 60 percent of the sweep, 2R | the 15m within 60 minutes | 582 | 74 | 40.5 | 33.3 | 0.154 | 0.048 | 16, 6 | 42.9 38.5 34.2 39.8 48.9 41.4 35.6 44 |
| 7 of 8 | 15m close | 60 percent of the sweep, to the entry at +1R, 2.5R | ... and at most 1 other coin | 373 | 48 | 27.1 | 28.6 | 0.151 | 0.076 | 10, 8 | 40 14.6 22.2 24.6 36.1 31 29.8 23.4 |
| 7 of 8 | 15m close | 50 percent of the sweep, to the entry at +1R, 2R | ... and at most 1 other coin | 373 | 48 | 33.2 | 33.3 | 0.124 | 0.021 | 8, 5 | 40 29.3 31.1 32.3 37.7 33.3 36.8 27.7 |
| 7 of 8 | 15m close | 60 percent of the sweep, to the entry at +1R, 2R | ... and at most 1 other coin | 373 | 48 | 31.4 | 33.3 | 0.105 | 0.04 | 7, 5 | 40 22 28.9 24.6 41 35.7 35.1 27.7 |
| 7 of 8 | 15m close | 60 percent of the sweep, to the entry at +0.8R, 2R | ... and at most 1 other coin | 373 | 48 | 29.2 | 33.3 | 0.093 | 0.044 | 6, 4 | 40 22 26.7 23.1 34.4 35.7 33.3 25.5 |

## The highest win rates (30 trades a year or more)

| Win rate | Years won | Entry | Stop, target | Filter | Trades | R a trade | Random entry |
|---|---|---|---|---|---|---|---|
| 50.6 | 6 of 8 | 15m close | 50 percent of the sweep, 1.5R | ... and the RSI and at most 1 other coin | 245 | 0.178 | 0.017 |
| 50 | 6 of 8 | 15m close | 60 percent of the sweep, 1.5R | ... and the RSI and at most 1 other coin | 244 | 0.172 | 0.035 |
| 49.5 | 6 of 8 | 15m close | 60 percent of the sweep, 1.5R | ... and at most 1 other coin | 372 | 0.168 | 0.021 |
| 48.3 | 6 of 8 | 15m close | 60 percent of the sweep, 1.5R | ... and the 15m RSI under 60 on the push's side | 362 | 0.145 | 0.019 |
| 48.2 | 6 of 8 | 15m close | 50 percent of the sweep, 1.5R | ... and the 15m RSI under 60 on the push's side | 363 | 0.131 | 0.006 |
| 47.5 | 6 of 8 | 15m close | 50 percent of the sweep, 1.5R | ... and at most 1 other coin | 373 | 0.106 | 0.012 |
| 47.1 | 6 of 8 | 15m close | 60 percent of the sweep, 1.5R | the 15m within 60 minutes | 582 | 0.118 | 0.014 |
| 45.8 | 3 of 8 | 15m close | 50 percent of the sweep, 1.5R | the 15m within 60 minutes | 583 | 0.074 | 0.01 |
| 44.7 | 6 of 8 | 15m close | 50 percent of the sweep, 2R | ... and the RSI and at most 1 other coin | 244 | 0.251 | 0.031 |
| 43.6 | 6 of 8 | 15m close | 50 percent of the sweep, 2R | ... and the 15m RSI under 60 on the push's side | 362 | 0.234 | 0.039 |
| 43.3 | 7 of 8 | 15m close | 50 percent of the sweep, 2R | ... and at most 1 other coin | 372 | 0.217 | 0.035 |
| 43.3 | 6 of 8 | 15m close | 60 percent of the sweep, to the entry at +1R, 1.5R | ... and the RSI and at most 1 other coin | 245 | 0.155 | 0.043 |
| 43.1 | 6 of 8 | 15m close | 60 percent of the sweep, 2R | ... and the 15m RSI under 60 on the push's side | 362 | 0.225 | 0.063 |
| 43 | 6 of 8 | 15m close | 60 percent of the sweep, 2R | ... and the RSI and at most 1 other coin | 244 | 0.207 | 0.062 |
| 43 | 6 of 8 | 15m close | 60 percent of the sweep, to the entry at +1R, 1.5R | ... and the 15m RSI under 60 on the push's side | 363 | 0.148 | 0.027 |
