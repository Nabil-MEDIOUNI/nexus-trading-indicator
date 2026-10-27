# The feature check (s0.9)

Written 2026-10-26 by `01_audit/feature_check.py` from `04_setups/setups.json` (written 2026-10-25 17:25 Berlin (12:25 New York), 98 setups of 8 families, all of base L, all at 1.5R). The question of section 4.3 of the program for every feature: is it an indicator the Cockpit chart draws, the chart's clock and session boxes, a drawing tool with its rule, or neither.

The four classes:

- **indicator**: a drawn module of `web/indicators.js` (market structure, CHoCH and BOS, EMA channel, sessions, previous period levels, equal highs and lows, the market direction table, FVG, Liquidity Swings, S/R channels, RSI, Volume) with the rules of `engine/drawn.js`, or a distance, a ratio or a state read from what it draws, with the level ledger for whether a level stands.
- **clock**: the chart's time axis and the session boxes (the window, the minutes into it, the hour, the weekday). Not computed from the candles, allowed by the Time factors of 5.5.
- **tool**: one of the seven drawing tools of 4.3 under its rule. The fib retracement needs the trader's approval and the blind test of stage 3 before it decides a trade. The position tool is the trade's own entry, stop and target.
- **neither**: a number no module draws and no tool gives. A setup with such a feature is judged and reported, flagged, and never one of the trader's trades.

## The counts

