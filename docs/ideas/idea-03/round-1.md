# Idea 3, phase 2, round 1 (learning)

Written by `node cockpit/research/ideas/idea-03/score.js learning r1` (2026-11-08T07:35 UTC) on the plays of `search.js`. 4494 events, 8640 slices tried (entry, stop, target and filter), every one counted. R on the order's risk, a stop is -1R.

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
| 85.8 | 15m close | beyond the next day or 4H level, within 4 times, 1.2R | no other coin at the same side | 130 | 34 | 53.8 | 45.5 | 0.185 | 0.128 | 4 of 4 |
| 85.8 | 15m close | beyond the next day or 4H level, within 4 times, 1.2R | the first 5m close after the touch beyond the level | 218 | 57 | 53.2 | 45.5 | 0.171 | 0.168 | 3 of 4 |
| 85.4 | 15m close | half the extreme's distance, near levelR | the trigger within 60 minutes of the touch | 335 | 87 | 50.1 | 40.8 | 0.218 | 0.058 | 4 of 4 |
| 84.6 | 15m close | beyond the next day or 4H level, within 4 times, 1.5R | no other coin at the same side | 123 | 32 | 49.6 | 40 | 0.24 | 0.159 | 4 of 4 |
| 84.2 | 15m close | half the extreme's distance, 1.2R | the trigger within 60 minutes of the touch | 335 | 87 | 53.1 | 45.5 | 0.169 | 0.01 | 3 of 4 |
| 82.2 | 15m line, cancel on a change against | beyond the next day or 4H level, within 4 times, near levelR | the first 5m close after the touch beyond the level | 115 | 30 | 50.4 | 41.4 | 0.212 | 0.284 | 3 of 4 |
| 82 | 15m close | half the extreme's distance, 1.5R | no other coin at the same side | 539 | 140 | 48.2 | 40 | 0.206 | 0.097 | 4 of 4 |
| 82 | 15m line, cancel on a change against | beyond the next day or 4H level, within 4 times, 1.2R | the first 5m close after the touch beyond the level | 119 | 31 | 53.8 | 45.5 | 0.183 | 0.236 | 3 of 4 |
| 81.4 | 15m close | half the extreme's distance, near levelR | no other coin at the same side | 539 | 140 | 48.6 | 40.8 | 0.182 | 0.082 | 4 of 4 |
| 81.4 | 15m close | half the extreme's distance, 1R | the trigger within 60 minutes of the touch | 335 | 87 | 57 | 50 | 0.14 | 0 | 3 of 4 |
| 81 | 15m close | half the extreme's distance, 2R | the trigger within 60 minutes of the touch | 335 | 87 | 42.4 | 33.3 | 0.272 | 0.07 | 4 of 4 |
| 80.6 | 15m close | beyond the next day or 4H level, within 4 times, near levelR | no other coin at the same side | 125 | 32 | 49.6 | 41.3 | 0.194 | 0.113 | 4 of 4 |
| 80.6 | 15m close | beyond the next day or 4H level, within 4 times, 1.5R | the first 5m close after the touch beyond the level | 205 | 53 | 47.3 | 40 | 0.183 | 0.209 | 3 of 4 |
| 80.6 | 15m close | beyond the next level, within 3 times, 1R | daily, 4H and 1H all with the trade | 204 | 53 | 56.9 | 50 | 0.137 | 0.113 | 3 of 4 |
| 80.4 | 15m close | half the extreme's distance, 1.5R | the trigger within 60 minutes of the touch | 335 | 87 | 47.8 | 40 | 0.194 | 0.055 | 4 of 4 |
| 79.2 | 15m close | half the extreme's distance, near levelR | majors (BTC, ETH) | 189 | 49 | 48.7 | 40.8 | 0.185 | 0.132 | 4 of 4 |
| 78.8 | 15m close | beyond the next day or 4H level, within 4 times, near levelR | the first 5m close after the touch beyond the level | 207 | 54 | 48.8 | 41.3 | 0.173 | 0.185 | 3 of 4 |
| 78.8 | 15m close | half the extreme's distance, near levelR | the sweep under 0.3 Asia ranges | 854 | 222 | 47.3 | 40.8 | 0.15 | 0.051 | 3 of 4 |
| 78.2 | 15m line, cancel on a change against | beyond the next day or 4H level, within 4 times, 2R | the first 5m close after the touch beyond the level | 107 | 28 | 42.1 | 33.3 | 0.262 | 0.311 | 3 of 4 |
| 78.2 | 15m line, cancel on a change against | beyond the next day or 4H level, within 4 times, 1.5R | the first 5m close after the touch beyond the level | 112 | 29 | 47.3 | 40 | 0.183 | 0.295 | 3 of 4 |
| 78.2 | 15m close | half the extreme's distance, 1R | no other coin at the same side | 540 | 140 | 55.9 | 50 | 0.119 | 0.021 | 3 of 4 |
| 78 | 15m line | beyond the next level, within 3 times, near levelR | daily, 4H and 1H all with the trade | 118 | 31 | 49.2 | 41.7 | 0.164 | 0.116 | 3 of 4 |
| 77.8 | 15m close | beyond the next day or 4H level, within 4 times, 1R | the first 5m close after the touch beyond the level | 221 | 57 | 56.1 | 50 | 0.122 | 0.132 | 3 of 4 |
| 77.4 | 15m close | half the extreme's distance, 2R | no other coin at the same side | 539 | 140 | 41 | 33.3 | 0.23 | 0.112 | 4 of 4 |
| 77.2 | 15m close | half the extreme's distance, 1.2R | no other coin at the same side | 539 | 140 | 51.2 | 45.5 | 0.127 | 0.06 | 3 of 4 |
| 77 | 15m line, cancel on a change against | beyond the next day or 4H level, within 4 times, 1R | the first 5m close after the touch beyond the level | 120 | 31 | 56.7 | 50 | 0.133 | 0.186 | 3 of 4 |
| 76.8 | 15m close | beyond the next day or 4H level, within 4 times, 2R | no other coin at the same side | 115 | 30 | 41.7 | 33.3 | 0.252 | 0.107 | 4 of 4 |
| 76.6 | 15m close | the extreme and 10 percent, 1.5R | the 15m swing at the touch with the trade | 514 | 134 | 46.7 | 40 | 0.167 | 0.115 | 3 of 4 |
| 76.2 | 15m close | half the extreme's distance, 1.5R | the sweep under 0.3 Asia ranges | 854 | 222 | 45.9 | 40 | 0.148 | 0.059 | 3 of 4 |
| 76.2 | 15m close | the extreme, near levelR | the 15m swing at the touch with the trade | 521 | 135 | 46.8 | 41.3 | 0.129 | 0.077 | 3 of 4 |
| 75.2 | 15m line, cancel on a change against | beyond the next level, within 3 times, near levelR | daily, 4H and 1H all with the trade | 104 | 27 | 49 | 41.9 | 0.155 | 0.1 | 3 of 4 |
| 75.2 | 15m close | beyond the next level, within 3 times, else the extreme, 1.2R | the 15m swing at the touch with the trade | 507 | 132 | 50.5 | 45.5 | 0.111 | 0.082 | 4 of 4 |
| 75 | 15m line | beyond the next level, within 3 times, 1R | daily, 4H and 1H all with the trade | 122 | 32 | 56.6 | 50 | 0.131 | 0.096 | 3 of 4 |
| 74.2 | 15m line | beyond the next level, within 3 times, 1.2R | daily, 4H and 1H all with the trade | 120 | 31 | 51.7 | 45.5 | 0.137 | 0.069 | 3 of 4 |
| 74.2 | 15m close | beyond the next day or 4H level, within 4 times, 1R | no other coin at the same side | 133 | 35 | 55.6 | 50 | 0.113 | 0.093 | 3 of 4 |
| 73.8 | 15m line | beyond the next level, within 3 times, 1.5R | daily, 4H and 1H all with the trade | 117 | 30 | 46.2 | 40 | 0.154 | 0.128 | 3 of 4 |
| 73.8 | 15m close | beyond the next level, within 3 times, 1.2R | daily, 4H and 1H all with the trade | 202 | 52 | 51.5 | 45.5 | 0.133 | 0.109 | 3 of 4 |
| 73.8 | 15m line | beyond the next day or 4H level, within 4 times, 1.2R | the first 5m close after the touch beyond the level | 137 | 36 | 51.1 | 45.5 | 0.124 | 0.137 | 3 of 4 |
| 73.8 | 15m close | the extreme and 10 percent, 1R | the 15m swing at the touch with the trade | 522 | 136 | 54.8 | 50 | 0.096 | 0.076 | 3 of 4 |
| 73.6 | 15m close | the extreme, 1.2R | majors (BTC, ETH) | 187 | 49 | 50.8 | 45.5 | 0.118 | 0.014 | 3 of 4 |

