# Idea 1, round 11: the entry after the second sweep, near targets

Written by `node cockpit/research/ideas/idea-01/handcat.js --second` (rules.md 2026-11-08 17:17). After the change of character, price goes past the first sweep's extreme, then a 5m candle closes back past it: a market at that close, the stop 0.1 ATR past the second extreme, the trader's floor. 16 categories, 16 tries.

| Category | Years | Trades | A year | Win rate | Target in R | R a trade | Accounts at 1 percent | Closed within 5 min |
|---|---|---|---|---|---|---|---|---|
| 5m D1 1R | 2019 to 2023 | 158 | 32 | 50.0 | 1.00 | -0.025 | 1 passed, 2 failed | 17 percent |
| 5m D1 1R | 2024 to 2026 | 134 | 47 | 51.5 | 1.00 | +0.012 | 1 passed, 1 failed | 26 percent |
| 5m D1 1.5R | 2019 to 2023 | 158 | 32 | 44.3 | 1.50 | +0.082 | 3 passed, 2 failed | 14 percent |
| 5m D1 1.5R | 2024 to 2026 | 134 | 47 | 42.5 | 1.50 | +0.040 | 1 passed, 1 failed | 19 percent |
| 5m D1 Asia middle | 2019 to 2023 | 155 | 31 | 32.9 | 3.79 | +0.103 | 4 passed, 4 failed | 10 percent |
| 5m D1 Asia middle | 2024 to 2026 | 133 | 47 | 33.1 | 4.22 | +0.085 | 4 passed, 4 failed | 12 percent |
| 5m D1 London open | 2019 to 2023 | 122 | 24 | 44.3 | 2.65 | +0.249 | 3 passed, 2 failed | 15 percent |
| 5m D1 London open | 2024 to 2026 | 119 | 42 | 39.5 | 2.43 | -0.086 | 0 passed, 2 failed | 18 percent |
| 5m D2 1R | 2019 to 2023 | 33 | 7 | 57.6 | 1.00 | +0.147 | 0 passed, 0 failed | 15 percent |
| 5m D2 1R | 2024 to 2026 | 24 | 8 | 37.5 | 1.00 | -0.276 | 0 passed, 1 failed | 38 percent |
| 5m D2 1.5R | 2019 to 2023 | 33 | 7 | 48.5 | 1.50 | +0.205 | 1 passed, 1 failed | 12 percent |
| 5m D2 1.5R | 2024 to 2026 | 24 | 8 | 25.0 | 1.50 | -0.401 | 0 passed, 1 failed | 29 percent |
| 5m D2 Asia middle | 2019 to 2023 | 32 | 6 | 40.6 | 2.91 | +0.270 | 1 passed, 0 failed | 6 percent |
| 5m D2 Asia middle | 2024 to 2026 | 24 | 8 | 20.8 | 5.33 | -0.406 | 0 passed, 2 failed | 21 percent |
| 5m D2 London open | 2019 to 2023 | 25 | 5 | 48.0 | 2.06 | +0.183 | 0 passed, 0 failed | 8 percent |
| 5m D2 London open | 2024 to 2026 | 22 | 8 | 22.7 | 3.26 | -0.570 | 0 passed, 2 failed | 27 percent |
| 15m D1 1R | 2019 to 2023 | 25 | 5 | 56.0 | 1.00 | +0.048 | 0 passed, 1 failed | 0 percent |
| 15m D1 1R | 2024 to 2026 | 17 | 6 | 52.9 | 1.00 | +0.059 | 0 passed, 0 failed | 29 percent |
| 15m D1 1.5R | 2019 to 2023 | 25 | 5 | 52.0 | 1.50 | +0.228 | 1 passed, 1 failed | 0 percent |
| 15m D1 1.5R | 2024 to 2026 | 17 | 6 | 41.2 | 1.50 | +0.029 | 0 passed, 0 failed | 29 percent |
| 15m D1 Asia middle | 2019 to 2023 | 23 | 5 | 30.4 | 2.67 | -0.340 | 0 passed, 1 failed | 0 percent |
| 15m D1 Asia middle | 2024 to 2026 | 16 | 6 | 37.5 | 4.55 | -0.182 | 0 passed, 0 failed | 31 percent |
| 15m D1 London open | 2019 to 2023 | 13 | 3 | 69.2 | 1.07 | +0.478 | 0 passed, 0 failed | 0 percent |
| 15m D1 London open | 2024 to 2026 | 13 | 5 | 38.5 | 1.98 | -0.398 | 0 passed, 0 failed | 46 percent |
| 15m D2 1R | 2019 to 2023 | 4 | 1 | 75.0 | 1.00 | +0.500 | 0 passed, 0 failed | 0 percent |
| 15m D2 1R | 2024 to 2026 | 0 | 0 |  |  |  | 0 passed, 0 failed |  percent |
| 15m D2 1.5R | 2019 to 2023 | 4 | 1 | 50.0 | 1.50 | +0.250 | 0 passed, 0 failed | 0 percent |
| 15m D2 1.5R | 2024 to 2026 | 0 | 0 |  |  |  | 0 passed, 0 failed |  percent |
| 15m D2 Asia middle | 2019 to 2023 | 3 | 1 | 33.3 | 2.68 | -0.283 | 0 passed, 0 failed | 0 percent |
| 15m D2 Asia middle | 2024 to 2026 | 0 | 0 |  |  |  | 0 passed, 0 failed |  percent |
| 15m D2 London open | 2019 to 2023 | 3 | 1 | 66.7 | 1.13 | +0.322 | 0 passed, 0 failed | 0 percent |
| 15m D2 London open | 2024 to 2026 | 0 | 0 |  |  |  | 0 passed, 0 failed |  percent |
