# Idea 1, round 22: the 5m reversal works in stretches

Written by `node cockpit/research/ideas/idea-01/stretch.js` (rules.md 2026-11-08 19:53). The stretch read only from 5m reversal trades that closed before the fill. R1: the last 20 closed sum above 0R. R2: the last 50. D1: one of the same session already won. 18 tries.

| Setup, days, rule | 2019 to 2021 | 2022 to Nov 2025 | The last year | Every year: a year, win rate, R, accounts | Holds | Locked winners found |
|---|---|---|---|---|---|---|
| RVM12 (1.2R), every day, every trade | 1352, 44.5 percent, -0.038R | 2885, 44.2 percent, -0.039R | 792, 44.3 percent, -0.039R | 641, 44.3, -0.039, 48 passed, 26 failed |  | 17 of 23 |
| RVM12 (1.2R), every day, R1 | 479, 43.4 percent, -0.059R | 1261, 43.6 percent, -0.051R | 334, 44.6 percent, -0.033R | 264, 43.7, -0.050, 18 passed, 7 failed | no | 17 of 23 |
| RVM12 (1.2R), every day, R2 | 508, 39.8 percent, -0.144R | 1220, 42.7 percent, -0.070R | 307, 47.9 percent, +0.037R | 259, 42.8, -0.072, 16 passed, 13 failed | no | 17 of 23 |
| RVM12 (1.2R), every day, D1 | 118, 52.5 percent, +0.140R | 260, 46.9 percent, +0.019R | 89, 48.3 percent, +0.049R | 59, 48.6, 0.055, 5 passed, 0 failed | yes | 0 of 23 |
| RVM12 (1.2R), straight days, every trade | 1071, 44.5 percent, -0.039R | 2317, 43.6 percent, -0.052R | 615, 43.3 percent, -0.064R | 510, 43.8, -0.050, 38 passed, 23 failed |  | 12 of 23 |
| RVM12 (1.2R), straight days, R1 | 376, 46.3 percent, +0.002R | 1012, 42.7 percent, -0.072R | 264, 44.7 percent, -0.034R | 210, 43.8, -0.049, 16 passed, 8 failed | no | 12 of 23 |
| RVM12 (1.2R), straight days, R2 | 385, 41.6 percent, -0.106R | 988, 42.5 percent, -0.076R | 237, 46.8 percent, +0.010R | 205, 42.9, -0.071, 12 passed, 10 failed | no | 12 of 23 |
| RVM12 (1.2R), straight days, D1 | 74, 54.1 percent, +0.176R | 167, 46.7 percent, +0.007R | 52, 50.0 percent, +0.082R | 37, 49.1, 0.063, 3 passed, 0 failed | yes | 0 of 23 |
| RVM10 (1R), every day, every trade | 1357, 48.8 percent, -0.039R | 2894, 48.5 percent, -0.040R | 793, 48.2 percent, -0.049R | 643, 48.5, -0.041, 38 passed, 22 failed |  | 19 of 23 |
| RVM10 (1R), every day, R1 | 465, 48.4 percent, -0.048R | 1253, 47.7 percent, -0.054R | 310, 49.7 percent, -0.018R | 258, 48.2, -0.047, 13 passed, 7 failed | no | 19 of 23 |
| RVM10 (1R), every day, R2 | 456, 43.2 percent, -0.152R | 1149, 47.6 percent, -0.057R | 288, 51.7 percent, +0.024R | 241, 47.2, -0.067, 12 passed, 12 failed | no | 19 of 23 |
| RVM10 (1R), every day, D1 | 153, 56.9 percent, +0.121R | 344, 50.0 percent, -0.014R | 107, 47.7 percent, -0.059R | 77, 51.3, 0.012, 6 passed, 2 failed | no | 0 of 23 |
| RVM10 (1R), straight days, every trade | 1074, 49.1 percent, -0.035R | 2321, 47.9 percent, -0.054R | 616, 46.9 percent, -0.076R | 511, 48.0, -0.052, 27 passed, 16 failed |  | 14 of 23 |
| RVM10 (1R), straight days, R1 | 360, 50.8 percent, -0.000R | 985, 46.9 percent, -0.071R | 247, 49.0 percent, -0.034R | 203, 48.1, -0.050, 9 passed, 5 failed | no | 14 of 23 |
| RVM10 (1R), straight days, R2 | 360, 45.6 percent, -0.105R | 923, 47.2 percent, -0.066R | 222, 50.5 percent, -0.005R | 192, 47.3, -0.066, 8 passed, 7 failed | no | 14 of 23 |
| RVM10 (1R), straight days, D1 | 99, 58.6 percent, +0.156R | 230, 51.3 percent, +0.006R | 60, 48.3 percent, -0.050R | 50, 52.7, 0.036, 5 passed, 2 failed | no | 0 of 23 |
| RVM (the nearest level), every day, every trade | 1337, 40.4 percent, -0.034R | 2883, 40.6 percent, -0.023R | 792, 40.8 percent, -0.009R | 638, 40.6, -0.024, 62 passed, 34 failed |  | 17 of 23 |
| RVM (the nearest level), every day, R1 | 576, 39.9 percent, -0.033R | 1399, 41.0 percent, -0.016R | 365, 43.0 percent, +0.043R | 298, 41.0, -0.011, 27 passed, 10 failed | no | 17 of 23 |
| RVM (the nearest level), every day, R2 | 533, 35.1 percent, -0.175R | 1360, 39.6 percent, -0.047R | 304, 42.4 percent, +0.052R | 280, 38.9, -0.064, 22 passed, 20 failed | no | 17 of 23 |
| RVM (the nearest level), every day, D1 | 88, 50.0 percent, +0.179R | 203, 40.4 percent, -0.019R | 63, 49.2 percent, +0.154R | 45, 44.4, 0.061, 6 passed, 2 failed | no | 0 of 23 |
| RVM (the nearest level), straight days, every trade | 1056, 40.0 percent, -0.043R | 2316, 39.9 percent, -0.033R | 615, 39.8 percent, -0.033R | 508, 39.9, -0.036, 42 passed, 20 failed |  | 12 of 23 |
| RVM (the nearest level), straight days, R1 | 440, 40.7 percent, -0.013R | 1103, 40.5 percent, -0.020R | 283, 41.3 percent, +0.000R | 233, 40.7, -0.015, 18 passed, 6 failed | no | 12 of 23 |
| RVM (the nearest level), straight days, R2 | 412, 35.2 percent, -0.163R | 1100, 38.7 percent, -0.062R | 234, 40.2 percent, -0.007R | 222, 38.1, -0.079, 18 passed, 20 failed | no | 12 of 23 |
| RVM (the nearest level), straight days, D1 | 53, 45.3 percent, +0.082R | 131, 40.5 percent, -0.016R | 29, 55.2 percent, +0.345R | 27, 43.7, 0.057, 1 passed, 0 failed | no | 0 of 23 |