## The highest win rates (150 trades or more)

| Win rate | Entry | Stop and target | Filter | Trades | A year | Break even | R a trade | Random entry |
|---|---|---|---|---|---|---|---|---|
| 57 | 15m close | half the extreme's distance, 1R | the trigger within 60 minutes of the touch | 335 | 87 | 50 | 0.14 | 0 |
| 56.9 | 15m close | beyond the next level, within 3 times, 1R | daily, 4H and 1H all with the trade | 204 | 53 | 50 | 0.137 | 0.113 |
| 56.1 | 15m close | beyond the next day or 4H level, within 4 times, 1R | the first 5m close after the touch beyond the level | 221 | 57 | 50 | 0.122 | 0.132 |
| 55.9 | 15m close | half the extreme's distance, 1R | no other coin at the same side | 540 | 140 | 50 | 0.119 | 0.021 |
| 54.8 | 15m close | the extreme and 10 percent, 1R | the 15m swing at the touch with the trade | 522 | 136 | 50 | 0.096 | 0.076 |
| 54.7 | 15m close | beyond the next level, within 3 times, else the extreme, 1R | daily, 4H and 1H all with the trade | 232 | 60 | 50 | 0.095 | 0.093 |
| 54 | 15m close | the extreme, 1R | no other coin at the same side | 535 | 139 | 50 | 0.08 | 0.046 |
| 54 | 15m close | beyond the next level, within 3 times, else the extreme, 1R | the 15m swing at the touch with the trade | 511 | 133 | 50 | 0.08 | 0.073 |
| 54 | 15m close | beyond the next level, within 3 times, 1R | thin coins | 252 | 65 | 50 | 0.079 | 0.061 |
| 53.9 | 15m close | the extreme, 1R | at most 1 other coin at the same side | 812 | 211 | 50 | 0.079 | 0.062 |
| 53.9 | 15m close | beyond the next level, within 3 times, 1R | no other coin at the same side | 410 | 107 | 50 | 0.078 | 0.03 |
| 53.9 | 15m close | beyond the next level, within 3 times, else the extreme, 1R | at most 1 other coin at the same side | 785 | 204 | 50 | 0.078 | 0.056 |
| 53.9 | 15m close | beyond the next level, within 3 times, else the extreme, 1R | no other coin at the same side | 516 | 134 | 50 | 0.078 | 0.04 |
| 53.9 | 15m close | the extreme and 10 percent, 1R | no other coin at the same side | 531 | 138 | 50 | 0.077 | 0.062 |
| 53.8 | 15m close | the extreme and 25 percent, 1R | no other coin at the same side | 528 | 137 | 50 | 0.076 | 0.044 |
| 53.8 | 15m close | the extreme and 25 percent, 1R | the 15m swing at the touch with the trade | 517 | 134 | 50 | 0.075 | 0.073 |
| 53.8 | 15m close | half the extreme's distance, 1R | at most 1 other coin at the same side | 822 | 214 | 50 | 0.075 | 0.016 |
| 53.7 | 15m close | beyond the next day or 4H level, within 4 times, 1R | an RSI divergence against the push at the touch | 255 | 66 | 50 | 0.075 | 0.091 |
| 53.7 | 15m close | beyond the next level, within 3 times, 1R | the 15m swing at the touch with the trade | 443 | 115 | 50 | 0.074 | 0.058 |
| 53.7 | 15m close | the extreme and 10 percent, 1R | at most 1 other coin at the same side | 807 | 210 | 50 | 0.073 | 0.059 |
