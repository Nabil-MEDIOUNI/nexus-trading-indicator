# Idea 1: the trader's fib in its place, how price behaves

Written by `node cockpit/research/ideas/idea-01/fibread.js` (rules.md 2026-11-08 16:15). Understanding only: no setup, no choice. The fib on each leg: 0 at the trade's far end, 1 at its near end, past 1 beyond the leg. The day after the touch: reversal (half an Asia range back first), continuation (half a range further first), chop (neither). The plain trade: a market at the moment's close, 1.5R, the stop 0.25 ATR past the sweep (reversal) or 0.5 ATR past the far side (continuation). Years: the years in which the bucket's reversal share (continuation share for the continuation moment) is above that year's share over all its moments, out of the years with 15 moments or more.

## the 5m reversal

All 5627 moments: reversal days 36.3 percent, continuation 41.7, chop 21.9. The plain trade: 5323 trades, 39.5 percent, -0.030R.

### 5m swing

| Where the extreme sits | Moments | Reversal days | Continuation days | Chop | The plain trade | Win rate | R a trade | Years above the year's share |
|---|---|---|---|---|---|---|---|---|
| 0.79 to 1, the leg with the trade | 56 | 39.3 | 32.1 | 28.6 | 52 | 34.6 | -0.199 | 0 of 0 |
| beyond 1, the leg with the trade | 3528 | 31.3 | 46.7 | 22.1 | 3352 | 39.3 | -0.036 | 0 of 8 |
| 0.79 to 1, the leg against the trade | 1957 | 44.6 | 33.6 | 21.8 | 1844 | 39.6 | -0.020 | 8 of 8 |
| beyond 1, the leg against the trade | 37 | 45.9 | 35.1 | 18.9 | 35 | 40.0 | -0.006 | 0 of 0 |

### 15m swing

| Where the extreme sits | Moments | Reversal days | Continuation days | Chop | The plain trade | Win rate | R a trade | Years above the year's share |
|---|---|---|---|---|---|---|---|---|
| under 0.382, the leg with the trade | 67 | 56.7 | 20.9 | 22.4 | 63 | 38.1 | -0.058 | 0 of 0 |
| 0.382 to 0.5, the leg with the trade | 99 | 52.5 | 23.2 | 24.2 | 96 | 36.5 | -0.119 | 2 of 2 |
| 0.5 to 0.618, the leg with the trade | 162 | 49.4 | 32.1 | 18.5 | 154 | 44.8 | 0.096 | 6 of 6 |
| 0.618 to 0.79, the leg with the trade | 330 | 46.1 | 35.8 | 18.2 | 311 | 35.4 | -0.137 | 7 of 8 |
| 0.79 to 1, the leg with the trade | 489 | 43.4 | 32.3 | 24.3 | 475 | 38.9 | -0.048 | 7 of 8 |
| beyond 1, the leg with the trade | 4412 | 33.0 | 44.8 | 22.1 | 4164 | 39.8 | -0.018 | 0 of 8 |
| 0.79 to 1, the leg against the trade | 53 | 77.4 | 9.4 | 13.2 | 48 | 31.3 | -0.304 | 0 of 0 |

### 1h internal

| Where the extreme sits | Moments | Reversal days | Continuation days | Chop | The plain trade | Win rate | R a trade | Years above the year's share |
|---|---|---|---|---|---|---|---|---|
| 0.618 to 0.79, the leg with the trade | 63 | 58.7 | 23.8 | 17.5 | 61 | 37.7 | -0.066 | 1 of 1 |
| 0.79 to 1, the leg with the trade | 165 | 46.7 | 29.7 | 23.6 | 158 | 36.1 | -0.122 | 6 of 7 |
| beyond 1, the leg with the trade | 3991 | 34.0 | 44.9 | 21.1 | 3765 | 39.9 | -0.019 | 0 of 8 |
| 0.79 to 1, the leg against the trade | 137 | 35.8 | 40.1 | 24.1 | 102 | 41.2 | -0.017 | 3 of 4 |
| beyond 1, the leg against the trade | 1220 | 40.8 | 34.7 | 24.5 | 1187 | 38.4 | -0.055 | 8 of 8 |

