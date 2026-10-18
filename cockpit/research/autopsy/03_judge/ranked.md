# The autopsy program, the judge's list (stage 3, D145, D147)

Written by `rank.py` from the searches of `grow.py` and the setups of `04_setups/found_c.js` and `found_l.js`. Rules: `00_rules.md`. R is R.

## Real against chance

The same search on the same base with the outcomes shuffled inside each window, side and year. The counts are rules that passed A1 to A3 on their own trades one at a time per coin, after folding.

| Base | Candidates | Rules, real | Trades at 60, real | Rules, shuffled | Trades at 60, shuffled | Rules at 65, real | Rules at 65, shuffled |
|---|---|---|---|---|---|---|---|
| C, every 5m internal event | 659103 | 5 | 617 | 0 | 0 | 0 | 0 |
| L, every level take with a turn | 371378 | 387 | 29354 | 72 | 7959 | 1 | 0 |

## The curve

| Bar | Setups accepted (A1 to A5) | Their trades, every detection | One trade per coin at a time across the setups | Won, one at a time |
|---|---|---|---|---|
| 60 percent | 384 | 26385 | 17894 | 58% |
| 65 percent | 1 | 132 | 132 | 71% |
| 70 percent | 0 | 0 | 0 | - |

Against the 65,700 killzone windows of the 4 years: 26385 trades is one in 2 windows, 17894 one at a time is one in 4.

## All accepted setups together

| | Trades | Won | R a trade |
|---|---|---|---|
| Every detection | 26385 | 58% | +0.42 |
| One trade per coin at a time | 17894 | 58% | +0.41 |

By window (every detection):

| Window | Trades | Won |
|---|---|---|
| after New York PM | 6887 | 57% |
| after London | 5549 | 56% |
| New York midday | 5268 | 59% |
| New York PM | 3105 | 60% |
| New York AM | 3075 | 61% |
| London | 2501 | 61% |

## The accepted setups

384 setups. Each line: the name as Found shows it, its trades one at a time per coin over the 4 years, the win rate, R a trade, each year, both coin groups, the random baseline, and the raw count (every event the rule matched, before one at a time).

1. **After London: Asia high or low reversal, risk percent with the sweep stop at most 0.476, London session level more than 0.462 percent behind, Asia session level more than 0.558 percent behind, 5m entry, stop past the sweep, 1.5R**
   170 trades, 73% won, +0.82R a trade. Years: 2022-10 to 2023-10 30 at 63%, 2023-10 to 2024-10 47 at 72%, 2024-10 to 2025-10 50 at 78%, 2025-10 to 2026-10 43 at 74%. Coin groups: A 82 at 74%, B 88 at 72%. Random: 44% on 170. Raw: 170 at 73%.
   Conditions: risk percent with the sweep stop at most 0.476; London session level more than 0.462 percent behind; Asia session level more than 0.558 percent behind.
2. **After NY PM: NY PM high or low reversal, sweep stop in ATRs at most 2.71, 5m RSI at least 10.1 against the trade, New York AM session level within 0.531 percent behind, 5m entry, stop past the sweep, 1.5R**
   132 trades, 71% won, +0.78R a trade. Years: 2022-10 to 2023-10 39 at 77%, 2023-10 to 2024-10 37 at 68%, 2024-10 to 2025-10 21 at 67%, 2025-10 to 2026-10 35 at 71%. Coin groups: A 80 at 71%, B 52 at 71%. Random: 46% on 132. Raw: 132 at 71%.
   Conditions: sweep stop in ATRs at most 2.71; 5m RSI at least 10.1 against the trade; New York AM session level within 0.531 percent behind.
3. **After London: London high or low reversal, the nearest level behind more than 0.793R away, 5m RSI at least 7.67 against the trade, S/R channel 4H within 2.43 percent behind, 5m entry, stop past the sweep, 1.5R**
   122 trades, 70% won, +0.74R a trade. Years: 2022-10 to 2023-10 39 at 67%, 2023-10 to 2024-10 27 at 78%, 2024-10 to 2025-10 28 at 64%, 2025-10 to 2026-10 28 at 71%. Coin groups: A 67 at 76%, B 55 at 62%. Random: 40% on 122. Raw: 122 at 70%.
   Conditions: the nearest level behind more than 0.793R away; 5m RSI at least 7.67 against the trade; S/R channel 4H within 2.43 percent behind.
4. **After London: London high or low reversal, risk percent with the sweep stop at most 0.647, London session level more than 0.52 percent behind, 5m RSI at least 7.67 against the trade, 5m entry, stop past the sweep, 1.5R**
   252 trades, 69% won, +0.74R a trade. Years: 2022-10 to 2023-10 59 at 63%, 2023-10 to 2024-10 65 at 69%, 2024-10 to 2025-10 67 at 70%, 2025-10 to 2026-10 61 at 75%. Coin groups: A 130 at 67%, B 122 at 72%. Random: 42% on 252. Raw: 252 at 69%.
   Conditions: risk percent with the sweep stop at most 0.647; London session level more than 0.52 percent behind; 5m RSI at least 7.67 against the trade.
5. **After London: London high or low reversal, position in today's range toward the trade more than 0.794, position in the swing leg at most 0.0605, previous week level within 6.47 percent ahead, 15m entry, stop past the sweep, 1.5R**
   160 trades, 69% won, +0.73R a trade. Years: 2022-10 to 2023-10 55 at 76%, 2023-10 to 2024-10 26 at 62%, 2024-10 to 2025-10 28 at 75%, 2025-10 to 2026-10 51 at 63%. Coin groups: A 100 at 68%, B 60 at 72%. Random: 43% on 160. Raw: 160 at 69%.
   Conditions: position in today's range toward the trade more than 0.794; position in the swing leg at most 0.0605; previous week level within 6.47 percent ahead.
6. **NY PM: NY AM high or low break, Wednesday, the order block 4H behind at most 1.71 percent tall, order block 5m more than 0.363 percent ahead, 5m entry, stop past the 15m swing, 1.5R**
   162 trades, 69% won, +0.68R a trade. Years: 2022-10 to 2023-10 57 at 65%, 2023-10 to 2024-10 36 at 83%, 2024-10 to 2025-10 36 at 69%, 2025-10 to 2026-10 33 at 61%. Coin groups: A 96 at 70%, B 66 at 68%. Random: 44% on 162. Raw: 162 at 69%.
   Conditions: Wednesday; the order block 4H behind at most 1.71 percent tall; order block 5m more than 0.363 percent ahead.
7. **NY PM: NY AM high or low break, Wednesday, the FVG 1H behind at most 0.689 percent tall, S/R channel 4H more than 1.91 percent ahead, 5m entry, stop past the 15m swing, 1.5R**
   138 trades, 69% won, +0.66R a trade. Years: 2022-10 to 2023-10 45 at 62%, 2023-10 to 2024-10 35 at 89%, 2024-10 to 2025-10 30 at 63%, 2025-10 to 2026-10 28 at 61%. Coin groups: A 85 at 74%, B 53 at 60%. Random: 41% on 138. Raw: 138 at 69%.
   Conditions: Wednesday; the FVG 1H behind at most 0.689 percent tall; S/R channel 4H more than 1.91 percent ahead.
8. **NY midday: London high or low reversal, position in the swing leg at most 0.026, weekend yes, equal highs or lows 1H more than 3.12 percent behind, 5m entry, stop past the zone, 1.5R**
   145 trades, 68% won, +0.62R a trade. Years: 2022-10 to 2023-10 34 at 65%, 2023-10 to 2024-10 47 at 66%, 2024-10 to 2025-10 31 at 74%, 2025-10 to 2026-10 33 at 70%. Coin groups: A 88 at 74%, B 57 at 60%. Random: 40% on 145. Raw: 145 at 68%.
   Conditions: position in the swing leg at most 0.026; weekend yes; equal highs or lows 1H more than 3.12 percent behind.
9. **After London: London high or low reversal, risk percent with the sweep stop at most 0.647, 5m RSI at least 10.7 against the trade, previous week level more than 13.5 percent ahead, 5m entry, stop past the sweep, 1.5R**
   126 trades, 68% won, +0.71R a trade. Years: 2022-10 to 2023-10 20 at 60%, 2023-10 to 2024-10 36 at 83%, 2024-10 to 2025-10 37 at 65%, 2025-10 to 2026-10 33 at 61%. Coin groups: A 52 at 58%, B 74 at 76%. Random: 41% on 126. Raw: 126 at 68%.
   Conditions: risk percent with the sweep stop at most 0.647; 5m RSI at least 10.7 against the trade; previous week level more than 13.5 percent ahead.
10. **NY PM: NY AM high or low break, Wednesday, the order block 4H behind at most 2.03 percent tall, S/R channel 15m more than 0.304 percent ahead, 5m entry, stop past the 15m swing, 1.5R**
   129 trades, 68% won, +0.64R a trade. Years: 2022-10 to 2023-10 43 at 60%, 2023-10 to 2024-10 37 at 73%, 2024-10 to 2025-10 21 at 76%, 2025-10 to 2026-10 28 at 68%. Coin groups: A 72 at 64%, B 57 at 74%. Random: 38% on 129. Raw: 129 at 68%.
   Conditions: Wednesday; the order block 4H behind at most 2.03 percent tall; S/R channel 15m more than 0.304 percent ahead.
11. **NY midday: NY AM high or low break, Thursday, previous week level more than 14.6 percent behind, position in the swing leg at most 0.0681, 15m entry, stop past the pullback, 1.5R**
   156 trades, 68% won, +0.70R a trade. Years: 2022-10 to 2023-10 29 at 69%, 2023-10 to 2024-10 26 at 69%, 2024-10 to 2025-10 67 at 64%, 2025-10 to 2026-10 34 at 74%. Coin groups: A 73 at 67%, B 83 at 69%. Random: 40% on 156. Raw: 156 at 68%.
   Conditions: Thursday; previous week level more than 14.6 percent behind; position in the swing leg at most 0.0681.
12. **After London: London high or low reversal, risk percent with the sweep stop at most 0.647, London session level more than 0.52 percent behind, at most 2 levels in the path to 1.5R, 5m entry, stop past the sweep, 1.5R**
   174 trades, 68% won, +0.70R a trade. Years: 2022-10 to 2023-10 28 at 64%, 2023-10 to 2024-10 52 at 71%, 2024-10 to 2025-10 58 at 62%, 2025-10 to 2026-10 36 at 75%. Coin groups: A 86 at 66%, B 88 at 69%. Random: 45% on 174. Raw: 174 at 68%.
   Conditions: risk percent with the sweep stop at most 0.647; London session level more than 0.52 percent behind; at most 2 levels in the path to 1.5R.
13. **NY midday: NY AM high or low break, Thursday, S/R channel 4H more than 5.67 percent behind, previous day level within 3.11 percent ahead, 15m entry, stop past the pullback, 1.5R**
   127 trades, 68% won, +0.69R a trade. Years: 2022-10 to 2023-10 30 at 73%, 2023-10 to 2024-10 29 at 62%, 2024-10 to 2025-10 38 at 71%, 2025-10 to 2026-10 30 at 63%. Coin groups: A 62 at 68%, B 65 at 68%. Random: 47% on 127. Raw: 127 at 68%.
   Conditions: Thursday; S/R channel 4H more than 5.67 percent behind; previous day level within 3.11 percent ahead.
14. **After London: London high or low reversal, at most 2 levels in the path to 1.5R, London session level more than 0.711 percent behind, the order block 5m behind at most 0.314 percent tall, 5m entry, stop past the sweep, 1.5R**
   131 trades, 67% won, +0.68R a trade. Years: 2022-10 to 2023-10 23 at 61%, 2023-10 to 2024-10 41 at 68%, 2024-10 to 2025-10 40 at 68%, 2025-10 to 2026-10 27 at 70%. Coin groups: A 64 at 62%, B 67 at 72%. Random: 47% on 131. Raw: 131 at 67%.
   Conditions: at most 2 levels in the path to 1.5R; London session level more than 0.711 percent behind; the order block 5m behind at most 0.314 percent tall.
15. **NY PM: NY AM high or low break, Wednesday, the 4H turned within the last 10 candles, the 5m turned within the last 12 candles, 5m entry, stop past the 15m swing, 1.5R**
   215 trades, 67% won, +0.63R a trade. Years: 2022-10 to 2023-10 68 at 62%, 2023-10 to 2024-10 70 at 77%, 2024-10 to 2025-10 45 at 62%, 2025-10 to 2026-10 32 at 62%. Coin groups: A 140 at 64%, B 75 at 73%. Random: 37% on 215. Raw: 215 at 67%.
   Conditions: Wednesday; the 4H turned within the last 10 candles; the 5m turned within the last 12 candles.
16. **After London: Asia high or low reversal, sweep stop in ATRs at most 2.25, London session level more than 0.844 percent behind, position in the swing leg more than 0.753, 5m entry, stop past the sweep, 1.5R**
   121 trades, 67% won, +0.67R a trade. Years: 2022-10 to 2023-10 20 at 60%, 2023-10 to 2024-10 35 at 77%, 2024-10 to 2025-10 44 at 64%, 2025-10 to 2026-10 22 at 64%. Coin groups: A 58 at 62%, B 63 at 71%. Random: 38% on 121. Raw: 121 at 67%.
   Conditions: sweep stop in ATRs at most 2.25; London session level more than 0.844 percent behind; position in the swing leg more than 0.753.
17. **After London: London high or low reversal, position in the swing leg at most 0.0605, 5m RSI with the trade by more than 15.1, equal highs or lows 15m more than 19.8 percent behind, 15m entry, stop past the sweep, 1.5R**
   121 trades, 67% won, +0.64R a trade. Years: 2022-10 to 2023-10 25 at 72%, 2023-10 to 2024-10 25 at 72%, 2024-10 to 2025-10 40 at 65%, 2025-10 to 2026-10 31 at 61%. Coin groups: A 78 at 64%, B 43 at 72%. Random: 39% on 121. Raw: 121 at 67%.
   Conditions: position in the swing leg at most 0.0605; 5m RSI with the trade by more than 15.1; equal highs or lows 15m more than 19.8 percent behind.
18. **NY PM: NY AM high or low break, Wednesday, the order block 4H behind at most 2.03 percent tall, previous day level more than 2.44 percent ahead, 5m entry, stop past the 15m swing, 1.5R**
   136 trades, 67% won, +0.61R a trade. Years: 2022-10 to 2023-10 43 at 63%, 2023-10 to 2024-10 41 at 63%, 2024-10 to 2025-10 27 at 85%, 2025-10 to 2026-10 25 at 60%. Coin groups: A 80 at 66%, B 56 at 68%. Random: 43% on 136. Raw: 136 at 67%.
   Conditions: Wednesday; the order block 4H behind at most 2.03 percent tall; previous day level more than 2.44 percent ahead.
19. **After London: London high or low reversal, sweep stop in ATRs at most 2.51, 5m EMA against the trade, London session level more than 0.165 percent behind, 5m entry, stop past the sweep, 1.5R**
   296 trades, 67% won, +0.67R a trade. Years: 2022-10 to 2023-10 45 at 67%, 2023-10 to 2024-10 79 at 70%, 2024-10 to 2025-10 85 at 64%, 2025-10 to 2026-10 87 at 68%. Coin groups: A 108 at 67%, B 188 at 67%. Random: 40% on 296. Raw: 296 at 67%.
   Conditions: sweep stop in ATRs at most 2.51; 5m EMA against the trade; London session level more than 0.165 percent behind.
20. **After NY PM: NY PM high or low reversal, sweep stop in ATRs at most 2.71, 5m EMA against the trade, 4H EMA mixed or none, 5m entry, stop past the sweep, 1.5R**
   148 trades, 67% won, +0.67R a trade. Years: 2022-10 to 2023-10 47 at 64%, 2023-10 to 2024-10 31 at 77%, 2024-10 to 2025-10 31 at 61%, 2025-10 to 2026-10 39 at 67%. Coin groups: A 67 at 69%, B 81 at 65%. Random: 41% on 148. Raw: 148 at 67%.
   Conditions: sweep stop in ATRs at most 2.71; 5m EMA against the trade; 4H EMA mixed or none.
21. **NY PM: NY AM high or low break, Wednesday, the order block 4H ahead more than 1.54 percent tall, New York AM session level within 2.3 percent behind, 15m entry, stop past the 15m swing, 1.5R**
   151 trades, 67% won, +0.63R a trade. Years: 2022-10 to 2023-10 53 at 72%, 2023-10 to 2024-10 43 at 67%, 2024-10 to 2025-10 36 at 61%, 2025-10 to 2026-10 19 at 63%. Coin groups: A 89 at 69%, B 62 at 65%. Random: 45% on 151. Raw: 151 at 67%.
   Conditions: Wednesday; the order block 4H ahead more than 1.54 percent tall; New York AM session level within 2.3 percent behind.
22. **After NY PM: NY PM high or low reversal, at most 4 levels in the path to 1.5R, 5m RSI at least 10.1 against the trade, S/R channel 15m within 1.33 percent ahead, 5m entry, stop past the sweep, 1.5R**
   276 trades, 67% won, +0.67R a trade. Years: 2022-10 to 2023-10 87 at 72%, 2023-10 to 2024-10 60 at 62%, 2024-10 to 2025-10 63 at 60%, 2025-10 to 2026-10 66 at 70%. Coin groups: A 153 at 68%, B 123 at 65%. Random: 42% on 276. Raw: 276 at 67%.
   Conditions: at most 4 levels in the path to 1.5R; 5m RSI at least 10.1 against the trade; S/R channel 15m within 1.33 percent ahead.
23. **After NY PM: NY AM high or low reversal, Monday, position in the previous day's range toward the trade at most -0.185, the FVG 4H behind at most 1.26 percent tall, 5m entry, stop past the 15m swing, 1.5R**
   174 trades, 67% won, +0.62R a trade. Years: 2022-10 to 2023-10 34 at 62%, 2023-10 to 2024-10 55 at 64%, 2024-10 to 2025-10 48 at 71%, 2025-10 to 2026-10 37 at 70%. Coin groups: A 119 at 64%, B 55 at 73%. Random: 41% on 169. Raw: 174 at 67%.
   Conditions: Monday; position in the previous day's range toward the trade at most -0.185; the FVG 4H behind at most 1.26 percent tall.
24. **After NY PM: NY AM high or low reversal, 4H RSI with the trade by more than 10.3, Sunday, equal highs or lows 15m within 54.2 percent behind, 5m entry, stop past the 15m swing, 1.5R**
   138 trades, 67% won, +0.60R a trade. Years: 2022-10 to 2023-10 41 at 68%, 2023-10 to 2024-10 26 at 65%, 2024-10 to 2025-10 33 at 73%, 2025-10 to 2026-10 38 at 61%. Coin groups: A 87 at 70%, B 51 at 61%. Random: 38% on 138. Raw: 138 at 67%.
   Conditions: 4H RSI with the trade by more than 10.3; Sunday; equal highs or lows 15m within 54.2 percent behind.
25. **NY midday: NY AM high or low break, 1H relative volume at most 0.25, the FVG 5m behind more than 0.34 percent tall, equal highs or lows 15m within 56.3 percent behind, 15m entry, stop past the zone, 1.5R**
   129 trades, 67% won, +0.65R a trade. Years: 2022-10 to 2023-10 26 at 62%, 2023-10 to 2024-10 43 at 74%, 2024-10 to 2025-10 40 at 60%, 2025-10 to 2026-10 20 at 70%. Coin groups: A 44 at 75%, B 85 at 62%. Random: 40% on 129. Raw: 129 at 67%.
   Conditions: 1H relative volume at most 0.25; the FVG 5m behind more than 0.34 percent tall; equal highs or lows 15m within 56.3 percent behind.
26. **After London: London high or low reversal, Asia session level more than 1.57 percent behind, Liquidity Swings 1H within 3.43 percent ahead, Daily swing with the trade, 5m entry, stop past the 15m swing, 1.5R**
   120 trades, 67% won, +0.57R a trade. Years: 2022-10 to 2023-10 32 at 69%, 2023-10 to 2024-10 20 at 65%, 2024-10 to 2025-10 28 at 71%, 2025-10 to 2026-10 40 at 62%. Coin groups: A 64 at 64%, B 56 at 70%. Random: 43% on 120. Raw: 120 at 67%.
   Conditions: Asia session level more than 1.57 percent behind; Liquidity Swings 1H within 3.43 percent ahead; Daily swing with the trade.
27. **After London: Asia high or low break, 1H relative volume at most 0.12, the zone of 1H, the order block 4H behind at most 2.89 percent tall, 5m entry, stop past the pullback, 1.5R**
   120 trades, 67% won, +0.67R a trade. Years: 2022-10 to 2023-10 36 at 61%, 2023-10 to 2024-10 20 at 60%, 2024-10 to 2025-10 34 at 71%, 2025-10 to 2026-10 30 at 73%. Coin groups: A 51 at 61%, B 69 at 71%. Random: 38% on 120. Raw: 120 at 67%.
   Conditions: 1H relative volume at most 0.12; the zone of 1H; the order block 4H behind at most 2.89 percent tall.
28. **After London: London high or low reversal, sweep stop in ATRs at most 1.8, 5m EMA against the trade, 4H relative volume more than 0.803, 5m entry, stop past the sweep, 1.5R**
   125 trades, 66% won, +0.66R a trade. Years: 2022-10 to 2023-10 20 at 65%, 2023-10 to 2024-10 29 at 66%, 2024-10 to 2025-10 43 at 65%, 2025-10 to 2026-10 33 at 70%. Coin groups: A 54 at 69%, B 71 at 65%. Random: 46% on 125. Raw: 125 at 66%.
   Conditions: sweep stop in ATRs at most 1.8; 5m EMA against the trade; 4H relative volume more than 0.803.
29. **After NY PM: NY PM high or low reversal, sweep stop in ATRs at most 3.05, 5m RSI at least 10.1 against the trade, equal highs or lows 15m within 9.79 percent ahead, 5m entry, stop past the sweep, 1.5R**
   214 trades, 66% won, +0.66R a trade. Years: 2022-10 to 2023-10 48 at 75%, 2023-10 to 2024-10 47 at 64%, 2024-10 to 2025-10 60 at 60%, 2025-10 to 2026-10 59 at 68%. Coin groups: A 122 at 67%, B 92 at 65%. Random: 39% on 214. Raw: 214 at 66%.
   Conditions: sweep stop in ATRs at most 3.05; 5m RSI at least 10.1 against the trade; equal highs or lows 15m within 9.79 percent ahead.
30. **After NY PM: NY PM high or low reversal, Sunday, position in the previous day's range toward the trade more than 1.13, the reference range percent at most 1.23, 15m entry, stop past the sweep, 1.5R**
   154 trades, 66% won, +0.67R a trade. Years: 2022-10 to 2023-10 32 at 62%, 2023-10 to 2024-10 33 at 73%, 2024-10 to 2025-10 25 at 72%, 2025-10 to 2026-10 64 at 62%. Coin groups: A 87 at 64%, B 67 at 69%. Random: 43% on 154. Raw: 154 at 66%.
   Conditions: Sunday; position in the previous day's range toward the trade more than 1.13; the reference range percent at most 1.23.
31. **After NY PM: NY PM high or low reversal, sweep stop in ATRs at most 3.05, 5m RSI at least 10.1 against the trade, 4H EMA mixed or none, 5m entry, stop past the sweep, 1.5R**
   225 trades, 66% won, +0.66R a trade. Years: 2022-10 to 2023-10 69 at 64%, 2023-10 to 2024-10 46 at 65%, 2024-10 to 2025-10 59 at 64%, 2025-10 to 2026-10 51 at 73%. Coin groups: A 119 at 67%, B 106 at 65%. Random: 40% on 225. Raw: 225 at 66%. Folded 1 near copies.
   Conditions: sweep stop in ATRs at most 3.05; 5m RSI at least 10.1 against the trade; 4H EMA mixed or none.
32. **After NY PM: NY AM high or low reversal, Monday, previous week level behind taken: yes, London level behind taken: yes, 5m entry, stop past the 15m swing, 1.5R**
   139 trades, 66% won, +0.61R a trade. Years: 2022-10 to 2023-10 15 at 60%, 2023-10 to 2024-10 56 at 62%, 2024-10 to 2025-10 31 at 77%, 2025-10 to 2026-10 37 at 65%. Coin groups: A 89 at 66%, B 50 at 66%. Random: 53% on 130. Raw: 139 at 66%.
   Conditions: Monday; previous week level behind taken: yes; London level behind taken: yes.
33. **London: Asia high or low break, clearPath yes, 4H relative volume at most 0.322, the order block 1H behind more than 0.464 percent tall, 5m entry, stop past the zone, 1.5R**
   136 trades, 66% won, +0.60R a trade. Years: 2022-10 to 2023-10 24 at 75%, 2023-10 to 2024-10 37 at 73%, 2024-10 to 2025-10 40 at 60%, 2025-10 to 2026-10 35 at 60%. Coin groups: A 53 at 74%, B 83 at 61%. Random: 41% on 136. Raw: 136 at 66%.
   Conditions: clearPath yes; 4H relative volume at most 0.322; the order block 1H behind more than 0.464 percent tall.
34. **NY midday: 5m structure break, buy or sell, Liquidity Swings 15m distance ahead at most 0.757, no S/R channel 4H distance behind, order block 1H distance behind more than 1.9, stop past the last 6 candles, 1.5R**
   133 trades, 66% won, +0.65R a trade. Years: 2022-10 to 2023-10 39 at 64%, 2023-10 to 2024-10 27 at 67%, 2024-10 to 2025-10 28 at 68%, 2025-10 to 2026-10 39 at 67%. Coin groups: A 88 at 64%, B 45 at 71%. Random: 44% on 133. Raw: 186 at 64%.
   Conditions: Liquidity Swings 15m distance ahead at most 0.757; no S/R channel 4H distance behind; order block 1H distance behind more than 1.9.
35. **After London: London high or low reversal, at most 2 levels in the path to 1.5R, London session level more than 0.711 percent behind, the 1H turned within the last 7 candles, 5m entry, stop past the sweep, 1.5R**
   133 trades, 66% won, +0.65R a trade. Years: 2022-10 to 2023-10 19 at 63%, 2023-10 to 2024-10 46 at 70%, 2024-10 to 2025-10 50 at 60%, 2025-10 to 2026-10 18 at 78%. Coin groups: A 58 at 72%, B 75 at 61%. Random: 41% on 133. Raw: 133 at 66%.
   Conditions: at most 2 levels in the path to 1.5R; London session level more than 0.711 percent behind; the 1H turned within the last 7 candles.
36. **NY PM: NY AM high or low break, 1H ATR percent more than 1.21, firstHalf no, the take at most 100 minutes after the window opened, 5m entry, stop past the 15m swing, 1.5R**
   127 trades, 66% won, +0.61R a trade. Years: 2022-10 to 2023-10 21 at 62%, 2023-10 to 2024-10 26 at 62%, 2024-10 to 2025-10 47 at 74%, 2025-10 to 2026-10 33 at 61%. Coin groups: A 75 at 65%, B 52 at 67%. Random: 38% on 127. Raw: 127 at 66%.
   Conditions: 1H ATR percent more than 1.21; firstHalf no; the take at most 100 minutes after the window opened.
37. **After NY PM: NY AM high or low reversal, Monday, position in the previous day's range toward the trade at most -0.478, S/R channel 1H within 3.17 percent ahead, 5m entry, stop past the zone, 1.5R**
   189 trades, 66% won, +0.58R a trade. Years: 2022-10 to 2023-10 39 at 62%, 2023-10 to 2024-10 60 at 60%, 2024-10 to 2025-10 55 at 65%, 2025-10 to 2026-10 35 at 83%. Coin groups: A 109 at 65%, B 80 at 68%. Random: 45% on 189. Raw: 189 at 66%.
   Conditions: Monday; position in the previous day's range toward the trade at most -0.478; S/R channel 1H within 3.17 percent ahead.
38. **NY midday: London high or low break, Thursday, New York AM session level more than 1.71 percent behind, the FVG 4H ahead at most 1.42 percent tall, 5m entry, stop past the 15m swing, 1.5R**
   121 trades, 66% won, +0.46R a trade. Years: 2022-10 to 2023-10 26 at 62%, 2023-10 to 2024-10 21 at 62%, 2024-10 to 2025-10 35 at 77%, 2025-10 to 2026-10 39 at 62%. Coin groups: A 78 at 71%, B 43 at 58%. Random: 41% on 121. Raw: 121 at 66%.
   Conditions: Thursday; New York AM session level more than 1.71 percent behind; the FVG 4H ahead at most 1.42 percent tall.
39. **After NY PM: NY AM high or low reversal, Monday, position in the previous day's range toward the trade at most 0.516, 1H relative volume more than 0.556, 15m entry, stop past the zone, 1.5R**
   168 trades, 66% won, +0.55R a trade. Years: 2022-10 to 2023-10 35 at 60%, 2023-10 to 2024-10 54 at 67%, 2024-10 to 2025-10 49 at 63%, 2025-10 to 2026-10 30 at 77%. Coin groups: A 105 at 62%, B 63 at 73%. Random: 41% on 168. Raw: 168 at 66%.
   Conditions: Monday; position in the previous day's range toward the trade at most 0.516; 1H relative volume more than 0.556.
40. **After London: London high or low reversal, position in the swing leg at most 0.0605, 15m RSI with the trade by more than 8.53, the order block 1H behind at most 0.922 percent tall, 15m entry, stop past the sweep, 1.5R**
   182 trades, 66% won, +0.63R a trade. Years: 2022-10 to 2023-10 59 at 73%, 2023-10 to 2024-10 32 at 66%, 2024-10 to 2025-10 30 at 60%, 2025-10 to 2026-10 61 at 62%. Coin groups: A 118 at 62%, B 64 at 73%. Random: 35% on 182. Raw: 182 at 66%.
   Conditions: position in the swing leg at most 0.0605; 15m RSI with the trade by more than 8.53; the order block 1H behind at most 0.922 percent tall.
41. **NY PM: NY AM high or low break, Liquidity Swings 15m within 0.686 percent ahead, equal highs or lows 1H more than 23.9 percent behind, FVG 1H within 3.47 percent behind, 5m entry, stop past the 15m swing, 1.5R**
   129 trades, 66% won, +0.61R a trade. Years: 2022-10 to 2023-10 32 at 69%, 2023-10 to 2024-10 30 at 73%, 2024-10 to 2025-10 27 at 63%, 2025-10 to 2026-10 40 at 60%. Coin groups: A 102 at 65%, B 27 at 70%. Random: 46% on 129. Raw: 129 at 66%.
   Conditions: Liquidity Swings 15m within 0.686 percent ahead; equal highs or lows 1H more than 23.9 percent behind; FVG 1H within 3.47 percent behind.
42. **NY PM: NY AM high or low break, FVG 5m more than 0.781 percent ahead, S/R channel 15m within 0.273 percent behind, New York AM session level within 2.63 percent behind, 15m entry, stop past the 15m swing, 1.5R**
   129 trades, 66% won, +0.57R a trade. Years: 2022-10 to 2023-10 40 at 65%, 2023-10 to 2024-10 26 at 62%, 2024-10 to 2025-10 24 at 62%, 2025-10 to 2026-10 39 at 72%. Coin groups: A 87 at 66%, B 42 at 67%. Random: 46% on 129. Raw: 129 at 66%.
   Conditions: FVG 5m more than 0.781 percent ahead; S/R channel 15m within 0.273 percent behind; New York AM session level within 2.63 percent behind.
43. **After London: London high or low reversal, sweep stop in ATRs at most 1.8, 5m RSI at least 7.67 against the trade, S/R channel 4H within 1.75 percent behind, 5m entry, stop past the sweep, 1.5R**
   149 trades, 66% won, +0.64R a trade. Years: 2022-10 to 2023-10 35 at 69%, 2023-10 to 2024-10 30 at 70%, 2024-10 to 2025-10 38 at 63%, 2025-10 to 2026-10 46 at 63%. Coin groups: A 85 at 65%, B 64 at 67%. Random: 42% on 149. Raw: 149 at 66%.
   Conditions: sweep stop in ATRs at most 1.8; 5m RSI at least 7.67 against the trade; S/R channel 4H within 1.75 percent behind.
44. **After London: London high or low reversal, sweep stop in ATRs at most 2.51, London session level more than 0.711 percent behind, shallow no, 5m entry, stop past the sweep, 1.5R**
   318 trades, 66% won, +0.64R a trade. Years: 2022-10 to 2023-10 43 at 63%, 2023-10 to 2024-10 88 at 72%, 2024-10 to 2025-10 113 at 63%, 2025-10 to 2026-10 74 at 65%. Coin groups: A 146 at 64%, B 172 at 67%. Random: 41% on 318. Raw: 318 at 66%.
   Conditions: sweep stop in ATRs at most 2.51; London session level more than 0.711 percent behind; shallow no.
45. **After London: London high or low reversal, risk percent with the sweep stop at most 0.647, 5m RSI at least 10.7 against the trade, the FVG 5m behind more than 0.459 percent tall, 5m entry, stop past the sweep, 1.5R**
   140 trades, 66% won, +0.64R a trade. Years: 2022-10 to 2023-10 35 at 66%, 2023-10 to 2024-10 27 at 70%, 2024-10 to 2025-10 32 at 69%, 2025-10 to 2026-10 46 at 61%. Coin groups: A 54 at 61%, B 86 at 69%. Random: 43% on 140. Raw: 140 at 66%.
   Conditions: risk percent with the sweep stop at most 0.647; 5m RSI at least 10.7 against the trade; the FVG 5m behind more than 0.459 percent tall.
46. **After London: London high or low reversal, sweep stop in ATRs at most 2.84, 5m EMA against the trade, the order block 4H behind more than 2.83 percent tall, 5m entry, stop past the sweep, 1.5R**
   172 trades, 66% won, +0.64R a trade. Years: 2022-10 to 2023-10 27 at 67%, 2023-10 to 2024-10 39 at 62%, 2024-10 to 2025-10 68 at 65%, 2025-10 to 2026-10 38 at 71%. Coin groups: A 69 at 62%, B 103 at 68%. Random: 41% on 172. Raw: 172 at 66%.
   Conditions: sweep stop in ATRs at most 2.84; 5m EMA against the trade; the order block 4H behind more than 2.83 percent tall.
