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
- **Which sweep belongs to a turn (26 December 2026, 01:45, a truer rule).** Before: every level taken between the start of the leg and its point
  that stood as swept. On chart 24 the page said "the older PWH (94.73) swept, then the CHoCH", while price had gone on from 94 to 140. Now: every
  level taken from the start of the leg to the close of the CHoCH, when every time price closed past it, it was back within four candles, and it is
  back still (until 26 December, 15:30, only the last time was asked: the candle had said "no sweep" of 111 of 7,494 levels a turn then called swept). So a level swept after the point, a day before the turn, is named, and one price ran through is not. Teachers say one to four candles
  (Brain Titans, https://www.youtube.com/watch?v=J4xhPFGUs6Y 8:14, and three written guides in `critic/2026-12-26-passed.md`), the four is ours.
  On learn weeks one in four of the 15m turns that had "a level swept" lost it. The exam began again at chart 25.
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

## The V over two timeframes (his words 233 and 234, written 25 December 2026 before its first line of code)

His words: "V happens on higher TF and be visible V shape on lower". "it's about the price move fast and then reverse back the other way after
tocuhing a certain level, passing a certain zone". His own V, on the 5m of a school day: two candles past the Lunch and PM highs. On the 1m it is up in
2 candles, back in 6, and the 1m CHoCH closed 21 minutes before the 5m one.

**What the teachers say** (watched whole, 25 December)

| Rule | Who, where |
|---|---|
| The pairs: 1W with 4H, 1D with 1H, 4H with 15m, 1H with 5m, 15m with 1m | TTrades, https://www.youtube.com/watch?v=ubCe509_JLY 2:15 |
| A wick is a turn of the lower timeframe, seen from above | TTrades, https://www.youtube.com/watch?v=LKNQDAdId4s 0:13 |
| The higher candle closes back AND the lower one closed through its last run: both, or no setup. The next candle may still bring it | TTrades, https://www.youtube.com/watch?v=vn1RYjhJUnQ 0:52, 1:30, 2:25 |
| A lower close that comes after half a candle of rest is only a pause: the V has to be there | the same, 8:17 |
| The same sweep is a wick on 15m and candles closed past it on 1m: the word belongs to its timeframe | Justin Bennett, https://www.youtube.com/watch?v=XH4TAoLCFBk 13:52 |
| Swept highs send price to a gap inside, a gap inside sends it to the far highs | TTrades, https://www.youtube.com/watch?v=3OivsP1j_UE 0:55 |
| Last week, yesterday, then the sessions: the levels always marked | TTrades, https://www.youtube.com/watch?v=U8xH2dEgH5A 5:15 |
| Wait for the CHoCH, better the BOS too, and read the biggest timeframe first | Trader Tips, https://www.youtube.com/watch?v=Skn0eSmryO8 8:55, 12:02 |

**Where they differ.** Bennett enters at the close under the low that started the sweep, before the CHoCH. TTrades closes through the run into the
point (CISD). He uses the CHoCH Nexus draws. Nexus is the foundation, so the script takes Nexus's break of the lower timeframe. What they claim about winning is
not counted anywhere. Fed studies find that stops past a level make a move faster and that take profits turn it (https://www.newyorkfed.org/research/staff_reports/sr150,
https://www.newyorkfed.org/medialibrary/media/research/staff_reports/sr125.html). So a level taken can run as well as turn: the close back and the V tell which.

**The rule**
1. On the chart's timeframe a candle takes a level that stood and closes back, or the very next candle does. One or two candles, no more. Longer is a late sweep: told as before, no wick to look into.
2. Inside those candles, one timeframe down, the point is the furthest price. The pairs are the teacher's, and 5m with 1m, which is his.
3. The turn is Nexus's first CHoCH or BOS of the lower timeframe away from the level, closed after the point. **It counts at the close that is also back
   over every level taken and an average candle and a half from the point** (the critic and chart 4, 25 December): the V goes fast through the level and
   comes back fast through it. A break past the level is not yet a return, and a tiny first break does not end the reading. It may come up to one
   candle of the higher timeframe after the close back. Until then the word is "waiting". After that it is "short" (it broke, but did not get back
   far enough) or "no turn".
4. Price past the point again before the turn counts: "failed". After it: the word stands and is told as **lost** ("a V that did not hold").
5. Both arms are measured between the point and that same height, **by the clock**. Minutes without a trade have no candle, and a silence is no speed.
   Fast in, fast back. An arm that travels an average candle or more in each candle's time is fast, however long the other is: that is his V
   (2 minutes in, 6 back). A slow second arm is the checkmark he ruled out.
6. Every wick is told to its end, also when the next candle is a wick too. One that began inside the wick before it is one wick with it.

**Which timeframe holds more** (theory, not counted): the older and higher the level, the more stops lie past it: week, day, then 4H and session, then the chart's equal highs.
The bigger candle rules: a 1m CHoCH against a 4H candle that closed past its level is only a pause. **Idea to count in the mixes:** on how many timeframes
did the same sweep close back? A wick on 5m, 15m and 1H at once says more than one on 5m alone. It weighs, it is no must.

**Situations:** one candle, two candles, three (none). The turn before the close back, in the next candle, too late. The point beaten before the turn, after it. A V, slow back,
slow in, a U, small, wide. Two levels at once. Both sides in one candle. A new sweep while the first waits. The turn is a BOS. A gap in the 1m. The close of a period in between. A clock change.
**How it fools us:** the point is known only at the close back, never before. A 1m V without a level is noise, there are many a day. On a chart of the higher timeframe the
lower CHoCH is not drawn: it is shown on its own timeframe, one step down and back up.
**Who judges:** the raw minutes, a walk forward with no code shared, over years, each rule broken on purpose. Then his own V as the first fixture. Then played.

**The critic's first round by the trigger (25 December, `critic/2026-12-25-liquidity-v.md`).** Mended the same evening, each with a test: a wick left waiting for good, a
V that did not hold and was never told so, arms counted in candles, a CHoCH named that the chart no longer draws, a V that never came back over its level, the far view, thin tests.
**Left open, in this order:**
1. The line between V and "slow back" rests on one V of his. Six borderline shapes for his yes or no when he is back. Until then the limit is ours.
2. The lower timeframe breaks back the other way before the wick's candle has closed (43 of 466 V's). Not told yet: a 1m break against it is common noise. To count in the mixes, where an entry waits on it.
3. Closed past a used level a second time: "the sweep did not hold" (Arjo, https://www.youtube.com/watch?v=Fom_7tuVqmc 7:10, 14:22). An idea for the mix of level and sweep.
4. A V that only touched the level, and one out of a zone (his words 234): the second with concept 5.
5. The same candles one timeframe up, closed back or past (234, "how different hold more power"): counted in the mixes.
6. A BOS as the turn, a V on 4H and 1D, wicks on both sides of one candle, a week's level: never played yet.

## From high to low (his word 236, 25 December 2026)

> "As I said different timeframes high to low, right? Same for all concepts ... whatever happens on high timeframes should first happen at lower timeframes"

**The 1m was only his example.** The V is read one step below its own chart: 5m and 15m on the 1m, 1H on the 5m, 4H on the 15m, daily on the 1H.

Is it true? Yes for price, by construction: a high candle is made of the low ones, so no close, wick or level can come on the high one before it came on the low
one. JadeCap says it so: going down only gives more data from the same candles ([4:00](https://www.youtube.com/watch?v=ZBwotSrMloM)). LuxAlgo: "Every higher-timeframe
reversal begins as a lower-timeframe break" ([page](https://www.luxalgo.com/library/concept/top-down-analysis.md)), and there the high one holds the veto.
TTrades: a fine low structure against the high one is unlikely to work ([11:30](https://www.youtube.com/watch?v=Kf4c41_qO1s)). Smart Risk: the higher the
timeframe, the more its level counts ([8:00](https://www.youtube.com/watch?v=TUke1NybhrM)).

Counted on the Study weeks of his 7 markets (`lab/ladder-years.js 12 1` and `12 77`, Nexus's own CHoCHs, no trade in it):

| At the close of a CHoCH on the high one | One step down | Two steps | Three steps |
|---|---|---|---|
| The low one already pointed the same way | 98 to 99 | 81 to 93 | 65 to 70 |
| Of the low one's turns against it, this many became the high one's | 25 to 47 | 6 to 16 | 1 to 3 |

The steps: 1D, 4H, 1H, 15m, 5m, 1m. The critic checked it on 26 December with new seeds. "Price was past the line on the low one too, 100 of 100" was in the table
and proves nothing: both candles share one last close. And at any other close the two timeframes agree in 53 to 62 of 100, so 98 does mean something. What it teaches:

- **The order of price is a law, the names are not.** Two or three steps down the small structure has often turned back again. So "it came first" is shown one step
  down, never further.
- **It does not work the other way round.** Most low turns die. Fewer than half become the next one's turn, 1 to 3 of 100 three steps up. A low turn is early news,
  the high one is the confirmation. For the mixes: what tells the few that grow from the many that die (a level taken first, a V)? Not counted yet.
- In the played round a turn that took a level is shown where it came first, one step down (`lab/first.js`, script and judge). First means the first one since the
  point: in 27 to 60 of 100 turns an earlier one had come than the last (the critic). It turned back in between in 50 to 70 of 100, and the words say so
  (`ladder-years.js 3 501`, 898 asked, 0 different).
- **A sweep has it too, and it is still to be played:** a wick that closed back on the high one had closed past the level one step down in 35 to 48 of 100, on 5m with
  1m in 70 to 72 (the critic, at the highest or lowest of ten candles, not at his levels). So "swept" up here is often "past, then back" down there.

How it could fool us: the last low CHoCH may be older than the leg and about something else. The words say only how long before it came.

## What was never asked (26 December 2026, the critic's sixth round, written before its code)

The report: [critic/2026-12-26-liquidity-exam.md](critic/2026-12-26-liquidity-exam.md). Rules and scripts are right, the questions had holes.

1. **Sweep or run.** A close back after one to four candles past is "late": still a sweep. After more than four it is "back": price had stood
   there, a run and no sweep. It fails when the candles past are not counted. Look-alikes: four and five candles, a level closed past twice.
2. **One timeframe up.** 5m asks 15m, 15m asks 1H, 1H asks 4H, 4H asks the day. At the close of each bigger candle, for every level first taken
   inside it: "past" or "back" (exactly on it is back). Look-alikes: swept here and past there, past here and back there, a level taken in the small
   candle that also closes the bigger one, a bigger candle that began before the chart did. The script reads the kept bigger candle, the judge
   the last raw minute of it. On charts 25 to 57 they agree at every stop.
3. **Each timeframe for itself.** Yesterday's level on 5m and 15m, London's level on 5m, equal highs or lows on 1H, a V up on 5m and on the
   daily, and two small charts in a week when only one clock has changed. The dealer looks for them, the reader is never told.
4. **Tested, not taken in:** "the trend decides sweep or run" (ETM FX, Fortune Talks). Against the 4H swing 27 and 27 of 100 stayed past on 15m. No rule.
5. **Which timeframe holds more** stays a theory: teachers disagree. Yesterday's level stayed past more often than the last 4H's (15m 32 and 25
   of 100). More power means a bigger move, not a surer turn.

**The turn can come in the point's own candle (chart 62, daily, 26 Dec):** the candle of the furthest low may itself close over the small turn. Then the way out is one candle. It is the fastest V there is.

## Liquidity, part two: after the other concepts (the trader, 26 December 2026, 237)

Part one trains the levels Nexus draws: last 4H, yesterday, last week, today's kill zones, equal highs and lows. Not in it yet, and stops rest there too:

1. **The swing's heads**, by Nexus's names (High, HH, LH, Low, HL, LL), from the daily down to the 5m. His older word (24 December): a 15m swing alone is no reason for a V. So first the 1H's and the 4H's heads, and whether a head without another level turns price more often than chance is counted before it is a rule.
2. **A supply or demand zone** as the place price passes: his own word (187, 234). Waits for concept 5, which says where a zone begins and ends.
3. **One timeframe on the other:** a 4H head swept inside a daily zone, read down to the 1m.

Begins after concept 5 for the zones, and is played again as the first mix (level and sweep) once all ten are passed. What a mix teaches goes back into the concept itself, with its test, and the concept's exam is run again.