- Distinct features used by the 98 setups: 92. Indicator 69, clock 6, tool 2, neither 15.
- Setups with at least one feature that is neither: 29 (F2, F6, F8, F9, F13, F22, F25, F28, F29, F30, F34, F36, F37, F42, F48, F54, F55, F56, F57, F64, F72, F73, F76, F83, F87, F89, F90, F92, F98).
- Order block setups (order block in a feature or in the words): 21 (F2, F6, F8, F9, F13, F22, F29, F30, F34, F37, F42, F54, F56, F57, F73, F76, F87, F89, F90, F92, F98). 19 read an order block distance or size, 2 ask for the close inside an order block (`inside a zone` equal to 2). They stay learning only.
- Setups flagged in all (neither or order block): 29.
- Setups that read order blocks hidden inside a mixed feature (the path features and the zone's timeframe, whose level list holds the order block columns) and are not among the 21: 8 (F1, F5, F10, F18, F19, F27, F64, F84). These features are indicator features once rebuilt without order blocks, stage 1 does it. Until then these setups are reported with the flag too.
- Setups whose stop is the zone stop (past the far side of the FVG, S/R channel or order block holding the sweep's extreme) and are not flagged otherwise: 7 (F7, F10, F26, F38, F62, F82, F93). The order block share of that stop is not drawn, stage 1 rebuilds the stop without it.
- The cases of section 5: 69 rows. Indicator 47, clock 4, tool 13, neither 5. The neither rows are statistics over the last 20 days and the opening range, which no module draws: the trader decides in s0.11 whether they get a drawn definition or leave the factor table.

## The 98 setups' features

| Feature | Setups using it | Class | On the chart as | The engine column or field |
|---|---|---|---|---|
| position in the swing leg | 24 | tool | the fib retracement drawn on the swing leg (4.3): 0 at the leg's start, 1 at its running extreme, the leg from the market structure module. The setups' thresholds (0.112, 0.37 and so on) are not the tool's levels, and the tool's rule awaits the trader's approval and the blind test of stage 3 | `swLegPos` |
| weekday | 21 | clock | the chart's clock, the trading day's weekday (0 Sunday to 6 Saturday) | `weekday` |
| second round: h1With | 19 | indicator | the market structure module and the market direction table: the 1H swing with the trade | `session-edge2 f.h1With (h1.swing equals side)` |
| second round: trendWith | 18 | indicator | the market structure module and the market direction table: the Daily and the 4H swing both with the trade | `session-edge2 f.trendWith` |
| position in today's range toward the trade | 10 | indicator | the sessions module: where price sits between today's low and high so far (from Asia's start), read off the session boxes' edges. An extreme made between two boxes is not drawn, stage 1 defines the reading exactly | `todayPos (1 minus todayPos for a sell)` |
| Liquidity Swings 1H distance ahead | 9 | indicator | the Liquidity Swings module (1H levels on lower charts, liquidity-swings.js, drawn.liquidityShown), the distance to the nearest live level | `liqAbove_1h or liqBelow_1h` |
| position in the previous day's range toward the trade | 9 | indicator | the previous period levels module: where price sits between the previous Daily low and high, 0 to 1, turned toward the trade | `dayPos (1 minus dayPos for a sell)` |
| candles since the 15m change of character | 8 | indicator | the CHoCH and BOS module: the age of the last drawn 15m CHoCH label, counted in 15m candles on the chart | `chochAge_15m` |
| Liquidity Swings 1H distance behind | 7 | indicator | the Liquidity Swings module (1H levels on lower charts, liquidity-swings.js, drawn.liquidityShown), the distance to the nearest live level | `liqAbove_1h or liqBelow_1h` |
| S/R channel 15m distance behind | 7 | indicator | the S/R channels module (15m channels on lower charts, sr-channels.js, drawn.srShown), the distance to the nearest channel edge | `srAbove_15m or srBelow_15m` |
| 1H RSI on the trade's side | 6 | indicator | the RSI pane on the 1H chart (RSI 14), read as its distance from 50 toward the trade | `htf.rsi_1h (the 1H row's rsi)` |
| 5m RSI on the trade's side | 6 | indicator | the RSI pane on the 5m chart (RSI 14), read as its distance from 50 toward the trade | `rsi` |
| minutes from the window's start to the confirmation | 6 | clock | the session box and the chart's clock: minutes from the window's open to the confirming close | `lvl.confMin (session-edge2 label, T minus x.start)` |
| 15m RSI on the trade's side | 5 | indicator | the RSI pane on the 15m chart (RSI 14), read as its distance from 50 toward the trade | `htf.rsi_15m (the 15m row's rsi)` |
| candles since the 1H change of character | 5 | indicator | the CHoCH and BOS module: the age of the last drawn 1H CHoCH label, counted in 1H candles on the chart | `chochAge_1h` |
| minutes from the window's start to the take | 5 | clock | the session box and the chart's clock: minutes from the window's open to the 1m wick that reached the level | `lvl.touchMin (session-edge2 label, x.touchAt)` |
| previous 4H level distance behind | 5 | indicator | the previous period levels module (the previous Daily, 4H and Weekly high and low, killzone-setups.js), the distance to the level | `p4hDist or p4lDist` |
| previous week level distance behind | 5 | indicator | the previous period levels module (the previous Daily, 4H and Weekly high and low, killzone-setups.js), the distance to the level | `pwhDist or pwlDist` |
| the reference range percent | 5 | indicator | the sessions module: the reference box's height as a percent of price, a distance between its drawn high and low | `lvl.refRangePct (base_l.js, 100 times refHigh minus refLow over the close)` |
| 15m ATR percent | 4 | neither | the ATR 14 as a percent of price. The chart draws no ATR and no module shows it as a number | `htf.atrPct_15m (the 15m row's atrPct)` |
| 5m relative volume | 4 | indicator | the Volume indicator on the 5m chart: the candle's bar against the mean of the 20 bars before it. The chart draws the bars and no average line, so the trader reads the bar against the bars before it (5.5 uses the same reading, the threshold 1.5 fixed in rules.md) | `relVol` |
| FVG 5m distance behind | 4 | indicator | the FVG module (5m gaps, fvg.js, drawn.fvgShown). The column reads every standing gap of the trader's definition, the chart draws only fresh gaps at least 0.25 ATR tall, the nearest per side (stage 1 checks the gap between the two) | `fvgAbove_own or fvgBelow_own by the trade's side` |
| London session level distance ahead | 4 | indicator | the sessions module (the London box's high and low), the distance to the box edge | `londonHighDist or londonLowDist` |
| S/R channel 4H distance behind | 4 | indicator | the S/R channels module (4H channels on lower charts, sr-channels.js, drawn.srShown), the distance to the nearest channel edge | `srAbove_4h or srBelow_4h` |
| equal highs or lows 1H distance ahead | 4 | indicator | the equal highs and lows module (1H, pivots of 3 within 0.1 ATR, market.js), the distance to the nearest standing pair | `eqhDist_1h or eqlDist_1h` |
| levels in the path before 1.5R | 4 | indicator | distances in R to the drawn levels (previous period levels, FVG, S/R channels, Liquidity Swings, equal highs and lows, session boxes). The level list of autopsy-rules.js LEVELS also holds the order block columns, which the chart does not draw: the feature must be rebuilt without them before it decides a trade | `autopsy-rules.path over LEVELS with risk.riskPctSweep` |
| order block 4H distance ahead | 4 | neither | an order block. The chart draws no order blocks and the research does not use them (4.3, the trader on 2026-10-26) | `obAbove_4h or obBelow_4h` |
| previous week level distance ahead | 4 | indicator | the previous period levels module (the previous Daily, 4H and Weekly high and low, killzone-setups.js), the distance to the level | `pwhDist or pwlDist` |
| 15m relative volume | 3 | indicator | the Volume indicator on the 15m chart: the candle's bar against the mean of the 20 bars before it. The chart draws the bars and no average line, so the trader reads the bar against the bars before it (5.5 uses the same reading, the threshold 1.5 fixed in rules.md) | `htf.relVol_15m (the 15m row's relVol)` |
| 1H relative volume | 3 | indicator | the Volume indicator on the 1H chart: the candle's bar against the mean of the 20 bars before it. The chart draws the bars and no average line, so the trader reads the bar against the bars before it (5.5 uses the same reading, the threshold 1.5 fixed in rules.md) | `htf.relVol_1h (the 1H row's relVol)` |
| 4H RSI on the trade's side | 3 | indicator | the RSI pane on the 4H chart (RSI 14), read as its distance from 50 toward the trade | `htf.rsi_4h (the 4H row's rsi)` |
| Asia session level distance ahead | 3 | indicator | the sessions module (the Asia box's high and low), the distance to the box edge | `asiaHighDist or asiaLowDist` |
| FVG 1H distance behind | 3 | indicator | the FVG module (1H gaps, fvg.js, drawn.fvgShown). The column reads every standing gap of the trader's definition, the chart draws only fresh gaps at least 0.25 ATR tall, the nearest per side (stage 1 checks the gap between the two) | `fvgAbove_1h or fvgBelow_1h by the trade's side` |
| FVG 1H size behind | 3 | indicator | the FVG module (1H gaps, fvg.js, drawn.fvgShown). The column reads every standing gap of the trader's definition, the chart draws only fresh gaps at least 0.25 ATR tall, the nearest per side (stage 1 checks the gap between the two) | `fvgAboveSize_1h or fvgBelowSize_1h by the trade's side` |
| FVG 4H distance behind | 3 | indicator | the FVG module (4H gaps, fvg.js, drawn.fvgShown). The column reads every standing gap of the trader's definition, the chart draws only fresh gaps at least 0.25 ATR tall, the nearest per side (stage 1 checks the gap between the two) | `fvgAbove_4h or fvgBelow_4h by the trade's side` |
| FVG 5m distance ahead | 3 | indicator | the FVG module (5m gaps, fvg.js, drawn.fvgShown). The column reads every standing gap of the trader's definition, the chart draws only fresh gaps at least 0.25 ATR tall, the nearest per side (stage 1 checks the gap between the two) | `fvgAbove_own or fvgBelow_own by the trade's side` |
| S/R channel 1H distance behind | 3 | indicator | the S/R channels module (1H channels on lower charts, sr-channels.js, drawn.srShown), the distance to the nearest channel edge | `srAbove_1h or srBelow_1h` |
| equal highs or lows 5m distance behind | 3 | indicator | the equal highs and lows module (5m, pivots of 3 within 0.1 ATR, market.js), the distance to the nearest standing pair | `eqhDist_own or eqlDist_own` |
| nearest level behind in R | 3 | indicator | distances in R to the drawn levels (previous period levels, FVG, S/R channels, Liquidity Swings, equal highs and lows, session boxes). The level list of autopsy-rules.js LEVELS also holds the order block columns, which the chart does not draw: the feature must be rebuilt without them before it decides a trade | `autopsy-rules.path over LEVELS with risk.riskPctSweep` |
| order block 1H distance behind | 3 | neither | an order block. The chart draws no order blocks and the research does not use them (4.3, the trader on 2026-10-26) | `obAbove_1h or obBelow_1h` |
| order block 5m size ahead | 3 | neither | an order block. The chart draws no order blocks and the research does not use them (4.3, the trader on 2026-10-26) | `obAboveSize_own or obBelowSize_own` |
| previous 4H level distance ahead | 3 | indicator | the previous period levels module (the previous Daily, 4H and Weekly high and low, killzone-setups.js), the distance to the level | `p4hDist or p4lDist` |
| previous day level distance behind | 3 | indicator | the previous period levels module (the previous Daily, 4H and Weekly high and low, killzone-setups.js), the distance to the level | `pdhDist or pdlDist` |
| 15m EMA | 2 | indicator | the EMA channel module and the market direction table (15m EMA state) | `ema_15m` |
| 4H relative volume | 2 | indicator | the Volume indicator on the 4H chart: the candle's bar against the mean of the 20 bars before it. The chart draws the bars and no average line, so the trader reads the bar against the bars before it (5.5 uses the same reading, the threshold 1.5 fixed in rules.md) | `htf.relVol_4h (the 4H row's relVol)` |
| FVG 1H distance ahead | 2 | indicator | the FVG module (1H gaps, fvg.js, drawn.fvgShown). The column reads every standing gap of the trader's definition, the chart draws only fresh gaps at least 0.25 ATR tall, the nearest per side (stage 1 checks the gap between the two) | `fvgAbove_1h or fvgBelow_1h by the trade's side` |
| FVG 5m size ahead | 2 | indicator | the FVG module (5m gaps, fvg.js, drawn.fvgShown). The column reads every standing gap of the trader's definition, the chart draws only fresh gaps at least 0.25 ATR tall, the nearest per side (stage 1 checks the gap between the two) | `fvgAboveSize_own or fvgBelowSize_own by the trade's side` |
| New York AM level ahead taken | 2 | indicator | the sessions module with the level ledger (the New York AM box edge taken or standing) | `nyamHighTaken or nyamLowTaken` |
| S/R channel 1H distance ahead | 2 | indicator | the S/R channels module (1H channels on lower charts, sr-channels.js, drawn.srShown), the distance to the nearest channel edge | `srAbove_1h or srBelow_1h` |
| S/R channel 4H distance ahead | 2 | indicator | the S/R channels module (4H channels on lower charts, sr-channels.js, drawn.srShown), the distance to the nearest channel edge | `srAbove_4h or srBelow_4h` |
| candles since the Daily change of character | 2 | indicator | the CHoCH and BOS module: the age of the last drawn Daily CHoCH label, counted in Daily candles on the chart | `chochAge_1d` |
| equal highs or lows 1H distance behind | 2 | indicator | the equal highs and lows module (1H, pivots of 3 within 0.1 ATR, market.js), the distance to the nearest standing pair | `eqhDist_1h or eqlDist_1h` |
| equal highs or lows 5m distance ahead | 2 | indicator | the equal highs and lows module (5m, pivots of 3 within 0.1 ATR, market.js), the distance to the nearest standing pair | `eqhDist_own or eqlDist_own` |
| hour New York | 2 | clock | the chart's clock, the hour in New York | `hourNY` |
| inside a zone | 2 | neither | the close inside a standing zone, the setups ask for an order block (value 2). The chart draws no order blocks | `inZoneKind` |
| inside an S/R channel 15m | 2 | indicator | the S/R channels module (15m), the close inside a channel | `srInside_15m` |
| minutes into the window | 2 | clock | the session box and the chart's clock: minutes since the window opened | `minIntoWindow` |
| order block 1H distance ahead | 2 | neither | an order block. The chart draws no order blocks and the research does not use them (4.3, the trader on 2026-10-26) | `obAbove_1h or obBelow_1h` |
| order block 1H size ahead | 2 | neither | an order block. The chart draws no order blocks and the research does not use them (4.3, the trader on 2026-10-26) | `obAboveSize_1h or obBelowSize_1h` |
| order block 1H size behind | 2 | neither | an order block. The chart draws no order blocks and the research does not use them (4.3, the trader on 2026-10-26) | `obAboveSize_1h or obBelowSize_1h` |
| order block 5m distance ahead | 2 | neither | an order block. The chart draws no order blocks and the research does not use them (4.3, the trader on 2026-10-26) | `obAbove_own or obBelow_own` |
| previous day level distance ahead | 2 | indicator | the previous period levels module (the previous Daily, 4H and Weekly high and low, killzone-setups.js), the distance to the level | `pdhDist or pdlDist` |
| second round: lateTake | 2 | clock | the session box and the chart's clock: the take 30 minutes or more after the window opened | `session-edge2 f.lateTake` |
| 15m swing | 1 | indicator | the market structure module and the market direction table (15m swing: up, down or mixed, with or against the trade) | `sw_15m` |
| 1H ATR percent | 1 | neither | the ATR 14 as a percent of price. The chart draws no ATR and no module shows it as a number | `htf.atrPct_1h (the 1H row's atrPct)` |
| 1H swing | 1 | indicator | the market structure module and the market direction table (1H swing: up, down or mixed, with or against the trade) | `sw_1h` |
| 4H ATR percent | 1 | neither | the ATR 14 as a percent of price. The chart draws no ATR and no module shows it as a number | `htf.atrPct_4h (the 4H row's atrPct)` |
| 4H swing | 1 | indicator | the market structure module and the market direction table (4H swing: up, down or mixed, with or against the trade) | `sw_4h` |
| 5m ATR percent | 1 | neither | the ATR 14 as a percent of price. The chart draws no ATR and no module shows it as a number | `atrPct` |
| Asia session level distance behind | 1 | indicator | the sessions module (the Asia box's high and low), the distance to the box edge | `asiaHighDist or asiaLowDist` |
| Daily internal | 1 | indicator | the CHoCH and BOS module and the market direction table (Daily internal state) | `in_1d` |
| Daily swing | 1 | indicator | the market structure module and the market direction table (Daily swing: up, down or mixed, with or against the trade) | `sw_1d` |
| FVG 1H size ahead | 1 | indicator | the FVG module (1H gaps, fvg.js, drawn.fvgShown). The column reads every standing gap of the trader's definition, the chart draws only fresh gaps at least 0.25 ATR tall, the nearest per side (stage 1 checks the gap between the two) | `fvgAboveSize_1h or fvgBelowSize_1h by the trade's side` |
| FVG 4H size ahead | 1 | indicator | the FVG module (4H gaps, fvg.js, drawn.fvgShown). The column reads every standing gap of the trader's definition, the chart draws only fresh gaps at least 0.25 ATR tall, the nearest per side (stage 1 checks the gap between the two) | `fvgAboveSize_4h or fvgBelowSize_4h by the trade's side` |
| Liquidity Swings 15m distance ahead | 1 | indicator | the Liquidity Swings module (15m levels on lower charts, liquidity-swings.js, drawn.liquidityShown), the distance to the nearest live level | `liqAbove_15m or liqBelow_15m` |
| New York AM session level distance behind | 1 | indicator | the sessions module (the New York AM box's high and low), the distance to the box edge | `nyamHighDist or nyamLowDist` |
| New York PM session level distance ahead | 1 | indicator | the sessions module (the New York PM box's high and low), the distance to the box edge | `nypmHighDist or nypmLowDist` |
| S/R channel 15m distance ahead | 1 | indicator | the S/R channels module (15m channels on lower charts, sr-channels.js, drawn.srShown), the distance to the nearest channel edge | `srAbove_15m or srBelow_15m` |
| Weekly EMA | 1 | indicator | the EMA channel module and the market direction table (Weekly EMA state) | `ema_1w` |
| before the window | 1 | indicator | the sessions module with the level ledger: which edge of the reference box was taken before the window opened (0 neither, 1 the high, 2 the low, 3 both) | `lvl.before (base_l.js BEFORE codes)` |
| candles since the 4H change of character | 1 | indicator | the CHoCH and BOS module: the age of the last drawn 4H CHoCH label, counted in 4H candles on the chart | `chochAge_4h` |
| candles since the 5m change of character | 1 | indicator | the CHoCH and BOS module: the age of the last drawn 5m CHoCH label, counted in 5m candles on the chart | `chochAge_5m` |
| equal highs or lows 15m distance ahead | 1 | indicator | the equal highs and lows module (15m, pivots of 3 within 0.1 ATR, market.js), the distance to the nearest standing pair | `eqhDist_15m or eqlDist_15m` |
| nearest level ahead in R | 1 | indicator | distances in R to the drawn levels (previous period levels, FVG, S/R channels, Liquidity Swings, equal highs and lows, session boxes). The level list of autopsy-rules.js LEVELS also holds the order block columns, which the chart does not draw: the feature must be rebuilt without them before it decides a trade | `autopsy-rules.path over LEVELS with risk.riskPctSweep` |
| order block 5m distance behind | 1 | neither | an order block. The chart draws no order blocks and the research does not use them (4.3, the trader on 2026-10-26) | `obAbove_own or obBelow_own` |
| order block 5m size behind | 1 | neither | an order block. The chart draws no order blocks and the research does not use them (4.3, the trader on 2026-10-26) | `obAboveSize_own or obBelowSize_own` |
| risk percent with the sweep stop | 1 | tool | the position tool: the trade's own distance from the entry to a stop past the sweep's extreme, in percent (4.1, a stop beyond 3 percent is not a trade) | `risk.riskPctSweep` |
| second round: d1IntWith | 1 | indicator | the CHoCH and BOS module and the market direction table: the Daily internal state with the trade | `session-edge2 f.d1IntWith` |
| second round: shallow | 1 | neither | the sweep's depth past the level under 0.25 of the 1H ATR. The distance to the level is drawn, the ATR is not, so the trader cannot read the threshold from the chart | `session-edge2 f.shallow` |
| second round: takesP4 | 1 | indicator | the previous period levels module with the level ledger: the sweep took the previous 4H high or low and closed back inside by the order | `session-edge2 f.takesP4` |
| second round: trendAgainst | 1 | indicator | the market structure module and the market direction table: the Daily and the 4H swing both against the trade | `session-edge2 f.trendAgainst` |
| the zone's timeframe | 1 | indicator | the timeframe of the nearest standing zone the close sits in (FVG, S/R channel, or an order block, the nearest timeframe first). The order block share is not drawn, the feature must be rebuilt without it before it decides a trade | `inZoneTf (1 own, 2 1H, 3 4H, 4 15m)` |

## The setups' geometry

| Field | Values and setups | On the chart as |
|---|---|---|
| stopKind | sweep 69, swing 19, zone 10 | sweep: past the sweep's extreme up to the order (P1 of 5.4, the trade's own stop on the candles). swing: past the last confirmed 15m swing that stands (P4, the market structure module). zone: past the far side of the FVG, S/R channel or order block holding the sweep's extreme (the FVG and S/R modules, the order block share not drawn) |
| entry | close 87, close (the key missing, read as close) 10, mid 1 | close: a market entry at the confirming close (N1 or N2 of 5.4). mid: a limit at the middle between the sweep's extreme and the confirming close (N5, the fib 0.5 of the turn, needs its own rule) |
| conf | 1 48, 2 50 | 1: the 5m close confirms (N1). 2: the 15m close confirms (N2) |
| kind | 1 84, 2 14 | 1: reversal from the reference level. 2: break through it (continuation) |
| target | 1.5R 98 | G1 of 5.4 |
| pair | London against Asia 15, New York PM against New York AM 3, after London against London 31, New York midday against New York AM 16, after New York PM against New York PM 21, Asia against yesterday's New York PM 5, Asia against yesterday's whole day 7 | the window and its reference session: the sessions module (the boxes) |

Families: After London: London high or low reversal (31), After NY PM: NY PM high or low reversal (21), NY midday: NY AM high or low reversal (16), London: Asia high or low break (9), Asia: yesterday high or low reversal (7), London: Asia high or low reversal (6), Asia: yesterday's NY PM high or low break (5), NY PM: NY AM high or low reversal (3).

## The cases of section 5

| Section | Case | Class | On the chart as |
|---|---|---|---|
| 5.1 | Killzone levels: yesterday's New York PM, today's Asia, London, New York AM, Lunch, New York PM high and low | indicator | the sessions module (the killzone boxes), alive while the level ledger says so |
| 5.1 | Daily levels: previous Daily, 4H and Weekly high and low | indicator | the previous period levels module, alive while the level ledger says so |
| 5.4 | N1 the 5m close, N2 the 15m close, N3 the 5m close confirmed by the next 15m close | tool | the trade's own entry (the position tool), decided on a closed candle |
| 5.4 | N4 a limit at the level after the deciding close | indicator | the drawn level itself (sessions or previous period levels) |
| 5.4 | N5 a limit at the middle of the breakout or sweep candle | tool | a fib 0.5 on one candle. Not the fib rule of 4.3 (the swing leg), so it needs its own rule from the trader before it decides a trade |
| 5.4 | N6 a limit at the FVG the move left | indicator | the FVG module |
| 5.4 | N7 a 1m CHoCH confirming the 5m close | indicator | the CHoCH and BOS module on the 1m chart |
| 5.4 | N8 a limit at the fib 0.5 of the swing leg into the touch | tool | the fib retracement with its rule of 4.3, after the blind test |
| 5.4 | P1 past the sweep's extreme or the breakout candle | tool | the trade's own stop on the candles (the position tool) |
| 5.4 | P2 past the far side of the 15 minutes before the entry | tool | the trade's own stop on the candles |
| 5.4 | P3 past the last 5m swing, P4 past the last 15m swing, P5 past the swing leg | indicator | the market structure module (the drawn pivots and the leg) |
| 5.4 | P6 back inside the level by the sweep's depth | indicator | a distance from the drawn level (sessions or previous period levels) by the sweep's own depth on the candles |
| 5.4 | G1 1.5R and G2 1.2R, 2R, 2.5R, 3R | tool | the trade's own target in R (the position tool and the ruler) |
| 5.4 | G3 the other side of the box | indicator | the sessions module |
| 5.4 | G4 the next untouched level in the trade's direction | indicator | every drawn level with the level ledger |
| 5.4 | G5 the nearest liquidity: a Liquidity Swings level, equal highs or lows | indicator | the Liquidity Swings module and the equal highs and lows module (the liquidity line of 4.3) |
| 5.4 | G6 the fib extension 0.236 or 0.618 beyond the swing leg | tool | the fib retracement with its rule of 4.3, after the blind test |
| 5.5 | Bias: swing structure on 1W, 1D, 4H, 1H, 15m | indicator | the market structure module and the market direction table |
| 5.5 | Bias: internal structure on the same | indicator | the CHoCH and BOS module and the market direction table |
| 5.5 | Bias: EMA channel on the same | indicator | the EMA channel module and the market direction table |
| 5.5 | Bias: alignment of the 1D, 4H, 1H and 15m swing, 0 to 4 agree | indicator | the market direction table, how many rows agree |
| 5.5 | Bias: swing against internal on 4H and 1H | indicator | the market direction table, two of its rows compared |
| 5.5 | Location: price in yesterday's range | indicator | the previous period levels module (the previous Daily high and low) |
| 5.5 | Location: price in today's range so far | indicator | the sessions module, the day's extremes read off the session boxes. An extreme made between two boxes is not drawn, the definition of s0.11 must say what is read then |
| 5.5 | Location: price against the box's middle, discount or premium | indicator | the sessions module, the middle of the drawn box |
| 5.5 | Location: previous Daily, 4H, Weekly level near or far, three distances | indicator | the previous period levels module, distances in percent of price |
| 5.5 | Location: FVG of 15m, 1H, 4H, Daily at the level, between the level and the target, none | indicator | the FVG module |
| 5.5 | Location: S/R channel of 15m, 1H, 4H, the same | indicator | the S/R channels module |
| 5.5 | Location: a 1H, 4H or Daily S/R channel reached, demand or supply | indicator | the S/R channels module (the demand and supply zones of 4.3) |
| 5.5 | Location: Liquidity Swings level of 15m, 1H, 4H and its zone volume high or low | indicator | the Liquidity Swings module, which draws the zone's traded volume |
| 5.5 | Location: equal highs or lows at the level | indicator | the equal highs and lows module |
| 5.5 | Location: the nearest untouched level with the bias and against it, three distances | indicator | every drawn level with the level ledger |
| 5.5 | Location: the level's age, minutes since its box ended | clock | the session box and the chart's clock |
| 5.5 | Time: the window and the minute into it | clock | the session box and the chart's clock |
| 5.5 | Time: the sequence, what each ended killzone did today and yesterday's New York PM | indicator | the sessions module with the level ledger: which edges of the earlier boxes were taken and what followed |
| 5.5 | Time: a level taken in the window just before the open | indicator | the sessions and previous period levels modules with the level ledger |
| 5.5 | Time: whipsaws today so far | indicator | the sessions module with the level ledger: touches of drawn levels that went both ways (5.3) |
| 5.5 | Time: the day of the week | clock | the chart's clock |
| 5.5 | Time: the last take today before this one | indicator | the sessions module with the level ledger |
| 5.5 | Approach: levels taken on the way to the touch | indicator | every drawn level with the level ledger |
| 5.5 | Approach: the move into the level left an FVG | indicator | the FVG module |
| 5.5 | Approach: the box's range against its own last 20 days, tight, normal, wide | neither | the box's height is drawn, the 33rd and 67th percentile of the last 20 days is a statistic the chart does not show. The trader decides whether a reading over 20 boxes counts |
| 5.5 | Approach: the killzone's opening range so far, inside, broken up, broken down | neither | no module draws an opening range. If s0.11 defines it as the box's own high and low so far it becomes the sessions module, otherwise it stays neither |
| 5.5 | Approach: the touch candle's volume against its average, high or normal | indicator | the Volume indicator: the bar against the 20 bars before it, the threshold 1.5 fixed in rules.md. The chart draws no average line (the same reading as the setups' relative volume) |
| 5.5 | Approach: RSI 15m and its divergence | indicator | the RSI pane on the 15m chart with regular divergence |
| 5.5 | Trigger: the entry N1 to N8 | tool | see 5.4 |
| 5.5 | Risk: the stop P1 to P6 and the target G1 to G6 | tool | see 5.4 |
| 5.6 | Took the previous box's high, low, both or neither, and which first | indicator | the sessions module with the level ledger |
| 5.6 | Continued the previous killzone's direction or reversed it | indicator | the sessions module |
| 5.6 | Reached the other side of the previous box or not | indicator | the sessions module |
| 5.6 | Expanded or contracted against its own last 20 days | neither | a statistic over 20 boxes the chart does not show (the same as the box's range factor) |
| 5.6 | Extended its opening range by 50 or 100 percent, or stayed inside, and in which direction | neither | no module draws an opening range, see the opening range factor of 5.5 |
| 5.6 | Its 15m internal structure broke up, down or neither | indicator | the CHoCH and BOS module on the 15m chart |
| 5.6 | Closed above or below its open | indicator | the sessions module, the box's first and last candle |
| 5.6 | Speed: minutes to the first level taken | clock | the session box, the level ledger and the chart's clock |
| 5.6 | Speed: minutes to run 1.5 times the typical stop (the median sweep stop over 20 days) | neither | a statistic over 20 days the chart does not show |
| 5.6 | Which liquidity it took: with the bias, against it, both or none | indicator | the Liquidity Swings and equal highs and lows modules with the level ledger |
| 5.6 | Whether it made the day's high or low (an outcome, never context) | indicator | the day's candles, known at the day's end |
| 5.7 | 1 The point of interest: a 1H, 4H or Daily S/R channel reached, demand below price, supply above | indicator | the S/R channels module (the demand and supply zones of 4.3) |
| 5.7 | 2 The CHoCH: an internal CHoCH closes on the 1H or 4H away from the zone | indicator | the CHoCH and BOS module |
| 5.7 | 3 The leg: from the extreme at the zone to the candle that broke structure | indicator | the CHoCH and BOS module and the candles |
| 5.7 | 4 The entry: a limit at the fib 0.5 of the leg, at the leg's FVG, or both, filled on the 1m | tool | the fib retracement with its rule (the 0.5 of the leg) and the FVG module. The fib on the CHoCH leg is a second fib rule beside the swing leg rule of 4.3, the trader approves it |
| 5.7 | 5 The stop past the leg's origin | tool | the trade's own stop (the position tool) |
| 5.7 | 6 The target: 1.5R, then the targets of 5.4 | tool | the trade's own target, see 5.4 |
| 5.7 | 7 Cancelled: target reached, a close past the stop, or structure turned back before the fill | indicator | the trade's own levels and the CHoCH and BOS module |
| 5.8 | The other chart levels as levels of their own: FVG edges, S/R channel edges, Liquidity Swings levels, equal highs and lows, by timeframe | indicator | the FVG, S/R channels, Liquidity Swings and equal highs and lows modules |
| 5.8 | The retracement after a 5m or 15m CHoCH, to the leg's 0.5 or its FVG | tool | the fib retracement on the CHoCH leg (a rule to approve) and the FVG module |
| 5.8 | The move back to the EMA channel | indicator | the EMA channel module |
| 5.8 | The BTC structure as context for the other coins | indicator | the market direction table on the BTC chart |

## The flagged setups

Every setup below is judged and reported like the others and never one of the trader's trades until the reason is gone. The order block setups stay learning only.

| Setup | Family | Reason |
|---|---|---|
| F2 | NY midday: NY AM high or low reversal | order block |
| F6 | Asia: yesterday's NY PM high or low break | order block |
| F8 | After London: London high or low reversal | order block |
| F9 | NY midday: NY AM high or low reversal | order block |
| F13 | NY midday: NY AM high or low reversal | order block |
| F22 | London: Asia high or low reversal | order block |
| F25 | London: Asia high or low reversal | 4H ATR percent |
| F28 | After London: London high or low reversal | second round: shallow |
| F29 | London: Asia high or low break | order block |
| F30 | After NY PM: NY PM high or low reversal | order block |
| F34 | After London: London high or low reversal | order block |
| F36 | After NY PM: NY PM high or low reversal | 1H ATR percent |
| F37 | After NY PM: NY PM high or low reversal | order block |
| F42 | After London: London high or low reversal | order block |
| F48 | After NY PM: NY PM high or low reversal | 15m ATR percent |
| F54 | After London: London high or low reversal | order block |
| F55 | After London: London high or low reversal | 15m ATR percent |
| F56 | After London: London high or low reversal | order block |
| F57 | After NY PM: NY PM high or low reversal | order block |
| F64 | After NY PM: NY PM high or low reversal | 15m ATR percent |
| F72 | London: Asia high or low break | 5m ATR percent |
| F73 | After London: London high or low reversal | order block |
| F76 | After London: London high or low reversal | order block |
| F83 | Asia: yesterday high or low reversal | 15m ATR percent |
| F87 | NY midday: NY AM high or low reversal | order block |
| F89 | NY midday: NY AM high or low reversal | order block |
| F90 | London: Asia high or low break | order block |
| F92 | NY midday: NY AM high or low reversal | order block |
| F98 | London: Asia high or low break | order block |

## What stage 1 must check from this

1. The FVG columns of `engine/features.js` read every standing gap of the trader's definition. The chart draws only fresh gaps at least 0.25 ATR tall, the nearest per side (`engine/drawn.js`). The research must read what the chart draws.
2. The path features (`levels in the path before 1.5R`, `nearest level ahead in R`, `nearest level behind in R`), `the zone's timeframe` and the zone stop hold order blocks in their level list. They are rebuilt without them.
3. The Volume indicator draws no average line. The relative volume reading (the bar against the 20 before it, high over 1.5) is the one 5.5 uses. The trader says whether that reading counts as read from the chart or the Volume module gets an average line.
4. The ATR is drawn nowhere. The ATR percent features and the shallow sweep are neither, and no definition of s0.11 may rest on an ATR the trader cannot see, except inside a drawn module's own settings (equal highs 0.1 ATR, FVG 0.25 ATR).
5. The fib retracement rule of 4.3 covers the swing leg into the touch. The chain of 5.7 and the retracement of 5.8 put the fib on a CHoCH leg, and N5 puts its 0.5 on one candle: two more fib rules for the trader to approve before the blind test.
6. Today's range so far and the opening range are not drawn as such. s0.11 defines both from the session boxes or drops them.
