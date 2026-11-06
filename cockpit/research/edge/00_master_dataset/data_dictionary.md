# The master dataset: data dictionary (D142, stage 0)

Built by `build.js` from the Kraken history, one file per coin and timeframe (5m, 15m, 1H, 4H, Daily, Weekly), 2017-01-01 to the build day, outside OneDrive in `%LOCALAPPDATA%/nexus-research/research/edge/v1/`. Rows are candles, oldest first; every value is known at the candle's close (a higher timeframe from its last candle closed by then, a zone or a level from the moment it was known until it ended). NaN where a value does not exist. Distances are percent of the close, positive above it. Values are 32 bit floats (about 7 significant digits: a BTC price is exact to a few cents, enough for research; a fill is always read from the 1m candles); the time is whole minutes since 2017, exact. The 1m candles stay in the history database as the fill and exit reference.

The rules behind the values are the engine's own: `market.js` (structure, EMA, RSI), `fvg.js` (the trader's FVG, D19), `order-blocks.js` (the order block as the demand and supply zone), `sr-channels.js` and `liquidity-swings.js` (the trader's pines), `concepts.js` (equal highs and lows), `killzone-setups.js` (the sessions on the New York clock), `session-edge.js` (what a killzone did). `tests/features.test.js` is the cut test.

| Column | Meaning |
|---|---|
| `tmin` | the candle's open time as whole minutes since 2017-01-01 00:00 UTC (time = 2017-01-01 plus tmin minutes) |
| `open` | the open price |
| `high` | the high |
| `low` | the low |
| `close` | the close |
| `volume` | the volume |
| `swTrend` | swing trend of this timeframe (Nexus, pivot length 10): 1 up, -1 down |
| `swBias` | swing bias: 1 HH and HL, -1 LH and LL, 0 mixed |
| `swLegPos` | where the close sits in the live swing leg, 0 at the leg's start to 1 at its running extreme (premium or discount of the leg) |
| `swLegFrom` | the live leg's start price |
| `swLegTo` | the live leg's running extreme |
| `inState` | internal structure state (length 1): 1 bullish, -1 bearish, 0 none |
| `inEvent` | internal event on this candle: 1 bullish break, -1 bearish break, 0 none |
| `inChoch` | 1 when the event is a change of character, 0 for a break of structure or none |
| `inLevel` | the level the event broke |
| `emaFast` | the EMA of 8 closes (the Nexus fast line) |
| `emaSlow` | the EMA of 14 closes (the Nexus slow line) |
| `emaState` | EMA state: 1 close above both with the fast over the slow, -1 the mirror, 0 between |
| `rsi` | RSI 14 (TradingView's) |
| `relVol` | volume against the mean of the 20 candles before |
| `atr` | ATR 14 (Wilder) |
| `atrPct` | ATR 14 as a percent of the close |
| `sw_5m` | swing bias of 5m at the last 5m candle closed by this close (NaN below this timeframe) |
| `in_5m` | internal state of 5m at that moment |
| `ema_5m` | EMA state of 5m at that moment |
| `chochAge_5m` | candles of 5m since its last change of character (NaN when none) |
| `sw_15m` | swing bias of 15m at the last 15m candle closed by this close (NaN below this timeframe) |
| `in_15m` | internal state of 15m at that moment |
| `ema_15m` | EMA state of 15m at that moment |
| `chochAge_15m` | candles of 15m since its last change of character (NaN when none) |
| `sw_1h` | swing bias of 1h at the last 1h candle closed by this close (NaN below this timeframe) |
| `in_1h` | internal state of 1h at that moment |
| `ema_1h` | EMA state of 1h at that moment |
| `chochAge_1h` | candles of 1h since its last change of character (NaN when none) |
| `sw_4h` | swing bias of 4h at the last 4h candle closed by this close (NaN below this timeframe) |
| `in_4h` | internal state of 4h at that moment |
| `ema_4h` | EMA state of 4h at that moment |
| `chochAge_4h` | candles of 4h since its last change of character (NaN when none) |
| `sw_1d` | swing bias of 1d at the last 1d candle closed by this close (NaN below this timeframe) |
| `in_1d` | internal state of 1d at that moment |
| `ema_1d` | EMA state of 1d at that moment |
| `chochAge_1d` | candles of 1d since its last change of character (NaN when none) |
| `sw_1w` | swing bias of 1w at the last 1w candle closed by this close (NaN below this timeframe) |
| `in_1w` | internal state of 1w at that moment |
| `ema_1w` | EMA state of 1w at that moment |
| `chochAge_1w` | candles of 1w since its last change of character (NaN when none) |
| `pdhDist` | distance to the PDH (previous day, previous 4H, previous week high or low) in percent of the close, positive above the close |
| `pdhTaken` | 1 when price traded beyond it since it stood, 0 while it stands |
| `pdlDist` | distance to the PDL (previous day, previous 4H, previous week high or low) in percent of the close, positive above the close |
| `pdlTaken` | 1 when price traded beyond it since it stood, 0 while it stands |
| `p4hDist` | distance to the P4H (previous day, previous 4H, previous week high or low) in percent of the close, positive above the close |
| `p4hTaken` | 1 when price traded beyond it since it stood, 0 while it stands |
| `p4lDist` | distance to the P4L (previous day, previous 4H, previous week high or low) in percent of the close, positive above the close |
| `p4lTaken` | 1 when price traded beyond it since it stood, 0 while it stands |
| `pwhDist` | distance to the PWH (previous day, previous 4H, previous week high or low) in percent of the close, positive above the close |
| `pwhTaken` | 1 when price traded beyond it since it stood, 0 while it stands |
| `pwlDist` | distance to the PWL (previous day, previous 4H, previous week high or low) in percent of the close, positive above the close |
| `pwlTaken` | 1 when price traded beyond it since it stood, 0 while it stands |
| `fvgAbove_own` | distance in percent to the near edge of the nearest standing FVG (the trader's definition) of this timeframe above the close (NaN when none) |
| `fvgAboveSize_own` | its height in percent |
| `fvgBelow_own` | distance in percent to the near edge of the nearest standing FVG (the trader's definition) of this timeframe below the close (NaN when none) |
| `fvgBelowSize_own` | its height in percent |
| `obAbove_own` | distance in percent to the near edge of the nearest standing order block (demand or supply) of this timeframe above the close (NaN when none) |
| `obAboveSize_own` | its height in percent |
| `obBelow_own` | distance in percent to the near edge of the nearest standing order block (demand or supply) of this timeframe below the close (NaN when none) |
| `obBelowSize_own` | its height in percent |
| `fvgAbove_1h` | distance in percent to the near edge of the nearest standing FVG (the trader's definition) of 1h above the close (NaN when none) |
| `fvgAboveSize_1h` | its height in percent |
| `fvgBelow_1h` | distance in percent to the near edge of the nearest standing FVG (the trader's definition) of 1h below the close (NaN when none) |
| `fvgBelowSize_1h` | its height in percent |
| `obAbove_1h` | distance in percent to the near edge of the nearest standing order block (demand or supply) of 1h above the close (NaN when none) |
| `obAboveSize_1h` | its height in percent |
| `obBelow_1h` | distance in percent to the near edge of the nearest standing order block (demand or supply) of 1h below the close (NaN when none) |
| `obBelowSize_1h` | its height in percent |
| `fvgAbove_4h` | distance in percent to the near edge of the nearest standing FVG (the trader's definition) of 4h above the close (NaN when none) |
| `fvgAboveSize_4h` | its height in percent |
| `fvgBelow_4h` | distance in percent to the near edge of the nearest standing FVG (the trader's definition) of 4h below the close (NaN when none) |
| `fvgBelowSize_4h` | its height in percent |
| `obAbove_4h` | distance in percent to the near edge of the nearest standing order block (demand or supply) of 4h above the close (NaN when none) |
| `obAboveSize_4h` | its height in percent |
| `obBelow_4h` | distance in percent to the near edge of the nearest standing order block (demand or supply) of 4h below the close (NaN when none) |
| `obBelowSize_4h` | its height in percent |
| `inZoneKind` | the close is inside a standing zone: 0 none, 1 FVG, 2 order block, 3 S/R channel (the nearest timeframe first) |
| `inZoneTf` | that zone's timeframe code: 1 own, 2 1H, 3 4H, 4 15m |
| `srAbove_15m` | distance in percent to the nearest S/R channel edge of 15m above the close (the trader's pine, as it stood) |
| `srBelow_15m` | the same below |
| `srInside_15m` | 1 when the close is inside a 15m channel |
| `srAbove_1h` | distance in percent to the nearest S/R channel edge of 1h above the close (the trader's pine, as it stood) |
| `srBelow_1h` | the same below |
| `srInside_1h` | 1 when the close is inside a 1h channel |
| `srAbove_4h` | distance in percent to the nearest S/R channel edge of 4h above the close (the trader's pine, as it stood) |
| `srBelow_4h` | the same below |
| `srInside_4h` | 1 when the close is inside a 4h channel |
| `liqAbove_15m` | distance in percent to the nearest live Liquidity Swings level of 15m above |
| `liqBelow_15m` | the same below |
| `liqAbove_1h` | distance in percent to the nearest live Liquidity Swings level of 1h above |
| `liqBelow_1h` | the same below |
| `eqhDist_own` | distance in percent to the nearest standing equal highs of own above the close |
| `eqlDist_own` | the same for equal lows below |
| `eqhDist_15m` | distance in percent to the nearest standing equal highs of 15m above the close |
| `eqlDist_15m` | the same for equal lows below |
| `eqhDist_1h` | distance in percent to the nearest standing equal highs of 1h above the close |
| `eqlDist_1h` | the same for equal lows below |
| `asiaHighDist` | distance in percent to today's asia session high (NaN before the session ends) |
| `asiaHighTaken` | 1 once price traded beyond it after the session |
| `asiaLowDist` | the same for the low |
| `asiaLowTaken` | 1 once taken |
| `londonHighDist` | distance in percent to today's london session high (NaN before the session ends) |
| `londonHighTaken` | 1 once price traded beyond it after the session |
| `londonLowDist` | the same for the low |
| `londonLowTaken` | 1 once taken |
| `nyamHighDist` | distance in percent to today's nyam session high (NaN before the session ends) |
| `nyamHighTaken` | 1 once price traded beyond it after the session |
| `nyamLowDist` | the same for the low |
| `nyamLowTaken` | 1 once taken |
| `nypmHighDist` | distance in percent to today's nypm session high (NaN before the session ends) |
| `nypmHighTaken` | 1 once price traded beyond it after the session |
| `nypmLowDist` | the same for the low |
| `nypmLowTaken` | 1 once taken |
| `dayPos` | where the close sits in the previous day's range, 0 at its low to 1 at its high (above 1 or below 0 outside it) |
| `todayPos` | where the close sits in today's range so far (from Asia's start) |
| `window` | the window on the New York clock: 1 Asia, 2 London, 3 after London, 4 New York AM, 5 between New York AM and PM, 6 New York PM, 7 after New York PM |
| `minIntoWindow` | minutes since the window started |
| `hourNY` | the hour on the New York clock, with minutes as a fraction |
| `weekday` | the trading day's weekday, 0 Sunday to 6 Saturday |
| `kzBefore` | the last finished killzone today: 0 none yet, 2 London, 4 New York AM, 6 New York PM |
| `kzBeforeDid` | what it did against the session before it: 0 nothing, 1 reversal, 2 continuation, 3 both sides |

Codes: windows 1 Asia, 2 London, 3 after London, 4 New York AM, 5 between New York AM and PM, 6 New York PM, 7 after New York PM. Zone kinds 1 FVG, 2 order block, 3 S/R channel. Zone timeframes 1 own, 2 1H, 3 4H, 4 15m. What a killzone did: 0 nothing, 1 reversal, 2 continuation, 3 both sides.
