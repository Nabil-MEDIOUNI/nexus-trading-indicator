# Idea 1: the tools read as a sequence, how price behaves

Written by `node cockpit/research/ideas/idea-01/fibread.js` (rules.md 2026-11-08 16:15). Understanding only: no setup, no choice. The fib on each leg: 0 at the trade's far end, 1 at its near end, past 1 beyond the leg. The day after the touch: reversal (half an Asia range back first), continuation (half a range further first), chop (neither). The plain trade: a market at the moment's close, 1.5R, the stop 0.25 ATR past the sweep (reversal) or 0.5 ATR past the far side (continuation). Years: the years in which the bucket's reversal share (continuation share for the continuation moment) is above that year's share over all its moments, out of the years with 15 moments or more.

## the 5m reversal

All 5627 moments: reversal days 36.3 percent, continuation 41.7, chop 21.9. The plain trade: 5323 trades, 39.5 percent, -0.030R.

### stopping volume at the sweep

| Where the extreme sits | Moments | Reversal days | Continuation days | Chop | The plain trade | Win rate | R a trade | Years above the year's share |
|---|---|---|---|---|---|---|---|---|
| yes | 453 | 55.8 | 18.5 | 25.6 | 437 | 33.9 | -0.159 | 8 of 8 |
| no | 5174 | 34.6 | 43.8 | 21.6 | 4886 | 40.0 | -0.018 | 0 of 8 |

### absorption at the sweep

| Where the extreme sits | Moments | Reversal days | Continuation days | Chop | The plain trade | Win rate | R a trade | Years above the year's share |
|---|---|---|---|---|---|---|---|---|
| yes | 916 | 32.9 | 43.0 | 24.1 | 864 | 37.7 | -0.064 | 2 of 8 |
| no | 4711 | 37.0 | 41.5 | 21.5 | 4459 | 39.8 | -0.023 | 6 of 8 |

### trigger volume above the sweep's

| Where the extreme sits | Moments | Reversal days | Continuation days | Chop | The plain trade | Win rate | R a trade | Years above the year's share |
|---|---|---|---|---|---|---|---|---|
| yes | 1528 | 40.2 | 39.0 | 20.8 | 1452 | 40.4 | -0.013 | 8 of 8 |
| no | 4099 | 34.9 | 42.7 | 22.4 | 3871 | 39.1 | -0.036 | 0 of 8 |

### displacement

| Where the extreme sits | Moments | Reversal days | Continuation days | Chop | The plain trade | Win rate | R a trade | Years above the year's share |
|---|---|---|---|---|---|---|---|---|
| strong | 724 | 43.0 | 35.5 | 21.5 | 695 | 39.1 | -0.026 | 7 of 8 |
| some | 2605 | 36.2 | 42.4 | 21.4 | 2481 | 39.2 | -0.030 | 3 of 8 |
| weak | 1882 | 32.2 | 44.3 | 23.5 | 1775 | 39.8 | -0.028 | 1 of 8 |
| none | 344 | 44.8 | 36.6 | 18.6 | 301 | 41.2 | -0.030 | 6 of 7 |

### sweep depth

| Where the extreme sits | Moments | Reversal days | Continuation days | Chop | The plain trade | Win rate | R a trade | Years above the year's share |
|---|---|---|---|---|---|---|---|---|
| under 0.25 ATR | 733 | 59.2 | 19.1 | 21.7 | 708 | 39.3 | -0.042 | 8 of 8 |
| 0.25 to 0.5 ATR | 553 | 55.9 | 17.9 | 26.2 | 528 | 42.0 | 0.036 | 8 of 8 |
| 0.5 to 1 ATR | 989 | 52.3 | 21.3 | 26.4 | 948 | 37.7 | -0.074 | 8 of 8 |
| 1 ATR or more | 3352 | 23.4 | 56.6 | 20.0 | 3139 | 39.6 | -0.025 | 0 of 8 |

### 5m close back inside within 3 candles

