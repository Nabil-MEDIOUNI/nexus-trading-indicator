# Idea 1, step 6: the continuation story, the numbers

Written by `node cockpit/research/ideas/idea-01/cont-report.js` (2026-11-08T01:39 UTC). The rules are in `rules.md`
2026-11-08 02:22. Learning years only. Shares and win rates in percent, R a trade in R, intervals from whole days.

## The two kinds of day

4494 events on 1149 days, 2200 continuation days, 49 percent. 1303 had no 5m change of character against the sweep inside London, the rest of the continuation days had one that failed.

| Slice | Events | Continuation share |
|---|---|---|
| 2022 | 1132 | 46.7 |
| 2023 | 1133 | 47.7 |
| 2024 | 1163 | 50.6 |
| 2025 | 1066 | 50.9 |
| majors | 752 | 47.2 |
| large | 2465 | 46.1 |
| thin | 1277 | 55.4 |

## Part 1: what the continuation days share

| Family | Feature | Bucket | Events | Days | Continuation share | Against the rest | Day interval | 2022 | 2023 | 2024 | 2025 | Counts |
|---|---|---|---|---|---|---|---|---|---|---|---|---|
| the trader's | A 5m or 15m break with the push in the first 30 minutes | a break | 2578 | 967 | 50.7 | -2 | -5.8 to 1.6 | -0.1 | -1.8 | 1.2 | -8.1 | no |
| the trader's | A 5m or 15m break with the push in the first 30 minutes | none | 1146 | 675 | 52.7 | 2 | -1.5 to 5.8 | 0.1 | 1.8 | -1.2 | 8.1 | no |
| the trader's | Daily swing | against it | 2329 | 881 | 48.9 | -0.1 | -3.9 to 3.6 | -2.3 | -4.3 | 1.4 | 5 | no |
| the trader's | Daily swing | with the push | 2140 | 855 | 49 | 0.1 | -3.8 to 4 | 2.3 | 4.3 | -1.4 | -5 | no |
| the trader's | 4H swing | against it | 2196 | 871 | 50.2 | 2.5 | -1.3 to 6.4 | -3.4 | -0.1 | 5.9 | 7.6 | no |
| the trader's | 4H swing | with the push | 2292 | 878 | 47.7 | -2.5 | -6.3 to 1.6 | 3.4 | 0.1 | -5.9 | -7.6 | no |
| the trader's | 15m and 1H swings | both against | 1342 | 676 | 50.8 | 2.7 | -1.3 to 6.6 | 6.1 | 1.1 | 2.4 | 1.1 | no |
| the trader's | 15m and 1H swings | both with the push | 1638 | 712 | 48.1 | -1.3 | -5.5 to 2.6 | -3.4 | -1.2 | -0.3 | -0.5 | no |
| the trader's | 15m and 1H swings | mixed | 1513 | 723 | 48.2 | -1.1 | -4.5 to 2.4 | -2.1 | 0.1 | -1.9 | -0.5 | no |
| the trader's | 15m RSI at the touch, on the push's side | 50 to 60 | 2563 | 973 | 49.4 | 1 | -2.8 to 4.5 | 5.2 | 2.6 | 1 | -4.4 | no |
| the trader's | 15m RSI at the touch, on the push's side | 60 to 70 | 1605 | 709 | 48.2 | -1.1 | -4.9 to 2.9 | -4.3 | -3 | -0.7 | 2.7 | no |
| the trader's | 15m RSI at the touch, on the push's side | 70 or more | 54 | 37 | 46.3 | -2.7 | -18.5 to 12.6 | -2.8 | 6.3 | 12 | -26.1 | no |
| the trader's | 15m RSI at the touch, on the push's side | under 50 | 272 | 217 | 49.6 | 0.7 | -5.6 to 7.3 | -4.6 | -1 | -2.7 | 12.5 | no |
| the trader's | 5m RSI at the touch, on the push's side | 50 to 60 | 1254 | 726 | 48.4 | -0.8 | -4.2 to 2.7 | 1.5 | -4 | 5.9 | -6.6 | no |
| the trader's | 5m RSI at the touch, on the push's side | 60 to 70 | 2469 | 978 | 48.7 | -0.6 | -3.5 to 2.3 | -1.3 | 3 | -4.5 | 0.5 | no |
| the trader's | 5m RSI at the touch, on the push's side | 70 or more | 629 | 393 | 49.3 | 0.4 | -4.6 to 5.3 | 2.2 | -1.5 | -3.8 | 5.5 | no |
| the trader's | 5m RSI at the touch, on the push's side | under 50 | 142 | 124 | 57 | 8.4 | -0.7 to 17.1 | -8.2 | 7.6 | 16.6 | 15.4 | no |
| the trader's | Touch volume against the hour before | 1 to 2 | 482 | 367 | 56 | 8.5 | 3.7 to 13.4 | 10.1 | 3.7 | 7.4 | 12.4 | no |
| the trader's | Touch volume against the hour before | 2 to 4 | 497 | 392 | 45.3 | -3.6 | -8.1 to 1 | -6.8 | -0.5 | -2.1 | -4.4 | no |
| the trader's | Touch volume against the hour before | 4 or more | 2108 | 913 | 47.8 | -1.2 | -4.2 to 1.9 | 0.4 | -0.8 | -1.7 | -1.5 | no |
| the trader's | Touch volume against the hour before | under 1 | 1338 | 759 | 47.8 | -0.9 | -4.1 to 2.4 | -1.4 | -0.5 | -0.9 | -1.8 | no |
| the trader's | The previous day's level on the push's side | not taken | 3525 | 1050 | 49.4 | 2.3 | -2.7 to 7.3 | 4.9 | 0.6 | -5.3 | 8.7 | no |
| the trader's | The previous day's level on the push's side | taken by the touch | 969 | 459 | 47.2 | -2.3 | -7.1 to 2.6 | -4.9 | -0.6 | 5.3 | -8.7 | no |
| the trader's | Daily, 4H and 1H swings (a Nexus combination) | all against | 904 | 487 | 50.2 | 1.6 | -2.7 to 6.1 | 2.9 | -4.8 | 5.2 | 2.9 | no |
| the trader's | Daily, 4H and 1H swings (a Nexus combination) | all with the push | 908 | 489 | 46.5 | -3.1 | -8.1 to 1.7 | 1.1 | -1.1 | -6.1 | -6.4 | no |
| the trader's | Daily, 4H and 1H swings (a Nexus combination) | mixed | 2657 | 963 | 49.3 | 1 | -2.5 to 4.5 | -2.6 | 4 | 0.2 | 2.6 | no |
| the trader's | A level beyond the Asia level the push can run to | 0.5 to 1.5 | 1468 | 715 | 52.3 | 5 | 1.7 to 8.4 | 5.3 | 8.1 | 4 | 2.3 | no |
| the trader's | A level beyond the Asia level the push can run to | 1.5 or more | 1779 | 769 | 47.4 | -2.5 | -6.1 to 1.3 | -0.3 | -5.1 | -1.8 | -2.5 | no |
| the trader's | A level beyond the Asia level the push can run to | none | 385 | 203 | 47.3 | -1.8 | -9.1 to 5.4 | 0.4 | -1.8 | 6.6 | -11.5 | no |
| the trader's | A level beyond the Asia level the push can run to | under 0.5 | 862 | 477 | 47.1 | -2.3 | -6.6 to 2 | -6.6 | -3.6 | -5.7 | 7.3 | no |
| the reading's own | The week's story | range | 945 | 517 | 48.6 | -0.5 | -4.4 to 3.3 | -4 | 2 | 0.5 | 0.1 | no |
| the reading's own | The week's story | reversal in progress | 762 | 413 | 51.6 | 3.1 | -1.4 to 8 | 0.2 | 5 | 3.7 | 3.8 | no |
| the reading's own | The week's story | trend against | 1361 | 616 | 48.4 | -0.8 | -5 to 3.3 | 0 | -0.8 | -2.5 | 0.5 | no |
| the reading's own | The week's story | trend with the push | 1421 | 630 | 48.3 | -0.9 | -5.2 to 3.4 | 3 | -3.6 | -0.2 | -3.2 | no |
| the reading's own | Daily EMA | against it | 1659 | 686 | 50.3 | 2.3 | -1.8 to 6.4 | 2.4 | 0 | 2.4 | 4 | no |
| the reading's own | Daily EMA | other | 1156 | 579 | 47.3 | -2.2 | -6.2 to 2 | -2.4 | -2.2 | -4.6 | 0.2 | no |
| the reading's own | Daily EMA | with the push | 1654 | 706 | 48.6 | -0.5 | -4.8 to 3.4 | -0.3 | 1.7 | 1.1 | -4.2 | no |
| the reading's own | Daily RSI on the push's side | 50 to 60 | 1348 | 652 | 48.7 | -0.4 | -4.1 to 3.5 | -3 | 1.2 | 5.8 | -5.1 | no |
| the reading's own | Daily RSI on the push's side | 60 to 70 | 698 | 397 | 50.7 | 2.1 | -2.7 to 6.9 | 3.7 | 6.9 | -0.7 | -1.7 | no |
| the reading's own | Daily RSI on the push's side | 70 or more | 198 | 129 | 44.9 | -4.1 | -12.7 to 4.7 | -3.5 | -3.4 | -6.9 | -2.5 | no |
| the reading's own | Daily RSI on the push's side | under 50 | 2225 | 827 | 48.9 | -0.1 | -4.1 to 3.9 | 0.7 | -4.2 | -2.8 | 5.7 | no |
| the reading's own | Daily range against its median | 0.75 to 1.25 | 3464 | 1027 | 48.6 | -1.5 | -5.8 to 3.2 | -0.9 | -4.8 | 4 | -4.6 | no |
| the reading's own | Daily range against its median | 1.25 or more | 626 | 311 | 48.7 | -0.2 | -6.1 to 5.6 | -12.1 | 5.7 | -7.1 | 8.3 | no |
| the reading's own | Daily range against its median | under 0.75 | 379 | 199 | 52.2 | 3.6 | -3 to 9.7 | 9.2 | 0.7 | 4.2 | -2.5 | no |
| the reading's own | The day before's direction | against it | 2316 | 870 | 50 | 2.4 | -1.4 to 6.4 | 4.5 | 2.1 | 0.6 | 2.5 | no |
| the reading's own | The day before's direction | with the push | 2167 | 817 | 47.7 | -2.4 | -6.2 to 1.7 | -4.5 | -2.1 | -0.6 | -2.5 | no |
| the reading's own | Where the day before closed, on the push's side | 0.33 to 0.67 | 1394 | 661 | 50.1 | 1.6 | -1.9 to 5.3 | -1.8 | -0.1 | 4.8 | 3 | no |
| the reading's own | Where the day before closed, on the push's side | 0.67 or more | 1499 | 657 | 47.6 | -2 | -6.3 to 2.3 | -0.5 | 2.3 | -4.9 | -4.6 | no |
| the reading's own | Where the day before closed, on the push's side | under 0.33 | 1601 | 696 | 49.2 | 0.4 | -3.4 to 4.6 | 1.9 | -2.1 | 0.3 | 1.6 | no |
| the reading's own | Asia's direction | against it | 1964 | 792 | 49.3 | 0.8 | -3.1 to 5 | 3.5 | 0.8 | 1.5 | -2.8 | no |
| the reading's own | Asia's direction | with the push | 2512 | 894 | 48.5 | -0.8 | -5 to 3.4 | -3.5 | -0.8 | -1.5 | 2.8 | no |
| the reading's own | Asia's range against its median | 0.75 to 1.25 | 1681 | 742 | 49.3 | 0.5 | -2.8 to 4 | -0.2 | 3.2 | -0.7 | -0.4 | no |
| the reading's own | Asia's range against its median | 1.25 or more | 1496 | 616 | 47.8 | -1.8 | -5.9 to 2.5 | -2.5 | -5.4 | 1 | -0.1 | no |
| the reading's own | Asia's range against its median | under 0.75 | 1307 | 567 | 49.9 | 1.3 | -2.6 to 5.2 | 2.5 | 2.8 | -0.4 | 0.6 | no |
| the reading's own | Where Asia closed, on the push's side | 0.33 to 0.67 | 1965 | 829 | 48.5 | -0.8 | -4.5 to 2.6 | 2.4 | -1.5 | -2.4 | -1.4 | no |
| the reading's own | Where Asia closed, on the push's side | 0.67 or more | 1609 | 708 | 48.1 | -1.3 | -5.3 to 2.6 | -4.6 | 0 | 3.9 | -4.9 | no |
| the reading's own | Where Asia closed, on the push's side | under 0.33 | 920 | 456 | 51.4 | 3.1 | -1.5 to 8.1 | 2.9 | 2.4 | -1.7 | 8.8 | no |
| the reading's own | 1H RSI of the night on the push's side | 50 to 60 | 1833 | 759 | 50.6 | 2.8 | -0.7 to 6.5 | 1.9 | 3.1 | 0.1 | 5.5 | no |
| the reading's own | 1H RSI of the night on the push's side | 60 to 70 | 821 | 438 | 46.3 | -3.3 | -8.3 to 1.9 | -4.9 | -4.5 | -0.3 | -3.3 | no |
| the reading's own | 1H RSI of the night on the push's side | 70 or more | 188 | 102 | 39.9 | -9.4 | -18.4 to 0.2 | -3.7 | -6.7 | -9.8 | -18.4 | no |
| the reading's own | 1H RSI of the night on the push's side | under 50 | 1651 | 718 | 49.5 | 0.9 | -3.4 to 5 | 2.3 | 0.2 | 1.4 | -0.2 | no |
| the reading's own | Where London opened in the box, on the push's side | 0.33 to 0.67 | 1889 | 804 | 48.5 | -0.8 | -4.1 to 2.4 | -0.9 | 3.6 | -6.3 | 0.9 | no |
| the reading's own | Where London opened in the box, on the push's side | 0.67 or more | 2295 | 942 | 48 | -1.9 | -5.5 to 1.7 | -1.4 | -6.1 | 4.4 | -5.2 | no |
| the reading's own | Where London opened in the box, on the push's side | under 0.33 | 310 | 212 | 58.7 | 10.5 | 3.8 to 16.8 | 9.4 | 10.2 | 5.7 | 18.4 | no |
| the reading's own | The path to the touch | fake first | 488 | 313 | 58.2 | 10.4 | 4.8 to 15.7 | 8.2 | 4.3 | 14.4 | 14.9 | no |
| the reading's own | The path to the touch | retrace first | 683 | 444 | 52.9 | 4.6 | 0 to 9.1 | 9.1 | 11.4 | -2.6 | -0.7 | no |
| the reading's own | The path to the touch | straight | 3323 | 1075 | 46.8 | -8.3 | -12.2 to -4.2 | -10.2 | -10 | -6.3 | -6.9 | no |
| the reading's own | Touch minutes into London | 0 to 60 | 2076 | 849 | 41.3 | -14.2 | -18.2 to -10.2 | -9.5 | -14.8 | -14.7 | -17.6 | no |
| the reading's own | Touch minutes into London | 61 to 120 | 1465 | 679 | 42 | -10.2 | -14 to -6.5 | -14.9 | -12.7 | -7.2 | -6.3 | no |
| the reading's own | Touch minutes into London | over 120 | 953 | 488 | 76.2 | 34.6 | 30.3 to 38.7 | 34.6 | 38.2 | 32.2 | 33 | yes |
| the reading's own | Coins at the same side by the touch | 0 | 1517 | 1082 | 45.2 | -5.6 | -9.1 to -2.3 | -2.2 | -5.8 | -5.7 | -8.6 | no |
| the reading's own | Coins at the same side by the touch | 1 to 3 | 2011 | 871 | 49.4 | 0.8 | -2 to 3.6 | -2.7 | 1.5 | 3 | 1.6 | no |
| the reading's own | Coins at the same side by the touch | 4 or more | 966 | 394 | 53.9 | 6.3 | 1.9 to 10.8 | 7.4 | 6.8 | 3 | 7.3 | no |
| the reading's own | BTC's SMT | not yet | 2676 | 855 | 49.5 | 1.3 | -2.6 to 5.2 | 3 | -4.5 | 7.1 | -0.4 | no |
| the reading's own | BTC's SMT | reached | 1818 | 722 | 48.2 | -1.3 | -5.2 to 2.6 | -3 | 4.5 | -7.1 | 0.4 | no |
| the reading's own | 5m or 15m RSI divergence at the touch | against the push | 3292 | 1051 | 48.3 | -2.4 | -5.9 to 1.1 | -0.3 | -3.5 | -1 | -5.6 | no |
| the reading's own | 5m or 15m RSI divergence at the touch | none | 1 | 1 | 100 | 51.1 | 48.8 to 53.2 |  | 52.4 |  |  | no |
| the reading's own | 5m or 15m RSI divergence at the touch | with the push | 1201 | 656 | 50.7 | 2.4 | -1.3 to 6.1 | 0.3 | 3.2 | 1 | 5.6 | no |

