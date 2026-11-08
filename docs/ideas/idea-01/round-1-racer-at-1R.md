# Idea 1, phase 2, round 1: every year a judge

Written by `node cockpit/research/ideas/idea-01/yearly.js c1` (2026-11-08T08:29 UTC) on the plays of rounds c1 on 2019 to 7 November 2026. 8012 events, 980 slices of 100 trades or more tried. A slice counts when it wins above its break even in 7 of the 8 years, keeps 30 trades a year and beats the random entry: **326 count**. R on the order's risk, a stop -1R. Accounts in real order: 1 percent risk, +10 percent passes, -6 percent fails.

## The slices that count

| Years won | Entry | Stop, target | Filter | Trades | A year | Win rate | Break even | R a trade | Random entry | Accounts passed, failed | Win rate by year 2019 to 2026 |
|---|---|---|---|---|---|---|---|---|---|---|---|
| 8 of 8 | the first 5m close beyond, a market | 50 percent of the far side, 2R | the touch volume 1 to 2 times the hour before | 652 | 83 | 44.8 | 33.3 | 0.344 | 0.19 | 24, 5 | 35.3 35 47.4 42.4 51.6 46.5 45.8 39.3 |
| 8 of 8 | the first 5m close beyond, a market | 50 percent of the far side, 2R | the touch after 120 minutes | 1220 | 155 | 44 | 33.3 | 0.32 | 0.127 | 38, 3 | 38.8 41.2 41.8 46.3 42.3 49.1 48.3 39.1 |
| 8 of 8 | the first 5m close beyond, a market | 75 percent of the far side, 2R | daily, 4H and 1H with the push | 1279 | 163 | 43.9 | 33.3 | 0.316 | 0.167 | 41, 7 | 33.9 50.8 36.3 42.8 44.1 49.4 44.3 46.2 |
| 8 of 8 | the first 5m close beyond, a market | 125 percent of the far side, 2R | a fake move first | 694 | 88 | 43.8 | 33.3 | 0.314 | 0.161 | 23, 2 | 56 50.7 40.9 40.8 35.7 44.1 50.5 42.7 |
| 8 of 8 | the first 5m close beyond, a market | 50 percent of the far side, 2R | a fake move first | 695 | 89 | 43.3 | 33.3 | 0.299 | 0.144 | 21, 2 | 40 43.3 43.2 40.8 36.4 43.1 47.6 49.4 |
| 8 of 8 | the first 5m close beyond, a market | 50 percent of the far side, 2R | the moment within 15 minutes of the touch | 5493 | 700 | 42.7 | 33.3 | 0.282 | 0.153 | 120, 20 | 41.7 42.1 42.4 42.4 42.1 46.3 45.4 37.1 |
| 8 of 8 | the first 5m close beyond, a market | 50 percent of the far side, 2R | the moment within 30 minutes of the touch | 5849 | 745 | 42.7 | 33.3 | 0.28 | 0.152 | 126, 21 | 42.3 42 42.5 42.3 41.4 46.3 45.2 37.9 |
| 8 of 8 | the first 5m close beyond, a market | 50 percent of the far side, 2R | at most 3 other coins at the same side | 5044 | 642 | 42.6 | 33.3 | 0.279 | 0.143 | 120, 18 | 42.8 43.2 42.3 40 43.1 45.7 45.1 38.3 |
| 8 of 8 | the first 5m close beyond, a market | 50 percent of the far side, 2R | the 15m swing at the touch with the push | 3409 | 434 | 42.6 | 33.3 | 0.278 | 0.144 | 79, 19 | 39.4 42.7 42.6 43.2 40.9 44.2 44 41 |
| 8 of 8 | the first 5m close beyond, a market | 50 percent of the far side, 2R | every event | 6239 | 795 | 42.5 | 33.3 | 0.275 | 0.146 | 127, 19 | 42.3 42.4 42.7 41.5 40.8 45.6 45.3 38 |
| 8 of 8 | the first 5m close beyond, a market | 75 percent of the far side, 2R | the 15m swing at the touch with the push | 3405 | 434 | 42.4 | 33.3 | 0.272 | 0.122 | 78, 12 | 38.7 46 40 40.5 39.6 45.8 45.1 41.1 |
| 8 of 8 | the first 5m close beyond, a market | 75 percent of the far side, 2R | the moment within 15 minutes of the touch | 5489 | 699 | 42.3 | 33.3 | 0.269 | 0.124 | 124, 20 | 41.7 45.1 39.2 39.6 41.2 47.2 45.3 38.2 |
| 8 of 8 | the first 5m close beyond, a market | 75 percent of the far side, 2R | at most 3 other coins at the same side | 5040 | 642 | 42.2 | 33.3 | 0.267 | 0.112 | 123, 19 | 42.4 45.8 39.7 38.4 42 47.1 44.7 38.1 |
| 8 of 8 | the first 5m close beyond, a market | 75 percent of the far side, 2R | the moment within 30 minutes of the touch | 5845 | 744 | 42.2 | 33.3 | 0.265 | 0.123 | 126, 17 | 41.9 44.7 39.1 39.9 40.2 47.4 45.3 38.5 |
| 8 of 8 | the first 5m close beyond, a market | 75 percent of the far side, near levelR | the touch volume 1 to 2 times the hour before | 650 | 83 | 51.1 | 40.1 | 0.265 | 0.107 | 16, 1 | 41.2 55 55.3 48.2 55.6 50 50 46.4 |
| 8 of 8 | the first 5m close beyond, a market | 100 percent of the far side, 2R | a fake move first | 694 | 88 | 42.1 | 33.3 | 0.262 | 0.148 | 20, 4 | 44 46.3 40.2 35.5 33.7 47.1 48.6 42.7 |
| 8 of 8 | the first 5m close beyond, a market | 75 percent of the far side, 1.5R | the touch volume 1 to 2 times the hour before | 650 | 83 | 50.5 | 40 | 0.262 | 0.107 | 16, 2 | 41.2 52.5 54.4 48.2 55.6 49.1 49.1 46.4 |
| 8 of 8 | the first 5m close beyond, a market | 75 percent of the far side, 2R | every event | 6233 | 794 | 41.9 | 33.3 | 0.257 | 0.115 | 132, 20 | 41.9 45 39.3 39.6 39.7 46.4 45.1 38.2 |
| 8 of 8 | the first 5m close beyond, a market | 50 percent of the far side, 2R | the touch in London's first hour | 2975 | 379 | 41.8 | 33.3 | 0.255 | 0.156 | 74, 10 | 41.7 40.9 40.2 41.8 41.6 45.2 44.5 37.5 |
| 8 of 8 | the first 5m close beyond, a market | 50 percent of the far side, 2R | the touch volume 4 times or more | 3133 | 399 | 41.8 | 33.3 | 0.254 | 0.15 | 75, 15 | 39.9 40.1 39.9 41.8 40.3 45.2 45.4 40.7 |
| 8 of 8 | the first 5m break with the push, a market | 75 percent of the far side, 2R | the moment within 15 minutes of the touch | 2542 | 324 | 41.7 | 33.3 | 0.252 | 0.13 | 59, 13 | 42.9 38.9 38.2 40.5 37.4 49.3 44.1 41.9 |
| 8 of 8 | the first 5m close beyond, a market | 75 percent of the far side, 2R | the touch in London's first hour | 2969 | 378 | 41.7 | 33.3 | 0.252 | 0.113 | 76, 11 | 39.4 45.3 38.6 39.6 41.3 46.1 45 36.6 |
| 8 of 8 | the first 5m close beyond, a market | 75 percent of the far side, 2R | the touch after 120 minutes | 1220 | 155 | 41.6 | 33.3 | 0.249 | 0.115 | 35, 7 | 38.8 39.5 35.2 40.7 38.7 46.7 48.8 40.8 |
| 8 of 8 | the first 5m close beyond, a market | 100 percent of the far side, 2R | daily, 4H and 1H with the push | 1276 | 163 | 41.6 | 33.3 | 0.248 | 0.148 | 34, 7 | 33.9 47.7 34 40.6 39.5 48.9 41.1 46.2 |
| 8 of 8 | the first 5m close beyond, a market | 125 percent of the far side, 1.5R | a fake move first | 694 | 88 | 49.7 | 40 | 0.243 | 0.094 | 17, 2 | 60 59.7 48.5 44.7 41.8 49 54.3 49.4 |
| 8 of 8 | the first 5m break with the push, a market | 125 percent of the far side, 2R | the moment within 15 minutes of the touch | 2534 | 323 | 41.3 | 33.3 | 0.238 | 0.115 | 56, 10 | 47.5 39.3 40.6 36.8 37.2 46.2 43.6 42.2 |
| 8 of 8 | the first 5m break with the push, a market | 100 percent of the far side, 2R | the moment within 15 minutes of the touch | 2539 | 323 | 41.2 | 33.3 | 0.236 | 0.109 | 59, 16 | 44.5 40.4 39.4 38 36.7 48 43 41 |
| 8 of 8 | the first 5m close beyond, a market | 125 percent of the far side, near levelR | a fake move first | 695 | 89 | 50.6 | 40.8 | 0.236 | 0.101 | 17, 3 | 60 61.2 49.2 47.4 43.4 50 55.2 48.3 |
| 8 of 8 | the first 5m close beyond, a market | 75 percent of the far side, 2R | the touch volume 4 times or more | 3131 | 399 | 41 | 33.3 | 0.23 | 0.117 | 79, 22 | 41 41.5 33.7 40.3 39.2 46.2 45.8 41 |
| 8 of 8 | the first 5m close beyond, a market | 125 percent of the far side, 2R | the touch after 120 minutes | 1218 | 155 | 41 | 33.3 | 0.229 | 0.088 | 33, 5 | 38.8 43 35.7 40.1 38.5 41.9 45 43.1 |
| 8 of 8 | the first 5m close beyond, a market | 100 percent of the far side, 2R | the touch after 120 minutes | 1218 | 155 | 40.9 | 33.3 | 0.227 | 0.084 | 32, 7 | 36.7 43.9 35.2 37 37.9 46.1 45.9 41.4 |
| 8 of 8 | the first 5m break with the push, a market | 75 percent of the far side, 2R | the touch volume 1 to 2 times the hour before | 607 | 77 | 40.9 | 33.3 | 0.226 | 0.119 | 16, 3 | 44.4 35.9 35.8 41.7 46.3 51 35.4 36.5 |
| 8 of 8 | the first 5m break with the push, a market | 50 percent of the far side, 2R | the moment within 15 minutes of the touch | 2543 | 324 | 40.7 | 33.3 | 0.222 | 0.158 | 56, 18 | 41.2 35.8 40 39.4 39.7 46.6 44 37.7 |
| 8 of 8 | the first 5m close beyond, a market | 100 percent of the far side, 2R | the moment within 15 minutes of the touch | 5484 | 698 | 40.7 | 33.3 | 0.22 | 0.092 | 116, 28 | 41.7 45.3 38.8 36.3 38.6 45.5 43.8 36.3 |
| 8 of 8 | the first 5m close beyond, a market | 100 percent of the far side, 2R | the 15m swing at the touch with the push | 3399 | 433 | 40.7 | 33.3 | 0.22 | 0.101 | 73, 12 | 38 46 37.9 36.7 37.7 43.9 43.1 41.1 |
| 8 of 8 | the first 5m close beyond, a market | 125 percent of the far side, 2R | the moment within 15 minutes of the touch | 5475 | 697 | 40.6 | 33.3 | 0.219 | 0.082 | 110, 30 | 43.2 43.1 38.6 36.8 38.7 44.6 44.3 37.1 |
| 8 of 8 | the first 5m close beyond, a market | 125 percent of the far side, 2R | the moment within 30 minutes of the touch | 5829 | 742 | 40.6 | 33.3 | 0.217 | 0.09 | 115, 30 | 43.3 43 38.8 36.9 37.7 44.4 44 38.2 |
| 8 of 8 | the first 5m close beyond, a market | 100 percent of the far side, 2R | the moment within 30 minutes of the touch | 5839 | 744 | 40.5 | 33.3 | 0.216 | 0.097 | 117, 23 | 41.5 44.9 39.1 36.5 37.3 45.1 43.8 37.2 |
| 8 of 8 | the first 5m close beyond, a market | 125 percent of the far side, 2R | the 15m swing at the touch with the push | 3390 | 432 | 40.4 | 33.3 | 0.212 | 0.095 | 70, 16 | 41.5 42.6 37.6 37.1 38.5 43.2 42.6 40.7 |
| 8 of 8 | the first 5m close beyond, a market | 125 percent of the far side, 2R | at most 3 other coins at the same side | 5020 | 639 | 40.4 | 33.3 | 0.211 | 0.086 | 103, 22 | 43 43.4 38.2 36.1 39.4 45 42.8 36.9 |

