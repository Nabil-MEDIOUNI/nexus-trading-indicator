# Idea 3, phase 3: the scoreboard

Written by `node cockpit/research/ideas/idea-03/scoreboard.js` on the trades of `play3.py` (play_strict), 2019 to 7 November 2026. Accounts in real order: the day stops after a 1 percent loss, +10 percent passes, -6 percent fails. Locked: the trader's 52 locked winners on the Reviews page found by the setup (same coin, day and side, filled within 30 minutes of the trader's entry). The rules are in `rules.md` 2026-11-08 10:15.

| Setup | Trades | A year | Win rate | Median target | R a trade | Accounts at 1 percent | Accounts at 0.5 percent | Longest losing streak | Closed within 5 min | Within 15 min | Alert to fill (min) | In the trade (min) | Years above 0R | Locked trades found |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| B0 | 3801 | 484 | 33.7 | 1.524R | -0.086 | 38 passed, 51 failed | 12 passed, 23 failed | 22 | 8.5 | 21.3 | 57 | 55 | 2 of 8 | 17 of 23, Claude's 1 of 29 |
| B0RD | 238 | 30 | 44.1 | 1.526R | 0.167 | 4 passed, 0 failed | 2 passed, 0 failed | 9 | 5.9 | 17.6 | 51 | 61 | 6 of 8 | 1 of 23, Claude's 0 of 29 |
| BOOKF1 | 1332 | 170 | 46.1 | 2R | 0.272 | 41 passed, 9 failed | 19 passed, 1 failed | 10 | 2.3 | 10.1 | 30 | 79 | 8 of 8 | 5 of 23, Claude's 4 of 29 |
| BOOKF2 | 1301 | 166 | 46.1 | 2R | 0.28 | 40 passed, 7 failed | 19 passed, 1 failed | 10 | 2.6 | 10.7 | 30 | 77 | 8 of 8 | 4 of 23, Claude's 4 of 29 |
| BOOKF3 | 5396 | 687 | 40.6 | 1.5R | 0.018 | 67 passed, 28 failed | 26 passed, 6 failed | 18 | 1.2 | 6.6 | 47 | 104 | 6 of 8 | 18 of 23, Claude's 6 of 29 |
| BOOKR | 1276 | 163 | 46.5 | 2R | 0.29 | 41 passed, 9 failed | 18 passed, 0 failed | 10 | 2.4 | 10.6 | 30 | 77 | 8 of 8 | 4 of 23, Claude's 3 of 29 |
| BOOKW | 1111 | 141 | 48.2 | 1.5R | 0.198 | 25 passed, 4 failed | 12 passed, 1 failed | 11 | 3 | 12 | 35 | 69 | 7 of 8 | 4 of 23, Claude's 5 of 29 |
| C1 | 703 | 90 | 43.8 | 2R | 0.175 | 20 passed, 6 failed | 7 passed, 2 failed | 11 | 23.3 | 43.7 | 4 | 22 | 7 of 8 | 0 of 23, Claude's 2 of 29 |
| C4a | 700 | 89 | 42.7 | 2R | 0.259 | 23 passed, 2 failed | 10 passed, 1 failed | 13 | 2 | 11.4 | 4 | 80 | 7 of 8 | 0 of 23, Claude's 2 of 29 |
| C4b | 506 | 64 | 49.6 | 1.5R | 0.216 | 13 passed, 2 failed | 6 passed, 0 failed | 9 | 6.9 | 23.9 | 4 | 46 | 8 of 8 | 0 of 23, Claude's 2 of 29 |
| C5 | 320 | 41 | 50.3 | 2R | 0.485 | 15 passed, 0 failed | 7 passed, 0 failed | 7 | 1.9 | 11.6 | 4 | 73 | 8 of 8 | 0 of 23, Claude's 0 of 29 |
| CB15 | 5675 | 723 | 40.9 | 1.5R | -0.006 | 64 passed, 27 failed | 27 passed, 10 failed | 20 | 2.4 | 9.3 | 22 | 103 | 5 of 8 | 0 of 23, Claude's 15 of 29 |
| CB15K | 131 | 17 | 50.4 | 1.5R | 0.223 | 3 passed, 0 failed | 1 passed, 0 failed | 6 | 1.5 | 8.4 | 30 | 120 | 5 of 8 | 0 of 23, Claude's 0 of 29 |
| CB2 | 5653 | 720 | 34.6 | 2R | 0.008 | 82 passed, 37 failed | 33 passed, 11 failed | 21 | 1.6 | 7.1 | 22 | 128 | 6 of 8 | 0 of 23, Claude's 15 of 29 |
| CB2K | 111 | 14 | 46.8 | 2R | 0.363 | 4 passed, 1 failed | 2 passed, 0 failed | 6 | 0 | 8.1 | 30 | 142 | 4 of 8 | 0 of 23, Claude's 0 of 29 |
| CX15 | 6331 | 806 | 43.4 | 1.5R | 0.049 | 91 passed, 34 failed | 37 passed, 10 failed | 18 | 3.6 | 14.2 | 4 | 67 | 6 of 8 | 0 of 23, Claude's 21 of 29 |
| CX15K | 336 | 43 | 50.9 | 1.5R | 0.236 | 9 passed, 1 failed | 4 passed, 0 failed | 11 | 3 | 14.6 | 5 | 65 | 5 of 8 | 0 of 23, Claude's 2 of 29 |
| CX2 | 6313 | 804 | 36.4 | 2R | 0.054 | 104 passed, 37 failed | 48 passed, 18 failed | 26 | 2.2 | 10.7 | 4 | 86 | 6 of 8 | 0 of 23, Claude's 21 of 29 |
| CX2K | 593 | 76 | 42.3 | 2R | 0.24 | 17 passed, 2 failed | 8 passed, 1 failed | 13 | 2.2 | 12.5 | 4 | 83 | 4 of 8 | 0 of 23, Claude's 2 of 29 |
| D1 | 6133 | 781 | 40.1 | 1.5R | 0.005 | 60 passed, 33 failed | 22 passed, 14 failed | 17 | 4.4 | 13.7 | 23 | 80 | 5 of 8 | 9 of 23, Claude's 14 of 29 |
| D2 | 6115 | 779 | 35.6 | 2R | 0.019 | 73 passed, 36 failed | 29 passed, 16 failed | 18 | 3.7 | 11.9 | 23 | 94 | 6 of 8 | 9 of 23, Claude's 14 of 29 |
| D3 | 6913 | 880 | 42.5 | 1.5R | 0.041 | 84 passed, 28 failed | 38 passed, 16 failed | 17 | 4.3 | 15.6 | 5 | 63 | 6 of 8 | 5 of 23, Claude's 21 of 29 |
| G1 | 571 | 73 | 41.5 | 2R | 0.173 | 14 passed, 5 failed | 5 passed, 1 failed | 11 | 3.7 | 12.4 | 44 | 63 | 6 of 8 | 3 of 23, Claude's 3 of 29 |
| G1A15 | 554 | 71 | 43 | 1.5R | 0.061 | 6 passed, 1 failed | 2 passed, 0 failed | 10 | 0.4 | 2.7 | 44 | 206 | 5 of 8 | 2 of 23, Claude's 3 of 29 |
| G1A2 | 547 | 70 | 36 | 2R | 0.067 | 8 passed, 5 failed | 3 passed, 1 failed | 13 | 0.2 | 2 | 44 | 265 | 5 of 8 | 2 of 23, Claude's 3 of 29 |
| G1AL | 558 | 71 | 43.5 | 1.5R | 0.061 | 8 passed, 4 failed | 2 passed, 0 failed | 10 | 0.4 | 2.3 | 44 | 212 | 6 of 8 | 2 of 23, Claude's 3 of 29 |
| R15 | 2092 | 266 | 37 | 2R | 0.046 | 40 passed, 16 failed | 16 passed, 8 failed | 17 | 2.9 | 10.3 | 85 | 69 | 4 of 8 | 3 of 23, Claude's 5 of 29 |
| R15K | 440 | 56 | 40.5 | 2R | 0.153 | 10 passed, 2 failed | 3 passed, 0 failed | 13 | 3.4 | 11.8 | 49 | 65 | 4 of 8 | 1 of 23, Claude's 0 of 29 |
| RVL | 3437 | 438 | 35.3 | 1.456R | -0.147 | 33 passed, 40 failed | 7 passed, 11 failed | 21 | 3.6 | 12.5 | 57 | 83 | 0 of 8 | 14 of 23, Claude's 1 of 29 |
| RVLK | 273 | 35 | 37.7 | 1.431R | -0.024 | 2 passed, 4 failed | 0 passed, 1 failed | 12 | 2.6 | 11.4 | 51 | 90 | 2 of 8 | 1 of 23, Claude's 0 of 29 |
| RVM | 5012 | 638 | 40.6 | 1.446R | -0.024 | 62 passed, 34 failed | 20 passed, 10 failed | 19 | 0.8 | 5.4 | 48 | 116 | 4 of 8 | 18 of 23, Claude's 6 of 29 |
| RVM10 | 5044 | 642 | 48.5 | 1R | -0.041 | 38 passed, 22 failed | 10 passed, 7 failed | 19 | 1.3 | 7.7 | 48 | 87 | 1 of 8 | 19 of 23, Claude's 6 of 29 |
| RVM10K | 242 | 31 | 58.7 | 1R | 0.168 | 4 passed, 0 failed | 2 passed, 0 failed | 8 | 0.8 | 6.2 | 41 | 89 | 4 of 8 | 1 of 23, Claude's 1 of 29 |
| RVM12 | 5029 | 640 | 44.3 | 1.2R | -0.039 | 48 passed, 26 failed | 15 passed, 10 failed | 19 | 1 | 6.1 | 48 | 101 | 2 of 8 | 18 of 23, Claude's 6 of 29 |
| RVM12K | 241 | 31 | 52.7 | 1.2R | 0.154 | 4 passed, 0 failed | 2 passed, 0 failed | 8 | 0.4 | 4.1 | 41 | 110 | 4 of 8 | 1 of 23, Claude's 1 of 29 |
| RVMK | 241 | 31 | 50.6 | 1.378R | 0.201 | 6 passed, 1 failed | 2 passed, 0 failed | 8 | 0 | 4.1 | 41 | 122 | 4 of 8 | 1 of 23, Claude's 1 of 29 |
