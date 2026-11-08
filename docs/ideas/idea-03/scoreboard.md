# Idea 3, phase 3: the scoreboard

Written by `node cockpit/research/ideas/idea-03/scoreboard.js` on the trades of `play3.py` (play_strict), 2019 to 7 November 2026. Accounts in real order: the day stops after a 1 percent loss, +10 percent passes, -6 percent fails. Locked: the trader's 30 locked winners on the Reviews page found by the setup (same coin, day and side, filled within 30 minutes of the trader's entry). The rules are in `rules.md` 2026-11-08 10:15.

| Setup | Trades | A year | Win rate | Median target | R a trade | Accounts at 1 percent | Accounts at 0.5 percent | Longest losing streak | Closed within 5 min | Within 15 min | Alert to fill (min) | In the trade (min) | Years above 0R | Locked trades found |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| B0 | 3801 | 484 | 33.7 | 1.524R | -0.086 | 38 passed, 51 failed | 12 passed, 23 failed | 22 | 8.5 | 21.3 | 57 | 55 | 2 of 8 | 17 of 23, Claude's 1 of 7 |
| C1 | 703 | 90 | 43.8 | 2R | 0.175 | 20 passed, 6 failed | 7 passed, 2 failed | 11 | 23.3 | 43.7 | 4 | 22 | 7 of 8 | 0 of 23, Claude's 0 of 7 |
| C4a | 700 | 89 | 42.7 | 2R | 0.259 | 23 passed, 2 failed | 10 passed, 1 failed | 13 | 2 | 11.4 | 4 | 80 | 7 of 8 | 0 of 23, Claude's 0 of 7 |
| C4b | 506 | 64 | 49.6 | 1.5R | 0.216 | 13 passed, 2 failed | 6 passed, 0 failed | 9 | 6.9 | 23.9 | 4 | 46 | 8 of 8 | 0 of 23, Claude's 0 of 7 |
| C5 | 320 | 41 | 50.3 | 2R | 0.485 | 15 passed, 0 failed | 7 passed, 0 failed | 7 | 1.9 | 11.6 | 4 | 73 | 8 of 8 | 0 of 23, Claude's 0 of 7 |
| G1 | 571 | 73 | 41.5 | 2R | 0.173 | 14 passed, 5 failed | 5 passed, 1 failed | 11 | 3.7 | 12.4 | 44 | 63 | 6 of 8 | 3 of 23, Claude's 1 of 7 |
| CX15 | 982 | 125 | 43 | 1.5R | 0.041 | 9 passed, 5 failed | 5 passed, 3 failed | 13 | 2.4 | 11.2 | 4 | 78 | 1 of 8 | 0 of 23, Claude's 6 of 7 |
| CX2 | 981 | 125 | 35.8 | 2R | 0.037 | 11 passed, 7 failed | 4 passed, 2 failed | 23 | 1.4 | 8.8 | 4 | 100 | 1 of 8 | 0 of 23, Claude's 6 of 7 |
