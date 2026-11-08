# Idea 1, phase 2, round p3: every year a judge

Written by `node cockpit/research/ideas/idea-01/yearly.js p3` (2026-11-08T09:33 UTC) on the plays of rounds p3 on 2019 to 7 November 2026. 8012 events, 24 slices of 100 trades or more tried. A slice counts when it wins above its break even in 7 of the 8 years, keeps 30 trades a year and beats the random entry: **5 count**. R on the order's risk, a stop -1R. Accounts in real order: 1 percent risk, +10 percent passes, -6 percent fails.

## The slices that count

| Years won | Entry | Stop, target | Filter | Trades | A year | Win rate | Break even | R a trade | Random entry | Accounts passed, failed | Win rate by year 2019 to 2026 |
|---|---|---|---|---|---|---|---|---|---|---|---|
| 8 of 8 | the first 5m close beyond, a market | 1 ATR past the far side, 2R | a fake move first | 694 | 88 | 43.2 | 33.3 | 0.279 | 0.142 | 23, 3 | 72 52.2 37.1 34.2 41.8 50 41.9 40.4 |
| 8 of 8 | the first 5m close beyond, a market | 0.5 ATR past the far side, 2R | a fake move first | 498 | 63 | 43.4 | 33.3 | 0.276 | 0.132 | 19, 4 | 61.9 52 33.7 45.6 35.4 46.4 50 40.9 |
| 8 of 8 | the first 5m close beyond, a market | 0.5 ATR past the far side, 1.5R | a fake move first | 499 | 64 | 49.9 | 40 | 0.226 | 0.083 | 13, 1 | 61.9 56 45.9 50.9 42.4 50.7 55.6 47 |
| 7 of 8 | the first 5m close beyond, a market | 1 ATR past the far side, 1.5R | a fake move first | 694 | 88 | 49.1 | 40 | 0.211 | 0.114 | 19, 3 | 72 59.7 39.4 43.4 45.9 53.9 50.5 50.6 |
| 7 of 8 | the first 5m close beyond, a market | 0.5 ATR past the far side, 2R | every event | 4313 | 549 | 38 | 33.3 | 0.1 | -0.007 | 80, 29 | 40.8 40 36 34.6 34.4 41.2 41.2 38.3 |

## The highest win rates (30 trades a year or more)

| Win rate | Years won | Entry | Stop, target | Filter | Trades | R a trade | Random entry |
|---|---|---|---|---|---|---|---|
| 49.9 | 8 of 8 | the first 5m close beyond, a market | 0.5 ATR past the far side, 1.5R | a fake move first | 499 | 0.226 | 0.083 |
| 49.4 | 6 of 8 | the first 5m close beyond, a market | 0.5 ATR past the far side, storyR | a fake move first | 350 | 0.19 | 0.121 |
| 49.1 | 7 of 8 | the first 5m close beyond, a market | 1 ATR past the far side, 1.5R | a fake move first | 694 | 0.211 | 0.114 |
| 48 | 5 of 8 | the first 5m close beyond, a market | 1 ATR past the far side, storyR | a fake move first | 344 | 0.143 | 0.12 |
| 44.7 | 6 of 8 | the first 5m close beyond, a market | 0.5 ATR past the far side, 1.5R | every event | 4321 | 0.08 | -0.01 |
| 43.7 | 6 of 8 | the first 5m close beyond, a market | 1 ATR past the far side, 1.5R | every event | 6210 | 0.058 | -0.012 |
| 43.4 | 8 of 8 | the first 5m close beyond, a market | 0.5 ATR past the far side, 2R | a fake move first | 498 | 0.276 | 0.132 |
| 43.3 | 5 of 8 | the first 5m close beyond, a market | 0.5 ATR past the far side, storyR | every event | 2863 | 0.05 | -0.016 |
| 43.2 | 8 of 8 | the first 5m close beyond, a market | 1 ATR past the far side, 2R | a fake move first | 694 | 0.279 | 0.142 |
| 43.1 | 4 of 8 | the first 5m close beyond, a market | 1 ATR past the far side, storyR | every event | 2936 | 0.001 | -0.032 |
| 42.9 | 5 of 8 | back to the Asia level after the first close | 1 ATR past the far side, 1.5R | a fake move first | 429 | 0.033 | -0.005 |
| 42.4 | 5 of 8 | back to the Asia level after the first close | 1 ATR past the far side, storyR | a fake move first | 238 | 0.058 | -0.066 |
| 38 | 7 of 8 | the first 5m close beyond, a market | 0.5 ATR past the far side, 2R | every event | 4313 | 0.1 | -0.007 |
| 37 | 1 of 8 | back to the Asia level after the first close | 1 ATR past the far side, storyR | every event | 2200 | -0.104 | -0.093 |
| 36.8 | 6 of 8 | the first 5m close beyond, a market | 1 ATR past the far side, 2R | every event | 6189 | 0.067 | 0.006 |
