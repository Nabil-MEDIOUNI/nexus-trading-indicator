# Idea 3, phase 2, round p2: every year a judge

Written by `node cockpit/research/ideas/idea-03/yearly.js p2` (2026-11-08T09:31 UTC) on the plays of rounds p2 on 2019 to 7 November 2026. 8012 events, 24 slices of 100 trades or more tried. A slice counts when it wins above its break even in 7 of the 8 years, keeps 30 trades a year and beats the random entry: **0 count**. R on the order's risk, a stop -1R. Accounts in real order: 1 percent risk, +10 percent passes, -6 percent fails.

## No slice counts. The closest (30 trades a year or more), by the years won

| Years won | Entry | Stop, target | Filter | Trades | A year | Win rate | Break even | R a trade | Random entry | Accounts passed, failed | Win rate by year 2019 to 2026 |
|---|---|---|---|---|---|---|---|---|---|---|---|
| 6 of 8 | 15m close | 1 ATR past the extreme, 2R | the 15m within 60 minutes, at most 1 other coin | 330 | 42 | 38.8 | 33.3 | 0.147 | 0.107 | 5, 1 | 42.9 30.8 43.6 31 41.5 45.7 35.2 47.4 |
| 6 of 8 | 15m close | 0.5 ATR past the extreme, 1.5R | the 15m within 60 minutes, at most 1 other coin | 360 | 46 | 45 | 40 | 0.113 | 0.079 | 5, 2 | 50 35 50 42.9 48.3 55.3 38.6 45.7 |
| 6 of 8 | 15m close | 0.5 ATR past the extreme, 2R | the 15m within 60 minutes, at most 1 other coin | 345 | 44 | 37.4 | 33.3 | 0.107 | 0.12 | 6, 5 | 46.2 28.2 45 32.3 38.6 44.4 34.5 39.5 |
| 6 of 8 | 15m close | 1 ATR past the extreme, 2R | the 15m within 60 minutes | 513 | 65 | 35.7 | 33.3 | 0.056 | 0.03 | 5, 1 | 42.1 29.8 36.9 31.8 37.7 38.3 34.1 40 |
| 6 of 8 | 15m close | 0.5 ATR past the extreme, 1.5R | the 15m within 60 minutes | 558 | 71 | 42.5 | 40 | 0.052 | 0.041 | 6, 1 | 52.6 35.6 43.7 41.5 48.3 48.5 34.1 43.2 |
| 6 of 8 | 15m close | 1 ATR past the extreme, storyR | the 15m within 60 minutes | 273 | 35 | 45.8 | 42.9 | 0.042 | 0.049 | 3, 1 | 55.6 45.5 45.9 34.7 41.7 42.9 51.1 62.1 |
| 5 of 8 | 15m close | 1 ATR past the extreme, 1.5R | the 15m within 60 minutes, at most 1 other coin | 352 | 45 | 44.6 | 40 | 0.099 | 0.055 | 5, 3 | 42.9 32.5 46.3 38.7 50 52.6 39.3 55.8 |
| 5 of 8 | 15m close | 1 ATR past the extreme, 1.5R | the 15m within 60 minutes | 546 | 70 | 42.7 | 40 | 0.055 | 0.028 | 8, 4 | 47.4 33.9 42 39.8 50.6 45.5 37.6 47.1 |
| 5 of 8 | 15m close | 0.5 ATR past the extreme, storyR | the 15m within 60 minutes | 302 | 38 | 45 | 41.9 | 0.05 | 0.068 | 4, 1 | 62.5 48.5 47.6 38.2 42.2 41.7 44.9 52.9 |
| 4 of 8 | 15m close | 0.5 ATR past the extreme, 2R | the 15m within 60 minutes | 536 | 68 | 35.3 | 33.3 | 0.046 | 0.037 | 6, 2 | 44.4 29.3 39.7 33.7 40.2 37.1 31.4 32.9 |
| 4 of 8 | 5m line armed at the 15m close | 0.5 ATR past the extreme, storyR | the 15m within 60 minutes | 251 | 32 | 37.8 | 40.3 | -0.11 | -0.083 | 2, 5 | 37.5 50 43.9 24.3 37.8 45.2 34.1 34.6 |
| 3 of 8 | 5m line armed at the 15m close | 0.5 ATR past the extreme, 2R | the 15m within 60 minutes | 272 | 35 | 32.4 | 33.3 | -0.05 | -0.094 | 3, 4 | 33.3 38.5 38.1 21.1 28 45.5 31.1 27.6 |
| 3 of 8 | 5m line armed at the 15m close | 1 ATR past the extreme, 2R | the 15m within 60 minutes | 268 | 34 | 32.1 | 33.3 | -0.055 | -0.041 | 3, 5 | 33.3 37 33.3 15.4 29.2 48.5 34.9 29.6 |
| 3 of 8 | 5m line armed at the 15m close | 1 ATR past the extreme, storyR | the 15m within 60 minutes | 241 | 31 | 39.4 | 41.5 | -0.077 | -0.021 | 2, 4 | 42.9 50 42.5 22.2 39 48.4 39.5 38.5 |
| 3 of 8 | 5m line armed at the 15m close | 0.5 ATR past the extreme, 1.5R | the 15m within 60 minutes | 276 | 35 | 36.6 | 40 | -0.106 | -0.066 | 2, 5 | 33.3 42.3 42.2 25.6 36 48.5 35.6 27.6 |
| 1 of 8 | 5m line armed at the 15m close | 1 ATR past the extreme, 1.5R | the 15m within 60 minutes | 273 | 35 | 37.4 | 40 | -0.083 | -0.086 | 2, 5 | 33.3 37 38.1 23.1 40 48.5 38.6 37.9 |

