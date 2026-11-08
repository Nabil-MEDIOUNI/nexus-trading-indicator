# Idea 1, phase 2, round 5: every year a judge

Written by `node cockpit/research/ideas/idea-01/yearly.js r5` (2026-11-08T08:15 UTC) on the plays of rounds r5 on 2019 to 7 November 2026. 8012 events, 126 slices of 100 trades or more tried. A slice counts when it wins above its break even in 7 of the 8 years, keeps 30 trades a year and beats the random entry: **57 count**. R on the order's risk, a stop -1R. Accounts in real order: 1 percent risk, +10 percent passes, -6 percent fails.

## The slices that count

| Years won | Entry | Stop, target | Filter | Trades | A year | Win rate | Break even | R a trade | Random entry | Accounts passed, failed | Win rate by year 2019 to 2026 |
|---|---|---|---|---|---|---|---|---|---|---|---|
| 8 of 8 | 15m close | 50 percent of the sweep, 2R | ... and the RSI and at most 1 other coin | 244 | 31 | 44.7 | 33.3 | 0.34 | 0.095 | 9, 2 | 36.4 36.4 42.4 47.6 51.3 45.8 47.1 42.9 |
| 8 of 8 | 15m close | 50 percent of the sweep, 2R | ... and at most 1 other coin | 372 | 47 | 43.3 | 33.3 | 0.298 | 0.091 | 11, 1 | 46.7 39 38.6 50.8 45.9 38.1 42.1 42.6 |
| 8 of 8 | 15m close | 50 percent of the sweep, 2.5R | the 15m within 60 minutes | 582 | 74 | 36.3 | 28.6 | 0.269 | 0.118 | 19, 4 | 42.9 33.8 30.1 38.8 45.6 31.4 31.1 38.7 |
| 8 of 8 | 15m close | 50 percent of the sweep, 2R | the 15m within 60 minutes | 582 | 74 | 41.9 | 33.3 | 0.258 | 0.107 | 18, 3 | 42.9 43.1 38.4 46.9 47.8 35.7 36.7 42.7 |
| 8 of 8 | 15m close | 50 percent of the sweep, to the entry at +1R, 2R | ... and at most 1 other coin | 373 | 48 | 33.2 | 33.3 | 0.223 | 0.086 | 8, 1 | 40 29.3 31.1 32.3 37.7 33.3 36.8 27.7 |
| 8 of 8 | 15m close | 60 percent of the sweep, 2R | the 15m within 60 minutes | 582 | 74 | 40.5 | 33.3 | 0.216 | 0.099 | 17, 2 | 42.9 38.5 34.2 39.8 48.9 41.4 35.6 44 |
| 8 of 8 | 15m close | 60 percent of the sweep, 1.5R | the 15m within 60 minutes | 582 | 74 | 47.1 | 40 | 0.177 | 0.061 | 13, 1 | 42.9 44.6 42.5 50 52.2 47.1 43.3 49.3 |
| 8 of 8 | 15m close | 50 percent of the sweep, to the entry at +1R, 2R | the 15m within 60 minutes | 583 | 74 | 31.6 | 33.3 | 0.173 | 0.095 | 13, 2 | 38.1 35.4 27 32.7 35.6 30 30 28 |
| 8 of 8 | 15m close | 60 percent of the sweep, to the entry at +1R, 1.5R | the 15m within 60 minutes | 583 | 74 | 40.5 | 40 | 0.151 | 0.06 | 13, 4 | 38.1 38.5 36.5 39.8 47.8 41.4 40 38.7 |
| 8 of 8 | 15m close | 60 percent of the sweep, to the entry at +1R, 2R | the 15m within 60 minutes | 583 | 74 | 30.4 | 33.3 | 0.151 | 0.085 | 13, 4 | 38.1 29.2 25.7 24.5 40 32.9 27.8 30.7 |
| 8 of 8 | 15m close | 50 percent of the sweep, 1.5R | the 15m within 60 minutes | 583 | 74 | 45.8 | 40 | 0.145 | 0.058 | 13, 4 | 42.9 43.1 40.5 53.1 52.2 41.4 41.1 46.7 |
| 7 of 8 | 15m close | 60 percent of the sweep, 2.5R | ... and the RSI and at most 1 other coin | 243 | 31 | 38.7 | 28.6 | 0.354 | 0.13 | 11, 5 | 36.4 21.2 40.6 38.1 48.7 45.8 38.2 39.3 |
| 7 of 8 | 15m close | 50 percent of the sweep, 2.5R | ... and the RSI and at most 1 other coin | 244 | 31 | 38.5 | 28.6 | 0.348 | 0.114 | 12, 7 | 36.4 21.2 36.4 42.9 48.7 45.8 38.2 35.7 |
| 7 of 8 | 15m close | 50 percent of the sweep, 2.5R | ... and the 15m RSI under 60 on the push's side | 362 | 46 | 38.4 | 28.6 | 0.344 | 0.134 | 16, 5 | 28.6 29.2 35.3 41.8 49.1 39.5 33.3 41.9 |
| 7 of 8 | 15m close | 60 percent of the sweep, to the entry at +1R, 2.5R | ... and the RSI and at most 1 other coin | 245 | 31 | 29.4 | 28.6 | 0.327 | 0.182 | 9, 3 | 36.4 12.1 23.5 28.6 38.5 41.7 35.3 25 |
| 7 of 8 | 15m close | 60 percent of the sweep, 2.5R | ... and at most 1 other coin | 371 | 47 | 37.7 | 28.6 | 0.321 | 0.152 | 12, 3 | 46.7 24.4 34.9 40 44.3 42.9 31.6 40.4 |
| 7 of 8 | 15m close | 60 percent of the sweep, to the entry at +0.8R, 2.5R | ... and the RSI and at most 1 other coin | 245 | 31 | 27.3 | 28.6 | 0.312 | 0.205 | 9, 3 | 36.4 12.1 20.6 26.2 33.3 41.7 35.3 21.4 |
| 7 of 8 | 15m close | 50 percent of the sweep, 2R | ... and the 15m RSI under 60 on the push's side | 362 | 46 | 43.6 | 33.3 | 0.309 | 0.103 | 15, 4 | 28.6 39.6 43.1 47.3 50.9 39.5 41.2 46.5 |
| 7 of 8 | 15m close | 50 percent of the sweep, 2.5R | ... and at most 1 other coin | 372 | 47 | 37.1 | 28.6 | 0.298 | 0.108 | 11, 3 | 46.7 26.8 31.8 43.1 42.6 35.7 35.1 36.2 |
| 7 of 8 | 15m close | 60 percent of the sweep, 2R | ... and the RSI and at most 1 other coin | 244 | 31 | 43 | 33.3 | 0.291 | 0.122 | 8, 2 | 36.4 24.2 45.5 42.9 51.3 50 44.1 46.4 |
| 7 of 8 | 15m close | 50 percent of the sweep, to the entry at +1R, 2R | ... and the RSI and at most 1 other coin | 245 | 31 | 34.7 | 33.3 | 0.29 | 0.114 | 7, 0 | 36.4 27.3 32.4 31 41 41.7 41.2 28.6 |
| 7 of 8 | 15m close | 50 percent of the sweep, to the entry at +1R, 2.5R | ... and the RSI and at most 1 other coin | 245 | 31 | 27.8 | 28.6 | 0.29 | 0.161 | 9, 3 | 36.4 12.1 23.5 26.2 35.9 41.7 32.4 21.4 |
| 7 of 8 | 15m close | 60 percent of the sweep, to the entry at +1R, 2.5R | ... and the 15m RSI under 60 on the push's side | 363 | 46 | 28.4 | 28.6 | 0.282 | 0.163 | 13, 4 | 28.6 14.6 21.2 30.9 36.8 34.9 29.4 30.2 |
| 7 of 8 | 15m close | 60 percent of the sweep, to the entry at +1R, 2R | ... and the RSI and at most 1 other coin | 245 | 31 | 33.9 | 33.3 | 0.269 | 0.152 | 7, 2 | 36.4 18.2 32.4 28.6 43.6 45.8 38.2 32.1 |
| 7 of 8 | 15m close | 50 percent of the sweep, to the entry at +1R, 2.5R | ... and the 15m RSI under 60 on the push's side | 363 | 46 | 27.8 | 28.6 | 0.269 | 0.163 | 12, 3 | 28.6 18.8 23.1 29.1 35.1 34.9 27.5 25.6 |
| 7 of 8 | 15m close | 60 percent of the sweep, to the entry at +0.8R, 2R | ... and the RSI and at most 1 other coin | 245 | 31 | 31.8 | 33.3 | 0.265 | 0.172 | 7, 1 | 36.4 18.2 29.4 26.2 38.5 45.8 38.2 28.6 |
| 7 of 8 | 15m close | 60 percent of the sweep, to the entry at +0.8R, 2.5R | ... and the 15m RSI under 60 on the push's side | 363 | 46 | 25.9 | 28.6 | 0.264 | 0.173 | 11, 3 | 28.6 14.6 17.3 29.1 31.6 32.6 29.4 25.6 |
| 7 of 8 | 15m close | 60 percent of the sweep, 2R | ... and at most 1 other coin | 372 | 47 | 41.9 | 33.3 | 0.258 | 0.115 | 10, 2 | 46.7 29.3 38.6 43.1 47.5 47.6 38.6 44.7 |
| 7 of 8 | 15m close | 50 percent of the sweep, to the entry at +1R, 2R | ... and the 15m RSI under 60 on the push's side | 363 | 46 | 33.9 | 33.3 | 0.251 | 0.122 | 10, 0 | 28.6 33.3 30.8 34.5 38.6 34.9 35.3 30.2 |
| 7 of 8 | 15m close | 50 percent of the sweep, to the entry at +0.8R, 2.5R | ... and the 15m RSI under 60 on the push's side | 363 | 46 | 25.1 | 28.6 | 0.247 | 0.167 | 11, 3 | 28.6 18.8 17.3 23.6 29.8 32.6 27.5 25.6 |
| 7 of 8 | 15m close | 60 percent of the sweep, 2.5R | the 15m within 60 minutes | 579 | 74 | 35.6 | 28.6 | 0.245 | 0.123 | 22, 10 | 40 27.7 30.6 36.7 43.8 35.7 30 41.3 |
| 7 of 8 | 15m close | 60 percent of the sweep, to the entry at +0.8R, 2R | ... and the 15m RSI under 60 on the push's side | 363 | 46 | 31.4 | 33.3 | 0.245 | 0.142 | 9, 0 | 28.6 25 26.9 29.1 36.8 41.9 31.4 30.2 |
| 7 of 8 | 15m close | 50 percent of the sweep, to the entry at +0.8R, 2R | ... and the RSI and at most 1 other coin | 245 | 31 | 30.2 | 33.3 | 0.241 | 0.103 | 6, 0 | 36.4 24.2 23.5 23.8 38.5 37.5 38.2 25 |
| 7 of 8 | 15m close | 50 percent of the sweep, to the entry at +1R, 1.5R | ... and the RSI and at most 1 other coin | 245 | 31 | 42.9 | 40 | 0.239 | 0.062 | 6, 0 | 36.4 27.3 38.2 45.2 46.2 54.2 47.1 46.4 |
| 7 of 8 | 15m close | 60 percent of the sweep, to the entry at +1R, 2.5R | ... and at most 1 other coin | 373 | 48 | 27.1 | 28.6 | 0.237 | 0.145 | 9, 2 | 40 14.6 22.2 24.6 36.1 31 29.8 23.4 |
| 7 of 8 | 15m close | 60 percent of the sweep, 1.5R | ... and at most 1 other coin | 372 | 47 | 49.5 | 40 | 0.237 | 0.078 | 9, 0 | 46.7 39 45.5 53.8 52.5 52.4 47.4 53.2 |
| 7 of 8 | 15m close | 60 percent of the sweep, to the entry at +0.8R, 1.5R | ... and the RSI and at most 1 other coin | 245 | 31 | 40 | 40 | 0.229 | 0.112 | 6, 0 | 36.4 27.3 38.2 38.1 46.2 54.2 44.1 35.7 |
| 7 of 8 | 15m close | 50 percent of the sweep, to the entry at +0.8R, 2R | ... and the 15m RSI under 60 on the push's side | 363 | 46 | 30.3 | 33.3 | 0.226 | 0.122 | 9, 2 | 28.6 31.3 25 29.1 33.3 32.6 33.3 27.9 |
| 7 of 8 | 15m close | 60 percent of the sweep, to the entry at +0.8R, 2.5R | ... and at most 1 other coin | 373 | 48 | 24.9 | 28.6 | 0.224 | 0.154 | 11, 5 | 40 14.6 20 23.1 29.5 31 28.1 21.3 |
| 7 of 8 | 15m close | 60 percent of the sweep, to the entry at +1R, 1.5R | ... and the 15m RSI under 60 on the push's side | 363 | 46 | 43 | 40 | 0.218 | 0.079 | 10, 2 | 28.6 37.5 40.4 43.6 49.1 48.8 43.1 41.9 |