The year columns are the bucket's share less the rest's in that year, in points. The shuffled count: the largest difference over every bucket, 34.6 points. 200 shuffles of the kinds among each day's events: median 21.6, 95th percentile 23.5 points. Buckets that count: 1 of 78.

## Part 2: the continuation trade on the strict player

7727 moments played. 0 of 120 variants pass the screen, 0 pass the gate. The largest R a trade difference against the random entry over the variants with 30 trades or more: 0.149R. 200 shuffles: median 0.304R, 95th percentile 0.75R, share at or above the real best 84.5 percent.

### the first close, a market, W0

| Stop | Target | Trades | Win rate | Wilson low | Break even | R a trade | Interval | t | Random entry | Difference | Interval | 2022 | 2023 | 2024 | 2025 | Win rate on continuation days |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| 0.75 | level | 3637 | 42.6 | 41 | 39.3 | -0.017 | -0.206 to 0.157 | -0.181 | -0.086 | 0.073 | -0.102 to 0.235 | -0.203 | -0.118 | 0.095 | 0.156 | 46.6 |
| 0.75 | 1.0 | 3650 | 55.8 | 54.2 | 50 | -0.187 | -0.352 to -0.072 | -2.569 | -0.26 | 0.076 | -0.05 to 0.181 | -0.317 | -0.098 | -0.129 | -0.21 | 58.5 |
| 0.75 | 1.5 | 3645 | 48.6 | 47 | 40 | -0.108 | -0.273 to 0.011 | -1.468 | -0.209 | 0.106 | -0.027 to 0.215 | -0.257 | -0.048 | -0.012 | -0.12 | 52 |
| 0.75 | 2.0 | 3634 | 43.4 | 41.8 | 33.3 | -0.037 | -0.21 to 0.094 | -0.481 | -0.162 | 0.13 | -0.004 to 0.253 | -0.227 | 0.008 | 0.094 | -0.029 | 47.2 |
| 0.75 | 3.0 | 3624 | 35.2 | 33.7 | 25 | 0.051 | -0.113 to 0.195 | 0.636 | -0.094 | 0.149 | 0.003 to 0.271 | -0.191 | 0.039 | 0.216 | 0.134 | 38.6 |
| 1 | level | 3630 | 43.3 | 41.6 | 40 | -0.001 | -0.15 to 0.132 | -0.015 | -0.055 | 0.056 | -0.074 to 0.191 | -0.137 | -0.095 | 0.104 | 0.121 | 48 |
| 1 | 1.0 | 3645 | 54.3 | 52.7 | 50 | -0.131 | -0.248 to -0.039 | -2.422 | -0.187 | 0.059 | -0.037 to 0.145 | -0.246 | -0.074 | -0.066 | -0.143 | 58 |
| 1 | 1.5 | 3632 | 46.9 | 45.3 | 40 | -0.06 | -0.183 to 0.041 | -1.034 | -0.138 | 0.081 | -0.02 to 0.172 | -0.213 | -0.018 | 0.044 | -0.057 | 51.3 |
| 1 | 2.0 | 3622 | 40.9 | 39.3 | 33.3 | -0.014 | -0.144 to 0.09 | -0.238 | -0.099 | 0.089 | -0.018 to 0.186 | -0.203 | -0.007 | 0.11 | 0.04 | 45 |
| 1 | 3.0 | 3616 | 32.7 | 31.2 | 25 | 0.049 | -0.097 to 0.171 | 0.745 | -0.038 | 0.091 | -0.022 to 0.202 | -0.141 | 0.034 | 0.188 | 0.11 | 36.4 |
| 1.25 | level | 3623 | 44 | 42.4 | 40 | 0.009 | -0.116 to 0.118 | 0.147 | -0.052 | 0.063 | -0.048 to 0.168 | -0.116 | -0.081 | 0.097 | 0.134 | 49.3 |
| 1.25 | 1.0 | 3639 | 54.8 | 53.2 | 50 | -0.089 | -0.19 to -0.01 | -1.93 | -0.145 | 0.058 | -0.02 to 0.126 | -0.195 | -0.061 | -0.01 | -0.094 | 59.4 |
| 1.25 | 1.5 | 3624 | 46.4 | 44.8 | 40 | -0.037 | -0.134 to 0.055 | -0.757 | -0.104 | 0.069 | -0.017 to 0.147 | -0.178 | -0.028 | 0.058 | -0.002 | 51.3 |
| 1.25 | 2.0 | 3615 | 40.3 | 38.7 | 33.3 | 0.003 | -0.108 to 0.098 | 0.062 | -0.072 | 0.078 | -0.023 to 0.165 | -0.151 | -0.004 | 0.105 | 0.058 | 44.7 |
| 1.25 | 3.0 | 3607 | 31.5 | 30 | 25 | 0.024 | -0.098 to 0.131 | 0.41 | -0.03 | 0.057 | -0.049 to 0.153 | -0.151 | 0.02 | 0.107 | 0.119 | 36.1 |

