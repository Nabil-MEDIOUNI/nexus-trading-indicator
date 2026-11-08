# Idea 1, round 7: the reclaim, how it behaves

Written by `node cockpit/research/ideas/idea-01/reclaimread.js` (rules.md 2026-11-08 16:34), a risk of 1 15m ATR or more (the slop rule). A market at the first 5m close back inside the Asia range, the reversal's way. A reading on every year: the walk-forward screen chooses. Per group: the cells with 60 trades or more, the 4 best by R a trade, and the years above 0R.

## every reclaim

| Stop and target | Trades | A year | Win rate | Target in R | R a trade | Closed within 5 min | Years above 0R | 2019 | 2020 | 2021 | 2022 | 2023 | 2024 | 2025 | 2026 |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| the extreme, at Asia other | 2474 | 315 | 27.2 | 3.69 | +0.019 | 3 percent | 5 of 8 | -0.20 | 0.01 | 0.12 | 0.01 | 0.06 | 0.15 | -0.12 | -0.01 |
| the extreme, at Asia mid | 2384 | 304 | 42.2 | 1.74 | +0.010 | 4 percent | 4 of 8 | -0.23 | -0.03 | 0.06 | 0.08 | 0.02 | 0.15 | -0.09 | -0.07 |
| 0.1 ATR past the extreme, at Asia other | 2742 | 349 | 26.8 | 3.67 | +0.007 | 3 percent | 5 of 8 | -0.20 | 0.02 | 0.09 | 0.03 | 0.04 | 0.12 | -0.12 | -0.05 |
| the extreme, 1.5 | 2498 | 318 | 40.8 | 1.50 | -0.001 | 3 percent | 5 of 8 | -0.21 | 0.10 | 0.02 | 0.03 | 0.03 | 0.03 | -0.07 | -0.04 |

## sweep depth = 0.25 to 0.5 ATR

| Stop and target | Trades | A year | Win rate | Target in R | R a trade | Closed within 5 min | Years above 0R | 2019 | 2020 | 2021 | 2022 | 2023 | 2024 | 2025 | 2026 |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| the extreme, at Asia other | 220 | 28 | 23.6 | 4.39 | +0.201 | 2 percent | 4 of 8 | -0.16 | -0.31 | 0.76 | 1.11 | -0.35 | 0.41 | -0.32 | 0.02 |
| 0.1 ATR past the extreme, at Asia other | 279 | 36 | 22.9 | 4.39 | +0.130 | 3 percent | 4 of 8 | 0.22 | -0.32 | 0.46 | 0.90 | -0.40 | 0.20 | -0.07 | -0.18 |
| the extreme, at London open | 149 | 19 | 45.0 | 1.56 | +0.057 | 5 percent | 4 of 8 | 0.57 | -0.18 | 0.42 | 0.22 | -0.09 | 0.31 | -0.13 | -0.43 |
| 0.25 ATR past the extreme, at Asia other | 384 | 49 | 21.4 | 4.42 | +0.032 | 5 percent | 2 of 8 | -0.08 | -0.33 | 0.35 | 0.52 | -0.23 | -0.04 | -0.11 | -0.18 |

## sweep depth = 0.5 to 1 ATR

| Stop and target | Trades | A year | Win rate | Target in R | R a trade | Closed within 5 min | Years above 0R | 2019 | 2020 | 2021 | 2022 | 2023 | 2024 | 2025 | 2026 |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| the extreme, 2 | 569 | 72 | 35.1 | 2.00 | +0.032 | 5 percent | 5 of 8 | -0.40 | 0.48 | -0.06 | 0.02 | 0.05 | 0.16 | -0.20 | 0.22 |
| 0.25 ATR past the extreme, at Asia other | 818 | 104 | 23.7 | 4.25 | +0.019 | 5 percent | 5 of 8 | -0.42 | 0.11 | 0.08 | -0.08 | 0.08 | 0.24 | -0.23 | 0.25 |
| 0.1 ATR past the extreme, 2 | 685 | 87 | 34.5 | 2.00 | +0.012 | 5 percent | 5 of 8 | -0.32 | 0.30 | -0.11 | 0.09 | 0.06 | 0.09 | -0.20 | 0.16 |
| 0.1 ATR past the extreme, at Asia other | 674 | 86 | 23.4 | 4.33 | +0.007 | 5 percent | 4 of 8 | -0.46 | 0.23 | -0.05 | -0.09 | 0.02 | 0.21 | -0.17 | 0.27 |

