# Idea 1, round 8: the trader's eye as a hypothesis

Written by `node cockpit/research/ideas/idea-01/eye.js` (rules.md 2026-11-08 16:40). T1: the 5m reversal where the move did not take the previous day's level, a 5m close back inside within 3 candles, BTC not at its own same Asia level. T2: T1 and a sweep under 1 ATR. Judged on 2019-01-01 to 2026-10-16, the trader's weeks left out. 728 cells looked at (60 trades or more). A cell holds when above 0R in all years but one (7 years or more with 8 trades) and above the same cell on every 5m reversal.

Cells that hold: 0.

| Group | Entry | Stop and target | Slop rule | Trades | A year | Win rate | R a trade | Every reversal, same cell | Years above 0R | Holds | 2019 | 2020 | 2021 | 2022 | 2023 | 2024 | 2025 | 2026 |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| T1 | m4 5m close | beyond the 1H internal point, fib 1h -0.618 | 1 ATR or more | 95 | 12 | 32.6 | +0.137 | 25.6 percent, -0.137 | 4 of 7 | no | 0.21 | 0.28 | 1.03 | -0.13 | 0.39 | 0.13 | -0.08 | -0.31 |
| T1 | m4 5m close | beyond the 1H internal point, fib 1h -0.618 | any | 96 | 12 | 32.3 | +0.119 | 25.0 percent, -0.160 | 4 of 7 | no | 0.21 | 0.28 | 1.03 | -0.13 | 0.39 | 0.13 | -0.16 | -0.31 |
| T1 | m4 5m close | beyond the 1H internal point, fib 1h -0.236 | 1 ATR or more | 101 | 13 | 44.6 | +0.118 | 35.4 percent, -0.120 | 4 of 7 | no | 0.29 | -0.02 | 0.75 | -0.04 | 0.68 | 0.05 | 0.04 | -0.47 |
| T2 | m4 5m close | the extreme, fib 1h -0.618 | any | 1427 | 183 | 26.8 | +0.113 | 25.4 percent, +0.008 | 5 of 8 | no | 1.85 | -0.09 | 0.21 | 0.04 | -0.10 | -0.00 | 0.08 | 0.09 |
| T1 | m4 5m close | beyond the 1H internal point, fib 1h -0.236 | any | 102 | 13 | 44.1 | +0.101 | 34.6 percent, -0.142 | 3 of 7 | no | 0.29 | -0.02 | 0.75 | -0.04 | 0.68 | 0.05 | -0.04 | -0.47 |
| T2 | m4 5m close | 0.1 ATR past the extreme, fib 1h -0.618 | any | 1426 | 183 | 27.8 | +0.072 | 26.3 percent, +0.021 | 5 of 8 | no | 0.64 | -0.06 | 0.15 | 0.05 | -0.05 | -0.04 | 0.11 | 0.11 |
| T2 | m4 5m close | the extreme, fib 1h -0.618 | 1 ATR or more | 1230 | 158 | 29.1 | +0.065 | 27.3 percent, +0.003 | 5 of 8 | no | 0.18 | -0.27 | 0.26 | -0.02 | 0.00 | -0.00 | 0.24 | 0.05 |
| T1 | m4 5m close | the extreme, fib 1h -0.618 | any | 2111 | 271 | 26.1 | +0.055 | 25.4 percent, +0.008 | 4 of 8 | no | 0.95 | -0.18 | 0.15 | 0.08 | -0.15 | -0.03 | -0.03 | 0.21 |
| T2 | m4 5m close | 0.1 ATR past the extreme, fib 1h -0.618 | 1 ATR or more | 1276 | 164 | 29.4 | +0.050 | 27.6 percent, -0.002 | 5 of 8 | no | 0.08 | -0.25 | 0.19 | -0.01 | -0.04 | 0.01 | 0.20 | 0.09 |
| T2 | m4 5m close | the extreme, fib 1h -0.236 | any | 1415 | 181 | 31.0 | +0.047 | 29.5 percent, -0.020 | 5 of 8 | no | 1.20 | -0.21 | 0.12 | 0.11 | 0.05 | -0.15 | -0.01 | 0.00 |
| T2 | m4 5m close | beyond the 4H internal point, fib 1h -0.618 | any | 746 | 96 | 50.0 | +0.045 | 47.6 percent, +0.005 | 5 of 8 | no | -0.18 | 0.04 | -0.05 | 0.08 | 0.07 | -0.03 | 0.12 | 0.11 |
| T2 | m1 5m close | 75 percent of the sweep, 2.5 | 1 ATR or more | 998 | 128 | 31.1 | +0.043 | 29.8 percent, +0.007 | 5 of 8 | no | -0.30 | -0.09 | 0.04 | 0.09 | 0.19 | -0.06 | 0.12 | 0.01 |
| T2 | m4 5m close | beyond the 4H internal point, fib 1h -0.618 | 1 ATR or more | 743 | 95 | 50.1 | +0.036 | 47.8 percent, +0.005 | 4 of 8 | no | -0.18 | 0.04 | -0.04 | 0.08 | -0.02 | -0.03 | 0.12 | 0.12 |
| T1 | m4 5m close | beyond the 1H internal point, fib 1h 0 | 1 ATR or more | 98 | 13 | 49.0 | +0.034 | 39.8 percent, -0.161 | 3 of 7 | no | 0.39 | -0.24 | 0.44 | -0.07 | 0.44 | -0.11 | 0.07 | -0.29 |
| T1 | m4 5m close | beyond the 1H internal point, fib 4h 0 | 1 ATR or more | 81 | 10 | 35.8 | +0.031 | 29.3 percent, -0.164 | 3 of 7 | no | -1.00 | 0.26 | 1.12 | -0.23 | 0.37 | -0.10 | -0.18 | -0.21 |
| T2 | m1 5m close | 50 percent of the sweep, 2.5 | 1 ATR or more | 450 | 58 | 31.6 | +0.031 | 29.4 percent, -0.029 | 4 of 8 | no | -0.70 | -0.08 | 0.04 | -0.02 | 0.10 | -0.02 | 0.18 | 0.20 |
| T1 | m4 5m close | 0.1 ATR past the extreme, fib 1h -0.618 | any | 2106 | 270 | 27.1 | +0.026 | 26.3 percent, +0.021 | 5 of 8 | no | 0.20 | -0.16 | 0.09 | 0.09 | -0.10 | -0.05 | 0.02 | 0.19 |
| T2 | m1 5m close | 75 percent of the sweep, 2 | 1 ATR or more | 999 | 128 | 35.6 | +0.026 | 33.9 percent, -0.020 | 4 of 8 | no | -0.05 | -0.12 | 0.01 | 0.07 | 0.18 | -0.08 | 0.11 | -0.06 |
| T2 | m4 5m close | 0.25 ATR past the extreme, fib 1h -0.618 | any | 1422 | 182 | 28.7 | +0.025 | 27.3 percent, -0.001 | 5 of 8 | no | 0.28 | -0.13 | 0.12 | 0.04 | -0.07 | -0.09 | 0.05 | 0.10 |
| T2 | m1 5m close | 50 percent of the sweep, first level | 1 ATR or more | 400 | 51 | 51.2 | +0.024 | 47.3 percent, -0.042 | 4 of 8 | no | -0.39 | -0.01 | 0.24 | -0.05 | 0.13 | 0.03 | 0.18 | -0.19 |
| T1 | m4 5m close | beyond the 1H internal point, fib 1h 0 | any | 99 | 13 | 48.5 | +0.018 | 38.9 percent, -0.183 | 2 of 7 | no | 0.39 | -0.24 | 0.44 | -0.07 | 0.44 | -0.11 | -0.02 | -0.29 |
| T2 | m1 5m close | 75 percent of the sweep, 2.5 | any | 1468 | 188 | 30.9 | +0.018 | 29.6 percent, -0.050 | 5 of 8 | no | -0.20 | -0.20 | 0.13 | 0.01 | 0.09 | -0.04 | 0.08 | 0.02 |
| T1 | m4 5m close | the extreme, fib 1h -0.236 | any | 2094 | 268 | 30.4 | +0.017 | 29.5 percent, -0.020 | 5 of 8 | no | 0.69 | -0.27 | 0.09 | 0.09 | 0.00 | -0.13 | -0.09 | 0.12 |
| T2 | m4 5m close | 0.1 ATR past the extreme, fib 1h -0.236 | any | 1415 | 181 | 32.1 | +0.017 | 30.5 percent, -0.001 | 6 of 8 | no | 0.27 | -0.19 | 0.06 | 0.14 | 0.07 | -0.17 | 0.00 | 0.01 |
| T2 | m1 5m close | 0.1 ATR past the extreme, 2.5 | any | 1450 | 186 | 29.8 | +0.016 | 28.8 percent, -0.015 | 4 of 8 | no | -0.11 | -0.18 | 0.14 | 0.04 | -0.02 | -0.07 | 0.08 | 0.06 |
| T2 | m4 5m close | 0.25 ATR past the extreme, fib 1h -0.618 | 1 ATR or more | 1344 | 172 | 29.5 | +0.016 | 28.2 percent, -0.003 | 4 of 8 | no | -0.02 | -0.27 | 0.15 | 0.03 | -0.09 | -0.03 | 0.13 | 0.06 |
| T2 | m4 5m close | the extreme, fib 4h 0 | any | 1337 | 171 | 21.1 | +0.014 | 19.0 percent, -0.136 | 3 of 8 | no | 1.97 | -0.22 | 0.19 | 0.16 | -0.46 | -0.12 | -0.01 | -0.06 |
| T2 | m4 5m close | the extreme, fib 1h 0 | any | 1384 | 177 | 34.4 | +0.012 | 32.6 percent, -0.046 | 4 of 8 | no | 0.98 | -0.24 | 0.04 | 0.15 | 0.02 | -0.12 | -0.03 | -0.10 |
| T1 | m4 5m close | beyond the 1H internal point, fib 4h 0 | any | 82 | 11 | 35.4 | +0.011 | 28.5 percent, -0.190 | 3 of 7 | no | -1.00 | 0.26 | 1.12 | -0.23 | 0.37 | -0.10 | -0.28 | -0.21 |
| T2 | m1 5m close | the extreme, 2.5 | 1 ATR or more | 1255 | 161 | 29.6 | +0.011 | 28.8 percent, -0.009 | 4 of 8 | no | -0.21 | -0.26 | 0.20 | 0.04 | 0.04 | -0.11 | 0.13 | -0.02 |
| T2 | m4 5m close | the extreme, fib 1h -0.236 | 1 ATR or more | 1218 | 156 | 33.5 | +0.009 | 31.7 percent, -0.011 | 4 of 8 | no | -0.09 | -0.32 | 0.13 | 0.03 | 0.12 | -0.13 | 0.14 | -0.06 |
| T2 | m1 5m close | the extreme, 2.5 | any | 1452 | 186 | 29.7 | +0.009 | 28.7 percent, -0.044 | 5 of 8 | no | -0.12 | -0.26 | 0.18 | 0.00 | 0.00 | -0.09 | 0.08 | 0.06 |
| T2 | m1 5m close | 0.1 ATR past the extreme, 2 | any | 1464 | 188 | 34.4 | +0.008 | 33.6 percent, -0.014 | 5 of 8 | no | -0.24 | -0.24 | 0.08 | 0.06 | 0.04 | -0.13 | 0.11 | 0.06 |
| T2 | m4 5m close | 0.1 ATR past the extreme, 2 | any | 1464 | 188 | 34.4 | +0.008 | 33.6 percent, -0.014 | 5 of 8 | no | -0.24 | -0.24 | 0.08 | 0.06 | 0.04 | -0.13 | 0.11 | 0.06 |
| T2 | m4 5m close | beyond the 1H internal point, fib 1h -0.236 | any | 78 | 10 | 41.0 | +0.008 | 34.6 percent, -0.142 | 4 of 6 | no | 0.55 | -0.01 | 0.22 | 0.03 | 0.30 | 0.02 | 0.06 | -0.72 |
| T2 | m4 5m close | beyond the 1H internal point, fib 1h -0.236 | 1 ATR or more | 78 | 10 | 41.0 | +0.008 | 35.4 percent, -0.120 | 4 of 6 | no | 0.55 | -0.01 | 0.22 | 0.03 | 0.30 | 0.02 | 0.06 | -0.72 |
| T2 | m4 5m close | 0.5 ATR past the extreme, fib 1h -0.618 | 1 ATR or more | 1386 | 178 | 30.8 | +0.007 | 29.6 percent, -0.008 | 4 of 8 | no | -0.04 | -0.20 | 0.14 | 0.12 | -0.06 | -0.10 | 0.02 | 0.03 |
| T1 | m4 5m close | beyond the 1H internal point, 1 | any | 103 | 13 | 50.5 | +0.006 | 45.4 percent, -0.096 | 3 of 7 | no | 0.20 | -0.33 | 0.09 | -0.10 | 0.44 | -0.08 | 0.14 | -0.20 |
| T1 | m4 5m close | the extreme, fib 1h -0.618 | 1 ATR or more | 1859 | 238 | 28.0 | +0.006 | 27.3 percent, +0.003 | 4 of 8 | no | -0.08 | -0.27 | 0.18 | 0.02 | -0.09 | -0.10 | 0.10 | 0.14 |
| T2 | m4 5m close | beyond the previous day level, fib 1h -0.618 | any | 309 | 40 | 42.1 | +0.006 | 42.3 percent, +0.025 | 3 of 8 | no | -0.18 | -0.46 | -0.08 | 0.21 | 0.20 | -0.01 | 0.03 | -0.05 |
