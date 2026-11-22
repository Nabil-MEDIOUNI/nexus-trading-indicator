# The chart tools of the Nexus Cockpit

This file is for Claude when it talks with the trader in the Simulator. It says what each chart tool is, first as professional traders and platforms define it, then exactly how the Cockpit computes it, with its default numbers. Claude reads it so it never has to teach or guess what a tool is. It is never shown to the trader as a lesson: the trader already knows the tools, and what is learned in the Simulator is how he uses them. Every clock time here is Berlin time. Nothing here is advice or a rule for when to trade.

## Swing highs and swing lows (market structure)

A swing high is a peak higher than the prices on either side of it, and a swing low is a trough lower than the prices on either side (IG). An uptrend is a run of higher highs and higher lows, and a downtrend a run of lower highs and lower lows (O'Reilly, A Complete Guide to Technical Trading Tactics). In the Cockpit: the Nexus indicator draws a zigzag. The leg turns down when a candle's low is the lowest of the last 10 candles (the pivot length), and the highest point of the leg up becomes a confirmed swing high, the mirror image for a low. Each point is labelled HH, LH, HL or LL against the previous point of its side, and "High" or "Low" when it is beyond the previous point but there is no reference yet to call it HH or LL. The pivot length is 10 on every timeframe (the indicator's own default is 8 below 1H, the trader's chart uses 10). Below 1H the solid structure with labels comes from the 1H candles, each point placed on the chart candle inside that hour that made the extreme, and the chart's own structure is a dashed line without labels. The leg still forming is drawn from the last confirmed point to the running extreme.

## Swing bias (the direction of the structure)

Traders call a market bullish while it makes higher highs and higher lows and bearish while it makes lower highs and lower lows (O'Reilly, A Complete Guide to Technical Trading Tactics). In the Cockpit: the bias is up when the latest high and the latest low both read up (HH or HL), down when both read down (LH or LL), and it keeps its last value when they disagree. A forming leg that has already gone past the previous extreme ("High" or "Low", or HH and LL) sets the bias at once, before the leg is confirmed. This is the "swing" column of the Market Direction Table.

## Break of structure (BOS) and change of character (CHoCH)

In Smart Money Concepts a break of structure is a break of a swing point in the direction of the trend, and a change of character is the first break against the trend, read as a possible reversal (TradingView education). Authors disagree on whether a wick or a close must break the level. In the Cockpit: the breaks use their own small pivots, not the swing points above. A pivot high is a candle whose high is above the one candle on each side (structure break sensitivity 1), an equal high on the left still counts and one on the right does not, the mirror image for a low. A break is a candle that closes beyond that pivot, a wick alone is not a break, and each pivot can be broken once. The break is a CHoCH when it goes against the direction of the previous break and a BOS when it goes the same way. The chart shows the latest 2 breaks and always reaches back to the latest CHoCH. This is the "internal" column of the Market Direction Table. The difference from the common definition: the Cockpit's CHoCH and BOS are measured on these one-candle pivots by close, not on the major swing highs and lows.

## EMA channel

An exponential moving average is an average of closing prices that weights recent prices more, with the smoothing factor 2 divided by (length plus 1) (TradingView help, Fidelity). In the Cockpit: two EMAs on the close, fast 8 and slow 14, with the space between them shaded. The EMA starts at the first close of the loaded candles. The channel reads bullish when the fast EMA is above the slow one and the close is above both, bearish in the mirror case, and neutral otherwise. This is the "EMA" column of the Market Direction Table.

## Market Direction Table

This is a Cockpit table, not a common tool. In the Cockpit: one row per timeframe (Weekly, Daily, 4H, 1H, 15m, 5m, 1m), each with three columns: the internal state (the direction of the last CHoCH or BOS), the swing bias and the EMA channel state, all live values of the candle in progress. Below the rows it names the killzone the moment is in. A timeframe without enough candles shows a dash.

## Sessions and killzones

Killzones are the windows of the trading day, set in New York time, when the London and New York sessions are expected to move price most. The hours differ by author, a common set is London 02:00 to 05:00 and New York 07:00 to 10:00 New York time (Equiti, LuxAlgo library). In the Cockpit: five windows on the New York clock, with these Berlin hours: Asia 02:00 to 06:00, London 08:00 to 11:00, New York AM 15:30 to 17:00, New York Lunch 18:00 to 19:00, New York PM 19:30 to 22:00. In the weeks when the US and Europe change their clocks on different dates, the Berlin hours are one hour earlier. Asia runs 20:00 to 24:00 in New York, so it falls on the next Berlin morning. On charts of 30 minutes and lower each session gets a box from its high to its low. The session's high and low run on as lines after the session until price trades through them (a wick is enough), for the 3 most recent sessions of each kind. The killzone cards of Live list Asia, London, NY AM and NY PM. The Cockpit's New York AM window (09:30 to 11:00 New York) is later than the common 07:00 to 10:00.

## Previous period highs and lows (P4HH, P4HL, PDH, PDL, PWH, PWL)

The previous day's high and low, and those of the previous week or session, are levels traders watch as places where orders rest (LuxAlgo library, under session liquidity). In the Cockpit: the high and low of the previous 4H block on charts up to 1H, of the previous day on charts up to 4H, and of the previous week on the Daily chart. The periods follow the exchange's UTC clock: 4H blocks start at 00:00, 04:00 and so on UTC, the day starts at 00:00 UTC (01:00 Berlin in winter, 02:00 in summer), and the week starts Monday 00:00 UTC. Each line starts at the candle that made the extreme and reaches 20 candles past the last one.

## Equal highs and equal lows (EQH, EQL)

Equal highs are two or more swing highs that stall at nearly the same price, equal lows the mirror image, and traders read them as resting buy side and sell side liquidity. Scripts set the tolerance as a percentage, a number of ticks or a part of the ATR (LuxAlgo library). In the Cockpit: swing points of 3 candles (a candle whose high stands above the highest of the 3 candles after it, the mirror image for lows). A new swing high is equal to the previous swing high when the two are less than 0.1 times the ATR(200) apart, the same for lows. Only the latest EQH and the latest EQL are drawn, as a line joining the two points.

## Fair value gap (FVG)

A fair value gap is a three candle pattern: in a bullish one the low of the third candle stays above the high of the first, leaving a range the middle candle passed through without overlap, a bearish one is the mirror image. The middle candle is usually a large displacement candle, and traders treat the gap as a zone price may come back to (TradingView education, LuxAlgo library). In the Cockpit: the middle candle must be strong and in the gap's direction. Strong means its body is at least 1.3 times the average body of the 20 candles before it. The gap must be at least 0.1 percent of the middle candle's close. The zone runs from the first candle's high to the third candle's low (bullish), and it is known when the third candle closes. Before that it is "forming" and drawn faded. A gap ends only when a candle closes through its far edge, a wick into it is a return, not the end. The chart then draws only some gaps: the ones not ended, not yet come back into, at least 0.25 times the ATR(14) tall, and the nearest one to price on each side. The chart's own timeframe gaps are left off on 1m and 5m by default. Lower charts also show the gaps of 15m (on 1m and 5m), 1H, 4H and Daily, and the Weekly ones on the Daily chart, each labelled with its timeframe, for example "FVG (1H)". The differences from the common definition are the strong candle test, the 0.1 percent minimum and the drawing filters.

## Liquidity Swings (LuxAlgo)

Liquidity Swings [LuxAlgo] marks the swing highs and lows and the area around each, counts how often price came back into that area, shows the volume traded there, and turns a swing level dashed once price has broken it. Its author describes it as a descriptive tool, not real time (TradingView, Liquidity Swings [LuxAlgo] script page). In the Cockpit: a port of the script with the trader's TradingView inputs. A swing is a pivot of 14 candles on each side. The area is the wick of the swing candle (from the high to the top of the body for a swing high, from the low to the bottom of the body for a swing low). Areas are filtered by count with a filter value of 0, so every swing that price traded back into gets its zone and its volume label. A level turns dashed when a candle closes through it. It is drawn on the chart's own timeframe from 15m up. On lower charts the Cockpit adds the nearest level above and below price from the 15m, 1H and 4H charts, dotted and labelled like "Liq (4H)", but only while that level is still live and untouched: it disappears as soon as any price trades beyond it, wick included. That last rule is the Cockpit's own, the original script waits for a close.

## Liquidity sweep

A liquidity sweep is price running beyond a level where stop orders rest (a swing high or low, equal highs or lows, a session or previous day extreme) and then turning back (Equiti, LuxAlgo library). In the Cockpit: a Liquidity Swings level counts as swept at the first price beyond it after its swing candle, read on the minute candles. A wick is enough and a price exactly at the level is not. The Cockpit marks the moment the level is taken and does not require price to turn back, so a sweep and a clean break look the same at that moment.

## Support and resistance channels (LonesomeTheBlue)

Support Resistance Channels by LonesomeTheBlue finds pivot points and groups nearby ones into channels, and a channel that holds more pivots and more touches is stronger (TradingView, the script page). In the Cockpit: a port of the script with the trader's inputs, off by default and one setting away. Pivots of 10 candles each side on highs and lows, over the last 290 candles. A channel may be at most 5 percent of the range of the last 300 candles wide. Its strength is 20 for each pivot inside plus 1 for each candle whose high or low lies inside it, a minimum strength of 1, and at most 6 channels drawn across the whole chart. A channel above price is red (resistance), below price green (support), and grey while price is inside it. No other part of the Cockpit reads the channels.

## RSI and RSI divergence

The Relative Strength Index of J. Welles Wilder measures the speed of price changes on a scale of 0 to 100, from Wilder's smoothed averages of up and down closes, with 70 and 30 as the usual bands (TradingView help, Wikipedia). A regular bullish divergence is a lower low in price with a higher low in the RSI, a bearish one the mirror image. In the Cockpit: TradingView's built-in RSI, length 14 on the close, Wilder's average started from the simple average of the first 14 changes, bands at 70 and 30 and an SMA 14 of the RSI. The pane is off by default. The divergence option is off by default and, like TradingView's, finds regular divergences only: RSI pivots of 5 candles on each side, compared with the previous RSI pivot 5 to 60 candles before, so a divergence is known 5 candles after its pivot. Nothing but the chart reads the RSI.

## Volume

Volume is the amount traded in each candle, drawn as bars under price (TradingView help). In the Cockpit: TradingView's built-in look, a bar per candle, green when the candle closed up and red when it closed down, from the exchange's candles.

## Horizontal ray, path and rectangle

These are TradingView's drawing tools: a horizontal ray is a level from one point to the right, a path joins several points, and a rectangle marks a price zone between two corners (TradingView help). In the Cockpit: the same tools with the trader's saved TradingView styles and templates. The ray has the template "Available Liquidity". The path has templates "4H" and "D". The rectangle extends right and has the templates "Demand Zone", "Supply Zone" and "FVG (1min)" to "FVG (M)" for marking gaps by hand. Drawings belong to the coin, not the timeframe, so a level drawn on the 4H shows on the 5m too.

## Fib retracement

The Fibonacci retracement tool draws levels between two chosen extremes of a move. The two extremes are 0 and 1, values between them are retracement levels and values outside are extensions. TradingView's tool lets the trader set up to 24 levels (TradingView help). Common levels are 0.236, 0.382, 0.5, 0.618 and 0.786, and ICT traders also use 0.705 and 0.79 as the "optimal trade entry" zone. In the Cockpit: the trader's saved levels are 0, 0.5 and 1, with -0.236 and -0.618 beyond the move. Level 1 is the first point drawn and level 0 the second, so a level's price is the second point plus (first minus second) times the level. The lines extend right and show the level number, not the price. Other levels can be added in the tool's settings. The Cockpit's default set is smaller than TradingView's and has no 0.618, 0.705 or 0.79 level.

## Long and short position

TradingView's long and short position tools draw an entry, a stop zone (red) and a target zone (green), and show the risk to reward ratio as the target distance over the stop distance (TradingView help). In the Cockpit: a new position puts its stop one ATR(14) of the chart's timeframe from the entry and its target at 1.5 times that, so it starts at 1.5R. The labels give the target in price, percent and R, the stop as 1R, and the risk to reward ratio. The trade is played on 1m candles (5m where 1m has none): it opens on the first minute at or after the entry time that trades through the entry price, a wick included, and ends on the first minute that touches the stop or the target. When one minute touches both, it counts as the stop. There is no time exit. The result is shown in R ("Open +0.42R", "Closed -1.00R").

## Measure

TradingView's measure tool shows the price change, the percent change, the number of bars and the time between two points (TradingView help). In the Cockpit: the same, plus the distance in R of the trade under review when there is one.

## Sources

- https://www.ig.com/en/trading-strategies/swing-highs--what-they-are-and-how-they-work-241108
- https://www.oreilly.com/library/view/a-complete-guide/9781118853757/c06.xhtml
- https://www.tradingview.com/education/breakofstructure
- https://www.tradingview.com/education/choch
- https://www.tradingview.com/support/solutions/43000592270
- https://fidelity.com/learning-center/trading-investing/technical-analysis/technical-indicator-guide/ema
- https://www.equiti.com/sc-en/news/trading-ideas/ict-kill-zones-explained-why-london-and-new-york-sessions-matter-to-traders/
- https://www.luxalgo.com/library/concept/killzones.md
- https://www.luxalgo.com/library/concept/equal-highs-lows-as-liquidity/
- https://www.tradingview.com/education/fairvaluegap
- https://www.luxalgo.com/library/concept/fair-value-gap/
- https://www.tradingview.com/script/1S2VOnJP-Liquidity-Swings-LuxAlgo/
- https://www.tradingview.com/script/Ej53t8Wv-Support-Resistance-Channels
- https://www.tradingview.com/support/solutions/43000502338-relative-strength-index-rsi/
- https://en.wikipedia.org/wiki/Relative_strength_index
- https://www.tradingview.com/support/solutions/43000518158-fibonacci-retracement-drawing-tool/
- https://www.tradingview.com/support/solutions/43000475660-how-to-use-long-and-short-position-drawing-tools/
