# The setups of the autopsy program (D145)

Written by `rank.py` on the last 4 years (2022-10-17 to 2026-10-17). Each setup held 60 percent in each of the 4 years on its own trades one at a time per coin, both coin groups above 55 percent, and beat its random baseline by 10 points or more. R is R. Every trade is in Found under the setup's name, and the detector runs every setup live.

384 variants in 26 families. A family is one window, one level and one kind of trade; its variants are the condition sets the search kept, each judged on its own. The numbers of a family count each trade once.

## 1. After London: London high or low reversal

**The chain.** The window takes the reference session's high or low as its first side. The trade is a reversal at the level, confirmed by the first closed 5m or 15m change of character or break of structure the trade's way, entered at the confirmation's close, closed after 36 hours at the latest. Each variant adds its conditions, read at the confirmation, and names its entry timeframe, its stop and its target.

| Variant | Conditions | Entry | Stop | Target | Trades | Won | R a trade | The 4 years | Random |
|---|---|---|---|---|---|---|---|---|---|
| 1 | the nearest level behind more than 0.793R away, 5m RSI at least 7.67 against the trade, S/R channel 4H within 2.43 percent behind | 5m | sweep | 1.5R | 122 | 70% | +0.74 | 67% 78% 64% 71% | 40% |
| 2 | risk percent with the sweep stop at most 0.647, London session level more than 0.52 percent behind, 5m RSI at least 7.67 against the trade | 5m | sweep | 1.5R | 252 | 69% | +0.74 | 63% 69% 70% 75% | 42% |
| 3 | position in today's range toward the trade more than 0.794, position in the swing leg at most 0.0605, previous week level within 6.47 percent ahead | 15m | sweep | 1.5R | 160 | 69% | +0.73 | 76% 62% 75% 63% | 43% |
| 4 | risk percent with the sweep stop at most 0.647, 5m RSI at least 10.7 against the trade, previous week level more than 13.5 percent ahead | 5m | sweep | 1.5R | 126 | 68% | +0.71 | 60% 83% 65% 61% | 41% |
| 5 | risk percent with the sweep stop at most 0.647, London session level more than 0.52 percent behind, at most 2 levels in the path to 1.5R | 5m | sweep | 1.5R | 174 | 68% | +0.70 | 64% 71% 62% 75% | 45% |
| 6 | at most 2 levels in the path to 1.5R, London session level more than 0.711 percent behind, the order block 5m behind at most 0.314 percent tall | 5m | sweep | 1.5R | 131 | 67% | +0.68 | 61% 68% 68% 70% | 47% |
| 7 | position in the swing leg at most 0.0605, 5m RSI with the trade by more than 15.1, equal highs or lows 15m more than 19.8 percent behind | 15m | sweep | 1.5R | 121 | 67% | +0.64 | 72% 72% 65% 61% | 39% |
| 8 | sweep stop in ATRs at most 2.51, 5m EMA against the trade, London session level more than 0.165 percent behind | 5m | sweep | 1.5R | 296 | 67% | +0.67 | 67% 70% 64% 68% | 40% |
| 9 | Asia session level more than 1.57 percent behind, Liquidity Swings 1H within 3.43 percent ahead, Daily swing with the trade | 5m | swing | 1.5R | 120 | 67% | +0.57 | 69% 65% 71% 62% | 43% |
| 10 | sweep stop in ATRs at most 1.8, 5m EMA against the trade, 4H relative volume more than 0.803 | 5m | sweep | 1.5R | 125 | 66% | +0.66 | 65% 66% 65% 70% | 46% |
| 11 | at most 2 levels in the path to 1.5R, London session level more than 0.711 percent behind, the 1H turned within the last 7 candles | 5m | sweep | 1.5R | 133 | 66% | +0.65 | 63% 70% 60% 78% | 41% |
| 12 | position in the swing leg at most 0.0605, 15m RSI with the trade by more than 8.53, the order block 1H behind at most 0.922 percent tall | 15m | sweep | 1.5R | 182 | 66% | +0.63 | 73% 66% 60% 62% | 35% |
| 13 | sweep stop in ATRs at most 1.8, 5m RSI at least 7.67 against the trade, S/R channel 4H within 1.75 percent behind | 5m | sweep | 1.5R | 149 | 66% | +0.64 | 69% 70% 63% 63% | 42% |
| 14 | sweep stop in ATRs at most 2.51, London session level more than 0.711 percent behind, shallow no | 5m | sweep | 1.5R | 318 | 66% | +0.64 | 63% 72% 63% 65% | 41% |
| 15 | risk percent with the sweep stop at most 0.647, 5m RSI at least 10.7 against the trade, the FVG 5m behind more than 0.459 percent tall | 5m | sweep | 1.5R | 140 | 66% | +0.64 | 66% 70% 69% 61% | 43% |
| 16 | sweep stop in ATRs at most 2.84, 5m EMA against the trade, the order block 4H behind more than 2.83 percent tall | 5m | sweep | 1.5R | 172 | 66% | +0.64 | 67% 62% 65% 71% | 41% |
| 17 | risk percent with the sweep stop at most 0.8, London session level more than 0.711 percent behind, at most 4 levels in the path to 1.5R | 5m | sweep | 1.5R | 261 | 66% | +0.64 | 62% 67% 65% 67% | 46% |
| 18 | sweep stop in ATRs at most 2.17, 5m RSI at least 7.67 against the trade, the FVG 4H behind at most 0.553 percent tall | 5m | sweep | 1.5R | 171 | 65% | +0.64 | 71% 64% 61% 67% | 40% |
| 19 | sweep stop in ATRs at most 2.17, 5m RSI at least 7.67 against the trade, order block 4H within 2.46 percent behind | 5m | sweep | 1.5R | 261 | 65% | +0.63 | 72% 68% 61% 61% | 43% |
| 20 | sweep stop in ATRs at most 1.8, 5m RSI at least 7.67 against the trade, equal highs or lows 5m more than 19.4 percent behind | 5m | sweep | 1.5R | 165 | 65% | +0.62 | 65% 68% 64% 63% | 42% |
| 21 | 15m RSI at least 19.7 against the trade, sweep stop in ATRs at most 2.8, order block 1H more than 3.19 percent behind | 5m | zone | 1.5R | 142 | 65% | +0.60 | 63% 68% 64% 65% | 40% |
| 22 | sweep stop in ATRs at most 2.84, 5m EMA against the trade, 15m RSI at least 11.5 against the trade | 5m | sweep | 1.5R | 312 | 65% | +0.62 | 64% 71% 65% 61% | 41% |
| 23 | position in the swing leg at most 0.00456, 15m RSI with the trade by more than 8.53, order block 4H within 9.11 percent behind | 15m | sweep | 1.5R | 136 | 65% | +0.61 | 67% 61% 67% 64% | 36% |
| 24 | sweep stop in ATRs at most 2.17, London session level more than 0.711 percent behind, Daily swing with the trade | 5m | sweep | 1.5R | 133 | 65% | +0.62 | 61% 68% 61% 70% | 42% |
| 25 | sweep stop in ATRs at most 2.51, London session level more than 0.711 percent behind, equal highs or lows 1H within 26.2 percent ahead | 5m | sweep | 1.5R | 141 | 65% | +0.61 | 67% 64% 66% 61% | 37% |
| 26 | position in today's range toward the trade more than 0.777, the order block 4H behind at most 1.1 percent tall, 5m ATR percent at most 0.156 | 15m | swing | 1.5R | 124 | 65% | +0.43 | 60% 65% 68% 69% | 43% |
| 27 | sweep stop in ATRs at most 2.84, 5m EMA against the trade, S/R channel 4H within 1.75 percent behind | 5m | sweep | 1.5R | 157 | 64% | +0.61 | 66% 65% 66% 62% | 38% |
| 28 | sweep stop in ATRs at most 2.17, 5m EMA against the trade, the Daily turned within the last 7 candles | 5m | sweep | 1.5R | 266 | 64% | +0.61 | 64% 73% 62% 60% | 42% |
| 29 | sweep stop in ATRs at most 2.51, 5m EMA against the trade, Weekly EMA mixed or none | 5m | sweep | 1.5R | 140 | 64% | +0.61 | 67% 61% 65% 67% | 43% |
| 30 | sweep stop in ATRs at most 2.84, 15m RSI at least 19.9 against the trade, previous week level more than 9.47 percent behind | 5m | sweep | 1.5R | 165 | 64% | +0.61 | 60% 66% 64% 67% | 37% |
| 31 | sweep stop in ATRs at most 2.17, 5m RSI at least 7.67 against the trade, S/R channel 4H within 2.5 percent ahead | 5m | sweep | 1.5R | 327 | 64% | +0.61 | 69% 64% 62% 62% | 36% |
| 32 | position in the swing leg at most 0.00456, 15m RSI with the trade by more than 5.58, trendWith yes | 15m | sweep | 1.5R | 145 | 64% | +0.60 | 61% 66% 72% 61% | 52% |
| 33 | the nearest level ahead more than 0.393R away, 5m RSI at least 10.7 against the trade, the order block 4H behind more than 2.39 percent tall | 5m | sweep | 1.5R | 125 | 64% | +0.60 | 61% 69% 64% 61% | 42% |
| 34 | sweep stop in ATRs at most 2.17, London session level more than 0.711 percent behind, topDown no | 5m | sweep | 1.5R | 233 | 64% | +0.60 | 69% 64% 60% 67% | 43% |
| 35 | risk percent with the sweep stop at most 0.248, 5m RSI at least 7.67 against the trade, 5m relative volume at most 0.151 | 5m | sweep | 1.5R | 188 | 64% | +0.60 | 67% 62% 60% 66% | 45% |
| 36 | risk percent with the sweep stop at most 0.647, London session level more than 0.52 percent behind, the nearest level ahead more than 0.552R away | 5m | sweep | 1.5R | 146 | 64% | +0.59 | 63% 64% 61% 66% | 47% |
| 37 | risk percent with the sweep stop at most 0.422, London session level more than 0.397 percent behind | 5m | sweep | 1.5R | 245 | 64% | +0.59 | 60% 62% 70% 62% | 44% |
| 38 | sweep stop in ATRs at most 2.51, 5m RSI at least 7.67 against the trade, shallow no | 5m | sweep | 1.5R | 865 | 64% | +0.59 | 69% 65% 62% 61% | 40% |
| 39 | sweep stop in ATRs at most 1.8, 5m EMA against the trade, equal highs or lows 1H within 26.2 percent ahead | 5m | sweep | 1.5R | 137 | 64% | +0.59 | 66% 63% 61% 66% | 44% |
| 40 | sweep stop in ATRs at most 2.51, 5m EMA against the trade, the 1H turned within the last 1 candles | 5m | sweep | 1.5R | 137 | 64% | +0.59 | 62% 62% 66% 64% | 45% |
| 41 | risk percent with the sweep stop at most 0.873, London session level more than 0.897 percent behind, equal highs or lows 15m more than 5.14 percent ahead | 5m | zone | 1.5R | 137 | 64% | +0.55 | 60% 64% 62% 68% | 39% |
| 42 | risk percent with the sweep stop at most 0.158, the FVG 4H ahead at most 0.319 percent tall, the take more than 5 minutes after the window opened | 5m | sweep | 1.5R | 134 | 63% | +0.59 | 62% 61% 65% 66% | 44% |
| 43 | Sunday, previous 4H level ahead taken: yes, 4H relative volume at most 0.345 | 15m | sweep | 1.5R | 134 | 63% | +0.58 | 61% 64% 68% 63% | 40% |
| 44 | risk percent with the sweep stop at most 0.8, London session level more than 0.711 percent behind, Liquidity Swings 1H distance ahead present | 5m | sweep | 1.5R | 164 | 63% | +0.59 | 64% 62% 67% 60% | 40% |
| 45 | sweep stop in ATRs at most 2.51, 15m RSI at least 19.9 against the trade, rejected no | 5m | sweep | 1.5R | 347 | 63% | +0.59 | 67% 62% 64% 62% | 33% |
| 46 | sweep stop in ATRs at most 1.8, London session level more than 0.52 percent behind, the order block 1H ahead at most 2.3 percent tall | 5m | sweep | 1.5R | 166 | 63% | +0.58 | 62% 65% 62% 63% | 39% |
| 47 | risk percent with the sweep stop at most 0.248, 5m RSI at least 7.67 against the trade, the order block 5m ahead at most 0.057 percent tall | 5m | sweep | 1.5R | 176 | 63% | +0.58 | 66% 61% 61% 63% | 43% |
| 48 | London level ahead taken: yes, Sunday, 5m ATR percent more than 0.0809 | 15m | sweep | 1.5R | 129 | 63% | +0.57 | 62% 61% 61% 65% | 40% |
| 49 | position in the swing leg at most 0.00456, 15m RSI with the trade by more than 8.53, equal highs or lows 15m more than 5.62 percent ahead | 15m | sweep | 1.5R | 134 | 63% | +0.57 | 61% 62% 65% 63% | 41% |
| 50 | the nearest level behind more than 0.793R away, 5m RSI at least 7.67 against the trade, order block 1H within 3.76 percent behind | 5m | sweep | 1.5R | 182 | 63% | +0.57 | 60% 63% 60% 68% | 42% |
| 51 | sweep stop in ATRs at most 3.2, 5m RSI at least 10.7 against the trade, FVG 4H within 5.62 percent ahead | 5m | sweep | 1.5R | 548 | 63% | +0.57 | 61% 66% 62% 62% | 39% |
| 52 | risk percent with the sweep stop at most 0.647, 5m RSI at least 10.7 against the trade, Liquidity Swings 1H within 3.83 percent ahead | 5m | sweep | 1.5R | 139 | 63% | +0.56 | 61% 61% 63% 65% | 47% |
| 53 | sweep stop in ATRs at most 1.8, 5m EMA against the trade, order block 1H within 3.76 percent behind | 5m | sweep | 1.5R | 203 | 63% | +0.56 | 65% 60% 62% 64% | 43% |
| 54 | risk percent with the sweep stop at most 0.335, London session level more than 0.304 percent behind, the 4H turned within the last 26 candles | 5m | sweep | 1.5R | 232 | 62% | +0.56 | 61% 69% 61% 60% | 41% |
| 55 | sweep stop in ATRs at most 2.51, 5m EMA against the trade, the FVG 5m behind more than 0.459 percent tall | 5m | sweep | 1.5R | 208 | 62% | +0.56 | 70% 61% 61% 62% | 44% |
| 56 | risk percent with the sweep stop at most 0.8, London session level more than 0.711 percent behind, 4H relative volume more than 0.803 | 5m | sweep | 1.5R | 144 | 62% | +0.56 | 60% 65% 64% 61% | 40% |
| 57 | sweep stop in ATRs at most 1.8, 5m EMA against the trade, equal highs or lows 15m within 27.8 percent behind | 5m | sweep | 1.5R | 202 | 62% | +0.56 | 65% 62% 62% 61% | 40% |
| 58 | sweep stop in ATRs at most 1.8, 5m EMA against the trade, FVG 1H more than 0.91 percent ahead | 5m | sweep | 1.5R | 247 | 62% | +0.56 | 65% 62% 63% 61% | 37% |
| 59 | sweep stop in ATRs at most 2.84, 15m RSI at least 19.9 against the trade, FVG 5m within 0.302 percent ahead | 5m | sweep | 1.5R | 246 | 62% | +0.55 | 60% 61% 65% 62% | 42% |
| 60 | 15m RSI with the trade by more than 8.35, the order block 4H behind at most 1.1 percent tall, 5m swing bias with the trade | 15m | zone | 1.5R | 129 | 62% | +0.47 | 60% 60% 67% 62% | 47% |
| 61 | S/R channel 1H more than 4.02 percent behind, 15m RSI not more than 3.93 against the trade, 4H relative volume at most 0.764 | 5m | swing | 1.5R | 163 | 62% | +0.53 | 60% 64% 62% 61% | 44% |
| 62 | sweep stop in ATRs at most 2.51, 5m EMA against the trade, previous day level more than 4.97 percent behind | 5m | sweep | 1.5R | 178 | 61% | +0.53 | 60% 64% 60% 61% | 40% |
| 63 | Wednesday, the nearest level ahead more than 0.373R away, S/R channel 15m more than 0.204 percent ahead | 15m | swing | 1.5R | 166 | 61% | +0.51 | 61% 61% 61% 60% | 43% |

