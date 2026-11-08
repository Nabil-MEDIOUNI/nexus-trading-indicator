# Idea 1, phase 8: round-p8-1

Written by `node cockpit/research/ideas/idea-01/read8.js round-p8-1` from `screen.js` (rules.md 2026-11-08 14:13). Plays: 12756 reversal, 21730 continuation. 359 facts. 2,488,171 tries (a cell, a cell with a fact or a pair, for one test year).

## The choices against luck

A choice: a cell with one or two facts that reached the bar on the years before the test year. Luck: the same screen with the facts shuffled across the days of each year.

| Test year | Choices | Luck, mean of the shuffles | Luck, the most | Choices with 10 test trades or more | Of those at 55 percent or more in the test year | Their mean win rate in the test year |
|---|---|---|---|---|---|---|
| 2022 | 11389 | 10558 | 13245 | 11088 | 2243 | 47.4 |
| 2023 | 6890 | 6183 | 8598 | 6314 | 1781 | 48.9 |
| 2024 | 5957 | 4146 | 6672 | 4499 | 2128 | 54.0 |
| 2025 | 5700 | 3476 | 6081 | 4102 | 1471 | 49.1 |
| 2026 | 4171 | 3066 | 5899 | 2673 | 861 | 50.8 |

## The categories that held (47 stories, 208 variants)

55 percent or more in 4 of the 5 test years, each year with 5 trades or more, the test trades only.