### 4h internal

| Where the extreme sits | Moments | Reversal days | Continuation days | Chop | The plain trade | Win rate | R a trade | Years above the year's share |
|---|---|---|---|---|---|---|---|---|
| under 0.382, the leg with the trade | 433 | 50.6 | 28.2 | 21.2 | 414 | 43.7 | 0.069 | 8 of 8 |
| 0.382 to 0.5, the leg with the trade | 379 | 41.7 | 32.5 | 25.9 | 364 | 38.7 | -0.048 | 5 of 7 |
| 0.5 to 0.618, the leg with the trade | 411 | 37.0 | 38.7 | 24.3 | 392 | 39.5 | -0.030 | 6 of 8 |
| 0.618 to 0.79, the leg with the trade | 525 | 33.9 | 41.0 | 25.1 | 500 | 36.4 | -0.104 | 2 of 8 |
| 0.79 to 1, the leg with the trade | 567 | 31.0 | 43.6 | 25.4 | 540 | 35.4 | -0.128 | 2 of 8 |
| beyond 1, the leg with the trade | 1289 | 24.1 | 52.2 | 23.7 | 1198 | 36.8 | -0.096 | 0 of 8 |
| under 0.382, the leg against the trade | 176 | 46.6 | 27.8 | 25.6 | 172 | 40.7 | -0.010 | 4 of 7 |
| 0.382 to 0.5, the leg against the trade | 49 | 59.2 | 28.6 | 12.2 | 49 | 46.9 | 0.165 | 0 of 0 |
| 0.5 to 0.618, the leg against the trade | 87 | 65.5 | 24.1 | 10.3 | 85 | 45.9 | 0.114 | 0 of 0 |
| 0.618 to 0.79, the leg against the trade | 202 | 47.5 | 35.6 | 16.8 | 197 | 38.1 | -0.070 | 6 of 7 |
| 0.79 to 1, the leg against the trade | 553 | 49.9 | 34.7 | 15.4 | 537 | 39.7 | -0.021 | 8 of 8 |
| beyond 1, the leg against the trade | 955 | 32.5 | 48.2 | 19.4 | 874 | 44.5 | 0.101 | 2 of 8 |

## the first 5m close beyond (continuation)

All 7307 moments: reversal days 26.9 percent, continuation 49.3, chop 23.9. The plain trade: 6226 trades, 44.6 percent, 0.055R.

### 5m swing

| Where the extreme sits | Moments | Reversal days | Continuation days | Chop | The plain trade | Win rate | R a trade | Years above the year's share |
|---|---|---|---|---|---|---|---|---|
| under 0.382, the leg against the trade | 6822 | 26.6 | 49.5 | 24.0 | 5850 | 44.8 | 0.060 | 5 of 8 |
| 0.382 to 0.5, the leg against the trade | 113 | 30.1 | 53.1 | 16.8 | 88 | 45.5 | 0.028 | 2 of 3 |
| 0.5 to 0.618, the leg against the trade | 86 | 26.7 | 55.8 | 17.4 | 60 | 43.3 | -0.038 | 2 of 2 |
| 0.618 to 0.79, the leg against the trade | 54 | 27.8 | 59.3 | 13.0 | 37 | 40.5 | -0.133 | 1 of 1 |
| 0.79 to 1, the leg against the trade | 176 | 38.6 | 34.1 | 27.3 | 157 | 36.3 | -0.126 | 0 of 6 |

### 15m swing

