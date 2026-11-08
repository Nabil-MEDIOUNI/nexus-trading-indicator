# Idea 3, step 5: learning from the losers

Written by `node cockpit/research/ideas/idea-03/losers.js` (2026-11-08T01:14 UTC). The rules are in `rules.md` 2026-11-08 02:10 and 02:12.
Learning years only. The 5m path is the trader's trade of step 4, the 15m path is beside it.

## The 5m path, R on the fill's risk: 2163 trades, 722 winners, 1441 losers

| Kind | Losers | Winners | R a trade |
|---|---|---|---|
| the rules followed | 1279 | 629 | -0.098 |
| fill in the first 30 or last 10 minutes | 113 | 66 | 0.034 |
| a target with no level | 49 | 27 | -0.886 |
| the stop inside the sweep, the entry outside London | 0 | 0 | not possible in this trade |

The rules followed: 1908 trades, 33 percent won, -0.098R a trade.

| Feature | Bucket | Trades | Days | Win rate | R a trade | Against the rest | Day interval | 2022 | 2023 | 2024 | 2025 |
|---|---|---|---|---|---|---|---|---|---|---|---|
| Touch minutes into London | 0 to 60 | 1242 | 638 | 33.3 | -0.081 | 0.05 | -0.167 to 0.258 | -0.161 | -0.013 | -0.33 | 0.184 |
| Touch minutes into London | 61 to 120 | 616 | 397 | 31.8 | -0.15 | -0.077 | -0.285 to 0.147 | -0.054 | -0.06 | -0.157 | -0.359 |
| Touch minutes into London | over 120 | 50 | 42 | 40 | 0.115 | 0.219 | -0.298 to 0.756 | -0.8 | -0.275 | 0.603 | 0.737 |
| Coins at the same side by the touch | 0 | 741 | 626 | 35.1 | 0.109 | 0.339 | 0.126 to 0.606 | -0.115 | 0.074 | 0.043 | 0.483 |
| Coins at the same side by the touch | 1 to 3 | 835 | 519 | 32.3 | -0.135 | -0.065 | -0.273 to 0.167 | -0.145 | -0.082 | -0.109 | -0.214 |
| Coins at the same side by the touch | 4 or more | 332 | 188 | 29.8 | -0.469 | -0.449 | -1.05 to -0.068 | -0.203 | -0.2 | -1.187 | -0.296 |
| Sweep depth in Asia ranges | 0.1 to 0.3 | 665 | 474 | 33.2 | -0.08 | 0.028 | -0.182 to 0.249 | -0.028 | -0.117 | 0.124 | -0.325 |
| Sweep depth in Asia ranges | 0.3 or more | 713 | 405 | 35.1 | -0.065 | 0.053 | -0.28 to 0.345 | -0.091 | 0.111 | -0.59 | 0.331 |
| Sweep depth in Asia ranges | under 0.1 | 530 | 414 | 29.8 | -0.165 | -0.093 | -0.307 to 0.124 | -0.361 | -0.134 | -0.243 | 0.088 |
| 15m swing at the touch | against it | 1077 | 572 | 33 | -0.083 | 0.035 | -0.226 to 0.348 | -0.095 | 0.089 | -0.197 | -0.138 |
| 15m swing at the touch | with the trade | 831 | 523 | 33 | -0.118 | -0.035 | -0.333 to 0.224 | -0.206 | -0.19 | -0.301 | 0.237 |
| 1H swing of the night | against it | 982 | 530 | 34.8 | -0.097 | 0.003 | -0.264 to 0.222 | -0.114 | 0.056 | -0.29 | -0.053 |
| 1H swing of the night | with the trade | 926 | 545 | 31 | -0.1 | -0.003 | -0.223 to 0.281 | -0.176 | -0.123 | -0.195 | 0.129 |
| Previous day level on the swept side | not taken | 1275 | 685 | 32.3 | -0.138 | -0.12 | -0.405 to 0.123 | -0.235 | -0.021 | -0.283 | -0.021 |
| Previous day level on the swept side | taken | 633 | 346 | 34.3 | -0.018 | 0.12 | -0.117 to 0.395 | 0.014 | -0.061 | -0.161 | 0.146 |
| First 5m close after the touch | beyond the level | 1313 | 691 | 35 | -0.053 | 0.143 | -0.068 to 0.351 | -0.107 | 0.027 | -0.292 | 0.168 |
| First 5m close after the touch | inside the box | 595 | 423 | 28.6 | -0.197 | -0.143 | -0.345 to 0.087 | -0.224 | -0.152 | -0.127 | -0.295 |

