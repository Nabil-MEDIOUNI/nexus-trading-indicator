# Reading blind days together

His word, 23 Dec 2026: "trial need to be blind both for me and you, we need total trust". The order he agreed to: he and
Claude read days together, he corrects, each lesson comes into this file, then a fresh agent reads alone, then the code
counts the pattern over years.

## What is blind, and what is not

- Every day is a real one of his 7 markets, dealt at random under an id. The page and every command show a price (100 is the
  last price before the day), a weekday and a clock time. Never a market, never a date.
- **Never look behind it.** Do not open `cockpit/data/playground/sealed.txt`, the price history or a chart of a real market
  to find out which day it is. Do not guess the market aloud. If you believe you know the day, say so and deal another.
- **The wall.** Claude knows old charts by heart: from a year of weekly candles it named market and month on 21 of 21 days.
  Two days of exact candles with the far levels still named 15 of 42. So on a blind day Claude gets no candle and no price: the
  scripts draw, and say the side, the distance and how often price came back. He judges with his eyes. **Never take a
  screenshot of a blind chart, on any timeframe**, never read its candles another way, and ask him for no picture of it. A
  picture he pastes himself can give the day away: say so if it does.
- **When he is done with a day**, `open` lets Claude read its candles, to learn why a zone was wrong. The day is never blind
  again.
- What this cannot stop, said to him plainly: the history is on this computer, so an agent with file access could dig. So the
  real test (below) runs an agent that has this one command and nothing else. The season can be worked out too, from the hour a week opens. Do not reason about it.
- The chart goes 52 weeks back and 26 weeks past the day, the same for every day. The end of the candles says nothing.
- A day once played further is known. The command says "NOT BLIND" and counts what is set there apart. Deal a new day for a
  trade that should count.

## The commands

Run as `python cockpit/tools/playground.py ...`. His open page follows within about a second, so never click through his
browser for what a command does.

| To | Command |
|---|---|
| Deal a day, another | `deal`, `deal next` |
| Know where he is | `where` (his drawings too, whenever he says "here" or "this one") |
| Read the chart | `read` for every timeframe, `read --tf 4h 1h` for two (a third of the text) |
| Learn from a day he is done with | `open`, then `candles 1h 48` |
| Move his chart | `go 14:00`, `go +4 --tf 15m`, `go --tf 4h --show 120` |
| Draw | `zone 1h demand "d-1 21:00"` (the last pause candle, the zone his way), `line 101.2 Asia high`, `note "d+0 07:00" 99.8 the turn`, `select 15m 13:00 13:45 A` |
| The closest demand and supply | `near 4h` (one timeframe at a time) |
| Keep his word on zones | `yes` (all), `yes 2`, `no 3 "why"`, `zones` (the score) |
| Take a trade | `pos long 99.5 98.4 102.8`, then `play`, then `score` |
| Take it back | `undo`, `clear` |

Read once with every timeframe at the start, then only the timeframes in question. Numbers come from `read` and `candles`,
never from a picture. A picture is for how the chart looks to him.

## How a day goes

1. `deal`. Then the weekly, the daily, 4H, 1H, 15m in that order. On each: `near <tf>`, then `go --tf <tf> --show 70` so the whole move and
   its left side are in his view, and say in two sentences what the script found.
   When he keeps a higher zone on a lower chart ("let's keep the 1h", 23 December): `near 1h demand` puts that one side back in
   place of the lower one, the other side stays.
   When he asks for the whole picture, `map` (23 December: "have all supply and demand, but we can expect zones collapse",
   "we just need the picture of where the price can go"). The higher timeframe gives the place, the smaller zone inside it the
   edges, as JeaFx does (youtu.be/GKN-iVjJpyA, 08:31 and 09:00). The weekly and the daily are cut down to the 4H zone inside. A 4H
   zone stays whole, a 1H zone shows only where nothing higher stands. `--walk 4`
   takes his chart through the weekly, daily, 4H and 1H, each zone coming on its own timeframe. Two paths show the two ways, A up
   first, B down first, and only to a clean zone ("a/b should only be drawn when we have clean zones to target"): 4H or higher,
   price came back once at most, within two daily ATRs. None is preferred: "a professional trader react to what the price is
   actually doing".
   Then `watch` plays on in front of him to the next step, by code alone (`cockpit/lab/reader.js`), `watch --order` to the next order.
   Three ways in: the 4H turns (CHoCH) anywhere, a zone holds (the 15m turns in it), a zone breaks (a 15m close beyond it, with the
   move). One limit at the level that broke, the stop behind the zone, the target before the next clean zone, or the reason for no
   order. After `play` the read goes on where the trade ended.
   Claude watches the screen while the script runs, on a day he is done with (`open`), and says what looks wrong. It never decides.
   Say where each way is wrong before it plays. Each step is noted in `cockpit/data/playground/reads.jsonl`, in percent and R,
   never a price. `play` ends the trade and writes its R in `played.jsonl` under the same drawing. His words on zones are in
   `zones.jsonl`. A thing seen on a day is only a question for the code. It becomes a rule when it is measured over many days and
   changes the R. Never change the script for one day: count it first
   (`python cockpit/lab/reader_count.py`, every Study week of the 7 markets beside random entries, under two minutes).