All variants together, each trade once: 3564 trades, 55% won, +0.36R a trade. One trade per coin at a time inside the family: 3461 trades, 54% won.

## 2. After NY PM: NY PM high or low reversal

**The chain.** The window takes the reference session's high or low as its first side. The trade is a reversal at the level, confirmed by the first closed 5m or 15m change of character or break of structure the trade's way, entered at the confirmation's close, closed after 36 hours at the latest. Each variant adds its conditions, read at the confirmation, and names its entry timeframe, its stop and its target.

| Variant | Conditions | Entry | Stop | Target | Trades | Won | R a trade | The 4 years | Random |
|---|---|---|---|---|---|---|---|---|---|
| 1 | sweep stop in ATRs at most 2.71, 5m RSI at least 10.1 against the trade, New York AM session level within 0.531 percent behind | 5m | sweep | 1.5R | 132 | 71% | +0.78 | 77% 68% 67% 71% | 46% |
| 2 | sweep stop in ATRs at most 2.71, 5m EMA against the trade, 4H EMA mixed or none | 5m | sweep | 1.5R | 148 | 67% | +0.67 | 64% 77% 61% 67% | 41% |
| 3 | at most 4 levels in the path to 1.5R, 5m RSI at least 10.1 against the trade, S/R channel 15m within 1.33 percent ahead | 5m | sweep | 1.5R | 276 | 67% | +0.67 | 72% 62% 60% 70% | 42% |
| 4 | sweep stop in ATRs at most 3.05, 5m RSI at least 10.1 against the trade, equal highs or lows 15m within 9.79 percent ahead | 5m | sweep | 1.5R | 214 | 66% | +0.66 | 75% 64% 60% 68% | 39% |
| 5 | Sunday, position in the previous day's range toward the trade more than 1.13, the reference range percent at most 1.23 | 15m | sweep | 1.5R | 154 | 66% | +0.67 | 62% 73% 72% 62% | 43% |
| 6 | sweep stop in ATRs at most 3.05, 5m RSI at least 10.1 against the trade, 4H EMA mixed or none | 5m | sweep | 1.5R | 225 | 66% | +0.66 | 64% 65% 64% 73% | 40% |
| 7 | sweep stop in ATRs at most 2.07, 5m RSI at least 10.1 against the trade, previous 4H level within 0.653 percent behind | 5m | sweep | 1.5R | 233 | 66% | +0.64 | 70% 61% 67% 65% | 46% |
| 8 | Sunday, position in the previous day's range toward the trade more than 1.13, 1H RSI not more than 4.27 with the trade | 15m | sweep | 1.5R | 133 | 65% | +0.64 | 62% 69% 65% 66% | 50% |
| 9 | the nearest level ahead more than 0.899R away, FVG 4H within 0.755 percent behind, FVG 4H within 2.55 percent ahead | 5m | sweep | 1.5R | 155 | 65% | +0.63 | 62% 61% 74% 65% | 45% |
| 10 | sweep stop in ATRs at most 3.05, 5m RSI at least 10.1 against the trade, position in today's range toward the trade more than 0.425 | 5m | sweep | 1.5R | 132 | 65% | +0.63 | 69% 63% 64% 64% | 36% |
| 11 | Sunday, position in the previous day's range toward the trade more than 1.13, FVG 5m within 0.344 percent behind | 15m | sweep | 1.5R | 126 | 65% | +0.64 | 61% 67% 61% 68% | 43% |
| 12 | the nearest level ahead more than 0.381R away, 5m RSI at least 10.1 against the trade, New York AM session level within 1.72 percent behind | 5m | sweep | 1.5R | 205 | 65% | +0.62 | 67% 62% 62% 68% | 39% |
| 13 | Sunday, 4H RSI with the trade by more than 13.2, S/R channel 15m distance ahead present | 5m | swing | 1.5R | 136 | 65% | +0.60 | 60% 75% 66% 61% | 43% |
| 14 | sweep stop in ATRs at most 2.39, 5m EMA against the trade, the order block 4H ahead more than 2.41 percent tall | 5m | sweep | 1.5R | 185 | 64% | +0.61 | 68% 66% 62% 63% | 43% |
| 15 | sweep stop in ATRs at most 2.39, 5m EMA against the trade, the order block 4H behind at most 2.01 percent tall | 5m | sweep | 1.5R | 223 | 64% | +0.60 | 63% 61% 65% 68% | 43% |
| 16 | risk percent with the sweep stop at most 0.27, 5m RSI at least 7.19 against the trade, the reference range percent at most 0.765 | 5m | sweep | 1.5R | 152 | 64% | +0.60 | 69% 60% 60% 63% | 52% |
| 17 | sweep stop in ATRs at most 2.71, 5m RSI at least 10.1 against the trade, S/R channel 1H within 2.66 percent ahead | 5m | sweep | 1.5R | 395 | 64% | +0.59 | 64% 61% 61% 69% | 43% |
| 18 | risk percent with the sweep stop at most 0.27, 15m RSI at least 15 against the trade, 4H relative volume at most 0.749 | 5m | sweep | 1.5R | 127 | 64% | +0.59 | 68% 63% 64% 61% | 48% |
| 19 | sweep stop in ATRs at most 2.39, 5m RSI at least 10.1 against the trade, takesP4 no | 5m | sweep | 1.5R | 425 | 64% | +0.59 | 62% 61% 60% 72% | 44% |
| 20 | Sunday, the Daily turned within the last 2 candles, London level behind taken: yes | 15m | zone | 1.5R | 121 | 64% | +0.57 | 61% 67% 71% 60% | 36% |
| 21 | risk percent with the sweep stop at most 0.455, New York PM session level more than 0.431 percent behind, the order block 5m behind more than 0.119 percent tall | 5m | sweep | 1.5R | 173 | 64% | +0.59 | 67% 64% 60% 63% | 50% |
| 22 | the nearest level ahead more than 0.381R away, 5m RSI at least 10.1 against the trade, S/R channel 1H within 1.48 percent behind | 5m | sweep | 1.5R | 151 | 64% | +0.59 | 62% 60% 61% 70% | 39% |
| 23 | the nearest level ahead more than 0.538R away, S/R channel 4H more than 11.6 percent ahead, the Weekly turned within the last 13 candles | 5m | sweep | 1.5R | 137 | 64% | +0.59 | 64% 61% 65% 62% | 50% |
| 24 | sweep stop in ATRs at most 3.05, 5m RSI at least 10.1 against the trade, the order block 4H behind at most 1.71 percent tall | 5m | sweep | 1.5R | 279 | 63% | +0.59 | 63% 60% 63% 67% | 37% |
| 25 | risk percent with the sweep stop at most 0.455, 5m RSI at least 10.1 against the trade, the order block 5m behind more than 0.201 percent tall | 5m | sweep | 1.5R | 134 | 63% | +0.59 | 60% 61% 61% 71% | 40% |
| 26 | sweep stop in ATRs at most 3.05, 5m RSI at least 10.1 against the trade, Asia session level within 1.13 percent ahead | 5m | sweep | 1.5R | 153 | 63% | +0.58 | 70% 60% 61% 61% | 48% |
| 27 | risk percent with the sweep stop at most 0.455, New York PM session level more than 0.431 percent behind, the 15m turned within the last 10 candles | 5m | sweep | 1.5R | 142 | 63% | +0.58 | 60% 65% 66% 63% | 43% |
| 28 | sweep stop in ATRs at most 2.39, New York PM session level more than 1.12 percent behind, 5m RSI at least 5.29 against the trade | 5m | sweep | 1.5R | 188 | 63% | +0.58 | 65% 61% 62% 68% | 46% |
| 29 | risk percent with the sweep stop at most 0.559, New York PM session level more than 0.558 percent behind, sweep stop in ATRs at most 3.05 | 5m | sweep | 1.5R | 234 | 63% | +0.58 | 65% 66% 62% 61% | 42% |
| 30 | sweep stop in ATRs at most 2.39, 5m EMA against the trade, shallow no | 5m | sweep | 1.5R | 302 | 63% | +0.58 | 60% 64% 62% 66% | 40% |
| 31 | sweep stop in ATRs at most 2.71, 5m EMA against the trade, the take at most 30 minutes after the window opened | 5m | sweep | 1.5R | 253 | 63% | +0.58 | 63% 61% 62% 67% | 42% |
| 32 | position in the previous day's range toward the trade at most -0.179, Monday, previous 4H level behind taken: yes | 15m | zone | 1.5R | 170 | 63% | +0.45 | 60% 60% 67% 64% | 40% |
| 33 | sweep stop in ATRs at most 3.05, 5m RSI at least 10.1 against the trade, S/R channel 15m within 0.581 percent ahead | 5m | sweep | 1.5R | 245 | 63% | +0.57 | 65% 60% 63% 63% | 44% |
| 34 | Sunday, position in the previous day's range toward the trade more than 1.13, Asia session level within 1.41 percent ahead | 15m | sweep | 1.5R | 140 | 63% | +0.59 | 61% 66% 60% 64% | 39% |
| 35 | sweep stop in ATRs at most 2.71, 5m RSI at least 10.1 against the trade, premium no | 5m | sweep | 1.5R | 199 | 63% | +0.57 | 63% 60% 62% 66% | 41% |
| 36 | Sunday, the 1H turned within the last 1 candles, 4H RSI not more than 1.51 against the trade | 15m | sweep | 1.5R | 139 | 63% | +0.56 | 60% 67% 64% 61% | 41% |
| 37 | the nearest level ahead more than 0.899R away, FVG 4H within 0.367 percent behind, the order block 1H ahead more than 0.514 percent tall | 5m | sweep | 1.5R | 120 | 62% | +0.56 | 62% 60% 70% 61% | 41% |
| 38 | risk percent with the sweep stop at most 0.36, New York PM session level more than 0.33 percent behind, the confirmation at most 190 minutes after the window opened | 5m | sweep | 1.5R | 192 | 62% | +0.55 | 61% 62% 62% 63% | 42% |
| 39 | risk percent with the sweep stop at most 0.27, New York PM session level more than 0.251 percent behind, the Weekly turned within the last 27 candles | 5m | sweep | 1.5R | 155 | 62% | +0.55 | 61% 62% 61% 66% | 35% |
| 40 | risk percent with the sweep stop at most 0.36, the FVG 1H behind more than 2.31 percent tall, the 1H turned more than 6 candles ago | 5m | sweep | 1.5R | 139 | 62% | +0.55 | 62% 60% 65% 61% | 38% |
| 41 | previous week level within 1.4 percent behind, the FVG 5m ahead at most 0.123 percent tall, the FVG 5m behind at most 0.773 percent tall | 5m | swing | 1.5R | 123 | 62% | +0.40 | 62% 65% 62% 60% | 39% |
| 42 | sweep stop in ATRs at most 2.71, 5m EMA against the trade, FVG 1H within 0.915 percent behind | 5m | sweep | 1.5R | 218 | 61% | +0.54 | 62% 60% 63% 61% | 47% |
| 43 | sweep stop in ATRs at most 1.7, 5m EMA against the trade, the order block 4H ahead more than 1.19 percent tall | 5m | sweep | 1.5R | 251 | 61% | +0.53 | 62% 61% 63% 61% | 41% |
| 44 | sweep stop in ATRs at most 1.7, the FVG 5m ahead more than 0.768 percent tall, the FVG 5m behind more than 0.467 percent tall | 5m | sweep | 1.5R | 154 | 61% | +0.53 | 62% 60% 61% 62% | 45% |
| 45 | risk percent with the sweep stop at most 0.559, 5m RSI at least 10.1 against the trade, position in the previous day's range toward the trade more than -0.0799 | 5m | sweep | 1.5R | 342 | 61% | +0.52 | 60% 61% 60% 62% | 43% |
| 46 | risk percent with the sweep stop at most 0.27, 5m RSI at least 7.19 against the trade, FVG 1H within 0.719 percent ahead | 5m | sweep | 1.5R | 167 | 60% | +0.51 | 60% 61% 61% 60% | 43% |