The shuffled count: the largest R a trade difference of a bucket against the rest, 0.449R. 200 shuffles of the results among each day's trades: median 0.411R, 95th percentile 0.549R.

## The 15m path, R on the fill's risk: 1215 trades, 530 winners, 685 losers

| Kind | Losers | Winners | R a trade |
|---|---|---|---|
| a target with no level | 276 | 227 | 0.118 |
| the rules followed | 395 | 292 | -0.01 |
| fill in the first 30 or last 10 minutes | 14 | 11 | 0.125 |
| the stop inside the sweep, the entry outside London | 0 | 0 | not possible in this trade |

The rules followed: 687 trades, 42.5 percent won, -0.01R a trade.

| Feature | Bucket | Trades | Days | Win rate | R a trade | Against the rest | Day interval | 2022 | 2023 | 2024 | 2025 |
|---|---|---|---|---|---|---|---|---|---|---|---|
| Touch minutes into London | 0 to 60 | 478 | 326 | 42.9 | 0.014 | 0.079 | -0.142 to 0.301 | -0.002 | -0.185 | 0.253 | 0.102 |
| Touch minutes into London | 61 to 120 | 189 | 154 | 42.9 | -0.04 | -0.041 | -0.28 to 0.192 | -0.1 | 0.18 | 0.038 | -0.237 |
| Touch minutes into London | over 120 | 20 | 16 | 30 | -0.301 | -0.299 | -0.774 to 0.392 | 0.092 | -0.483 | -0.145 | -1 |
| Coins at the same side by the touch | 0 | 285 | 261 | 42.5 | -0.019 | -0.015 | -0.209 to 0.168 | -0.148 | -0.059 | 0.103 | 0.093 |
| Coins at the same side by the touch | 1 to 3 | 294 | 229 | 43.9 | 0.032 | 0.074 | -0.109 to 0.259 | 0.056 | -0.103 | 0.319 | -0.115 |
| Coins at the same side by the touch | 4 or more | 108 | 84 | 38.9 | -0.103 | -0.11 | -0.387 to 0.16 | 0.085 | -0.335 | -0.099 | -0.064 |
| Sweep depth in Asia ranges | 0.1 to 0.3 | 241 | 206 | 38.2 | -0.116 | -0.163 | -0.352 to 0.047 | -0.228 | -0.269 | 0.165 | -0.095 |
| Sweep depth in Asia ranges | 0.3 or more | 235 | 171 | 44.3 | 0.036 | 0.07 | -0.15 to 0.295 | 0.002 | -0.144 | 0.292 | 0.05 |
| Sweep depth in Asia ranges | under 0.1 | 211 | 183 | 45.5 | 0.059 | 0.1 | -0.125 to 0.314 | 0.109 | 0.141 | -0.017 | -0.038 |
| 15m swing at the touch | against it | 410 | 268 | 44.9 | 0.048 | 0.146 | -0.07 to 0.358 | 0.025 | 0.065 | 0.09 | 0.017 |
| 15m swing at the touch | with the trade | 277 | 225 | 39 | -0.097 | -0.146 | -0.357 to 0.073 | -0.116 | -0.372 | 0.286 | -0.099 |
| 1H swing of the night | against it | 378 | 252 | 43.9 | 0.023 | 0.074 | -0.147 to 0.288 | 0.097 | -0.077 | 0.167 | -0.087 |
| 1H swing of the night | with the trade | 309 | 243 | 40.8 | -0.051 | -0.074 | -0.285 to 0.15 | -0.198 | -0.162 | 0.172 | 0.037 |
| Previous day level on the swept side | not taken | 447 | 326 | 42.5 | -0.012 | -0.005 | -0.233 to 0.22 | 0.025 | -0.154 | 0.146 | -0.031 |
| Previous day level on the swept side | taken | 240 | 171 | 42.5 | -0.007 | 0.005 | -0.234 to 0.235 | -0.106 | -0.039 | 0.217 | -0.04 |
| First 5m close after the touch | beyond the level | 476 | 328 | 43.1 | 0.012 | 0.072 | -0.129 to 0.29 | -0.062 | -0.153 | 0.242 | 0.06 |
| First 5m close after the touch | inside the box | 211 | 178 | 41.2 | -0.06 | -0.072 | -0.267 to 0.126 | 0.04 | -0.038 | -0.049 | -0.267 |