2. No trade plan until he asks. He says when to go down a timeframe.
3. Before a trade, write the checklist (below) with yes or no on each line, and what would make you wrong. This is written
   before `play`, never after.
4. `pos`, then `play`. Say the result in R as it is.
5. Go back together: what was seen, what was missed, on which timeframe. He corrects. Write the lesson below in one line,
   with the day's id.
6. A day with no trade counts as a day read. Say "no trade" and why.

Keep each message to him short, one piece at a time, in trading words.

## The checklist of a zone trade (his way, first version)

1. **The bias.** 4H and daily internal structure: with the trade or against it? Against is allowed and counted apart.
2. **The place.** Price is back at a zone it left with force, for the first time (fresh). His zone: the last candle against
   the move, or the range of candles there, from the highest to the lowest wick. The code's `demand` and `supply` lines
   draw it the same way, and miss some of his: they ask for a strong move that left a gap.
3. **The turn.** A change of character on the zone's own timeframe, by a candle's close, after the touch.
4. **The entry.** A pullback into the turn: half of the move, the gap it left, or the broken level.
5. **The stop.** Beyond the zone or the turn's low, a few ticks further.
6. **The target.** The next level price has a reason to reach, a few ticks before it, at least 1R away.
7. **Skip** when a line from 2 to 6 is missing, or when a fresh zone against the trade lies before the target.

## How he draws a zone

His word, 23 Dec 2026: "zones are a mix of candles high and lows so i piced the last two before the drop, picked the highest
wick and lowest". On every chart, before a zone is drawn:

1. Find the drop (supply) or the rise (demand). Stand where it starts and look left.
2. Take the whole pause, as many candles as it has: "it's sometimes more than 2 candles, can be range and we pick their
   highest and lowest". Never one or two by habit. It starts after the candle that came in with force and ends before the one
   that leaves.
3. The far edge is the furthest wick of all of them, the candle that came in and the one that leaves too. The near edge is the
   furthest near wick of the pause alone, never the long body that came in or left. `zone TF side TIME` with any candle of the
   pause draws it so. Held against 11 zones he drew or corrected: 10. The rule was made from those same 11, so only new zones
   he judges can prove it (`zones`).
4. Check: no wick of the turn sticks out past the far edge. One that does means a candle was left out.
5. Then look right: did price come back to the near edge, and what did it do there?

Only the zones that matter now: "what's relevant to the current price, i don't need to check history, what's the closest
demand and supply zone". `near 4h` finds and draws the closest demand under price and the closest supply over it by the code
alone, in place of the zones before: "don't have me zones stacked, just wait for my confirmation to go lower". So 4H first,
then wait. A lower timeframe only on his word. Look at them before he does. A pick that says nothing is a lesson for the rule.

## Lessons

- **XRP practice day, 23 Dec 2026, not blind.** A short was taken inside a fresh 1H demand zone and lost 1R. The long at
  that zone had every line of the checklist.
  - No short inside fresh demand, no long inside fresh supply.
  - A 1H turn inside a zone outranks a 15m turn against it. Prefer the turn of the zone's own timeframe.
  - Lows that rise under a level mean the sellers there weaken.
  - A right direction can still lose: the short's target was reached 13 days after its stop.
- **Blind day f31b8a0cc5, 23 Dec 2026.** Weekly supply drawn on the last green candle alone, 109.68 to 116.83. He drew the turn,
  105.88 to 120.64. The habit came from the code's one candle rule, though his rule of a group of candles was written down.
  The wick at 120.64 stood outside the zone, and two later weeks that turned down from 107 were read as never reaching it.
- **The same day, the daily.** Demand drawn on the two pause candles, 86.96 to 93.68. He took it down to 78.23, the wick of the
  candle that crashed in. The range counts whole, the wick that came in too.
- **The code's zones.** On that day the code's rule gave his own 1H zone, the same two edges, without being told.

## The agent that reads alone

Only once he says Claude reads as he does. It gets the one command and no file, so it cannot dig:

```
cd <an empty folder> && claude -p "<the checklist and the lessons above, then: deal 10 days, read each, take or skip>" \
  --model opus --effort medium --safe-mode --strict-mcp-config --tools Bash \
  --permission-mode dontAsk --allowedTools "Bash(python C:/dev/nexus-trading-indicator/cockpit/tools/playground.py:*)" < /dev/null
```

Its trades are in `score`, set apart from ours by time. Hold them against chance before they mean anything: the same number
of random entries with the same stop and target distance, and the plain trend. Studies of models reading candles found that
a model can look right by following the trend only, and that telling a model to forget what it knows does not work
(`method.md`, Blind reading). Ten trades prove nothing about the edge. They show whether it reads as he does. The years are
counted by the code alone (the trial's steps).