All variants together, each trade once: 2764 trades, 58% won, +0.43R a trade. One trade per coin at a time inside the family: 2655 trades, 58% won.

## 3. After NY PM: NY AM high or low reversal

**The chain.** The window takes the reference session's high or low as its first side. The trade is a reversal at the level, confirmed by the first closed 5m or 15m change of character or break of structure the trade's way, entered at the confirmation's close, closed after 36 hours at the latest. Each variant adds its conditions, read at the confirmation, and names its entry timeframe, its stop and its target.

| Variant | Conditions | Entry | Stop | Target | Trades | Won | R a trade | The 4 years | Random |
|---|---|---|---|---|---|---|---|---|---|
| 1 | Monday, position in the previous day's range toward the trade at most -0.185, the FVG 4H behind at most 1.26 percent tall | 5m | swing | 1.5R | 174 | 67% | +0.62 | 62% 64% 71% 70% | 41% |
| 2 | 4H RSI with the trade by more than 10.3, Sunday, equal highs or lows 15m within 54.2 percent behind | 5m | swing | 1.5R | 138 | 67% | +0.60 | 68% 65% 73% 61% | 38% |
| 3 | Monday, previous week level behind taken: yes, London level behind taken: yes | 5m | swing | 1.5R | 139 | 66% | +0.61 | 60% 62% 77% 65% | 53% |
| 4 | Monday, position in the previous day's range toward the trade at most -0.478, S/R channel 1H within 3.17 percent ahead | 5m | zone | 1.5R | 189 | 66% | +0.58 | 62% 60% 65% 83% | 45% |
| 5 | Monday, position in the previous day's range toward the trade at most 0.516, 1H relative volume more than 0.556 | 15m | zone | 1.5R | 168 | 66% | +0.55 | 60% 67% 63% 77% | 41% |
| 6 | Monday, refNothing yes, previous day level within 3.1 percent behind | 15m | sweep | 1.5R | 153 | 65% | +0.62 | 68% 61% 61% 72% | 44% |
| 7 | Monday, New York PM session level within 1.02 percent ahead, previous day level more than 1.91 percent ahead | 15m | zone | 1.5R | 124 | 65% | +0.54 | 62% 67% 70% 61% | 38% |
| 8 | Sunday, 4H relative volume at most 0.409, New York AM session level more than 0.272 percent behind | 15m | swing | 1.5R | 121 | 65% | +0.58 | 65% 67% 63% 67% | 49% |
| 9 | the take more than 80 minutes after the window opened, the 4H turned within the last 4 candles, 4H RSI not more than 7.31 against the trade | 15m | swing | 1.5R | 141 | 65% | +0.51 | 62% 73% 67% 60% | 45% |
| 10 | Monday, position in the previous day's range toward the trade at most 0.156, London session level more than 1.2 percent ahead | 15m | zone | 1.5R | 178 | 65% | +0.53 | 63% 61% 67% 71% | 43% |
| 11 | Monday, position in the previous day's range toward the trade at most -0.157, the FVG 1H ahead at most 0.614 percent tall | 5m | zone | 1.5R | 161 | 65% | +0.55 | 65% 60% 64% 71% | 38% |
| 12 | Monday, position in the previous day's range toward the trade at most 0.0833, London session level within 1.5 percent behind | 5m | zone | 1.5R | 172 | 65% | +0.54 | 60% 65% 74% 61% | 48% |
| 13 | order block 4H within 1.29 percent ahead, FVG 1H more than 1.58 percent ahead, previous week level more than 3.56 percent ahead | 15m | swing | 1.5R | 121 | 64% | +0.51 | 67% 68% 62% 62% | 37% |
| 14 | Monday, 4H RSI at least 8.81 against the trade, the FVG 5m ahead at most 0.303 percent tall | 5m | swing | 1.5R | 160 | 64% | +0.55 | 61% 61% 67% 74% | 35% |
| 15 | Monday, S/R channel 4H within 3.78 percent ahead, 5m ATR percent more than 0.138 | 15m | zone | 1.5R | 157 | 64% | +0.50 | 60% 62% 67% 68% | 39% |
| 16 | Monday, the FVG 4H behind at most 0.726 percent tall, previous week level more than 6.85 percent ahead | 5m | swing | 2R | 123 | 64% | +0.82 | 61% 64% 63% 68% | 39% |
| 17 | Monday, the FVG 4H behind at most 0.949 percent tall, 5m ATR percent more than 0.134 | 15m | swing | 1.5R | 120 | 64% | +0.55 | 60% 62% 70% 63% | 40% |
| 18 | Sunday, the low taken before, previous day level within 7.4 percent ahead | 15m | swing | 1.5R | 189 | 64% | +0.55 | 63% 60% 66% 67% | 43% |
| 19 | previous week level within 1.29 percent behind, order block 5m within 0.555 percent ahead, the FVG 5m behind more than 0.122 percent tall | 15m | swing | 1.5R | 127 | 64% | +0.45 | 60% 61% 72% 62% | 46% |
| 20 | no S/R channel 15m behind, sweep stop in ATRs at most 2.94, FVG 5m more than 0.183 percent behind | 15m | zone | 1.5R | 124 | 64% | +0.50 | 63% 63% 65% 63% | 39% |
| 21 | Monday, position in the previous day's range toward the trade at most -0.157, order block 4H within 3.33 percent behind | 5m | zone | 1.5R | 143 | 64% | +0.51 | 65% 64% 61% 67% | 41% |
| 22 | 5m RSI at least 1.14 against the trade, lateTake yes, FVG 5m more than 0.124 percent behind | 15m | zone | 1.5R | 132 | 64% | +0.52 | 65% 68% 60% 61% | 43% |
| 23 | 5m RSI at least 11.6 against the trade, sweep stop in ATRs at most 2.89, the FVG 5m ahead at most 0.34 percent tall | 5m | sweep | 1.5R | 237 | 63% | +0.57 | 68% 61% 61% 62% | 42% |
| 24 | 5m RSI at least 11.6 against the trade, risk percent with the sweep stop at most 0.432, the FVG 5m behind more than 0.257 percent tall | 5m | sweep | 1.5R | 121 | 63% | +0.57 | 67% 60% 62% 62% | 37% |
| 25 | Monday, previous week level within 5.17 percent behind, previous day level more than 1.24 percent ahead | 15m | zone | 1.5R | 166 | 63% | +0.45 | 60% 62% 64% 64% | 42% |
| 26 | the take more than 80 minutes after the window opened, previous day level within 1.54 percent ahead, S/R channel 15m within 0.552 percent ahead | 15m | sweep | 1.5R | 120 | 62% | +0.55 | 70% 61% 62% 61% | 42% |
| 27 | Monday, position in the previous day's range toward the trade at most -0.501, position in the swing leg at most 0.855 | 5m | swing | 1.5R | 214 | 62% | +0.50 | 60% 61% 62% 67% | 36% |
| 28 | Sunday, 4H RSI with the trade by more than 5.8, zoneSr no | 5m | swing | 1.5R | 137 | 62% | +0.49 | 63% 62% 62% 61% | 50% |
| 29 | Monday, position in the previous day's range toward the trade at most 0.0833, S/R channel 1H within 1.64 percent behind | 5m | zone | 1.5R | 163 | 62% | +0.46 | 61% 60% 63% 64% | 40% |
| 30 | Sunday, what the killzone before did nothing, New York PM session level more than 0.157 percent ahead | 15m | zone | 1.5R | 139 | 62% | +0.51 | 60% 62% 62% 62% | 42% |
| 31 | Sunday, London session level more than 2.05 percent ahead, equal highs or lows 5m more than 0.889 percent ahead | 15m | zone | 1.5R | 152 | 62% | +0.47 | 62% 61% 63% 60% | 47% |
| 32 | Monday, S/R channel 1H within 0.876 percent ahead, refContinued no | 15m | sweep | 1.5R | 131 | 62% | +0.52 | 66% 60% 61% 61% | 37% |
| 33 | 5m RSI at least 11.6 against the trade, at most 4 levels in the path to 1.5R, order block 4H more than 6.7 percent ahead | 5m | sweep | 1.5R | 136 | 62% | +0.54 | 62% 60% 62% 64% | 45% |
| 34 | sweep stop in ATRs at most 1.84, the FVG 1H behind more than 2.42 percent tall, 1H EMA against the trade | 5m | sweep | 1.5R | 137 | 61% | +0.53 | 62% 62% 61% 60% | 37% |
| 35 | Sunday, 4H RSI with the trade by more than 1.25, zoneFvg yes | 15m | swing | 1.5R | 186 | 61% | +0.47 | 60% 65% 62% 60% | 43% |
| 36 | 5m RSI at least 11.6 against the trade, at most 4 levels in the path to 1.5R, 4H RSI not more than 3.83 against the trade | 5m | sweep | 1.5R | 201 | 60% | +0.50 | 60% 61% 60% 60% | 44% |

All variants together, each trade once: 2640 trades, 58% won, +0.40R a trade. One trade per coin at a time inside the family: 2263 trades, 57% won.

## 4. NY midday: NY AM high or low break

**The chain.** The window takes the reference session's high or low as its first side. The trade is a continuation through the level, confirmed by the first closed 5m or 15m change of character or break of structure the trade's way, entered at the confirmation's close, closed after 36 hours at the latest. Each variant adds its conditions, read at the confirmation, and names its entry timeframe, its stop and its target.