| Where the extreme sits | Moments | Reversal days | Continuation days | Chop | The plain trade | Win rate | R a trade | Years above the year's share |
|---|---|---|---|---|---|---|---|---|
| under 0.382, the leg with the trade | 547 | 28.5 | 51.0 | 20.5 | 455 | 44.4 | 0.039 | 5 of 8 |
| beyond 1, the leg with the trade | 31 | 32.3 | 48.4 | 19.4 | 15 | 46.7 | -0.006 | 0 of 1 |
| under 0.382, the leg against the trade | 5608 | 26.1 | 49.0 | 24.9 | 4822 | 44.8 | 0.061 | 2 of 8 |
| 0.382 to 0.5, the leg against the trade | 437 | 25.9 | 51.7 | 22.4 | 378 | 44.2 | 0.034 | 5 of 8 |
| 0.5 to 0.618, the leg against the trade | 329 | 30.4 | 51.4 | 18.2 | 277 | 45.8 | 0.104 | 4 of 8 |
| 0.618 to 0.79, the leg against the trade | 232 | 33.6 | 46.6 | 19.8 | 199 | 42.7 | -0.002 | 3 of 8 |
| 0.79 to 1, the leg against the trade | 48 | 39.6 | 41.7 | 18.8 | 40 | 45.0 | 0.102 | 0 of 0 |

### 1h internal

| Where the extreme sits | Moments | Reversal days | Continuation days | Chop | The plain trade | Win rate | R a trade | Years above the year's share |
|---|---|---|---|---|---|---|---|---|
| under 0.382, the leg with the trade | 2596 | 27.0 | 48.7 | 24.3 | 2247 | 43.6 | 0.021 | 4 of 8 |
| under 0.382, the leg against the trade | 4329 | 26.1 | 50.1 | 23.8 | 3650 | 45.4 | 0.076 | 6 of 8 |
| 0.382 to 0.5, the leg against the trade | 135 | 27.4 | 53.3 | 19.3 | 119 | 45.4 | 0.116 | 5 of 7 |
| 0.5 to 0.618, the leg against the trade | 79 | 34.2 | 45.6 | 20.3 | 71 | 52.1 | 0.242 | 0 of 2 |
| 0.618 to 0.79, the leg against the trade | 60 | 30.0 | 43.3 | 26.7 | 52 | 34.6 | -0.167 | 0 of 0 |

### 4h internal

| Where the extreme sits | Moments | Reversal days | Continuation days | Chop | The plain trade | Win rate | R a trade | Years above the year's share |
|---|---|---|---|---|---|---|---|---|
| under 0.382, the leg with the trade | 2556 | 26.6 | 50.5 | 22.9 | 2187 | 44.3 | 0.047 | 6 of 8 |
| 0.382 to 0.5, the leg with the trade | 237 | 31.6 | 51.9 | 16.5 | 197 | 43.7 | 0.032 | 5 of 7 |
| 0.5 to 0.618, the leg with the trade | 137 | 35.0 | 50.4 | 14.6 | 115 | 41.7 | -0.038 | 4 of 6 |
| 0.618 to 0.79, the leg with the trade | 127 | 30.7 | 52.8 | 16.5 | 106 | 46.2 | 0.080 | 3 of 6 |
| 0.79 to 1, the leg with the trade | 98 | 23.5 | 53.1 | 23.5 | 76 | 48.7 | 0.176 | 0 of 2 |
| beyond 1, the leg with the trade | 227 | 31.7 | 39.6 | 28.6 | 198 | 36.4 | -0.154 | 0 of 7 |
| under 0.382, the leg against the trade | 1922 | 24.3 | 49.0 | 26.7 | 1645 | 45.8 | 0.085 | 2 of 8 |
| 0.382 to 0.5, the leg against the trade | 431 | 23.2 | 48.7 | 28.1 | 376 | 48.7 | 0.165 | 3 of 7 |
| 0.5 to 0.618, the leg against the trade | 561 | 26.9 | 51.2 | 21.9 | 470 | 44.5 | 0.041 | 5 of 8 |
| 0.618 to 0.79, the leg against the trade | 749 | 30.3 | 46.3 | 23.4 | 640 | 42.8 | 0.022 | 2 of 8 |
| 0.79 to 1, the leg against the trade | 214 | 32.2 | 47.2 | 20.6 | 179 | 43.0 | 0.006 | 4 of 7 |
| beyond 1, the leg against the trade | 45 | 26.7 | 44.4 | 28.9 | 35 | 51.4 | 0.196 | 0 of 0 |