The shuffled count: the largest R a trade difference of a bucket against the rest, 0.299R. 200 shuffles of the results among each day's trades: median 0.343R, 95th percentile 0.59R.

## The 5m path, R on the order's risk: 2163 trades, 722 winners, 1441 losers

| Kind | Losers | Winners | R a trade |
|---|---|---|---|
| the rules followed | 1279 | 629 | -0.064 |
| fill in the first 30 or last 10 minutes | 113 | 66 | 0.026 |
| a target with no level | 49 | 27 | -0.792 |
| the stop inside the sweep, the entry outside London | 0 | 0 | not possible in this trade |

The rules followed: 1908 trades, 33 percent won, -0.064R a trade.

| Feature | Bucket | Trades | Days | Win rate | R a trade | Against the rest | Day interval | 2022 | 2023 | 2024 | 2025 |
|---|---|---|---|---|---|---|---|---|---|---|---|
| Touch minutes into London | 0 to 60 | 1242 | 638 | 33.3 | -0.045 | 0.055 | -0.077 to 0.188 | -0.133 | -0.039 | -0.043 | 0.047 |
| Touch minutes into London | 61 to 120 | 616 | 397 | 31.8 | -0.111 | -0.069 | -0.207 to 0.067 | -0.008 | -0.063 | -0.111 | -0.288 |
| Touch minutes into London | over 120 | 50 | 42 | 40 | 0.033 | 0.1 | -0.293 to 0.502 | -0.707 | -0.168 | 0.557 | 0.308 |
| Coins at the same side by the touch | 0 | 741 | 626 | 35.1 | 0.021 | 0.139 | 0.017 to 0.262 | -0.096 | 0.021 | 0.003 | 0.175 |
| Coins at the same side by the touch | 1 to 3 | 835 | 519 | 32.3 | -0.091 | -0.048 | -0.164 to 0.065 | -0.096 | -0.079 | -0.058 | -0.139 |
| Coins at the same side by the touch | 4 or more | 332 | 188 | 29.8 | -0.186 | -0.148 | -0.293 to 0.021 | -0.165 | -0.164 | -0.124 | -0.275 |
| Sweep depth in Asia ranges | 0.1 to 0.3 | 665 | 474 | 33.2 | -0.053 | 0.017 | -0.102 to 0.141 | -0.011 | -0.094 | 0.119 | -0.248 |
| Sweep depth in Asia ranges | 0.3 or more | 713 | 405 | 35.1 | -0.031 | 0.052 | -0.082 to 0.178 | -0.094 | 0.034 | -0.119 | 0.059 |
| Sweep depth in Asia ranges | under 0.1 | 530 | 414 | 29.8 | -0.122 | -0.08 | -0.22 to 0.059 | -0.251 | -0.111 | -0.174 | 0.055 |
| 15m swing at the touch | against it | 1077 | 572 | 33 | -0.079 | -0.034 | -0.169 to 0.108 | -0.077 | 0.035 | -0.177 | -0.102 |
| 15m swing at the touch | with the trade | 831 | 523 | 33 | -0.045 | 0.034 | -0.092 to 0.169 | -0.147 | -0.157 | 0.129 | 0.015 |
| 1H swing of the night | against it | 982 | 530 | 34.8 | -0.02 | 0.091 | -0.04 to 0.22 | -0.088 | -0.002 | 0.055 | -0.032 |
| 1H swing of the night | with the trade | 926 | 545 | 31 | -0.111 | -0.091 | -0.227 to 0.042 | -0.129 | -0.097 | -0.144 | -0.07 |
| Previous day level on the swept side | not taken | 1275 | 685 | 32.3 | -0.063 | 0.003 | -0.143 to 0.143 | -0.17 | -0.038 | -0.008 | -0.035 |
| Previous day level on the swept side | taken | 633 | 346 | 34.3 | -0.066 | -0.003 | -0.141 to 0.132 | -0.001 | -0.076 | -0.123 | -0.081 |
| First 5m close after the touch | beyond the level | 1313 | 691 | 35 | -0.015 | 0.157 | 0.031 to 0.292 | -0.085 | 0.003 | -0.007 | 0.035 |
| First 5m close after the touch | inside the box | 595 | 423 | 28.6 | -0.172 | -0.157 | -0.292 to -0.03 | -0.159 | -0.152 | -0.137 | -0.251 |

The shuffled count: the largest R a trade difference of a bucket against the rest, 0.157R. 200 shuffles of the results among each day's trades: median 0.197R, 95th percentile 0.388R.

