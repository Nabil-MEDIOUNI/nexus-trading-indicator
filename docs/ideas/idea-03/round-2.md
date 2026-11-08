# Idea 3, phase 2, round 2 (learning)

Written by `node cockpit/research/ideas/idea-03/score.js learning r2` (2026-11-08T07:39 UTC) on the plays of `search.js`. 4494 events, 61759 slices tried (entry, stop, target and filter), every one counted. R on the order's risk, a stop is -1R.

## The losers of the base trade (your 5m entry at the line, the stop at the sweep extreme, 1.5R)

2227 trades, 33.4 percent won, -0.165R a trade. 1483 losers, 744 winners. A loser can be in more than one kind.

| How it lost | Losers |
|---|---|
| the target traded after the stop (the stop was in the way) | 966 |
| reached 1R or more first, then the stop | 156 |
| never went 0.5R the trade's way | 1081 |
| filled 30 minutes or more after the trigger | 208 |

## The best slices by the share of accounts passed (100 trades or more, above 0R)

| Accounts passed | Entry | Stop and target | Filter | Trades | A year | Win rate | Break even | R a trade | Random entry | Years above 0 |
|---|---|---|---|---|---|---|---|---|---|---|
| 97.6 | 15m close | half the extreme's distance, 1R | the trigger within 60 minutes + no other coin at the same side + the touch in the first 2 hours | 139 | 36 | 64.7 | 50 | 0.295 | 0.034 | 4 of 4 |
| 97.4 | 15m close | half the extreme's distance, 1R | the trigger within 60 minutes + no other coin at the same side + not all against | 119 | 31 | 64.7 | 50 | 0.294 | 0.062 | 3 of 4 |
| 97.2 | 15m close | half the extreme's distance, 1.2R | the trigger within 60 minutes + no other coin at the same side + not all against | 119 | 31 | 59.7 | 45.5 | 0.313 | 0.109 | 3 of 4 |
| 97 | 15m close | half the extreme's distance, 2R | the trigger within 60 minutes + no other coin at the same side + an RSI divergence against the push | 116 | 30 | 52.6 | 33.3 | 0.578 | 0.152 | 4 of 4 |
| 97 | 15m close | half the extreme's distance, 1R | the trigger within 60 minutes + no other coin at the same side | 148 | 38 | 64.2 | 50 | 0.284 | 0.025 | 4 of 4 |
| 96.8 | 15m close | half the extreme's distance, near levelR | the trigger within 60 minutes + no other coin at the same side + not all against | 119 | 31 | 55.5 | 40.5 | 0.351 | 0.159 | 3 of 4 |
| 96.8 | 15m close | half the extreme's distance, 1.2R | the trigger within 60 minutes + no other coin at the same side + the touch in the first 2 hours | 139 | 36 | 61.2 | 45.5 | 0.345 | 0.095 | 4 of 4 |
| 96.8 | 15m close | the extreme, 1R | the trigger within 60 minutes + no other coin at the same side + an RSI divergence against the push | 115 | 30 | 63.5 | 50 | 0.27 | 0.117 | 4 of 4 |
| 96.6 | 15m close | half the extreme's distance, 1.2R | the trigger within 60 minutes + no other coin at the same side + an RSI divergence against the push | 116 | 30 | 59.5 | 45.5 | 0.309 | 0.1 | 4 of 4 |
| 96.4 | 15m close | half the extreme's distance, near levelR | the trigger within 60 minutes + no other coin at the same side + the touch in the first 2 hours | 139 | 36 | 57.6 | 40.4 | 0.408 | 0.156 | 4 of 4 |
| 96.4 | 15m close | half the extreme's distance, 1.2R | the trigger within 60 minutes + no other coin at the same side | 148 | 38 | 60.1 | 45.5 | 0.323 | 0.075 | 4 of 4 |
| 96.2 | 15m close | half the extreme's distance, 1.5R | the trigger within 60 minutes + no other coin at the same side + the touch in the first 2 hours | 139 | 36 | 56.8 | 40 | 0.421 | 0.148 | 4 of 4 |
| 96.2 | 15m close | half the extreme's distance, 1R | the trigger within 60 minutes + no other coin at the same side + an RSI divergence against the push | 116 | 30 | 63.8 | 50 | 0.276 | 0.038 | 4 of 4 |
| 96 | 15m close | the extreme, 1R | the trigger within 60 minutes + no other coin at the same side + the touch in the first 2 hours | 138 | 36 | 63 | 50 | 0.261 | 0.116 | 4 of 4 |
| 95.8 | 15m close | half the extreme's distance, 2R | the trigger within 60 minutes + no other coin at the same side + the touch in the first 2 hours | 139 | 36 | 52.5 | 33.3 | 0.576 | 0.133 | 4 of 4 |
| 95.6 | 15m close | the extreme, 1R | the trigger within 60 minutes + no other coin at the same side | 147 | 38 | 61.9 | 50 | 0.238 | 0.096 | 4 of 4 |
| 95.4 | 15m close | half the extreme's distance, near levelR | the trigger within 60 minutes + no other coin at the same side | 148 | 38 | 56.8 | 40.5 | 0.383 | 0.133 | 4 of 4 |
| 95.4 | 15m close | half the extreme's distance, near levelR | the trigger within 60 minutes + no other coin at the same side + an RSI divergence against the push | 116 | 30 | 56 | 40.7 | 0.361 | 0.152 | 4 of 4 |
| 95.2 | 15m close | half the extreme's distance, 1.5R | the trigger within 60 minutes + no other coin at the same side + an RSI divergence against the push | 116 | 30 | 55.2 | 40 | 0.379 | 0.163 | 4 of 4 |
| 95.2 | 15m close | beyond the next level, within 3 times, 1.2R | daily, 4H and 1H with the trade + the 15m swing with the trade + the touch in the first 2 hours | 116 | 30 | 57.8 | 45.5 | 0.271 | 0.222 | 4 of 4 |
| 95.2 | 15m close | the extreme, 1.2R | the trigger within 60 minutes + no other coin at the same side | 147 | 38 | 56.5 | 45.5 | 0.242 | 0.11 | 4 of 4 |
| 95.2 | 15m close | beyond the next level, within 3 times, 1R | daily, 4H and 1H with the trade + the 15m swing with the trade | 117 | 30 | 61.5 | 50 | 0.231 | 0.193 | 4 of 4 |
| 95 | 15m close | the extreme, near levelR | at most 1 other coin + daily, 4H and 1H with the trade + an RSI divergence against the push | 100 | 26 | 56 | 41.1 | 0.363 | 0.379 | 4 of 4 |
| 95 | 15m close | half the extreme's distance, near levelR | at most 1 other coin + daily, 4H and 1H with the trade + an RSI divergence against the push | 101 | 26 | 54.5 | 40.8 | 0.339 | 0.457 | 4 of 4 |
| 94.8 | 15m close | beyond the next level, within 3 times, 1R | daily, 4H and 1H with the trade + the touch in the first 2 hours + an RSI divergence against the push | 120 | 31 | 62.5 | 50 | 0.25 | 0.192 | 4 of 4 |
| 94.6 | 15m close | half the extreme's distance, 2R | the trigger within 60 minutes + no other coin at the same side | 148 | 38 | 51.4 | 33.3 | 0.541 | 0.105 | 4 of 4 |
| 94.6 | 15m close | the extreme, 1R | no other coin at the same side + the 15m swing with the trade + an RSI divergence against the push | 143 | 37 | 61.5 | 50 | 0.231 | 0.182 | 4 of 4 |
| 94.4 | 15m close | half the extreme's distance, 2R | the trigger within 60 minutes + no other coin at the same side + not all against | 119 | 31 | 50.4 | 33.3 | 0.513 | 0.131 | 4 of 4 |
| 94.4 | 15m close | half the extreme's distance, 1.5R | the trigger within 60 minutes + no other coin at the same side + not all against | 119 | 31 | 53.8 | 40 | 0.345 | 0.176 | 3 of 4 |
| 94.4 | 15m close | beyond the next level, within 3 times, 1.2R | daily, 4H and 1H with the trade + the 15m swing with the trade | 117 | 30 | 57.3 | 45.5 | 0.26 | 0.222 | 4 of 4 |
| 94.2 | 15m close | the extreme and 10 percent, 1R | no other coin at the same side + the 15m swing with the trade + an RSI divergence against the push | 143 | 37 | 61.5 | 50 | 0.231 | 0.194 | 3 of 4 |
| 94 | 15m close | half the extreme's distance, 1.5R | the trigger within 60 minutes + no other coin at the same side | 148 | 38 | 55.4 | 40 | 0.385 | 0.131 | 4 of 4 |
| 93.8 | 15m close | the extreme, 1.5R | at most 1 other coin + daily, 4H and 1H with the trade + an RSI divergence against the push | 100 | 26 | 54 | 40 | 0.35 | 0.387 | 4 of 4 |
| 93.8 | 15m close | half the extreme's distance, 1.5R | at most 1 other coin + daily, 4H and 1H with the trade + an RSI divergence against the push | 101 | 26 | 53.5 | 40 | 0.337 | 0.484 | 4 of 4 |
| 93.8 | 15m close | beyond the next level, within 3 times, 1R | daily, 4H and 1H with the trade + the 15m swing with the trade + the touch in the first 2 hours | 116 | 30 | 61.2 | 50 | 0.224 | 0.193 | 4 of 4 |
| 93.4 | 15m close | the extreme, 1.2R | no other coin at the same side + the 15m swing with the trade + an RSI divergence against the push | 142 | 37 | 58.5 | 45.5 | 0.286 | 0.236 | 4 of 4 |
| 93.2 | 15m close | beyond the next level, within 3 times, 1R | daily, 4H and 1H with the trade + an RSI divergence against the push | 124 | 32 | 61.3 | 50 | 0.226 | 0.182 | 4 of 4 |
| 93.2 | 15m close | the extreme, 1.2R | no other coin at the same side + the 15m swing with the trade | 236 | 61 | 55.5 | 45.5 | 0.221 | 0.168 | 3 of 4 |
| 93 | 15m close | beyond the next level, within 3 times, else the extreme, 1R | the trigger within 60 minutes + no other coin at the same side + the touch in the first 2 hours | 131 | 34 | 61.1 | 50 | 0.221 | 0.074 | 4 of 4 |
| 92.8 | 15m close | beyond the next level, within 3 times, 1.2R | daily, 4H and 1H with the trade + the touch in the first 2 hours + an RSI divergence against the push | 119 | 31 | 57.1 | 45.5 | 0.257 | 0.222 | 4 of 4 |