| Entry | Facts | Stop | Target | Slop rule | Test trades | A year | Win rate | R a trade |
|---|---|---|---|---|---|---|---|---|
| the first 15m break with the push | London path=fake first and touch minutes into London=high | 1 ATR past the far side | first level | any risk | 77 | 16 | 71.4 | +0.370 |
| the first 15m break with the push | minutes from the touch=low | 0.25 ATR past the far side | first level | risk of 1 ATR or more | 65 | 13 | 67.7 | +0.468 |
| 5m close | 4h inGap=against | the extreme | 1R | risk of 1 ATR or more | 76 | 16 | 67.1 | +0.335 |
| the first 15m break with the push | 1h order block behindLink=none and minutes from the touch=low | 1 ATR past the far side | 1R | any risk | 44 | 9 | 65.9 | +0.295 |
| the first 15m break with the push | 1h liquidity ahead=middle and 15m order block ahead=middle | 125 percent of the far side | 1.5R | risk of 1 ATR or more | 35 | 7 | 65.7 | +0.627 |
| the first 15m break with the push | London path=fake first | beyond the nearest level | first level | risk of 0.5 ATR or more | 148 | 31 | 65.5 | +0.246 |
| the first 5m close beyond | coin=ALGO | beyond the nearest level | first level | any risk | 83 | 17 | 65.1 | +0.177 |
| the first 5m close beyond | 15m liquidity ahead=low | beyond the nearest level | 1R | risk of 1 ATR or more | 187 | 39 | 64.7 | +0.286 |
| 15m line | 15m liquidity behind=low | 50 percent of the sweep | first level | risk of 1 ATR or more | 48 | 10 | 64.6 | +0.339 |
| the first 5m break with the push | 5m swing=against and 5m lastBreak=CHoCH against | 0.25 ATR past the far side | 1.5R | any risk | 87 | 18 | 64.4 | +0.545 |
| the first 15m break with the push | coin=ALGO | beyond the nearest level | 1R | risk of 0.5 ATR or more | 101 | 21 | 64.4 | +0.284 |
| the first 15m close beyond | 15m liquidity ahead=low | 75 percent of the far side | 1R | risk of 1 ATR or more | 108 | 22 | 63.9 | +0.265 |
| the first 5m close beyond | 1h inGap=against | 0.25 ATR past the far side | 1.2R | risk of 0.5 ATR or more | 46 | 9 | 63.0 | +0.350 |
| the first 15m close beyond | coin=CRV | 75 percent of the far side | 1R | risk of 1 ATR or more | 72 | 15 | 62.5 | +0.202 |
| the first 15m break with the push | 1h liquidity ahead=middle | beyond the nearest level | 1R | risk of 1 ATR or more | 213 | 44 | 61.5 | +0.220 |
| the first 5m close beyond | 4h order block behindSide=against | 0.5 ATR past the far side | 1R | risk of 1 ATR or more | 111 | 23 | 61.3 | +0.218 |
| the first 15m close beyond | coin=ALGO | beyond the nearest level | first level | risk of 1 ATR or more | 92 | 19 | 60.9 | +0.200 |
| the first 5m close beyond | coin=CRV | beyond the nearest level | 1R | risk of 0.5 ATR or more | 134 | 28 | 60.4 | +0.138 |
| the first 5m close beyond | London path=fake first | beyond the nearest level | 1R | risk of 0.5 ATR or more | 303 | 62 | 60.4 | +0.197 |
| the first 15m break with the push | 15m liquidity ahead=low | beyond the nearest level | first level | any risk | 128 | 26 | 60.2 | +0.182 |
| the first 5m close beyond | 1h nearest gap=none | beyond the nearest level | first level | any risk | 65 | 13 | 60.0 | +0.128 |
| the first 5m close beyond | 1h nearest gap distance=none | beyond the nearest level | first level | any risk | 65 | 13 | 60.0 | +0.128 |
| the first 5m close beyond | coin=LINK | 75 percent of the far side | 1.2R | risk of 0.5 ATR or more | 182 | 38 | 59.9 | +0.260 |
| the first 5m close beyond | 1h legs size=low | 0.25 ATR past the far side | 1R | risk of 1 ATR or more | 620 | 128 | 58.5 | +0.133 |
| the first 15m close beyond | 4h order block inside=against | 125 percent of the far side | 1R | risk of 1 ATR or more | 578 | 119 | 58.3 | +0.144 |
| 15m close | 15m lastBreak=CHoCH against | the extreme | first level | risk of 1 ATR or more | 115 | 24 | 58.3 | +0.086 |
| the first 5m close beyond | 1h internal=with | 75 percent of the far side | 1R | risk of 1 ATR or more | 491 | 101 | 58.0 | +0.131 |
| the first 5m close beyond | 4h lastBreak=BOS with | 75 percent of the far side | 1R | risk of 0.5 ATR or more | 674 | 139 | 58.0 | +0.107 |
| the first 5m close beyond | 5m nearest gap=none | 0.5 ATR past the far side | 1R | risk of 1 ATR or more | 95 | 20 | 57.9 | +0.101 |
| the first 5m close beyond | 5m nearest gap distance=none | 0.5 ATR past the far side | 1R | risk of 1 ATR or more | 95 | 20 | 57.9 | +0.101 |
| the first 5m close beyond | 15m order block ahead=middle | 0.25 ATR past the far side | 1R | risk of 1 ATR or more | 448 | 92 | 57.8 | +0.136 |
| the first 5m close beyond | 1h liquidity ahead=low | 0.25 ATR past the far side | 1R | risk of 1 ATR or more | 383 | 79 | 57.7 | +0.130 |
| the first 5m close beyond | coin=ADA | 0.25 ATR past the far side | 1R | risk of 1 ATR or more | 165 | 34 | 57.6 | +0.112 |
| the first 5m close beyond | 5m liquidity behind=high | 75 percent of the far side | 1R | risk of 1 ATR or more | 126 | 26 | 57.1 | +0.118 |
| the first 5m close beyond | 4h swing=with | 75 percent of the far side | 1R | risk of 1 ATR or more | 415 | 86 | 57.1 | +0.109 |
| the first 15m break with the push | coin=LINK | 1 ATR past the far side | first level | any risk | 135 | 28 | 57.0 | +0.082 |
| the first 5m close beyond | 1d lastBreak=CHoCH with | 100 percent of the far side | 1R | risk of 1 ATR or more | 439 | 91 | 56.9 | +0.113 |
| the first 5m close beyond | 5m legs=with | beyond the nearest level | 1R | risk of 0.5 ATR or more | 217 | 45 | 56.7 | +0.104 |
| the first 5m close beyond | BTC 1H=with | 75 percent of the far side | 1R | risk of 1 ATR or more | 576 | 119 | 56.6 | +0.105 |
| the first 5m break with the push | coin=ALGO | 0.5 ATR past the far side | first level | any risk | 205 | 42 | 56.6 | +0.110 |
| the first 5m close beyond | London open position=low | beyond the nearest level | 1R | risk of 1 ATR or more | 812 | 167 | 56.4 | +0.114 |
| the first 5m close beyond | 4h ema=with | 75 percent of the far side | 1R | risk of 1 ATR or more | 510 | 105 | 56.3 | +0.098 |
| the first 5m close beyond | 1h order block behind=middle | 75 percent of the far side | 1R | risk of 0.5 ATR or more | 496 | 102 | 55.6 | +0.076 |
| the first 5m break with the push | 5m nearest gap=none | 1 ATR past the far side | near level | any risk | 106 | 22 | 53.8 | +0.269 |
| the first 5m break with the push | 5m nearest gap distance=none | 1 ATR past the far side | near level | any risk | 106 | 22 | 53.8 | +0.269 |
| the first 5m break with the push | 5m nearest gap=none and 5m nearest gap distance=none | 1 ATR past the far side | near level | any risk | 106 | 22 | 53.8 | +0.269 |
| the first 5m close beyond | 4h order block inside=against | 100 percent of the far side | 1R | risk of 1 ATR or more | 383 | 79 | 53.5 | +0.050 |

## The book of the categories that held (chosen by their test years, not a result)

3197 test trades (659 a year), 57.4 percent, +0.131R a trade. Accounts at 1 percent: 45 passed, 7 failed. At 0.5 percent: 23 passed, 0 failed.

The trader's locked winners found: 2 of 23. Claude's drawn winners found: 14 of 29. Found: the same coin, day and side, filled within 30 minutes of the locked entry, a winner.

## The honest book (nested walk-forward, rules.md 14:59)

The book above chooses its categories by their test years and is not a result. Here a category counts in a year only when it was chosen on the years before it and held 55 percent in two earlier test years or more.

| Book year | Choices taken | Trades | Win rate | R a trade |
|---|---|---|---|---|
| 2024 | 366 | 903 | 56.6 | +0.056 |
| 2025 | 890 | 1103 | 52.8 | -0.025 |
| 2026 | 1033 | 906 | 51.5 | -0.007 |

Together: 2912 trades (1022 a year over 2024 to 2026), 53.6 percent, +0.006R a trade. Accounts at 1 percent: 20 passed, 9 failed. At 0.5 percent: 9 passed, 6 failed. The trader's locked winners found: 2 of 23, Claude's 22 of 29.