## sweep depth = 1 ATR or more

| Stop and target | Trades | A year | Win rate | Target in R | R a trade | Closed within 5 min | Years above 0R | 2019 | 2020 | 2021 | 2022 | 2023 | 2024 | 2025 | 2026 |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| the extreme, at Asia mid | 1377 | 175 | 46.0 | 1.54 | +0.041 | 3 percent | 4 of 8 | -0.02 | -0.05 | 0.03 | 0.06 | 0.06 | 0.17 | -0.00 | -0.03 |
| the extreme, at Asia other | 1423 | 181 | 30.6 | 3.11 | +0.039 | 2 percent | 3 of 8 | -0.03 | -0.02 | 0.14 | -0.07 | 0.12 | 0.18 | -0.01 | -0.12 |
| the extreme, 1.5 | 1429 | 182 | 42.0 | 1.50 | +0.037 | 2 percent | 6 of 8 | -0.06 | 0.11 | 0.01 | 0.01 | 0.08 | 0.04 | 0.06 | -0.01 |
| 0.1 ATR past the extreme, at Asia mid | 1398 | 178 | 46.5 | 1.49 | +0.030 | 3 percent | 3 of 8 | -0.06 | -0.04 | -0.00 | 0.12 | 0.03 | 0.15 | -0.02 | -0.08 |

## sweep depth = under 0.25 ATR

| Stop and target | Trades | A year | Win rate | Target in R | R a trade | Closed within 5 min | Years above 0R | 2019 | 2020 | 2021 | 2022 | 2023 | 2024 | 2025 | 2026 |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| the extreme, at Asia mid | 250 | 32 | 37.6 | 2.07 | -0.036 | 6 percent | 4 of 8 | -0.86 | -0.84 | 0.30 | 0.03 | 0.36 | 0.20 | -0.32 | -0.24 |
| 0.1 ATR past the extreme, at Asia mid | 321 | 41 | 37.7 | 2.04 | -0.050 | 5 percent | 4 of 8 | -0.89 | -0.49 | 0.18 | 0.04 | 0.18 | 0.13 | -0.25 | -0.10 |
| 0.1 ATR past the extreme, 2 | 350 | 45 | 32.9 | 2.00 | -0.071 | 4 percent | 3 of 8 | -0.86 | 0.09 | -0.10 | 0.09 | 0.16 | -0.04 | -0.18 | -0.24 |
| 0.1 ATR past the extreme, 1 | 350 | 45 | 48.6 | 1.00 | -0.071 | 6 percent | 4 of 8 | -0.57 | 0.05 | -0.06 | 0.10 | 0.04 | -0.05 | -0.34 | 0.00 |

## took the previous day level too = no

| Stop and target | Trades | A year | Win rate | Target in R | R a trade | Closed within 5 min | Years above 0R | 2019 | 2020 | 2021 | 2022 | 2023 | 2024 | 2025 | 2026 |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| the extreme, at Asia other | 1741 | 222 | 27.3 | 3.65 | +0.050 | 3 percent | 6 of 8 | -0.31 | 0.11 | 0.17 | 0.02 | 0.13 | 0.15 | -0.05 | 0.01 |
| 0.1 ATR past the extreme, at Asia other | 1951 | 249 | 27.1 | 3.65 | +0.044 | 3 percent | 5 of 8 | -0.29 | 0.13 | 0.14 | 0.05 | 0.10 | 0.15 | -0.08 | -0.00 |
| the extreme, 2 | 1758 | 224 | 34.8 | 2.00 | +0.022 | 2 percent | 4 of 8 | -0.22 | 0.15 | 0.15 | -0.01 | 0.11 | 0.11 | -0.13 | -0.09 |
| the extreme, at Asia mid | 1677 | 214 | 42.6 | 1.72 | +0.017 | 3 percent | 5 of 8 | -0.27 | 0.03 | 0.09 | 0.08 | 0.00 | 0.18 | -0.09 | -0.08 |

## took the previous day level too = yes