| Where the extreme sits | Moments | Reversal days | Continuation days | Chop | The plain trade | Win rate | R a trade | Years above the year's share |
|---|---|---|---|---|---|---|---|---|
| yes | 3243 | 45.9 | 30.2 | 23.8 | 3094 | 38.1 | -0.061 | 8 of 8 |
| no | 2384 | 23.3 | 57.3 | 19.4 | 2229 | 41.3 | 0.014 | 0 of 8 |

### 15m touch candle closed beyond

| Where the extreme sits | Moments | Reversal days | Continuation days | Chop | The plain trade | Win rate | R a trade | Years above the year's share |
|---|---|---|---|---|---|---|---|---|
| yes | 3617 | 30.7 | 49.2 | 20.1 | 3403 | 40.9 | 0.004 | 0 of 8 |
| no | 1963 | 46.3 | 28.5 | 25.2 | 1873 | 36.9 | -0.089 | 8 of 8 |
| not yet | 47 | 57.4 | 17.0 | 25.5 | 47 | 36.2 | -0.123 | 0 of 0 |

### took the previous day level too

| Where the extreme sits | Moments | Reversal days | Continuation days | Chop | The plain trade | Win rate | R a trade | Years above the year's share |
|---|---|---|---|---|---|---|---|---|
| yes | 593 | 16.2 | 72.7 | 11.1 | 543 | 40.9 | 0.011 | 0 of 8 |
| no | 3874 | 40.6 | 37.4 | 22.0 | 3694 | 39.3 | -0.036 | 8 of 8 |

### BTC took its same Asia level

| Where the extreme sits | Moments | Reversal days | Continuation days | Chop | The plain trade | Win rate | R a trade | Years above the year's share |
|---|---|---|---|---|---|---|---|---|
| yes | 1591 | 28.7 | 48.5 | 22.9 | 1498 | 35.6 | -0.125 | 1 of 8 |
| no | 3529 | 40.3 | 37.7 | 22.0 | 3337 | 41.8 | 0.027 | 7 of 8 |

### sweep beyond the New York midnight open

| Where the extreme sits | Moments | Reversal days | Continuation days | Chop | The plain trade | Win rate | R a trade | Years above the year's share |
|---|---|---|---|---|---|---|---|---|
| yes | 5624 | 36.3 | 41.7 | 22.0 | 5322 | 39.5 | -0.030 | 0 of 8 |

### 1h RSI regime

| Where the extreme sits | Moments | Reversal days | Continuation days | Chop | The plain trade | Win rate | R a trade | Years above the year's share |
|---|---|---|---|---|---|---|---|---|
| none | 5052 | 36.1 | 41.9 | 22.0 | 4777 | 38.7 | -0.048 | 4 of 8 |
| with | 272 | 40.1 | 31.6 | 28.3 | 256 | 45.3 | 0.122 | 2 of 7 |
| against | 302 | 36.8 | 47.4 | 15.9 | 289 | 45.7 | 0.130 | 3 of 8 |

### 4h RSI regime

| Where the extreme sits | Moments | Reversal days | Continuation days | Chop | The plain trade | Win rate | R a trade | Years above the year's share |
|---|---|---|---|---|---|---|---|---|
| none | 4960 | 36.3 | 42.1 | 21.6 | 4705 | 39.6 | -0.027 | 5 of 8 |
| with | 314 | 33.8 | 38.5 | 27.7 | 282 | 34.8 | -0.143 | 3 of 8 |
| against | 339 | 39.5 | 38.1 | 22.4 | 324 | 41.0 | 0.015 | 5 of 8 |

### sweep in a 1h gap of the trade's way

| Where the extreme sits | Moments | Reversal days | Continuation days | Chop | The plain trade | Win rate | R a trade | Years above the year's share |
|---|---|---|---|---|---|---|---|---|
| yes | 2241 | 35.9 | 42.4 | 21.7 | 2108 | 39.4 | -0.034 | 4 of 8 |
| no | 3386 | 36.6 | 41.3 | 22.1 | 3215 | 39.5 | -0.027 | 4 of 8 |

### sweep in a 4h gap of the trade's way

