# Plan: the swing, played (concept 2, second part), written 25 December 2026 just after midnight

His question (226): "Have u only tested internal structure or u did swing as well?" In the 50 charts of structure the swing's way turned 8 times live, 2 times in
the exam, beside 85 and 32 internal breaks. Its names were only read standing still. So the swing gets a round of its own.

1. **What he needs live:** which leg runs, the point it has made and its name so far, the last points that stand, the swing's way, and the two prices
   that change it: the one that ends the leg and the one that turns the name of its point. In a system the swing is the bias.
2. **The rule in plain words:**
   - A leg up runs until a candle's low is the lowest of ten (it and the nine before it, the same price is enough). Then the furthest high of the leg stands.
   - The candle that ends the leg does not count for that point. A leg down is the same the other way round.
   - The name of a high: not over the high before it: LH. Over it: High. HH when it is also over the last High or HH and no Low was named since. A low
     the same way: HL, Low, LL.
   - The swing's way: a running point past the point before it turns it at once, a wick is enough (up for High and HH, down for Low and LL). Else both
     newest names decide when they agree (HH, High, HL say up, LL, Low, LH say down). Else it stays.
   - Under 1H the dashed line is the chart's own swing. Nexus knows its names and does not write them. The solid line there is the 1H's.
3. **It failed in a month. Why?** The way was called turned only once the point stood, many candles late. HH and High mixed. A new high taken for a new leg. The
   internal's way said for the swing's. A way that never moved counted as practice (it happened).
4. **The situations, each up and down:** a point stands with each of the six names. The running point changes its name (LH to High, High to HH). The way turns
   at once by a wick. The way turns by both names. The leg goes on past the price of ten because it was not reached, by a hair. The turn reached to the tick.
   One candle makes a new high and ends the leg. Equal highs. Internal one way, swing the other. A gap, flat candles, a week's start.
5. **Said before play, at each stop:** the points that came to stand since the last stop (name, price, candle), the leg, its point and name so far, the price
   that ends it, the price that changes the name, the way.
6. **Who judges:** `judge` in `lab/swing.js`, the plain rule written apart from the engine, on candles from the raw minutes. Then what Nexus shows: the name,
   the price and the table's swing.
7. **How it can fool us:** an answer that stays the same. So the score counts what HAPPENED live, by name and by way. The charts are picked by code where
   something still rare is close, one in three at random, and the reader is never told which. A pass needs 20 charts of 10 days, 19 and 20 right, no drawing
   fault, AND live (the critic's bar): 10 highs and 10 lows that stand, each of the six names 5 times, the way turned 10 times up and 10 down, 3 of them by a
   wick alone, 10 times close to ending the leg and not. Not reached: more charts. The solid 1H swing on a 5m or 15m chart is the 1H chart's own, asked there.
8. **What he sees:** the leg's point lit with its name, two dashed blue lines (what ends the leg, what changes the name), candle by candle, the point that stands.

**The scripts, before the first chart:** `lab/swing-years.js`: 105,720 closes, 0 different, 11 planted mistakes, each noticed.