47. **After NY PM: NY PM high or low reversal, sweep stop in ATRs at most 2.07, 5m RSI at least 10.1 against the trade, previous 4H level within 0.653 percent behind, 5m entry, stop past the sweep, 1.5R**
   233 trades, 66% won, +0.64R a trade. Years: 2022-10 to 2023-10 61 at 70%, 2023-10 to 2024-10 67 at 61%, 2024-10 to 2025-10 48 at 67%, 2025-10 to 2026-10 57 at 65%. Coin groups: A 119 at 68%, B 114 at 63%. Random: 46% on 233. Raw: 233 at 66%.
   Conditions: sweep stop in ATRs at most 2.07; 5m RSI at least 10.1 against the trade; previous 4H level within 0.653 percent behind.
48. **NY PM: NY AM high or low break, Wednesday, the order block 4H behind at most 2.03 percent tall, Asia session level more than 1.31 percent ahead, 5m entry, stop past the 15m swing, 1.5R**
   128 trades, 66% won, +0.57R a trade. Years: 2022-10 to 2023-10 38 at 63%, 2023-10 to 2024-10 40 at 70%, 2024-10 to 2025-10 25 at 64%, 2025-10 to 2026-10 25 at 64%. Coin groups: A 78 at 67%, B 50 at 64%. Random: 35% on 128. Raw: 128 at 66%.
   Conditions: Wednesday; the order block 4H behind at most 2.03 percent tall; Asia session level more than 1.31 percent ahead.
49. **NY PM: NY AM high or low break, Wednesday, trendAgainst no, order block 4H more than 1.97 percent ahead, 15m entry, stop past the 15m swing, 1.5R**
   186 trades, 66% won, +0.60R a trade. Years: 2022-10 to 2023-10 55 at 67%, 2023-10 to 2024-10 58 at 67%, 2024-10 to 2025-10 40 at 65%, 2025-10 to 2026-10 33 at 61%. Coin groups: A 115 at 63%, B 71 at 70%. Random: 40% on 186. Raw: 186 at 66%. Folded 1 near copies.
   Conditions: Wednesday; trendAgainst no; order block 4H more than 1.97 percent ahead.
50. **NY midday: NY AM high or low break, 4H RSI with the trade by more than 14.8, the order block 4H behind at most 1.33 percent tall, order block 4H more than 1.29 percent behind, 15m entry, stop past the zone, 1.5R**
   122 trades, 66% won, +0.57R a trade. Years: 2022-10 to 2023-10 42 at 62%, 2023-10 to 2024-10 23 at 70%, 2024-10 to 2025-10 20 at 75%, 2025-10 to 2026-10 37 at 62%. Coin groups: A 84 at 65%, B 38 at 66%. Random: 43% on 122. Raw: 122 at 66%.
   Conditions: 4H RSI with the trade by more than 14.8; the order block 4H behind at most 1.33 percent tall; order block 4H more than 1.29 percent behind.
51. **NY midday: NY AM high or low break, Friday, Weekly swing against the trade, New York AM session level within 0.223 percent ahead, 15m entry, stop past the zone, 1.5R**
   122 trades, 66% won, +0.57R a trade. Years: 2022-10 to 2023-10 31 at 65%, 2023-10 to 2024-10 24 at 67%, 2024-10 to 2025-10 30 at 67%, 2025-10 to 2026-10 37 at 65%. Coin groups: A 71 at 68%, B 51 at 63%. Random: 50% on 122. Raw: 122 at 66%.
   Conditions: Friday; Weekly swing against the trade; New York AM session level within 0.223 percent ahead.
52. **NY PM: NY AM high or low break, Wednesday, order block 4H more than 1.21 percent ahead, the FVG 5m behind at most 0.288 percent tall, 15m entry, stop past the 15m swing, 1.5R**
   151 trades, 66% won, +0.52R a trade. Years: 2022-10 to 2023-10 43 at 67%, 2023-10 to 2024-10 40 at 70%, 2024-10 to 2025-10 38 at 63%, 2025-10 to 2026-10 30 at 60%. Coin groups: A 103 at 62%, B 48 at 73%. Random: 40% on 151. Raw: 151 at 66%.
   Conditions: Wednesday; order block 4H more than 1.21 percent ahead; the FVG 5m behind at most 0.288 percent tall.
53. **After London: Asia high or low reversal, sweep stop in ATRs at most 1.88, 5m RSI at least 11.9 against the trade, rejected no, 5m entry, stop past the sweep, 1.5R**
   177 trades, 66% won, +0.64R a trade. Years: 2022-10 to 2023-10 28 at 68%, 2023-10 to 2024-10 49 at 61%, 2024-10 to 2025-10 54 at 69%, 2025-10 to 2026-10 46 at 65%. Coin groups: A 73 at 66%, B 104 at 65%. Random: 45% on 177. Raw: 177 at 66%.
   Conditions: sweep stop in ATRs at most 1.88; 5m RSI at least 11.9 against the trade; rejected no.
54. **After London: London high or low reversal, risk percent with the sweep stop at most 0.8, London session level more than 0.711 percent behind, at most 4 levels in the path to 1.5R, 5m entry, stop past the sweep, 1.5R**
   261 trades, 66% won, +0.64R a trade. Years: 2022-10 to 2023-10 45 at 62%, 2023-10 to 2024-10 79 at 67%, 2024-10 to 2025-10 79 at 65%, 2025-10 to 2026-10 58 at 67%. Coin groups: A 116 at 62%, B 145 at 68%. Random: 46% on 261. Raw: 261 at 66%.
   Conditions: risk percent with the sweep stop at most 0.8; London session level more than 0.711 percent behind; at most 4 levels in the path to 1.5R.
55. **NY PM: NY AM high or low break, Wednesday, the Weekly turned more than 8 candles ago, equal highs or lows 5m more than 3.1 percent behind, 5m entry, stop past the 15m swing, 1.5R**
   145 trades, 66% won, +0.57R a trade. Years: 2022-10 to 2023-10 36 at 64%, 2023-10 to 2024-10 39 at 72%, 2024-10 to 2025-10 43 at 63%, 2025-10 to 2026-10 27 at 63%. Coin groups: A 90 at 66%, B 55 at 65%. Random: 37% on 145. Raw: 145 at 66%.
   Conditions: Wednesday; the Weekly turned more than 8 candles ago; equal highs or lows 5m more than 3.1 percent behind.
56. **After London: London high or low reversal, sweep stop in ATRs at most 2.17, 5m RSI at least 7.67 against the trade, the FVG 4H behind at most 0.553 percent tall, 5m entry, stop past the sweep, 1.5R**
   171 trades, 65% won, +0.64R a trade. Years: 2022-10 to 2023-10 38 at 71%, 2023-10 to 2024-10 42 at 64%, 2024-10 to 2025-10 49 at 61%, 2025-10 to 2026-10 42 at 67%. Coin groups: A 95 at 65%, B 76 at 66%. Random: 40% on 171. Raw: 171 at 65%.
   Conditions: sweep stop in ATRs at most 2.17; 5m RSI at least 7.67 against the trade; the FVG 4H behind at most 0.553 percent tall.
57. **London: Asia high or low break, the order block 5m behind at most 0.0478 percent tall, 4H RSI with the trade by more than 3.31, the Weekly turned more than 6 candles ago, 15m entry, stop past the zone, 1.5R**
   142 trades, 65% won, +0.58R a trade. Years: 2022-10 to 2023-10 28 at 64%, 2023-10 to 2024-10 35 at 66%, 2024-10 to 2025-10 32 at 62%, 2025-10 to 2026-10 47 at 68%. Coin groups: A 72 at 64%, B 70 at 67%. Random: 41% on 142. Raw: 143 at 65%.
   Conditions: the order block 5m behind at most 0.0478 percent tall; 4H RSI with the trade by more than 3.31; the Weekly turned more than 6 candles ago.
58. **After NY PM: NY PM high or low reversal, Sunday, position in the previous day's range toward the trade more than 1.13, 1H RSI not more than 4.27 with the trade, 15m entry, stop past the sweep, 1.5R**
   133 trades, 65% won, +0.64R a trade. Years: 2022-10 to 2023-10 29 at 62%, 2023-10 to 2024-10 35 at 69%, 2024-10 to 2025-10 31 at 65%, 2025-10 to 2026-10 38 at 66%. Coin groups: A 69 at 64%, B 64 at 67%. Random: 50% on 133. Raw: 133 at 65%.
   Conditions: Sunday; position in the previous day's range toward the trade more than 1.13; 1H RSI not more than 4.27 with the trade.
59. **After NY PM: NY AM high or low break, 4H relative volume more than 1.87, S/R channel 1H within 1.95 percent ahead, FVG 5m more than 0.299 percent behind, 5m entry, stop past the 15m swing, 1.5R**
   130 trades, 65% won, +0.49R a trade. Years: 2022-10 to 2023-10 33 at 61%, 2023-10 to 2024-10 28 at 64%, 2024-10 to 2025-10 30 at 73%, 2025-10 to 2026-10 39 at 64%. Coin groups: A 74 at 66%, B 56 at 64%. Random: 38% on 130. Raw: 131 at 65%.
   Conditions: 4H relative volume more than 1.87; S/R channel 1H within 1.95 percent ahead; FVG 5m more than 0.299 percent behind.
60. **NY PM: NY AM high or low break, Wednesday, the order block 4H behind at most 2.03 percent tall, 4H ATR percent more than 1.6, 5m entry, stop past the 15m swing, 1.5R**
   153 trades, 65% won, +0.60R a trade. Years: 2022-10 to 2023-10 50 at 62%, 2023-10 to 2024-10 44 at 68%, 2024-10 to 2025-10 32 at 69%, 2025-10 to 2026-10 27 at 63%. Coin groups: A 87 at 66%, B 66 at 65%. Random: 42% on 153. Raw: 153 at 65%.
   Conditions: Wednesday; the order block 4H behind at most 2.03 percent tall; 4H ATR percent more than 1.6.
61. **After NY PM: NY AM high or low reversal, Monday, refNothing yes, previous day level within 3.1 percent behind, 15m entry, stop past the sweep, 1.5R**
   153 trades, 65% won, +0.62R a trade. Years: 2022-10 to 2023-10 40 at 68%, 2023-10 to 2024-10 33 at 61%, 2024-10 to 2025-10 44 at 61%, 2025-10 to 2026-10 36 at 72%. Coin groups: A 86 at 69%, B 67 at 61%. Random: 44% on 153. Raw: 153 at 65%.
   Conditions: Monday; refNothing yes; previous day level within 3.1 percent behind.
62. **After NY PM: NY AM high or low reversal, Monday, New York PM session level within 1.02 percent ahead, previous day level more than 1.91 percent ahead, 15m entry, stop past the zone, 1.5R**
   124 trades, 65% won, +0.54R a trade. Years: 2022-10 to 2023-10 16 at 62%, 2023-10 to 2024-10 43 at 67%, 2024-10 to 2025-10 27 at 70%, 2025-10 to 2026-10 38 at 61%. Coin groups: A 62 at 73%, B 62 at 58%. Random: 38% on 124. Raw: 124 at 65%.
   Conditions: Monday; New York PM session level within 1.02 percent ahead; previous day level more than 1.91 percent ahead.
63. **After NY PM: NY AM high or low reversal, Sunday, 4H relative volume at most 0.409, New York AM session level more than 0.272 percent behind, 15m entry, stop past the 15m swing, 1.5R**
   121 trades, 65% won, +0.58R a trade. Years: 2022-10 to 2023-10 40 at 65%, 2023-10 to 2024-10 24 at 67%, 2024-10 to 2025-10 30 at 63%, 2025-10 to 2026-10 27 at 67%. Coin groups: A 66 at 67%, B 55 at 64%. Random: 49% on 121. Raw: 121 at 65%.
   Conditions: Sunday; 4H relative volume at most 0.409; New York AM session level more than 0.272 percent behind.
64. **After NY PM: NY AM high or low reversal, the take more than 80 minutes after the window opened, the 4H turned within the last 4 candles, 4H RSI not more than 7.31 against the trade, 15m entry, stop past the 15m swing, 1.5R**
   141 trades, 65% won, +0.51R a trade. Years: 2022-10 to 2023-10 29 at 62%, 2023-10 to 2024-10 40 at 73%, 2024-10 to 2025-10 24 at 67%, 2025-10 to 2026-10 48 at 60%. Coin groups: A 91 at 64%, B 50 at 68%. Random: 45% on 141. Raw: 141 at 65%.
   Conditions: the take more than 80 minutes after the window opened; the 4H turned within the last 4 candles; 4H RSI not more than 7.31 against the trade.
65. **NY PM: London high or low reversal, position in today's range toward the trade at most 0.085, sweep stop in ATRs at most 1.69, more than 60 minutes into the window, 5m entry, stop past the sweep, 1.5R**
   138 trades, 65% won, +0.63R a trade. Years: 2022-10 to 2023-10 16 at 75%, 2023-10 to 2024-10 28 at 61%, 2024-10 to 2025-10 44 at 64%, 2025-10 to 2026-10 50 at 66%. Coin groups: A 67 at 67%, B 71 at 63%. Random: 36% on 138. Raw: 138 at 65%.
   Conditions: position in today's range toward the trade at most 0.085; sweep stop in ATRs at most 1.69; more than 60 minutes into the window.
66. **After London: Asia high or low reversal, 15m RSI at least 22.1 against the trade, sweep stop in ATRs at most 2.56, 5m RSI at least 7.09 against the trade, 5m entry, stop past the zone, 1.5R**
   181 trades, 65% won, +0.59R a trade. Years: 2022-10 to 2023-10 29 at 66%, 2023-10 to 2024-10 30 at 67%, 2024-10 to 2025-10 64 at 61%, 2025-10 to 2026-10 58 at 69%. Coin groups: A 105 at 70%, B 76 at 59%. Random: 44% on 181. Raw: 181 at 65%.
   Conditions: 15m RSI at least 22.1 against the trade; sweep stop in ATRs at most 2.56; 5m RSI at least 7.09 against the trade.
67. **After NY PM: NY AM high or low reversal, Monday, position in the previous day's range toward the trade at most 0.156, London session level more than 1.2 percent ahead, 15m entry, stop past the zone, 1.5R**
   178 trades, 65% won, +0.53R a trade. Years: 2022-10 to 2023-10 27 at 63%, 2023-10 to 2024-10 59 at 61%, 2024-10 to 2025-10 58 at 67%, 2025-10 to 2026-10 34 at 71%. Coin groups: A 107 at 64%, B 71 at 68%. Random: 43% on 178. Raw: 178 at 65%.
   Conditions: Monday; position in the previous day's range toward the trade at most 0.156; London session level more than 1.2 percent ahead.
68. **After NY PM: NY PM high or low reversal, the nearest level ahead more than 0.899R away, FVG 4H within 0.755 percent behind, FVG 4H within 2.55 percent ahead, 5m entry, stop past the sweep, 1.5R**
   155 trades, 65% won, +0.63R a trade. Years: 2022-10 to 2023-10 39 at 62%, 2023-10 to 2024-10 31 at 61%, 2024-10 to 2025-10 31 at 74%, 2025-10 to 2026-10 54 at 65%. Coin groups: A 108 at 69%, B 47 at 55%. Random: 45% on 155. Raw: 155 at 65%.
   Conditions: the nearest level ahead more than 0.899R away; FVG 4H within 0.755 percent behind; FVG 4H within 2.55 percent ahead.
69. **After NY PM: NY PM high or low reversal, sweep stop in ATRs at most 3.05, 5m RSI at least 10.1 against the trade, position in today's range toward the trade more than 0.425, 5m entry, stop past the sweep, 1.5R**
   132 trades, 65% won, +0.63R a trade. Years: 2022-10 to 2023-10 35 at 69%, 2023-10 to 2024-10 30 at 63%, 2024-10 to 2025-10 28 at 64%, 2025-10 to 2026-10 39 at 64%. Coin groups: A 72 at 72%, B 60 at 57%. Random: 36% on 132. Raw: 132 at 65%.
   Conditions: sweep stop in ATRs at most 3.05; 5m RSI at least 10.1 against the trade; position in today's range toward the trade more than 0.425.
70. **After London: London high or low reversal, sweep stop in ATRs at most 2.17, 5m RSI at least 7.67 against the trade, order block 4H within 2.46 percent behind, 5m entry, stop past the sweep, 1.5R**
   261 trades, 65% won, +0.63R a trade. Years: 2022-10 to 2023-10 57 at 72%, 2023-10 to 2024-10 65 at 68%, 2024-10 to 2025-10 72 at 61%, 2025-10 to 2026-10 67 at 61%. Coin groups: A 141 at 67%, B 120 at 63%. Random: 43% on 261. Raw: 261 at 65%.
   Conditions: sweep stop in ATRs at most 2.17; 5m RSI at least 7.67 against the trade; order block 4H within 2.46 percent behind.
71. **After NY PM: NY AM high or low break, 4H relative volume more than 1.87, Asia session level within 2.47 percent behind, 1H relative volume more than 0.41, 5m entry, stop past the 15m swing, 1.5R**
   126 trades, 65% won, +0.49R a trade. Years: 2022-10 to 2023-10 38 at 66%, 2023-10 to 2024-10 26 at 65%, 2024-10 to 2025-10 25 at 68%, 2025-10 to 2026-10 37 at 62%. Coin groups: A 79 at 67%, B 47 at 62%. Random: 44% on 126. Raw: 130 at 64%.
   Conditions: 4H relative volume more than 1.87; Asia session level within 2.47 percent behind; 1H relative volume more than 0.41.
72. **After NY PM: NY PM high or low reversal, Sunday, position in the previous day's range toward the trade more than 1.13, FVG 5m within 0.344 percent behind, 15m entry, stop past the sweep, 1.5R**
   126 trades, 65% won, +0.64R a trade. Years: 2022-10 to 2023-10 18 at 61%, 2023-10 to 2024-10 36 at 67%, 2024-10 to 2025-10 28 at 61%, 2025-10 to 2026-10 44 at 68%. Coin groups: A 81 at 62%, B 45 at 71%. Random: 43% on 126. Raw: 126 at 65%.
   Conditions: Sunday; position in the previous day's range toward the trade more than 1.13; FVG 5m within 0.344 percent behind.
73. **NY midday: NY AM high or low break, Thursday, S/R channel 4H more than 5.67 percent behind, the 15m turned within the last 6 candles, 15m entry, stop past the pullback, 1.5R**
   146 trades, 65% won, +0.63R a trade. Years: 2022-10 to 2023-10 26 at 73%, 2023-10 to 2024-10 33 at 70%, 2024-10 to 2025-10 59 at 61%, 2025-10 to 2026-10 28 at 61%. Coin groups: A 70 at 64%, B 76 at 66%. Random: 44% on 146. Raw: 146 at 65%.
   Conditions: Thursday; S/R channel 4H more than 5.67 percent behind; the 15m turned within the last 6 candles.
74. **NY AM: Asia high or low break, previous 4H level more than 0.854 percent ahead, equal highs or lows 5m more than 12.3 percent ahead, the 4H turned within the last 14 candles, 15m entry, stop past the 15m swing, 1.5R**
   123 trades, 65% won, +0.49R a trade. Years: 2022-10 to 2023-10 31 at 61%, 2023-10 to 2024-10 40 at 62%, 2024-10 to 2025-10 17 at 65%, 2025-10 to 2026-10 35 at 71%. Coin groups: A 79 at 68%, B 44 at 59%. Random: 43% on 123. Raw: 124 at 65%.
   Conditions: previous 4H level more than 0.854 percent ahead; equal highs or lows 5m more than 12.3 percent ahead; the 4H turned within the last 14 candles.
75. **NY midday: NY AM high or low break, Liquidity Swings 1H more than 8.29 percent behind, 1H ATR percent at most 1.1, equal highs or lows 5m within 36.7 percent behind, 5m entry, stop past the zone, 1.5R**
   120 trades, 65% won, +0.58R a trade. Years: 2022-10 to 2023-10 30 at 63%, 2023-10 to 2024-10 26 at 62%, 2024-10 to 2025-10 26 at 73%, 2025-10 to 2026-10 38 at 63%. Coin groups: A 65 at 66%, B 55 at 64%. Random: 41% on 120. Raw: 120 at 65%.
   Conditions: Liquidity Swings 1H more than 8.29 percent behind; 1H ATR percent at most 1.1; equal highs or lows 5m within 36.7 percent behind.
76. **NY midday: NY AM high or low break, Thursday, previous week level more than 14.6 percent behind, previous day level within 4 percent ahead, 15m entry, stop past the pullback, 1.5R**
   171 trades, 65% won, +0.62R a trade. Years: 2022-10 to 2023-10 41 at 73%, 2023-10 to 2024-10 35 at 60%, 2024-10 to 2025-10 54 at 63%, 2025-10 to 2026-10 41 at 63%. Coin groups: A 96 at 65%, B 75 at 65%. Random: 42% on 171. Raw: 171 at 65%.
   Conditions: Thursday; previous week level more than 14.6 percent behind; previous day level within 4 percent ahead.
77. **NY AM: London high or low reversal, position in today's range toward the trade more than 0.405, Wednesday, previous week level more than 5.27 percent behind, 5m entry, stop past the sweep, 1.5R**
   151 trades, 65% won, +0.60R a trade. Years: 2022-10 to 2023-10 40 at 62%, 2023-10 to 2024-10 39 at 72%, 2024-10 to 2025-10 37 at 65%, 2025-10 to 2026-10 35 at 60%. Coin groups: A 100 at 61%, B 51 at 73%. Random: 45% on 151. Raw: 151 at 65%.
   Conditions: position in today's range toward the trade more than 0.405; Wednesday; previous week level more than 5.27 percent behind.
78. **NY AM: London high or low break, Monday, equal highs or lows 15m within 10.6 percent ahead, FVG 5m within 0.755 percent behind, 15m entry, stop past the pullback, 1.5R**
   131 trades, 65% won, +0.60R a trade. Years: 2022-10 to 2023-10 26 at 62%, 2023-10 to 2024-10 33 at 67%, 2024-10 to 2025-10 29 at 62%, 2025-10 to 2026-10 43 at 67%. Coin groups: A 83 at 64%, B 48 at 67%. Random: 39% on 131. Raw: 131 at 65%.
   Conditions: Monday; equal highs or lows 15m within 10.6 percent ahead; FVG 5m within 0.755 percent behind.
79. **After NY PM: NY PM high or low reversal, the nearest level ahead more than 0.381R away, 5m RSI at least 10.1 against the trade, New York AM session level within 1.72 percent behind, 5m entry, stop past the sweep, 1.5R**
   205 trades, 65% won, +0.62R a trade. Years: 2022-10 to 2023-10 52 at 67%, 2023-10 to 2024-10 60 at 62%, 2024-10 to 2025-10 40 at 62%, 2025-10 to 2026-10 53 at 68%. Coin groups: A 115 at 63%, B 90 at 67%. Random: 39% on 205. Raw: 205 at 65%.
   Conditions: the nearest level ahead more than 0.381R away; 5m RSI at least 10.1 against the trade; New York AM session level within 1.72 percent behind.
80. **After London: London high or low reversal, sweep stop in ATRs at most 1.8, 5m RSI at least 7.67 against the trade, equal highs or lows 5m more than 19.4 percent behind, 5m entry, stop past the sweep, 1.5R**
   165 trades, 65% won, +0.62R a trade. Years: 2022-10 to 2023-10 31 at 65%, 2023-10 to 2024-10 41 at 68%, 2024-10 to 2025-10 50 at 64%, 2025-10 to 2026-10 43 at 63%. Coin groups: A 74 at 72%, B 91 at 59%. Random: 42% on 165. Raw: 165 at 65%.
   Conditions: sweep stop in ATRs at most 1.8; 5m RSI at least 7.67 against the trade; equal highs or lows 5m more than 19.4 percent behind.
81. **London: Asia high or low reversal, 1H RSI with the trade by more than 4.67, 1H relative volume more than 0.374, position in the swing leg at most 0.859, 15m entry, stop past the sweep, 1.5R**
   128 trades, 65% won, +0.62R a trade. Years: 2022-10 to 2023-10 39 at 64%, 2023-10 to 2024-10 42 at 64%, 2024-10 to 2025-10 21 at 67%, 2025-10 to 2026-10 26 at 65%. Coin groups: A 79 at 59%, B 49 at 73%. Random: 43% on 128. Raw: 128 at 65%.
   Conditions: 1H RSI with the trade by more than 4.67; 1H relative volume more than 0.374; position in the swing leg at most 0.859.
82. **NY AM: London high or low break, clearPath yes, order block 5m more than 2.07 percent ahead, 15m RSI not more than 15.5 with the trade, 15m entry, stop past the pullback, 1.5R**
   128 trades, 65% won, +0.62R a trade. Years: 2022-10 to 2023-10 17 at 71%, 2023-10 to 2024-10 38 at 68%, 2024-10 to 2025-10 39 at 62%, 2025-10 to 2026-10 34 at 62%. Coin groups: A 27 at 74%, B 101 at 62%. Random: 48% on 128. Raw: 128 at 65%.
   Conditions: clearPath yes; order block 5m more than 2.07 percent ahead; 15m RSI not more than 15.5 with the trade.
83. **NY PM: NY AM high or low reversal, 5m EMA against the trade, the FVG 5m ahead more than 0.542 percent tall, the 1H turned more than 0 candles ago, 5m entry, stop past the sweep, 1.5R**
   125 trades, 65% won, +0.61R a trade. Years: 2022-10 to 2023-10 31 at 65%, 2023-10 to 2024-10 21 at 62%, 2024-10 to 2025-10 33 at 64%, 2025-10 to 2026-10 40 at 68%. Coin groups: A 49 at 61%, B 76 at 67%. Random: 34% on 125. Raw: 125 at 65%.
   Conditions: 5m EMA against the trade; the FVG 5m ahead more than 0.542 percent tall; the 1H turned more than 0 candles ago.
84. **After London: London high or low reversal, 15m RSI at least 19.7 against the trade, sweep stop in ATRs at most 2.8, order block 1H more than 3.19 percent behind, 5m entry, stop past the zone, 1.5R**
   142 trades, 65% won, +0.60R a trade. Years: 2022-10 to 2023-10 19 at 63%, 2023-10 to 2024-10 28 at 68%, 2024-10 to 2025-10 55 at 64%, 2025-10 to 2026-10 40 at 65%. Coin groups: A 83 at 64%, B 59 at 66%. Random: 40% on 142. Raw: 142 at 65%.
   Conditions: 15m RSI at least 19.7 against the trade; sweep stop in ATRs at most 2.8; order block 1H more than 3.19 percent behind.
85. **NY PM: NY AM high or low break, 15m swing against the trade, inside an S/R channel 15m: yes, equal highs or lows 15m more than 1.59 percent ahead, 15m entry, stop past the zone, 1.5R**
   122 trades, 65% won, +0.61R a trade. Years: 2022-10 to 2023-10 30 at 60%, 2023-10 to 2024-10 28 at 61%, 2024-10 to 2025-10 36 at 64%, 2025-10 to 2026-10 28 at 75%. Coin groups: A 61 at 64%, B 61 at 66%. Random: 39% on 122. Raw: 123 at 65%.
   Conditions: 15m swing against the trade; inside an S/R channel 15m: yes; equal highs or lows 15m more than 1.59 percent ahead.
86. **NY midday: NY AM high or low break, Thursday, New York AM session level more than 0.454 percent ahead, previous day level more than 1.98 percent behind, 15m entry, stop past the 15m swing, 1.5R**
   122 trades, 65% won, +0.55R a trade. Years: 2022-10 to 2023-10 34 at 71%, 2023-10 to 2024-10 24 at 62%, 2024-10 to 2025-10 39 at 64%, 2025-10 to 2026-10 25 at 60%. Coin groups: A 68 at 72%, B 54 at 56%. Random: 47% on 122. Raw: 122 at 65%.
   Conditions: Thursday; New York AM session level more than 0.454 percent ahead; previous day level more than 1.98 percent behind.
87. **NY PM: NY AM high or low break, Wednesday, Weekly EMA with the trade, equal highs or lows 5m more than 3.1 percent behind, 5m entry, stop past the 15m swing, 1.5R**
   139 trades, 65% won, +0.53R a trade. Years: 2022-10 to 2023-10 37 at 65%, 2023-10 to 2024-10 38 at 71%, 2024-10 to 2025-10 34 at 62%, 2025-10 to 2026-10 30 at 60%. Coin groups: A 84 at 64%, B 55 at 65%. Random: 48% on 139. Raw: 139 at 65%.
   Conditions: Wednesday; Weekly EMA with the trade; equal highs or lows 5m more than 3.1 percent behind.
88. **After London: London high or low reversal, sweep stop in ATRs at most 2.84, 5m EMA against the trade, 15m RSI at least 11.5 against the trade, 5m entry, stop past the sweep, 1.5R**
   312 trades, 65% won, +0.62R a trade. Years: 2022-10 to 2023-10 66 at 64%, 2023-10 to 2024-10 68 at 71%, 2024-10 to 2025-10 85 at 65%, 2025-10 to 2026-10 93 at 61%. Coin groups: A 127 at 60%, B 185 at 68%. Random: 41% on 312. Raw: 312 at 65%. Folded 1 near copies.
   Conditions: sweep stop in ATRs at most 2.84; 5m EMA against the trade; 15m RSI at least 11.5 against the trade.
89. **After NY PM: NY PM high or low reversal, Sunday, 4H RSI with the trade by more than 13.2, S/R channel 15m distance ahead present, 5m entry, stop past the 15m swing, 1.5R**
   136 trades, 65% won, +0.60R a trade. Years: 2022-10 to 2023-10 43 at 60%, 2023-10 to 2024-10 28 at 75%, 2024-10 to 2025-10 29 at 66%, 2025-10 to 2026-10 36 at 61%. Coin groups: A 82 at 66%, B 54 at 63%. Random: 43% on 136. Raw: 136 at 65%.
   Conditions: Sunday; 4H RSI with the trade by more than 13.2; S/R channel 15m distance ahead present.
90. **After London: London high or low reversal, position in the swing leg at most 0.00456, 15m RSI with the trade by more than 8.53, order block 4H within 9.11 percent behind, 15m entry, stop past the sweep, 1.5R**
   136 trades, 65% won, +0.61R a trade. Years: 2022-10 to 2023-10 42 at 67%, 2023-10 to 2024-10 28 at 61%, 2024-10 to 2025-10 27 at 67%, 2025-10 to 2026-10 39 at 64%. Coin groups: A 83 at 63%, B 53 at 68%. Random: 36% on 136. Raw: 136 at 65%.
   Conditions: position in the swing leg at most 0.00456; 15m RSI with the trade by more than 8.53; order block 4H within 9.11 percent behind.
91. **NY PM: NY AM high or low reversal, more than 125 minutes into the window, Liquidity Swings 1H more than 0.765 percent behind, New York AM level ahead taken: no, 5m entry, stop past the sweep, 1.5R**
   133 trades, 65% won, +0.61R a trade. Years: 2022-10 to 2023-10 37 at 62%, 2023-10 to 2024-10 25 at 64%, 2024-10 to 2025-10 31 at 68%, 2025-10 to 2026-10 40 at 65%. Coin groups: A 87 at 64%, B 46 at 65%. Random: 39% on 133. Raw: 133 at 65%. Folded 1 near copies.
   Conditions: more than 125 minutes into the window; Liquidity Swings 1H more than 0.765 percent behind; New York AM level ahead taken: no.
92. **After London: London high or low reversal, sweep stop in ATRs at most 2.17, London session level more than 0.711 percent behind, Daily swing with the trade, 5m entry, stop past the sweep, 1.5R**
   133 trades, 65% won, +0.62R a trade. Years: 2022-10 to 2023-10 18 at 61%, 2023-10 to 2024-10 37 at 68%, 2024-10 to 2025-10 51 at 61%, 2025-10 to 2026-10 27 at 70%. Coin groups: A 51 at 59%, B 82 at 68%. Random: 42% on 133. Raw: 133 at 65%.
   Conditions: sweep stop in ATRs at most 2.17; London session level more than 0.711 percent behind; Daily swing with the trade.
93. **After London: Asia high or low reversal, risk percent with the sweep stop at most 0.476, London session level more than 0.462 percent behind, position in today's range toward the trade at most 0.129, 5m entry, stop past the sweep, 1.5R**
   178 trades, 65% won, +0.62R a trade. Years: 2022-10 to 2023-10 34 at 62%, 2023-10 to 2024-10 52 at 73%, 2024-10 to 2025-10 47 at 62%, 2025-10 to 2026-10 45 at 60%. Coin groups: A 90 at 63%, B 88 at 66%. Random: 44% on 178. Raw: 178 at 65%.
   Conditions: risk percent with the sweep stop at most 0.476; London session level more than 0.462 percent behind; position in today's range toward the trade at most 0.129.
94. **After NY PM: NY AM high or low reversal, Monday, position in the previous day's range toward the trade at most -0.157, the FVG 1H ahead at most 0.614 percent tall, 5m entry, stop past the zone, 1.5R**
   161 trades, 65% won, +0.55R a trade. Years: 2022-10 to 2023-10 37 at 65%, 2023-10 to 2024-10 48 at 60%, 2024-10 to 2025-10 45 at 64%, 2025-10 to 2026-10 31 at 71%. Coin groups: A 103 at 67%, B 58 at 60%. Random: 38% on 161. Raw: 161 at 65%.
   Conditions: Monday; position in the previous day's range toward the trade at most -0.157; the FVG 1H ahead at most 0.614 percent tall.
95. **London: Asia high or low break, Liquidity Swings 1H within 2.04 percent ahead, equal highs or lows 15m more than 19.5 percent behind, Asia session level within 0.715 percent ahead, 15m entry, stop past the zone, 1.5R**
   127 trades, 65% won, +0.54R a trade. Years: 2022-10 to 2023-10 37 at 68%, 2023-10 to 2024-10 28 at 61%, 2024-10 to 2025-10 30 at 67%, 2025-10 to 2026-10 32 at 62%. Coin groups: A 90 at 64%, B 37 at 65%. Random: 50% on 127. Raw: 128 at 64%.
   Conditions: Liquidity Swings 1H within 2.04 percent ahead; equal highs or lows 15m more than 19.5 percent behind; Asia session level within 0.715 percent ahead.