| Where the extreme sits | Moments | Reversal days | Continuation days | Chop | The plain trade | Win rate | R a trade | Years above the year's share |
|---|---|---|---|---|---|---|---|---|
| yes | 1968 | 35.3 | 42.1 | 22.6 | 1848 | 40.3 | -0.007 | 3 of 8 |
| no | 3659 | 36.9 | 41.5 | 21.6 | 3475 | 39.0 | -0.042 | 5 of 8 |

## the first 5m close beyond (continuation)

All 7307 moments: reversal days 26.9 percent, continuation 49.3, chop 23.9. The plain trade: 6226 trades, 44.6 percent, 0.055R.

### stopping volume at the sweep

| Where the extreme sits | Moments | Reversal days | Continuation days | Chop | The plain trade | Win rate | R a trade | Years above the year's share |
|---|---|---|---|---|---|---|---|---|
| yes | 303 | 26.7 | 46.5 | 26.7 | 290 | 46.9 | 0.159 | 4 of 8 |
| no | 7004 | 26.9 | 49.4 | 23.7 | 5936 | 44.5 | 0.049 | 4 of 8 |

### absorption at the sweep

| Where the extreme sits | Moments | Reversal days | Continuation days | Chop | The plain trade | Win rate | R a trade | Years above the year's share |
|---|---|---|---|---|---|---|---|---|
| yes | 339 | 23.6 | 51.3 | 25.1 | 309 | 42.7 | 0.037 | 7 of 8 |
| no | 6968 | 27.1 | 49.2 | 23.8 | 5917 | 44.7 | 0.055 | 1 of 8 |

### trigger volume above the sweep's

| Where the extreme sits | Moments | Reversal days | Continuation days | Chop | The plain trade | Win rate | R a trade | Years above the year's share |
|---|---|---|---|---|---|---|---|---|
| yes | 819 | 23.4 | 51.6 | 24.9 | 763 | 43.6 | 0.066 | 6 of 8 |
| no | 6488 | 27.3 | 49.0 | 23.7 | 5463 | 44.7 | 0.053 | 2 of 8 |

### displacement

| Where the extreme sits | Moments | Reversal days | Continuation days | Chop | The plain trade | Win rate | R a trade | Years above the year's share |
|---|---|---|---|---|---|---|---|---|
| strong | 101 | 34.7 | 33.7 | 31.7 | 97 | 39.2 | -0.032 | 1 of 4 |
| some | 841 | 22.0 | 54.6 | 23.4 | 806 | 45.4 | 0.123 | 7 of 8 |
| weak | 524 | 30.2 | 39.5 | 30.3 | 490 | 41.6 | -0.004 | 1 of 8 |
| none | 155 | 26.5 | 49.0 | 24.5 | 124 | 47.6 | 0.055 | 2 of 5 |

### sweep depth

| Where the extreme sits | Moments | Reversal days | Continuation days | Chop | The plain trade | Win rate | R a trade | Years above the year's share |
|---|---|---|---|---|---|---|---|---|
| under 0.25 ATR | 4013 | 28.0 | 49.5 | 22.6 | 3075 | 46.0 | 0.056 | 5 of 8 |
| 0.25 to 0.5 ATR | 1304 | 27.3 | 47.0 | 25.7 | 1227 | 41.7 | 0.012 | 3 of 8 |
| 0.5 to 1 ATR | 1167 | 24.3 | 51.3 | 24.3 | 1133 | 46.2 | 0.129 | 5 of 8 |
| 1 ATR or more | 823 | 24.5 | 48.8 | 26.6 | 791 | 41.2 | 0.009 | 3 of 8 |

### 5m close back inside within 3 candles

| Where the extreme sits | Moments | Reversal days | Continuation days | Chop | The plain trade | Win rate | R a trade | Years above the year's share |
|---|---|---|---|---|---|---|---|---|
| yes | 1519 | 25.5 | 47.5 | 27.0 | 1442 | 44.5 | 0.087 | 3 of 8 |
| not yet | 5775 | 27.3 | 49.7 | 23.0 | 4772 | 44.6 | 0.045 | 5 of 8 |

### 15m touch candle closed beyond