### the return to the level after the first close, W0

| Stop | Target | Trades | Win rate | Wilson low | Break even | R a trade | Interval | t | Random entry | Difference | Interval | 2022 | 2023 | 2024 | 2025 | Win rate on continuation days |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| 0.75 | level | 1735 | 18.9 | 17.1 | 24.9 | -0.486 | -0.815 to -0.188 | -3.029 | 0.044 | -0.53 | -1.483 to 0.369 | -0.208 | -0.73 | -0.33 | -0.719 | 25.8 |
| 0.75 | 1.0 | 1739 | 33.6 | 31.4 | 50 | -0.641 | -0.752 to -0.535 | -11.891 | -0.559 | -0.082 | -0.364 to 0.391 | -0.573 | -0.685 | -0.662 | -0.651 | 39 |
| 0.75 | 1.5 | 1738 | 28.5 | 26.4 | 40 | -0.689 | -0.899 to -0.519 | -7.034 | -0.493 | -0.195 | -0.538 to 0.308 | -0.525 | -0.669 | -0.597 | -0.989 | 34.1 |
| 0.75 | 2.0 | 1737 | 25.3 | 23.3 | 33.3 | -0.66 | -0.884 to -0.491 | -6.484 | -0.436 | -0.224 | -0.573 to 0.295 | -0.513 | -0.662 | -0.561 | -0.93 | 30.5 |
| 0.75 | 3.0 | 1736 | 20.9 | 19.1 | 25 | -0.589 | -0.818 to -0.412 | -5.669 | -0.343 | -0.246 | -0.604 to 0.263 | -0.427 | -0.616 | -0.491 | -0.846 | 26 |
| 1 | level | 1800 | 20.9 | 19.1 | 29.8 | -0.328 | -0.622 to -0.044 | -2.248 | -0.053 | -0.275 | -0.951 to 0.337 | -0.652 | -0.252 | -0.264 | -0.11 | 28 |
| 1 | 1.0 | 1805 | 34.7 | 32.5 | 50 | -0.616 | -0.833 to -0.469 | -6.574 | -0.453 | -0.163 | -0.457 to 0.206 | -0.787 | -0.492 | -0.443 | -0.727 | 40.8 |
| 1 | 1.5 | 1804 | 29.8 | 27.7 | 40 | -0.589 | -0.805 to -0.436 | -6.054 | -0.398 | -0.191 | -0.5 to 0.187 | -0.778 | -0.463 | -0.427 | -0.67 | 35.7 |
| 1 | 2.0 | 1803 | 26.2 | 24.3 | 33.3 | -0.553 | -0.763 to -0.397 | -5.889 | -0.341 | -0.212 | -0.532 to 0.156 | -0.751 | -0.445 | -0.357 | -0.639 | 31.7 |
| 1 | 3.0 | 1801 | 21.2 | 19.3 | 25 | -0.502 | -0.711 to -0.34 | -5.321 | -0.266 | -0.236 | -0.547 to 0.152 | -0.751 | -0.349 | -0.327 | -0.559 | 26.5 |
| 1.25 | level | 1883 | 24.2 | 22.3 | 33.8 | -0.35 | -0.573 to -0.141 | -3.216 | -0.083 | -0.266 | -0.806 to 0.206 | -0.48 | -0.583 | -0.022 | -0.314 | 33.3 |
| 1.25 | 1.0 | 1888 | 37 | 34.8 | 50 | -0.577 | -0.696 to -0.465 | -9.793 | -0.385 | -0.192 | -0.403 to 0.086 | -0.66 | -0.551 | -0.542 | -0.547 | 44.3 |
| 1.25 | 1.5 | 1886 | 31.4 | 29.4 | 40 | -0.541 | -0.668 to -0.426 | -8.696 | -0.326 | -0.215 | -0.43 to 0.061 | -0.635 | -0.532 | -0.468 | -0.521 | 38.8 |
| 1.25 | 2.0 | 1883 | 27.8 | 25.8 | 33.3 | -0.499 | -0.626 to -0.379 | -7.864 | -0.286 | -0.213 | -0.422 to 0.07 | -0.605 | -0.483 | -0.436 | -0.46 | 34.7 |
| 1.25 | 3.0 | 1881 | 23.1 | 21.2 | 25 | -0.416 | -0.554 to -0.283 | -6.031 | -0.226 | -0.189 | -0.404 to 0.098 | -0.582 | -0.39 | -0.326 | -0.35 | 30.4 |

