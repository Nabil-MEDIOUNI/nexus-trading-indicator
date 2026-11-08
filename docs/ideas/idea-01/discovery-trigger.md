# Idea 1, phase 5: the 5m reversal at the moment of its trigger

Written by `node cockpit/research/ideas/idea-01/why5m.js` on the trader's 5m trade (B0) on play_strict, 2019 to 7 November 2026, and the kinds of day of `discovery.md`. Observations only.

## A. The losers on reversal days: 516

| What killed it | Losers | Share | Median best R before the stop | Median past the stop after (R) | Median target R | Median wait to the fill (min) |
|---|---|---|---|---|---|---|
| stopped deep, then the target | 203 | 39.3 | 0.14 | 1.27 | 1.5 | 10 |
| stopped by a little (half R or less past the stop), then the target | 140 | 27.1 | 0.06 | 0.22 | 1.59 | 5 |
| went 1R or more first, the target was further than where price turned | 94 | 18.2 | 1.29 | 1.98 | 1.75 | 7 |
| went against in full | 54 | 10.5 | 0.32 | 5.02 | 1.31 | 4 |
| filled 20 minutes or more after the trigger, then stopped | 25 | 4.8 | 0.15 | 6.2 | 1.5 | 46 |

## B. Every trade's facts at the trigger, by the kind of day

