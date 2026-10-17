# The edge program's definitions (D142, stage 1)

Fixed on 2026-10-17 before any research track runs. Every track, the judge and the finder read this file. A change is a new
version with its date, never an edit in place. The code behind each definition is named: a track never writes a second copy of a
rule, it reads the master dataset (`00_master_dataset/data_dictionary.md`) or calls the engine.

## Data and time

- Kraken candles of the 15 coins (BTC ETH SOL XRP DOGE LTC ADA ALGO BNB DOT JUP ATOM CRV LINK JTO), 5m, 15m, 1H, 4H, Daily,
  Weekly from the same 1m history (D10, UTC boundaries). The 1m candles are the fill and exit reference. Coin groups A (the
  first eight) and B (the rest).
- A candle Kraken does not have is five minutes without a trade. A session counts when it traded in at least six 5m candles.
- Every value is **known at its close**: a higher timeframe from its last candle closed by then, a zone or a level from the moment
  it was known until it ended. The cut tests prove it (`tests/features.test.js`, `tests/session-edge2.test.js`).
- Clock: the sessions on the New York clock as the Cockpit draws them. Asia 20:00 to 24:00, London 02:00 to 05:00, after London
  05:00 to 09:30, New York AM 09:30 to 11:00, between New York AM and PM 11:00 to 13:30 (the lunch inside), New York PM 13:30 to
  16:00, after New York PM 16:00 to 20:00. In Berlin: Asia 02:00 to 06:00, London 08:00 to 11:00, New York AM 15:30 to 17:00,
  New York PM 19:30 to 22:00, except in the weeks the US and EU change clocks apart. The trading day starts with Asia; the
  weekday is the trading day's. Times in reports are Berlin.
- Windows: the three killzones and the three windows outside them. Every trade carries its window, the last finished killzone
  before it and what that killzone did.

## Structure (Nexus, `engine/market.js`)

- **Swing structure:** pivot length 10 on every timeframe (the trader's chart). HH, HL, LH, LL from the confirmed pivots. **Swing
  bias** 1 when the last two labels are HH and HL, -1 when LH and LL, 0 mixed; a live leg that breaks the prior extreme
  overrides. **The live leg:** the last confirmed pivot to the running extreme; **premium or discount of the leg** is where the
  close sits in it (0 the start, 1 the extreme).
- **Internal structure:** length 1. **BOS** a close beyond the last internal pivot in the direction of the state; **CHoCH** a close
  beyond it against the state (`isChoch`). An event belongs to the candle that closes it.
- **Bias** of a timeframe: its swing bias. The top down read: Weekly, Daily, 4H swing (and the Daily and 4H internal).

## Levels and zones

- **Session range:** the highest high and lowest low of the session's 1m candles. **Taken:** a candle traded beyond it (a touch
  counts, D133). A side taken before a window opens uses the new extreme as its level; the original is kept.
- **Sweep:** the first candle reaching a standing level. **Reversal:** the window's last 5m candle closes back inside the range.
  **Continuation:** it closes beyond the swept side. **Both:** both sides reached. **Nothing:** neither.
- **Liquidity sweep:** a sweep of a level that holds resting orders: a session high or low, PDH or PDL, the previous 4H or week
  high or low, equal highs or lows, a Liquidity Swings level, or a swing point; taken at the first price beyond it.
- **PDH, PDL:** the previous UTC day's high and low. **P4H, P4L:** the previous 4H candle's. **PWH, PWL:** the previous week's.
- **FVG** (the trader's definition, D19, `engine/fvg.js`): three candles, the middle one strong (its body at least 1.3 times the
  average body of the 20 before) and the gap between the first's and third's wicks at least 0.1 percent; known at the third's
  close; valid until a close through its far edge; a wick back in is a retest. **Displacement:** a 5m FVG in the move off a
  sweep's extreme.