| Variant | Conditions | Entry | Stop | Target | Trades | Won | R a trade | The 4 years | Random |
|---|---|---|---|---|---|---|---|---|---|
| 1 | Thursday, previous week level more than 14.6 percent behind, position in the swing leg at most 0.0681 | 15m | sweep | 1.5R | 156 | 68% | +0.70 | 69% 69% 64% 74% | 40% |
| 2 | Thursday, S/R channel 4H more than 5.67 percent behind, previous day level within 3.11 percent ahead | 15m | sweep | 1.5R | 127 | 68% | +0.69 | 73% 62% 71% 63% | 47% |
| 3 | 1H relative volume at most 0.25, the FVG 5m behind more than 0.34 percent tall, equal highs or lows 15m within 56.3 percent behind | 15m | zone | 1.5R | 129 | 67% | +0.65 | 62% 74% 60% 70% | 40% |
| 4 | 4H RSI with the trade by more than 14.8, the order block 4H behind at most 1.33 percent tall, order block 4H more than 1.29 percent behind | 15m | zone | 1.5R | 122 | 66% | +0.57 | 62% 70% 75% 62% | 43% |
| 5 | Friday, Weekly swing against the trade, New York AM session level within 0.223 percent ahead | 15m | zone | 1.5R | 122 | 66% | +0.57 | 65% 67% 67% 65% | 50% |
| 6 | Thursday, S/R channel 4H more than 5.67 percent behind, the 15m turned within the last 6 candles | 15m | sweep | 1.5R | 146 | 65% | +0.63 | 73% 70% 61% 61% | 44% |
| 7 | Liquidity Swings 1H more than 8.29 percent behind, 1H ATR percent at most 1.1, equal highs or lows 5m within 36.7 percent behind | 5m | zone | 1.5R | 120 | 65% | +0.58 | 63% 62% 73% 63% | 41% |
| 8 | Thursday, previous week level more than 14.6 percent behind, previous day level within 4 percent ahead | 15m | sweep | 1.5R | 171 | 65% | +0.62 | 73% 60% 63% 63% | 42% |
| 9 | Thursday, New York AM session level more than 0.454 percent ahead, previous day level more than 1.98 percent behind | 15m | swing | 1.5R | 122 | 65% | +0.55 | 71% 62% 64% 60% | 47% |
| 10 | Friday, Weekly swing against the trade, the order block 4H behind at most 2.14 percent tall | 15m | zone | 1.5R | 149 | 64% | +0.55 | 63% 71% 61% 62% | 43% |
| 11 | Thursday, S/R channel 4H more than 5.67 percent behind, no Liquidity Swings 1H behind | 15m | sweep | 1.5R | 129 | 64% | +0.61 | 76% 63% 60% 63% | 52% |
| 12 | 4H RSI with the trade by more than 14.8, the FVG 1H ahead more than 0.846 percent tall, 15m RSI not more than 22.1 with the trade | 15m | zone | 1.5R | 131 | 64% | +0.54 | 63% 69% 62% 64% | 46% |
| 13 | previous week level within 1.24 percent ahead, order block 1H more than 1.78 percent behind, FVG 4H more than 1.27 percent behind | 5m | swing | 1.5R | 136 | 64% | +0.53 | 61% 67% 62% 67% | 38% |
| 14 | Friday, the order block 4H behind at most 2.11 percent tall, order block 4H within 3.24 percent ahead | 5m | zone | 1.5R | 124 | 64% | +0.49 | 60% 70% 65% 64% | 41% |
| 15 | Friday, order block 1H within 0.776 percent ahead, S/R channel 15m within 1.03 percent behind | 15m | sweep | 1.5R | 124 | 64% | +0.59 | 61% 62% 64% 68% | 35% |
| 16 | Friday, Weekly swing against the trade, previous week level more than 8.45 percent behind | 15m | zone | 1.5R | 135 | 64% | +0.57 | 66% 67% 60% 63% | 44% |
| 17 | S/R channel 4H more than 10.2 percent ahead, the order block 5m behind at most 0.284 percent tall, order block 4H within 18.2 percent ahead | 15m | zone | 1.5R | 128 | 63% | +0.55 | 61% 63% 68% 62% | 48% |
| 18 | Thursday, S/R channel 4H more than 5.67 percent behind, FVG 4H within 4.54 percent behind | 15m | sweep | 1.5R | 166 | 63% | +0.58 | 67% 62% 63% 61% | 41% |
| 19 | Friday, order block 1H within 0.698 percent behind, order block 5m within 2.01 percent ahead | 5m | sweep | 1.5R | 136 | 63% | +0.56 | 68% 61% 61% 60% | 41% |
| 20 | 4H RSI with the trade by more than 17.4, order block 4H more than 12.8 percent behind, the order block 1H behind at most 1.34 percent tall | 15m | sweep | 1.5R | 133 | 63% | +0.57 | 63% 63% 65% 60% | 42% |
| 21 | Friday, rejected no, 15m relative volume at most 1.99 | 15m | swing | 1.5R | 130 | 63% | +0.46 | 61% 60% 64% 68% | 45% |
| 22 | Friday, New York AM session level within 0.205 percent ahead, equal highs or lows 5m more than 6.53 percent ahead | 5m | zone | 1.5R | 132 | 63% | +0.51 | 63% 61% 63% 64% | 41% |
| 23 | Friday, the confirmation more than 100 minutes after the window opened, previous 4H level within 0.503 percent ahead | 5m | sweep | 1.5R | 139 | 63% | +0.56 | 64% 62% 61% 62% | 47% |
| 24 | Friday, rejected no, FVG 1H more than 0.35 percent ahead | 5m | swing | 1.5R | 168 | 62% | +0.45 | 62% 62% 61% 64% | 38% |
| 25 | Friday, the nearest level ahead more than 0.396R away, previous week level within 9.94 percent ahead | 5m | swing | 1.5R | 122 | 62% | +0.44 | 62% 64% 62% 62% | 48% |
| 26 | Friday, 4H ATR percent at most 1.67, Asia session level within 1.74 percent behind | 15m | sweep | 1.5R | 145 | 62% | +0.53 | 60% 61% 63% 64% | 39% |
| 27 | previous week level ahead taken: yes, 15m relative volume at most 0.0817, S/R channel 15m within 1.93 percent behind | 5m | swing | 1.5R | 126 | 62% | +0.49 | 63% 60% 61% 63% | 43% |
| 28 | Friday, 1H relative volume more than 1.23, the FVG 4H behind at most 1.22 percent tall | 5m | zone | 1.5R | 126 | 62% | +0.38 | 62% 63% 62% 61% | 40% |
| 29 | Friday, 1H ATR percent at most 0.766, equal highs or lows 15m within 37.2 percent ahead | 5m | zone | 1.5R | 131 | 62% | +0.41 | 60% 62% 65% 62% | 44% |
| 30 | Friday, the order block 5m ahead at most 0.0741 percent tall, the Daily turned within the last 17 candles | 15m | sweep | 1.5R | 144 | 62% | +0.51 | 61% 60% 63% 63% | 44% |
| 31 | previous day level more than 12.1 percent behind, Asia session level within 1.4 percent ahead, the order block 1H ahead at most 1.8 percent tall | 15m | sweep | 1.5R | 128 | 62% | +0.54 | 64% 64% 60% 61% | 42% |
| 32 | Friday, 4H ATR percent at most 1.67, equal highs or lows 15m within 21.1 percent behind | 15m | sweep | 1.5R | 164 | 62% | +0.52 | 60% 61% 63% 62% | 38% |
| 33 | Friday, risk percent with the sweep stop more than 0.00525, the order block 1H ahead at most 1 percent tall | 5m | swing | 1.5R | 148 | 61% | +0.39 | 62% 62% 61% 61% | 42% |
| 34 | Friday, rejected no, the order block 5m ahead at most 0.373 percent tall | 5m | zone | 1.5R | 162 | 61% | +0.39 | 60% 64% 61% 60% | 44% |
| 35 | Friday, 1H ATR percent at most 0.967, New York AM session level within 0.205 percent ahead | 5m | zone | 1.5R | 142 | 61% | +0.42 | 60% 60% 62% 60% | 32% |

All variants together, each trade once: 2383 trades, 59% won, +0.43R a trade. One trade per coin at a time inside the family: 2142 trades, 58% won.

## 5. London: Asia high or low break

**The chain.** The window takes the reference session's high or low as its first side. The trade is a continuation through the level, confirmed by the first closed 5m or 15m change of character or break of structure the trade's way, entered at the confirmation's close, closed after 36 hours at the latest. Each variant adds its conditions, read at the confirmation, and names its entry timeframe, its stop and its target.

| Variant | Conditions | Entry | Stop | Target | Trades | Won | R a trade | The 4 years | Random |
|---|---|---|---|---|---|---|---|---|---|
| 1 | clearPath yes, 4H relative volume at most 0.322, the order block 1H behind more than 0.464 percent tall | 5m | zone | 1.5R | 136 | 66% | +0.60 | 75% 73% 60% 60% | 41% |
| 2 | the order block 5m behind at most 0.0478 percent tall, 4H RSI with the trade by more than 3.31, the Weekly turned more than 6 candles ago | 15m | zone | 1.5R | 142 | 65% | +0.58 | 64% 66% 62% 68% | 41% |
| 3 | Liquidity Swings 1H within 2.04 percent ahead, equal highs or lows 15m more than 19.5 percent behind, Asia session level within 0.715 percent ahead | 15m | zone | 1.5R | 127 | 65% | +0.54 | 68% 61% 67% 62% | 50% |
| 4 | 15m relative volume more than 3.88, volLeg yes, the FVG 5m behind at most 0.312 percent tall | 5m | swing | 1.5R | 127 | 65% | +0.56 | 61% 63% 69% 65% | 43% |
| 5 | 5m ATR percent at most 0.102, previous week level more than 8.13 percent behind, position in today's range toward the trade more than 0.972 | 5m | zone | 1.5R | 130 | 64% | +0.53 | 61% 67% 61% 68% | 43% |
| 6 | 15m relative volume at most 0.0674, the order block 5m ahead more than 0.281 percent tall, the take at most 100 minutes after the window opened | 5m | swing | 1.5R | 125 | 63% | +0.51 | 63% 62% 61% 67% | 39% |
| 7 | 4H RSI with the trade by more than 9.98, previous week level within 9.77 percent behind, equal highs or lows 15m more than 6.25 percent ahead | 5m | swing | 1.5R | 143 | 63% | +0.53 | 60% 65% 69% 60% | 41% |
| 8 | no equal highs or lows 1H ahead, 1H RSI with the trade by more than 10.1, takesP4 no | 15m | zone | 1.5R | 128 | 62% | +0.51 | 67% 65% 60% 62% | 42% |
| 9 | Friday, 1H RSI with the trade by more than 9.29, the FVG 4H ahead more than 0.69 percent tall | 15m | swing | 2R | 124 | 62% | +0.65 | 67% 61% 62% 61% | 35% |
| 10 | 5m relative volume at most 0.0575, 4H relative volume at most 0.266, previous week level more than 2.67 percent ahead | 5m | sweep | 1.5R | 129 | 62% | +0.55 | 63% 61% 61% 63% | 43% |
| 11 | the low taken before, order block 4H more than 12.9 percent ahead, the order block 4H behind more than 1.13 percent tall | 5m | zone | 1.5R | 143 | 62% | +0.50 | 61% 63% 61% 61% | 44% |
| 12 | no equal highs or lows 1H ahead, order block 4H more than 8.46 percent ahead, Asia session level more than 1.15 percent behind | 5m | swing | 1.5R | 130 | 62% | +0.45 | 60% 64% 62% 62% | 37% |
| 13 | Liquidity Swings 15m more than 1.35 percent ahead, Asia session level more than 0.344 percent ahead, the order block 4H ahead more than 0.892 percent tall | 5m | zone | 1.5R | 124 | 61% | +0.45 | 61% 62% 62% 60% | 36% |
| 14 | S/R channel 15m within 0.0643 percent behind, the 15m turned more than 5 candles ago, previous day level more than 0.836 percent ahead | 5m | zone | 1.5R | 129 | 61% | +0.51 | 61% 62% 60% 62% | 49% |
| 15 | equal highs or lows 15m within 1.77 percent behind, FVG 4H more than 3.93 percent ahead, 1H relative volume at most 1.07 | 5m | sweep | 1.5R | 128 | 61% | +0.52 | 60% 62% 61% 61% | 36% |
| 16 | equal highs or lows 5m more than 37.8 percent ahead, quick yes, S/R channel 4H more than 1.11 percent behind | 15m | zone | 1.5R | 122 | 61% | +0.50 | 60% 61% 61% 61% | 36% |

All variants together, each trade once: 1799 trades, 61% won, +0.49R a trade. One trade per coin at a time inside the family: 1676 trades, 60% won.

## 6. NY PM: NY AM high or low break

**The chain.** The window takes the reference session's high or low as its first side. The trade is a continuation through the level, confirmed by the first closed 5m or 15m change of character or break of structure the trade's way, entered at the confirmation's close, closed after 36 hours at the latest. Each variant adds its conditions, read at the confirmation, and names its entry timeframe, its stop and its target.

