# Idea 1, round 14: the continuation day signs as continuation stories

Written by `node cockpit/research/ideas/idea-01/cont14.js` (rules.md 2026-11-08 18:02). P: the push took the previous day's untaken level. D: the push went 1 ATR or more past the Asia level. Round 13's stop, skips and floor. 36 tries. Holds: above 0R in each period.

| Story, entry, target | 2019 to 2021: trades, win rate, R | 2022 to Nov 2025: trades, win rate, R | the last year: trades, win rate, R | Every year: a year, win rate, R, accounts | Holds |
|---|---|---|---|---|---|
| D, the first 15m break with the push, 1.2R | 141, 51.1, +0.097 | 371, 45.3, -0.040 | 104, 48.1, +0.037 | 78, 47.1, 0.004, 5 passed, 7 failed | no |
| D, the first 15m break with the push, 1.5R | 141, 44.7, +0.087 | 370, 40.5, -0.024 | 104, 43.3, +0.060 | 78, 42.0, 0.016, 6 passed, 7 failed | no |
| D, the first 15m break with the push, 2R | 140, 39.3, +0.146 | 368, 33.2, -0.048 | 104, 36.5, +0.074 | 78, 35.1, 0.017, 8 passed, 10 failed | no |
| D, the first 15m close beyond, 1.2R | 217, 43.3, -0.078 | 598, 47.8, +0.017 | 143, 42.7, -0.093 | 122, 46.0, -0.021, 9 passed, 10 failed | no |
| D, the first 15m close beyond, 1.5R | 217, 37.8, -0.093 | 598, 42.0, +0.013 | 143, 37.8, -0.089 | 122, 40.4, -0.026, 7 passed, 9 failed | no |
| D, the first 15m close beyond, 2R | 216, 31.9, -0.087 | 598, 34.6, -0.003 | 143, 29.4, -0.154 | 122, 33.2, -0.045, 9 passed, 12 failed | no |
| D, the first 5m break with the push, 1.2R | 181, 43.1, -0.082 | 485, 45.8, -0.019 | 124, 44.4, -0.053 | 101, 44.9, -0.039, 6 passed, 10 failed | no |
| D, the first 5m break with the push, 1.5R | 181, 38.7, -0.066 | 484, 39.5, -0.041 | 124, 37.1, -0.102 | 101, 38.9, -0.057, 5 passed, 11 failed | no |
| D, the first 5m break with the push, 2R | 179, 32.4, -0.065 | 482, 33.0, -0.042 | 124, 33.9, -0.016 | 100, 33.0, -0.043, 7 passed, 12 failed | no |
| D, the first 5m close beyond, 1.2R | 178, 44.9, -0.038 | 388, 46.1, -0.017 | 84, 47.6, -0.005 | 83, 46.0, -0.021, 3 passed, 4 failed | no |
| D, the first 5m close beyond, 1.5R | 178, 39.9, -0.039 | 388, 40.7, -0.018 | 84, 42.9, +0.019 | 83, 40.8, -0.019, 5 passed, 6 failed | no |
| D, the first 5m close beyond, 2R | 177, 35.0, +0.010 | 388, 33.0, -0.054 | 84, 36.9, +0.049 | 83, 34.1, -0.023, 8 passed, 11 failed | no |
| P or D, the first 15m break with the push, 1.2R | 142, 50.7, +0.089 | 377, 45.4, -0.039 | 110, 49.1, +0.059 | 80, 47.2, 0.007, 4 passed, 5 failed | no |
| P or D, the first 15m break with the push, 1.5R | 142, 44.4, +0.080 | 376, 40.7, -0.021 | 110, 44.5, +0.091 | 80, 42.2, 0.022, 7 passed, 8 failed | no |
| P or D, the first 15m break with the push, 2R | 141, 39.0, +0.138 | 374, 33.4, -0.040 | 110, 38.2, +0.123 | 80, 35.5, 0.029, 8 passed, 10 failed | no |
| P or D, the first 15m close beyond, 1.2R | 219, 43.4, -0.077 | 613, 48.1, +0.024 | 154, 42.2, -0.102 | 126, 46.1, -0.018, 5 passed, 5 failed | no |
| P or D, the first 15m close beyond, 1.5R | 219, 37.9, -0.090 | 613, 42.4, +0.024 | 154, 37.7, -0.090 | 126, 40.7, -0.019, 7 passed, 8 failed | no |
| P or D, the first 15m close beyond, 2R | 218, 32.1, -0.082 | 613, 35.2, +0.016 | 154, 29.9, -0.138 | 125, 33.7, -0.030, 11 passed, 13 failed | no |
| P or D, the first 5m break with the push, 1.2R | 186, 42.5, -0.095 | 492, 46.1, -0.010 | 133, 43.6, -0.072 | 103, 44.9, -0.040, 5 passed, 8 failed | no |
| P or D, the first 5m break with the push, 1.5R | 186, 38.2, -0.078 | 491, 39.9, -0.030 | 133, 36.1, -0.131 | 103, 38.9, -0.057, 5 passed, 11 failed | no |
| P or D, the first 5m break with the push, 2R | 184, 31.5, -0.091 | 489, 33.5, -0.025 | 133, 33.1, -0.042 | 103, 33.0, -0.043, 8 passed, 13 failed | no |
| P or D, the first 5m close beyond, 1.2R | 181, 45.3, -0.029 | 402, 46.5, -0.009 | 96, 46.9, -0.017 | 86, 46.2, -0.015, 3 passed, 4 failed | no |
| P or D, the first 5m close beyond, 1.5R | 181, 40.3, -0.027 | 402, 41.3, -0.004 | 96, 40.6, -0.033 | 86, 40.9, -0.014, 5 passed, 6 failed | no |
| P or D, the first 5m close beyond, 2R | 180, 35.0, +0.010 | 402, 33.8, -0.028 | 96, 35.4, +0.009 | 86, 34.4, -0.013, 7 passed, 9 failed | no |
| P, the first 15m break with the push, 1.2R | 9, 77.8, +0.711 | 42, 35.7, -0.257 | 15, 53.3, +0.160 | 8, 45.5, -0.030, 0 passed, 1 failed | no |
| P, the first 15m break with the push, 1.5R | 9, 77.8, +0.944 | 42, 28.6, -0.328 | 15, 53.3, +0.320 | 8, 40.9, -0.007, 0 passed, 1 failed | no |
| P, the first 15m break with the push, 2R | 9, 77.8, +1.333 | 41, 24.4, -0.312 | 15, 53.3, +0.587 | 8, 38.5, 0.123, 1 passed, 2 failed | no |
| P, the first 15m close beyond, 1.2R | 20, 45.0, -0.018 | 69, 47.8, +0.015 | 23, 39.1, -0.183 | 14, 45.5, -0.031, 0 passed, 1 failed | no |
| P, the first 15m close beyond, 1.5R | 20, 40.0, -0.008 | 69, 40.6, -0.024 | 23, 39.1, -0.066 | 14, 40.2, -0.029, 0 passed, 1 failed | no |
| P, the first 15m close beyond, 2R | 20, 40.0, +0.192 | 69, 34.8, +0.002 | 23, 34.8, -0.000 | 14, 35.7, 0.036, 0 passed, 1 failed | no |
| P, the first 5m break with the push, 1.2R | 22, 40.9, -0.109 | 56, 44.6, -0.046 | 22, 40.9, -0.133 | 13, 43.0, -0.079, 0 passed, 2 failed | no |
| P, the first 5m break with the push, 1.5R | 22, 22.7, -0.460 | 56, 41.1, -0.001 | 22, 36.4, -0.124 | 13, 36.0, -0.129, 0 passed, 3 failed | no |
| P, the first 5m break with the push, 2R | 22, 18.2, -0.483 | 56, 32.1, -0.068 | 22, 31.8, -0.085 | 13, 29.0, -0.163, 0 passed, 3 failed | no |
| P, the first 5m close beyond, 1.2R | 16, 62.5, +0.372 | 51, 49.0, +0.044 | 23, 43.5, -0.088 | 11, 50.0, 0.069, 0 passed, 0 failed | no |
| P, the first 5m close beyond, 1.5R | 16, 43.8, +0.064 | 51, 45.1, +0.092 | 23, 34.8, -0.175 | 11, 42.2, 0.019, 0 passed, 0 failed | no |
| P, the first 5m close beyond, 2R | 16, 37.5, +0.096 | 51, 39.2, +0.139 | 23, 26.1, -0.273 | 11, 35.6, 0.026, 0 passed, 0 failed | no |

Stories that hold: 0 of 36.