96. **London: Asia high or low break, 15m relative volume more than 3.88, volLeg yes, the FVG 5m behind at most 0.312 percent tall, 5m entry, stop past the 15m swing, 1.5R**
   127 trades, 65% won, +0.56R a trade. Years: 2022-10 to 2023-10 31 at 61%, 2023-10 to 2024-10 30 at 63%, 2024-10 to 2025-10 32 at 69%, 2025-10 to 2026-10 34 at 65%. Coin groups: A 87 at 63%, B 40 at 68%. Random: 43% on 127. Raw: 127 at 65%.
   Conditions: 15m relative volume more than 3.88; volLeg yes; the FVG 5m behind at most 0.312 percent tall.
97. **After NY PM: NY PM high or low break, 4H relative volume more than 1.48, what the killzone before did a continuation, 1H RSI with the trade by more than 1.63, 15m entry, stop past the 15m swing, 1.5R**
   141 trades, 65% won, +0.49R a trade. Years: 2022-10 to 2023-10 45 at 60%, 2023-10 to 2024-10 26 at 73%, 2024-10 to 2025-10 44 at 61%, 2025-10 to 2026-10 26 at 69%. Coin groups: A 93 at 61%, B 48 at 71%. Random: 41% on 140. Raw: 143 at 64%.
   Conditions: 4H relative volume more than 1.48; what the killzone before did a continuation; 1H RSI with the trade by more than 1.63.
98. **After London: London high or low reversal, sweep stop in ATRs at most 2.51, London session level more than 0.711 percent behind, equal highs or lows 1H within 26.2 percent ahead, 5m entry, stop past the sweep, 1.5R**
   141 trades, 65% won, +0.61R a trade. Years: 2022-10 to 2023-10 18 at 67%, 2023-10 to 2024-10 45 at 64%, 2024-10 to 2025-10 47 at 66%, 2025-10 to 2026-10 31 at 61%. Coin groups: A 65 at 65%, B 76 at 64%. Random: 37% on 141. Raw: 141 at 65%.
   Conditions: sweep stop in ATRs at most 2.51; London session level more than 0.711 percent behind; equal highs or lows 1H within 26.2 percent ahead.
99. **After NY PM: NY AM high or low reversal, Monday, position in the previous day's range toward the trade at most 0.0833, London session level within 1.5 percent behind, 5m entry, stop past the zone, 1.5R**
   172 trades, 65% won, +0.54R a trade. Years: 2022-10 to 2023-10 45 at 60%, 2023-10 to 2024-10 48 at 65%, 2024-10 to 2025-10 38 at 74%, 2025-10 to 2026-10 41 at 61%. Coin groups: A 101 at 63%, B 71 at 66%. Random: 48% on 172. Raw: 172 at 65%.
   Conditions: Monday; position in the previous day's range toward the trade at most 0.0833; London session level within 1.5 percent behind.
100. **After London: London high or low reversal, position in today's range toward the trade more than 0.777, the order block 4H behind at most 1.1 percent tall, 5m ATR percent at most 0.156, 15m entry, stop past the 15m swing, 1.5R**
   124 trades, 65% won, +0.43R a trade. Years: 2022-10 to 2023-10 50 at 60%, 2023-10 to 2024-10 23 at 65%, 2024-10 to 2025-10 22 at 68%, 2025-10 to 2026-10 29 at 69%. Coin groups: A 93 at 63%, B 31 at 68%. Random: 43% on 124. Raw: 125 at 64%.
   Conditions: position in today's range toward the trade more than 0.777; the order block 4H behind at most 1.1 percent tall; 5m ATR percent at most 0.156.
101. **NY AM: Asia high or low break, the FVG 1H ahead more than 0.823 percent tall, the order block 5m behind at most 0.106 percent tall, position in the previous day's range toward the trade at most 1.18, 5m entry, stop past the zone, 1.5R**
   121 trades, 64% won, +0.58R a trade. Years: 2022-10 to 2023-10 37 at 62%, 2023-10 to 2024-10 35 at 69%, 2024-10 to 2025-10 23 at 61%, 2025-10 to 2026-10 26 at 65%. Coin groups: A 64 at 64%, B 57 at 65%. Random: 37% on 121. Raw: 122 at 65%.
   Conditions: the FVG 1H ahead more than 0.823 percent tall; the order block 5m behind at most 0.106 percent tall; position in the previous day's range toward the trade at most 1.18.
102. **London: Asia high or low reversal, position in the previous day's range toward the trade more than 1.28, position in today's range toward the trade at most 0.193, S/R channel 1H more than 1.06 percent ahead, 5m entry, stop past the zone, 1.5R**
   121 trades, 64% won, +0.54R a trade. Years: 2022-10 to 2023-10 24 at 67%, 2023-10 to 2024-10 32 at 69%, 2024-10 to 2025-10 42 at 62%, 2025-10 to 2026-10 23 at 61%. Coin groups: A 75 at 63%, B 46 at 67%. Random: 50% on 121. Raw: 121 at 64%.
   Conditions: position in the previous day's range toward the trade more than 1.28; position in today's range toward the trade at most 0.193; S/R channel 1H more than 1.06 percent ahead.
103. **NY midday: London high or low break, Friday, equal highs or lows 5m within 7.16 percent behind, the Daily turned within the last 7 candles, 15m entry, stop past the pullback, 1.5R**
   121 trades, 64% won, +0.58R a trade. Years: 2022-10 to 2023-10 29 at 62%, 2023-10 to 2024-10 32 at 62%, 2024-10 to 2025-10 32 at 72%, 2025-10 to 2026-10 28 at 61%. Coin groups: A 75 at 65%, B 46 at 63%. Random: 43% on 121. Raw: 121 at 64%.
   Conditions: Friday; equal highs or lows 5m within 7.16 percent behind; the Daily turned within the last 7 candles.
104. **After NY PM: NY PM high or low break, the order block 5m ahead at most 0.0365 percent tall, the reference range percent more than 0.65, 1H internal against the trade, 15m entry, stop past the zone, 1.5R**
   121 trades, 64% won, +0.50R a trade. Years: 2022-10 to 2023-10 38 at 61%, 2023-10 to 2024-10 29 at 72%, 2024-10 to 2025-10 28 at 64%, 2025-10 to 2026-10 26 at 62%. Coin groups: A 57 at 65%, B 64 at 64%. Random: 44% on 121. Raw: 121 at 64%.
   Conditions: the order block 5m ahead at most 0.0365 percent tall; the reference range percent more than 0.65; 1H internal against the trade.
105. **After NY PM: NY AM high or low reversal, order block 4H within 1.29 percent ahead, FVG 1H more than 1.58 percent ahead, previous week level more than 3.56 percent ahead, 15m entry, stop past the 15m swing, 1.5R**
   121 trades, 64% won, +0.51R a trade. Years: 2022-10 to 2023-10 30 at 67%, 2023-10 to 2024-10 28 at 68%, 2024-10 to 2025-10 24 at 62%, 2025-10 to 2026-10 39 at 62%. Coin groups: A 70 at 63%, B 51 at 67%. Random: 37% on 120. Raw: 125 at 64%.
   Conditions: order block 4H within 1.29 percent ahead; FVG 1H more than 1.58 percent ahead; previous week level more than 3.56 percent ahead.
106. **After London: Asia high or low reversal, sweep stop in ATRs at most 1.88, 5m RSI at least 8.95 against the trade, S/R channel 1H within 0.873 percent ahead, 5m entry, stop past the sweep, 1.5R**
   135 trades, 64% won, +0.61R a trade. Years: 2022-10 to 2023-10 33 at 70%, 2023-10 to 2024-10 27 at 63%, 2024-10 to 2025-10 35 at 63%, 2025-10 to 2026-10 40 at 62%. Coin groups: A 80 at 70%, B 55 at 56%. Random: 44% on 135. Raw: 135 at 64%.
   Conditions: sweep stop in ATRs at most 1.88; 5m RSI at least 8.95 against the trade; S/R channel 1H within 0.873 percent ahead.
107. **NY midday: NY AM high or low break, Friday, Weekly swing against the trade, the order block 4H behind at most 2.14 percent tall, 15m entry, stop past the zone, 1.5R**
   149 trades, 64% won, +0.55R a trade. Years: 2022-10 to 2023-10 30 at 63%, 2023-10 to 2024-10 41 at 71%, 2024-10 to 2025-10 36 at 61%, 2025-10 to 2026-10 42 at 62%. Coin groups: A 96 at 65%, B 53 at 64%. Random: 43% on 149. Raw: 149 at 64%.
   Conditions: Friday; Weekly swing against the trade; the order block 4H behind at most 2.14 percent tall.
108. **After NY PM: NY AM high or low reversal, Monday, 4H RSI at least 8.81 against the trade, the FVG 5m ahead at most 0.303 percent tall, 5m entry, stop past the 15m swing, 1.5R**
   160 trades, 64% won, +0.55R a trade. Years: 2022-10 to 2023-10 33 at 61%, 2023-10 to 2024-10 61 at 61%, 2024-10 to 2025-10 39 at 67%, 2025-10 to 2026-10 27 at 74%. Coin groups: A 104 at 62%, B 56 at 68%. Random: 35% on 156. Raw: 160 at 64%.
   Conditions: Monday; 4H RSI at least 8.81 against the trade; the FVG 5m ahead at most 0.303 percent tall.
109. **NY AM: London high or low break, order block 1H more than 10.9 percent ahead, the FVG 5m ahead more than 0.475 percent tall, FVG 5m more than 0.673 percent behind, 5m entry, stop past the pullback, 1.5R**
   129 trades, 64% won, +0.61R a trade. Years: 2022-10 to 2023-10 15 at 60%, 2023-10 to 2024-10 39 at 64%, 2024-10 to 2025-10 49 at 65%, 2025-10 to 2026-10 26 at 65%. Coin groups: A 51 at 69%, B 78 at 62%. Random: 36% on 129. Raw: 129 at 64%.
   Conditions: order block 1H more than 10.9 percent ahead; the FVG 5m ahead more than 0.475 percent tall; FVG 5m more than 0.673 percent behind.
110. **After NY PM: NY AM high or low break, the nearest level ahead at most 0.509R away, the take at most 40 minutes after the window opened, 4H RSI not more than 3.31 against the trade, 5m entry, stop past the 15m swing, 1.5R**
   129 trades, 64% won, +0.45R a trade. Years: 2022-10 to 2023-10 27 at 63%, 2023-10 to 2024-10 28 at 68%, 2024-10 to 2025-10 35 at 66%, 2025-10 to 2026-10 39 at 62%. Coin groups: A 93 at 66%, B 36 at 61%. Random: 43% on 129. Raw: 129 at 64%.
   Conditions: the nearest level ahead at most 0.509R away; the take at most 40 minutes after the window opened; 4H RSI not more than 3.31 against the trade.
111. **NY midday: NY AM high or low break, Thursday, S/R channel 4H more than 5.67 percent behind, no Liquidity Swings 1H behind, 15m entry, stop past the pullback, 1.5R**
   129 trades, 64% won, +0.61R a trade. Years: 2022-10 to 2023-10 21 at 76%, 2023-10 to 2024-10 35 at 63%, 2024-10 to 2025-10 43 at 60%, 2025-10 to 2026-10 30 at 63%. Coin groups: A 50 at 64%, B 79 at 65%. Random: 52% on 129. Raw: 129 at 64%.
   Conditions: Thursday; S/R channel 4H more than 5.67 percent behind; no Liquidity Swings 1H behind.
112. **After NY PM: NY PM high or low break, 15m RSI with the trade by more than 12.4, the confirmation at most 50 minutes after the window opened, the Weekly turned more than 8 candles ago, 5m entry, stop past the 15m swing, 1.5R**
   143 trades, 64% won, +0.50R a trade. Years: 2022-10 to 2023-10 31 at 61%, 2023-10 to 2024-10 38 at 66%, 2024-10 to 2025-10 31 at 68%, 2025-10 to 2026-10 43 at 63%. Coin groups: A 98 at 65%, B 45 at 62%. Random: 43% on 143. Raw: 144 at 65%.
   Conditions: 15m RSI with the trade by more than 12.4; the confirmation at most 50 minutes after the window opened; the Weekly turned more than 8 candles ago.
113. **After London: London high or low reversal, sweep stop in ATRs at most 2.84, 5m EMA against the trade, S/R channel 4H within 1.75 percent behind, 5m entry, stop past the sweep, 1.5R**
   157 trades, 64% won, +0.61R a trade. Years: 2022-10 to 2023-10 35 at 66%, 2023-10 to 2024-10 34 at 65%, 2024-10 to 2025-10 32 at 66%, 2025-10 to 2026-10 56 at 62%. Coin groups: A 76 at 62%, B 81 at 67%. Random: 38% on 157. Raw: 157 at 64%.
   Conditions: sweep stop in ATRs at most 2.84; 5m EMA against the trade; S/R channel 4H within 1.75 percent behind.
114. **After NY PM: NY AM high or low reversal, Monday, S/R channel 4H within 3.78 percent ahead, 5m ATR percent more than 0.138, 15m entry, stop past the zone, 1.5R**
   157 trades, 64% won, +0.50R a trade. Years: 2022-10 to 2023-10 30 at 60%, 2023-10 to 2024-10 39 at 62%, 2024-10 to 2025-10 57 at 67%, 2025-10 to 2026-10 31 at 68%. Coin groups: A 98 at 64%, B 59 at 64%. Random: 39% on 157. Raw: 157 at 64%.
   Conditions: Monday; S/R channel 4H within 3.78 percent ahead; 5m ATR percent more than 0.138.
115. **After NY PM: NY PM high or low reversal, sweep stop in ATRs at most 2.39, 5m EMA against the trade, the order block 4H ahead more than 2.41 percent tall, 5m entry, stop past the sweep, 1.5R**
   185 trades, 64% won, +0.61R a trade. Years: 2022-10 to 2023-10 37 at 68%, 2023-10 to 2024-10 58 at 66%, 2024-10 to 2025-10 52 at 62%, 2025-10 to 2026-10 38 at 63%. Coin groups: A 65 at 66%, B 120 at 63%. Random: 43% on 185. Raw: 185 at 64%.
   Conditions: sweep stop in ATRs at most 2.39; 5m EMA against the trade; the order block 4H ahead more than 2.41 percent tall.
116. **After London: London high or low reversal, sweep stop in ATRs at most 2.17, 5m EMA against the trade, the Daily turned within the last 7 candles, 5m entry, stop past the sweep, 1.5R**
   266 trades, 64% won, +0.61R a trade. Years: 2022-10 to 2023-10 53 at 64%, 2023-10 to 2024-10 59 at 73%, 2024-10 to 2025-10 74 at 62%, 2025-10 to 2026-10 80 at 60%. Coin groups: A 111 at 60%, B 155 at 67%. Random: 42% on 266. Raw: 266 at 64%.
   Conditions: sweep stop in ATRs at most 2.17; 5m EMA against the trade; the Daily turned within the last 7 candles.
117. **After London: London high or low reversal, sweep stop in ATRs at most 2.51, 5m EMA against the trade, Weekly EMA mixed or none, 5m entry, stop past the sweep, 1.5R**
   140 trades, 64% won, +0.61R a trade. Years: 2022-10 to 2023-10 21 at 67%, 2023-10 to 2024-10 38 at 61%, 2024-10 to 2025-10 51 at 65%, 2025-10 to 2026-10 30 at 67%. Coin groups: A 51 at 61%, B 89 at 66%. Random: 43% on 140. Raw: 140 at 64%.
   Conditions: sweep stop in ATRs at most 2.51; 5m EMA against the trade; Weekly EMA mixed or none.
118. **After London: London high or low reversal, sweep stop in ATRs at most 2.84, 15m RSI at least 19.9 against the trade, previous week level more than 9.47 percent behind, 5m entry, stop past the sweep, 1.5R**
   165 trades, 64% won, +0.61R a trade. Years: 2022-10 to 2023-10 30 at 60%, 2023-10 to 2024-10 35 at 66%, 2024-10 to 2025-10 58 at 64%, 2025-10 to 2026-10 42 at 67%. Coin groups: A 85 at 68%, B 80 at 60%. Random: 37% on 165. Raw: 165 at 64%.
   Conditions: sweep stop in ATRs at most 2.84; 15m RSI at least 19.9 against the trade; previous week level more than 9.47 percent behind.
119. **NY AM: 5m structure break, buy or sell, 1H RSI on the trade's side more than 9.17, 5m RSI on the trade's side at most 7.07, candles since the 15m change of character at most 3, stop past the swing leg, 1.5R**
   137 trades, 64% won, +0.61R a trade. Years: 2022-10 to 2023-10 36 at 69%, 2023-10 to 2024-10 32 at 62%, 2024-10 to 2025-10 31 at 61%, 2025-10 to 2026-10 38 at 63%. Coin groups: A 82 at 67%, B 55 at 60%. Random: 42% on 137. Raw: 144 at 65%.
   Conditions: 1H RSI on the trade's side more than 9.17; 5m RSI on the trade's side at most 7.07; candles since the 15m change of character at most 3.
120. **NY PM: London high or low break, 4H relative volume at most 0.485, the take more than 50 minutes after the window opened, weekend no, 5m entry, stop past the pullback, 1.5R**
   123 trades, 64% won, +0.61R a trade. Years: 2022-10 to 2023-10 39 at 62%, 2023-10 to 2024-10 27 at 63%, 2024-10 to 2025-10 38 at 68%, 2025-10 to 2026-10 19 at 63%. Coin groups: A 46 at 63%, B 77 at 65%. Random: 45% on 123. Raw: 123 at 64%.
   Conditions: 4H relative volume at most 0.485; the take more than 50 minutes after the window opened; weekend no.
121. **NY AM: London high or low break, risk percent with the sweep stop more than 0.178, 5m relative volume more than 1.52, the order block 5m ahead at most 0.204 percent tall, 15m entry, stop past the 15m swing, 1.5R**
   123 trades, 64% won, +0.44R a trade. Years: 2022-10 to 2023-10 27 at 70%, 2023-10 to 2024-10 32 at 62%, 2024-10 to 2025-10 21 at 67%, 2025-10 to 2026-10 43 at 60%. Coin groups: A 89 at 64%, B 34 at 65%. Random: 39% on 123. Raw: 123 at 64%.
   Conditions: risk percent with the sweep stop more than 0.178; 5m relative volume more than 1.52; the order block 5m ahead at most 0.204 percent tall.
122. **After NY PM: NY AM high or low reversal, Monday, the FVG 4H behind at most 0.726 percent tall, previous week level more than 6.85 percent ahead, 5m entry, stop past the 15m swing, 2R**
   123 trades, 64% won, +0.82R a trade. Years: 2022-10 to 2023-10 18 at 61%, 2023-10 to 2024-10 36 at 64%, 2024-10 to 2025-10 35 at 63%, 2025-10 to 2026-10 34 at 68%. Coin groups: A 79 at 62%, B 44 at 68%. Random: 39% on 120. Raw: 123 at 64%.
   Conditions: Monday; the FVG 4H behind at most 0.726 percent tall; previous week level more than 6.85 percent ahead.
123. **After London: London high or low reversal, sweep stop in ATRs at most 2.17, 5m RSI at least 7.67 against the trade, S/R channel 4H within 2.5 percent ahead, 5m entry, stop past the sweep, 1.5R**
   327 trades, 64% won, +0.61R a trade. Years: 2022-10 to 2023-10 80 at 69%, 2023-10 to 2024-10 67 at 64%, 2024-10 to 2025-10 90 at 62%, 2025-10 to 2026-10 90 at 62%. Coin groups: A 181 at 66%, B 146 at 62%. Random: 36% on 327. Raw: 327 at 64%.
   Conditions: sweep stop in ATRs at most 2.17; 5m RSI at least 7.67 against the trade; S/R channel 4H within 2.5 percent ahead.
124. **NY midday: London high or low reversal, Liquidity Swings 1H more than 5.77 percent behind, Asia level ahead taken: no, the 1H turned within the last 11 candles, 5m entry, stop past the zone, 1.5R**
   120 trades, 64% won, +0.58R a trade. Years: 2022-10 to 2023-10 20 at 60%, 2023-10 to 2024-10 23 at 65%, 2024-10 to 2025-10 41 at 61%, 2025-10 to 2026-10 36 at 69%. Coin groups: A 76 at 63%, B 44 at 66%. Random: 42% on 120. Raw: 120 at 64%.
   Conditions: Liquidity Swings 1H more than 5.77 percent behind; Asia level ahead taken: no; the 1H turned within the last 11 candles.
125. **NY midday: London high or low reversal, risk percent with the sweep stop at most 0.38, equal highs or lows 5m within 7.32 percent behind, the order block 5m ahead at most 0.232 percent tall, 15m entry, stop past the sweep, 1.5R**
   120 trades, 64% won, +0.59R a trade. Years: 2022-10 to 2023-10 42 at 64%, 2023-10 to 2024-10 21 at 62%, 2024-10 to 2025-10 20 at 60%, 2025-10 to 2026-10 37 at 68%. Coin groups: A 82 at 61%, B 38 at 71%. Random: 40% on 120. Raw: 120 at 64%.
   Conditions: risk percent with the sweep stop at most 0.38; equal highs or lows 5m within 7.32 percent behind; the order block 5m ahead at most 0.232 percent tall.
126. **After NY PM: NY AM high or low reversal, Monday, the FVG 4H behind at most 0.949 percent tall, 5m ATR percent more than 0.134, 15m entry, stop past the 15m swing, 1.5R**
   120 trades, 64% won, +0.55R a trade. Years: 2022-10 to 2023-10 20 at 60%, 2023-10 to 2024-10 29 at 62%, 2024-10 to 2025-10 33 at 70%, 2025-10 to 2026-10 38 at 63%. Coin groups: A 79 at 62%, B 41 at 68%. Random: 40% on 117. Raw: 120 at 64%.
   Conditions: Monday; the FVG 4H behind at most 0.949 percent tall; 5m ATR percent more than 0.134.
127. **After London: London high or low reversal, position in the swing leg at most 0.00456, 15m RSI with the trade by more than 5.58, trendWith yes, 15m entry, stop past the sweep, 1.5R**
   145 trades, 64% won, +0.60R a trade. Years: 2022-10 to 2023-10 46 at 61%, 2023-10 to 2024-10 29 at 66%, 2024-10 to 2025-10 32 at 72%, 2025-10 to 2026-10 38 at 61%. Coin groups: A 86 at 64%, B 59 at 64%. Random: 52% on 145. Raw: 145 at 64%.
   Conditions: position in the swing leg at most 0.00456; 15m RSI with the trade by more than 5.58; trendWith yes.
128. **After NY PM: NY PM high or low reversal, sweep stop in ATRs at most 2.39, 5m EMA against the trade, the order block 4H behind at most 2.01 percent tall, 5m entry, stop past the sweep, 1.5R**
   223 trades, 64% won, +0.60R a trade. Years: 2022-10 to 2023-10 67 at 63%, 2023-10 to 2024-10 57 at 61%, 2024-10 to 2025-10 49 at 65%, 2025-10 to 2026-10 50 at 68%. Coin groups: A 112 at 65%, B 111 at 63%. Random: 43% on 223. Raw: 223 at 64%.
   Conditions: sweep stop in ATRs at most 2.39; 5m EMA against the trade; the order block 4H behind at most 2.01 percent tall.
129. **NY midday: NY AM high or low break, 4H RSI with the trade by more than 14.8, the FVG 1H ahead more than 0.846 percent tall, 15m RSI not more than 22.1 with the trade, 15m entry, stop past the zone, 1.5R**
   131 trades, 64% won, +0.54R a trade. Years: 2022-10 to 2023-10 43 at 63%, 2023-10 to 2024-10 29 at 69%, 2024-10 to 2025-10 26 at 62%, 2025-10 to 2026-10 33 at 64%. Coin groups: A 74 at 65%, B 57 at 63%. Random: 46% on 131. Raw: 131 at 64%.
   Conditions: 4H RSI with the trade by more than 14.8; the FVG 1H ahead more than 0.846 percent tall; 15m RSI not more than 22.1 with the trade.
130. **NY midday: London high or low break, Thursday, Weekly EMA against the trade, 4H RSI not more than 5.79 against the trade, 5m entry, stop past the 15m swing, 1.5R**
   142 trades, 64% won, +0.54R a trade. Years: 2022-10 to 2023-10 35 at 69%, 2023-10 to 2024-10 20 at 60%, 2024-10 to 2025-10 47 at 64%, 2025-10 to 2026-10 40 at 62%. Coin groups: A 91 at 66%, B 51 at 61%. Random: 37% on 142. Raw: 142 at 64%.
   Conditions: Thursday; Weekly EMA against the trade; 4H RSI not more than 5.79 against the trade.
131. **After NY PM: NY AM high or low break, position in the swing leg at most 0, 1H RSI not more than 3.15 with the trade, order block 1H within 7.09 percent ahead, 5m entry, stop past the zone, 1.5R**
   128 trades, 64% won, +0.56R a trade. Years: 2022-10 to 2023-10 22 at 64%, 2023-10 to 2024-10 38 at 61%, 2024-10 to 2025-10 30 at 67%, 2025-10 to 2026-10 38 at 66%. Coin groups: A 60 at 70%, B 68 at 59%. Random: 43% on 128. Raw: 128 at 64%.
   Conditions: position in the swing leg at most 0; 1H RSI not more than 3.15 with the trade; order block 1H within 7.09 percent ahead.
132. **After NY PM: NY AM high or low reversal, Sunday, the low taken before, previous day level within 7.4 percent ahead, 15m entry, stop past the 15m swing, 1.5R**
   189 trades, 64% won, +0.55R a trade. Years: 2022-10 to 2023-10 51 at 63%, 2023-10 to 2024-10 43 at 60%, 2024-10 to 2025-10 47 at 66%, 2025-10 to 2026-10 48 at 67%. Coin groups: A 115 at 66%, B 74 at 61%. Random: 43% on 188. Raw: 189 at 64%.
   Conditions: Sunday; the low taken before; previous day level within 7.4 percent ahead.
133. **NY PM: NY AM high or low break, Wednesday, the order block 1H ahead more than 0.709 percent tall, topDownAgainst no, 5m entry, stop past the 15m swing, 1.5R**
   239 trades, 64% won, +0.55R a trade. Years: 2022-10 to 2023-10 67 at 64%, 2023-10 to 2024-10 66 at 67%, 2024-10 to 2025-10 60 at 63%, 2025-10 to 2026-10 46 at 61%. Coin groups: A 144 at 64%, B 95 at 64%. Random: 47% on 239. Raw: 239 at 64%.
   Conditions: Wednesday; the order block 1H ahead more than 0.709 percent tall; topDownAgainst no.
134. **After NY PM: NY AM high or low break, position in the swing leg at most 0, Liquidity Swings 1H within 5.22 percent ahead, previous 4H level within 2.01 percent behind, 5m entry, stop past the zone, 1.5R**
   125 trades, 64% won, +0.56R a trade. Years: 2022-10 to 2023-10 34 at 62%, 2023-10 to 2024-10 40 at 62%, 2024-10 to 2025-10 15 at 73%, 2025-10 to 2026-10 36 at 64%. Coin groups: A 71 at 62%, B 54 at 67%. Random: 38% on 125. Raw: 126 at 63%.
   Conditions: position in the swing leg at most 0; Liquidity Swings 1H within 5.22 percent ahead; previous 4H level within 2.01 percent behind.
135. **After London: London high or low reversal, the nearest level ahead more than 0.393R away, 5m RSI at least 10.7 against the trade, the order block 4H behind more than 2.39 percent tall, 5m entry, stop past the sweep, 1.5R**
   125 trades, 64% won, +0.60R a trade. Years: 2022-10 to 2023-10 23 at 61%, 2023-10 to 2024-10 32 at 69%, 2024-10 to 2025-10 39 at 64%, 2025-10 to 2026-10 31 at 61%. Coin groups: A 66 at 67%, B 59 at 61%. Random: 42% on 125. Raw: 125 at 64%.
   Conditions: the nearest level ahead more than 0.393R away; 5m RSI at least 10.7 against the trade; the order block 4H behind more than 2.39 percent tall.
136. **After NY PM: NY AM high or low break, 4H relative volume more than 1.87, S/R channel 1H within 1.95 percent ahead, S/R channel 4H within 3.59 percent ahead, 5m entry, stop past the 15m swing, 1.5R**
   125 trades, 64% won, +0.45R a trade. Years: 2022-10 to 2023-10 44 at 61%, 2023-10 to 2024-10 23 at 61%, 2024-10 to 2025-10 25 at 64%, 2025-10 to 2026-10 33 at 70%. Coin groups: A 82 at 62%, B 43 at 67%. Random: 43% on 125. Raw: 125 at 64%.
   Conditions: 4H relative volume more than 1.87; S/R channel 1H within 1.95 percent ahead; S/R channel 4H within 3.59 percent ahead.
137. **NY midday: NY AM high or low break, previous week level within 1.24 percent ahead, order block 1H more than 1.78 percent behind, FVG 4H more than 1.27 percent behind, 5m entry, stop past the 15m swing, 1.5R**
   136 trades, 64% won, +0.53R a trade. Years: 2022-10 to 2023-10 31 at 61%, 2023-10 to 2024-10 39 at 67%, 2024-10 to 2025-10 39 at 62%, 2025-10 to 2026-10 27 at 67%. Coin groups: A 88 at 62%, B 48 at 67%. Random: 38% on 136. Raw: 138 at 63%.
   Conditions: previous week level within 1.24 percent ahead; order block 1H more than 1.78 percent behind; FVG 4H more than 1.27 percent behind.
138. **After London: London high or low reversal, sweep stop in ATRs at most 2.17, London session level more than 0.711 percent behind, topDown no, 5m entry, stop past the sweep, 1.5R**
   233 trades, 64% won, +0.60R a trade. Years: 2022-10 to 2023-10 36 at 69%, 2023-10 to 2024-10 69 at 64%, 2024-10 to 2025-10 83 at 60%, 2025-10 to 2026-10 45 at 67%. Coin groups: A 100 at 59%, B 133 at 68%. Random: 43% on 233. Raw: 233 at 64%.
   Conditions: sweep stop in ATRs at most 2.17; London session level more than 0.711 percent behind; topDown no.
139. **After London: Asia high or low reversal, sweep stop in ATRs at most 2.25, 5m RSI at least 8.95 against the trade, 15m RSI at least 16.5 against the trade, 5m entry, stop past the sweep, 1.5R**
   416 trades, 64% won, +0.60R a trade. Years: 2022-10 to 2023-10 72 at 69%, 2023-10 to 2024-10 99 at 64%, 2024-10 to 2025-10 127 at 63%, 2025-10 to 2026-10 118 at 62%. Coin groups: A 214 at 62%, B 202 at 66%. Random: 39% on 416. Raw: 416 at 64%.
   Conditions: sweep stop in ATRs at most 2.25; 5m RSI at least 8.95 against the trade; 15m RSI at least 16.5 against the trade.
140. **London: Asia high or low break, 5m ATR percent at most 0.102, previous week level more than 8.13 percent behind, position in today's range toward the trade more than 0.972, 5m entry, stop past the zone, 1.5R**
   130 trades, 64% won, +0.53R a trade. Years: 2022-10 to 2023-10 38 at 61%, 2023-10 to 2024-10 39 at 67%, 2024-10 to 2025-10 28 at 61%, 2025-10 to 2026-10 25 at 68%. Coin groups: A 97 at 62%, B 33 at 70%. Random: 43% on 130. Raw: 132 at 64%.
   Conditions: 5m ATR percent at most 0.102; previous week level more than 8.13 percent behind; position in today's range toward the trade more than 0.972.
141. **After London: London high or low reversal, risk percent with the sweep stop at most 0.248, 5m RSI at least 7.67 against the trade, 5m relative volume at most 0.151, 5m entry, stop past the sweep, 1.5R**
   188 trades, 64% won, +0.60R a trade. Years: 2022-10 to 2023-10 58 at 67%, 2023-10 to 2024-10 39 at 62%, 2024-10 to 2025-10 50 at 60%, 2025-10 to 2026-10 41 at 66%. Coin groups: A 101 at 65%, B 87 at 62%. Random: 45% on 188. Raw: 188 at 64%.
   Conditions: risk percent with the sweep stop at most 0.248; 5m RSI at least 7.67 against the trade; 5m relative volume at most 0.151.
142. **After NY PM: NY PM high or low reversal, risk percent with the sweep stop at most 0.27, 5m RSI at least 7.19 against the trade, the reference range percent at most 0.765, 5m entry, stop past the sweep, 1.5R**
   152 trades, 64% won, +0.60R a trade. Years: 2022-10 to 2023-10 51 at 69%, 2023-10 to 2024-10 40 at 60%, 2024-10 to 2025-10 20 at 60%, 2025-10 to 2026-10 41 at 63%. Coin groups: A 99 at 63%, B 53 at 66%. Random: 52% on 152. Raw: 152 at 64%.
   Conditions: risk percent with the sweep stop at most 0.27; 5m RSI at least 7.19 against the trade; the reference range percent at most 0.765.
143. **After NY PM: NY PM high or low reversal, sweep stop in ATRs at most 2.71, 5m RSI at least 10.1 against the trade, S/R channel 1H within 2.66 percent ahead, 5m entry, stop past the sweep, 1.5R**
   395 trades, 64% won, +0.59R a trade. Years: 2022-10 to 2023-10 116 at 64%, 2023-10 to 2024-10 85 at 61%, 2024-10 to 2025-10 97 at 61%, 2025-10 to 2026-10 97 at 69%. Coin groups: A 224 at 64%, B 171 at 63%. Random: 43% on 395. Raw: 395 at 64%. Folded 1 near copies.
   Conditions: sweep stop in ATRs at most 2.71; 5m RSI at least 10.1 against the trade; S/R channel 1H within 2.66 percent ahead.