- **Order block, the demand and supply zone** (`engine/order-blocks.js`): the run of up to four opposite candles before a strong
  candle that closes beyond the run's extreme, wick to wick; known at the strong candle's close; valid until a close through its
  far edge. **Mitigation:** the first return of price into the zone after it was known. **Breaker:** an order block closed
  through; its zone then stands for the other side until closed through again (tracked from the close through).
- **S/R channel** (the trader's pine, `engine/sr-channels.js`): the channels as the pine draws them at that candle (pivot 10,
  channel width 5 percent of the loopback's range, strength at least 1, at most 6, loopback 290), on 15m, 1H and 4H.
- **Liquidity Swings** (the trader's LuxAlgo inputs, `engine/liquidity-swings.js`): the swing levels still live (the line runs on,
  not closed through) on 15m and 1H.
- **Equal highs and lows** (Nexus, `engine/concepts.js`): two 3 bar pivots within 0.1 ATR(200), standing until traded beyond.
- **Zone inside:** the close inside a standing FVG, order block or S/R channel; the nearest timeframe wins.

## Indicators

- **EMA 8 and 14** on the close; state 1 above both with the fast over the slow, -1 the mirror, 0 between. Confluence only,
  never the bias. **RSI 14** TradingView's. **Relative volume:** the candle's volume against the mean of the 20 before (high
  volume: at least 1.5). **ATR 14** Wilder.

## ICT concepts (tracks B and C)

- **Silver Bullet windows:** 10:00 to 11:00 New York (London open window is 03:00 to 04:00 New York, the afternoon 14:00 to 15:00);
  a setup counts when the FVG that is entered formed inside the window.
- **Judas swing:** in the first 30 minutes of a killzone, a move beyond a standing level of the previous session that is back
  inside by the 30 minute mark (the fake move of the trading rules, step 4).
- **CRT (candle range theory) on 4H and Daily:** a candle whose range is inside the previous candle's; the trade when the next
  candle sweeps one side of the inside candle and closes back within it. Known at the close of the sweeping candle.
- **Accumulation, manipulation, distribution (the day model):** Asia the accumulation range; London the manipulation when it
  sweeps one side of Asia; New York the distribution when it runs the other way (the day's direction) after London's sweep.
  Labelled on the day from the sessions' ranges and closes, each part known at its session's end.
- **Consolidation:** a session whose range is under one 1H ATR (a tight range); **expansion:** over two.

## Trades (the trading rules)

- **Direction** against a sweep (reversal) or with a break (continuation); the trigger a closed 5m or 15m CHoCH or BOS.
- **Entry** at the close of the confirming candle, or a limit at the 0.5 of the leg, the FVG or the order block.
- **Stop** just past the sweep's or the pullback's extreme, past the far edge of the zone reached, or past the last 15m swing point
  beyond it; 0.01 percent buffer; a stop beyond 3 percent is no day trade.
- **Target** the first realistic level at least 1.5R away (the opposite side of the range, PDH or PDL, the 4H levels, equal highs
  or lows, a zone's near edge, an S/R edge, a 15m swing point), or 1.5R, 2R, 3R. **1.5R is the floor** (the trading rules).
- No fill in a window's first 30 or last 10 minutes; a limit is cancelled when the target comes first or the window ends; a
  candle touching both counts the stop; closed at the 5m close 36 hours after the fill at the latest; one trade per coin at a
  time. R without fees shown beside R with the fee of 0.05 percent round trip and slippage of 0.02 percent a side.

## The random baseline and the judge

- **Baseline:** the same scenario on a shadow level at the distance of another day of the same coin, pair and state before the
  open (distance matched, D17), or random candles of the same window and side with the same stop and target distances.
- **Judge (stage 4):** at least 30 cases; beats the baseline clearly (5 points of win rate or 0.10R, in most windows); walk
  forward (chosen on three years, tested on the next, slid over 2017 to 2026) as the first test, the last year as the second;
  ranked by expectancy and consistency across years and coins; every rejection written with its reason.