## The highest win rates (150 trades or more)

| Win rate | Entry | Stop and target | Filter | Trades | A year | Break even | R a trade | Random entry |
|---|---|---|---|---|---|---|---|---|
| 59.5 | 15m close | beyond the next level, within 3 times, 1R | no other coin at the same side + the first 5m close beyond the level + an RSI divergence against the push | 200 | 52 | 50 | 0.19 | 0.142 |
| 59.3 | 15m close | the extreme and 10 percent, 1R | no other coin at the same side + the first 5m close beyond the level + an RSI divergence against the push | 258 | 67 | 50 | 0.186 | 0.157 |
| 59.2 | 15m close | the extreme and 10 percent, 1R | no other coin at the same side + the first 5m close beyond the level + the 15m swing with the trade | 174 | 45 | 50 | 0.184 | 0.121 |
| 59.1 | 15m close | half the extreme's distance, 1R | the trigger within 60 minutes + at most 1 other coin + the touch in the first 2 hours | 203 | 53 | 50 | 0.182 | -0.005 |
| 59.1 | 15m close | half the extreme's distance, 1R | the trigger within 60 minutes + at most 1 other coin | 215 | 56 | 50 | 0.181 | -0.008 |
| 59 | 15m close | the extreme and 25 percent, 1R | no other coin at the same side + the first 5m close beyond the level + the 15m swing with the trade | 173 | 45 | 50 | 0.179 | 0.088 |
| 58.9 | 15m close | half the extreme's distance, 1R | the trigger within 60 minutes + at most 1 other coin + not all against | 168 | 44 | 50 | 0.179 | 0.05 |
| 58.7 | 15m close | half the extreme's distance, 1R | the trigger within 60 minutes + at most 1 other coin + an RSI divergence against the push | 167 | 43 | 50 | 0.174 | 0.016 |
| 58.6 | 15m close | the extreme, 1R | no other coin at the same side + the first 5m close beyond the level + the 15m swing with the trade | 174 | 45 | 50 | 0.172 | 0.101 |
| 58.6 | 15m close | the extreme, 1R | no other coin at the same side + not all against + the 15m swing with the trade | 203 | 53 | 50 | 0.172 | 0.154 |
| 58.6 | 15m close | the extreme, 1R | no other coin at the same side + the 15m swing with the trade + the touch in the first 2 hours | 232 | 60 | 50 | 0.172 | 0.143 |
| 58.6 | 15m close | the extreme and 10 percent, 1R | no other coin at the same side + not all against + the 15m swing with the trade | 203 | 53 | 50 | 0.172 | 0.181 |
| 58.6 | 15m close | the extreme and 10 percent, 1R | no other coin at the same side + the 15m swing with the trade + the touch in the first 2 hours | 232 | 60 | 50 | 0.172 | 0.163 |
| 58.6 | 15m close | beyond the next level, within 3 times, else the extreme, 1R | no other coin at the same side + the first 5m close beyond the level + an RSI divergence against the push | 251 | 65 | 50 | 0.171 | 0.138 |
| 58.5 | 15m close | the extreme, 1R | no other coin at the same side + the first 5m close beyond the level + an RSI divergence against the push | 260 | 68 | 50 | 0.169 | 0.147 |
| 58.4 | 15m close | the extreme and 25 percent, 1R | no other coin at the same side + the 15m swing with the trade + the touch in the first 2 hours | 231 | 60 | 50 | 0.169 | 0.13 |
| 58.3 | 15m close | beyond the next day or 4H level, within 4 times, 1R | the first 5m close beyond the level + the touch in the first 2 hours + an RSI divergence against the push | 168 | 44 | 50 | 0.167 | 0.189 |
| 58.2 | 15m close | the extreme, 1R | no other coin at the same side + the 15m swing with the trade | 237 | 62 | 50 | 0.165 | 0.132 |
| 58.2 | 15m close | the extreme and 10 percent, 1R | no other coin at the same side + the 15m swing with the trade | 237 | 62 | 50 | 0.165 | 0.152 |
| 58.1 | 15m close | half the extreme's distance, 1R | the trigger within 60 minutes + the touch in the first 2 hours + an RSI divergence against the push | 229 | 59 | 50 | 0.162 | 0.022 |