### the break close, a market, W0

| Stop | Target | Trades | Win rate | Wilson low | Break even | R a trade | Interval | t | Random entry | Difference | Interval | 2022 | 2023 | 2024 | 2025 | Win rate on continuation days |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| 0.75 | level | 3263 | 40 | 38.4 | 38.6 | -0.019 | -0.136 to 0.086 | -0.342 | -0.082 | 0.063 | -0.036 to 0.164 | -0.06 | -0.048 | 0.092 | -0.066 | 49.1 |
| 0.75 | 1.0 | 3271 | 52.5 | 50.8 | 50 | -0.134 | -0.227 to -0.057 | -3.074 | -0.183 | 0.05 | -0.029 to 0.123 | -0.091 | -0.121 | -0.108 | -0.221 | 60.3 |
| 0.75 | 1.5 | 3266 | 44.4 | 42.7 | 40 | -0.087 | -0.189 to -0.003 | -1.812 | -0.15 | 0.064 | -0.017 to 0.141 | -0.062 | -0.081 | -0.021 | -0.189 | 53.4 |
| 0.75 | 2.0 | 3261 | 39.4 | 37.7 | 33.3 | -0.025 | -0.13 to 0.064 | -0.51 | -0.123 | 0.099 | 0.012 to 0.182 | -0.04 | -0.011 | 0.078 | -0.134 | 47.9 |
| 0.75 | 3.0 | 3252 | 31.6 | 30 | 25 | 0.048 | -0.066 to 0.155 | 0.856 | -0.083 | 0.131 | 0.039 to 0.222 | -0.028 | 0.008 | 0.239 | -0.033 | 38.2 |
| 1 | level | 3253 | 40.8 | 39.1 | 40 | -0.013 | -0.1 to 0.074 | -0.301 | -0.066 | 0.053 | -0.029 to 0.13 | -0.082 | -0.031 | 0.074 | -0.016 | 49.9 |
| 1 | 1.0 | 3264 | 51.4 | 49.7 | 50 | -0.097 | -0.173 to -0.032 | -2.664 | -0.139 | 0.043 | -0.022 to 0.103 | -0.062 | -0.076 | -0.073 | -0.181 | 60.4 |
| 1 | 1.5 | 3255 | 43.7 | 42.1 | 40 | -0.041 | -0.119 to 0.036 | -1.035 | -0.11 | 0.069 | -0.003 to 0.134 | -0.063 | -0.025 | 0.029 | -0.11 | 52.8 |
| 1 | 2.0 | 3248 | 38.2 | 36.6 | 33.3 | 0.009 | -0.08 to 0.089 | 0.199 | -0.089 | 0.098 | 0.023 to 0.167 | -0.041 | 0.014 | 0.103 | -0.045 | 46.1 |
| 1 | 3.0 | 3236 | 29 | 27.4 | 25 | 0.008 | -0.094 to 0.108 | 0.157 | -0.06 | 0.068 | -0.012 to 0.151 | -0.096 | 0.016 | 0.127 | -0.017 | 34.9 |
| 1.25 | level | 3244 | 42.1 | 40.5 | 40 | -0.003 | -0.082 to 0.075 | -0.067 | -0.073 | 0.069 | 0.004 to 0.138 | -0.112 | 0.011 | 0.104 | -0.015 | 50.9 |
| 1.25 | 1.0 | 3260 | 52 | 50.2 | 50 | -0.066 | -0.131 to -0.006 | -2.088 | -0.117 | 0.051 | -0.002 to 0.1 | -0.072 | -0.062 | -0.017 | -0.117 | 61.3 |
| 1.25 | 1.5 | 3246 | 43.7 | 42 | 40 | -0.02 | -0.093 to 0.047 | -0.567 | -0.1 | 0.08 | 0.02 to 0.135 | -0.072 | -0.006 | 0.07 | -0.075 | 51.7 |
| 1.25 | 2.0 | 3232 | 37.3 | 35.7 | 33.3 | 0.003 | -0.082 to 0.078 | 0.078 | -0.085 | 0.088 | 0.026 to 0.149 | -0.078 | 0.008 | 0.128 | -0.048 | 44 |
| 1.25 | 3.0 | 3220 | 28.4 | 26.9 | 25 | -0.004 | -0.102 to 0.091 | -0.083 | -0.06 | 0.053 | -0.019 to 0.124 | -0.138 | 0.012 | 0.14 | -0.031 | 34 |