144. **After NY PM: NY AM high or low reversal, previous week level within 1.29 percent behind, order block 5m within 0.555 percent ahead, the FVG 5m behind more than 0.122 percent tall, 15m entry, stop past the 15m swing, 1.5R**
   127 trades, 64% won, +0.45R a trade. Years: 2022-10 to 2023-10 25 at 60%, 2023-10 to 2024-10 41 at 61%, 2024-10 to 2025-10 32 at 72%, 2025-10 to 2026-10 29 at 62%. Coin groups: A 88 at 65%, B 39 at 62%. Random: 46% on 127. Raw: 129 at 64%.
   Conditions: previous week level within 1.29 percent behind; order block 5m within 0.555 percent ahead; the FVG 5m behind more than 0.122 percent tall.
145. **After London: Asia high or low break, position in the previous day's range toward the trade more than 1.78, Liquidity Swings 1H within 6.86 percent behind, the FVG 1H behind at most 1.18 percent tall, 15m entry, stop past the 15m swing, 1.5R**
   127 trades, 64% won, +0.47R a trade. Years: 2022-10 to 2023-10 26 at 62%, 2023-10 to 2024-10 32 at 66%, 2024-10 to 2025-10 23 at 61%, 2025-10 to 2026-10 46 at 65%. Coin groups: A 92 at 65%, B 35 at 60%. Random: 43% on 127. Raw: 128 at 64%.
   Conditions: position in the previous day's range toward the trade more than 1.78; Liquidity Swings 1H within 6.86 percent behind; the FVG 1H behind at most 1.18 percent tall.
146. **NY midday: NY AM high or low reversal, 1H RSI with the trade by more than 6.89, position in the swing leg at most 0.00696, the 15m turned within the last 9 candles, 5m entry, stop past the sweep, 1.5R**
   127 trades, 64% won, +0.59R a trade. Years: 2022-10 to 2023-10 32 at 66%, 2023-10 to 2024-10 46 at 63%, 2024-10 to 2025-10 24 at 67%, 2025-10 to 2026-10 25 at 60%. Coin groups: A 50 at 72%, B 77 at 58%. Random: 34% on 127. Raw: 127 at 64%.
   Conditions: 1H RSI with the trade by more than 6.89; position in the swing leg at most 0.00696; the 15m turned within the last 9 candles.
147. **After NY PM: NY PM high or low reversal, risk percent with the sweep stop at most 0.27, 15m RSI at least 15 against the trade, 4H relative volume at most 0.749, 5m entry, stop past the sweep, 1.5R**
   127 trades, 64% won, +0.59R a trade. Years: 2022-10 to 2023-10 37 at 68%, 2023-10 to 2024-10 35 at 63%, 2024-10 to 2025-10 22 at 64%, 2025-10 to 2026-10 33 at 61%. Coin groups: A 71 at 66%, B 56 at 61%. Random: 48% on 127. Raw: 127 at 64%.
   Conditions: risk percent with the sweep stop at most 0.27; 15m RSI at least 15 against the trade; 4H relative volume at most 0.749.
148. **NY PM: NY AM high or low break, 1H RSI not more than 1.59 with the trade, FVG 5m more than 0.777 percent behind, the 4H turned within the last 6 candles, 5m entry, stop past the zone, 1.5R**
   127 trades, 64% won, +0.51R a trade. Years: 2022-10 to 2023-10 23 at 65%, 2023-10 to 2024-10 35 at 66%, 2024-10 to 2025-10 34 at 65%, 2025-10 to 2026-10 35 at 60%. Coin groups: A 69 at 68%, B 58 at 59%. Random: 46% on 127. Raw: 127 at 64%.
   Conditions: 1H RSI not more than 1.59 with the trade; FVG 5m more than 0.777 percent behind; the 4H turned within the last 6 candles.
149. **After NY PM: NY PM high or low break, 4H relative volume more than 1.74, sweep stop in ATRs more than 1.63, equal highs or lows 15m more than 10.3 percent ahead, 15m entry, stop past the pullback, 1.5R**
   138 trades, 64% won, +0.58R a trade. Years: 2022-10 to 2023-10 32 at 66%, 2023-10 to 2024-10 40 at 62%, 2024-10 to 2025-10 36 at 67%, 2025-10 to 2026-10 30 at 60%. Coin groups: A 80 at 59%, B 58 at 71%. Random: 41% on 138. Raw: 138 at 64%.
   Conditions: 4H relative volume more than 1.74; sweep stop in ATRs more than 1.63; equal highs or lows 15m more than 10.3 percent ahead.
150. **After NY PM: NY PM high or low reversal, sweep stop in ATRs at most 2.39, 5m RSI at least 10.1 against the trade, takesP4 no, 5m entry, stop past the sweep, 1.5R**
   425 trades, 64% won, +0.59R a trade. Years: 2022-10 to 2023-10 106 at 62%, 2023-10 to 2024-10 99 at 61%, 2024-10 to 2025-10 115 at 60%, 2025-10 to 2026-10 105 at 72%. Coin groups: A 224 at 63%, B 201 at 65%. Random: 44% on 425. Raw: 425 at 64%.
   Conditions: sweep stop in ATRs at most 2.39; 5m RSI at least 10.1 against the trade; takesP4 no.
151. **After London: Asia high or low reversal, risk percent with the sweep stop at most 0.476, 5m RSI at least 11.9 against the trade, the nearest level behind more than 0.387R away, 5m entry, stop past the sweep, 1.5R**
   160 trades, 64% won, +0.59R a trade. Years: 2022-10 to 2023-10 40 at 62%, 2023-10 to 2024-10 40 at 65%, 2024-10 to 2025-10 41 at 63%, 2025-10 to 2026-10 39 at 64%. Coin groups: A 83 at 58%, B 77 at 70%. Random: 35% on 160. Raw: 160 at 64%.
   Conditions: risk percent with the sweep stop at most 0.476; 5m RSI at least 11.9 against the trade; the nearest level behind more than 0.387R away.
152. **NY AM: London high or low reversal, order block 1H within 0.988 percent ahead, S/R channel 1H more than 0.895 percent ahead, risk percent with the sweep stop at most 1.52, 15m entry, stop past the zone, 1.5R**
   124 trades, 64% won, +0.51R a trade. Years: 2022-10 to 2023-10 28 at 71%, 2023-10 to 2024-10 35 at 60%, 2024-10 to 2025-10 20 at 65%, 2025-10 to 2026-10 41 at 61%. Coin groups: A 88 at 67%, B 36 at 56%. Random: 34% on 124. Raw: 125 at 64%.
   Conditions: order block 1H within 0.988 percent ahead; S/R channel 1H more than 0.895 percent ahead; risk percent with the sweep stop at most 1.52.
153. **NY midday: NY AM high or low break, Friday, the order block 4H behind at most 2.11 percent tall, order block 4H within 3.24 percent ahead, 5m entry, stop past the zone, 1.5R**
   124 trades, 64% won, +0.49R a trade. Years: 2022-10 to 2023-10 45 at 60%, 2023-10 to 2024-10 23 at 70%, 2024-10 to 2025-10 17 at 65%, 2025-10 to 2026-10 39 at 64%. Coin groups: A 84 at 60%, B 40 at 73%. Random: 41% on 124. Raw: 124 at 64%.
   Conditions: Friday; the order block 4H behind at most 2.11 percent tall; order block 4H within 3.24 percent ahead.
154. **After NY PM: NY AM high or low reversal, no S/R channel 15m behind, sweep stop in ATRs at most 2.94, FVG 5m more than 0.183 percent behind, 15m entry, stop past the zone, 1.5R**
   124 trades, 64% won, +0.50R a trade. Years: 2022-10 to 2023-10 19 at 63%, 2023-10 to 2024-10 35 at 63%, 2024-10 to 2025-10 40 at 65%, 2025-10 to 2026-10 30 at 63%. Coin groups: A 62 at 65%, B 62 at 63%. Random: 39% on 124. Raw: 124 at 64%.
   Conditions: no S/R channel 15m behind; sweep stop in ATRs at most 2.94; FVG 5m more than 0.183 percent behind.
155. **NY midday: NY AM high or low break, Friday, order block 1H within 0.776 percent ahead, S/R channel 15m within 1.03 percent behind, 15m entry, stop past the pullback, 1.5R**
   124 trades, 64% won, +0.59R a trade. Years: 2022-10 to 2023-10 28 at 61%, 2023-10 to 2024-10 29 at 62%, 2024-10 to 2025-10 33 at 64%, 2025-10 to 2026-10 34 at 68%. Coin groups: A 85 at 59%, B 39 at 74%. Random: 35% on 124. Raw: 124 at 64%.
   Conditions: Friday; order block 1H within 0.776 percent ahead; S/R channel 15m within 1.03 percent behind.
156. **NY midday: NY AM high or low break, Friday, Weekly swing against the trade, previous week level more than 8.45 percent behind, 15m entry, stop past the zone, 1.5R**
   135 trades, 64% won, +0.57R a trade. Years: 2022-10 to 2023-10 32 at 66%, 2023-10 to 2024-10 30 at 67%, 2024-10 to 2025-10 43 at 60%, 2025-10 to 2026-10 30 at 63%. Coin groups: A 81 at 62%, B 54 at 67%. Random: 44% on 135. Raw: 135 at 64%.
   Conditions: Friday; Weekly swing against the trade; previous week level more than 8.45 percent behind.
157. **After London: London high or low reversal, risk percent with the sweep stop at most 0.647, London session level more than 0.52 percent behind, the nearest level ahead more than 0.552R away, 5m entry, stop past the sweep, 1.5R**
   146 trades, 64% won, +0.59R a trade. Years: 2022-10 to 2023-10 27 at 63%, 2023-10 to 2024-10 45 at 64%, 2024-10 to 2025-10 36 at 61%, 2025-10 to 2026-10 38 at 66%. Coin groups: A 69 at 62%, B 77 at 65%. Random: 47% on 146. Raw: 146 at 64%.
   Conditions: risk percent with the sweep stop at most 0.647; London session level more than 0.52 percent behind; the nearest level ahead more than 0.552R away.
158. **NY PM: NY AM high or low break, Wednesday, the FVG 1H behind at most 0.689 percent tall, S/R channel 15m more than 0.199 percent ahead, 5m entry, stop past the 15m swing, 1.5R**
   157 trades, 64% won, +0.51R a trade. Years: 2022-10 to 2023-10 56 at 61%, 2023-10 to 2024-10 42 at 71%, 2024-10 to 2025-10 29 at 62%, 2025-10 to 2026-10 30 at 60%. Coin groups: A 94 at 65%, B 63 at 62%. Random: 46% on 157. Raw: 157 at 64%.
   Conditions: Wednesday; the FVG 1H behind at most 0.689 percent tall; S/R channel 15m more than 0.199 percent ahead.
159. **After London: Asia high or low reversal, risk percent with the sweep stop at most 0.476, 5m RSI at least 11.9 against the trade, Asia session level more than 0.405 percent behind, 5m entry, stop past the sweep, 1.5R**
   201 trades, 64% won, +0.59R a trade. Years: 2022-10 to 2023-10 39 at 67%, 2023-10 to 2024-10 44 at 61%, 2024-10 to 2025-10 62 at 66%, 2025-10 to 2026-10 56 at 61%. Coin groups: A 99 at 58%, B 102 at 70%. Random: 41% on 201. Raw: 201 at 64%.
   Conditions: risk percent with the sweep stop at most 0.476; 5m RSI at least 11.9 against the trade; Asia session level more than 0.405 percent behind.
160. **After London: London high or low reversal, risk percent with the sweep stop at most 0.422, London session level more than 0.397 percent behind, 5m entry, stop past the sweep, 1.5R**
   245 trades, 64% won, +0.59R a trade. Years: 2022-10 to 2023-10 60 at 60%, 2023-10 to 2024-10 56 at 62%, 2024-10 to 2025-10 69 at 70%, 2025-10 to 2026-10 60 at 62%. Coin groups: A 138 at 59%, B 107 at 69%. Random: 44% on 245. Raw: 245 at 64%.
   Conditions: risk percent with the sweep stop at most 0.422; London session level more than 0.397 percent behind.
161. **NY midday: NY AM high or low reversal, Liquidity Swings 1H more than 5.24 percent behind, previous 4H level within 0.936 percent ahead, the 15m turned within the last 4 candles, 5m entry, stop past the zone, 1.5R**
   143 trades, 64% won, +0.54R a trade. Years: 2022-10 to 2023-10 26 at 69%, 2023-10 to 2024-10 42 at 67%, 2024-10 to 2025-10 40 at 60%, 2025-10 to 2026-10 35 at 60%. Coin groups: A 82 at 65%, B 61 at 62%. Random: 36% on 143. Raw: 144 at 63%.
   Conditions: Liquidity Swings 1H more than 5.24 percent behind; previous 4H level within 0.936 percent ahead; the 15m turned within the last 4 candles.
162. **After NY PM: NY AM high or low reversal, Monday, position in the previous day's range toward the trade at most -0.157, order block 4H within 3.33 percent behind, 5m entry, stop past the zone, 1.5R**
   143 trades, 64% won, +0.51R a trade. Years: 2022-10 to 2023-10 31 at 65%, 2023-10 to 2024-10 50 at 64%, 2024-10 to 2025-10 38 at 61%, 2025-10 to 2026-10 24 at 67%. Coin groups: A 91 at 63%, B 52 at 65%. Random: 41% on 143. Raw: 143 at 64%.
   Conditions: Monday; position in the previous day's range toward the trade at most -0.157; order block 4H within 3.33 percent behind.
163. **NY PM: NY AM high or low reversal, 5m EMA against the trade, at most 2 levels in the path to 1.5R, equal highs or lows 5m more than 2.89 percent behind, 5m entry, stop past the sweep, 1.5R**
   132 trades, 64% won, +0.59R a trade. Years: 2022-10 to 2023-10 33 at 67%, 2023-10 to 2024-10 26 at 62%, 2024-10 to 2025-10 33 at 64%, 2025-10 to 2026-10 40 at 62%. Coin groups: A 48 at 62%, B 84 at 64%. Random: 39% on 132. Raw: 132 at 64%.
   Conditions: 5m EMA against the trade; at most 2 levels in the path to 1.5R; equal highs or lows 5m more than 2.89 percent behind.
164. **After London: Asia high or low reversal, sweep stop in ATRs at most 2.25, 5m EMA against the trade, the order block 4H ahead at most 1.67 percent tall, 5m entry, stop past the sweep, 1.5R**
   132 trades, 64% won, +0.59R a trade. Years: 2022-10 to 2023-10 36 at 69%, 2023-10 to 2024-10 33 at 61%, 2024-10 to 2025-10 23 at 61%, 2025-10 to 2026-10 40 at 62%. Coin groups: A 62 at 58%, B 70 at 69%. Random: 42% on 132. Raw: 132 at 64%.
   Conditions: sweep stop in ATRs at most 2.25; 5m EMA against the trade; the order block 4H ahead at most 1.67 percent tall.
165. **After NY PM: NY AM high or low reversal, 5m RSI at least 1.14 against the trade, lateTake yes, FVG 5m more than 0.124 percent behind, 15m entry, stop past the zone, 1.5R**
   132 trades, 64% won, +0.52R a trade. Years: 2022-10 to 2023-10 34 at 65%, 2023-10 to 2024-10 37 at 68%, 2024-10 to 2025-10 30 at 60%, 2025-10 to 2026-10 31 at 61%. Coin groups: A 44 at 68%, B 88 at 61%. Random: 43% on 132. Raw: 132 at 64%.
   Conditions: 5m RSI at least 1.14 against the trade; lateTake yes; FVG 5m more than 0.124 percent behind.
166. **NY AM: 5m structure break, buy or sell, previous week level distance ahead at most 1.49, FVG 5m size ahead more than 0.835, 5m RSI on the trade's side at most 10.6, stop past the last 6 candles, 1.5R**
   121 trades, 64% won, +0.58R a trade. Years: 2022-10 to 2023-10 29 at 66%, 2023-10 to 2024-10 29 at 62%, 2024-10 to 2025-10 25 at 68%, 2025-10 to 2026-10 38 at 61%. Coin groups: A 46 at 70%, B 75 at 60%. Random: 45% on 121. Raw: 129 at 64%.
   Conditions: previous week level distance ahead at most 1.49; FVG 5m size ahead more than 0.835; 5m RSI on the trade's side at most 10.6.
167. **London: Asia high or low reversal, 4H RSI with the trade by more than 11.1, previous week level within 10.5 percent behind, Liquidity Swings 1H more than 1.58 percent behind, 5m entry, stop past the 15m swing, 1.5R**
   121 trades, 64% won, +0.48R a trade. Years: 2022-10 to 2023-10 28 at 64%, 2023-10 to 2024-10 29 at 62%, 2024-10 to 2025-10 25 at 68%, 2025-10 to 2026-10 39 at 62%. Coin groups: A 85 at 66%, B 36 at 58%. Random: 50% on 121. Raw: 125 at 63%.
   Conditions: 4H RSI with the trade by more than 11.1; previous week level within 10.5 percent behind; Liquidity Swings 1H more than 1.58 percent behind.
168. **NY midday: London high or low break, Thursday, New York AM session level more than 1.92 percent behind, 15m relative volume at most 1.41, 5m entry, stop past the 15m swing, 1.5R**
   121 trades, 64% won, +0.49R a trade. Years: 2022-10 to 2023-10 20 at 65%, 2023-10 to 2024-10 17 at 65%, 2024-10 to 2025-10 48 at 65%, 2025-10 to 2026-10 36 at 61%. Coin groups: A 76 at 68%, B 45 at 56%. Random: 41% on 121. Raw: 121 at 64%.
   Conditions: Thursday; New York AM session level more than 1.92 percent behind; 15m relative volume at most 1.41.
169. **NY midday: NY AM high or low reversal, equal highs or lows 5m within 2.63 percent behind, at most 3 levels in the path to 1.5R, London session level within 2.68 percent ahead, 15m entry, stop past the sweep, 1.5R**
   121 trades, 64% won, +0.59R a trade. Years: 2022-10 to 2023-10 36 at 69%, 2023-10 to 2024-10 31 at 61%, 2024-10 to 2025-10 23 at 61%, 2025-10 to 2026-10 31 at 61%. Coin groups: A 77 at 60%, B 44 at 70%. Random: 43% on 121. Raw: 121 at 64%.
   Conditions: equal highs or lows 5m within 2.63 percent behind; at most 3 levels in the path to 1.5R; London session level within 2.68 percent ahead.
170. **After NY PM: NY PM high or low reversal, Sunday, the Daily turned within the last 2 candles, London level behind taken: yes, 15m entry, stop past the zone, 1.5R**
   121 trades, 64% won, +0.57R a trade. Years: 2022-10 to 2023-10 28 at 61%, 2023-10 to 2024-10 24 at 67%, 2024-10 to 2025-10 21 at 71%, 2025-10 to 2026-10 48 at 60%. Coin groups: A 65 at 58%, B 56 at 70%. Random: 36% on 121. Raw: 121 at 64%.
   Conditions: Sunday; the Daily turned within the last 2 candles; London level behind taken: yes.
171. **After London: London high or low reversal, sweep stop in ATRs at most 2.51, 5m RSI at least 7.67 against the trade, shallow no, 5m entry, stop past the sweep, 1.5R**
   865 trades, 64% won, +0.59R a trade. Years: 2022-10 to 2023-10 159 at 69%, 2023-10 to 2024-10 208 at 65%, 2024-10 to 2025-10 250 at 62%, 2025-10 to 2026-10 248 at 61%. Coin groups: A 445 at 63%, B 420 at 64%. Random: 40% on 865. Raw: 865 at 64%.
   Conditions: sweep stop in ATRs at most 2.51; 5m RSI at least 7.67 against the trade; shallow no.
172. **After NY PM: NY PM high or low reversal, risk percent with the sweep stop at most 0.455, New York PM session level more than 0.431 percent behind, the order block 5m behind more than 0.119 percent tall, 5m entry, stop past the sweep, 1.5R**
   173 trades, 64% won, +0.59R a trade. Years: 2022-10 to 2023-10 39 at 67%, 2023-10 to 2024-10 45 at 64%, 2024-10 to 2025-10 43 at 60%, 2025-10 to 2026-10 46 at 63%. Coin groups: A 93 at 60%, B 80 at 68%. Random: 50% on 173. Raw: 173 at 64%.
   Conditions: risk percent with the sweep stop at most 0.455; New York PM session level more than 0.431 percent behind; the order block 5m behind more than 0.119 percent tall.
173. **After NY PM: NY PM high or low reversal, the nearest level ahead more than 0.381R away, 5m RSI at least 10.1 against the trade, S/R channel 1H within 1.48 percent behind, 5m entry, stop past the sweep, 1.5R**
   151 trades, 64% won, +0.59R a trade. Years: 2022-10 to 2023-10 55 at 62%, 2023-10 to 2024-10 25 at 60%, 2024-10 to 2025-10 31 at 61%, 2025-10 to 2026-10 40 at 70%. Coin groups: A 79 at 59%, B 72 at 68%. Random: 39% on 151. Raw: 151 at 64%.
   Conditions: the nearest level ahead more than 0.381R away; 5m RSI at least 10.1 against the trade; S/R channel 1H within 1.48 percent behind.
174. **NY midday: London high or low reversal, the 15m turned more than 24 candles ago, S/R channel 1H more than 1.22 percent behind, previous week level behind taken: no, 5m entry, stop past the zone, 1.5R**
   151 trades, 64% won, +0.52R a trade. Years: 2022-10 to 2023-10 24 at 62%, 2023-10 to 2024-10 37 at 62%, 2024-10 to 2025-10 35 at 69%, 2025-10 to 2026-10 55 at 62%. Coin groups: A 90 at 62%, B 61 at 66%. Random: 36% on 151. Raw: 151 at 64%.
   Conditions: the 15m turned more than 24 candles ago; S/R channel 1H more than 1.22 percent behind; previous week level behind taken: no.
175. **After London: Asia high or low break, S/R channel 15m within 0.0756 percent behind, the order block 4H behind more than 1.78 percent tall, clearPath no, 15m entry, stop past the 15m swing, 1.5R**
   140 trades, 64% won, +0.54R a trade. Years: 2022-10 to 2023-10 34 at 62%, 2023-10 to 2024-10 31 at 61%, 2024-10 to 2025-10 36 at 69%, 2025-10 to 2026-10 39 at 62%. Coin groups: A 84 at 57%, B 56 at 73%. Random: 43% on 140. Raw: 140 at 64%.
   Conditions: S/R channel 15m within 0.0756 percent behind; the order block 4H behind more than 1.78 percent tall; clearPath no.
176. **After London: Asia high or low reversal, risk percent with the sweep stop at most 0.476, 5m RSI at least 11.9 against the trade, equal highs or lows 1H more than 27.6 percent behind, 5m entry, stop past the sweep, 1.5R**
   129 trades, 64% won, +0.59R a trade. Years: 2022-10 to 2023-10 33 at 67%, 2023-10 to 2024-10 37 at 62%, 2024-10 to 2025-10 38 at 63%, 2025-10 to 2026-10 21 at 62%. Coin groups: A 76 at 55%, B 53 at 75%. Random: 29% on 129. Raw: 129 at 64%.
   Conditions: risk percent with the sweep stop at most 0.476; 5m RSI at least 11.9 against the trade; equal highs or lows 1H more than 27.6 percent behind.
177. **NY PM: NY AM high or low break, Wednesday, no Liquidity Swings 15m behind, equal highs or lows 15m more than 1.65 percent behind, 5m entry, stop past the 15m swing, 1.5R**
   225 trades, 64% won, +0.50R a trade. Years: 2022-10 to 2023-10 75 at 61%, 2023-10 to 2024-10 55 at 65%, 2024-10 to 2025-10 52 at 67%, 2025-10 to 2026-10 43 at 60%. Coin groups: A 133 at 63%, B 92 at 64%. Random: 48% on 225. Raw: 225 at 64%.
   Conditions: Wednesday; no Liquidity Swings 15m behind; equal highs or lows 15m more than 1.65 percent behind.
178. **After NY PM: NY PM high or low break, FVG 4H within 0.87 percent behind, previous 4H level more than 1.93 percent behind, 1H RSI not more than 4.28 with the trade, 5m entry, stop past the 15m swing, 1.5R**
   148 trades, 64% won, +0.44R a trade. Years: 2022-10 to 2023-10 33 at 70%, 2023-10 to 2024-10 39 at 62%, 2024-10 to 2025-10 35 at 60%, 2025-10 to 2026-10 41 at 63%. Coin groups: A 77 at 66%, B 71 at 61%. Random: 42% on 148. Raw: 148 at 64%.
   Conditions: FVG 4H within 0.87 percent behind; previous 4H level more than 1.93 percent behind; 1H RSI not more than 4.28 with the trade.
179. **After London: London high or low reversal, sweep stop in ATRs at most 1.8, 5m EMA against the trade, equal highs or lows 1H within 26.2 percent ahead, 5m entry, stop past the sweep, 1.5R**
   137 trades, 64% won, +0.59R a trade. Years: 2022-10 to 2023-10 32 at 66%, 2023-10 to 2024-10 35 at 63%, 2024-10 to 2025-10 38 at 61%, 2025-10 to 2026-10 32 at 66%. Coin groups: A 65 at 60%, B 72 at 67%. Random: 44% on 137. Raw: 137 at 64%.
   Conditions: sweep stop in ATRs at most 1.8; 5m EMA against the trade; equal highs or lows 1H within 26.2 percent ahead.
180. **After London: London high or low reversal, sweep stop in ATRs at most 2.51, 5m EMA against the trade, the 1H turned within the last 1 candles, 5m entry, stop past the sweep, 1.5R**
   137 trades, 64% won, +0.59R a trade. Years: 2022-10 to 2023-10 32 at 62%, 2023-10 to 2024-10 34 at 62%, 2024-10 to 2025-10 32 at 66%, 2025-10 to 2026-10 39 at 64%. Coin groups: A 55 at 64%, B 82 at 63%. Random: 45% on 137. Raw: 137 at 64%.
   Conditions: sweep stop in ATRs at most 2.51; 5m EMA against the trade; the 1H turned within the last 1 candles.
181. **After NY PM: NY PM high or low reversal, the nearest level ahead more than 0.538R away, S/R channel 4H more than 11.6 percent ahead, the Weekly turned within the last 13 candles, 5m entry, stop past the sweep, 1.5R**
   137 trades, 64% won, +0.59R a trade. Years: 2022-10 to 2023-10 22 at 64%, 2023-10 to 2024-10 31 at 61%, 2024-10 to 2025-10 55 at 65%, 2025-10 to 2026-10 29 at 62%. Coin groups: A 75 at 67%, B 62 at 60%. Random: 50% on 137. Raw: 137 at 64%.
   Conditions: the nearest level ahead more than 0.538R away; S/R channel 4H more than 11.6 percent ahead; the Weekly turned within the last 13 candles.
182. **After London: London high or low reversal, risk percent with the sweep stop at most 0.873, London session level more than 0.897 percent behind, equal highs or lows 15m more than 5.14 percent ahead, 5m entry, stop past the zone, 1.5R**
   137 trades, 64% won, +0.55R a trade. Years: 2022-10 to 2023-10 25 at 60%, 2023-10 to 2024-10 42 at 64%, 2024-10 to 2025-10 39 at 62%, 2025-10 to 2026-10 31 at 68%. Coin groups: A 69 at 62%, B 68 at 65%. Random: 39% on 137. Raw: 137 at 64%.
   Conditions: risk percent with the sweep stop at most 0.873; London session level more than 0.897 percent behind; equal highs or lows 15m more than 5.14 percent ahead.
183. **After NY PM: NY AM high or low break, order block 5m more than 2.84 percent ahead, the order block 1H behind at most 0.708 percent tall, topDown no, 5m entry, stop past the zone, 1.5R**
   137 trades, 64% won, +0.56R a trade. Years: 2022-10 to 2023-10 45 at 62%, 2023-10 to 2024-10 45 at 60%, 2024-10 to 2025-10 22 at 68%, 2025-10 to 2026-10 25 at 68%. Coin groups: A 49 at 59%, B 88 at 66%. Random: 44% on 137. Raw: 137 at 64%.
   Conditions: order block 5m more than 2.84 percent ahead; the order block 1H behind at most 0.708 percent tall; topDown no.
184. **After London: Asia high or low reversal, sweep stop in ATRs at most 1.88, London session level more than 0.613 percent behind, 5m RSI at least 6.86 against the trade, 5m entry, stop past the sweep, 1.5R**
   189 trades, 63% won, +0.59R a trade. Years: 2022-10 to 2023-10 30 at 60%, 2023-10 to 2024-10 60 at 67%, 2024-10 to 2025-10 62 at 61%, 2025-10 to 2026-10 37 at 65%. Coin groups: A 83 at 61%, B 106 at 65%. Random: 43% on 189. Raw: 189 at 63%.
   Conditions: sweep stop in ATRs at most 1.88; London session level more than 0.613 percent behind; 5m RSI at least 6.86 against the trade.
185. **NY PM: NY AM high or low break, the FVG 1H ahead at most 0.193 percent tall, weekend no, order block 4H within 8.08 percent ahead, 15m entry, stop past the 15m swing, 1.5R**
   126 trades, 63% won, +0.43R a trade. Years: 2022-10 to 2023-10 44 at 61%, 2023-10 to 2024-10 22 at 68%, 2024-10 to 2025-10 20 at 60%, 2025-10 to 2026-10 40 at 65%. Coin groups: A 94 at 61%, B 32 at 72%. Random: 44% on 126. Raw: 127 at 64%.
   Conditions: the FVG 1H ahead at most 0.193 percent tall; weekend no; order block 4H within 8.08 percent ahead.
186. **After NY PM: NY PM high or low reversal, sweep stop in ATRs at most 3.05, 5m RSI at least 10.1 against the trade, the order block 4H behind at most 1.71 percent tall, 5m entry, stop past the sweep, 1.5R**
   279 trades, 63% won, +0.59R a trade. Years: 2022-10 to 2023-10 95 at 63%, 2023-10 to 2024-10 58 at 60%, 2024-10 to 2025-10 63 at 63%, 2025-10 to 2026-10 63 at 67%. Coin groups: A 171 at 64%, B 108 at 63%. Random: 37% on 279. Raw: 279 at 63%.
   Conditions: sweep stop in ATRs at most 3.05; 5m RSI at least 10.1 against the trade; the order block 4H behind at most 1.71 percent tall.
187. **After London: London high or low reversal, risk percent with the sweep stop at most 0.158, the FVG 4H ahead at most 0.319 percent tall, the take more than 5 minutes after the window opened, 5m entry, stop past the sweep, 1.5R**
   134 trades, 63% won, +0.59R a trade. Years: 2022-10 to 2023-10 47 at 62%, 2023-10 to 2024-10 23 at 61%, 2024-10 to 2025-10 26 at 65%, 2025-10 to 2026-10 38 at 66%. Coin groups: A 99 at 66%, B 35 at 57%. Random: 44% on 134. Raw: 134 at 63%.
   Conditions: risk percent with the sweep stop at most 0.158; the FVG 4H ahead at most 0.319 percent tall; the take more than 5 minutes after the window opened.
188. **After NY PM: NY PM high or low reversal, risk percent with the sweep stop at most 0.455, 5m RSI at least 10.1 against the trade, the order block 5m behind more than 0.201 percent tall, 5m entry, stop past the sweep, 1.5R**
   134 trades, 63% won, +0.59R a trade. Years: 2022-10 to 2023-10 30 at 60%, 2023-10 to 2024-10 41 at 61%, 2024-10 to 2025-10 28 at 61%, 2025-10 to 2026-10 35 at 71%. Coin groups: A 71 at 65%, B 63 at 62%. Random: 40% on 134. Raw: 134 at 63%.
   Conditions: risk percent with the sweep stop at most 0.455; 5m RSI at least 10.1 against the trade; the order block 5m behind more than 0.201 percent tall.
189. **After London: London high or low reversal, Sunday, previous 4H level ahead taken: yes, 4H relative volume at most 0.345, 15m entry, stop past the sweep, 1.5R**
   134 trades, 63% won, +0.58R a trade. Years: 2022-10 to 2023-10 31 at 61%, 2023-10 to 2024-10 33 at 64%, 2024-10 to 2025-10 19 at 68%, 2025-10 to 2026-10 51 at 63%. Coin groups: A 63 at 59%, B 71 at 68%. Random: 40% on 134. Raw: 134 at 63%.
   Conditions: Sunday; previous 4H level ahead taken: yes; 4H relative volume at most 0.345.
190. **After London: London high or low reversal, risk percent with the sweep stop at most 0.8, London session level more than 0.711 percent behind, Liquidity Swings 1H distance ahead present, 5m entry, stop past the sweep, 1.5R**
   164 trades, 63% won, +0.59R a trade. Years: 2022-10 to 2023-10 33 at 64%, 2023-10 to 2024-10 42 at 62%, 2024-10 to 2025-10 46 at 67%, 2025-10 to 2026-10 43 at 60%. Coin groups: A 82 at 60%, B 82 at 67%. Random: 40% on 164. Raw: 164 at 63%.
   Conditions: risk percent with the sweep stop at most 0.8; London session level more than 0.711 percent behind; Liquidity Swings 1H distance ahead present.
191. **NY AM: London high or low break, Friday, equal highs or lows 5m more than 6.21 percent ahead, the take at most 40 minutes after the window opened, 5m entry, stop past the zone, 1.5R**
   123 trades, 63% won, +0.58R a trade. Years: 2022-10 to 2023-10 32 at 69%, 2023-10 to 2024-10 34 at 62%, 2024-10 to 2025-10 24 at 62%, 2025-10 to 2026-10 33 at 61%. Coin groups: A 80 at 62%, B 43 at 65%. Random: 37% on 123. Raw: 123 at 63%.
   Conditions: Friday; equal highs or lows 5m more than 6.21 percent ahead; the take at most 40 minutes after the window opened.
192. **After London: London high or low reversal, sweep stop in ATRs at most 2.51, 15m RSI at least 19.9 against the trade, rejected no, 5m entry, stop past the sweep, 1.5R**
   347 trades, 63% won, +0.59R a trade. Years: 2022-10 to 2023-10 57 at 67%, 2023-10 to 2024-10 78 at 62%, 2024-10 to 2025-10 104 at 64%, 2025-10 to 2026-10 108 at 62%. Coin groups: A 184 at 64%, B 163 at 63%. Random: 33% on 347. Raw: 347 at 63%.
   Conditions: sweep stop in ATRs at most 2.51; 15m RSI at least 19.9 against the trade; rejected no.