| Variant | Conditions | Entry | Stop | Target | Trades | Won | R a trade | The 4 years | Random |
|---|---|---|---|---|---|---|---|---|---|
| 1 | Wednesday, the order block 4H behind at most 1.71 percent tall, order block 5m more than 0.363 percent ahead | 5m | swing | 1.5R | 162 | 69% | +0.68 | 65% 83% 69% 61% | 44% |
| 2 | Wednesday, the FVG 1H behind at most 0.689 percent tall, S/R channel 4H more than 1.91 percent ahead | 5m | swing | 1.5R | 138 | 69% | +0.66 | 62% 89% 63% 61% | 41% |
| 3 | Wednesday, the order block 4H behind at most 2.03 percent tall, S/R channel 15m more than 0.304 percent ahead | 5m | swing | 1.5R | 129 | 68% | +0.64 | 60% 73% 76% 68% | 38% |
| 4 | Wednesday, the 4H turned within the last 10 candles, the 5m turned within the last 12 candles | 5m | swing | 1.5R | 215 | 67% | +0.63 | 62% 77% 62% 62% | 37% |
| 5 | Wednesday, the order block 4H behind at most 2.03 percent tall, previous day level more than 2.44 percent ahead | 5m | swing | 1.5R | 136 | 67% | +0.61 | 63% 63% 85% 60% | 43% |
| 6 | Wednesday, the order block 4H ahead more than 1.54 percent tall, New York AM session level within 2.3 percent behind | 15m | swing | 1.5R | 151 | 67% | +0.63 | 72% 67% 61% 63% | 45% |
| 7 | 1H ATR percent more than 1.21, firstHalf no, the take at most 100 minutes after the window opened | 5m | swing | 1.5R | 127 | 66% | +0.61 | 62% 62% 74% 61% | 38% |
| 8 | Liquidity Swings 15m within 0.686 percent ahead, equal highs or lows 1H more than 23.9 percent behind, FVG 1H within 3.47 percent behind | 5m | swing | 1.5R | 129 | 66% | +0.61 | 69% 73% 63% 60% | 46% |
| 9 | FVG 5m more than 0.781 percent ahead, S/R channel 15m within 0.273 percent behind, New York AM session level within 2.63 percent behind | 15m | swing | 1.5R | 129 | 66% | +0.57 | 65% 62% 62% 72% | 46% |
| 10 | Wednesday, the order block 4H behind at most 2.03 percent tall, Asia session level more than 1.31 percent ahead | 5m | swing | 1.5R | 128 | 66% | +0.57 | 63% 70% 64% 64% | 35% |
| 11 | Wednesday, trendAgainst no, order block 4H more than 1.97 percent ahead | 15m | swing | 1.5R | 186 | 66% | +0.60 | 67% 67% 65% 61% | 40% |
| 12 | Wednesday, order block 4H more than 1.21 percent ahead, the FVG 5m behind at most 0.288 percent tall | 15m | swing | 1.5R | 151 | 66% | +0.52 | 67% 70% 63% 60% | 40% |
| 13 | Wednesday, the Weekly turned more than 8 candles ago, equal highs or lows 5m more than 3.1 percent behind | 5m | swing | 1.5R | 145 | 66% | +0.57 | 64% 72% 63% 63% | 37% |
| 14 | Wednesday, the order block 4H behind at most 2.03 percent tall, 4H ATR percent more than 1.6 | 5m | swing | 1.5R | 153 | 65% | +0.60 | 62% 68% 69% 63% | 42% |
| 15 | 15m swing against the trade, inside an S/R channel 15m: yes, equal highs or lows 15m more than 1.59 percent ahead | 15m | zone | 1.5R | 122 | 65% | +0.61 | 60% 61% 64% 75% | 39% |
| 16 | Wednesday, Weekly EMA with the trade, equal highs or lows 5m more than 3.1 percent behind | 5m | swing | 1.5R | 139 | 65% | +0.53 | 65% 71% 62% 60% | 48% |
| 17 | Wednesday, the order block 1H ahead more than 0.709 percent tall, topDownAgainst no | 5m | swing | 1.5R | 239 | 64% | +0.55 | 64% 67% 63% 61% | 47% |
| 18 | 1H RSI not more than 1.59 with the trade, FVG 5m more than 0.777 percent behind, the 4H turned within the last 6 candles | 5m | zone | 1.5R | 127 | 64% | +0.51 | 65% 66% 65% 60% | 46% |
| 19 | Wednesday, the FVG 1H behind at most 0.689 percent tall, S/R channel 15m more than 0.199 percent ahead | 5m | swing | 1.5R | 157 | 64% | +0.51 | 61% 71% 62% 60% | 46% |
| 20 | Wednesday, no Liquidity Swings 15m behind, equal highs or lows 15m more than 1.65 percent behind | 5m | swing | 1.5R | 225 | 64% | +0.50 | 61% 65% 67% 60% | 48% |
| 21 | the FVG 1H ahead at most 0.193 percent tall, weekend no, order block 4H within 8.08 percent ahead | 15m | swing | 1.5R | 126 | 63% | +0.43 | 61% 68% 60% 65% | 44% |
| 22 | Wednesday, quick no, equal highs or lows 15m distance ahead present | 15m | swing | 1.5R | 120 | 63% | +0.48 | 64% 66% 62% 61% | 42% |
| 23 | Wednesday, the order block 4H ahead more than 1.82 percent tall, the order block 4H behind more than 0.8 percent tall | 5m | swing | 1.5R | 193 | 63% | +0.54 | 61% 67% 62% 63% | 52% |
| 24 | Wednesday, S/R channel 4H within 2.1 percent behind, the 4H turned within the last 25 candles | 15m | swing | 1.5R | 133 | 63% | +0.50 | 61% 71% 60% 62% | 48% |
| 25 | S/R channel 4H within 1.73 percent ahead, order block 4H more than 8.89 percent behind, order block 5m more than 1.14 percent behind | 15m | sweep | 1.5R | 122 | 63% | +0.58 | 62% 61% 69% 60% | 36% |
| 26 | Wednesday, S/R channel 4H within 3.49 percent behind, S/R channel 1H more than 0.709 percent behind | 15m | swing | 1.5R | 135 | 63% | +0.54 | 64% 66% 62% 60% | 39% |
| 27 | Wednesday, the order block 4H behind at most 2.49 percent tall, equal highs or lows 15m more than 13.1 percent ahead | 15m | swing | 1.5R | 121 | 63% | +0.56 | 60% 67% 64% 61% | 42% |
| 28 | Wednesday, 4H relative volume more than 1.28, equal highs or lows 15m more than 2.87 percent behind | 5m | swing | 1.5R | 147 | 63% | +0.48 | 61% 66% 60% 64% | 44% |
| 29 | Wednesday, previous day level more than 4.36 percent behind, FVG 4H more than 1.2 percent behind | 5m | swing | 1.5R | 147 | 63% | +0.53 | 63% 66% 60% 60% | 37% |
| 30 | Wednesday, equal highs or lows 5m more than 3.1 percent behind, 1H RSI not more than 3.17 with the trade | 5m | swing | 2R | 146 | 62% | +0.72 | 60% 62% 60% 69% | 40% |
| 31 | Wednesday, 5m relative volume at most 1.09, topDownAgainst no | 15m | swing | 1.5R | 183 | 62% | +0.49 | 61% 63% 62% 63% | 43% |
| 32 | Wednesday, the order block 4H behind at most 2.05 percent tall, previous day level more than 0.87 percent ahead | 15m | swing | 1.5R | 177 | 62% | +0.50 | 60% 61% 61% 69% | 46% |
| 33 | Wednesday, FVG 1H within 1.45 percent behind, the order block 4H ahead more than 1.08 percent tall | 15m | swing | 1.5R | 160 | 62% | +0.50 | 60% 64% 61% 63% | 46% |
| 34 | Wednesday, previous week level more than 4.78 percent behind, equal highs or lows 5m more than 7.79 percent behind | 15m | swing | 1.5R | 152 | 62% | +0.51 | 62% 62% 63% 60% | 41% |
| 35 | Asia session level within 0.673 percent ahead, order block 1H more than 2.95 percent behind, S/R channel 1H within 2.87 percent ahead | 15m | zone | 1.5R | 149 | 62% | +0.46 | 60% 66% 62% 60% | 38% |
| 36 | Wednesday, trendAgainst no, the order block 5m ahead at most 0.251 percent tall | 15m | swing | 1.5R | 193 | 62% | +0.48 | 62% 62% 61% 61% | 45% |
| 37 | order block 5m within 0.379 percent ahead, the reference range percent more than 1.55, previous week level within 17.2 percent ahead | 15m | swing | 1.5R | 125 | 62% | +0.42 | 65% 60% 60% 62% | 38% |
| 38 | Wednesday, Daily swing with the trade, FVG 4H more than 1.2 percent behind | 5m | swing | 1.5R | 187 | 61% | +0.49 | 62% 61% 63% 61% | 47% |
| 39 | order block 1H within 0.29 percent ahead, position in the previous day's range toward the trade at most 0.909, FVG 4H within 5.49 percent behind | 15m | zone | 1.5R | 125 | 61% | +0.46 | 61% 62% 60% 60% | 38% |

All variants together, each trade once: 1773 trades, 59% won, +0.42R a trade. One trade per coin at a time inside the family: 1544 trades, 58% won.

## 7. NY midday: NY AM high or low reversal

**The chain.** The window takes the reference session's high or low as its first side. The trade is a reversal at the level, confirmed by the first closed 5m or 15m change of character or break of structure the trade's way, entered at the confirmation's close, closed after 36 hours at the latest. Each variant adds its conditions, read at the confirmation, and names its entry timeframe, its stop and its target.

| Variant | Conditions | Entry | Stop | Target | Trades | Won | R a trade | The 4 years | Random |
|---|---|---|---|---|---|---|---|---|---|
| 1 | 1H RSI with the trade by more than 6.89, position in the swing leg at most 0.00696, the 15m turned within the last 9 candles | 5m | sweep | 1.5R | 127 | 64% | +0.59 | 66% 63% 67% 60% | 34% |
| 2 | Liquidity Swings 1H more than 5.24 percent behind, previous 4H level within 0.936 percent ahead, the 15m turned within the last 4 candles | 5m | zone | 1.5R | 143 | 64% | +0.54 | 69% 67% 60% 60% | 36% |
| 3 | equal highs or lows 5m within 2.63 percent behind, at most 3 levels in the path to 1.5R, London session level within 2.68 percent ahead | 15m | sweep | 1.5R | 121 | 64% | +0.59 | 69% 61% 61% 61% | 43% |
| 4 | position in the swing leg at most 0.00696, Saturday, Daily swing against the trade | 5m | sweep | 1.5R | 122 | 63% | +0.58 | 64% 62% 62% 65% | 35% |
| 5 | equal highs or lows 1H within 6.11 percent ahead, Liquidity Swings 1H more than 4.83 percent behind, New York AM session level within 1.52 percent behind | 15m | sweep | 1.5R | 138 | 63% | +0.56 | 71% 62% 61% 60% | 35% |
| 6 | Liquidity Swings 15m within 3.08 percent ahead, S/R channel 15m more than 0.924 percent ahead, S/R channel 15m more than 0.454 percent behind | 15m | zone | 1.5R | 136 | 62% | +0.42 | 68% 61% 61% 60% | 40% |
| 7 | Liquidity Swings 1H within 1.51 percent ahead, inside an order block, the 1H turned within the last 23 candles | 5m | sweep | 1.5R | 124 | 62% | +0.55 | 62% 62% 64% 61% | 39% |
| 8 | order block 1H more than 9.79 percent behind, the Daily turned more than 7 candles ago, 15m internal with the trade | 15m | zone | 1.5R | 142 | 62% | +0.52 | 62% 64% 61% 62% | 49% |
| 9 | order block 1H more than 9.79 percent behind, the FVG 1H behind at most 0.747 percent tall, the reference range percent more than 0.781 | 15m | zone | 1.5R | 120 | 62% | +0.51 | 60% 61% 61% 67% | 49% |
| 10 | Liquidity Swings 15m within 2.47 percent ahead, S/R channel 15m more than 0.924 percent ahead, FVG 4H within 4.81 percent behind | 15m | zone | 1.5R | 143 | 61% | +0.41 | 61% 62% 60% 60% | 42% |
| 11 | Liquidity Swings 1H more than 5.24 percent behind, the reference range percent at most 1.06, S/R channel 1H more than 1.39 percent ahead | 5m | zone | 1.5R | 120 | 61% | +0.46 | 61% 60% 62% 61% | 42% |
| 12 | 15m ATR percent at most 0.212, the nearest level behind more than 0.258R away, FVG 4H within 2.34 percent behind | 15m | sweep | 1.5R | 120 | 61% | +0.52 | 60% 63% 60% 62% | 42% |
| 13 | 15m relative volume at most 0.102, previous week level within 5.53 percent behind, equal highs or lows 5m more than 1.11 percent ahead | 15m | swing | 1.5R | 120 | 61% | +0.45 | 61% 61% 61% 61% | 43% |
| 14 | previous 4H level within 0.464 percent ahead, the order block 5m ahead more than 0.425 percent tall, order block 5m more than 0.143 percent ahead | 5m | sweep | 1.5R | 125 | 61% | +0.51 | 62% 60% 60% 60% | 38% |
| 15 | the zone of 4H, equal highs or lows 5m within 8.15 percent behind, order block 4H within 12.6 percent behind | 15m | swing | 1.5R | 145 | 61% | +0.41 | 61% 61% 61% 60% | 37% |

All variants together, each trade once: 1559 trades, 60% won, +0.47R a trade. One trade per coin at a time inside the family: 1488 trades, 60% won.

## 8. After NY PM: NY AM high or low break

**The chain.** The window takes the reference session's high or low as its first side. The trade is a continuation through the level, confirmed by the first closed 5m or 15m change of character or break of structure the trade's way, entered at the confirmation's close, closed after 36 hours at the latest. Each variant adds its conditions, read at the confirmation, and names its entry timeframe, its stop and its target.

| Variant | Conditions | Entry | Stop | Target | Trades | Won | R a trade | The 4 years | Random |
|---|---|---|---|---|---|---|---|---|---|
| 1 | 4H relative volume more than 1.87, S/R channel 1H within 1.95 percent ahead, FVG 5m more than 0.299 percent behind | 5m | swing | 1.5R | 130 | 65% | +0.49 | 61% 64% 73% 64% | 38% |
| 2 | 4H relative volume more than 1.87, Asia session level within 2.47 percent behind, 1H relative volume more than 0.41 | 5m | swing | 1.5R | 126 | 65% | +0.49 | 66% 65% 68% 62% | 44% |
| 3 | the nearest level ahead at most 0.509R away, the take at most 40 minutes after the window opened, 4H RSI not more than 3.31 against the trade | 5m | swing | 1.5R | 129 | 64% | +0.45 | 63% 68% 66% 62% | 43% |
| 4 | position in the swing leg at most 0, 1H RSI not more than 3.15 with the trade, order block 1H within 7.09 percent ahead | 5m | zone | 1.5R | 128 | 64% | +0.56 | 64% 61% 67% 66% | 43% |
| 5 | position in the swing leg at most 0, Liquidity Swings 1H within 5.22 percent ahead, previous 4H level within 2.01 percent behind | 5m | zone | 1.5R | 125 | 64% | +0.56 | 62% 62% 73% 64% | 38% |
| 6 | 4H relative volume more than 1.87, S/R channel 1H within 1.95 percent ahead, S/R channel 4H within 3.59 percent ahead | 5m | swing | 1.5R | 125 | 64% | +0.45 | 61% 61% 64% 70% | 43% |
| 7 | order block 5m more than 2.84 percent ahead, the order block 1H behind at most 0.708 percent tall, topDown no | 5m | zone | 1.5R | 137 | 64% | +0.56 | 62% 60% 68% 68% | 44% |
| 8 | the nearest level ahead at most 0.312R away, 1H swing with the trade, the order block 4H ahead at most 3.25 percent tall | 5m | swing | 1.5R | 128 | 63% | +0.48 | 61% 66% 62% 63% | 40% |
| 9 | position in the swing leg at most 0.0039, the FVG 5m behind at most 0.174 percent tall, Asia session level within 3.07 percent ahead | 5m | zone | 1.5R | 143 | 63% | +0.56 | 60% 68% 65% 61% | 36% |
| 10 | London session level within 0.754 percent behind, previous day level more than 3.76 percent behind, the FVG 1H ahead at most 1.47 percent tall | 15m | swing | 1.5R | 151 | 63% | +0.56 | 60% 63% 61% 67% | 49% |
| 11 | S/R channel 15m within 0.251 percent ahead, previous day level more than 2.44 percent behind, the FVG 1H ahead at most 1.64 percent tall | 5m | zone | 1.5R | 137 | 63% | +0.56 | 62% 62% 62% 65% | 41% |
| 12 | position in the swing leg at most 0, the FVG 5m behind at most 0.209 percent tall, the FVG 4H ahead more than 0.545 percent tall | 5m | zone | 1.5R | 126 | 63% | +0.54 | 65% 63% 60% 62% | 46% |
| 13 | 4H relative volume more than 1.87, S/R channel 1H within 1.5 percent ahead, zoneFvg no | 5m | swing | 1.5R | 133 | 62% | +0.43 | 62% 60% 64% 64% | 44% |
| 14 | position in the swing leg at most 0, Liquidity Swings 1H within 5.22 percent ahead, FVG 1H within 1.67 percent behind | 5m | zone | 1.5R | 122 | 62% | +0.53 | 61% 61% 71% 61% | 43% |
| 15 | position in the swing leg at most 0, London session level within 0.595 percent ahead, S/R channel 15m distance ahead present | 5m | zone | 1.5R | 140 | 62% | +0.50 | 62% 64% 60% 62% | 45% |
| 16 | at most 40 minutes into the window, New York AM session level more than 0.815 percent ahead, the FVG 1H behind more than 0.177 percent tall | 5m | swing | 1.5R | 132 | 62% | +0.44 | 60% 62% 66% 61% | 45% |
| 17 | 4H relative volume at most 0.248, previous week level within 12.8 percent ahead, 1H RSI not more than 6.83 with the trade | 15m | swing | 1.5R | 121 | 62% | +0.53 | 64% 62% 61% 62% | 45% |
| 18 | at most 40 minutes into the window, the Weekly turned more than 11 candles ago, previous day level more than 1.58 percent behind | 5m | swing | 1.5R | 121 | 62% | +0.47 | 63% 62% 62% 62% | 44% |
| 19 | position in the swing leg at most 0, previous 4H level within 1.48 percent behind, the FVG 1H behind at most 0.955 percent tall | 5m | zone | 1.5R | 127 | 61% | +0.50 | 60% 63% 64% 60% | 43% |
| 20 | the take at most 40 minutes after the window opened, risk percent with the sweep stop more than 0.195, FVG 5m within 1.2 percent ahead | 5m | swing | 1.5R | 137 | 61% | +0.37 | 61% 60% 61% 61% | 46% |