| Stop and target | Trades | A year | Win rate | Target in R | R a trade | Closed within 5 min | Years above 0R | 2019 | 2020 | 2021 | 2022 | 2023 | 2024 | 2025 | 2026 |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| the extreme, 1 | 167 | 21 | 53.3 | 1.00 | +0.059 | 5 percent | 4 of 7 | 0.33 | 0.19 | -0.06 | -0.03 | 0.27 | 0.07 | 0.06 | -0.06 |
| the extreme, 1.5 | 163 | 21 | 41.7 | 1.50 | +0.036 | 4 percent | 3 of 7 | 0.25 | 0.49 | -0.12 | -0.03 | 0.25 | -0.00 | -0.09 | 0.04 |
| the extreme, at Asia mid | 153 | 19 | 49.0 | 1.38 | +0.015 | 5 percent | 2 of 7 | 1.55 | -0.03 | -0.25 | -0.06 | 0.48 | 0.15 | -0.17 | -0.14 |
| the extreme, 1.2 | 164 | 21 | 46.3 | 1.20 | +0.012 | 5 percent | 3 of 7 | 0.10 | 0.31 | -0.22 | -0.08 | 0.30 | -0.02 | -0.05 | 0.03 |

## BTC at its same Asia level = BTC itself

| Stop and target | Trades | A year | Win rate | Target in R | R a trade | Closed within 5 min | Years above 0R | 2019 | 2020 | 2021 | 2022 | 2023 | 2024 | 2025 | 2026 |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| the extreme, 2 | 251 | 32 | 36.7 | 2.00 | +0.098 | 4 percent | 7 of 8 | 0.11 | 0.03 | 0.06 | 0.02 | 0.33 | -0.18 | 0.10 | 0.29 |
| the extreme, at Asia mid | 247 | 31 | 44.9 | 1.69 | +0.084 | 6 percent | 5 of 8 | -0.07 | -0.01 | 0.02 | 0.12 | 0.22 | 0.07 | -0.10 | 0.44 |
| the extreme, 1.5 | 251 | 32 | 41.4 | 1.50 | +0.034 | 5 percent | 4 of 8 | 0.02 | -0.05 | -0.03 | 0.05 | 0.28 | -0.24 | -0.09 | 0.31 |
| 0.1 ATR past the extreme, 2 | 286 | 36 | 34.3 | 2.00 | +0.027 | 5 percent | 3 of 8 | 0.20 | -0.07 | -0.12 | -0.02 | 0.29 | -0.08 | -0.17 | 0.13 |

## BTC at its same Asia level = no

| Stop and target | Trades | A year | Win rate | Target in R | R a trade | Closed within 5 min | Years above 0R | 2019 | 2020 | 2021 | 2022 | 2023 | 2024 | 2025 | 2026 |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| the extreme, at Asia other | 1593 | 203 | 28.1 | 3.74 | +0.064 | 3 percent | 5 of 8 | -0.57 | -0.02 | 0.15 | 0.09 | 0.20 | 0.17 | 0.04 | -0.06 |
| 0.1 ATR past the extreme, at Asia other | 1778 | 226 | 27.7 | 3.71 | +0.056 | 3 percent | 5 of 8 | -0.59 | -0.02 | 0.10 | 0.14 | 0.16 | 0.14 | 0.04 | -0.06 |
| the extreme, at Asia mid | 1526 | 194 | 43.4 | 1.76 | +0.049 | 4 percent | 5 of 8 | -0.38 | -0.05 | 0.06 | 0.15 | 0.10 | 0.17 | 0.04 | -0.11 |
| 0.25 ATR past the extreme, at Asia other | 2029 | 258 | 27.5 | 3.69 | +0.044 | 3 percent | 5 of 8 | -0.64 | -0.11 | 0.19 | 0.14 | 0.15 | 0.06 | 0.01 | -0.00 |

## BTC at its same Asia level = yes

| Stop and target | Trades | A year | Win rate | Target in R | R a trade | Closed within 5 min | Years above 0R | 2019 | 2020 | 2021 | 2022 | 2023 | 2024 | 2025 | 2026 |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| 0.1 ATR past the extreme, 1.5 | 681 | 87 | 38.8 | 1.50 | -0.048 | 2 percent | 4 of 8 | 0.06 | 0.20 | 0.06 | -0.02 | -0.24 | -0.00 | -0.34 | 0.05 |
| 0.1 ATR past the extreme, 1 | 684 | 87 | 47.7 | 1.00 | -0.062 | 4 percent | 2 of 8 | -0.01 | 0.07 | 0.07 | -0.07 | -0.16 | -0.07 | -0.23 | -0.02 |
| the extreme, 1 | 635 | 81 | 47.4 | 1.00 | -0.064 | 4 percent | 2 of 8 | -0.02 | 0.04 | 0.08 | -0.10 | -0.08 | -0.06 | -0.21 | -0.10 |
| 0.25 ATR past the extreme, 1.5 | 764 | 97 | 37.8 | 1.50 | -0.068 | 3 percent | 6 of 8 | 0.08 | 0.02 | 0.00 | 0.01 | -0.19 | 0.09 | -0.48 | 0.03 |

