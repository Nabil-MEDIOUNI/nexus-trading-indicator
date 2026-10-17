# Definitions of the session edge program (D137)

Fixed on 2026-10-17 before the first run, approved by the trader. A change makes a new version (v2, v3) and never overwrites one.
The code is `cockpit/engine/session-edge.js`, one module for the study and the finder.

## Data

- Kraken candles of the 15 coins: 5m for the sessions, the sweeps and the trades. 15m, 1H, 4H and Daily from the same history for
  the context. The 1m candles where a 5m candle reaches two levels and the order matters.
- 2022-10-17 to 2026-10-17. Training: the first three years (windows w0, w1, w2). The check year 2025-10-17 to 2026-10-17 is read
  only in phase 5.
- A 5m candle Kraken does not have is five minutes without a trade: price did not move, and TradingView leaves it out too. A
  killzone counts when it traded in at least six 5m candles.
- Coin groups: A is BTC ETH SOL XRP DOGE LTC ADA ALGO, B the rest.

## Sessions and pairs

- On the New York clock as the Cockpit draws them: Asia 20:00 to 24:00, London 02:00 to 05:00, New York AM 09:30 to 11:00, New
  York PM 13:30 to 16:00. In Berlin: Asia 02:00 to 06:00, London 08:00 to 11:00, New York AM 15:30 to 17:00, New York PM 19:30 to
  22:00, except in the weeks the US and EU change clocks apart.
- The trading day starts with Asia.
- Pairs: London on Asia, New York AM on London and on Asia, New York PM on New York AM and on London.
- Reference range: the highest high and lowest low of the reference session.

## A. Before the open

In the gap from the reference session's end to the killzone's open, a side is taken when a candle reaches it (a touch counts):
high only, low only, both, neither. A side taken before uses the new extreme of the gap as its level, and the original is kept
in `refHigh` and `refLow`.

## B. During the killzone

- **Sweep:** the first candle reaching the high or the low (a touch counts). A candle reaching both is read by its minutes.
- **Reversal:** one side reached, and the killzone's last 5m candle closes back inside the range.
- **Continuation:** one side reached, and the last 5m candle closes beyond it.
- **Both:** both sides reached in the killzone.
- **Nothing:** neither side reached.
- **After the close:** whether the next 60 minutes keep the killzone's direction, and whether its high or low is taken within 2
  hours.

## C. Context, known when it is used

- At the open: the Daily and 4H swing structure, the 1H and 15m internal structure, the EMA 8 and 14 state on 15m and 5m (Nexus:
  above both with the fast over the slow, below both, or between), each from the last candle closed by the open.
- After the sweep: the first 5m and 15m internal CHoCH or BOS the reversal's way, and the 5m swing turning, with the minutes.
- Levels: the previous UTC day's high and low, the previous 4H candle's high and low, equal highs and lows on 5m, 15m and 1H (the
  Nexus rule), each untaken before the touch and taken by the sweep.
- **A filter must be known when the order is set.** The cut test (`cockpit/tests/session-edge.test.js`) proves the context is the
  same from candles cut at the open, and what happened the same from candles cut at the close. A planted look ahead fails it.

## D. Outcome

The opposite side reached by the killzone's end and by the day's end, the previous day's high and low reached, the most for and
against from the sweep in percent and in R (1R from the first 5m close back inside to just past the sweep's extreme), which
session made the day's high and low.

## Trades

- **Reversal:** against the swept side. **Continuation:** with it, after a 5m internal break whose candle closes beyond the level.
- **Confirmation:** the first closed 5m internal CHoCH or BOS the trade's way from the touch, inside the killzone.
- **Entries:** E1 at the close of the confirming candle, E2 a limit just past the 0.5 of the leg from the sweep's extreme to the
  confirming candle's far end, E3 a limit at the near edge of the first FVG of the move (the trader's FVG), E4 a limit at the near
  edge of the move's order block.
- **Stop:** just past the sweep's extreme (the continuation: past the pullback's), 0.01 percent.
- **Targets:** the opposite side of the range, the previous day's high or low, the previous 4H high or low (each just before the
  level, at least 1.5R, otherwise no trade), 1.5R, 2R, 3R.
- No fill in the killzone's first 30 or last 10 minutes. A limit is cancelled when the target is reached before the fill. A candle
  touching both the stop and the target counts the stop. No time exit. One trade per coin and setup at a time. R without fees.

## The random baseline

Each killzone gets a shadow range at the distances from its open of another day of the same coin, pair and before state
(distance-matched), labelled the same way.