### the return to the level after the break, W0

| Stop | Target | Trades | Win rate | Wilson low | Break even | R a trade | Interval | t | Random entry | Difference | Interval | 2022 | 2023 | 2024 | 2025 | Win rate on continuation days |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| 0.75 | level | 1682 | 24.4 | 22.4 | 35.4 | -0.254 | -0.514 to -0.043 | -2.071 | -0.162 | -0.092 | -0.385 to 0.285 | -0.563 | -0.17 | 0.018 | -0.251 | 35.1 |
| 0.75 | 1.0 | 1687 | 40.1 | 37.8 | 50 | -0.495 | -0.734 to -0.347 | -4.979 | -0.44 | -0.052 | -0.359 to 0.42 | -0.615 | -0.466 | -0.34 | -0.54 | 51.8 |
| 0.75 | 1.5 | 1685 | 33.8 | 31.6 | 40 | -0.458 | -0.683 to -0.304 | -4.636 | -0.397 | -0.06 | -0.368 to 0.45 | -0.569 | -0.402 | -0.322 | -0.526 | 45.1 |
| 0.75 | 2.0 | 1684 | 30 | 27.8 | 33.3 | -0.414 | -0.643 to -0.253 | -4.157 | -0.372 | -0.044 | -0.355 to 0.407 | -0.544 | -0.355 | -0.273 | -0.47 | 40.9 |
| 0.75 | 3.0 | 1683 | 24.7 | 22.7 | 25 | -0.33 | -0.56 to -0.154 | -3.196 | -0.308 | -0.024 | -0.346 to 0.465 | -0.477 | -0.314 | -0.168 | -0.335 | 34.8 |
| 1 | level | 1790 | 27.2 | 25.2 | 40 | -0.091 | -0.229 to 0.074 | -1.192 | -0.151 | 0.057 | -0.174 to 0.335 | -0.329 | 0.067 | 0.042 | -0.108 | 37.9 |
| 1 | 1.0 | 1794 | 40.5 | 38.2 | 50 | -0.303 | -0.356 to -0.244 | -10.516 | -0.332 | 0.029 | -0.163 to 0.356 | -0.313 | -0.264 | -0.237 | -0.402 | 52.9 |
| 1 | 1.5 | 1794 | 34.4 | 32.2 | 40 | -0.262 | -0.327 to -0.192 | -7.737 | -0.296 | 0.031 | -0.164 to 0.371 | -0.294 | -0.217 | -0.174 | -0.361 | 45.8 |
| 1 | 2.0 | 1792 | 30.2 | 28.1 | 33.3 | -0.219 | -0.293 to -0.149 | -5.914 | -0.254 | 0.032 | -0.169 to 0.361 | -0.26 | -0.221 | -0.099 | -0.288 | 41.1 |
| 1 | 3.0 | 1788 | 23.9 | 22 | 25 | -0.18 | -0.273 to -0.089 | -3.895 | -0.204 | 0.021 | -0.198 to 0.342 | -0.274 | -0.133 | -0.044 | -0.254 | 33 |
| 1.25 | level | 1855 | 30.2 | 28.1 | 40 | -0.21 | -0.32 to -0.099 | -3.586 | -0.163 | -0.048 | -0.228 to 0.153 | -0.191 | -0.164 | -0.153 | -0.341 | 40.8 |
| 1.25 | 1.0 | 1861 | 42.6 | 40.4 | 50 | -0.319 | -0.391 to -0.248 | -8.622 | -0.288 | -0.032 | -0.197 to 0.234 | -0.228 | -0.284 | -0.339 | -0.449 | 54.2 |
| 1.25 | 1.5 | 1858 | 36.3 | 34.2 | 40 | -0.268 | -0.346 to -0.188 | -6.691 | -0.256 | -0.013 | -0.183 to 0.264 | -0.2 | -0.247 | -0.261 | -0.382 | 46.7 |
| 1.25 | 2.0 | 1854 | 31.3 | 29.3 | 33.3 | -0.241 | -0.331 to -0.153 | -5.345 | -0.226 | -0.017 | -0.186 to 0.249 | -0.154 | -0.21 | -0.249 | -0.374 | 40.8 |
| 1.25 | 3.0 | 1853 | 25.5 | 23.6 | 25 | -0.166 | -0.261 to -0.062 | -3.231 | -0.187 | 0.021 | -0.159 to 0.297 | -0.155 | -0.102 | -0.09 | -0.327 | 34 |