## stopping volume = no

| Stop and target | Trades | A year | Win rate | Target in R | R a trade | Closed within 5 min | Years above 0R | 2019 | 2020 | 2021 | 2022 | 2023 | 2024 | 2025 | 2026 |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| the extreme, at Asia other | 1104 | 141 | 29.9 | 3.69 | +0.126 | 2 percent | 5 of 8 | -0.31 | 0.46 | -0.05 | 0.14 | 0.06 | 0.30 | -0.01 | 0.27 |
| 0.1 ATR past the extreme, at Asia other | 1240 | 158 | 29.4 | 3.70 | +0.119 | 2 percent | 5 of 8 | -0.42 | 0.48 | 0.03 | 0.22 | -0.02 | 0.24 | -0.03 | 0.28 |
| 0.25 ATR past the extreme, at Asia other | 1426 | 182 | 28.5 | 3.67 | +0.086 | 2 percent | 5 of 8 | -0.52 | 0.36 | -0.01 | 0.26 | 0.01 | 0.19 | -0.12 | 0.28 |
| the extreme, at Asia mid | 1048 | 134 | 43.3 | 1.75 | +0.044 | 3 percent | 4 of 8 | -0.29 | 0.13 | -0.12 | 0.16 | -0.05 | 0.31 | -0.11 | 0.08 |

## stopping volume = yes

| Stop and target | Trades | A year | Win rate | Target in R | R a trade | Closed within 5 min | Years above 0R | 2019 | 2020 | 2021 | 2022 | 2023 | 2024 | 2025 | 2026 |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| the extreme, 1.5 | 1378 | 176 | 40.4 | 1.50 | -0.001 | 4 percent | 2 of 8 | -0.20 | -0.04 | 0.16 | -0.02 | 0.09 | -0.03 | -0.00 | -0.14 |
| the extreme, 1.2 | 1385 | 176 | 45.3 | 1.20 | -0.014 | 4 percent | 3 of 8 | -0.20 | -0.07 | 0.11 | -0.04 | 0.09 | -0.04 | 0.01 | -0.13 |
| the extreme, 1 | 1389 | 177 | 49.7 | 1.00 | -0.016 | 5 percent | 3 of 8 | -0.24 | -0.12 | 0.09 | -0.05 | 0.10 | -0.02 | 0.06 | -0.13 |
| the extreme, at Asia mid | 1336 | 170 | 41.3 | 1.74 | -0.016 | 4 percent | 3 of 8 | -0.21 | -0.12 | 0.18 | 0.02 | 0.07 | -0.03 | -0.07 | -0.18 |

## 4h internal = against 0.5 to 0.618

| Stop and target | Trades | A year | Win rate | Target in R | R a trade | Closed within 5 min | Years above 0R | 2019 | 2020 | 2021 | 2022 | 2023 | 2024 | 2025 | 2026 |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| 0.25 ATR past the extreme, 2 | 62 | 8 | 43.5 | 2.00 | +0.281 | 6 percent | 1 of 3 | -0.27 | 0.00 | 0.27 | 1.33 | -0.15 | 1.49 | -0.28 | 0.20 |
| 0.25 ATR past the extreme, 1.5 | 62 | 8 | 51.6 | 1.50 | +0.266 | 6 percent | 1 of 3 | -0.39 | 0.67 | 0.06 | 0.94 | -0.11 | 1.07 | -0.19 | 0.50 |
| 0.25 ATR past the extreme, 1.2 | 62 | 8 | 58.1 | 1.20 | +0.258 | 6 percent | 2 of 3 | -0.47 | 0.47 | -0.07 | 0.95 | 0.12 | 0.82 | -0.09 | 0.32 |
| 0.25 ATR past the extreme, 1 | 62 | 8 | 58.1 | 1.00 | +0.142 | 8 percent | 2 of 3 | -0.52 | 0.33 | -0.15 | 0.77 | 0.02 | 0.65 | -0.18 | 0.20 |