193. **After NY PM: NY PM high or low reversal, sweep stop in ATRs at most 3.05, 5m RSI at least 10.1 against the trade, Asia session level within 1.13 percent ahead, 5m entry, stop past the sweep, 1.5R**
   153 trades, 63% won, +0.58R a trade. Years: 2022-10 to 2023-10 44 at 70%, 2023-10 to 2024-10 35 at 60%, 2024-10 to 2025-10 38 at 61%, 2025-10 to 2026-10 36 at 61%. Coin groups: A 92 at 66%, B 61 at 59%. Random: 48% on 153. Raw: 153 at 63%.
   Conditions: sweep stop in ATRs at most 3.05; 5m RSI at least 10.1 against the trade; Asia session level within 1.13 percent ahead.
194. **After NY PM: NY PM high or low reversal, risk percent with the sweep stop at most 0.455, New York PM session level more than 0.431 percent behind, the 15m turned within the last 10 candles, 5m entry, stop past the sweep, 1.5R**
   142 trades, 63% won, +0.58R a trade. Years: 2022-10 to 2023-10 40 at 60%, 2023-10 to 2024-10 37 at 65%, 2024-10 to 2025-10 35 at 66%, 2025-10 to 2026-10 30 at 63%. Coin groups: A 72 at 61%, B 70 at 66%. Random: 43% on 142. Raw: 142 at 63%.
   Conditions: risk percent with the sweep stop at most 0.455; New York PM session level more than 0.431 percent behind; the 15m turned within the last 10 candles.
195. **After London: London high or low break, previous week level more than 20.3 percent behind, Sunday, the Weekly turned more than 1 candles ago, 5m entry, stop past the 15m swing, 1.5R**
   142 trades, 63% won, +0.57R a trade. Years: 2022-10 to 2023-10 25 at 60%, 2023-10 to 2024-10 22 at 68%, 2024-10 to 2025-10 62 at 65%, 2025-10 to 2026-10 33 at 61%. Coin groups: A 75 at 65%, B 67 at 61%. Random: 44% on 142. Raw: 142 at 63%.
   Conditions: previous week level more than 20.3 percent behind; Sunday; the Weekly turned more than 1 candles ago.
196. **NY PM: NY AM high or low reversal, 5m EMA against the trade, the nearest level behind more than 0.414R away, previous 4H level more than 0.184 percent behind, 5m entry, stop past the sweep, 1.5R**
   150 trades, 63% won, +0.58R a trade. Years: 2022-10 to 2023-10 28 at 61%, 2023-10 to 2024-10 28 at 64%, 2024-10 to 2025-10 42 at 67%, 2025-10 to 2026-10 52 at 62%. Coin groups: A 55 at 64%, B 95 at 63%. Random: 47% on 150. Raw: 150 at 63%.
   Conditions: 5m EMA against the trade; the nearest level behind more than 0.414R away; previous 4H level more than 0.184 percent behind.
197. **NY AM: Asia high or low break, 1H ATR percent at most 0.472, the 4H turned within the last 8 candles, inside an S/R channel 4H: no, 5m entry, stop past the pullback, 1.5R**
   120 trades, 63% won, +0.59R a trade. Years: 2022-10 to 2023-10 45 at 60%, 2023-10 to 2024-10 17 at 65%, 2024-10 to 2025-10 19 at 74%, 2025-10 to 2026-10 39 at 62%. Coin groups: A 84 at 60%, B 36 at 72%. Random: 40% on 120. Raw: 120 at 63%.
   Conditions: 1H ATR percent at most 0.472; the 4H turned within the last 8 candles; inside an S/R channel 4H: no.
198. **NY AM: Asia high or low break, Asia session level more than 1.73 percent ahead, previous week level within 5.3 percent ahead, order block 4H more than 2.06 percent ahead, 5m entry, stop past the 15m swing, 1.5R**
   120 trades, 63% won, +0.48R a trade. Years: 2022-10 to 2023-10 36 at 61%, 2023-10 to 2024-10 36 at 61%, 2024-10 to 2025-10 31 at 61%, 2025-10 to 2026-10 17 at 76%. Coin groups: A 72 at 67%, B 48 at 58%. Random: 42% on 120. Raw: 120 at 63%.
   Conditions: Asia session level more than 1.73 percent ahead; previous week level within 5.3 percent ahead; order block 4H more than 2.06 percent ahead.
199. **After NY PM: NY PM high or low break, the order block 5m ahead at most 0.0365 percent tall, 5m ATR percent more than 0.179, Asia session level within 4.02 percent behind, 15m entry, stop past the zone, 1.5R**
   120 trades, 63% won, +0.51R a trade. Years: 2022-10 to 2023-10 20 at 70%, 2023-10 to 2024-10 28 at 61%, 2024-10 to 2025-10 39 at 62%, 2025-10 to 2026-10 33 at 64%. Coin groups: A 35 at 66%, B 85 at 62%. Random: 43% on 120. Raw: 120 at 63%.
   Conditions: the order block 5m ahead at most 0.0365 percent tall; 5m ATR percent more than 0.179; Asia session level within 4.02 percent behind.
200. **NY PM: NY AM high or low break, Wednesday, quick no, equal highs or lows 15m distance ahead present, 15m entry, stop past the 15m swing, 1.5R**
   120 trades, 63% won, +0.48R a trade. Years: 2022-10 to 2023-10 39 at 64%, 2023-10 to 2024-10 32 at 66%, 2024-10 to 2025-10 26 at 62%, 2025-10 to 2026-10 23 at 61%. Coin groups: A 70 at 60%, B 50 at 68%. Random: 42% on 120. Raw: 120 at 63%.
   Conditions: Wednesday; quick no; equal highs or lows 15m distance ahead present.
201. **After NY PM: NY PM high or low reversal, sweep stop in ATRs at most 2.39, New York PM session level more than 1.12 percent behind, 5m RSI at least 5.29 against the trade, 5m entry, stop past the sweep, 1.5R**
   188 trades, 63% won, +0.58R a trade. Years: 2022-10 to 2023-10 37 at 65%, 2023-10 to 2024-10 56 at 61%, 2024-10 to 2025-10 55 at 62%, 2025-10 to 2026-10 40 at 68%. Coin groups: A 96 at 62%, B 92 at 64%. Random: 46% on 188. Raw: 188 at 63%.
   Conditions: sweep stop in ATRs at most 2.39; New York PM session level more than 1.12 percent behind; 5m RSI at least 5.29 against the trade.
202. **After NY PM: NY AM high or low break, the nearest level ahead at most 0.312R away, 1H swing with the trade, the order block 4H ahead at most 3.25 percent tall, 5m entry, stop past the 15m swing, 1.5R**
   128 trades, 63% won, +0.48R a trade. Years: 2022-10 to 2023-10 23 at 61%, 2023-10 to 2024-10 41 at 66%, 2024-10 to 2025-10 29 at 62%, 2025-10 to 2026-10 35 at 63%. Coin groups: A 95 at 65%, B 33 at 58%. Random: 40% on 128. Raw: 129 at 64%.
   Conditions: the nearest level ahead at most 0.312R away; 1H swing with the trade; the order block 4H ahead at most 3.25 percent tall.
203. **NY midday: NY AM high or low break, S/R channel 4H more than 10.2 percent ahead, the order block 5m behind at most 0.284 percent tall, order block 4H within 18.2 percent ahead, 15m entry, stop past the zone, 1.5R**
   128 trades, 63% won, +0.55R a trade. Years: 2022-10 to 2023-10 28 at 61%, 2023-10 to 2024-10 43 at 63%, 2024-10 to 2025-10 31 at 68%, 2025-10 to 2026-10 26 at 62%. Coin groups: A 71 at 61%, B 57 at 67%. Random: 48% on 128. Raw: 129 at 64%.
   Conditions: S/R channel 4H more than 10.2 percent ahead; the order block 5m behind at most 0.284 percent tall; order block 4H within 18.2 percent ahead.
204. **After London: London high or low reversal, sweep stop in ATRs at most 1.8, London session level more than 0.52 percent behind, the order block 1H ahead at most 2.3 percent tall, 5m entry, stop past the sweep, 1.5R**
   166 trades, 63% won, +0.58R a trade. Years: 2022-10 to 2023-10 21 at 62%, 2023-10 to 2024-10 55 at 65%, 2024-10 to 2025-10 55 at 62%, 2025-10 to 2026-10 35 at 63%. Coin groups: A 72 at 60%, B 94 at 66%. Random: 39% on 166. Raw: 166 at 63%.
   Conditions: sweep stop in ATRs at most 1.8; London session level more than 0.52 percent behind; the order block 1H ahead at most 2.3 percent tall.
205. **NY midday: NY AM high or low break, Thursday, S/R channel 4H more than 5.67 percent behind, FVG 4H within 4.54 percent behind, 15m entry, stop past the pullback, 1.5R**
   166 trades, 63% won, +0.58R a trade. Years: 2022-10 to 2023-10 39 at 67%, 2023-10 to 2024-10 37 at 62%, 2024-10 to 2025-10 52 at 63%, 2025-10 to 2026-10 38 at 61%. Coin groups: A 85 at 62%, B 81 at 64%. Random: 41% on 166. Raw: 166 at 63%.
   Conditions: Thursday; S/R channel 4H more than 5.67 percent behind; FVG 4H within 4.54 percent behind.
206. **After NY PM: NY PM high or low reversal, risk percent with the sweep stop at most 0.559, New York PM session level more than 0.558 percent behind, sweep stop in ATRs at most 3.05, 5m entry, stop past the sweep, 1.5R**
   234 trades, 63% won, +0.58R a trade. Years: 2022-10 to 2023-10 54 at 65%, 2023-10 to 2024-10 50 at 66%, 2024-10 to 2025-10 69 at 62%, 2025-10 to 2026-10 61 at 61%. Coin groups: A 128 at 67%, B 106 at 58%. Random: 42% on 234. Raw: 234 at 63%.
   Conditions: risk percent with the sweep stop at most 0.559; New York PM session level more than 0.558 percent behind; sweep stop in ATRs at most 3.05.
207. **After NY PM: NY PM high or low reversal, sweep stop in ATRs at most 2.39, 5m EMA against the trade, shallow no, 5m entry, stop past the sweep, 1.5R**
   302 trades, 63% won, +0.58R a trade. Years: 2022-10 to 2023-10 70 at 60%, 2023-10 to 2024-10 75 at 64%, 2024-10 to 2025-10 74 at 62%, 2025-10 to 2026-10 83 at 66%. Coin groups: A 129 at 64%, B 173 at 63%. Random: 40% on 302. Raw: 302 at 63%.
   Conditions: sweep stop in ATRs at most 2.39; 5m EMA against the trade; shallow no.
208. **After NY PM: NY PM high or low reversal, sweep stop in ATRs at most 2.71, 5m EMA against the trade, the take at most 30 minutes after the window opened, 5m entry, stop past the sweep, 1.5R**
   253 trades, 63% won, +0.58R a trade. Years: 2022-10 to 2023-10 52 at 63%, 2023-10 to 2024-10 67 at 61%, 2024-10 to 2025-10 68 at 62%, 2025-10 to 2026-10 66 at 67%. Coin groups: A 104 at 65%, B 149 at 62%. Random: 42% on 253. Raw: 253 at 63%.
   Conditions: sweep stop in ATRs at most 2.71; 5m EMA against the trade; the take at most 30 minutes after the window opened.
209. **NY midday: NY AM high or low break, Friday, order block 1H within 0.698 percent behind, order block 5m within 2.01 percent ahead, 5m entry, stop past the pullback, 1.5R**
   136 trades, 63% won, +0.56R a trade. Years: 2022-10 to 2023-10 47 at 68%, 2023-10 to 2024-10 23 at 61%, 2024-10 to 2025-10 36 at 61%, 2025-10 to 2026-10 30 at 60%. Coin groups: A 97 at 60%, B 39 at 72%. Random: 41% on 136. Raw: 136 at 63%.
   Conditions: Friday; order block 1H within 0.698 percent behind; order block 5m within 2.01 percent ahead.
210. **NY midday: London high or low break, Thursday, New York AM session level more than 1.71 percent behind, 4H RSI with the trade by more than 0.322, 5m entry, stop past the 15m swing, 1.5R**
   136 trades, 63% won, +0.43R a trade. Years: 2022-10 to 2023-10 32 at 62%, 2023-10 to 2024-10 22 at 64%, 2024-10 to 2025-10 51 at 65%, 2025-10 to 2026-10 31 at 61%. Coin groups: A 89 at 64%, B 47 at 62%. Random: 48% on 136. Raw: 136 at 63%.
   Conditions: Thursday; New York AM session level more than 1.71 percent behind; 4H RSI with the trade by more than 0.322.
211. **NY PM: NY AM high or low break, Wednesday, the order block 4H ahead more than 1.82 percent tall, the order block 4H behind more than 0.8 percent tall, 5m entry, stop past the 15m swing, 1.5R**
   193 trades, 63% won, +0.54R a trade. Years: 2022-10 to 2023-10 62 at 61%, 2023-10 to 2024-10 52 at 67%, 2024-10 to 2025-10 52 at 62%, 2025-10 to 2026-10 27 at 63%. Coin groups: A 109 at 65%, B 84 at 61%. Random: 52% on 193. Raw: 193 at 63%.
   Conditions: Wednesday; the order block 4H ahead more than 1.82 percent tall; the order block 4H behind more than 0.8 percent tall.
212. **London: Asia high or low break, 15m relative volume at most 0.0674, the order block 5m ahead more than 0.281 percent tall, the take at most 100 minutes after the window opened, 5m entry, stop past the 15m swing, 1.5R**
   125 trades, 63% won, +0.51R a trade. Years: 2022-10 to 2023-10 30 at 63%, 2023-10 to 2024-10 34 at 62%, 2024-10 to 2025-10 31 at 61%, 2025-10 to 2026-10 30 at 67%. Coin groups: A 54 at 72%, B 71 at 56%. Random: 39% on 125. Raw: 126 at 63%.
   Conditions: 15m relative volume at most 0.0674; the order block 5m ahead more than 0.281 percent tall; the take at most 100 minutes after the window opened.
213. **NY AM: Asia high or low break, the order block 5m behind at most 0.231 percent tall, 5m RSI not more than 14.2 with the trade, the 4H turned within the last 17 candles, 5m entry, stop past the zone, 1.5R**
   125 trades, 63% won, +0.55R a trade. Years: 2022-10 to 2023-10 26 at 62%, 2023-10 to 2024-10 40 at 60%, 2024-10 to 2025-10 25 at 60%, 2025-10 to 2026-10 34 at 71%. Coin groups: A 58 at 57%, B 67 at 69%. Random: 45% on 125. Raw: 125 at 63%.
   Conditions: the order block 5m behind at most 0.231 percent tall; 5m RSI not more than 14.2 with the trade; the 4H turned within the last 17 candles.
214. **NY PM: London high or low reversal, Asia session level within 0.597 percent behind, the Daily turned within the last 5 candles, the order block 5m behind at most 0.517 percent tall, 15m entry, stop past the zone, 1.5R**
   133 trades, 63% won, +0.43R a trade. Years: 2022-10 to 2023-10 41 at 61%, 2023-10 to 2024-10 31 at 68%, 2024-10 to 2025-10 24 at 62%, 2025-10 to 2026-10 37 at 62%. Coin groups: A 95 at 65%, B 38 at 58%. Random: 45% on 133. Raw: 133 at 63%.
   Conditions: Asia session level within 0.597 percent behind; the Daily turned within the last 5 candles; the order block 5m behind at most 0.517 percent tall.
215. **NY midday: NY AM high or low break, 4H RSI with the trade by more than 17.4, order block 4H more than 12.8 percent behind, the order block 1H behind at most 1.34 percent tall, 15m entry, stop past the pullback, 1.5R**
   133 trades, 63% won, +0.57R a trade. Years: 2022-10 to 2023-10 30 at 63%, 2023-10 to 2024-10 27 at 63%, 2024-10 to 2025-10 46 at 65%, 2025-10 to 2026-10 30 at 60%. Coin groups: A 74 at 62%, B 59 at 64%. Random: 42% on 133. Raw: 133 at 63%.
   Conditions: 4H RSI with the trade by more than 17.4; order block 4H more than 12.8 percent behind; the order block 1H behind at most 1.34 percent tall.
216. **NY PM: NY AM high or low break, Wednesday, S/R channel 4H within 2.1 percent behind, the 4H turned within the last 25 candles, 15m entry, stop past the 15m swing, 1.5R**
   133 trades, 63% won, +0.50R a trade. Years: 2022-10 to 2023-10 46 at 61%, 2023-10 to 2024-10 31 at 71%, 2024-10 to 2025-10 30 at 60%, 2025-10 to 2026-10 26 at 62%. Coin groups: A 86 at 60%, B 47 at 68%. Random: 48% on 133. Raw: 133 at 63%.
   Conditions: Wednesday; S/R channel 4H within 2.1 percent behind; the 4H turned within the last 25 candles.
217. **NY AM: London high or low break, Friday, Liquidity Swings 1H distance behind present, 15m RSI with the trade by more than 7.98, 5m entry, stop past the zone, 1.5R**
   141 trades, 63% won, +0.54R a trade. Years: 2022-10 to 2023-10 37 at 65%, 2023-10 to 2024-10 42 at 62%, 2024-10 to 2025-10 30 at 60%, 2025-10 to 2026-10 32 at 66%. Coin groups: A 95 at 59%, B 46 at 72%. Random: 42% on 141. Raw: 141 at 63%. Folded 1 near copies.
   Conditions: Friday; Liquidity Swings 1H distance behind present; 15m RSI with the trade by more than 7.98.
218. **NY midday: NY AM high or low reversal, position in the swing leg at most 0.00696, Saturday, Daily swing against the trade, 5m entry, stop past the sweep, 1.5R**
   122 trades, 63% won, +0.58R a trade. Years: 2022-10 to 2023-10 25 at 64%, 2023-10 to 2024-10 42 at 62%, 2024-10 to 2025-10 29 at 62%, 2025-10 to 2026-10 26 at 65%. Coin groups: A 71 at 66%, B 51 at 59%. Random: 35% on 122. Raw: 122 at 63%.
   Conditions: position in the swing leg at most 0.00696; Saturday; Daily swing against the trade.
219. **NY PM: NY AM high or low break, S/R channel 4H within 1.73 percent ahead, order block 4H more than 8.89 percent behind, order block 5m more than 1.14 percent behind, 15m entry, stop past the pullback, 1.5R**
   122 trades, 63% won, +0.58R a trade. Years: 2022-10 to 2023-10 34 at 62%, 2023-10 to 2024-10 33 at 61%, 2024-10 to 2025-10 35 at 69%, 2025-10 to 2026-10 20 at 60%. Coin groups: A 47 at 57%, B 75 at 67%. Random: 36% on 122. Raw: 122 at 63%.
   Conditions: S/R channel 4H within 1.73 percent ahead; order block 4H more than 8.89 percent behind; order block 5m more than 1.14 percent behind.
220. **NY AM: 5m structure break, buy or sell, Monday, nearest level behind in R more than 0.425, 1H swing with the trade, stop past the swing leg, 1.5R**
   130 trades, 63% won, +0.58R a trade. Years: 2022-10 to 2023-10 39 at 62%, 2023-10 to 2024-10 34 at 65%, 2024-10 to 2025-10 24 at 62%, 2025-10 to 2026-10 33 at 64%. Coin groups: A 80 at 61%, B 50 at 66%. Random: 43% on 130. Raw: 137 at 64%.
   Conditions: Monday; nearest level behind in R more than 0.425; 1H swing with the trade.
221. **NY midday: NY AM high or low break, Friday, rejected no, 15m relative volume at most 1.99, 15m entry, stop past the 15m swing, 1.5R**
   130 trades, 63% won, +0.46R a trade. Years: 2022-10 to 2023-10 38 at 61%, 2023-10 to 2024-10 30 at 60%, 2024-10 to 2025-10 22 at 64%, 2025-10 to 2026-10 40 at 68%. Coin groups: A 80 at 65%, B 50 at 60%. Random: 45% on 130. Raw: 130 at 63%.
   Conditions: Friday; rejected no; 15m relative volume at most 1.99.
222. **After London: London high or low reversal, risk percent with the sweep stop at most 0.248, 5m RSI at least 7.67 against the trade, the order block 5m ahead at most 0.057 percent tall, 5m entry, stop past the sweep, 1.5R**
   176 trades, 63% won, +0.58R a trade. Years: 2022-10 to 2023-10 64 at 66%, 2023-10 to 2024-10 36 at 61%, 2024-10 to 2025-10 38 at 61%, 2025-10 to 2026-10 38 at 63%. Coin groups: A 115 at 65%, B 61 at 59%. Random: 43% on 176. Raw: 176 at 63%.
   Conditions: risk percent with the sweep stop at most 0.248; 5m RSI at least 7.67 against the trade; the order block 5m ahead at most 0.057 percent tall.
223. **NY midday: NY AM high or low reversal, equal highs or lows 1H within 6.11 percent ahead, Liquidity Swings 1H more than 4.83 percent behind, New York AM session level within 1.52 percent behind, 15m entry, stop past the sweep, 1.5R**
   138 trades, 63% won, +0.56R a trade. Years: 2022-10 to 2023-10 28 at 71%, 2023-10 to 2024-10 39 at 62%, 2024-10 to 2025-10 28 at 61%, 2025-10 to 2026-10 43 at 60%. Coin groups: A 94 at 62%, B 44 at 66%. Random: 35% on 138. Raw: 138 at 63%.
   Conditions: equal highs or lows 1H within 6.11 percent ahead; Liquidity Swings 1H more than 4.83 percent behind; New York AM session level within 1.52 percent behind.
224. **NY AM: London high or low break, Monday, 15m relative volume more than 2.6, refContinued no, 15m entry, stop past the pullback, 1.5R**
   138 trades, 63% won, +0.56R a trade. Years: 2022-10 to 2023-10 34 at 65%, 2023-10 to 2024-10 21 at 62%, 2024-10 to 2025-10 38 at 61%, 2025-10 to 2026-10 45 at 64%. Coin groups: A 98 at 62%, B 40 at 65%. Random: 36% on 138. Raw: 138 at 63%.
   Conditions: Monday; 15m relative volume more than 2.6; refContinued no.
225. **NY PM: London high or low break, Friday, 4H RSI with the trade by more than 9.12, FVG 5m within 0.914 percent behind, 5m entry, stop past the pullback, 1.5R**
   127 trades, 63% won, +0.57R a trade. Years: 2022-10 to 2023-10 36 at 61%, 2023-10 to 2024-10 22 at 64%, 2024-10 to 2025-10 35 at 60%, 2025-10 to 2026-10 34 at 68%. Coin groups: A 79 at 59%, B 48 at 69%. Random: 45% on 127. Raw: 127 at 63%.
   Conditions: Friday; 4H RSI with the trade by more than 9.12; FVG 5m within 0.914 percent behind.
226. **After NY PM: NY PM high or low break, 15m RSI with the trade by more than 12.4, the confirmation at most 50 minutes after the window opened, equal highs or lows 5m more than 5.15 percent behind, 5m entry, stop past the 15m swing, 1.5R**
   162 trades, 63% won, +0.47R a trade. Years: 2022-10 to 2023-10 40 at 65%, 2023-10 to 2024-10 40 at 62%, 2024-10 to 2025-10 36 at 64%, 2025-10 to 2026-10 46 at 61%. Coin groups: A 102 at 66%, B 60 at 58%. Random: 48% on 162. Raw: 163 at 63%.
   Conditions: 15m RSI with the trade by more than 12.4; the confirmation at most 50 minutes after the window opened; equal highs or lows 5m more than 5.15 percent behind.
227. **NY PM: NY AM high or low break, Wednesday, S/R channel 4H within 3.49 percent behind, S/R channel 1H more than 0.709 percent behind, 15m entry, stop past the 15m swing, 1.5R**
   135 trades, 63% won, +0.54R a trade. Years: 2022-10 to 2023-10 44 at 64%, 2023-10 to 2024-10 32 at 66%, 2024-10 to 2025-10 39 at 62%, 2025-10 to 2026-10 20 at 60%. Coin groups: A 86 at 63%, B 49 at 63%. Random: 39% on 135. Raw: 135 at 63%.
   Conditions: Wednesday; S/R channel 4H within 3.49 percent behind; S/R channel 1H more than 0.709 percent behind.
228. **After NY PM: NY PM high or low reversal, position in the previous day's range toward the trade at most -0.179, Monday, previous 4H level behind taken: yes, 15m entry, stop past the zone, 1.5R**
   170 trades, 63% won, +0.45R a trade. Years: 2022-10 to 2023-10 35 at 60%, 2023-10 to 2024-10 50 at 60%, 2024-10 to 2025-10 52 at 67%, 2025-10 to 2026-10 33 at 64%. Coin groups: A 102 at 65%, B 68 at 60%. Random: 40% on 170. Raw: 170 at 63%.
   Conditions: position in the previous day's range toward the trade at most -0.179; Monday; previous 4H level behind taken: yes.
229. **London: Asia high or low break, 4H RSI with the trade by more than 9.98, previous week level within 9.77 percent behind, equal highs or lows 15m more than 6.25 percent ahead, 5m entry, stop past the 15m swing, 1.5R**
   143 trades, 63% won, +0.53R a trade. Years: 2022-10 to 2023-10 35 at 60%, 2023-10 to 2024-10 37 at 65%, 2024-10 to 2025-10 26 at 69%, 2025-10 to 2026-10 45 at 60%. Coin groups: A 97 at 61%, B 46 at 67%. Random: 41% on 143. Raw: 145 at 63%.
   Conditions: 4H RSI with the trade by more than 9.98; previous week level within 9.77 percent behind; equal highs or lows 15m more than 6.25 percent ahead.
230. **After NY PM: NY AM high or low break, position in the swing leg at most 0.0039, the FVG 5m behind at most 0.174 percent tall, Asia session level within 3.07 percent ahead, 5m entry, stop past the zone, 1.5R**
   143 trades, 63% won, +0.56R a trade. Years: 2022-10 to 2023-10 45 at 60%, 2023-10 to 2024-10 34 at 68%, 2024-10 to 2025-10 23 at 65%, 2025-10 to 2026-10 41 at 61%. Coin groups: A 98 at 61%, B 45 at 67%. Random: 36% on 143. Raw: 144 at 63%.
   Conditions: position in the swing leg at most 0.0039; the FVG 5m behind at most 0.174 percent tall; Asia session level within 3.07 percent ahead.
231. **After NY PM: NY AM high or low break, London session level within 0.754 percent behind, previous day level more than 3.76 percent behind, the FVG 1H ahead at most 1.47 percent tall, 15m entry, stop past the 15m swing, 1.5R**
   151 trades, 63% won, +0.56R a trade. Years: 2022-10 to 2023-10 25 at 60%, 2023-10 to 2024-10 46 at 63%, 2024-10 to 2025-10 38 at 61%, 2025-10 to 2026-10 42 at 67%. Coin groups: A 98 at 64%, B 53 at 60%. Random: 49% on 151. Raw: 151 at 63%.
   Conditions: London session level within 0.754 percent behind; previous day level more than 3.76 percent behind; the FVG 1H ahead at most 1.47 percent tall.
232. **NY midday: NY AM high or low break, Friday, New York AM session level within 0.205 percent ahead, equal highs or lows 5m more than 6.53 percent ahead, 5m entry, stop past the zone, 1.5R**
   132 trades, 63% won, +0.51R a trade. Years: 2022-10 to 2023-10 46 at 63%, 2023-10 to 2024-10 28 at 61%, 2024-10 to 2025-10 30 at 63%, 2025-10 to 2026-10 28 at 64%. Coin groups: A 76 at 58%, B 56 at 70%. Random: 41% on 132. Raw: 132 at 63%.
   Conditions: Friday; New York AM session level within 0.205 percent ahead; equal highs or lows 5m more than 6.53 percent ahead.
233. **After NY PM: NY AM high or low reversal, 5m RSI at least 11.6 against the trade, sweep stop in ATRs at most 2.89, the FVG 5m ahead at most 0.34 percent tall, 5m entry, stop past the sweep, 1.5R**
   237 trades, 63% won, +0.57R a trade. Years: 2022-10 to 2023-10 57 at 68%, 2023-10 to 2024-10 56 at 61%, 2024-10 to 2025-10 69 at 61%, 2025-10 to 2026-10 55 at 62%. Coin groups: A 147 at 63%, B 90 at 63%. Random: 42% on 237. Raw: 237 at 63%.
   Conditions: 5m RSI at least 11.6 against the trade; sweep stop in ATRs at most 2.89; the FVG 5m ahead at most 0.34 percent tall.
234. **After NY PM: NY PM high or low reversal, sweep stop in ATRs at most 3.05, 5m RSI at least 10.1 against the trade, S/R channel 15m within 0.581 percent ahead, 5m entry, stop past the sweep, 1.5R**
   245 trades, 63% won, +0.57R a trade. Years: 2022-10 to 2023-10 66 at 65%, 2023-10 to 2024-10 55 at 60%, 2024-10 to 2025-10 62 at 63%, 2025-10 to 2026-10 62 at 63%. Coin groups: A 137 at 62%, B 108 at 64%. Random: 44% on 245. Raw: 245 at 63%.
   Conditions: sweep stop in ATRs at most 3.05; 5m RSI at least 10.1 against the trade; S/R channel 15m within 0.581 percent ahead.
235. **London: Asia high or low reversal, position in the previous day's range toward the trade more than 0.925, previous 4H level more than 0.627 percent ahead, zoneOb no, 15m entry, stop past the 15m swing, 1.5R**
   175 trades, 63% won, +0.51R a trade. Years: 2022-10 to 2023-10 34 at 62%, 2023-10 to 2024-10 55 at 64%, 2024-10 to 2025-10 47 at 62%, 2025-10 to 2026-10 39 at 64%. Coin groups: A 98 at 58%, B 77 at 69%. Random: 41% on 175. Raw: 176 at 63%.
   Conditions: position in the previous day's range toward the trade more than 0.925; previous 4H level more than 0.627 percent ahead; zoneOb no.
236. **After NY PM: NY PM high or low reversal, Sunday, position in the previous day's range toward the trade more than 1.13, Asia session level within 1.41 percent ahead, 15m entry, stop past the sweep, 1.5R**
   140 trades, 63% won, +0.59R a trade. Years: 2022-10 to 2023-10 28 at 61%, 2023-10 to 2024-10 32 at 66%, 2024-10 to 2025-10 30 at 60%, 2025-10 to 2026-10 50 at 64%. Coin groups: A 74 at 57%, B 66 at 70%. Random: 39% on 140. Raw: 140 at 63%.
   Conditions: Sunday; position in the previous day's range toward the trade more than 1.13; Asia session level within 1.41 percent ahead.
237. **After NY PM: NY PM high or low reversal, sweep stop in ATRs at most 2.71, 5m RSI at least 10.1 against the trade, premium no, 5m entry, stop past the sweep, 1.5R**
   199 trades, 63% won, +0.57R a trade. Years: 2022-10 to 2023-10 43 at 63%, 2023-10 to 2024-10 48 at 60%, 2024-10 to 2025-10 58 at 62%, 2025-10 to 2026-10 50 at 66%. Coin groups: A 113 at 65%, B 86 at 59%. Random: 41% on 199. Raw: 199 at 63%.
   Conditions: sweep stop in ATRs at most 2.71; 5m RSI at least 10.1 against the trade; premium no.
238. **NY AM: London high or low break, order block 4H within 0.685 percent behind, order block 1H more than 0.711 percent ahead, 1H ATR percent at most 1.37, 15m entry, stop past the zone, 1.5R**
   121 trades, 63% won, +0.56R a trade. Years: 2022-10 to 2023-10 28 at 61%, 2023-10 to 2024-10 26 at 65%, 2024-10 to 2025-10 23 at 65%, 2025-10 to 2026-10 44 at 61%. Coin groups: A 83 at 59%, B 38 at 71%. Random: 50% on 121. Raw: 122 at 62%.
   Conditions: order block 4H within 0.685 percent behind; order block 1H more than 0.711 percent ahead; 1H ATR percent at most 1.37.
239. **After NY PM: NY AM high or low reversal, 5m RSI at least 11.6 against the trade, risk percent with the sweep stop at most 0.432, the FVG 5m behind more than 0.257 percent tall, 5m entry, stop past the sweep, 1.5R**
   121 trades, 63% won, +0.57R a trade. Years: 2022-10 to 2023-10 33 at 67%, 2023-10 to 2024-10 30 at 60%, 2024-10 to 2025-10 26 at 62%, 2025-10 to 2026-10 32 at 62%. Coin groups: A 63 at 62%, B 58 at 64%. Random: 37% on 121. Raw: 121 at 63%.
   Conditions: 5m RSI at least 11.6 against the trade; risk percent with the sweep stop at most 0.432; the FVG 5m behind more than 0.257 percent tall.
240. **NY PM: NY AM high or low break, Wednesday, the order block 4H behind at most 2.49 percent tall, equal highs or lows 15m more than 13.1 percent ahead, 15m entry, stop past the 15m swing, 1.5R**
   121 trades, 63% won, +0.56R a trade. Years: 2022-10 to 2023-10 45 at 60%, 2023-10 to 2024-10 33 at 67%, 2024-10 to 2025-10 25 at 64%, 2025-10 to 2026-10 18 at 61%. Coin groups: A 77 at 64%, B 44 at 61%. Random: 42% on 121. Raw: 121 at 63%.
   Conditions: Wednesday; the order block 4H behind at most 2.49 percent tall; equal highs or lows 15m more than 13.1 percent ahead.