## The highest win rates (30 trades a year or more)

| Win rate | Years won | Entry | Stop, target | Filter | Trades | R a trade | Random entry |
|---|---|---|---|---|---|---|---|
| 58 | 8 of 8 | the first 5m close beyond, a market | 125 percent of the far side, 1R | a fake move first | 695 | 0.16 | 0.019 |
| 57.2 | 6 of 8 | the first 5m close beyond, a market | 100 percent of the far side, 1R | the touch volume 1 to 2 times the hour before | 650 | 0.145 | 0.002 |
| 56.2 | 7 of 8 | the first 5m close beyond, a market | 125 percent of the far side, 1R | the touch volume 1 to 2 times the hour before | 650 | 0.123 | 0.021 |
| 56 | 7 of 8 | the first 5m close beyond, a market | 75 percent of the far side, 1R | the touch volume 1 to 2 times the hour before | 650 | 0.12 | 0.002 |
| 55.8 | 7 of 8 | the first 5m close beyond, a market | 100 percent of the far side, 1R | a fake move first | 695 | 0.117 | -0.011 |
| 55.8 | 7 of 8 | the first 5m close beyond, a market | 75 percent of the far side, 1R | daily, 4H and 1H with the push | 1280 | 0.116 | 0.01 |
| 55.5 | 5 of 8 | the first 5m break with the push, a market | 125 percent of the far side, 1R | the crowd and the moment within 30 minutes | 652 | 0.11 | 0.037 |
| 55.4 | 7 of 8 | the first 5m close beyond, a market | 125 percent of the far side, 1R | the touch after 120 minutes | 1220 | 0.108 | 0.008 |
| 55.2 | 6 of 8 | the first 5m close beyond, a market | 125 percent of the far side, 1R | daily, 4H and 1H with the push | 1277 | 0.104 | 0.042 |
| 54.7 | 6 of 8 | the first 5m close beyond, a market | 75 percent of the far side, 1R | a fake move first | 695 | 0.094 | -0.014 |
| 54.5 | 8 of 8 | the first 5m close beyond, a market | 125 percent of the far side, 1.2R | a fake move first | 695 | 0.2 | 0.042 |
| 54.5 | 7 of 8 | the first 5m close beyond, a market | 100 percent of the far side, 1R | the touch after 120 minutes | 1220 | 0.09 | -0.015 |
| 54.4 | 5 of 8 | the first 5m break with the push, a market | 100 percent of the far side, 1R | the crowd and the moment within 30 minutes | 652 | 0.089 | 0.002 |
| 54.4 | 8 of 8 | the first 5m close beyond, a market | 125 percent of the far side, 1R | the 15m swing at the touch with the push | 3403 | 0.088 | 0.02 |
| 54.2 | 8 of 8 | the first 5m close beyond, a market | 125 percent of the far side, 1R | the moment within 15 minutes of the touch | 5486 | 0.083 | -0.005 |