## 4h internal = against 0.618 to 0.79

| Stop and target | Trades | A year | Win rate | Target in R | R a trade | Closed within 5 min | Years above 0R | 2019 | 2020 | 2021 | 2022 | 2023 | 2024 | 2025 | 2026 |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| 0.1 ATR past the extreme, at Asia other | 128 | 16 | 28.9 | 3.56 | +0.137 | 6 percent | 3 of 7 | -0.41 | -0.22 | 0.46 | -0.08 | 0.67 | -0.56 | 0.71 | -0.20 |
| the extreme, at Asia other | 119 | 15 | 27.7 | 3.65 | +0.118 | 8 percent | 3 of 7 | -0.32 | -0.06 | 0.82 | -0.25 | 0.77 | -0.43 | 0.50 | -1.00 |
| 0.25 ATR past the extreme, at Asia other | 149 | 19 | 27.5 | 3.50 | +0.040 | 5 percent | 3 of 7 | -0.52 | -0.21 | 0.45 | -0.22 | 0.44 | -0.42 | 0.53 | -0.26 |
| 0.1 ATR past the extreme, at London open | 88 | 11 | 51.1 | 1.15 | +0.002 | 11 percent | 2 of 5 | -0.59 | 0.14 | 0.51 | -0.20 | -0.11 | -0.54 | 0.34 | 0.48 |

## 4h internal = against 0.79 to 1

| Stop and target | Trades | A year | Win rate | Target in R | R a trade | Closed within 5 min | Years above 0R | 2019 | 2020 | 2021 | 2022 | 2023 | 2024 | 2025 | 2026 |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| 0.1 ATR past the extreme, at Asia other | 315 | 40 | 26.0 | 3.52 | +0.051 | 3 percent | 6 of 8 | -0.24 | 0.38 | 0.05 | 0.04 | 0.39 | -0.45 | 0.23 | 0.03 |
| the extreme, at Asia other | 275 | 35 | 25.8 | 3.49 | +0.024 | 3 percent | 5 of 8 | -0.39 | -0.05 | 0.10 | 0.20 | 0.26 | -0.47 | 0.12 | 0.32 |
| 0.25 ATR past the extreme, at Asia other | 380 | 48 | 25.3 | 3.53 | -0.026 | 3 percent | 4 of 8 | -0.42 | 0.14 | -0.07 | -0.07 | 0.13 | -0.30 | 0.04 | 0.24 |
| 0.25 ATR past the extreme, 2 | 385 | 49 | 32.7 | 2.00 | -0.043 | 4 percent | 4 of 8 | -0.09 | 0.14 | 0.11 | -0.18 | 0.18 | -0.29 | -0.30 | 0.17 |

## 4h internal = against beyond 1

| Stop and target | Trades | A year | Win rate | Target in R | R a trade | Closed within 5 min | Years above 0R | 2019 | 2020 | 2021 | 2022 | 2023 | 2024 | 2025 | 2026 |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| the extreme, 2 | 483 | 62 | 33.1 | 2.00 | -0.021 | 4 percent | 3 of 8 | -0.08 | 0.32 | 0.11 | -0.05 | -0.02 | 0.24 | -0.29 | -0.16 |
| the extreme, 1 | 491 | 63 | 49.3 | 1.00 | -0.026 | 5 percent | 3 of 8 | -0.07 | 0.05 | -0.00 | -0.12 | 0.03 | 0.12 | -0.06 | -0.13 |
| 0.25 ATR past the extreme, at Asia other | 575 | 73 | 26.3 | 3.67 | -0.028 | 5 percent | 3 of 8 | -0.02 | -0.19 | 0.47 | -0.06 | 0.16 | 0.23 | -0.45 | -0.30 |
| the extreme, 1.5 | 487 | 62 | 39.2 | 1.50 | -0.032 | 5 percent | 3 of 8 | 0.04 | 0.20 | -0.04 | -0.08 | -0.09 | 0.17 | -0.16 | -0.06 |

## 4h internal = against under 0.382