241. **NY midday: London high or low reversal, position in the swing leg at most 0.026, S/R channel 4H more than 3.84 percent ahead, the reference range percent at most 1.63, 5m entry, stop past the zone, 1.5R**
   129 trades, 63% won, +0.48R a trade. Years: 2022-10 to 2023-10 23 at 61%, 2023-10 to 2024-10 34 at 68%, 2024-10 to 2025-10 35 at 60%, 2025-10 to 2026-10 37 at 62%. Coin groups: A 76 at 64%, B 53 at 60%. Random: 50% on 129. Raw: 129 at 63%.
   Conditions: position in the swing leg at most 0.026; S/R channel 4H more than 3.84 percent ahead; the reference range percent at most 1.63.
242. **After London: London high or low reversal, London level ahead taken: yes, Sunday, 5m ATR percent more than 0.0809, 15m entry, stop past the sweep, 1.5R**
   129 trades, 63% won, +0.57R a trade. Years: 2022-10 to 2023-10 24 at 62%, 2023-10 to 2024-10 33 at 61%, 2024-10 to 2025-10 18 at 61%, 2025-10 to 2026-10 54 at 65%. Coin groups: A 62 at 56%, B 67 at 69%. Random: 40% on 129. Raw: 129 at 63%.
   Conditions: London level ahead taken: yes; Sunday; 5m ATR percent more than 0.0809.
243. **After NY PM: NY AM high or low break, S/R channel 15m within 0.251 percent ahead, previous day level more than 2.44 percent behind, the FVG 1H ahead at most 1.64 percent tall, 5m entry, stop past the zone, 1.5R**
   137 trades, 63% won, +0.56R a trade. Years: 2022-10 to 2023-10 29 at 62%, 2023-10 to 2024-10 39 at 62%, 2024-10 to 2025-10 29 at 62%, 2025-10 to 2026-10 40 at 65%. Coin groups: A 86 at 63%, B 51 at 63%. Random: 41% on 137. Raw: 138 at 63%.
   Conditions: S/R channel 15m within 0.251 percent ahead; previous day level more than 2.44 percent behind; the FVG 1H ahead at most 1.64 percent tall.
244. **After London: Asia high or low reversal, sweep stop in ATRs at most 3.33, 15m RSI at least 22.2 against the trade, S/R channel 1H within 1.21 percent ahead, 5m entry, stop past the sweep, 1.5R**
   185 trades, 63% won, +0.57R a trade. Years: 2022-10 to 2023-10 47 at 62%, 2023-10 to 2024-10 30 at 60%, 2024-10 to 2025-10 53 at 64%, 2025-10 to 2026-10 55 at 64%. Coin groups: A 105 at 64%, B 80 at 61%. Random: 39% on 185. Raw: 185 at 63%.
   Conditions: sweep stop in ATRs at most 3.33; 15m RSI at least 22.2 against the trade; S/R channel 1H within 1.21 percent ahead.
245. **NY PM: London high or low break, disp yes, equal highs or lows 15m more than 11.4 percent behind, the Daily turned more than 1 candles ago, 5m entry, stop past the 15m swing, 1.5R**
   126 trades, 63% won, +0.43R a trade. Years: 2022-10 to 2023-10 47 at 62%, 2023-10 to 2024-10 34 at 65%, 2024-10 to 2025-10 21 at 62%, 2025-10 to 2026-10 24 at 62%. Coin groups: A 81 at 63%, B 45 at 62%. Random: 37% on 126. Raw: 127 at 63%.
   Conditions: disp yes; equal highs or lows 15m more than 11.4 percent behind; the Daily turned more than 1 candles ago.
246. **After NY PM: NY AM high or low break, position in the swing leg at most 0, the FVG 5m behind at most 0.209 percent tall, the FVG 4H ahead more than 0.545 percent tall, 5m entry, stop past the zone, 1.5R**
   126 trades, 63% won, +0.54R a trade. Years: 2022-10 to 2023-10 37 at 65%, 2023-10 to 2024-10 35 at 63%, 2024-10 to 2025-10 20 at 60%, 2025-10 to 2026-10 34 at 62%. Coin groups: A 73 at 62%, B 53 at 64%. Random: 46% on 126. Raw: 126 at 63%.
   Conditions: position in the swing leg at most 0; the FVG 5m behind at most 0.209 percent tall; the FVG 4H ahead more than 0.545 percent tall.
247. **After London: London high or low reversal, position in the swing leg at most 0.00456, 15m RSI with the trade by more than 8.53, equal highs or lows 15m more than 5.62 percent ahead, 15m entry, stop past the sweep, 1.5R**
   134 trades, 63% won, +0.57R a trade. Years: 2022-10 to 2023-10 41 at 61%, 2023-10 to 2024-10 29 at 62%, 2024-10 to 2025-10 34 at 65%, 2025-10 to 2026-10 30 at 63%. Coin groups: A 83 at 60%, B 51 at 67%. Random: 41% on 134. Raw: 134 at 63%.
   Conditions: position in the swing leg at most 0.00456; 15m RSI with the trade by more than 8.53; equal highs or lows 15m more than 5.62 percent ahead.
248. **After NY PM: NY AM high or low reversal, Monday, previous week level within 5.17 percent behind, previous day level more than 1.24 percent ahead, 15m entry, stop past the zone, 1.5R**
   166 trades, 63% won, +0.45R a trade. Years: 2022-10 to 2023-10 25 at 60%, 2023-10 to 2024-10 64 at 62%, 2024-10 to 2025-10 44 at 64%, 2025-10 to 2026-10 33 at 64%. Coin groups: A 96 at 62%, B 70 at 63%. Random: 42% on 166. Raw: 166 at 63%.
   Conditions: Monday; previous week level within 5.17 percent behind; previous day level more than 1.24 percent ahead.
249. **After London: London high or low reversal, the nearest level behind more than 0.793R away, 5m RSI at least 7.67 against the trade, order block 1H within 3.76 percent behind, 5m entry, stop past the sweep, 1.5R**
   182 trades, 63% won, +0.57R a trade. Years: 2022-10 to 2023-10 45 at 60%, 2023-10 to 2024-10 49 at 63%, 2024-10 to 2025-10 50 at 60%, 2025-10 to 2026-10 38 at 68%. Coin groups: A 95 at 69%, B 87 at 55%. Random: 42% on 182. Raw: 182 at 63%.
   Conditions: the nearest level behind more than 0.793R away; 5m RSI at least 7.67 against the trade; order block 1H within 3.76 percent behind.
250. **After London: Asia high or low break, 1H relative volume at most 0.12, Liquidity Swings 1H within 3.3 percent ahead, 5m ATR percent at most 0.175, 5m entry, stop past the pullback, 1.5R**
   123 trades, 63% won, +0.57R a trade. Years: 2022-10 to 2023-10 39 at 64%, 2023-10 to 2024-10 24 at 67%, 2024-10 to 2025-10 25 at 60%, 2025-10 to 2026-10 35 at 60%. Coin groups: A 89 at 61%, B 34 at 68%. Random: 42% on 123. Raw: 123 at 63%.
   Conditions: 1H relative volume at most 0.12; Liquidity Swings 1H within 3.3 percent ahead; 5m ATR percent at most 0.175.
251. **After NY PM: NY PM high or low break, risk percent with the sweep stop more than 0.39, 4H RSI not more than 3.47 against the trade, 15m RSI with the trade by more than 8.66, 5m entry, stop past the 15m swing, 1.5R**
   123 trades, 63% won, +0.48R a trade. Years: 2022-10 to 2023-10 21 at 62%, 2023-10 to 2024-10 36 at 64%, 2024-10 to 2025-10 26 at 62%, 2025-10 to 2026-10 40 at 62%. Coin groups: A 91 at 65%, B 32 at 56%. Random: 33% on 123. Raw: 123 at 63%.
   Conditions: risk percent with the sweep stop more than 0.39; 4H RSI not more than 3.47 against the trade; 15m RSI with the trade by more than 8.66.
252. **NY midday: London high or low reversal, position in the swing leg at most 0.026, S/R channel 15m more than 0.739 percent behind, S/R channel 4H distance ahead present, 5m entry, stop past the zone, 1.5R**
   131 trades, 63% won, +0.49R a trade. Years: 2022-10 to 2023-10 21 at 67%, 2023-10 to 2024-10 43 at 63%, 2024-10 to 2025-10 35 at 60%, 2025-10 to 2026-10 32 at 62%. Coin groups: A 73 at 63%, B 58 at 62%. Random: 46% on 131. Raw: 131 at 63%.
   Conditions: position in the swing leg at most 0.026; S/R channel 15m more than 0.739 percent behind; S/R channel 4H distance ahead present.
253. **NY midday: London high or low reversal, position in the swing leg at most 0.026, htfLevel no, S/R channel 15m more than 0.412 percent behind, 5m entry, stop past the zone, 1.5R**
   131 trades, 63% won, +0.51R a trade. Years: 2022-10 to 2023-10 18 at 61%, 2023-10 to 2024-10 38 at 61%, 2024-10 to 2025-10 34 at 62%, 2025-10 to 2026-10 41 at 66%. Coin groups: A 73 at 68%, B 58 at 55%. Random: 42% on 131. Raw: 131 at 63%.
   Conditions: position in the swing leg at most 0.026; htfLevel no; S/R channel 15m more than 0.412 percent behind.
254. **NY midday: London high or low break, Thursday, New York AM session level more than 0.434 percent ahead, 4H ATR percent at most 2.3, 5m entry, stop past the 15m swing, 1.5R**
   131 trades, 63% won, +0.41R a trade. Years: 2022-10 to 2023-10 42 at 62%, 2023-10 to 2024-10 25 at 60%, 2024-10 to 2025-10 34 at 65%, 2025-10 to 2026-10 30 at 63%. Coin groups: A 91 at 66%, B 40 at 55%. Random: 42% on 131. Raw: 131 at 63%.
   Conditions: Thursday; New York AM session level more than 0.434 percent ahead; 4H ATR percent at most 2.3.
255. **After London: London high or low break, order block 5m more than 4.72 percent behind, S/R channel 4H within 1.85 percent behind, order block 5m within 5.17 percent ahead, 15m entry, stop past the pullback, 1.5R**
   131 trades, 63% won, +0.56R a trade. Years: 2022-10 to 2023-10 31 at 61%, 2023-10 to 2024-10 38 at 61%, 2024-10 to 2025-10 39 at 64%, 2025-10 to 2026-10 23 at 65%. Coin groups: A 32 at 66%, B 99 at 62%. Random: 52% on 131. Raw: 131 at 63%.
   Conditions: order block 5m more than 4.72 percent behind; S/R channel 4H within 1.85 percent behind; order block 5m within 5.17 percent ahead.
256. **After London: London high or low reversal, sweep stop in ATRs at most 3.2, 5m RSI at least 10.7 against the trade, FVG 4H within 5.62 percent ahead, 5m entry, stop past the sweep, 1.5R**
   548 trades, 63% won, +0.57R a trade. Years: 2022-10 to 2023-10 121 at 61%, 2023-10 to 2024-10 135 at 66%, 2024-10 to 2025-10 141 at 62%, 2025-10 to 2026-10 151 at 62%. Coin groups: A 303 at 62%, B 245 at 64%. Random: 39% on 548. Raw: 548 at 63%.
   Conditions: sweep stop in ATRs at most 3.2; 5m RSI at least 10.7 against the trade; FVG 4H within 5.62 percent ahead.
257. **After London: London high or low reversal, risk percent with the sweep stop at most 0.647, 5m RSI at least 10.7 against the trade, Liquidity Swings 1H within 3.83 percent ahead, 5m entry, stop past the sweep, 1.5R**
   139 trades, 63% won, +0.56R a trade. Years: 2022-10 to 2023-10 41 at 61%, 2023-10 to 2024-10 28 at 61%, 2024-10 to 2025-10 30 at 63%, 2025-10 to 2026-10 40 at 65%. Coin groups: A 94 at 64%, B 45 at 60%. Random: 47% on 139. Raw: 139 at 63%.
   Conditions: risk percent with the sweep stop at most 0.647; 5m RSI at least 10.7 against the trade; Liquidity Swings 1H within 3.83 percent ahead.
258. **NY midday: NY AM high or low break, Friday, the confirmation more than 100 minutes after the window opened, previous 4H level within 0.503 percent ahead, 5m entry, stop past the pullback, 1.5R**
   139 trades, 63% won, +0.56R a trade. Years: 2022-10 to 2023-10 50 at 64%, 2023-10 to 2024-10 26 at 62%, 2024-10 to 2025-10 31 at 61%, 2025-10 to 2026-10 32 at 62%. Coin groups: A 94 at 59%, B 45 at 71%. Random: 47% on 139. Raw: 139 at 63%.
   Conditions: Friday; the confirmation more than 100 minutes after the window opened; previous 4H level within 0.503 percent ahead.
259. **After NY PM: NY PM high or low reversal, Sunday, the 1H turned within the last 1 candles, 4H RSI not more than 1.51 against the trade, 15m entry, stop past the sweep, 1.5R**
   139 trades, 63% won, +0.56R a trade. Years: 2022-10 to 2023-10 25 at 60%, 2023-10 to 2024-10 30 at 67%, 2024-10 to 2025-10 28 at 64%, 2025-10 to 2026-10 56 at 61%. Coin groups: A 92 at 64%, B 47 at 60%. Random: 41% on 139. Raw: 139 at 63%.
   Conditions: Sunday; the 1H turned within the last 1 candles; 4H RSI not more than 1.51 against the trade.
260. **NY PM: NY AM high or low break, Wednesday, 4H relative volume more than 1.28, equal highs or lows 15m more than 2.87 percent behind, 5m entry, stop past the 15m swing, 1.5R**
   147 trades, 63% won, +0.48R a trade. Years: 2022-10 to 2023-10 49 at 61%, 2023-10 to 2024-10 38 at 66%, 2024-10 to 2025-10 35 at 60%, 2025-10 to 2026-10 25 at 64%. Coin groups: A 92 at 65%, B 55 at 58%. Random: 44% on 147. Raw: 147 at 63%.
   Conditions: Wednesday; 4H relative volume more than 1.28; equal highs or lows 15m more than 2.87 percent behind.
261. **NY PM: NY AM high or low break, Wednesday, previous day level more than 4.36 percent behind, FVG 4H more than 1.2 percent behind, 5m entry, stop past the 15m swing, 1.5R**
   147 trades, 63% won, +0.53R a trade. Years: 2022-10 to 2023-10 38 at 63%, 2023-10 to 2024-10 44 at 66%, 2024-10 to 2025-10 40 at 60%, 2025-10 to 2026-10 25 at 60%. Coin groups: A 94 at 64%, B 53 at 60%. Random: 37% on 147. Raw: 147 at 63%.
   Conditions: Wednesday; previous day level more than 4.36 percent behind; FVG 4H more than 1.2 percent behind.
262. **After London: London high or low reversal, sweep stop in ATRs at most 1.8, 5m EMA against the trade, order block 1H within 3.76 percent behind, 5m entry, stop past the sweep, 1.5R**
   203 trades, 63% won, +0.56R a trade. Years: 2022-10 to 2023-10 40 at 65%, 2023-10 to 2024-10 53 at 60%, 2024-10 to 2025-10 52 at 62%, 2025-10 to 2026-10 58 at 64%. Coin groups: A 88 at 61%, B 115 at 63%. Random: 43% on 203. Raw: 203 at 63%.
   Conditions: sweep stop in ATRs at most 1.8; 5m EMA against the trade; order block 1H within 3.76 percent behind.
263. **After London: London high or low reversal, risk percent with the sweep stop at most 0.335, London session level more than 0.304 percent behind, the 4H turned within the last 26 candles, 5m entry, stop past the sweep, 1.5R**
   232 trades, 62% won, +0.56R a trade. Years: 2022-10 to 2023-10 59 at 61%, 2023-10 to 2024-10 54 at 69%, 2024-10 to 2025-10 59 at 61%, 2025-10 to 2026-10 60 at 60%. Coin groups: A 129 at 58%, B 103 at 68%. Random: 41% on 232. Raw: 232 at 62%.
   Conditions: risk percent with the sweep stop at most 0.335; London session level more than 0.304 percent behind; the 4H turned within the last 26 candles.
264. **After London: London high or low reversal, sweep stop in ATRs at most 2.51, 5m EMA against the trade, the FVG 5m behind more than 0.459 percent tall, 5m entry, stop past the sweep, 1.5R**
   208 trades, 62% won, +0.56R a trade. Years: 2022-10 to 2023-10 30 at 70%, 2023-10 to 2024-10 49 at 61%, 2024-10 to 2025-10 66 at 61%, 2025-10 to 2026-10 63 at 62%. Coin groups: A 51 at 75%, B 157 at 59%. Random: 44% on 208. Raw: 208 at 62%.
   Conditions: sweep stop in ATRs at most 2.51; 5m EMA against the trade; the FVG 5m behind more than 0.459 percent tall.
265. **NY PM: NY AM high or low reversal, 5m EMA against the trade, sweep stop in ATRs at most 1.64, the FVG 5m behind more than 0.168 percent tall, 5m entry, stop past the sweep, 1.5R**
   184 trades, 62% won, +0.56R a trade. Years: 2022-10 to 2023-10 27 at 74%, 2023-10 to 2024-10 39 at 62%, 2024-10 to 2025-10 48 at 60%, 2025-10 to 2026-10 70 at 60%. Coin groups: A 65 at 60%, B 119 at 64%. Random: 38% on 184. Raw: 184 at 62%.
   Conditions: 5m EMA against the trade; sweep stop in ATRs at most 1.64; the FVG 5m behind more than 0.168 percent tall.
266. **NY midday: NY AM high or low break, Friday, rejected no, FVG 1H more than 0.35 percent ahead, 5m entry, stop past the 15m swing, 1.5R**
   168 trades, 62% won, +0.45R a trade. Years: 2022-10 to 2023-10 50 at 62%, 2023-10 to 2024-10 37 at 62%, 2024-10 to 2025-10 36 at 61%, 2025-10 to 2026-10 45 at 64%. Coin groups: A 113 at 63%, B 55 at 62%. Random: 38% on 168. Raw: 168 at 62%.
   Conditions: Friday; rejected no; FVG 1H more than 0.35 percent ahead.
267. **After London: London high or low reversal, risk percent with the sweep stop at most 0.8, London session level more than 0.711 percent behind, 4H relative volume more than 0.803, 5m entry, stop past the sweep, 1.5R**
   144 trades, 62% won, +0.56R a trade. Years: 2022-10 to 2023-10 30 at 60%, 2023-10 to 2024-10 34 at 65%, 2024-10 to 2025-10 42 at 64%, 2025-10 to 2026-10 38 at 61%. Coin groups: A 78 at 64%, B 66 at 61%. Random: 40% on 144. Raw: 144 at 62%.
   Conditions: risk percent with the sweep stop at most 0.8; London session level more than 0.711 percent behind; 4H relative volume more than 0.803.
268. **NY midday: London high or low break, New York AM session level more than 2.16 percent behind, S/R channel 4H within 2.13 percent behind, order block 4H within 10.2 percent behind, 5m entry, stop past the 15m swing, 1.5R**
   136 trades, 62% won, +0.32R a trade. Years: 2022-10 to 2023-10 29 at 62%, 2023-10 to 2024-10 30 at 60%, 2024-10 to 2025-10 36 at 61%, 2025-10 to 2026-10 41 at 66%. Coin groups: A 89 at 62%, B 47 at 64%. Random: 43% on 136. Raw: 139 at 63%.
   Conditions: New York AM session level more than 2.16 percent behind; S/R channel 4H within 2.13 percent behind; order block 4H within 10.2 percent behind.
269. **NY midday: NY AM high or low reversal, Liquidity Swings 15m within 3.08 percent ahead, S/R channel 15m more than 0.924 percent ahead, S/R channel 15m more than 0.454 percent behind, 15m entry, stop past the zone, 1.5R**
   136 trades, 62% won, +0.42R a trade. Years: 2022-10 to 2023-10 37 at 68%, 2023-10 to 2024-10 31 at 61%, 2024-10 to 2025-10 33 at 61%, 2025-10 to 2026-10 35 at 60%. Coin groups: A 92 at 65%, B 44 at 57%. Random: 40% on 136. Raw: 136 at 62%.
   Conditions: Liquidity Swings 15m within 3.08 percent ahead; S/R channel 15m more than 0.924 percent ahead; S/R channel 15m more than 0.454 percent behind.
270. **After London: Asia high reversal, the FVG 5m ahead more than 0.639 percent tall, the order block 4H behind more than 2.61 percent tall, 5m entry, stop past the 15m swing, 1.5R**
   136 trades, 62% won, +0.52R a trade. Years: 2022-10 to 2023-10 22 at 64%, 2023-10 to 2024-10 33 at 61%, 2024-10 to 2025-10 44 at 64%, 2025-10 to 2026-10 37 at 62%. Coin groups: A 35 at 57%, B 101 at 64%. Random: 45% on 134. Raw: 137 at 62%.
   Conditions: the FVG 5m ahead more than 0.639 percent tall; sell; the order block 4H behind more than 2.61 percent tall.
271. **London: Asia high or low break, no equal highs or lows 1H ahead, 1H RSI with the trade by more than 10.1, takesP4 no, 15m entry, stop past the zone, 1.5R**
   128 trades, 62% won, +0.51R a trade. Years: 2022-10 to 2023-10 21 at 67%, 2023-10 to 2024-10 20 at 65%, 2024-10 to 2025-10 45 at 60%, 2025-10 to 2026-10 42 at 62%. Coin groups: A 41 at 56%, B 87 at 66%. Random: 42% on 128. Raw: 128 at 62%.
   Conditions: no equal highs or lows 1H ahead; 1H RSI with the trade by more than 10.1; takesP4 no.
272. **NY AM: London high or low reversal, equal highs or lows 15m within 1.45 percent ahead, previous week level within 7.2 percent ahead, order block 1H within 2.06 percent ahead, 5m entry, stop past the zone, 1.5R**
   120 trades, 62% won, +0.45R a trade. Years: 2022-10 to 2023-10 38 at 61%, 2023-10 to 2024-10 20 at 60%, 2024-10 to 2025-10 20 at 65%, 2025-10 to 2026-10 42 at 64%. Coin groups: A 100 at 62%, B 20 at 65%. Random: 48% on 120. Raw: 121 at 63%.
   Conditions: equal highs or lows 15m within 1.45 percent ahead; previous week level within 7.2 percent ahead; order block 1H within 2.06 percent ahead.
273. **After NY PM: NY PM high or low reversal, the nearest level ahead more than 0.899R away, FVG 4H within 0.367 percent behind, the order block 1H ahead more than 0.514 percent tall, 5m entry, stop past the sweep, 1.5R**
   120 trades, 62% won, +0.56R a trade. Years: 2022-10 to 2023-10 24 at 62%, 2023-10 to 2024-10 35 at 60%, 2024-10 to 2025-10 23 at 70%, 2025-10 to 2026-10 38 at 61%. Coin groups: A 76 at 61%, B 44 at 66%. Random: 41% on 120. Raw: 120 at 62%.
   Conditions: the nearest level ahead more than 0.899R away; FVG 4H within 0.367 percent behind; the order block 1H ahead more than 0.514 percent tall.
274. **After NY PM: NY AM high or low reversal, the take more than 80 minutes after the window opened, previous day level within 1.54 percent ahead, S/R channel 15m within 0.552 percent ahead, 15m entry, stop past the sweep, 1.5R**
   120 trades, 62% won, +0.55R a trade. Years: 2022-10 to 2023-10 23 at 70%, 2023-10 to 2024-10 33 at 61%, 2024-10 to 2025-10 26 at 62%, 2025-10 to 2026-10 38 at 61%. Coin groups: A 86 at 63%, B 34 at 62%. Random: 42% on 120. Raw: 120 at 62%.
   Conditions: the take more than 80 minutes after the window opened; previous day level within 1.54 percent ahead; S/R channel 15m within 0.552 percent ahead.
275. **After London: Asia high or low break, 15m relative volume more than 7.58, previous day level within 1.65 percent ahead, the order block 5m behind more than 0.047 percent tall, 15m entry, stop past the zone, 1.5R**
   120 trades, 62% won, +0.53R a trade. Years: 2022-10 to 2023-10 28 at 61%, 2023-10 to 2024-10 28 at 61%, 2024-10 to 2025-10 24 at 67%, 2025-10 to 2026-10 40 at 62%. Coin groups: A 80 at 65%, B 40 at 57%. Random: 38% on 120. Raw: 120 at 62%.
   Conditions: 15m relative volume more than 7.58; previous day level within 1.65 percent ahead; the order block 5m behind more than 0.047 percent tall.
276. **After London: Asia high or low reversal, sweep stop in ATRs at most 2.25, 15m RSI at least 22.2 against the trade, the FVG 5m ahead at most 0.497 percent tall, 5m entry, stop past the sweep, 1.5R**
   165 trades, 62% won, +0.56R a trade. Years: 2022-10 to 2023-10 31 at 65%, 2023-10 to 2024-10 30 at 60%, 2024-10 to 2025-10 59 at 64%, 2025-10 to 2026-10 45 at 60%. Coin groups: A 100 at 61%, B 65 at 65%. Random: 36% on 165. Raw: 165 at 62%.
   Conditions: sweep stop in ATRs at most 2.25; 15m RSI at least 22.2 against the trade; the FVG 5m ahead at most 0.497 percent tall.
277. **NY AM: London high or low break, clearPath yes, the 5m turned within the last 3 candles, equal highs or lows 15m more than 7.12 percent ahead, 15m entry, stop past the pullback, 1.5R**
   149 trades, 62% won, +0.56R a trade. Years: 2022-10 to 2023-10 25 at 60%, 2023-10 to 2024-10 42 at 64%, 2024-10 to 2025-10 56 at 62%, 2025-10 to 2026-10 26 at 62%. Coin groups: A 61 at 69%, B 88 at 58%. Random: 46% on 149. Raw: 149 at 62%.
   Conditions: clearPath yes; the 5m turned within the last 3 candles; equal highs or lows 15m more than 7.12 percent ahead.
278. **After London: Asia high or low break, position in the previous day's range toward the trade more than 1.78, the FVG 4H behind at most 0.914 percent tall, 5m relative volume more than 0.139, 15m entry, stop past the 15m swing, 1.5R**
   133 trades, 62% won, +0.49R a trade. Years: 2022-10 to 2023-10 26 at 62%, 2023-10 to 2024-10 32 at 66%, 2024-10 to 2025-10 30 at 60%, 2025-10 to 2026-10 45 at 62%. Coin groups: A 92 at 64%, B 41 at 59%. Random: 40% on 133. Raw: 136 at 63%.
   Conditions: position in the previous day's range toward the trade more than 1.78; the FVG 4H behind at most 0.914 percent tall; 5m relative volume more than 0.139.
279. **After NY PM: NY AM high or low break, 4H relative volume more than 1.87, S/R channel 1H within 1.5 percent ahead, zoneFvg no, 5m entry, stop past the 15m swing, 1.5R**
   133 trades, 62% won, +0.43R a trade. Years: 2022-10 to 2023-10 39 at 62%, 2023-10 to 2024-10 25 at 60%, 2024-10 to 2025-10 33 at 64%, 2025-10 to 2026-10 36 at 64%. Coin groups: A 80 at 62%, B 53 at 62%. Random: 44% on 133. Raw: 134 at 62%.
   Conditions: 4H relative volume more than 1.87; S/R channel 1H within 1.5 percent ahead; zoneFvg no.
280. **London: Asia high or low reversal, position in the previous day's range toward the trade more than 1.38, the FVG 1H behind more than 0.651 percent tall, Asia session level more than 0.632 percent ahead, 15m entry, stop past the zone, 1.5R**
   125 trades, 62% won, +0.47R a trade. Years: 2022-10 to 2023-10 31 at 61%, 2023-10 to 2024-10 40 at 60%, 2024-10 to 2025-10 21 at 62%, 2025-10 to 2026-10 33 at 67%. Coin groups: A 67 at 55%, B 58 at 71%. Random: 43% on 125. Raw: 125 at 62%.
   Conditions: position in the previous day's range toward the trade more than 1.38; the FVG 1H behind more than 0.651 percent tall; Asia session level more than 0.632 percent ahead.
281. **After London: Asia high or low reversal, sweep stop in ATRs at most 1.88, 5m RSI at least 8.95 against the trade, S/R channel 4H within 3.18 percent behind, 5m entry, stop past the sweep, 1.5R**
   234 trades, 62% won, +0.56R a trade. Years: 2022-10 to 2023-10 49 at 67%, 2023-10 to 2024-10 54 at 63%, 2024-10 to 2025-10 58 at 60%, 2025-10 to 2026-10 73 at 60%. Coin groups: A 124 at 60%, B 110 at 65%. Random: 40% on 234. Raw: 234 at 62%.
   Conditions: sweep stop in ATRs at most 1.88; 5m RSI at least 8.95 against the trade; S/R channel 4H within 3.18 percent behind.
282. **After London: London high or low reversal, sweep stop in ATRs at most 1.8, 5m EMA against the trade, equal highs or lows 15m within 27.8 percent behind, 5m entry, stop past the sweep, 1.5R**
   202 trades, 62% won, +0.56R a trade. Years: 2022-10 to 2023-10 40 at 65%, 2023-10 to 2024-10 52 at 62%, 2024-10 to 2025-10 53 at 62%, 2025-10 to 2026-10 57 at 61%. Coin groups: A 89 at 56%, B 113 at 67%. Random: 40% on 202. Raw: 202 at 62%.
   Conditions: sweep stop in ATRs at most 1.8; 5m EMA against the trade; equal highs or lows 15m within 27.8 percent behind.
283. **After London: London high or low reversal, sweep stop in ATRs at most 1.8, 5m EMA against the trade, FVG 1H more than 0.91 percent ahead, 5m entry, stop past the sweep, 1.5R**
   247 trades, 62% won, +0.56R a trade. Years: 2022-10 to 2023-10 37 at 65%, 2023-10 to 2024-10 66 at 62%, 2024-10 to 2025-10 68 at 63%, 2025-10 to 2026-10 76 at 61%. Coin groups: A 94 at 60%, B 153 at 64%. Random: 37% on 247. Raw: 247 at 62%.
   Conditions: sweep stop in ATRs at most 1.8; 5m EMA against the trade; FVG 1H more than 0.91 percent ahead.
284. **NY AM: 5m structure break, buy or sell, 1H RSI on the trade's side more than 14, 5m RSI on the trade's side at most 7.07, previous week level distance behind at most 21.2, stop past the swing leg, 1.5R**
   162 trades, 62% won, +0.56R a trade. Years: 2022-10 to 2023-10 52 at 63%, 2023-10 to 2024-10 24 at 67%, 2024-10 to 2025-10 38 at 61%, 2025-10 to 2026-10 48 at 60%. Coin groups: A 97 at 64%, B 65 at 60%. Random: 49% on 162. Raw: 172 at 62%.
   Conditions: 1H RSI on the trade's side more than 14; 5m RSI on the trade's side at most 7.07; previous week level distance behind at most 21.2.
285. **NY AM: London high or low break, order block 4H within 2.12 percent ahead, the FVG 4H ahead more than 1.52 percent tall, the reference range percent more than 0.679, 5m entry, stop past the zone, 1.5R**
   146 trades, 62% won, +0.54R a trade. Years: 2022-10 to 2023-10 27 at 63%, 2023-10 to 2024-10 44 at 61%, 2024-10 to 2025-10 35 at 66%, 2025-10 to 2026-10 40 at 60%. Coin groups: A 83 at 63%, B 63 at 62%. Random: 44% on 146. Raw: 146 at 62%.
   Conditions: order block 4H within 2.12 percent ahead; the FVG 4H ahead more than 1.52 percent tall; the reference range percent more than 0.679.
286. **NY PM: NY AM high or low break, Wednesday, equal highs or lows 5m more than 3.1 percent behind, 1H RSI not more than 3.17 with the trade, 5m entry, stop past the 15m swing, 2R**
   146 trades, 62% won, +0.72R a trade. Years: 2022-10 to 2023-10 55 at 60%, 2023-10 to 2024-10 32 at 62%, 2024-10 to 2025-10 30 at 60%, 2025-10 to 2026-10 29 at 69%. Coin groups: A 86 at 60%, B 60 at 65%. Random: 40% on 146. Raw: 146 at 62%.
   Conditions: Wednesday; equal highs or lows 5m more than 3.1 percent behind; 1H RSI not more than 3.17 with the trade.
287. **NY PM: NY AM high or low break, Wednesday, 5m relative volume at most 1.09, topDownAgainst no, 15m entry, stop past the 15m swing, 1.5R**
   183 trades, 62% won, +0.49R a trade. Years: 2022-10 to 2023-10 49 at 61%, 2023-10 to 2024-10 54 at 63%, 2024-10 to 2025-10 37 at 62%, 2025-10 to 2026-10 43 at 63%. Coin groups: A 113 at 58%, B 70 at 69%. Random: 43% on 183. Raw: 183 at 62%.
   Conditions: Wednesday; 5m relative volume at most 1.09; topDownAgainst no.
288. **After London: Asia high or low reversal, risk percent with the sweep stop at most 0.476, London session level more than 0.613 percent behind, the 15m turned within the last 9 candles, 5m entry, stop past the sweep, 1.5R**
   122 trades, 62% won, +0.56R a trade. Years: 2022-10 to 2023-10 20 at 60%, 2023-10 to 2024-10 28 at 61%, 2024-10 to 2025-10 38 at 63%, 2025-10 to 2026-10 36 at 64%. Coin groups: A 56 at 55%, B 66 at 68%. Random: 35% on 122. Raw: 122 at 62%.
   Conditions: risk percent with the sweep stop at most 0.476; London session level more than 0.613 percent behind; the 15m turned within the last 9 candles.
289. **After NY PM: NY AM high or low break, position in the swing leg at most 0, Liquidity Swings 1H within 5.22 percent ahead, FVG 1H within 1.67 percent behind, 5m entry, stop past the zone, 1.5R**
   122 trades, 62% won, +0.53R a trade. Years: 2022-10 to 2023-10 33 at 61%, 2023-10 to 2024-10 36 at 61%, 2024-10 to 2025-10 17 at 71%, 2025-10 to 2026-10 36 at 61%. Coin groups: A 72 at 62%, B 50 at 62%. Random: 43% on 122. Raw: 122 at 62%.
   Conditions: position in the swing leg at most 0; Liquidity Swings 1H within 5.22 percent ahead; FVG 1H within 1.67 percent behind.