| Fact at the trigger | Bucket | Trades | Reversal day | Continuation day | Chop | Won |
|---|---|---|---|---|---|---|
| minutes from the touch to the trigger | 30 or less | 988 | 48.9 | 28 | 23.1 | 34.6 |
| minutes from the touch to the trigger | 31 to 60 | 1682 | 31.9 | 44.5 | 23.7 | 34.5 |
| minutes from the touch to the trigger | 61 to 120 | 1043 | 18.1 | 59.5 | 22.3 | 31.9 |
| the 15m turned before the trigger | no | 3674 | 31.3 | 45.7 | 23 | 33.8 |
| the 15m turned before the trigger | yes | 127 | 52 | 26.8 | 21.3 | 29.9 |
| the push beyond the level before the trigger, ATR | 0.5 to 1 | 451 | 45.7 | 24.2 | 30.2 | 30.4 |
| the push beyond the level before the trigger, ATR | 1 to 2 | 601 | 33.6 | 37.9 | 28.5 | 33.4 |
| the push beyond the level before the trigger, ATR | 2 or more | 2121 | 22.5 | 58.3 | 19.2 | 34.5 |
| the push beyond the level before the trigger, ATR | under 0.5 | 628 | 52.5 | 22.5 | 25 | 33.4 |
| the risk, ATR | 0.5 to 1 | 498 | 28.7 | 41.8 | 29.5 | 30.5 |
| the risk, ATR | 1 to 2 | 1194 | 33.2 | 41.4 | 25.5 | 33.7 |
| the risk, ATR | 2 or more | 2030 | 32 | 48 | 20 | 35 |
| the turning leg's volume against the sweep's | 0.5 to 1 | 1305 | 26.6 | 50.3 | 23.1 | 33.1 |
| the turning leg's volume against the sweep's | 1 to 2 | 1734 | 40 | 35.9 | 24 | 35 |
| the turning leg's volume against the sweep's | 2 or more | 128 | 23.4 | 57 | 19.5 | 26.6 |
| the turning leg's volume against the sweep's | under 0.5 | 634 | 22.9 | 57.1 | 20 | 32.6 |
| the trigger's close past its line, R | 0.5 to 1 | 377 | 34.2 | 43.8 | 22 | 33.4 |
| the trigger's close past its line, R | 1 to 2 | 112 | 35.7 | 46.4 | 17.9 | 30.4 |
| the trigger's close past its line, R | under 0.5 | 3285 | 31.5 | 45.2 | 23.3 | 33.7 |
| 5m swing | against | 3670 | 30.7 | 46.1 | 23.2 | 33.6 |
| 5m swing | with | 131 | 68.7 | 17.6 | 13.7 | 35.9 |
| 5m internal | with | 3801 | 32 | 45.1 | 22.9 | 33.7 |
| 5m ema | against | 342 | 20.5 | 59.6 | 19.9 | 31 |
| 5m ema | neither | 3241 | 31.1 | 45.7 | 23.1 | 33.8 |
| 5m ema | with | 218 | 62.8 | 12.8 | 24.3 | 35.3 |
| 5m rsi on the trade's side | 40 to 50 | 2262 | 29 | 45.9 | 25.1 | 33.8 |
| 5m rsi on the trade's side | 50 to 60 | 884 | 50.7 | 27.8 | 21.5 | 36.7 |
| 5m rsi on the trade's side | under 40 | 601 | 11 | 70.7 | 18.3 | 29.1 |
| 5m last break | CHoCH with | 3801 | 32 | 45.1 | 22.9 | 33.7 |
| 15m swing | against | 3213 | 30.6 | 47.2 | 22.2 | 34 |
| 15m swing | with | 588 | 39.8 | 33.3 | 26.9 | 32.1 |
| 15m internal | against | 3619 | 30.6 | 46.3 | 23 | 33.6 |
| 15m internal | with | 182 | 58.8 | 20.9 | 20.3 | 34.6 |
| 15m ema | against | 3329 | 29 | 47.9 | 23.2 | 33.6 |
| 15m ema | neither | 456 | 52.2 | 26.3 | 21.5 | 34.4 |
| 15m rsi on the trade's side | 40 to 50 | 1595 | 44.5 | 31.3 | 24.1 | 36.6 |
| 15m rsi on the trade's side | 50 to 60 | 116 | 77.6 | 13.8 | 8.6 | 38.8 |
| 15m rsi on the trade's side | under 40 | 2088 | 19.8 | 57.4 | 22.8 | 31.2 |
| 15m last break | BOS against | 2229 | 28.3 | 48 | 23.8 | 33.3 |
| 15m last break | CHoCH against | 1390 | 34.5 | 43.7 | 21.9 | 34.1 |
| 15m last break | CHoCH with | 165 | 57.6 | 22.4 | 20 | 32.7 |
| 1h swing | against | 2037 | 29.9 | 49.5 | 20.6 | 33.4 |
| 1h swing | with | 1764 | 34.4 | 40 | 25.6 | 34 |
| 1h internal | against | 2954 | 27.9 | 48.7 | 23.4 | 33.1 |
| 1h internal | with | 847 | 46.2 | 32.5 | 21.4 | 35.7 |
| 1h ema | against | 2417 | 29.1 | 48.8 | 22.1 | 33.1 |
| 1h ema | neither | 1263 | 35.9 | 39.2 | 24.9 | 34.8 |
| 1h ema | with | 121 | 47.9 | 33.1 | 19 | 32.2 |
| 1h rsi on the trade's side | 40 to 50 | 1601 | 33.8 | 43.5 | 22.7 | 33.3 |
| 1h rsi on the trade's side | 50 to 60 | 766 | 41.8 | 33.2 | 25.1 | 36.8 |
| 1h rsi on the trade's side | 60 or more | 115 | 40 | 27.8 | 32.2 | 38.3 |
| 1h rsi on the trade's side | under 40 | 1319 | 23.4 | 55.5 | 21.1 | 31.9 |
| 1h last break | BOS against | 1443 | 27.4 | 50.6 | 22 | 33.9 |
| 1h last break | BOS with | 434 | 42.6 | 31.8 | 25.6 | 35.3 |
| 1h last break | CHoCH against | 1511 | 28.5 | 46.9 | 24.6 | 32.4 |
| 1h last break | CHoCH with | 413 | 49.9 | 33.2 | 16.9 | 36.1 |
| 4h swing | against | 1939 | 32 | 48.3 | 19.8 | 32.7 |
| 4h swing | with | 1858 | 31.9 | 41.8 | 26.3 | 34.7 |
| 4h internal | against | 2033 | 30.6 | 48.9 | 20.5 | 33.8 |
| 4h internal | with | 1764 | 33.5 | 40.7 | 25.8 | 33.4 |
| 4h ema | against | 1683 | 29.4 | 50.1 | 20.4 | 33.6 |
| 4h ema | neither | 990 | 32 | 45.8 | 22.2 | 33.5 |
| 4h ema | with | 1124 | 35.7 | 37 | 27.3 | 33.8 |
| 4h rsi on the trade's side | 40 to 50 | 1209 | 33.1 | 46.4 | 20.5 | 34.3 |
| 4h rsi on the trade's side | 50 to 60 | 1055 | 32.4 | 43.9 | 23.7 | 31 |
| 4h rsi on the trade's side | 60 or more | 598 | 34.8 | 34.8 | 30.4 | 37 |
| 4h rsi on the trade's side | under 40 | 935 | 28.1 | 51.4 | 20.4 | 33.7 |
| 4h last break | BOS against | 1009 | 30.2 | 51 | 18.7 | 31.9 |
| 4h last break | BOS with | 939 | 32.9 | 40.3 | 26.8 | 33.9 |
| 4h last break | CHoCH against | 1024 | 31 | 46.9 | 22.2 | 35.7 |
| 4h last break | CHoCH with | 825 | 34.2 | 41.2 | 24.6 | 33 |