| Stop and target | Trades | A year | Win rate | Target in R | R a trade | Closed within 5 min | Years above 0R | 2019 | 2020 | 2021 | 2022 | 2023 | 2024 | 2025 | 2026 |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| the extreme, at Asia other | 98 | 12 | 32.7 | 3.91 | +0.423 | 0 percent | 5 of 7 | -0.50 | -0.20 | 1.32 | -0.33 | 0.26 | 1.46 | 1.20 | 0.04 |
| 0.1 ATR past the extreme, at Asia other | 117 | 15 | 29.9 | 3.94 | +0.283 | 1 percent | 5 of 7 | -0.50 | 0.26 | 0.47 | -0.11 | 0.07 | 0.61 | 1.01 | -0.39 |
| the extreme, at Asia mid | 93 | 12 | 48.4 | 1.82 | +0.236 | 0 percent | 4 of 7 | -0.35 | -0.01 | 0.76 | -0.24 | -0.05 | 1.00 | 0.66 | 0.22 |
| 0.1 ATR past the extreme, at Asia mid | 112 | 14 | 45.5 | 1.85 | +0.149 | 1 percent | 5 of 7 | -0.34 | 0.24 | 0.13 | -0.02 | 0.02 | 0.32 | 0.61 | -0.27 |

## 4h internal = with 0.382 to 0.5

| Stop and target | Trades | A year | Win rate | Target in R | R a trade | Closed within 5 min | Years above 0R | 2019 | 2020 | 2021 | 2022 | 2023 | 2024 | 2025 | 2026 |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| the extreme, 2 | 170 | 22 | 40.6 | 2.00 | +0.178 | 1 percent | 6 of 7 | -0.03 | 0.41 | 0.37 | 0.07 | 0.07 | 0.41 | -0.16 | 0.80 |
| 0.1 ATR past the extreme, 2 | 191 | 24 | 39.3 | 2.00 | +0.136 | 1 percent | 6 of 7 | -0.20 | 0.43 | 0.27 | 0.06 | 0.05 | 0.42 | -0.27 | 0.58 |
| 0.25 ATR past the extreme, 2 | 224 | 29 | 36.6 | 2.00 | +0.069 | 2 percent | 7 of 8 | 0.10 | 0.32 | 0.11 | 0.10 | 0.06 | 0.21 | -0.32 | 0.34 |
| the extreme, 1.5 | 170 | 22 | 44.1 | 1.50 | +0.063 | 1 percent | 5 of 7 | -0.20 | 0.29 | 0.14 | 0.08 | -0.11 | 0.16 | -0.23 | 0.75 |

## 4h internal = with 0.5 to 0.618

| Stop and target | Trades | A year | Win rate | Target in R | R a trade | Closed within 5 min | Years above 0R | 2019 | 2020 | 2021 | 2022 | 2023 | 2024 | 2025 | 2026 |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| the extreme, 1.2 | 169 | 22 | 48.5 | 1.20 | +0.044 | 3 percent | 4 of 8 | -0.33 | -0.08 | 0.16 | 0.10 | 0.30 | 0.17 | -0.09 | -0.41 |
| the extreme, 1 | 169 | 22 | 52.7 | 1.00 | +0.031 | 4 percent | 3 of 8 | -0.40 | -0.02 | 0.20 | -0.00 | 0.18 | 0.07 | -0.02 | -0.17 |
| 0.1 ATR past the extreme, 1.5 | 191 | 24 | 41.4 | 1.50 | +0.013 | 3 percent | 4 of 8 | -0.83 | -0.31 | 0.06 | 0.33 | 0.38 | 0.28 | -0.26 | -0.52 |
| the extreme, 1.5 | 169 | 22 | 41.4 | 1.50 | +0.011 | 2 percent | 4 of 8 | -0.79 | -0.31 | 0.03 | 0.15 | 0.39 | 0.34 | -0.16 | -0.50 |

## 4h internal = with 0.618 to 0.79