290. **NY midday: NY AM high or low break, Friday, the nearest level ahead more than 0.396R away, previous week level within 9.94 percent ahead, 5m entry, stop past the 15m swing, 1.5R**
   122 trades, 62% won, +0.44R a trade. Years: 2022-10 to 2023-10 37 at 62%, 2023-10 to 2024-10 25 at 64%, 2024-10 to 2025-10 26 at 62%, 2025-10 to 2026-10 34 at 62%. Coin groups: A 76 at 64%, B 46 at 59%. Random: 48% on 122. Raw: 122 at 62%.
   Conditions: Friday; the nearest level ahead more than 0.396R away; previous week level within 9.94 percent ahead.
291. **NY AM: Asia high or low break, no S/R channel 4H ahead, the 4H turned within the last 14 candles, order block 5m more than 0.17 percent behind, 5m entry, stop past the 15m swing, 1.5R**
   135 trades, 62% won, +0.47R a trade. Years: 2022-10 to 2023-10 34 at 65%, 2023-10 to 2024-10 28 at 61%, 2024-10 to 2025-10 33 at 61%, 2025-10 to 2026-10 40 at 62%. Coin groups: A 67 at 67%, B 68 at 57%. Random: 44% on 135. Raw: 136 at 62%.
   Conditions: no S/R channel 4H ahead; the 4H turned within the last 14 candles; order block 5m more than 0.17 percent behind.
292. **After London: London high or low break, position in the previous day's range toward the trade more than 1.76, the order block 1H behind at most 0.55 percent tall, the confirmation at most 90 minutes after the window opened, 15m entry, stop past the 15m swing, 1.5R**
   135 trades, 62% won, +0.47R a trade. Years: 2022-10 to 2023-10 45 at 60%, 2023-10 to 2024-10 43 at 65%, 2024-10 to 2025-10 25 at 60%, 2025-10 to 2026-10 22 at 64%. Coin groups: A 98 at 64%, B 37 at 57%. Random: 42% on 135. Raw: 135 at 62%.
   Conditions: position in the previous day's range toward the trade more than 1.76; the order block 1H behind at most 0.55 percent tall; the confirmation at most 90 minutes after the window opened.
293. **After London: London high or low reversal, sweep stop in ATRs at most 2.84, 15m RSI at least 19.9 against the trade, FVG 5m within 0.302 percent ahead, 5m entry, stop past the sweep, 1.5R**
   246 trades, 62% won, +0.55R a trade. Years: 2022-10 to 2023-10 50 at 60%, 2023-10 to 2024-10 54 at 61%, 2024-10 to 2025-10 74 at 65%, 2025-10 to 2026-10 68 at 62%. Coin groups: A 136 at 61%, B 110 at 64%. Random: 42% on 246. Raw: 246 at 62%.
   Conditions: sweep stop in ATRs at most 2.84; 15m RSI at least 19.9 against the trade; FVG 5m within 0.302 percent ahead.
294. **After NY PM: NY AM high or low reversal, Monday, position in the previous day's range toward the trade at most -0.501, position in the swing leg at most 0.855, 5m entry, stop past the 15m swing, 1.5R**
   214 trades, 62% won, +0.50R a trade. Years: 2022-10 to 2023-10 40 at 60%, 2023-10 to 2024-10 80 at 61%, 2024-10 to 2025-10 55 at 62%, 2025-10 to 2026-10 39 at 67%. Coin groups: A 130 at 62%, B 84 at 63%. Random: 36% on 207. Raw: 214 at 62%.
   Conditions: Monday; position in the previous day's range toward the trade at most -0.501; position in the swing leg at most 0.855.
295. **NY PM: NY AM high or low break, Wednesday, the order block 4H behind at most 2.05 percent tall, previous day level more than 0.87 percent ahead, 15m entry, stop past the 15m swing, 1.5R**
   177 trades, 62% won, +0.50R a trade. Years: 2022-10 to 2023-10 63 at 60%, 2023-10 to 2024-10 41 at 61%, 2024-10 to 2025-10 38 at 61%, 2025-10 to 2026-10 35 at 69%. Coin groups: A 109 at 57%, B 68 at 71%. Random: 46% on 177. Raw: 177 at 62%.
   Conditions: Wednesday; the order block 4H behind at most 2.05 percent tall; previous day level more than 0.87 percent ahead.
296. **After NY PM: NY AM high or low break, position in the swing leg at most 0, London session level within 0.595 percent ahead, S/R channel 15m distance ahead present, 5m entry, stop past the zone, 1.5R**
   140 trades, 62% won, +0.50R a trade. Years: 2022-10 to 2023-10 39 at 62%, 2023-10 to 2024-10 42 at 64%, 2024-10 to 2025-10 25 at 60%, 2025-10 to 2026-10 34 at 62%. Coin groups: A 67 at 66%, B 73 at 59%. Random: 45% on 140. Raw: 140 at 62%.
   Conditions: position in the swing leg at most 0; London session level within 0.595 percent ahead; S/R channel 15m distance ahead present.
297. **After London: Asia high or low reversal, risk percent with the sweep stop at most 0.476, 5m RSI at least 11.9 against the trade, FVG 1H more than 0.914 percent ahead, 5m entry, stop past the sweep, 1.5R**
   206 trades, 62% won, +0.55R a trade. Years: 2022-10 to 2023-10 42 at 64%, 2023-10 to 2024-10 51 at 61%, 2024-10 to 2025-10 49 at 63%, 2025-10 to 2026-10 64 at 61%. Coin groups: A 110 at 56%, B 96 at 69%. Random: 41% on 206. Raw: 206 at 62%.
   Conditions: risk percent with the sweep stop at most 0.476; 5m RSI at least 11.9 against the trade; FVG 1H more than 0.914 percent ahead.
298. **After NY PM: NY AM high or low break, at most 40 minutes into the window, New York AM session level more than 0.815 percent ahead, the FVG 1H behind more than 0.177 percent tall, 5m entry, stop past the 15m swing, 1.5R**
   132 trades, 62% won, +0.44R a trade. Years: 2022-10 to 2023-10 30 at 60%, 2023-10 to 2024-10 37 at 62%, 2024-10 to 2025-10 32 at 66%, 2025-10 to 2026-10 33 at 61%. Coin groups: A 72 at 62%, B 60 at 62%. Random: 45% on 132. Raw: 133 at 62%.
   Conditions: at most 40 minutes into the window; New York AM session level more than 0.815 percent ahead; the FVG 1H behind more than 0.177 percent tall.
299. **NY midday: NY AM high or low reversal, Liquidity Swings 1H within 1.51 percent ahead, inside an order block, the 1H turned within the last 23 candles, 5m entry, stop past the sweep, 1.5R**
   124 trades, 62% won, +0.55R a trade. Years: 2022-10 to 2023-10 40 at 62%, 2023-10 to 2024-10 21 at 62%, 2024-10 to 2025-10 25 at 64%, 2025-10 to 2026-10 38 at 61%. Coin groups: A 103 at 61%, B 21 at 67%. Random: 39% on 124. Raw: 124 at 62%.
   Conditions: Liquidity Swings 1H within 1.51 percent ahead; inside an order block; the 1H turned within the last 23 candles.
300. **After NY PM: NY PM high or low break, 15m RSI with the trade by more than 12.4, the confirmation at most 50 minutes after the window opened, the order block 1H behind more than 0.818 percent tall, 5m entry, stop past the 15m swing, 1.5R**
   124 trades, 62% won, +0.43R a trade. Years: 2022-10 to 2023-10 28 at 61%, 2023-10 to 2024-10 30 at 60%, 2024-10 to 2025-10 31 at 65%, 2025-10 to 2026-10 35 at 63%. Coin groups: A 73 at 63%, B 51 at 61%. Random: 38% on 124. Raw: 124 at 62%.
   Conditions: 15m RSI with the trade by more than 12.4; the confirmation at most 50 minutes after the window opened; the order block 1H behind more than 0.818 percent tall.
301. **London: Asia high or low break, Friday, 1H RSI with the trade by more than 9.29, the FVG 4H ahead more than 0.69 percent tall, 15m entry, stop past the 15m swing, 2R**
   124 trades, 62% won, +0.65R a trade. Years: 2022-10 to 2023-10 24 at 67%, 2023-10 to 2024-10 41 at 61%, 2024-10 to 2025-10 21 at 62%, 2025-10 to 2026-10 38 at 61%. Coin groups: A 83 at 64%, B 41 at 59%. Random: 35% on 124. Raw: 124 at 62%.
   Conditions: Friday; 1H RSI with the trade by more than 9.29; the FVG 4H ahead more than 0.69 percent tall.
302. **NY midday: NY AM high or low break, Friday, 4H ATR percent at most 1.67, Asia session level within 1.74 percent behind, 15m entry, stop past the pullback, 1.5R**
   145 trades, 62% won, +0.53R a trade. Years: 2022-10 to 2023-10 43 at 60%, 2023-10 to 2024-10 28 at 61%, 2024-10 to 2025-10 27 at 63%, 2025-10 to 2026-10 47 at 64%. Coin groups: A 95 at 60%, B 50 at 66%. Random: 39% on 145. Raw: 145 at 62%.
   Conditions: Friday; 4H ATR percent at most 1.67; Asia session level within 1.74 percent behind.
303. **After NY PM: NY AM high or low reversal, Sunday, 4H RSI with the trade by more than 5.8, zoneSr no, 5m entry, stop past the 15m swing, 1.5R**
   137 trades, 62% won, +0.49R a trade. Years: 2022-10 to 2023-10 30 at 63%, 2023-10 to 2024-10 16 at 62%, 2024-10 to 2025-10 42 at 62%, 2025-10 to 2026-10 49 at 61%. Coin groups: A 79 at 62%, B 58 at 62%. Random: 50% on 137. Raw: 137 at 62%.
   Conditions: Sunday; 4H RSI with the trade by more than 5.8; zoneSr no.
304. **After London: London high or low break, S/R channel 4H more than 9.5 percent ahead, order block 5m within 0.404 percent ahead, the order block 1H behind more than 0.55 percent tall, 15m entry, stop past the 15m swing, 1.5R**
   137 trades, 62% won, +0.54R a trade. Years: 2022-10 to 2023-10 18 at 61%, 2023-10 to 2024-10 32 at 66%, 2024-10 to 2025-10 42 at 62%, 2025-10 to 2026-10 45 at 60%. Coin groups: A 87 at 64%, B 50 at 58%. Random: 48% on 137. Raw: 137 at 62%.
   Conditions: S/R channel 4H more than 9.5 percent ahead; order block 5m within 0.404 percent ahead; the order block 1H behind more than 0.55 percent tall.
305. **After London: London high or low reversal, 15m RSI with the trade by more than 8.35, the order block 4H behind at most 1.1 percent tall, 5m swing bias with the trade, 15m entry, stop past the zone, 1.5R**
   129 trades, 62% won, +0.47R a trade. Years: 2022-10 to 2023-10 43 at 60%, 2023-10 to 2024-10 25 at 60%, 2024-10 to 2025-10 21 at 67%, 2025-10 to 2026-10 40 at 62%. Coin groups: A 99 at 61%, B 30 at 67%. Random: 47% on 129. Raw: 130 at 62%.
   Conditions: 15m RSI with the trade by more than 8.35; the order block 4H behind at most 1.1 percent tall; 5m swing bias with the trade.
306. **London: Asia high or low break, 5m relative volume at most 0.0575, 4H relative volume at most 0.266, previous week level more than 2.67 percent ahead, 5m entry, stop past the pullback, 1.5R**
   129 trades, 62% won, +0.55R a trade. Years: 2022-10 to 2023-10 30 at 63%, 2023-10 to 2024-10 33 at 61%, 2024-10 to 2025-10 36 at 61%, 2025-10 to 2026-10 30 at 63%. Coin groups: A 47 at 62%, B 82 at 62%. Random: 43% on 129. Raw: 129 at 62%.
   Conditions: 5m relative volume at most 0.0575; 4H relative volume at most 0.266; previous week level more than 2.67 percent ahead.
307. **After NY PM: NY AM high or low break, 4H relative volume at most 0.248, previous week level within 12.8 percent ahead, 1H RSI not more than 6.83 with the trade, 15m entry, stop past the 15m swing, 1.5R**
   121 trades, 62% won, +0.53R a trade. Years: 2022-10 to 2023-10 33 at 64%, 2023-10 to 2024-10 21 at 62%, 2024-10 to 2025-10 33 at 61%, 2025-10 to 2026-10 34 at 62%. Coin groups: A 60 at 63%, B 61 at 61%. Random: 45% on 121. Raw: 123 at 63%.
   Conditions: 4H relative volume at most 0.248; previous week level within 12.8 percent ahead; 1H RSI not more than 6.83 with the trade.
308. **After London: Asia high or low reversal, sweep stop in ATRs at most 1.88, equal highs or lows 1H within 3.13 percent ahead, the order block 4H ahead at most 2.83 percent tall, 5m entry, stop past the sweep, 1.5R**
   121 trades, 62% won, +0.55R a trade. Years: 2022-10 to 2023-10 28 at 61%, 2023-10 to 2024-10 26 at 65%, 2024-10 to 2025-10 17 at 65%, 2025-10 to 2026-10 50 at 60%. Coin groups: A 75 at 61%, B 46 at 63%. Random: 35% on 121. Raw: 121 at 62%.
   Conditions: sweep stop in ATRs at most 1.88; equal highs or lows 1H within 3.13 percent ahead; the order block 4H ahead at most 2.83 percent tall.
309. **After NY PM: NY AM high or low break, at most 40 minutes into the window, the Weekly turned more than 11 candles ago, previous day level more than 1.58 percent behind, 5m entry, stop past the 15m swing, 1.5R**
   121 trades, 62% won, +0.47R a trade. Years: 2022-10 to 2023-10 19 at 63%, 2023-10 to 2024-10 39 at 62%, 2024-10 to 2025-10 24 at 62%, 2025-10 to 2026-10 39 at 62%. Coin groups: A 89 at 62%, B 32 at 62%. Random: 44% on 121. Raw: 121 at 62%.
   Conditions: at most 40 minutes into the window; the Weekly turned more than 11 candles ago; previous day level more than 1.58 percent behind.
310. **After NY PM: NY PM high or low reversal, risk percent with the sweep stop at most 0.36, New York PM session level more than 0.33 percent behind, the confirmation at most 190 minutes after the window opened, 5m entry, stop past the sweep, 1.5R**
   192 trades, 62% won, +0.55R a trade. Years: 2022-10 to 2023-10 46 at 61%, 2023-10 to 2024-10 47 at 62%, 2024-10 to 2025-10 56 at 62%, 2025-10 to 2026-10 43 at 63%. Coin groups: A 107 at 60%, B 85 at 65%. Random: 42% on 192. Raw: 192 at 62%.
   Conditions: risk percent with the sweep stop at most 0.36; New York PM session level more than 0.33 percent behind; the confirmation at most 190 minutes after the window opened.
311. **NY midday: NY AM high or low reversal, order block 1H more than 9.79 percent behind, the Daily turned more than 7 candles ago, 15m internal with the trade, 15m entry, stop past the zone, 1.5R**
   142 trades, 62% won, +0.52R a trade. Years: 2022-10 to 2023-10 34 at 62%, 2023-10 to 2024-10 28 at 64%, 2024-10 to 2025-10 33 at 61%, 2025-10 to 2026-10 47 at 62%. Coin groups: A 80 at 56%, B 62 at 69%. Random: 49% on 142. Raw: 143 at 62%.
   Conditions: order block 1H more than 9.79 percent behind; the Daily turned more than 7 candles ago; 15m internal with the trade.
312. **After NY PM: NY AM high or low reversal, Monday, position in the previous day's range toward the trade at most 0.0833, S/R channel 1H within 1.64 percent behind, 5m entry, stop past the zone, 1.5R**
   163 trades, 62% won, +0.46R a trade. Years: 2022-10 to 2023-10 46 at 61%, 2023-10 to 2024-10 40 at 60%, 2024-10 to 2025-10 38 at 63%, 2025-10 to 2026-10 39 at 64%. Coin groups: A 91 at 64%, B 72 at 60%. Random: 40% on 163. Raw: 163 at 62%.
   Conditions: Monday; position in the previous day's range toward the trade at most 0.0833; S/R channel 1H within 1.64 percent behind.
313. **After London: London high or low reversal, S/R channel 1H more than 4.02 percent behind, 15m RSI not more than 3.93 against the trade, 4H relative volume at most 0.764, 5m entry, stop past the 15m swing, 1.5R**
   163 trades, 62% won, +0.53R a trade. Years: 2022-10 to 2023-10 30 at 60%, 2023-10 to 2024-10 55 at 64%, 2024-10 to 2025-10 47 at 62%, 2025-10 to 2026-10 31 at 61%. Coin groups: A 92 at 55%, B 71 at 70%. Random: 44% on 163. Raw: 163 at 62%.
   Conditions: S/R channel 1H more than 4.02 percent behind; 15m RSI not more than 3.93 against the trade; 4H relative volume at most 0.764.
314. **After NY PM: NY PM high or low break, FVG 4H within 0.87 percent behind, previous 4H level more than 1.93 percent behind, equal highs or lows 15m more than 4.81 percent behind, 5m entry, stop past the 15m swing, 1.5R**
   205 trades, 62% won, +0.38R a trade. Years: 2022-10 to 2023-10 58 at 64%, 2023-10 to 2024-10 58 at 62%, 2024-10 to 2025-10 45 at 60%, 2025-10 to 2026-10 44 at 61%. Coin groups: A 121 at 64%, B 84 at 60%. Random: 49% on 205. Raw: 206 at 62%.
   Conditions: FVG 4H within 0.87 percent behind; previous 4H level more than 1.93 percent behind; equal highs or lows 15m more than 4.81 percent behind.
315. **After NY PM: NY PM high or low reversal, risk percent with the sweep stop at most 0.27, New York PM session level more than 0.251 percent behind, the Weekly turned within the last 27 candles, 5m entry, stop past the sweep, 1.5R**
   155 trades, 62% won, +0.55R a trade. Years: 2022-10 to 2023-10 33 at 61%, 2023-10 to 2024-10 39 at 62%, 2024-10 to 2025-10 51 at 61%, 2025-10 to 2026-10 32 at 66%. Coin groups: A 76 at 62%, B 79 at 62%. Random: 35% on 155. Raw: 155 at 62%.
   Conditions: risk percent with the sweep stop at most 0.27; New York PM session level more than 0.251 percent behind; the Weekly turned within the last 27 candles.
316. **After London: Asia high or low break, position in the previous day's range toward the trade more than 1.78, the order block 1H behind at most 0.522 percent tall, the FVG 1H behind more than 0.178 percent tall, 15m entry, stop past the 15m swing, 1.5R**
   147 trades, 62% won, +0.41R a trade. Years: 2022-10 to 2023-10 50 at 62%, 2023-10 to 2024-10 40 at 60%, 2024-10 to 2025-10 24 at 67%, 2025-10 to 2026-10 33 at 61%. Coin groups: A 88 at 65%, B 59 at 58%. Random: 43% on 147. Raw: 150 at 61%.
   Conditions: position in the previous day's range toward the trade more than 1.78; the order block 1H behind at most 0.522 percent tall; the FVG 1H behind more than 0.178 percent tall.
317. **NY midday: NY AM high or low break, previous week level ahead taken: yes, 15m relative volume at most 0.0817, S/R channel 15m within 1.93 percent behind, 5m entry, stop past the 15m swing, 1.5R**
   126 trades, 62% won, +0.49R a trade. Years: 2022-10 to 2023-10 46 at 63%, 2023-10 to 2024-10 25 at 60%, 2024-10 to 2025-10 28 at 61%, 2025-10 to 2026-10 27 at 63%. Coin groups: A 52 at 63%, B 74 at 61%. Random: 43% on 126. Raw: 127 at 61%.
   Conditions: previous week level ahead taken: yes; 15m relative volume at most 0.0817; S/R channel 15m within 1.93 percent behind.
318. **NY midday: NY AM high or low break, Friday, 1H relative volume more than 1.23, the FVG 4H behind at most 1.22 percent tall, 5m entry, stop past the zone, 1.5R**
   126 trades, 62% won, +0.38R a trade. Years: 2022-10 to 2023-10 26 at 62%, 2023-10 to 2024-10 30 at 63%, 2024-10 to 2025-10 34 at 62%, 2025-10 to 2026-10 36 at 61%. Coin groups: A 88 at 60%, B 38 at 66%. Random: 40% on 126. Raw: 126 at 62%.
   Conditions: Friday; 1H relative volume more than 1.23; the FVG 4H behind at most 1.22 percent tall.
319. **NY PM: NY AM high or low break, Wednesday, FVG 1H within 1.45 percent behind, the order block 4H ahead more than 1.08 percent tall, 15m entry, stop past the 15m swing, 1.5R**
   160 trades, 62% won, +0.50R a trade. Years: 2022-10 to 2023-10 50 at 60%, 2023-10 to 2024-10 39 at 64%, 2024-10 to 2025-10 44 at 61%, 2025-10 to 2026-10 27 at 63%. Coin groups: A 107 at 57%, B 53 at 72%. Random: 46% on 160. Raw: 160 at 62%.
   Conditions: Wednesday; FVG 1H within 1.45 percent behind; the order block 4H ahead more than 1.08 percent tall.
320. **After NY PM: NY PM high or low reversal, risk percent with the sweep stop at most 0.36, the FVG 1H behind more than 2.31 percent tall, the 1H turned more than 6 candles ago, 5m entry, stop past the sweep, 1.5R**
   139 trades, 62% won, +0.55R a trade. Years: 2022-10 to 2023-10 34 at 62%, 2023-10 to 2024-10 43 at 60%, 2024-10 to 2025-10 34 at 65%, 2025-10 to 2026-10 28 at 61%. Coin groups: A 91 at 62%, B 48 at 62%. Random: 38% on 139. Raw: 139 at 62%.
   Conditions: risk percent with the sweep stop at most 0.36; the FVG 1H behind more than 2.31 percent tall; the 1H turned more than 6 candles ago.
321. **After NY PM: NY AM high or low reversal, Sunday, what the killzone before did nothing, New York PM session level more than 0.157 percent ahead, 15m entry, stop past the zone, 1.5R**
   139 trades, 62% won, +0.51R a trade. Years: 2022-10 to 2023-10 25 at 60%, 2023-10 to 2024-10 32 at 62%, 2024-10 to 2025-10 34 at 62%, 2025-10 to 2026-10 48 at 62%. Coin groups: A 87 at 60%, B 52 at 65%. Random: 42% on 139. Raw: 139 at 62%.
   Conditions: Sunday; what the killzone before did nothing; New York PM session level more than 0.157 percent ahead.
322. **After NY PM: NY AM high or low reversal, Sunday, London session level more than 2.05 percent ahead, equal highs or lows 5m more than 0.889 percent ahead, 15m entry, stop past the zone, 1.5R**
   152 trades, 62% won, +0.47R a trade. Years: 2022-10 to 2023-10 16 at 62%, 2023-10 to 2024-10 49 at 61%, 2024-10 to 2025-10 52 at 63%, 2025-10 to 2026-10 35 at 60%. Coin groups: A 76 at 61%, B 76 at 63%. Random: 47% on 152. Raw: 152 at 62%.
   Conditions: Sunday; London session level more than 2.05 percent ahead; equal highs or lows 5m more than 0.889 percent ahead.
323. **NY PM: NY AM high or low break, Wednesday, previous week level more than 4.78 percent behind, equal highs or lows 5m more than 7.79 percent behind, 15m entry, stop past the 15m swing, 1.5R**
   152 trades, 62% won, +0.51R a trade. Years: 2022-10 to 2023-10 50 at 62%, 2023-10 to 2024-10 39 at 62%, 2024-10 to 2025-10 38 at 63%, 2025-10 to 2026-10 25 at 60%. Coin groups: A 85 at 58%, B 67 at 67%. Random: 41% on 152. Raw: 152 at 62%.
   Conditions: Wednesday; previous week level more than 4.78 percent behind; equal highs or lows 5m more than 7.79 percent behind.
324. **NY midday: NY AM high or low break, Friday, 1H ATR percent at most 0.766, equal highs or lows 15m within 37.2 percent ahead, 5m entry, stop past the zone, 1.5R**
   131 trades, 62% won, +0.41R a trade. Years: 2022-10 to 2023-10 50 at 60%, 2023-10 to 2024-10 24 at 62%, 2024-10 to 2025-10 17 at 65%, 2025-10 to 2026-10 40 at 62%. Coin groups: A 98 at 60%, B 33 at 67%. Random: 44% on 131. Raw: 131 at 62%.
   Conditions: Friday; 1H ATR percent at most 0.766; equal highs or lows 15m within 37.2 percent ahead.
325. **After London: London high or low break, Liquidity Swings 1H within 1.07 percent ahead, the 5m turned more than 11 candles ago, Asia session level within 1.49 percent behind, 5m entry, stop past the 15m swing, 1.5R**
   131 trades, 62% won, +0.49R a trade. Years: 2022-10 to 2023-10 43 at 60%, 2023-10 to 2024-10 20 at 65%, 2024-10 to 2025-10 19 at 63%, 2025-10 to 2026-10 49 at 61%. Coin groups: A 106 at 62%, B 25 at 60%. Random: 41% on 131. Raw: 131 at 62%.
   Conditions: Liquidity Swings 1H within 1.07 percent ahead; the 5m turned more than 11 candles ago; Asia session level within 1.49 percent behind.
326. **After NY PM: NY AM high or low reversal, Monday, S/R channel 1H within 0.876 percent ahead, refContinued no, 15m entry, stop past the sweep, 1.5R**
   131 trades, 62% won, +0.52R a trade. Years: 2022-10 to 2023-10 29 at 66%, 2023-10 to 2024-10 25 at 60%, 2024-10 to 2025-10 46 at 61%, 2025-10 to 2026-10 31 at 61%. Coin groups: A 77 at 64%, B 54 at 59%. Random: 37% on 131. Raw: 131 at 62%.
   Conditions: Monday; S/R channel 1H within 0.876 percent ahead; refContinued no.
327. **NY midday: NY AM high or low break, Friday, the order block 5m ahead at most 0.0741 percent tall, the Daily turned within the last 17 candles, 15m entry, stop past the pullback, 1.5R**
   144 trades, 62% won, +0.51R a trade. Years: 2022-10 to 2023-10 38 at 61%, 2023-10 to 2024-10 30 at 60%, 2024-10 to 2025-10 41 at 63%, 2025-10 to 2026-10 35 at 63%. Coin groups: A 70 at 61%, B 74 at 62%. Random: 44% on 144. Raw: 144 at 62%.
   Conditions: Friday; the order block 5m ahead at most 0.0741 percent tall; the Daily turned within the last 17 candles.
328. **NY PM: NY AM high or low reversal, previous week level within 2.51 percent behind, London session level within 0.488 percent ahead, 1H RSI not more than 4.87 with the trade, 15m entry, stop past the sweep, 1.5R**
   123 trades, 62% won, +0.54R a trade. Years: 2022-10 to 2023-10 47 at 64%, 2023-10 to 2024-10 20 at 60%, 2024-10 to 2025-10 28 at 61%, 2025-10 to 2026-10 28 at 61%. Coin groups: A 82 at 61%, B 41 at 63%. Random: 47% on 123. Raw: 124 at 62%.
   Conditions: previous week level within 2.51 percent behind; London session level within 0.488 percent ahead; 1H RSI not more than 4.87 with the trade.
329. **London: Asia high or low reversal, 1H RSI with the trade by more than 4.67, 1H relative volume more than 0.374, the order block 1H ahead at most 1.07 percent tall, 15m entry, stop past the sweep, 1.5R**
   123 trades, 62% won, +0.54R a trade. Years: 2022-10 to 2023-10 39 at 62%, 2023-10 to 2024-10 30 at 60%, 2024-10 to 2025-10 25 at 64%, 2025-10 to 2026-10 29 at 62%. Coin groups: A 79 at 59%, B 44 at 66%. Random: 41% on 123. Raw: 123 at 62%.
   Conditions: 1H RSI with the trade by more than 4.67; 1H relative volume more than 0.374; the order block 1H ahead at most 1.07 percent tall.
330. **After London: Asia high or low break, previous day level within 1.21 percent ahead, London session level more than 0.73 percent ahead, position in today's range toward the trade at most 0.982, 15m entry, stop past the 15m swing, 2R**
   123 trades, 62% won, +0.57R a trade. Years: 2022-10 to 2023-10 25 at 60%, 2023-10 to 2024-10 30 at 60%, 2024-10 to 2025-10 29 at 62%, 2025-10 to 2026-10 39 at 64%. Coin groups: A 96 at 62%, B 27 at 59%. Random: 40% on 123. Raw: 123 at 62%.
   Conditions: previous day level within 1.21 percent ahead; London session level more than 0.73 percent ahead; position in today's range toward the trade at most 0.982.
331. **After NY PM: NY PM high or low reversal, previous week level within 1.4 percent behind, the FVG 5m ahead at most 0.123 percent tall, the FVG 5m behind at most 0.773 percent tall, 5m entry, stop past the 15m swing, 1.5R**
   123 trades, 62% won, +0.40R a trade. Years: 2022-10 to 2023-10 26 at 62%, 2023-10 to 2024-10 26 at 65%, 2024-10 to 2025-10 26 at 62%, 2025-10 to 2026-10 45 at 60%. Coin groups: A 100 at 62%, B 23 at 61%. Random: 39% on 122. Raw: 123 at 62%.
   Conditions: previous week level within 1.4 percent behind; the FVG 5m ahead at most 0.123 percent tall; the FVG 5m behind at most 0.773 percent tall.
332. **After NY PM: NY AM high or low reversal, 5m RSI at least 11.6 against the trade, at most 4 levels in the path to 1.5R, order block 4H more than 6.7 percent ahead, 5m entry, stop past the sweep, 1.5R**
   136 trades, 62% won, +0.54R a trade. Years: 2022-10 to 2023-10 32 at 62%, 2023-10 to 2024-10 40 at 60%, 2024-10 to 2025-10 39 at 62%, 2025-10 to 2026-10 25 at 64%. Coin groups: A 59 at 66%, B 77 at 58%. Random: 45% on 136. Raw: 136 at 62%.
   Conditions: 5m RSI at least 11.6 against the trade; at most 4 levels in the path to 1.5R; order block 4H more than 6.7 percent ahead.
333. **NY PM: NY AM high or low reversal, 5m relative volume at most 0.036, risk percent with the sweep stop at most 0.392, New York AM session level more than 0.167 percent behind, 5m entry, stop past the sweep, 1.5R**
   149 trades, 62% won, +0.54R a trade. Years: 2022-10 to 2023-10 54 at 61%, 2023-10 to 2024-10 36 at 61%, 2024-10 to 2025-10 21 at 62%, 2025-10 to 2026-10 38 at 63%. Coin groups: A 78 at 59%, B 71 at 65%. Random: 44% on 149. Raw: 149 at 62%.
   Conditions: 5m relative volume at most 0.036; risk percent with the sweep stop at most 0.392; New York AM session level more than 0.167 percent behind.
334. **NY PM: NY AM high or low break, Asia session level within 0.673 percent ahead, order block 1H more than 2.95 percent behind, S/R channel 1H within 2.87 percent ahead, 15m entry, stop past the zone, 1.5R**
   149 trades, 62% won, +0.46R a trade. Years: 2022-10 to 2023-10 43 at 60%, 2023-10 to 2024-10 32 at 66%, 2024-10 to 2025-10 34 at 62%, 2025-10 to 2026-10 40 at 60%. Coin groups: A 97 at 64%, B 52 at 58%. Random: 38% on 149. Raw: 149 at 62%.
   Conditions: Asia session level within 0.673 percent ahead; order block 1H more than 2.95 percent behind; S/R channel 1H within 2.87 percent ahead.
335. **NY PM: London high or low reversal, Sunday, the take more than 5 minutes after the window opened, S/R channel 1H distance behind present, 15m entry, stop past the 15m swing, 1.5R**
   128 trades, 62% won, +0.49R a trade. Years: 2022-10 to 2023-10 50 at 60%, 2023-10 to 2024-10 26 at 62%, 2024-10 to 2025-10 22 at 68%, 2025-10 to 2026-10 30 at 60%. Coin groups: A 81 at 62%, B 47 at 62%. Random: 47% on 128. Raw: 128 at 62%.
   Conditions: Sunday; the take more than 5 minutes after the window opened; S/R channel 1H distance behind present.
336. **NY midday: NY AM high or low break, previous day level more than 12.1 percent behind, Asia session level within 1.4 percent ahead, the order block 1H ahead at most 1.8 percent tall, 15m entry, stop past the pullback, 1.5R**
   128 trades, 62% won, +0.54R a trade. Years: 2022-10 to 2023-10 25 at 64%, 2023-10 to 2024-10 22 at 64%, 2024-10 to 2025-10 63 at 60%, 2025-10 to 2026-10 18 at 61%. Coin groups: A 58 at 66%, B 70 at 59%. Random: 42% on 128. Raw: 128 at 62%.
   Conditions: previous day level more than 12.1 percent behind; Asia session level within 1.4 percent ahead; the order block 1H ahead at most 1.8 percent tall.
337. **After London: Asia high or low reversal, 15m RSI at least 22.1 against the trade, sweep stop in ATRs at most 3.28, the order block 5m ahead at most 0.127 percent tall, 5m entry, stop past the zone, 1.5R**
   154 trades, 62% won, +0.51R a trade. Years: 2022-10 to 2023-10 30 at 63%, 2023-10 to 2024-10 29 at 62%, 2024-10 to 2025-10 40 at 62%, 2025-10 to 2026-10 55 at 60%. Coin groups: A 87 at 63%, B 67 at 60%. Random: 42% on 154. Raw: 154 at 62%.
   Conditions: 15m RSI at least 22.1 against the trade; sweep stop in ATRs at most 3.28; the order block 5m ahead at most 0.127 percent tall.