## The decision rule at the touch

The buckets that count: Touch minutes into London: over 120. The rule: that bucket says continuation, the rest says reversal.

| Year | Events | Named continuation | Rule right | Always the more common kind |
|---|---|---|---|---|
| 2022 | 1132 | 233 | 63.3 | 53.3 |
| 2023 | 1133 | 242 | 64.2 | 52.3 |
| 2024 | 1163 | 239 | 60.2 | 50.6 |
| 2025 | 1066 | 239 | 61 | 50.9 |
| all | 4494 | 953 | 62.1 | 51 |

### The continuation trade inside Touch minutes into London: over 120

0 of 120 variants pass the screen, 0 pass the gate.

| Moment | Entry | Stop | Target | Trades | Win rate | Break even | R a trade | Interval | t | Random entry | Difference | Interval | 2022 | 2023 | 2024 | 2025 |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| first close | close | 1 | level | 681 | 45.4 | 40 | 0.211 | -0.095 to 0.603 | 1.179 | -0.034 | 0.253 | -0.026 to 0.691 | 0.221 | -0.145 | -0.066 | 0.793 |
| first close | close | 1 | 1.0 | 682 | 57 | 50 | -0.039 | -0.174 to 0.085 | -0.6 | -0.149 | 0.117 | 0.029 to 0.206 | 0.011 | -0.073 | -0.075 | -0.02 |
| first close | close | 1 | 1.5 | 680 | 48.8 | 40 | 0.022 | -0.121 to 0.167 | 0.296 | -0.093 | 0.122 | 0.019 to 0.227 | 0.045 | -0.008 | -0.019 | 0.066 |
| first close | close | 1 | 2.0 | 678 | 42.6 | 33.3 | 0.071 | -0.099 to 0.243 | 0.819 | -0.049 | 0.127 | 0.01 to 0.248 | 0.019 | 0.007 | 0.089 | 0.161 |
| first close | close | 1 | 3.0 | 678 | 33.3 | 25 | 0.113 | -0.083 to 0.31 | 1.131 | 0.048 | 0.07 | -0.063 to 0.196 | 0.128 | 0.031 | 0.122 | 0.167 |
| first close | line | 1 | level | 273 | 22.7 | 31.1 | -0.114 | -1.111 to 1.16 | -0.198 | -0.049 | -0.065 | -1.018 to 1.187 | -0.761 | 0.79 | -0.87 | 0.273 |
| first close | line | 1 | 1.0 | 274 | 37.6 | 50 | -0.741 | -1.269 to -0.374 | -3.224 | -0.349 | -0.392 | -0.782 to -0.1 | -0.67 | -0.588 | -0.348 | -1.294 |
| first close | line | 1 | 1.5 | 273 | 31.9 | 40 | -0.79 | -1.331 to -0.355 | -3.096 | -0.298 | -0.491 | -0.914 to -0.14 | -0.71 | -0.504 | -0.755 | -1.158 |
| first close | line | 1 | 2.0 | 272 | 27.9 | 33.3 | -0.759 | -1.372 to -0.332 | -2.885 | -0.252 | -0.506 | -0.956 to -0.135 | -0.722 | -0.5 | -0.699 | -1.084 |
| first close | line | 1 | 3.0 | 272 | 22.1 | 25 | -0.715 | -1.251 to -0.256 | -2.764 | -0.144 | -0.571 | -1.023 to -0.181 | -0.815 | -0.253 | -0.779 | -1.002 |
| break | close | 1 | level | 392 | 45.7 | 40 | 0.145 | -0.034 to 0.329 | 1.569 | 0.084 | 0.06 | -0.084 to 0.197 | 0.179 | 0.088 | 0.222 | 0.097 |
| break | close | 1 | 1.0 | 392 | 55.6 | 50 | -0.003 | -0.133 to 0.124 | -0.046 | -0.049 | 0.046 | -0.057 to 0.148 | -0.027 | 0.052 | 0.037 | -0.065 |
| break | close | 1 | 1.5 | 392 | 47.4 | 40 | 0.055 | -0.109 to 0.205 | 0.689 | -0.019 | 0.073 | -0.043 to 0.189 | 0.014 | 0.04 | 0.205 | -0.022 |
| break | close | 1 | 2.0 | 392 | 43.1 | 33.3 | 0.162 | -0.024 to 0.342 | 1.766 | 0.012 | 0.148 | -0.001 to 0.291 | 0.057 | 0.17 | 0.309 | 0.127 |
| break | close | 1 | 3.0 | 392 | 30.6 | 25 | 0.08 | -0.156 to 0.303 | 0.686 | 0.04 | 0.035 | -0.118 to 0.196 | 0.044 | 0.026 | 0.335 | -0.059 |
| break | line | 1 | level | 157 | 31.8 | 40 | 0.399 | -0.428 to 1.712 | 0.693 | -0.077 | 0.476 | -0.331 to 1.776 | -0.41 | 2.011 | 0.219 | -0.239 |
| break | line | 1 | 1.0 | 157 | 45.9 | 50 | -0.244 | -0.458 to -0.035 | -2.243 | -0.102 | -0.142 | -0.383 to 0.073 | -0.349 | -0.174 | 0.056 | -0.448 |
| break | line | 1 | 1.5 | 157 | 38.9 | 40 | -0.193 | -0.445 to 0.032 | -1.584 | -0.019 | -0.174 | -0.431 to 0.078 | -0.369 | -0.125 | 0.177 | -0.38 |
| break | line | 1 | 2.0 | 157 | 36.3 | 33.3 | -0.082 | -0.362 to 0.2 | -0.575 | -0.015 | -0.067 | -0.362 to 0.224 | -0.269 | -0.093 | 0.42 | -0.282 |
| break | line | 1 | 3.0 | 157 | 25.5 | 25 | -0.192 | -0.514 to 0.15 | -1.147 | 0.01 | -0.202 | -0.547 to 0.159 | -0.699 | 0.151 | 0.251 | -0.37 |

Every variant with its years is in `%LOCALAPPDATA%/nexus-trading-indicator/idea-01/learning/cont-report.json`.