| Stop and target | Trades | A year | Win rate | Target in R | R a trade | Closed within 5 min | Years above 0R | 2019 | 2020 | 2021 | 2022 | 2023 | 2024 | 2025 | 2026 |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| 0.25 ATR past the extreme, at Asia mid | 238 | 30 | 41.2 | 1.69 | -0.008 | 3 percent | 4 of 8 | 0.13 | 0.32 | -0.09 | 0.03 | 0.15 | -0.13 | -0.22 | -0.04 |
| the extreme, 1.5 | 201 | 26 | 40.3 | 1.50 | -0.010 | 2 percent | 3 of 8 | -0.02 | 0.32 | -0.17 | 0.10 | 0.10 | -0.13 | -0.09 | -0.09 |
| 0.1 ATR past the extreme, 1.5 | 221 | 28 | 40.3 | 1.50 | -0.011 | 2 percent | 4 of 8 | -0.07 | 0.25 | -0.26 | 0.12 | 0.22 | -0.19 | -0.18 | 0.18 |
| 0.1 ATR past the extreme, at Asia mid | 216 | 28 | 39.8 | 1.72 | -0.027 | 2 percent | 3 of 8 | -0.18 | 0.07 | -0.13 | 0.06 | 0.21 | -0.07 | -0.19 | -0.00 |

## 4h internal = with 0.79 to 1

| Stop and target | Trades | A year | Win rate | Target in R | R a trade | Closed within 5 min | Years above 0R | 2019 | 2020 | 2021 | 2022 | 2023 | 2024 | 2025 | 2026 |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| the extreme, at Asia other | 217 | 28 | 30.0 | 3.53 | +0.160 | 1 percent | 6 of 8 | 0.13 | 0.49 | 0.41 | 0.44 | -0.25 | -0.22 | 0.26 | 0.17 |
| 0.1 ATR past the extreme, at Asia other | 246 | 31 | 29.3 | 3.56 | +0.126 | 2 percent | 5 of 8 | 0.23 | 0.40 | 0.49 | 0.26 | -0.33 | -0.10 | -0.07 | 0.28 |
| the extreme, at Asia mid | 211 | 27 | 44.5 | 1.71 | +0.119 | 3 percent | 5 of 8 | -0.15 | 0.11 | -0.02 | 0.50 | -0.20 | 0.25 | 0.01 | 0.15 |
| the extreme, 2 | 219 | 28 | 37.9 | 2.00 | +0.117 | 1 percent | 5 of 8 | -0.31 | 0.37 | 0.16 | 0.33 | 0.02 | -0.00 | 0.18 | -0.01 |

## 4h internal = with beyond 1

| Stop and target | Trades | A year | Win rate | Target in R | R a trade | Closed within 5 min | Years above 0R | 2019 | 2020 | 2021 | 2022 | 2023 | 2024 | 2025 | 2026 |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| the extreme, at Asia mid | 464 | 59 | 43.1 | 1.81 | +0.019 | 4 percent | 5 of 8 | 0.75 | -0.25 | -0.00 | 0.21 | 0.06 | 0.06 | -0.18 | 0.02 |
| the extreme, at Asia other | 480 | 61 | 28.1 | 3.78 | +0.010 | 3 percent | 5 of 8 | 1.00 | -0.24 | 0.02 | 0.20 | -0.25 | 0.14 | -0.27 | 0.25 |
| the extreme, 1.2 | 485 | 62 | 46.4 | 1.20 | +0.004 | 4 percent | 3 of 8 | 0.29 | -0.15 | -0.02 | 0.16 | 0.22 | -0.13 | -0.08 | -0.02 |
| the extreme, 1.5 | 481 | 61 | 41.0 | 1.50 | +0.003 | 3 percent | 4 of 8 | 0.47 | -0.20 | 0.01 | 0.23 | 0.13 | -0.19 | -0.04 | -0.08 |

## 4h internal = with under 0.382

| Stop and target | Trades | A year | Win rate | Target in R | R a trade | Closed within 5 min | Years above 0R | 2019 | 2020 | 2021 | 2022 | 2023 | 2024 | 2025 | 2026 |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| 0.25 ATR past the extreme, 1.2 | 257 | 33 | 49.4 | 1.20 | +0.070 | 4 percent | 4 of 8 | -0.34 | 0.11 | -0.05 | 0.16 | 0.17 | 0.27 | -0.05 | -0.04 |
| 0.25 ATR past the extreme, at Asia mid | 243 | 31 | 44.0 | 1.76 | +0.062 | 4 percent | 5 of 8 | -0.49 | 0.02 | 0.05 | 0.18 | -0.08 | 0.43 | 0.05 | -0.13 |
| 0.25 ATR past the extreme, 2 | 255 | 32 | 35.7 | 2.00 | +0.051 | 3 percent | 3 of 8 | -0.32 | 0.08 | -0.01 | 0.28 | -0.18 | 0.52 | -0.14 | -0.24 |
| 0.1 ATR past the extreme, at Asia mid | 209 | 27 | 43.5 | 1.79 | +0.043 | 4 percent | 4 of 8 | -0.49 | 0.16 | 0.05 | 0.21 | -0.22 | 0.56 | -0.10 | -0.22 |