All variants together, each trade once: 1419 trades, 58% won, +0.40R a trade. One trade per coin at a time inside the family: 1334 trades, 58% won.

## 9. NY AM: London high or low break

**The chain.** The window takes the reference session's high or low as its first side. The trade is a continuation through the level, confirmed by the first closed 5m or 15m change of character or break of structure the trade's way, entered at the confirmation's close, closed after 36 hours at the latest. Each variant adds its conditions, read at the confirmation, and names its entry timeframe, its stop and its target.

| Variant | Conditions | Entry | Stop | Target | Trades | Won | R a trade | The 4 years | Random |
|---|---|---|---|---|---|---|---|---|---|
| 1 | Monday, equal highs or lows 15m within 10.6 percent ahead, FVG 5m within 0.755 percent behind | 15m | sweep | 1.5R | 131 | 65% | +0.60 | 62% 67% 62% 67% | 39% |
| 2 | clearPath yes, order block 5m more than 2.07 percent ahead, 15m RSI not more than 15.5 with the trade | 15m | sweep | 1.5R | 128 | 65% | +0.62 | 71% 68% 62% 62% | 48% |
| 3 | order block 1H more than 10.9 percent ahead, the FVG 5m ahead more than 0.475 percent tall, FVG 5m more than 0.673 percent behind | 5m | sweep | 1.5R | 129 | 64% | +0.61 | 60% 64% 65% 65% | 36% |
| 4 | risk percent with the sweep stop more than 0.178, 5m relative volume more than 1.52, the order block 5m ahead at most 0.204 percent tall | 15m | swing | 1.5R | 123 | 64% | +0.44 | 70% 62% 67% 60% | 39% |
| 5 | Friday, equal highs or lows 5m more than 6.21 percent ahead, the take at most 40 minutes after the window opened | 5m | zone | 1.5R | 123 | 63% | +0.58 | 69% 62% 62% 61% | 37% |
| 6 | Friday, Liquidity Swings 1H distance behind present, 15m RSI with the trade by more than 7.98 | 5m | zone | 1.5R | 141 | 63% | +0.54 | 65% 62% 60% 66% | 42% |
| 7 | Monday, 15m relative volume more than 2.6, refContinued no | 15m | sweep | 1.5R | 138 | 63% | +0.56 | 65% 62% 61% 64% | 36% |
| 8 | order block 4H within 0.685 percent behind, order block 1H more than 0.711 percent ahead, 1H ATR percent at most 1.37 | 15m | zone | 1.5R | 121 | 63% | +0.56 | 61% 65% 65% 61% | 50% |
| 9 | clearPath yes, the 5m turned within the last 3 candles, equal highs or lows 15m more than 7.12 percent ahead | 15m | sweep | 1.5R | 149 | 62% | +0.56 | 60% 64% 62% 62% | 46% |
| 10 | order block 4H within 2.12 percent ahead, the FVG 4H ahead more than 1.52 percent tall, the reference range percent more than 0.679 | 5m | zone | 1.5R | 146 | 62% | +0.54 | 63% 61% 66% 60% | 44% |
| 11 | London session level more than 1.48 percent ahead, 4H ATR percent at most 2.05, order block 5m more than 0.318 percent behind | 5m | zone | 1.5R | 120 | 62% | +0.53 | 62% 61% 63% 61% | 47% |
| 12 | the order block 5m behind at most 0.0717 percent tall, order block 5m more than 0.619 percent ahead, the FVG 5m ahead at most 0.576 percent tall | 5m | zone | 1.5R | 161 | 61% | +0.48 | 60% 63% 63% 61% | 43% |
| 13 | clearPath yes, the 5m turned within the last 2 candles, S/R channel 15m more than 0.366 percent behind | 15m | sweep | 1.5R | 148 | 60% | +0.50 | 60% 60% 61% 60% | 47% |

All variants together, each trade once: 1347 trades, 61% won, +0.49R a trade. One trade per coin at a time inside the family: 1294 trades, 60% won.

## 10. After London: Asia high or low reversal

**The chain.** The window takes the reference session's high or low as its first side. The trade is a reversal at the level, confirmed by the first closed 5m or 15m change of character or break of structure the trade's way, entered at the confirmation's close, closed after 36 hours at the latest. Each variant adds its conditions, read at the confirmation, and names its entry timeframe, its stop and its target.

| Variant | Conditions | Entry | Stop | Target | Trades | Won | R a trade | The 4 years | Random |
|---|---|---|---|---|---|---|---|---|---|
| 1 | risk percent with the sweep stop at most 0.476, London session level more than 0.462 percent behind, Asia session level more than 0.558 percent behind | 5m | sweep | 1.5R | 170 | 73% | +0.82 | 63% 72% 78% 74% | 44% |
| 2 | sweep stop in ATRs at most 2.25, London session level more than 0.844 percent behind, position in the swing leg more than 0.753 | 5m | sweep | 1.5R | 121 | 67% | +0.67 | 60% 77% 64% 64% | 38% |
| 3 | sweep stop in ATRs at most 1.88, 5m RSI at least 11.9 against the trade, rejected no | 5m | sweep | 1.5R | 177 | 66% | +0.64 | 68% 61% 69% 65% | 45% |
| 4 | 15m RSI at least 22.1 against the trade, sweep stop in ATRs at most 2.56, 5m RSI at least 7.09 against the trade | 5m | zone | 1.5R | 181 | 65% | +0.59 | 66% 67% 61% 69% | 44% |
| 5 | risk percent with the sweep stop at most 0.476, London session level more than 0.462 percent behind, position in today's range toward the trade at most 0.129 | 5m | sweep | 1.5R | 178 | 65% | +0.62 | 62% 73% 62% 60% | 44% |
| 6 | sweep stop in ATRs at most 1.88, 5m RSI at least 8.95 against the trade, S/R channel 1H within 0.873 percent ahead | 5m | sweep | 1.5R | 135 | 64% | +0.61 | 70% 63% 63% 62% | 44% |
| 7 | sweep stop in ATRs at most 2.25, 5m RSI at least 8.95 against the trade, 15m RSI at least 16.5 against the trade | 5m | sweep | 1.5R | 416 | 64% | +0.60 | 69% 64% 63% 62% | 39% |
| 8 | risk percent with the sweep stop at most 0.476, 5m RSI at least 11.9 against the trade, the nearest level behind more than 0.387R away | 5m | sweep | 1.5R | 160 | 64% | +0.59 | 62% 65% 63% 64% | 35% |
| 9 | risk percent with the sweep stop at most 0.476, 5m RSI at least 11.9 against the trade, Asia session level more than 0.405 percent behind | 5m | sweep | 1.5R | 201 | 64% | +0.59 | 67% 61% 66% 61% | 41% |
| 10 | sweep stop in ATRs at most 2.25, 5m EMA against the trade, the order block 4H ahead at most 1.67 percent tall | 5m | sweep | 1.5R | 132 | 64% | +0.59 | 69% 61% 61% 62% | 42% |
| 11 | risk percent with the sweep stop at most 0.476, 5m RSI at least 11.9 against the trade, equal highs or lows 1H more than 27.6 percent behind | 5m | sweep | 1.5R | 129 | 64% | +0.59 | 67% 62% 63% 62% | 29% |
| 12 | sweep stop in ATRs at most 1.88, London session level more than 0.613 percent behind, 5m RSI at least 6.86 against the trade | 5m | sweep | 1.5R | 189 | 63% | +0.59 | 60% 67% 61% 65% | 43% |
| 13 | sweep stop in ATRs at most 3.33, 15m RSI at least 22.2 against the trade, S/R channel 1H within 1.21 percent ahead | 5m | sweep | 1.5R | 185 | 63% | +0.57 | 62% 60% 64% 64% | 39% |
| 14 | sweep stop in ATRs at most 2.25, 15m RSI at least 22.2 against the trade, the FVG 5m ahead at most 0.497 percent tall | 5m | sweep | 1.5R | 165 | 62% | +0.56 | 65% 60% 64% 60% | 36% |
| 15 | sweep stop in ATRs at most 1.88, 5m RSI at least 8.95 against the trade, S/R channel 4H within 3.18 percent behind | 5m | sweep | 1.5R | 234 | 62% | +0.56 | 67% 63% 60% 60% | 40% |
| 16 | risk percent with the sweep stop at most 0.476, London session level more than 0.613 percent behind, the 15m turned within the last 9 candles | 5m | sweep | 1.5R | 122 | 62% | +0.56 | 60% 61% 63% 64% | 35% |
| 17 | risk percent with the sweep stop at most 0.476, 5m RSI at least 11.9 against the trade, FVG 1H more than 0.914 percent ahead | 5m | sweep | 1.5R | 206 | 62% | +0.55 | 64% 61% 63% 61% | 41% |
| 18 | sweep stop in ATRs at most 1.88, equal highs or lows 1H within 3.13 percent ahead, the order block 4H ahead at most 2.83 percent tall | 5m | sweep | 1.5R | 121 | 62% | +0.55 | 61% 65% 65% 60% | 35% |
| 19 | 15m RSI at least 22.1 against the trade, sweep stop in ATRs at most 3.28, the order block 5m ahead at most 0.127 percent tall | 5m | zone | 1.5R | 154 | 62% | +0.51 | 63% 62% 62% 60% | 42% |
| 20 | 15m RSI at least 22.1 against the trade, risk percent with the sweep stop at most 0.511, FVG 5m more than 0.178 percent behind | 5m | zone | 1.5R | 163 | 61% | +0.48 | 63% 63% 60% 60% | 42% |

All variants together, each trade once: 1176 trades, 55% won, +0.36R a trade. One trade per coin at a time inside the family: 1175 trades, 55% won.

## 11. After NY PM: NY PM high or low break

**The chain.** The window takes the reference session's high or low as its first side. The trade is a continuation through the level, confirmed by the first closed 5m or 15m change of character or break of structure the trade's way, entered at the confirmation's close, closed after 36 hours at the latest. Each variant adds its conditions, read at the confirmation, and names its entry timeframe, its stop and its target.

| Variant | Conditions | Entry | Stop | Target | Trades | Won | R a trade | The 4 years | Random |
|---|---|---|---|---|---|---|---|---|---|
| 1 | 4H relative volume more than 1.48, what the killzone before did a continuation, 1H RSI with the trade by more than 1.63 | 15m | swing | 1.5R | 141 | 65% | +0.49 | 60% 73% 61% 69% | 41% |
| 2 | the order block 5m ahead at most 0.0365 percent tall, the reference range percent more than 0.65, 1H internal against the trade | 15m | zone | 1.5R | 121 | 64% | +0.50 | 61% 72% 64% 62% | 44% |
| 3 | 15m RSI with the trade by more than 12.4, the confirmation at most 50 minutes after the window opened, the Weekly turned more than 8 candles ago | 5m | swing | 1.5R | 143 | 64% | +0.50 | 61% 66% 68% 63% | 43% |
| 4 | 4H relative volume more than 1.74, sweep stop in ATRs more than 1.63, equal highs or lows 15m more than 10.3 percent ahead | 15m | sweep | 1.5R | 138 | 64% | +0.58 | 66% 62% 67% 60% | 41% |
| 5 | FVG 4H within 0.87 percent behind, previous 4H level more than 1.93 percent behind, 1H RSI not more than 4.28 with the trade | 5m | swing | 1.5R | 148 | 64% | +0.44 | 70% 62% 60% 63% | 42% |
| 6 | the order block 5m ahead at most 0.0365 percent tall, 5m ATR percent more than 0.179, Asia session level within 4.02 percent behind | 15m | zone | 1.5R | 120 | 63% | +0.51 | 70% 61% 62% 64% | 43% |
| 7 | 15m RSI with the trade by more than 12.4, the confirmation at most 50 minutes after the window opened, equal highs or lows 5m more than 5.15 percent behind | 5m | swing | 1.5R | 162 | 63% | +0.47 | 65% 62% 64% 61% | 48% |
| 8 | risk percent with the sweep stop more than 0.39, 4H RSI not more than 3.47 against the trade, 15m RSI with the trade by more than 8.66 | 5m | swing | 1.5R | 123 | 63% | +0.48 | 62% 64% 62% 62% | 33% |
| 9 | 15m RSI with the trade by more than 12.4, the confirmation at most 50 minutes after the window opened, the order block 1H behind more than 0.818 percent tall | 5m | swing | 1.5R | 124 | 62% | +0.43 | 61% 60% 65% 63% | 38% |
| 10 | FVG 4H within 0.87 percent behind, previous 4H level more than 1.93 percent behind, equal highs or lows 15m more than 4.81 percent behind | 5m | swing | 1.5R | 205 | 62% | +0.38 | 64% 62% 60% 61% | 49% |
| 11 | the order block 5m ahead at most 0.0365 percent tall, the reference range percent more than 0.65, London session level within 0.897 percent ahead | 15m | zone | 1.5R | 132 | 61% | +0.43 | 60% 62% 64% 61% | 39% |

