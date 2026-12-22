# The checklist: teach an idea so a beginner can find it on the chart

Use this for any idea he brings: a video, an article, or his own words. His word, 22 Dec 2026: "i need to know the entries
and what exactly to look for and which timeframes do i need to look at", "explained comprehensevly for a human beginner".

He gets one checklist he can hold beside the chart. Each line is something he can see and answer with yes or no.

## What every checklist holds, in this order

1. **The idea in two sentences.** What price does, and where the trade is.
2. **The words he needs**, each in one line, only those the checklist uses.
3. **The timeframes**, a table: open this one, to answer this question, reading this column (Internal, Swing or the chart).
4. **The steps**, numbered, in the order he does them on the chart, for a buy. Then one line for the sell (the mirror).
5. **The entry, the stop, the target**, each as a price he can point at. The entry is one resting order.
6. **When to skip**, a short list.
7. **What the source says and what was added.** Give the time in the video. Never pass our own rule off as the teacher's.
8. **What the code sees today and what is "eye only".**
9. **What is known about it.** The closest past result in `docs/lab-facts.md`, or "not tested yet". A few examples picked by
   a teacher prove nothing.

If the source leaves a piece out (how to draw the zone, where the stop goes), say so, give one clear choice and mark it as
ours. Never leave "wait for confirmation" alone: say which candle, on which timeframe, closing past which price.

## Swing and internal on his chart

The table at the top right has a row for each timeframe and the columns Internal, Swing and EMA.

- **Swing** is the big path: the HH, HL, LH and LL labels. It uses 10 candles to find a turn. It answers "which way is this
  timeframe going".
- **Internal** is the ChoCH and BOS labels. A candle must close past the last small high or low. It uses 1 candle on each
  side, so it turns often. It answers "did price just turn here".
- On a chart below 1H, the solid line is the 1H swing. The dashed line is the chart's own swing.
- A swing label comes late: it is known only once price has turned away from it.

How often they turned, counted with the platform's code on BTC, all of 2021 (ETH is within 5 percent for the ChoCH):

| Timeframe | ChoCH a day | Swing turns a day |
|---|---|---|
| 5m | 23.5 | 5.7 |
| 15m | 7.6 | 1.9 |
| 1H | 1.8 | 0.5 |
| 4H | 0.5 | 0.1 |

So a ChoCH is no signal by itself. It counts only at the place the checklist already marked, and on the timeframe the
checklist names.

## The hours, in Berlin time

London 08:00 to 11:00, New York AM 15:30 to 17:00, New York PM 19:30 to 22:00. They are one hour earlier in the weeks when
the US and Europe change clocks on different dates. His entries are from 08:00 to 22:00.

## How to write it

Follow the `plain-english` skill, then these:

- Name the thing he sees and the thing he does: "a 1H candle closes above the last lower high", never "price shows bullish
  intent".
- One name for one thing. Pick "zone" or "area" and keep it.
- Explain a trading word the first time, in the same line.
- Give the number, or say it is not known. No "often", "high probability" or "strong" without a count.
- Read it aloud. If a friend would ask "what do you mean?", write that answer in its place.
- Cut the habits that make a text sound machine made: words such as crucial, key, delve, leverage, landscape, showcase
  and highlight. "Not only X but also Y" and "it is not X, it is Y". Three items where one is enough. A sentence that ends
  in "highlighting how" or "ensuring that". A closing line that repeats the answer. "Serves as" where "is" will do.

Sources: Wikipedia, "Signs of AI writing" (the words and habits above). GOV.UK and digital.gov, through `plain-english`.

## Worked example: the pullback into an untested zone

From JeaFx, "Ultimate Top Down Analysis Strategy" (youtube.com/watch?v=GKN-iVjJpyA). This exact
list is not tested yet.

**The idea.** Price leaves a zone fast and does not come back. When it does return, takes the lows in front of the zone and
turns up again, buy from there to the next zone above.

**The words.**
- Demand zone: the small sideways pause just before a strong move up. Supply zone: the pause before a strong move down.
- Gap (FVG): the empty space a strong candle leaves between the candle before it and the one after.
- Untested: price has not come back to the zone since it left.
- Equal lows: two or more lows at about the same price. Stops sit below them.
- Sweep: price goes past those lows, then comes back.

| Open | Question | Read |
|---|---|---|
| 1D | Where are the big zones, above and below? | the chart, looking left |
| 4H | Which way is it going, and which zone comes next? | the Swing column, then the chart |
| 1H | Has it turned inside the zone? | the ChoCH on the chart |
| 15m | Where exactly do I enter? | the gap left by the turn |

**The steps, for a buy.**
1. 1D: mark the nearest untested supply above and demand below (06:00, 08:31).
2. 4H: mark the lowest untested demand zone of the last move up, one that left a gap (09:00). The room up to the next supply
   is the trade.
3. 4H or 1H: look for equal lows just above the zone. Expect them to be swept first (10:00, 13:30).
4. Wait until price is inside the zone. Before that there is nothing to do.
5. 1H: wait for a candle to close above the last lower high, a ChoCH up (13:02, 23:31). A 5m ChoCH does not count (24:00).
6. The time is in London or New York hours (17:30), and no big news is due (19:31).

**The order.** Entry: a limit in the gap that the 1H turn left, or at half of that move when there is no gap (ours). Stop: a few
ticks below the lowest wick of the sweep (ours, the video puts it past the high of its sell zone, 12:31). Target: a few
ticks before the next supply zone or equal highs, at least 1R away (the zone is the video's, the 1R is his).

**Skip it when** price is in the middle of two zones, the zone was already used, the zone has no gap, the target is under 1R,
the 1H has not closed above, or an older untested zone sits just below (26:36).

**The sell** is the mirror: supply above, equal highs swept, a 1H close below the last higher low.

**The code sees** the swing and internal structure, gaps, equal lows, sessions and the 1H close. **Eye only today:** the demand
and supply zones, so also "untested" and "lowest of the move". They must be built and checked against his own marks first.

**What is known** (`docs/lab-facts.md`). The parts were tested alone and none beat random entries: published supply and
demand rules (Seiden) and order blocks about 0R or below, the higher timeframe's direction for a lower timeframe turn no
better than a coin, gaps and old highs and lows drawing price no better than any minute. Limit fills back into a range read
-0.09R to -0.375R. What was never measured is the whole list together with his own skip. Say this to him before he spends
time on it.
