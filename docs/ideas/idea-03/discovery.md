# Idea 3, phase 5: what every touch did

Written by `node cockpit/research/ideas/idea-03/profile.js` on `discover.jsonl` (8004 London touches of an untouched Asia level, 2019 to 7 November 2026, every coin). Observations, no rule chosen. A day's kind is what came first after the touch, by London's close + 3 hours: **reversal** (half an Asia range back through the level), **continuation** (half an Asia range further the push's way), **chop** (neither). Distances in 15m ATR (the average 15m candle range).

## 1. The kinds of day

| Kind | Touches | Share |
|---|---|---|
| reversal | 2403 | 30 |
| continuation | 3660 | 45.7 |
| chop | 1941 | 24.3 |

| Year | Touches | Reversal | Continuation | Chop |
|---|---|---|---|---|
| 2019 | 381 | 30.2 | 49.3 | 20.5 |
| 2020 | 839 | 29.8 | 50.2 | 20 |
| 2021 | 1018 | 31.7 | 45.2 | 23.1 |
| 2022 | 1132 | 33.5 | 41.7 | 24.8 |
| 2023 | 1133 | 29.6 | 45.8 | 24.6 |
| 2024 | 1163 | 27.3 | 45.7 | 27 |
| 2025 | 1283 | 27.4 | 47.2 | 25.3 |
| 2026 | 1055 | 31.5 | 43.8 | 24.7 |

## 2. How the days moved

| Measure | Reversal days | Continuation days |
|---|---|---|
| minutes from the touch to half an Asia range | median 101, 25th 55, 75th 166 | median 54, 25th 18, 75th 120 |
| the push beyond the level, in ATR (the sweep, on reversal days) | median 1.21, 25th 0.54, 75th 2.15 | median 5.57, 25th 3.97, 75th 8.59 |
| the move back through the level, in ATR | median 5.24, 25th 3.87, 75th 7.4 | median 1.05, 25th 0.34, 75th 2.14 |
| an Asia range in ATR | median 5.75, 25th 4.77, 75th 6.99 | median 5.84, 25th 4.79, 75th 7.23 |
| minutes to the first 5m change of character against the push | median 37, 25th 26, 75th 54 | median 58, 25th 39, 75th 84 |
| the heat beyond the sweep extreme after the 5m change of character, in ATR | median 0, 25th 0, 75th 0 | median 0, 25th 0, 75th 0.53 |

Which trigger formed, by kind of day:

| Kind | A 5m change of character against the push | A 15m one | A 5m break with the push |
|---|---|---|---|
| reversal | 85.1 | 56.5 | 75.7 |
| continuation | 64.2 | 19.1 | 85.9 |
| chop | 63.6 | 23.1 | 74 |

The first level reached on the reversal days, the reversal's way: p4hHigh 30, p4hLow 29.1, London open 28.8, none 8.8, the other Asia side 3.1.
The first level reached on the continuation days, the push's way: none 58.7, pdHigh 15, pdLow 14.9, London open 4.3, p4hLow 2.6.

## 3. The facts most tilted to reversal

| Fact | Bucket | Touches | Reversal | Continuation | Chop | Years leaning to reversal |
|---|---|---|---|---|---|---|
| Nexus 5m: rsi | 40 to 50 | 266 | 35.7 | 48.9 | 15.4 | 6 of 8 |
| Nexus 5m: ema | against | 156 | 35.3 | 49.4 | 15.4 | 5 of 8 |
| the day before and the night: asiaRangeRel | under 0.75 | 2330 | 34.8 | 54.8 | 10.4 | 7 of 8 |
| Nexus 5m: ema | neither | 585 | 34.2 | 46.5 | 19.3 | 7 of 8 |
| Nexus 4h: inGap | against | 252 | 34.1 | 35.3 | 30.6 | 5 of 8 |
| London: coins | 0 | 2784 | 33.1 | 46.3 | 20.6 | 8 of 8 |
| Nexus 15m: rsi | 40 to 50 | 549 | 33 | 50.6 | 16.4 | 5 of 8 |
| Nexus 15m: lastBreak | CHoCH against | 1020 | 32.8 | 46.6 | 20.6 | 6 of 8 |
| Nexus 15m: ema | neither | 917 | 32.8 | 48 | 19.2 | 6 of 8 |
| the day before and the night: asiaVol | under 0.75 | 3074 | 32.8 | 47.5 | 19.7 | 6 of 8 |
| Nexus 1h: vol | 1.25 to 2 | 382 | 32.7 | 42.4 | 24.9 | 5 of 8 |
| London: touchVol | under 0.75 | 1831 | 32.7 | 42.8 | 24.6 | 6 of 8 |
| Order block 1h: behindAtr | 1 to 3 ATR | 781 | 32.7 | 43.7 | 23.7 | 6 of 8 |
| Order block 4h: inside | with | 530 | 32.6 | 43.4 | 24 | 7 of 8 |
| the day before and the night: asiaRangeRel | 0.75 to 1.25 | 2900 | 32.5 | 46 | 21.5 | 7 of 8 |
| Nexus 15m: rsi | 50 to 60 | 4667 | 32.4 | 46.6 | 21 | 8 of 8 |
| Nexus 1d: vol | 2 or more | 775 | 32.4 | 42.7 | 24.9 | 6 of 8 |
| Order block 15m: behindAtr | 1 to 3 ATR | 1490 | 32.1 | 46.3 | 21.5 | 6 of 8 |
| Nexus 15m: vol | 2 or more | 1108 | 32.1 | 44.5 | 23.4 | 6 of 8 |
| Nexus 15m: internal | against | 1355 | 32.1 | 46.9 | 21 | 5 of 8 |
| Nexus 5m: rsi | 50 to 60 | 2346 | 32.1 | 47.8 | 20.1 | 8 of 8 |
| Order block 15m: aheadAtr | 1 to 3 ATR | 1068 | 32 | 43.7 | 24.3 | 4 of 8 |
| Nexus 1h: lastBreak | CHoCH against | 1746 | 31.9 | 49 | 19.1 | 5 of 8 |
| Nexus 1w: rsi | 60 to 70 | 1301 | 31.9 | 44.6 | 23.5 | 4 of 8 |
| Nexus 1h: ema | against | 1196 | 31.9 | 46.1 | 22.1 | 6 of 8 |

## 4. The facts most tilted to continuation

| Fact | Bucket | Touches | Reversal | Continuation | Chop | Years leaning to reversal |
|---|---|---|---|---|---|---|
| Nexus 15m: ema | against | 240 | 31.3 | 57.1 | 11.7 | 4 of 8 |
| the day before and the night: asiaRangeRel | under 0.75 | 2330 | 34.8 | 54.8 | 10.4 | 7 of 8 |
| Nexus 1h: inGap | against | 160 | 23.1 | 51.9 | 25 | 2 of 8 |
| Order block 1h: inside | with | 165 | 30.9 | 51.5 | 17.6 | 3 of 8 |
| Nexus 15m: rsi | 40 to 50 | 549 | 33 | 50.6 | 16.4 | 5 of 8 |
| Nexus 15m: liqAhead | 1 to 3 ATR | 422 | 30.3 | 50.5 | 19.2 | 4 of 8 |
| London: path | fake first | 932 | 31.5 | 50.4 | 18 | 5 of 8 |
| Nexus 1w: rsi | 70 or more | 348 | 25.6 | 50 | 24.4 | 2 of 8 |
| Nexus 15m: liqAhead | under 1 ATR | 300 | 30.7 | 49.7 | 19.7 | 5 of 8 |
| Nexus 1d: rsi | 60 to 70 | 1254 | 30.7 | 49.6 | 19.7 | 5 of 8 |
| Nexus 1h: liqAhead | 1 to 3 ATR | 287 | 27.9 | 49.5 | 22.6 | 4 of 8 |
| Nexus 5m: swing | against | 1581 | 31.1 | 49.4 | 19.5 | 8 of 8 |
| Nexus 5m: ema | against | 156 | 35.3 | 49.4 | 15.4 | 5 of 8 |
| Nexus 1h: lastBreak | CHoCH against | 1746 | 31.9 | 49 | 19.1 | 5 of 8 |
| Nexus 4h: ema | with | 3198 | 29 | 48.9 | 22.1 | 2 of 8 |
| Nexus 5m: rsi | 40 to 50 | 266 | 35.7 | 48.9 | 15.4 | 6 of 8 |
| Nexus 5m: lastBreak | BOS against | 172 | 30.2 | 48.8 | 20.9 | 4 of 8 |
| Nexus 1w: rsi | under 30 | 359 | 30.4 | 48.7 | 20.9 | 4 of 8 |
| Nexus 1d: rsi | 70 or more | 388 | 28.9 | 48.7 | 22.4 | 3 of 8 |
| Nexus 1d: ema | with | 2890 | 30.3 | 48.5 | 21.2 | 6 of 8 |
| Nexus 4h: lastBreak | BOS with | 2046 | 30.5 | 48.4 | 21.1 | 7 of 8 |
| Nexus 1h: swing | with | 4031 | 29.3 | 48.4 | 22.3 | 3 of 8 |
| Nexus 1d: vol | under 0.75 | 3365 | 28.8 | 48.3 | 22.9 | 3 of 8 |
| Nexus 15m: vol | 0.75 to 1.25 | 1134 | 29.1 | 48.2 | 22.7 | 1 of 8 |
| Order block 4h: behindAtr | under 1 ATR | 226 | 26.5 | 48.2 | 25.2 | 3 of 8 |

## 5. The facts most tilted to chop

| Fact | Bucket | Touches | Reversal | Continuation | Chop | Years leaning to reversal |
|---|---|---|---|---|---|---|
| the day before and the night: asiaRangeRel | 2 or more | 992 | 21.4 | 33 | 45.7 | 1 of 8 |
| Nexus 4h: vol | 2 or more | 503 | 22.5 | 38.6 | 39 | 1 of 8 |
| the day before and the night: asiaRangeRel | 1.25 to 2 | 1754 | 24.2 | 40.4 | 35.4 | 2 of 8 |
| Nexus 1h: rsi | 70 or more | 337 | 24.6 | 40.9 | 34.4 | 3 of 8 |
| Nexus 4h: rsi | under 30 | 312 | 29.2 | 36.5 | 34.3 | 3 of 8 |
| the day before and the night: asiaVol | 2 or more | 1928 | 25.5 | 41.1 | 33.5 | 0 of 8 |
| Order block 4h: behindAtr | 1 to 3 ATR | 358 | 27.9 | 39.1 | 33 | 4 of 8 |
| Nexus 5m: rsi | 70 or more | 953 | 25.4 | 42.2 | 32.4 | 1 of 8 |
| Order block 4h: behindSide | against | 262 | 22.5 | 45.8 | 31.7 | 1 of 8 |
| Nexus 4h: inGap | against | 252 | 34.1 | 35.3 | 30.6 | 5 of 8 |
| Nexus 15m: rsi | 60 to 70 | 2684 | 25.9 | 43.6 | 30.5 | 1 of 8 |
| Nexus 1d: rsi | under 30 | 407 | 30.5 | 39.1 | 30.5 | 4 of 8 |
| Nexus 1h: vol | 2 or more | 275 | 28.4 | 41.5 | 30.2 | 3 of 8 |
| Order block 1h: aheadAtr | under 1 ATR | 386 | 26.9 | 43 | 30.1 | 1 of 8 |
| London: coins | 4 or more | 1602 | 26.4 | 43.6 | 30 | 2 of 8 |

## 6. The trades of the setups by the kind of day they fell on

| Setup | Kind of day | Trades | Won |
|---|---|---|---|
| B0 | reversal | 1216 | 57.6 |
| B0 | continuation | 1714 | 19.2 |
| B0 | chop | 871 | 28.8 |
| G1 | reversal | 428 | 50.2 |
| G1 | continuation | 55 | 9.1 |
| G1 | chop | 88 | 19.3 |
| C5 | reversal | 71 | 0 |
| C5 | continuation | 201 | 73.6 |
| C5 | chop | 48 | 27.1 |
| B0RD | reversal | 89 | 68.5 |
| B0RD | continuation | 96 | 30.2 |
| B0RD | chop | 53 | 28.3 |
