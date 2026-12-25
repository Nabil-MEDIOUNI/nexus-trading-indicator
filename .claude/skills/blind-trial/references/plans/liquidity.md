# Plan: liquidity (concept 4), written 24 December 2026

1. **What he needs live:** a level was just taken. At that candle's close: was it swept, or does price run on? And later: did a V follow, or not?
2. **One definition for each word**, kept by every script (the deep thinker: "taken, broken, used up and half each have two today"):
   - **Stands:** no candle since it was known reached it. A period's level stays drawn after that, but its liquidity is gone: only the first meeting counts.
   - **Touched:** the furthest price is the level exactly. The stops lie past it, so nothing was swept. The level is used up all the same.
   - **Swept:** a candle went past it and closed back on its first side. In one candle it is a wick. Price may also close past it and come back later: swept late, told with how many candles it took.
   - **Run:** the candle closed past it and price has not closed back. It is a run only until it closes back, so at the close it is called "past, not back yet", never a run for good.
   - **Replaced:** a new day, 4H, week, session or pair of its kind takes the old one's place, as on the chart. What the next candle can meet is known
     at the close that ends the period or the session, one candle before Nexus draws it. A level price had just closed past is watched until it is
     replaced once more, so a close back after midnight still counts (the critic, 24 December: 81 of 327 such stories were cut off).
     **A session's level is different (his words 224 and 225):** it ends at Berlin's midnight, watched no longer, taken or not. Only today's kill zones
     are read. To decide before the round: whether a period level met after its period was replaced is news. The round of levels says no.
   - **Each word is its timeframe's:** one 15m candle can sweep what three 5m candles closed past. Always say on which chart.
   - **Equal highs, equal lows:** what Nexus marks: two turns within a tenth of the average candle. The liquidity lies past the further one. Nexus keeps the mark after price went through: whether it still stands is read from the candles.
   - **The V:** only where price swept a level or came into a supply or demand zone (his words, 180, 187). From the CHoCH line down to the point and back to the line, both arms alike, deep, sharp, no rest at the point. A checkmark is none.
3. **It failed in a month. Why?** A touch called a sweep. A close past called a sweep because it came back later, known only in hindsight. A level used twice. An old equal high taken as fresh. A V seen at a 15m swing alone. A V called before the CHoCH's close.
4. **The situations**, each up and down

| # | Situation | Must happen |
|---|---|---|
| 1 | A wick past a level that stood, close back | Swept |
| 2 | A close past it | Past, not back yet |
| 3 | It closes back some candles later | Swept late, with the count |
| 4 | It never closes back | Run |
| 5 | Met to the tick | Touched, not swept, used up |
| 6 | One tick short | Still stands |
| 7 | A second wick past a level already met | Not a sweep any more |
| 8 | One candle past two levels | Both named, the furthest first |
| 9 | One candle past a level on each side | Both named, the order unknown |
| 10 | Open past the level after a gap, close back | Swept |
| 11 | Equal highs, the wick past the lower one alone | Not swept |
| 12 | Equal highs marked, price long past them | They do not stand |
| 13 | A sweep, then a CHoCH with a clean V | V |
| 14 | A sweep, CHoCH, one arm three times as long | Slow back or slow in, no V |
| 15 | A sweep, then a rest at the point | A U, no V |
| 16 | A CHoCH with no level taken and no zone | No V to ask about |
| 17 | The level taken is a 15m swing alone | No V (his word) |
| 18 | A new extreme after the CHoCH | The V told before is not changed, it has failed |
| 19 | Closed past at 23:55, closed back at 00:00 | Swept late, though the day's level is a new one |
| 20 | The last candle of a day or a session closes | Its high and low stand for the next candle |
| 21 | No candle for a while | Nothing new is told, no sweep twice |
| 22 | Weeks with one clock changed, missing candles | The same as any other |

   The script and its judge over years: `lab/sweeps-years.js`, ten planted faults. Load: equal highs lean on an average that remembers its first
   candles (1H, 21 days of candles against 150: 27 of 1,431 closes differed), so a backtest and Live give the same number of candles before.

5. **Said before play:** the nearest level that still stands on each side, and what each way of meeting it would be called. After: swept, past, touched, how many levels, whether it came back.
6. **Who judges:** raw 1m candles. For each level its first meeting by a loop over the minutes put together, no code shared. The V's four numbers are counted again from the candles.
7. **How it can fool us:** swept late is only known later, so the word at the close and the word later are kept apart. The limits of the V are ours, no source has a number. A sweep turned nothing by itself on any timeframe (counted, features.md): this concept names what happened, it is no reason for a trade.
8. **What he sees:** the level lit, play, the candle going past it, what lies past the level lit alone, the word, then the two arms of the V once the CHoCH closed.

## The played round (written 25 December 2026, 05:25, before its first line of code)

- **Decided:** a level met after its period was replaced is no news, as in the round of levels. One that price had closed past while it lived is
  watched until it is replaced once more, a session's until midnight.
- **Said at each stop:** the nearest level that still STANDS over and under (every name). What each candle since the last stop did: candle, name,
  touched, swept, past or late. Which levels price is past now and has not come back over. Each CHoCH of the stretch: way, line, point, the levels
  swept on the way to its point, and V, no V or no level.
- **What is given and what is asked.** Given: the candles, the average candle, the marks EQH and EQL as Nexus drew them with both prices (Nexus is the
  foundation), older ones with how far price went since. Asked: whether they still stand. Nothing on the screen or in the numbers says so before.
- **The chart stops** when a candle reaches a price the reader named, else after twelve candles. Never at a close where a period or session changes.
  It ends after a CHoCH that had taken a level, from the third stop on, or after five stretches.
- **Must happen live before it can pass** (counted, with every timeframe twice in the last 20): swept, over and under, 5 each. Past, 5 each. Late, 3 each. Touched, 1 each.
  One candle at two prices of a side 3. A period's 4H, day and week level taken 3, 3 and 1, a session's 5, equal highs 3, equal lows 3. A
  used level met again with nothing to tell 5. A CHoCH with a level swept and a V 3 up and 3 down, with another shape 3, with no level 5.
- **How it can fool us:** the reader sees that Nexus ends a session's line at its first touch, a true help, he sees it too. The period's lines stay, so
  they have to be read. The limits of the V are checked by arithmetic, so near the limit a wrong average candle decides: it is printed for each candle.
- **Marked wrong by the chart** when Nexus shows another price for a level, another CHoCH, or no such pair.

**The exam:** the years first, no difference allowed. Then 20 charts on 5m, 15m, 1h and 4h, 19 by Claude, 20 by the script, no drawing fault.
