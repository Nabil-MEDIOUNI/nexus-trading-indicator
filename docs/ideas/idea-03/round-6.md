# Idea 3, phase 2, round 6, continuation: every year a judge

Written by `node cockpit/research/ideas/idea-03/yearly.js c1` (2026-11-08T08:48 UTC) on the plays of rounds c1 on 2019 to 7 November 2026. 8012 events, 980 slices of 100 trades or more tried. A slice counts when it wins above its break even in 7 of the 8 years, keeps 30 trades a year and beats the random entry: **6 count**. R on the order's risk, a stop -1R. Accounts in real order: 1 percent risk, +10 percent passes, -6 percent fails.

## The slices that count

| Years won | Entry | Stop, target | Filter | Trades | A year | Win rate | Break even | R a trade | Random entry | Accounts passed, failed | Win rate by year 2019 to 2026 |
|---|---|---|---|---|---|---|---|---|---|---|---|
| 7 of 8 | the first 5m break with the push, a market | 100 percent of the far side, 2R | London opened in the third of the box far from the level | 345 | 44 | 40.9 | 33.3 | 0.18 | 0.129 | 9, 5 | 45.5 24.2 35.7 50 37.2 37.9 44 50 |
| 7 of 8 | the first 5m close beyond, a market | 125 percent of the far side, 2R | a fake move first | 694 | 88 | 43.8 | 33.3 | 0.171 | -0.048 | 18, 7 | 56 50.7 40.9 40.8 35.7 44.1 50.5 42.7 |
| 7 of 8 | the first 5m break with the push, a market | 125 percent of the far side, near levelR | London opened in the third of the box far from the level | 345 | 44 | 47.8 | 40.8 | 0.105 | 0.107 | 5, 2 | 63.6 33.3 42.9 56.5 44.2 47 48 53.7 |
| 7 of 8 | the first 5m close beyond, a market | 125 percent of the far side, 1.5R | a fake move first | 694 | 88 | 49.7 | 40 | 0.102 | -0.091 | 12, 6 | 60 59.7 48.5 44.7 41.8 49 54.3 49.4 |
| 7 of 8 | the first 5m close beyond, a market | 125 percent of the far side, near levelR | a fake move first | 695 | 89 | 50.6 | 40.8 | 0.096 | -0.084 | 13, 6 | 60 61.2 49.2 47.4 43.4 50 55.2 48.3 |
| 7 of 8 | the first 5m close beyond, a market | 125 percent of the far side, 1.2R | a fake move first | 695 | 89 | 54.5 | 45.5 | 0.068 | -0.14 | 12, 8 | 60 64.2 50 53.9 49.5 51 59 57.3 |

## The highest win rates (30 trades a year or more)

| Win rate | Years won | Entry | Stop, target | Filter | Trades | R a trade | Random entry |
|---|---|---|---|---|---|---|---|
| 58 | 6 of 8 | the first 5m close beyond, a market | 125 percent of the far side, 1R | a fake move first | 695 | 0.032 | -0.16 |
| 57.2 | 3 of 8 | the first 5m close beyond, a market | 100 percent of the far side, 1R | the touch volume 1 to 2 times the hour before | 650 | -0.118 | -0.218 |
| 56.2 | 3 of 8 | the first 5m close beyond, a market | 125 percent of the far side, 1R | the touch volume 1 to 2 times the hour before | 650 | -0.092 | -0.146 |
| 56 | 2 of 8 | the first 5m close beyond, a market | 75 percent of the far side, 1R | the touch volume 1 to 2 times the hour before | 650 | -0.248 | -0.279 |
| 55.8 | 2 of 8 | the first 5m close beyond, a market | 100 percent of the far side, 1R | a fake move first | 695 | -0.049 | -0.229 |
| 55.8 | 1 of 8 | the first 5m close beyond, a market | 75 percent of the far side, 1R | daily, 4H and 1H with the push | 1280 | -0.116 | -0.622 |
| 55.5 | 2 of 8 | the first 5m break with the push, a market | 125 percent of the far side, 1R | the crowd and the moment within 30 minutes | 652 | -0.015 | -0.106 |
| 55.4 | 3 of 8 | the first 5m close beyond, a market | 125 percent of the far side, 1R | the touch after 120 minutes | 1220 | -0.033 | -0.159 |
| 55.2 | 3 of 8 | the first 5m close beyond, a market | 125 percent of the far side, 1R | daily, 4H and 1H with the push | 1277 | -0.047 | -0.338 |
| 54.7 | 1 of 8 | the first 5m close beyond, a market | 75 percent of the far side, 1R | a fake move first | 695 | -0.128 | -0.319 |
| 54.5 | 7 of 8 | the first 5m close beyond, a market | 125 percent of the far side, 1.2R | a fake move first | 695 | 0.068 | -0.14 |
| 54.5 | 0 of 8 | the first 5m close beyond, a market | 100 percent of the far side, 1R | the touch after 120 minutes | 1220 | -0.089 | -0.217 |
| 54.4 | 2 of 8 | the first 5m break with the push, a market | 100 percent of the far side, 1R | the crowd and the moment within 30 minutes | 652 | -0.054 | -0.168 |
| 54.4 | 1 of 8 | the first 5m close beyond, a market | 125 percent of the far side, 1R | the 15m swing at the touch with the push | 3403 | -0.142 | -0.497 |
| 54.2 | 0 of 8 | the first 5m close beyond, a market | 125 percent of the far side, 1R | the moment within 15 minutes of the touch | 5486 | -0.245 | -0.444 |