| Where the extreme sits | Moments | Reversal days | Continuation days | Chop | The plain trade | Win rate | R a trade | Years above the year's share |
|---|---|---|---|---|---|---|---|---|
| yes | 2118 | 25.7 | 50.3 | 24.0 | 1735 | 45.2 | 0.065 | 6 of 8 |
| no | 981 | 26.8 | 45.6 | 27.6 | 943 | 42.7 | 0.047 | 1 of 8 |
| not yet | 4208 | 27.5 | 49.6 | 22.9 | 3548 | 44.8 | 0.051 | 5 of 8 |

### took the previous day level too

| Where the extreme sits | Moments | Reversal days | Continuation days | Chop | The plain trade | Win rate | R a trade | Years above the year's share |
|---|---|---|---|---|---|---|---|---|
| no | 5818 | 27.7 | 49.7 | 22.6 | 4923 | 44.7 | 0.059 | 5 of 8 |

### BTC took its same Asia level

| Where the extreme sits | Moments | Reversal days | Continuation days | Chop | The plain trade | Win rate | R a trade | Years above the year's share |
|---|---|---|---|---|---|---|---|---|
| yes | 1545 | 24.4 | 49.2 | 26.4 | 1326 | 44.5 | 0.062 | 5 of 8 |
| no | 5141 | 28.1 | 48.5 | 23.4 | 4289 | 44.4 | 0.039 | 2 of 8 |

### sweep beyond the New York midnight open

| Where the extreme sits | Moments | Reversal days | Continuation days | Chop | The plain trade | Win rate | R a trade | Years above the year's share |
|---|---|---|---|---|---|---|---|---|
| yes | 340 | 28.5 | 47.1 | 24.4 | 298 | 42.3 | -0.005 | 3 of 8 |
| no | 6967 | 26.8 | 49.4 | 23.8 | 5928 | 44.7 | 0.057 | 5 of 8 |

### 1h RSI regime

| Where the extreme sits | Moments | Reversal days | Continuation days | Chop | The plain trade | Win rate | R a trade | Years above the year's share |
|---|---|---|---|---|---|---|---|---|
| none | 6595 | 26.5 | 49.6 | 23.9 | 5623 | 44.9 | 0.060 | 7 of 8 |
| with | 357 | 29.1 | 52.4 | 18.5 | 302 | 44.4 | 0.079 | 6 of 8 |
| against | 349 | 30.9 | 40.4 | 28.7 | 299 | 40.1 | -0.058 | 1 of 8 |

### 4h RSI regime

| Where the extreme sits | Moments | Reversal days | Continuation days | Chop | The plain trade | Win rate | R a trade | Years above the year's share |
|---|---|---|---|---|---|---|---|---|
| none | 6475 | 26.7 | 49.6 | 23.7 | 5518 | 45.1 | 0.067 | 6 of 8 |
| with | 422 | 30.6 | 46.2 | 23.2 | 369 | 40.4 | -0.036 | 3 of 8 |
| against | 388 | 25.3 | 46.4 | 28.4 | 328 | 40.5 | -0.069 | 4 of 8 |

### sweep in a 1h gap of the trade's way

| Where the extreme sits | Moments | Reversal days | Continuation days | Chop | The plain trade | Win rate | R a trade | Years above the year's share |
|---|---|---|---|---|---|---|---|---|
| yes | 458 | 31.7 | 48.3 | 20.1 | 368 | 39.4 | -0.093 | 3 of 8 |
| no | 6849 | 26.6 | 49.3 | 24.1 | 5858 | 44.9 | 0.064 | 5 of 8 |

### sweep in a 4h gap of the trade's way

| Where the extreme sits | Moments | Reversal days | Continuation days | Chop | The plain trade | Win rate | R a trade | Years above the year's share |
|---|---|---|---|---|---|---|---|---|
| yes | 705 | 29.2 | 51.3 | 19.4 | 594 | 42.3 | -0.011 | 4 of 8 |
| no | 6602 | 26.6 | 49.0 | 24.3 | 5632 | 44.9 | 0.061 | 4 of 8 |

