# Idea 3, phase 3: where it stands

Written 2026-11-08 10:46 for the trader. Every number is on the Cockpit's strict player, 2019 to 7 November 2026,
from `scoreboard.md`, `walkforward.js` and `progress.md`. Accounts in real order: the day stops after a 1 percent loss,
+10 percent passes, -6 percent fails, the next account starts with the next trade.

## The scoreboard

| Setup | Trades a year | Win rate | R a trade | Accounts at 1 percent | At 0.5 percent | Longest losing streak | Closed within 5 min | Time in the trade | Your locked winners found |
|---|---|---|---|---|---|---|---|---|---|
| B0, your 5m trade at the line | 484 | 33.7 | -0.086 | 38 passed, 51 failed | 12, 23 | 22 | 8.5 | 55 min | 17 of 23 |
| G1, the 15m reversal | 73 | 41.5 | +0.173 | 14 passed, 5 failed | 5, 1 | 11 | 3.7 | 63 min | 3 of 23 |
| C1, the old continuation | 90 | 43.8 | +0.175 | 20 passed, 6 failed | 7, 2 | 11 | 23.3 | 22 min | 0 of 23 |
| **C5, the new continuation** | **41** | **50.3** | **+0.485** | **15 passed, 0 failed** | **7, 0** | **7** | **1.9** | **73 min** | 0 of 23 |
| **G1 and C5 together** | **114** | **44.7** | **+0.285** | **30 passed, 6 failed** | **13, 0** | **10** | | | |

## C5, the continuation, in chart words

London first moves the other way (a fake move), then pushes through the untouched Asia level. Enter at the close of
the first 5m candle beyond the level, the push's way. The stop sits beyond the other side of the level by one normal
15m candle range. The target is 2R. Skip the trade when 4 or more other coins are already at the same side, when Asia's
range was over 1.25 times its usual size, or when the stop is wider than 1 percent of the price.

It won above its break even (33.3 percent) in every year: 72.2, 47.8, 41.0, 40.0, 60.0, 52.9, 49.2 and 50.0 percent.
The three skips were chosen walk-forward: for each year from 2022, only from the years before it, and the same three
were chosen every time. On those test years alone: 50.0 percent against 41.8 without the skips.

## What did not work, and why

- **Your 5m entry at the line.** A stop with room lifts it from 33.7 to 39.6 percent, but it still loses, also on the
  days the 15m turns. The trades that come back to fill at the line are the weak ones: the same held for every limit
  waiting for a return (the 15m line, the Asia level). It finds 17 of your 23 locked winners, but the same trigger on
  every other day loses more than those win.
- **G1's losers** suggest different skips every year, and none helps. G1 stays as it was.
- **A clash rule** between reversal and continuation: they share 23 days and never hold a trade at the same time.

## The open question for you

The reversal side still misses your trades: G1 finds 3 of your 23 locked winners, and your own 5m trigger finds 17
but loses on the days you did not draw. What do you see on the days you drew that is missing on the other days your 5m
trigger fires? A chart word is enough (a level, the candle, the time, the other coins), and it becomes the next round.

## On the Backtest page

G1 (583 trades) and C5 (320 trades), labelled by period. C1 is gone. Nothing went to the detector or the Reviews page.