All variants together, each trade once: 1084 trades, 60% won, +0.40R a trade. One trade per coin at a time inside the family: 1043 trades, 59% won.

## 12. NY midday: London high or low break

**The chain.** The window takes the reference session's high or low as its first side. The trade is a continuation through the level, confirmed by the first closed 5m or 15m change of character or break of structure the trade's way, entered at the confirmation's close, closed after 36 hours at the latest. Each variant adds its conditions, read at the confirmation, and names its entry timeframe, its stop and its target.

| Variant | Conditions | Entry | Stop | Target | Trades | Won | R a trade | The 4 years | Random |
|---|---|---|---|---|---|---|---|---|---|
| 1 | Thursday, New York AM session level more than 1.71 percent behind, the FVG 4H ahead at most 1.42 percent tall | 5m | swing | 1.5R | 121 | 66% | +0.46 | 62% 62% 77% 62% | 41% |
| 2 | Friday, equal highs or lows 5m within 7.16 percent behind, the Daily turned within the last 7 candles | 15m | sweep | 1.5R | 121 | 64% | +0.58 | 62% 62% 72% 61% | 43% |
| 3 | Thursday, Weekly EMA against the trade, 4H RSI not more than 5.79 against the trade | 5m | swing | 1.5R | 142 | 64% | +0.54 | 69% 60% 64% 62% | 37% |
| 4 | Thursday, New York AM session level more than 1.92 percent behind, 15m relative volume at most 1.41 | 5m | swing | 1.5R | 121 | 64% | +0.49 | 65% 65% 65% 61% | 41% |
| 5 | Thursday, New York AM session level more than 1.71 percent behind, 4H RSI with the trade by more than 0.322 | 5m | swing | 1.5R | 136 | 63% | +0.43 | 62% 64% 65% 61% | 48% |
| 6 | Thursday, New York AM session level more than 0.434 percent ahead, 4H ATR percent at most 2.3 | 5m | swing | 1.5R | 131 | 63% | +0.41 | 62% 60% 65% 63% | 42% |
| 7 | New York AM session level more than 2.16 percent behind, S/R channel 4H within 2.13 percent behind, order block 4H within 10.2 percent behind | 5m | swing | 1.5R | 136 | 62% | +0.32 | 62% 60% 61% 66% | 43% |
| 8 | Friday, equal highs or lows 15m within 13.6 percent behind, the 15m turned within the last 12 candles | 5m | zone | 1.5R | 120 | 62% | +0.40 | 62% 61% 60% 63% | 45% |
| 9 | Friday, 1H ATR percent at most 0.731, New York AM session level within 0.738 percent ahead | 15m | sweep | 1.5R | 120 | 62% | +0.53 | 61% 62% 62% 62% | 47% |
| 10 | previous week level more than 26.1 percent behind, 15m RSI not more than 15.1 with the trade, previous 4H level within 5.49 percent behind | 15m | sweep | 1.5R | 125 | 62% | +0.54 | 62% 61% 61% 62% | 45% |
| 11 | previous day level more than 9.75 percent behind, the order block 1H behind at most 0.62 percent tall, no Liquidity Swings 1H ahead | 5m | sweep | 1.5R | 133 | 61% | +0.51 | 62% 60% 60% 61% | 41% |

All variants together, each trade once: 964 trades, 59% won, +0.40R a trade. One trade per coin at a time inside the family: 918 trades, 58% won.

## 13. After London: Asia high or low break

**The chain.** The window takes the reference session's high or low as its first side. The trade is a continuation through the level, confirmed by the first closed 5m or 15m change of character or break of structure the trade's way, entered at the confirmation's close, closed after 36 hours at the latest. Each variant adds its conditions, read at the confirmation, and names its entry timeframe, its stop and its target.

| Variant | Conditions | Entry | Stop | Target | Trades | Won | R a trade | The 4 years | Random |
|---|---|---|---|---|---|---|---|---|---|
| 1 | 1H relative volume at most 0.12, the zone of 1H, the order block 4H behind at most 2.89 percent tall | 5m | sweep | 1.5R | 120 | 67% | +0.67 | 61% 60% 71% 73% | 38% |
| 2 | position in the previous day's range toward the trade more than 1.78, Liquidity Swings 1H within 6.86 percent behind, the FVG 1H behind at most 1.18 percent tall | 15m | swing | 1.5R | 127 | 64% | +0.47 | 62% 66% 61% 65% | 43% |
| 3 | S/R channel 15m within 0.0756 percent behind, the order block 4H behind more than 1.78 percent tall, clearPath no | 15m | swing | 1.5R | 140 | 64% | +0.54 | 62% 61% 69% 62% | 43% |
| 4 | 1H relative volume at most 0.12, Liquidity Swings 1H within 3.3 percent ahead, 5m ATR percent at most 0.175 | 5m | sweep | 1.5R | 123 | 63% | +0.57 | 64% 67% 60% 60% | 42% |
| 5 | 15m relative volume more than 7.58, previous day level within 1.65 percent ahead, the order block 5m behind more than 0.047 percent tall | 15m | zone | 1.5R | 120 | 62% | +0.53 | 61% 61% 67% 62% | 38% |
| 6 | position in the previous day's range toward the trade more than 1.78, the FVG 4H behind at most 0.914 percent tall, 5m relative volume more than 0.139 | 15m | swing | 1.5R | 133 | 62% | +0.49 | 62% 66% 60% 62% | 40% |
| 7 | position in the previous day's range toward the trade more than 1.78, the order block 1H behind at most 0.522 percent tall, the FVG 1H behind more than 0.178 percent tall | 15m | swing | 1.5R | 147 | 62% | +0.41 | 62% 60% 67% 61% | 43% |
| 8 | previous day level within 1.21 percent ahead, London session level more than 0.73 percent ahead, position in today's range toward the trade at most 0.982 | 15m | swing | 2R | 123 | 62% | +0.57 | 60% 60% 62% 64% | 40% |

All variants together, each trade once: 844 trades, 61% won, +0.49R a trade. One trade per coin at a time inside the family: 826 trades, 61% won.

## 14. NY AM: Asia high or low break

**The chain.** The window takes the reference session's high or low as its first side. The trade is a continuation through the level, confirmed by the first closed 5m or 15m change of character or break of structure the trade's way, entered at the confirmation's close, closed after 36 hours at the latest. Each variant adds its conditions, read at the confirmation, and names its entry timeframe, its stop and its target.

| Variant | Conditions | Entry | Stop | Target | Trades | Won | R a trade | The 4 years | Random |
|---|---|---|---|---|---|---|---|---|---|
| 1 | previous 4H level more than 0.854 percent ahead, equal highs or lows 5m more than 12.3 percent ahead, the 4H turned within the last 14 candles | 15m | swing | 1.5R | 123 | 65% | +0.49 | 61% 62% 65% 71% | 43% |
| 2 | the FVG 1H ahead more than 0.823 percent tall, the order block 5m behind at most 0.106 percent tall, position in the previous day's range toward the trade at most 1.18 | 5m | zone | 1.5R | 121 | 64% | +0.58 | 62% 69% 61% 65% | 37% |
| 3 | 1H ATR percent at most 0.472, the 4H turned within the last 8 candles, inside an S/R channel 4H: no | 5m | sweep | 1.5R | 120 | 63% | +0.59 | 60% 65% 74% 62% | 40% |
| 4 | Asia session level more than 1.73 percent ahead, previous week level within 5.3 percent ahead, order block 4H more than 2.06 percent ahead | 5m | swing | 1.5R | 120 | 63% | +0.48 | 61% 61% 61% 76% | 42% |
| 5 | the order block 5m behind at most 0.231 percent tall, 5m RSI not more than 14.2 with the trade, the 4H turned within the last 17 candles | 5m | zone | 1.5R | 125 | 63% | +0.55 | 62% 60% 60% 71% | 45% |
| 6 | no S/R channel 4H ahead, the 4H turned within the last 14 candles, order block 5m more than 0.17 percent behind | 5m | swing | 1.5R | 135 | 62% | +0.47 | 65% 61% 61% 62% | 44% |
| 7 | Asia session level more than 1.33 percent ahead, Liquidity Swings 1H within 5.75 percent behind, previous week level within 10.8 percent ahead | 5m | swing | 1.5R | 151 | 62% | +0.39 | 61% 62% 60% 64% | 49% |

All variants together, each trade once: 756 trades, 62% won, +0.47R a trade. One trade per coin at a time inside the family: 734 trades, 61% won.

## 15. NY PM: NY AM high or low reversal

**The chain.** The window takes the reference session's high or low as its first side. The trade is a reversal at the level, confirmed by the first closed 5m or 15m change of character or break of structure the trade's way, entered at the confirmation's close, closed after 36 hours at the latest. Each variant adds its conditions, read at the confirmation, and names its entry timeframe, its stop and its target.

| Variant | Conditions | Entry | Stop | Target | Trades | Won | R a trade | The 4 years | Random |
|---|---|---|---|---|---|---|---|---|---|
| 1 | 5m EMA against the trade, the FVG 5m ahead more than 0.542 percent tall, the 1H turned more than 0 candles ago | 5m | sweep | 1.5R | 125 | 65% | +0.61 | 65% 62% 64% 68% | 34% |
| 2 | more than 125 minutes into the window, Liquidity Swings 1H more than 0.765 percent behind, New York AM level ahead taken: no | 5m | sweep | 1.5R | 133 | 65% | +0.61 | 62% 64% 68% 65% | 39% |
| 3 | 5m EMA against the trade, at most 2 levels in the path to 1.5R, equal highs or lows 5m more than 2.89 percent behind | 5m | sweep | 1.5R | 132 | 64% | +0.59 | 67% 62% 64% 62% | 39% |
| 4 | 5m EMA against the trade, the nearest level behind more than 0.414R away, previous 4H level more than 0.184 percent behind | 5m | sweep | 1.5R | 150 | 63% | +0.58 | 61% 64% 67% 62% | 47% |
| 5 | 5m EMA against the trade, sweep stop in ATRs at most 1.64, the FVG 5m behind more than 0.168 percent tall | 5m | sweep | 1.5R | 184 | 62% | +0.56 | 74% 62% 60% 60% | 38% |
| 6 | previous week level within 2.51 percent behind, London session level within 0.488 percent ahead, 1H RSI not more than 4.87 with the trade | 15m | sweep | 1.5R | 123 | 62% | +0.54 | 64% 60% 61% 61% | 47% |
| 7 | 5m relative volume at most 0.036, risk percent with the sweep stop at most 0.392, New York AM session level more than 0.167 percent behind | 5m | sweep | 1.5R | 149 | 62% | +0.54 | 61% 61% 62% 63% | 44% |

All variants together, each trade once: 704 trades, 59% won, +0.46R a trade. One trade per coin at a time inside the family: 701 trades, 58% won.

## 16. NY midday: London high or low reversal

**The chain.** The window takes the reference session's high or low as its first side. The trade is a reversal at the level, confirmed by the first closed 5m or 15m change of character or break of structure the trade's way, entered at the confirmation's close, closed after 36 hours at the latest. Each variant adds its conditions, read at the confirmation, and names its entry timeframe, its stop and its target.

| Variant | Conditions | Entry | Stop | Target | Trades | Won | R a trade | The 4 years | Random |
|---|---|---|---|---|---|---|---|---|---|
| 1 | position in the swing leg at most 0.026, weekend yes, equal highs or lows 1H more than 3.12 percent behind | 5m | zone | 1.5R | 145 | 68% | +0.62 | 65% 66% 74% 70% | 40% |
| 2 | Liquidity Swings 1H more than 5.77 percent behind, Asia level ahead taken: no, the 1H turned within the last 11 candles | 5m | zone | 1.5R | 120 | 64% | +0.58 | 60% 65% 61% 69% | 42% |
| 3 | risk percent with the sweep stop at most 0.38, equal highs or lows 5m within 7.32 percent behind, the order block 5m ahead at most 0.232 percent tall | 15m | sweep | 1.5R | 120 | 64% | +0.59 | 64% 62% 60% 68% | 40% |
| 4 | the 15m turned more than 24 candles ago, S/R channel 1H more than 1.22 percent behind, previous week level behind taken: no | 5m | zone | 1.5R | 151 | 64% | +0.52 | 62% 62% 69% 62% | 36% |
| 5 | position in the swing leg at most 0.026, S/R channel 4H more than 3.84 percent ahead, the reference range percent at most 1.63 | 5m | zone | 1.5R | 129 | 63% | +0.48 | 61% 68% 60% 62% | 50% |
| 6 | position in the swing leg at most 0.026, S/R channel 15m more than 0.739 percent behind, S/R channel 4H distance ahead present | 5m | zone | 1.5R | 131 | 63% | +0.49 | 67% 63% 60% 62% | 46% |
| 7 | position in the swing leg at most 0.026, htfLevel no, S/R channel 15m more than 0.412 percent behind | 5m | zone | 1.5R | 131 | 63% | +0.51 | 61% 61% 62% 66% | 42% |

All variants together, each trade once: 680 trades, 61% won, +0.48R a trade. One trade per coin at a time inside the family: 671 trades, 61% won.