## The highest win rates (30 trades a year or more)

| Win rate | Years won | Entry | Stop, target | Filter | Trades | R a trade | Random entry |
|---|---|---|---|---|---|---|---|
| 45.8 | 6 of 8 | 15m close | 1 ATR past the extreme, storyR | the 15m within 60 minutes | 273 | 0.042 | 0.049 |
| 45 | 5 of 8 | 15m close | 0.5 ATR past the extreme, storyR | the 15m within 60 minutes | 302 | 0.05 | 0.068 |
| 45 | 6 of 8 | 15m close | 0.5 ATR past the extreme, 1.5R | the 15m within 60 minutes, at most 1 other coin | 360 | 0.113 | 0.079 |
| 44.6 | 5 of 8 | 15m close | 1 ATR past the extreme, 1.5R | the 15m within 60 minutes, at most 1 other coin | 352 | 0.099 | 0.055 |
| 42.7 | 5 of 8 | 15m close | 1 ATR past the extreme, 1.5R | the 15m within 60 minutes | 546 | 0.055 | 0.028 |
| 42.5 | 6 of 8 | 15m close | 0.5 ATR past the extreme, 1.5R | the 15m within 60 minutes | 558 | 0.052 | 0.041 |
| 39.4 | 3 of 8 | 5m line armed at the 15m close | 1 ATR past the extreme, storyR | the 15m within 60 minutes | 241 | -0.077 | -0.021 |
| 38.8 | 6 of 8 | 15m close | 1 ATR past the extreme, 2R | the 15m within 60 minutes, at most 1 other coin | 330 | 0.147 | 0.107 |
| 37.8 | 4 of 8 | 5m line armed at the 15m close | 0.5 ATR past the extreme, storyR | the 15m within 60 minutes | 251 | -0.11 | -0.083 |
| 37.4 | 6 of 8 | 15m close | 0.5 ATR past the extreme, 2R | the 15m within 60 minutes, at most 1 other coin | 345 | 0.107 | 0.12 |
| 37.4 | 1 of 8 | 5m line armed at the 15m close | 1 ATR past the extreme, 1.5R | the 15m within 60 minutes | 273 | -0.083 | -0.086 |
| 36.6 | 3 of 8 | 5m line armed at the 15m close | 0.5 ATR past the extreme, 1.5R | the 15m within 60 minutes | 276 | -0.106 | -0.066 |
| 35.7 | 6 of 8 | 15m close | 1 ATR past the extreme, 2R | the 15m within 60 minutes | 513 | 0.056 | 0.03 |
| 35.3 | 4 of 8 | 15m close | 0.5 ATR past the extreme, 2R | the 15m within 60 minutes | 536 | 0.046 | 0.037 |
| 32.4 | 3 of 8 | 5m line armed at the 15m close | 0.5 ATR past the extreme, 2R | the 15m within 60 minutes | 272 | -0.05 | -0.094 |