## The highest win rates (30 trades a year or more)

| Win rate | Years won | Entry | Stop, target | Filter | Trades | R a trade | Random entry |
|---|---|---|---|---|---|---|---|
| 50.6 | 6 of 8 | 15m close | 50 percent of the sweep, 1.5R | ... and the RSI and at most 1 other coin | 245 | 0.265 | 0.075 |
| 50 | 6 of 8 | 15m close | 60 percent of the sweep, 1.5R | ... and the RSI and at most 1 other coin | 244 | 0.25 | 0.09 |
| 49.5 | 7 of 8 | 15m close | 60 percent of the sweep, 1.5R | ... and at most 1 other coin | 372 | 0.237 | 0.078 |
| 48.3 | 7 of 8 | 15m close | 60 percent of the sweep, 1.5R | ... and the 15m RSI under 60 on the push's side | 362 | 0.209 | 0.069 |
| 48.2 | 6 of 8 | 15m close | 50 percent of the sweep, 1.5R | ... and the 15m RSI under 60 on the push's side | 363 | 0.205 | 0.065 |
| 47.5 | 7 of 8 | 15m close | 50 percent of the sweep, 1.5R | ... and at most 1 other coin | 373 | 0.186 | 0.061 |
| 47.1 | 8 of 8 | 15m close | 60 percent of the sweep, 1.5R | the 15m within 60 minutes | 582 | 0.177 | 0.061 |
| 45.8 | 8 of 8 | 15m close | 50 percent of the sweep, 1.5R | the 15m within 60 minutes | 583 | 0.145 | 0.058 |
| 44.7 | 8 of 8 | 15m close | 50 percent of the sweep, 2R | ... and the RSI and at most 1 other coin | 244 | 0.34 | 0.095 |
| 43.6 | 7 of 8 | 15m close | 50 percent of the sweep, 2R | ... and the 15m RSI under 60 on the push's side | 362 | 0.309 | 0.103 |
| 43.3 | 8 of 8 | 15m close | 50 percent of the sweep, 2R | ... and at most 1 other coin | 372 | 0.298 | 0.091 |
| 43.3 | 6 of 8 | 15m close | 60 percent of the sweep, to the entry at +1R, 1.5R | ... and the RSI and at most 1 other coin | 245 | 0.241 | 0.099 |
| 43.1 | 6 of 8 | 15m close | 60 percent of the sweep, 2R | ... and the 15m RSI under 60 on the push's side | 362 | 0.293 | 0.117 |
| 43 | 7 of 8 | 15m close | 60 percent of the sweep, 2R | ... and the RSI and at most 1 other coin | 244 | 0.291 | 0.122 |
| 43 | 7 of 8 | 15m close | 60 percent of the sweep, to the entry at +1R, 1.5R | ... and the 15m RSI under 60 on the push's side | 363 | 0.218 | 0.079 |