338. **NY AM: London high or low break, London session level more than 1.48 percent ahead, 4H ATR percent at most 2.05, order block 5m more than 0.318 percent behind, 5m entry, stop past the zone, 1.5R**
   120 trades, 62% won, +0.53R a trade. Years: 2022-10 to 2023-10 29 at 62%, 2023-10 to 2024-10 33 at 61%, 2024-10 to 2025-10 27 at 63%, 2025-10 to 2026-10 31 at 61%. Coin groups: A 78 at 58%, B 42 at 69%. Random: 47% on 120. Raw: 120 at 62%.
   Conditions: London session level more than 1.48 percent ahead; 4H ATR percent at most 2.05; order block 5m more than 0.318 percent behind.
339. **NY midday: London high or low break, Friday, equal highs or lows 15m within 13.6 percent behind, the 15m turned within the last 12 candles, 5m entry, stop past the zone, 1.5R**
   120 trades, 62% won, +0.40R a trade. Years: 2022-10 to 2023-10 29 at 62%, 2023-10 to 2024-10 28 at 61%, 2024-10 to 2025-10 20 at 60%, 2025-10 to 2026-10 43 at 63%. Coin groups: A 78 at 59%, B 42 at 67%. Random: 45% on 120. Raw: 120 at 62%.
   Conditions: Friday; equal highs or lows 15m within 13.6 percent behind; the 15m turned within the last 12 candles.
340. **NY midday: NY AM high or low reversal, order block 1H more than 9.79 percent behind, the FVG 1H behind at most 0.747 percent tall, the reference range percent more than 0.781, 15m entry, stop past the zone, 1.5R**
   120 trades, 62% won, +0.51R a trade. Years: 2022-10 to 2023-10 20 at 60%, 2023-10 to 2024-10 33 at 61%, 2024-10 to 2025-10 46 at 61%, 2025-10 to 2026-10 21 at 67%. Coin groups: A 65 at 57%, B 55 at 67%. Random: 49% on 120. Raw: 120 at 62%.
   Conditions: order block 1H more than 9.79 percent behind; the FVG 1H behind at most 0.747 percent tall; the reference range percent more than 0.781.
341. **NY midday: London high or low break, Friday, 1H ATR percent at most 0.731, New York AM session level within 0.738 percent ahead, 15m entry, stop past the pullback, 1.5R**
   120 trades, 62% won, +0.53R a trade. Years: 2022-10 to 2023-10 36 at 61%, 2023-10 to 2024-10 29 at 62%, 2024-10 to 2025-10 29 at 62%, 2025-10 to 2026-10 26 at 62%. Coin groups: A 89 at 63%, B 31 at 58%. Random: 47% on 120. Raw: 120 at 62%.
   Conditions: Friday; 1H ATR percent at most 0.731; New York AM session level within 0.738 percent ahead.
342. **NY PM: NY AM high or low break, Wednesday, trendAgainst no, the order block 5m ahead at most 0.251 percent tall, 15m entry, stop past the 15m swing, 1.5R**
   193 trades, 62% won, +0.48R a trade. Years: 2022-10 to 2023-10 64 at 62%, 2023-10 to 2024-10 55 at 62%, 2024-10 to 2025-10 36 at 61%, 2025-10 to 2026-10 38 at 61%. Coin groups: A 122 at 56%, B 71 at 72%. Random: 45% on 193. Raw: 193 at 62%.
   Conditions: Wednesday; trendAgainst no; the order block 5m ahead at most 0.251 percent tall.
343. **NY PM: NY AM high or low break, order block 5m within 0.379 percent ahead, the reference range percent more than 1.55, previous week level within 17.2 percent ahead, 15m entry, stop past the 15m swing, 1.5R**
   125 trades, 62% won, +0.42R a trade. Years: 2022-10 to 2023-10 23 at 65%, 2023-10 to 2024-10 25 at 60%, 2024-10 to 2025-10 40 at 60%, 2025-10 to 2026-10 37 at 62%. Coin groups: A 84 at 62%, B 41 at 61%. Random: 38% on 125. Raw: 126 at 61%.
   Conditions: order block 5m within 0.379 percent ahead; the reference range percent more than 1.55; previous week level within 17.2 percent ahead.
344. **NY midday: London high or low break, previous week level more than 26.1 percent behind, 15m RSI not more than 15.1 with the trade, previous 4H level within 5.49 percent behind, 15m entry, stop past the pullback, 1.5R**
   125 trades, 62% won, +0.54R a trade. Years: 2022-10 to 2023-10 16 at 62%, 2023-10 to 2024-10 36 at 61%, 2024-10 to 2025-10 41 at 61%, 2025-10 to 2026-10 32 at 62%. Coin groups: A 40 at 70%, B 85 at 58%. Random: 45% on 125. Raw: 125 at 62%.
   Conditions: previous week level more than 26.1 percent behind; 15m RSI not more than 15.1 with the trade; previous 4H level within 5.49 percent behind.
345. **NY AM: Asia high or low break, Asia session level more than 1.33 percent ahead, Liquidity Swings 1H within 5.75 percent behind, previous week level within 10.8 percent ahead, 5m entry, stop past the 15m swing, 1.5R**
   151 trades, 62% won, +0.39R a trade. Years: 2022-10 to 2023-10 41 at 61%, 2023-10 to 2024-10 26 at 62%, 2024-10 to 2025-10 40 at 60%, 2025-10 to 2026-10 44 at 64%. Coin groups: A 109 at 61%, B 42 at 64%. Random: 49% on 151. Raw: 151 at 62%.
   Conditions: Asia session level more than 1.33 percent ahead; Liquidity Swings 1H within 5.75 percent behind; previous week level within 10.8 percent ahead.
346. **NY midday: NY AM high or low break, Friday, 4H ATR percent at most 1.67, equal highs or lows 15m within 21.1 percent behind, 15m entry, stop past the pullback, 1.5R**
   164 trades, 62% won, +0.52R a trade. Years: 2022-10 to 2023-10 48 at 60%, 2023-10 to 2024-10 38 at 61%, 2024-10 to 2025-10 30 at 63%, 2025-10 to 2026-10 48 at 62%. Coin groups: A 121 at 62%, B 43 at 60%. Random: 38% on 164. Raw: 164 at 62%.
   Conditions: Friday; 4H ATR percent at most 1.67; equal highs or lows 15m within 21.1 percent behind.
347. **London: Asia high or low break, the low taken before, order block 4H more than 12.9 percent ahead, the order block 4H behind more than 1.13 percent tall, 5m entry, stop past the zone, 1.5R**
   143 trades, 62% won, +0.50R a trade. Years: 2022-10 to 2023-10 23 at 61%, 2023-10 to 2024-10 19 at 63%, 2024-10 to 2025-10 57 at 61%, 2025-10 to 2026-10 44 at 61%. Coin groups: A 78 at 63%, B 65 at 60%. Random: 44% on 143. Raw: 144 at 62%.
   Conditions: the low taken before; order block 4H more than 12.9 percent ahead; the order block 4H behind more than 1.13 percent tall.
348. **London: Asia high or low break, no equal highs or lows 1H ahead, order block 4H more than 8.46 percent ahead, Asia session level more than 1.15 percent behind, 5m entry, stop past the 15m swing, 1.5R**
   130 trades, 62% won, +0.45R a trade. Years: 2022-10 to 2023-10 30 at 60%, 2023-10 to 2024-10 22 at 64%, 2024-10 to 2025-10 39 at 62%, 2025-10 to 2026-10 39 at 62%. Coin groups: A 74 at 57%, B 56 at 68%. Random: 37% on 130. Raw: 132 at 62%.
   Conditions: no equal highs or lows 1H ahead; order block 4H more than 8.46 percent ahead; Asia session level more than 1.15 percent behind.
349. **NY PM: NY AM high or low break, Wednesday, Daily swing with the trade, FVG 4H more than 1.2 percent behind, 5m entry, stop past the 15m swing, 1.5R**
   187 trades, 61% won, +0.49R a trade. Years: 2022-10 to 2023-10 55 at 62%, 2023-10 to 2024-10 56 at 61%, 2024-10 to 2025-10 43 at 63%, 2025-10 to 2026-10 33 at 61%. Coin groups: A 115 at 63%, B 72 at 60%. Random: 47% on 187. Raw: 187 at 61%.
   Conditions: Wednesday; Daily swing with the trade; FVG 4H more than 1.2 percent behind.
350. **NY AM: London high or low break, the order block 5m behind at most 0.0717 percent tall, order block 5m more than 0.619 percent ahead, the FVG 5m ahead at most 0.576 percent tall, 5m entry, stop past the zone, 1.5R**
   161 trades, 61% won, +0.48R a trade. Years: 2022-10 to 2023-10 55 at 60%, 2023-10 to 2024-10 43 at 63%, 2024-10 to 2025-10 27 at 63%, 2025-10 to 2026-10 36 at 61%. Coin groups: A 88 at 60%, B 73 at 63%. Random: 43% on 161. Raw: 162 at 62%.
   Conditions: the order block 5m behind at most 0.0717 percent tall; order block 5m more than 0.619 percent ahead; the FVG 5m ahead at most 0.576 percent tall.
351. **NY midday: NY AM high or low break, Friday, risk percent with the sweep stop more than 0.00525, the order block 1H ahead at most 1 percent tall, 5m entry, stop past the 15m swing, 1.5R**
   148 trades, 61% won, +0.39R a trade. Years: 2022-10 to 2023-10 40 at 62%, 2023-10 to 2024-10 29 at 62%, 2024-10 to 2025-10 33 at 61%, 2025-10 to 2026-10 46 at 61%. Coin groups: A 97 at 63%, B 51 at 59%. Random: 42% on 148. Raw: 148 at 61%.
   Conditions: Friday; risk percent with the sweep stop more than 0.00525; the order block 1H ahead at most 1 percent tall.
352. **After NY PM: NY PM high or low reversal, sweep stop in ATRs at most 2.71, 5m EMA against the trade, FVG 1H within 0.915 percent behind, 5m entry, stop past the sweep, 1.5R**
   218 trades, 61% won, +0.54R a trade. Years: 2022-10 to 2023-10 71 at 62%, 2023-10 to 2024-10 45 at 60%, 2024-10 to 2025-10 43 at 63%, 2025-10 to 2026-10 59 at 61%. Coin groups: A 100 at 59%, B 118 at 64%. Random: 47% on 218. Raw: 218 at 61%.
   Conditions: sweep stop in ATRs at most 2.71; 5m EMA against the trade; FVG 1H within 0.915 percent behind.
353. **London: Asia high reversal, position in the previous day's range toward the trade more than 1.28, position in today's range toward the trade at most 0.193, 5m entry, stop past the zone, 1.5R**
   153 trades, 61% won, +0.47R a trade. Years: 2022-10 to 2023-10 35 at 60%, 2023-10 to 2024-10 50 at 62%, 2024-10 to 2025-10 38 at 61%, 2025-10 to 2026-10 30 at 63%. Coin groups: A 90 at 60%, B 63 at 63%. Random: 39% on 153. Raw: 153 at 61%.
   Conditions: position in the previous day's range toward the trade more than 1.28; position in today's range toward the trade at most 0.193; sell.
354. **NY AM: London high reversal, Wednesday, position in today's range toward the trade more than 0.247, 5m entry, stop past the 15m swing, 1.5R**
   127 trades, 61% won, +0.45R a trade. Years: 2022-10 to 2023-10 34 at 62%, 2023-10 to 2024-10 15 at 60%, 2024-10 to 2025-10 32 at 62%, 2025-10 to 2026-10 46 at 61%. Coin groups: A 77 at 57%, B 50 at 68%. Random: 40% on 127. Raw: 127 at 61%.
   Conditions: sell; Wednesday; position in today's range toward the trade more than 0.247.
355. **After NY PM: NY AM high or low break, position in the swing leg at most 0, previous 4H level within 1.48 percent behind, the FVG 1H behind at most 0.955 percent tall, 5m entry, stop past the zone, 1.5R**
   127 trades, 61% won, +0.50R a trade. Years: 2022-10 to 2023-10 35 at 60%, 2023-10 to 2024-10 35 at 63%, 2024-10 to 2025-10 22 at 64%, 2025-10 to 2026-10 35 at 60%. Coin groups: A 68 at 63%, B 59 at 59%. Random: 43% on 127. Raw: 127 at 61%.
   Conditions: position in the swing leg at most 0; previous 4H level within 1.48 percent behind; the FVG 1H behind at most 0.955 percent tall.
356. **After NY PM: NY PM high or low break, the order block 5m ahead at most 0.0365 percent tall, the reference range percent more than 0.65, London session level within 0.897 percent ahead, 15m entry, stop past the zone, 1.5R**
   132 trades, 61% won, +0.43R a trade. Years: 2022-10 to 2023-10 45 at 60%, 2023-10 to 2024-10 34 at 62%, 2024-10 to 2025-10 22 at 64%, 2025-10 to 2026-10 31 at 61%. Coin groups: A 62 at 65%, B 70 at 59%. Random: 39% on 132. Raw: 132 at 61%.
   Conditions: the order block 5m ahead at most 0.0365 percent tall; the reference range percent more than 0.65; London session level within 0.897 percent ahead.
357. **After NY PM: NY PM high or low reversal, sweep stop in ATRs at most 1.7, 5m EMA against the trade, the order block 4H ahead more than 1.19 percent tall, 5m entry, stop past the sweep, 1.5R**
   251 trades, 61% won, +0.53R a trade. Years: 2022-10 to 2023-10 52 at 62%, 2023-10 to 2024-10 71 at 61%, 2024-10 to 2025-10 59 at 63%, 2025-10 to 2026-10 69 at 61%. Coin groups: A 81 at 60%, B 170 at 62%. Random: 41% on 251. Raw: 251 at 61%.
   Conditions: sweep stop in ATRs at most 1.7; 5m EMA against the trade; the order block 4H ahead more than 1.19 percent tall.
358. **After London: Asia high or low reversal, 15m RSI at least 22.1 against the trade, risk percent with the sweep stop at most 0.511, FVG 5m more than 0.178 percent behind, 5m entry, stop past the zone, 1.5R**
   163 trades, 61% won, +0.48R a trade. Years: 2022-10 to 2023-10 35 at 63%, 2023-10 to 2024-10 30 at 63%, 2024-10 to 2025-10 40 at 60%, 2025-10 to 2026-10 58 at 60%. Coin groups: A 101 at 62%, B 62 at 60%. Random: 42% on 163. Raw: 163 at 61%.
   Conditions: 15m RSI at least 22.1 against the trade; risk percent with the sweep stop at most 0.511; FVG 5m more than 0.178 percent behind.
359. **After NY PM: NY AM high or low reversal, sweep stop in ATRs at most 1.84, the FVG 1H behind more than 2.42 percent tall, 1H EMA against the trade, 5m entry, stop past the sweep, 1.5R**
   137 trades, 61% won, +0.53R a trade. Years: 2022-10 to 2023-10 21 at 62%, 2023-10 to 2024-10 37 at 62%, 2024-10 to 2025-10 44 at 61%, 2025-10 to 2026-10 35 at 60%. Coin groups: A 64 at 56%, B 73 at 66%. Random: 37% on 137. Raw: 137 at 61%.
   Conditions: sweep stop in ATRs at most 1.84; the FVG 1H behind more than 2.42 percent tall; 1H EMA against the trade.
360. **After NY PM: NY AM high or low reversal, Sunday, 4H RSI with the trade by more than 1.25, zoneFvg yes, 15m entry, stop past the 15m swing, 1.5R**
   186 trades, 61% won, +0.47R a trade. Years: 2022-10 to 2023-10 63 at 60%, 2023-10 to 2024-10 34 at 65%, 2024-10 to 2025-10 29 at 62%, 2025-10 to 2026-10 60 at 60%. Coin groups: A 115 at 63%, B 71 at 58%. Random: 43% on 186. Raw: 186 at 61%.
   Conditions: Sunday; 4H RSI with the trade by more than 1.25; zoneFvg yes.
361. **London: Asia high or low break, Liquidity Swings 15m more than 1.35 percent ahead, Asia session level more than 0.344 percent ahead, the order block 4H ahead more than 0.892 percent tall, 5m entry, stop past the zone, 1.5R**
   124 trades, 61% won, +0.45R a trade. Years: 2022-10 to 2023-10 23 at 61%, 2023-10 to 2024-10 32 at 62%, 2024-10 to 2025-10 39 at 62%, 2025-10 to 2026-10 30 at 60%. Coin groups: A 73 at 58%, B 51 at 67%. Random: 36% on 124. Raw: 124 at 61%.
   Conditions: Liquidity Swings 15m more than 1.35 percent ahead; Asia session level more than 0.344 percent ahead; the order block 4H ahead more than 0.892 percent tall.
362. **NY AM: London high or low reversal, FVG 4H within 0.425 percent ahead, the take more than 15 minutes after the window opened, S/R channel 1H within 3.07 percent behind, 5m entry, stop past the sweep, 1.5R**
   129 trades, 61% won, +0.52R a trade. Years: 2022-10 to 2023-10 30 at 63%, 2023-10 to 2024-10 30 at 60%, 2024-10 to 2025-10 28 at 61%, 2025-10 to 2026-10 41 at 61%. Coin groups: A 86 at 58%, B 43 at 67%. Random: 45% on 129. Raw: 129 at 61%.
   Conditions: FVG 4H within 0.425 percent ahead; the take more than 15 minutes after the window opened; S/R channel 1H within 3.07 percent behind.
363. **London: Asia high or low break, S/R channel 15m within 0.0643 percent behind, the 15m turned more than 5 candles ago, previous day level more than 0.836 percent ahead, 5m entry, stop past the zone, 1.5R**
   129 trades, 61% won, +0.51R a trade. Years: 2022-10 to 2023-10 23 at 61%, 2023-10 to 2024-10 29 at 62%, 2024-10 to 2025-10 35 at 60%, 2025-10 to 2026-10 42 at 62%. Coin groups: A 91 at 64%, B 38 at 55%. Random: 49% on 129. Raw: 129 at 61%.
   Conditions: S/R channel 15m within 0.0643 percent behind; the 15m turned more than 5 candles ago; previous day level more than 0.836 percent ahead.
364. **After London: London high or low reversal, sweep stop in ATRs at most 2.51, 5m EMA against the trade, previous day level more than 4.97 percent behind, 5m entry, stop past the sweep, 1.5R**
   178 trades, 61% won, +0.53R a trade. Years: 2022-10 to 2023-10 15 at 60%, 2023-10 to 2024-10 47 at 64%, 2024-10 to 2025-10 55 at 60%, 2025-10 to 2026-10 61 at 61%. Coin groups: A 66 at 61%, B 112 at 62%. Random: 40% on 178. Raw: 178 at 61%.
   Conditions: sweep stop in ATRs at most 2.51; 5m EMA against the trade; previous day level more than 4.97 percent behind.
365. **NY midday: NY AM high or low break, Friday, rejected no, the order block 5m ahead at most 0.373 percent tall, 5m entry, stop past the zone, 1.5R**
   162 trades, 61% won, +0.39R a trade. Years: 2022-10 to 2023-10 43 at 60%, 2023-10 to 2024-10 36 at 64%, 2024-10 to 2025-10 33 at 61%, 2025-10 to 2026-10 50 at 60%. Coin groups: A 100 at 59%, B 62 at 65%. Random: 44% on 162. Raw: 162 at 61%.
   Conditions: Friday; rejected no; the order block 5m ahead at most 0.373 percent tall.
366. **After NY PM: NY PM high or low reversal, sweep stop in ATRs at most 1.7, the FVG 5m ahead more than 0.768 percent tall, the FVG 5m behind more than 0.467 percent tall, 5m entry, stop past the sweep, 1.5R**
   154 trades, 61% won, +0.53R a trade. Years: 2022-10 to 2023-10 21 at 62%, 2023-10 to 2024-10 45 at 60%, 2024-10 to 2025-10 49 at 61%, 2025-10 to 2026-10 39 at 62%. Coin groups: A 30 at 63%, B 124 at 60%. Random: 45% on 154. Raw: 154 at 61%.
   Conditions: sweep stop in ATRs at most 1.7; the FVG 5m ahead more than 0.768 percent tall; the FVG 5m behind more than 0.467 percent tall.
367. **London: Asia high or low break, equal highs or lows 15m within 1.77 percent behind, FVG 4H more than 3.93 percent ahead, 1H relative volume at most 1.07, 5m entry, stop past the pullback, 1.5R**
   128 trades, 61% won, +0.52R a trade. Years: 2022-10 to 2023-10 25 at 60%, 2023-10 to 2024-10 34 at 62%, 2024-10 to 2025-10 31 at 61%, 2025-10 to 2026-10 38 at 61%. Coin groups: A 85 at 64%, B 43 at 56%. Random: 36% on 128. Raw: 128 at 61%.
   Conditions: equal highs or lows 15m within 1.77 percent behind; FVG 4H more than 3.93 percent ahead; 1H relative volume at most 1.07.
368. **NY midday: London high or low break, previous day level more than 9.75 percent behind, the order block 1H behind at most 0.62 percent tall, no Liquidity Swings 1H ahead, 5m entry, stop past the pullback, 1.5R**
   133 trades, 61% won, +0.51R a trade. Years: 2022-10 to 2023-10 24 at 62%, 2023-10 to 2024-10 25 at 60%, 2024-10 to 2025-10 35 at 60%, 2025-10 to 2026-10 49 at 61%. Coin groups: A 64 at 61%, B 69 at 61%. Random: 41% on 133. Raw: 133 at 61%.
   Conditions: previous day level more than 9.75 percent behind; the order block 1H behind at most 0.62 percent tall; no Liquidity Swings 1H ahead.
369. **After London: London high or low reversal, Wednesday, the nearest level ahead more than 0.373R away, S/R channel 15m more than 0.204 percent ahead, 15m entry, stop past the 15m swing, 1.5R**
   166 trades, 61% won, +0.51R a trade. Years: 2022-10 to 2023-10 28 at 61%, 2023-10 to 2024-10 46 at 61%, 2024-10 to 2025-10 44 at 61%, 2025-10 to 2026-10 48 at 60%. Coin groups: A 91 at 59%, B 75 at 63%. Random: 43% on 166. Raw: 166 at 61%.
   Conditions: Wednesday; the nearest level ahead more than 0.373R away; S/R channel 15m more than 0.204 percent ahead.
370. **NY midday: NY AM high or low reversal, Liquidity Swings 15m within 2.47 percent ahead, S/R channel 15m more than 0.924 percent ahead, FVG 4H within 4.81 percent behind, 15m entry, stop past the zone, 1.5R**
   143 trades, 61% won, +0.41R a trade. Years: 2022-10 to 2023-10 36 at 61%, 2023-10 to 2024-10 32 at 62%, 2024-10 to 2025-10 30 at 60%, 2025-10 to 2026-10 45 at 60%. Coin groups: A 98 at 63%, B 45 at 56%. Random: 42% on 143. Raw: 143 at 61%.
   Conditions: Liquidity Swings 15m within 2.47 percent ahead; S/R channel 15m more than 0.924 percent ahead; FVG 4H within 4.81 percent behind.
371. **NY midday: NY AM high or low reversal, Liquidity Swings 1H more than 5.24 percent behind, the reference range percent at most 1.06, S/R channel 1H more than 1.39 percent ahead, 5m entry, stop past the zone, 1.5R**
   120 trades, 61% won, +0.46R a trade. Years: 2022-10 to 2023-10 31 at 61%, 2023-10 to 2024-10 30 at 60%, 2024-10 to 2025-10 26 at 62%, 2025-10 to 2026-10 33 at 61%. Coin groups: A 72 at 62%, B 48 at 58%. Random: 42% on 120. Raw: 120 at 61%.
   Conditions: Liquidity Swings 1H more than 5.24 percent behind; the reference range percent at most 1.06; S/R channel 1H more than 1.39 percent ahead.
372. **NY midday: NY AM high or low reversal, 15m ATR percent at most 0.212, the nearest level behind more than 0.258R away, FVG 4H within 2.34 percent behind, 15m entry, stop past the sweep, 1.5R**
   120 trades, 61% won, +0.52R a trade. Years: 2022-10 to 2023-10 55 at 60%, 2023-10 to 2024-10 19 at 63%, 2024-10 to 2025-10 20 at 60%, 2025-10 to 2026-10 26 at 62%. Coin groups: A 84 at 63%, B 36 at 56%. Random: 42% on 120. Raw: 120 at 61%.
   Conditions: 15m ATR percent at most 0.212; the nearest level behind more than 0.258R away; FVG 4H within 2.34 percent behind.
373. **NY midday: NY AM high or low reversal, 15m relative volume at most 0.102, previous week level within 5.53 percent behind, equal highs or lows 5m more than 1.11 percent ahead, 15m entry, stop past the 15m swing, 1.5R**
   120 trades, 61% won, +0.45R a trade. Years: 2022-10 to 2023-10 41 at 61%, 2023-10 to 2024-10 28 at 61%, 2024-10 to 2025-10 28 at 61%, 2025-10 to 2026-10 23 at 61%. Coin groups: A 60 at 60%, B 60 at 62%. Random: 43% on 119. Raw: 120 at 61%.
   Conditions: 15m relative volume at most 0.102; previous week level within 5.53 percent behind; equal highs or lows 5m more than 1.11 percent ahead.
374. **After NY PM: NY PM high or low reversal, risk percent with the sweep stop at most 0.559, 5m RSI at least 10.1 against the trade, position in the previous day's range toward the trade more than -0.0799, 5m entry, stop past the sweep, 1.5R**
   342 trades, 61% won, +0.52R a trade. Years: 2022-10 to 2023-10 108 at 60%, 2023-10 to 2024-10 77 at 61%, 2024-10 to 2025-10 70 at 60%, 2025-10 to 2026-10 87 at 62%. Coin groups: A 199 at 62%, B 143 at 59%. Random: 43% on 342. Raw: 342 at 61%.
   Conditions: risk percent with the sweep stop at most 0.559; 5m RSI at least 10.1 against the trade; position in the previous day's range toward the trade more than -0.0799.
375. **NY midday: NY AM high or low reversal, previous 4H level within 0.464 percent ahead, the order block 5m ahead more than 0.425 percent tall, order block 5m more than 0.143 percent ahead, 5m entry, stop past the sweep, 1.5R**
   125 trades, 61% won, +0.51R a trade. Years: 2022-10 to 2023-10 40 at 62%, 2023-10 to 2024-10 40 at 60%, 2024-10 to 2025-10 20 at 60%, 2025-10 to 2026-10 25 at 60%. Coin groups: A 49 at 65%, B 76 at 58%. Random: 38% on 125. Raw: 125 at 61%.
   Conditions: previous 4H level within 0.464 percent ahead; the order block 5m ahead more than 0.425 percent tall; order block 5m more than 0.143 percent ahead.
376. **NY PM: NY AM high or low break, order block 1H within 0.29 percent ahead, position in the previous day's range toward the trade at most 0.909, FVG 4H within 5.49 percent behind, 15m entry, stop past the zone, 1.5R**
   125 trades, 61% won, +0.46R a trade. Years: 2022-10 to 2023-10 44 at 61%, 2023-10 to 2024-10 26 at 62%, 2024-10 to 2025-10 20 at 60%, 2025-10 to 2026-10 35 at 60%. Coin groups: A 90 at 61%, B 35 at 60%. Random: 38% on 125. Raw: 125 at 61%.
   Conditions: order block 1H within 0.29 percent ahead; position in the previous day's range toward the trade at most 0.909; FVG 4H within 5.49 percent behind.
377. **NY midday: NY AM high or low reversal, the zone of 4H, equal highs or lows 5m within 8.15 percent behind, order block 4H within 12.6 percent behind, 15m entry, stop past the 15m swing, 1.5R**
   145 trades, 61% won, +0.41R a trade. Years: 2022-10 to 2023-10 31 at 61%, 2023-10 to 2024-10 36 at 61%, 2024-10 to 2025-10 28 at 61%, 2025-10 to 2026-10 50 at 60%. Coin groups: A 101 at 62%, B 44 at 57%. Random: 37% on 145. Raw: 146 at 61%.
   Conditions: the zone of 4H; equal highs or lows 5m within 8.15 percent behind; order block 4H within 12.6 percent behind.
378. **NY AM: London high or low reversal, position in the swing leg at most 0.196, 1H ATR percent more than 0.989, risk percent with the sweep stop more than 0.67, 5m entry, stop past the 15m swing, 1.5R**
   145 trades, 61% won, +0.50R a trade. Years: 2022-10 to 2023-10 17 at 65%, 2023-10 to 2024-10 30 at 60%, 2024-10 to 2025-10 55 at 60%, 2025-10 to 2026-10 43 at 60%. Coin groups: A 72 at 61%, B 73 at 60%. Random: 39% on 140. Raw: 145 at 61%.
   Conditions: position in the swing leg at most 0.196; 1H ATR percent more than 0.989; risk percent with the sweep stop more than 0.67.
379. **London: Asia high or low break, equal highs or lows 5m more than 37.8 percent ahead, quick yes, S/R channel 4H more than 1.11 percent behind, 15m entry, stop past the zone, 1.5R**
   122 trades, 61% won, +0.50R a trade. Years: 2022-10 to 2023-10 25 at 60%, 2023-10 to 2024-10 23 at 61%, 2024-10 to 2025-10 33 at 61%, 2025-10 to 2026-10 41 at 61%. Coin groups: A 82 at 60%, B 40 at 62%. Random: 36% on 122. Raw: 122 at 61%.
   Conditions: equal highs or lows 5m more than 37.8 percent ahead; quick yes; S/R channel 4H more than 1.11 percent behind.
380. **After NY PM: NY AM high or low break, the take at most 40 minutes after the window opened, risk percent with the sweep stop more than 0.195, FVG 5m within 1.2 percent ahead, 5m entry, stop past the 15m swing, 1.5R**
   137 trades, 61% won, +0.37R a trade. Years: 2022-10 to 2023-10 23 at 61%, 2023-10 to 2024-10 40 at 60%, 2024-10 to 2025-10 38 at 61%, 2025-10 to 2026-10 36 at 61%. Coin groups: A 96 at 62%, B 41 at 56%. Random: 46% on 137. Raw: 137 at 61%.
   Conditions: the take at most 40 minutes after the window opened; risk percent with the sweep stop more than 0.195; FVG 5m within 1.2 percent ahead.
381. **NY midday: NY AM high or low break, Friday, 1H ATR percent at most 0.967, New York AM session level within 0.205 percent ahead, 5m entry, stop past the zone, 1.5R**
   142 trades, 61% won, +0.42R a trade. Years: 2022-10 to 2023-10 58 at 60%, 2023-10 to 2024-10 25 at 60%, 2024-10 to 2025-10 16 at 62%, 2025-10 to 2026-10 43 at 60%. Coin groups: A 94 at 55%, B 48 at 71%. Random: 32% on 142. Raw: 142 at 61%.
   Conditions: Friday; 1H ATR percent at most 0.967; New York AM session level within 0.205 percent ahead.
382. **After NY PM: NY PM high or low reversal, risk percent with the sweep stop at most 0.27, 5m RSI at least 7.19 against the trade, FVG 1H within 0.719 percent ahead, 5m entry, stop past the sweep, 1.5R**
   167 trades, 60% won, +0.51R a trade. Years: 2022-10 to 2023-10 50 at 60%, 2023-10 to 2024-10 46 at 61%, 2024-10 to 2025-10 36 at 61%, 2025-10 to 2026-10 35 at 60%. Coin groups: A 106 at 61%, B 61 at 59%. Random: 43% on 167. Raw: 167 at 60%.
   Conditions: risk percent with the sweep stop at most 0.27; 5m RSI at least 7.19 against the trade; FVG 1H within 0.719 percent ahead.
383. **After NY PM: NY AM high or low reversal, 5m RSI at least 11.6 against the trade, at most 4 levels in the path to 1.5R, 4H RSI not more than 3.83 against the trade, 5m entry, stop past the sweep, 1.5R**
   201 trades, 60% won, +0.50R a trade. Years: 2022-10 to 2023-10 55 at 60%, 2023-10 to 2024-10 51 at 61%, 2024-10 to 2025-10 50 at 60%, 2025-10 to 2026-10 45 at 60%. Coin groups: A 95 at 63%, B 106 at 58%. Random: 44% on 201. Raw: 201 at 60%.
   Conditions: 5m RSI at least 11.6 against the trade; at most 4 levels in the path to 1.5R; 4H RSI not more than 3.83 against the trade.
384. **NY AM: London high or low break, clearPath yes, the 5m turned within the last 2 candles, S/R channel 15m more than 0.366 percent behind, 15m entry, stop past the pullback, 1.5R**
   148 trades, 60% won, +0.50R a trade. Years: 2022-10 to 2023-10 20 at 60%, 2023-10 to 2024-10 50 at 60%, 2024-10 to 2025-10 38 at 61%, 2025-10 to 2026-10 40 at 60%. Coin groups: A 47 at 66%, B 101 at 57%. Random: 47% on 148. Raw: 148 at 60%.
   Conditions: clearPath yes; the 5m turned within the last 2 candles; S/R channel 15m more than 0.366 percent behind.

## Rejected after the search

| Setup | Why |
|---|---|
| After London: London high or low break, Sunday, previous week level more than 20.4 percent behind, previous 4H level mor | A4: random 56% against 64% |
| After London: Asia high or low break, previous day level within 0.774 percent ahead, the FVG 5m behind more than 0.383 p | A4: random 53% against 61% |
| After NY PM: NY AM high or low reversal, 5m RSI at least 11.6 against the trade, sweep stop in ATRs at most 2.57, S/R ch | the same trades as L5 |
| After NY PM: NY AM high or low reversal, 5m RSI at least 11.6 against the trade, sweep stop in ATRs at most 2.89, 4H EMA | the same trades as L32 |
| After London: Asia high or low reversal, sweep stop in ATRs at most 2.6, 5m EMA against the trade, 1H RSI at least 12.1  | the same trades as L10 |
| NY PM: London high or low break, Wednesday, order block 4H more than 1.17 percent ahead, trendAgainst no, 15m entry, sto | the same trades as L57 |
| NY PM: London high or low reversal, more than 125 minutes into the window, Liquidity Swings 1H distance behind present,  | the same trades as L228 |
| NY AM: Asia high or low break, Friday, Liquidity Swings 1H distance behind present, S/R channel 4H within 9.34 percent b | the same trades as L174 |
