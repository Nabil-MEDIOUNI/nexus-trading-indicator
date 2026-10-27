# The drawings against TradingView on the lean sample (s1.2)

Written 2026-10-26 21:55 Berlin (16:55 New York). Captures by `tools/tv-capture.js` from the trader's TradingView Desktop
through the MCP connection, compared by `tools/tv-parity.js` (the Cockpit's `engine/nexus-overlay.js` on the capture's own
candles against every line, label and box the Nexus indicator drew). The trader's chart was KRAKEN:BTCUSD on 15m before the
captures and is on KRAKEN:BTCUSD 15m with the same four studies after them.

## The eleven coins not covered by the fixtures, 15m, 2026-10-26

Captures in `%LOCALAPPDATA%/nexus-cockpit/research/concepts/tv/<PAIR>-15.json`, about 5,360 candles each (56 days), the
parity output in `concepts/jobs/tv-parity-lean.out`. Ten kinds of object per capture: swing labels, overlay lines, swing
lines, session high and low lines, CHoCH and BOS lines and labels, previous levels, equal highs and lows, session boxes, the
EMA 8 and 14 on every candle.

| Coin | Candles | Kinds compared | Kinds agreeing |
|---|---|---|---|
| ETH | 5,363 | 10 | 10 |
| SOL | 5,363 | 10 | 10 |
| XRP | 5,363 | 10 | 10 |
| DOGE | 5,363 | 10 | 10 |
| LTC | 5,364 | 10 | 10 |
| ADA | 5,364 | 10 | 10 |
| BNB | 5,364 | 10 | 10 |
| DOT | 5,364 | 10 | 10 |
| JUP | 5,319 | 10 | 10 |
| CRV | 5,342 | 10 | 10 |
| LINK | 5,364 | 10 | 10 |

110 of 110 kinds agree, every object the same candle and the same price, the EMA within 1e-6 on every candle. With the
fixtures of 2026-09 (BTC on 1m, 5m, 15m, 1H, 4H, Daily, ALGO on 15m and 1H, ATOM on 1H and weekly, JTO on 5m, 15m and
Daily, `tests/nexus-overlay.test.js`) every one of the 15 coins now has a capture that agrees.

## The two old dates in 2020 through Bar Replay

Bar Replay on the trader's TradingView reaches 2020 on the Daily chart only. Started at 2020-03-12 on 15m and on 1H it
refuses ("the selected date may not have data for this timeframe"), started on the Daily it runs, and a switch to 15m
inside the replay keeps showing Daily candles. Inside the replay the capture holds the candles and none of the indicator's
drawings (0 lines, 0 labels, 0 boxes on 855 candles), so no drawing parity is possible on 2020 through replay with this
plan. What the replay gave instead is a candle check on old data, the Daily candles of 2017-11-08 to 2020-03-11 against the
Kraken history's Daily candles (`concepts/tv/replay-2020-03-12/BTCUSD-D.json`):

| Year | Daily candles compared | Agreeing to the tick | Differing |
|---|---|---|---|
| 2017 | 54 | 49 | 5 |
| 2018 | 365 | 345 | 20 |
| 2019 | 365 | 363 | 2 |
| 2020 | 71 | 71 | 0 |

The 27 differences are opens and closes (14 and 12) and one high and two lows, of a few dollars, the rare minutes where
TradingView's feed and Kraken's API differ (the known fact of `project_tv_vs_kraken_candles`, Kraken's API is the truth).
None in 2020, two in 2019. The drawing rules were verified on 2026 data on every timeframe and coin, and the old years use
the same candles the check above agrees on, so the drawings on 2019 and 2020 are covered by the engine's cut and warm up
tests rather than by a replay capture. The item is ticked on the eleven captures, with this limit written down.