## 17. After London: London high or low break

**The chain.** The window takes the reference session's high or low as its first side. The trade is a continuation through the level, confirmed by the first closed 5m or 15m change of character or break of structure the trade's way, entered at the confirmation's close, closed after 36 hours at the latest. Each variant adds its conditions, read at the confirmation, and names its entry timeframe, its stop and its target.

| Variant | Conditions | Entry | Stop | Target | Trades | Won | R a trade | The 4 years | Random |
|---|---|---|---|---|---|---|---|---|---|
| 1 | previous week level more than 20.3 percent behind, Sunday, the Weekly turned more than 1 candles ago | 5m | swing | 1.5R | 142 | 63% | +0.57 | 60% 68% 65% 61% | 44% |
| 2 | order block 5m more than 4.72 percent behind, S/R channel 4H within 1.85 percent behind, order block 5m within 5.17 percent ahead | 15m | sweep | 1.5R | 131 | 63% | +0.56 | 61% 61% 64% 65% | 52% |
| 3 | position in the previous day's range toward the trade more than 1.76, the order block 1H behind at most 0.55 percent tall, the confirmation at most 90 minutes after the window opened | 15m | swing | 1.5R | 135 | 62% | +0.47 | 60% 65% 60% 64% | 42% |
| 4 | S/R channel 4H more than 9.5 percent ahead, order block 5m within 0.404 percent ahead, the order block 1H behind more than 0.55 percent tall | 15m | swing | 1.5R | 137 | 62% | +0.54 | 61% 66% 62% 60% | 48% |
| 5 | Liquidity Swings 1H within 1.07 percent ahead, the 5m turned more than 11 candles ago, Asia session level within 1.49 percent behind | 5m | swing | 1.5R | 131 | 62% | +0.49 | 60% 65% 63% 61% | 41% |

All variants together, each trade once: 672 trades, 62% won, +0.52R a trade. One trade per coin at a time inside the family: 664 trades, 62% won.

## 18. London: Asia high or low reversal

**The chain.** The window takes the reference session's high or low as its first side. The trade is a reversal at the level, confirmed by the first closed 5m or 15m change of character or break of structure the trade's way, entered at the confirmation's close, closed after 36 hours at the latest. Each variant adds its conditions, read at the confirmation, and names its entry timeframe, its stop and its target.

| Variant | Conditions | Entry | Stop | Target | Trades | Won | R a trade | The 4 years | Random |
|---|---|---|---|---|---|---|---|---|---|
| 1 | 1H RSI with the trade by more than 4.67, 1H relative volume more than 0.374, position in the swing leg at most 0.859 | 15m | sweep | 1.5R | 128 | 65% | +0.62 | 64% 64% 67% 65% | 43% |
| 2 | position in the previous day's range toward the trade more than 1.28, position in today's range toward the trade at most 0.193, S/R channel 1H more than 1.06 percent ahead | 5m | zone | 1.5R | 121 | 64% | +0.54 | 67% 69% 62% 61% | 50% |
| 3 | 4H RSI with the trade by more than 11.1, previous week level within 10.5 percent behind, Liquidity Swings 1H more than 1.58 percent behind | 5m | swing | 1.5R | 121 | 64% | +0.48 | 64% 62% 68% 62% | 50% |
| 4 | position in the previous day's range toward the trade more than 0.925, previous 4H level more than 0.627 percent ahead, zoneOb no | 15m | swing | 1.5R | 175 | 63% | +0.51 | 62% 64% 62% 64% | 41% |
| 5 | position in the previous day's range toward the trade more than 1.38, the FVG 1H behind more than 0.651 percent tall, Asia session level more than 0.632 percent ahead | 15m | zone | 1.5R | 125 | 62% | +0.47 | 61% 60% 62% 67% | 43% |
| 6 | 1H RSI with the trade by more than 4.67, 1H relative volume more than 0.374, the order block 1H ahead at most 1.07 percent tall | 15m | sweep | 1.5R | 123 | 62% | +0.54 | 62% 60% 64% 62% | 41% |

All variants together, each trade once: 636 trades, 62% won, +0.49R a trade. One trade per coin at a time inside the family: 575 trades, 61% won.

## 19. NY AM: London high or low reversal

**The chain.** The window takes the reference session's high or low as its first side. The trade is a reversal at the level, confirmed by the first closed 5m or 15m change of character or break of structure the trade's way, entered at the confirmation's close, closed after 36 hours at the latest. Each variant adds its conditions, read at the confirmation, and names its entry timeframe, its stop and its target.

| Variant | Conditions | Entry | Stop | Target | Trades | Won | R a trade | The 4 years | Random |
|---|---|---|---|---|---|---|---|---|---|
| 1 | position in today's range toward the trade more than 0.405, Wednesday, previous week level more than 5.27 percent behind | 5m | sweep | 1.5R | 151 | 65% | +0.60 | 62% 72% 65% 60% | 45% |
| 2 | order block 1H within 0.988 percent ahead, S/R channel 1H more than 0.895 percent ahead, risk percent with the sweep stop at most 1.52 | 15m | zone | 1.5R | 124 | 64% | +0.51 | 71% 60% 65% 61% | 34% |
| 3 | equal highs or lows 15m within 1.45 percent ahead, previous week level within 7.2 percent ahead, order block 1H within 2.06 percent ahead | 5m | zone | 1.5R | 120 | 62% | +0.45 | 61% 60% 65% 64% | 48% |
| 4 | FVG 4H within 0.425 percent ahead, the take more than 15 minutes after the window opened, S/R channel 1H within 3.07 percent behind | 5m | sweep | 1.5R | 129 | 61% | +0.52 | 63% 60% 61% 61% | 45% |
| 5 | position in the swing leg at most 0.196, 1H ATR percent more than 0.989, risk percent with the sweep stop more than 0.67 | 5m | swing | 1.5R | 145 | 61% | +0.50 | 65% 60% 60% 60% | 39% |

All variants together, each trade once: 634 trades, 62% won, +0.50R a trade. One trade per coin at a time inside the family: 618 trades, 61% won.

## 20. NY AM: 5m structure break

**The chain.** A 5m internal change of character or break of structure closes in the window. The trade is on the event's side, entered at the candle's close, not in the window's first 30 or last 10 minutes, closed after 36 hours at the latest. Each variant adds its conditions, read at that candle, and names its stop and target.

| Variant | Conditions | Entry | Stop | Target | Trades | Won | R a trade | The 4 years | Random |
|---|---|---|---|---|---|---|---|---|---|
| 1 | 1H RSI on the trade's side more than 9.17, 5m RSI on the trade's side at most 7.07, candles since the 15m change of character at most 3 | 5m | swing leg | 1.5R | 137 | 64% | +0.61 | 69% 62% 61% 63% | 42% |
| 2 | previous week level distance ahead at most 1.49, FVG 5m size ahead more than 0.835, 5m RSI on the trade's side at most 10.6 | 5m | last 6 candles | 1.5R | 121 | 64% | +0.58 | 66% 62% 68% 61% | 45% |
| 3 | Monday, nearest level behind in R more than 0.425, 1H swing with the trade | 5m | swing leg | 1.5R | 130 | 63% | +0.58 | 62% 65% 62% 64% | 43% |
| 4 | 1H RSI on the trade's side more than 14, 5m RSI on the trade's side at most 7.07, previous week level distance behind at most 21.2 | 5m | swing leg | 1.5R | 162 | 62% | +0.56 | 63% 67% 61% 60% | 49% |

All variants together, each trade once: 484 trades, 63% won, +0.56R a trade. One trade per coin at a time inside the family: 479 trades, 62% won.

## 21. NY PM: London high or low reversal

**The chain.** The window takes the reference session's high or low as its first side. The trade is a reversal at the level, confirmed by the first closed 5m or 15m change of character or break of structure the trade's way, entered at the confirmation's close, closed after 36 hours at the latest. Each variant adds its conditions, read at the confirmation, and names its entry timeframe, its stop and its target.

| Variant | Conditions | Entry | Stop | Target | Trades | Won | R a trade | The 4 years | Random |
|---|---|---|---|---|---|---|---|---|---|
| 1 | position in today's range toward the trade at most 0.085, sweep stop in ATRs at most 1.69, more than 60 minutes into the window | 5m | sweep | 1.5R | 138 | 65% | +0.63 | 75% 61% 64% 66% | 36% |
| 2 | Asia session level within 0.597 percent behind, the Daily turned within the last 5 candles, the order block 5m behind at most 0.517 percent tall | 15m | zone | 1.5R | 133 | 63% | +0.43 | 61% 68% 62% 62% | 45% |
| 3 | Sunday, the take more than 5 minutes after the window opened, S/R channel 1H distance behind present | 15m | swing | 1.5R | 128 | 62% | +0.49 | 60% 62% 68% 60% | 47% |

All variants together, each trade once: 381 trades, 64% won, +0.52R a trade. One trade per coin at a time inside the family: 379 trades, 64% won.

## 22. NY PM: London high or low break

**The chain.** The window takes the reference session's high or low as its first side. The trade is a continuation through the level, confirmed by the first closed 5m or 15m change of character or break of structure the trade's way, entered at the confirmation's close, closed after 36 hours at the latest. Each variant adds its conditions, read at the confirmation, and names its entry timeframe, its stop and its target.

| Variant | Conditions | Entry | Stop | Target | Trades | Won | R a trade | The 4 years | Random |
|---|---|---|---|---|---|---|---|---|---|
| 1 | 4H relative volume at most 0.485, the take more than 50 minutes after the window opened, weekend no | 5m | sweep | 1.5R | 123 | 64% | +0.61 | 62% 63% 68% 63% | 45% |
| 2 | Friday, 4H RSI with the trade by more than 9.12, FVG 5m within 0.914 percent behind | 5m | sweep | 1.5R | 127 | 63% | +0.57 | 61% 64% 60% 68% | 45% |
| 3 | disp yes, equal highs or lows 15m more than 11.4 percent behind, the Daily turned more than 1 candles ago | 5m | swing | 1.5R | 126 | 63% | +0.43 | 62% 65% 62% 62% | 37% |

All variants together, each trade once: 362 trades, 63% won, +0.53R a trade. One trade per coin at a time inside the family: 361 trades, 63% won.

## 23. London: Asia high reversal

**The chain.** The window takes the reference session's high as its first side. The trade is a reversal at the level, confirmed by the first closed 5m or 15m change of character or break of structure the trade's way, entered at the confirmation's close, closed after 36 hours at the latest. Each variant adds its conditions, read at the confirmation, and names its entry timeframe, its stop and its target.

| Variant | Conditions | Entry | Stop | Target | Trades | Won | R a trade | The 4 years | Random |
|---|---|---|---|---|---|---|---|---|---|
| 1 sell | position in the previous day's range toward the trade more than 1.28, position in today's range toward the trade at most 0.193 | 5m | zone | 1.5R | 153 | 61% | +0.47 | 60% 62% 61% 63% | 39% |

All variants together, each trade once: 153 trades, 61% won, +0.47R a trade. One trade per coin at a time inside the family: 153 trades, 61% won.

## 24. After London: Asia high reversal

**The chain.** The window takes the reference session's high as its first side. The trade is a reversal at the level, confirmed by the first closed 5m or 15m change of character or break of structure the trade's way, entered at the confirmation's close, closed after 36 hours at the latest. Each variant adds its conditions, read at the confirmation, and names its entry timeframe, its stop and its target.

| Variant | Conditions | Entry | Stop | Target | Trades | Won | R a trade | The 4 years | Random |
|---|---|---|---|---|---|---|---|---|---|
| 1 sell | the FVG 5m ahead more than 0.639 percent tall, the order block 4H behind more than 2.61 percent tall | 5m | swing | 1.5R | 136 | 62% | +0.52 | 64% 61% 64% 62% | 45% |

All variants together, each trade once: 134 trades, 63% won, +0.53R a trade. One trade per coin at a time inside the family: 134 trades, 63% won.

## 25. NY midday: 5m structure break

**The chain.** A 5m internal change of character or break of structure closes in the window. The trade is on the event's side, entered at the candle's close, not in the window's first 30 or last 10 minutes, closed after 36 hours at the latest. Each variant adds its conditions, read at that candle, and names its stop and target.

| Variant | Conditions | Entry | Stop | Target | Trades | Won | R a trade | The 4 years | Random |
|---|---|---|---|---|---|---|---|---|---|
| 1 | Liquidity Swings 15m distance ahead at most 0.757, no S/R channel 4H distance behind, order block 1H distance behind more than 1.9 | 5m | last 6 candles | 1.5R | 133 | 66% | +0.65 | 64% 67% 68% 67% | 44% |

All variants together, each trade once: 133 trades, 66% won, +0.65R a trade. One trade per coin at a time inside the family: 133 trades, 66% won.

## 26. NY AM: London high reversal

**The chain.** The window takes the reference session's high as its first side. The trade is a reversal at the level, confirmed by the first closed 5m or 15m change of character or break of structure the trade's way, entered at the confirmation's close, closed after 36 hours at the latest. Each variant adds its conditions, read at the confirmation, and names its entry timeframe, its stop and its target.

| Variant | Conditions | Entry | Stop | Target | Trades | Won | R a trade | The 4 years | Random |
|---|---|---|---|---|---|---|---|---|---|
| 1 sell | Wednesday, position in today's range toward the trade more than 0.247 | 5m | swing | 1.5R | 127 | 61% | +0.45 | 62% 60% 62% 61% | 40% |

All variants together, each trade once: 127 trades, 61% won, +0.45R a trade. One trade per coin at a time inside the family: 127 trades, 61% won.

## All 384 together

Every detection: 26385 trades, 58% won. One trade per coin at a time across the setups: 17894 trades, 58% won.