## minutes from the touch = later

| Stop and target | Trades | A year | Win rate | Target in R | R a trade | Closed within 5 min | Years above 0R | 2019 | 2020 | 2021 | 2022 | 2023 | 2024 | 2025 | 2026 |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| 0.25 ATR past the extreme, at Asia other | 1432 | 182 | 32.8 | 2.97 | +0.099 | 1 percent | 5 of 8 | -0.12 | 0.24 | 0.08 | 0.02 | 0.20 | 0.31 | -0.04 | -0.03 |
| 0.1 ATR past the extreme, at Asia other | 1356 | 173 | 32.4 | 3.08 | +0.097 | 1 percent | 6 of 8 | -0.08 | 0.34 | 0.04 | 0.02 | 0.20 | 0.24 | 0.04 | -0.12 |
| the extreme, at Asia other | 1287 | 164 | 32.0 | 3.11 | +0.078 | 2 percent | 5 of 8 | -0.01 | 0.26 | 0.10 | -0.04 | 0.24 | 0.14 | 0.02 | -0.12 |
| 0.1 ATR past the extreme, at Asia mid | 1292 | 165 | 46.8 | 1.52 | +0.038 | 2 percent | 5 of 8 | 0.01 | 0.12 | -0.09 | 0.13 | 0.09 | 0.18 | -0.10 | -0.09 |

## minutes from the touch = the first 5m candle

| Stop and target | Trades | A year | Win rate | Target in R | R a trade | Closed within 5 min | Years above 0R | 2019 | 2020 | 2021 | 2022 | 2023 | 2024 | 2025 | 2026 |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| the extreme, 1.2 | 450 | 57 | 43.8 | 1.20 | -0.060 | 8 percent | 4 of 8 | -0.29 | -0.26 | 0.04 | 0.03 | 0.08 | -0.10 | 0.01 | -0.22 |
| the extreme, 1 | 450 | 57 | 47.8 | 1.00 | -0.066 | 9 percent | 3 of 8 | -0.31 | -0.28 | 0.04 | -0.01 | 0.04 | -0.04 | 0.00 | -0.19 |
| 0.1 ATR past the extreme, 1 | 540 | 69 | 47.0 | 1.00 | -0.078 | 10 percent | 2 of 8 | -0.33 | -0.21 | -0.03 | 0.05 | 0.06 | -0.18 | -0.04 | -0.18 |
| 0.25 ATR past the extreme, 1.5 | 679 | 86 | 37.1 | 1.50 | -0.088 | 9 percent | 2 of 8 | -0.25 | -0.23 | 0.03 | 0.19 | -0.13 | -0.20 | -0.07 | -0.26 |

## minutes from the touch = within 15 minutes

| Stop and target | Trades | A year | Win rate | Target in R | R a trade | Closed within 5 min | Years above 0R | 2019 | 2020 | 2021 | 2022 | 2023 | 2024 | 2025 | 2026 |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| the extreme, at Asia other | 742 | 95 | 24.1 | 4.14 | +0.074 | 3 percent | 5 of 8 | -0.12 | -0.09 | 0.32 | 0.11 | 0.00 | 0.16 | -0.26 | 0.63 |
| the extreme, at Asia mid | 727 | 93 | 40.0 | 1.90 | +0.062 | 4 percent | 4 of 8 | -0.21 | -0.07 | 0.26 | 0.17 | -0.10 | 0.17 | -0.07 | 0.31 |
| 0.1 ATR past the extreme, at Asia mid | 835 | 106 | 39.6 | 1.87 | +0.044 | 4 percent | 4 of 8 | -0.20 | -0.11 | 0.17 | 0.28 | -0.10 | 0.07 | -0.10 | 0.25 |
| 0.1 ATR past the extreme, at Asia other | 851 | 108 | 23.7 | 4.05 | +0.041 | 3 percent | 4 of 8 | -0.03 | -0.18 | 0.23 | 0.12 | -0.03 | 0.02 | -0.23 | 0.57 |

