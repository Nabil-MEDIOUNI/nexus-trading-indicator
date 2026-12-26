# The school: Claude reads charts itself, before a script is trusted to

His word, 23 December 2026: "let claude do the same thing over and over on ramdom charts and let it learn", "correct itself when
doing something wrong", "know when to skip the day", "over confidence is bad". Commands: `python cockpit/lab/school.py -h`.

## How to read a chart (what a reader follows)

Read from the top down and write each line before the next one. Never start from the entry.

1. **Weekly and daily: the place.** Which big demand is under price, which big supply is over it? Is price in one now? What does the
   internal structure say on each: its last break, up or down?
2. **4H: the context.** The last break of structure. A change of character (CHoCH) is a turn against the old direction, a BOS goes on
   with it. Any higher timeframe can lead, not the 4H alone: a daily turn is bigger than a 4H one, a 4H one bigger than a 1H one.
3. **The map.** The closest clean zone over price and the closest under it. Clean: 4H or higher, price came back to it once at most,
   within about two days' reach.
4. **Where price is now** decides what can be done (the table).
5. **1H and 15m: the confirmation.** A candle's close, never a wick.
6. **The order.** One limit where price comes back to. The stop behind the zone or the swing that proves you wrong. The target a
   little before the next zone. At least 1R. Only from 08:00 to 22:00 Berlin.
7. **Write what would prove you wrong**, before you know.

| Where price is | What to do |
|---|---|
| Between two zones, no turn on any timeframe | Nothing to decide yet. Wait for price to reach a zone |
| Between two zones, and the 4H or the daily just turned | Go with the turn. Wait for price to come back to the level that broke, never chase it |
| In a zone, no close yet | A and B are both open. A: it holds. B: it breaks. Wait for the close that decides |
| In a zone, a small timeframe turned back out of it | A. Back from the zone |
| A candle closed through the zone | B. With the move, on the way back to the zone |
| In a zone for long, neither | Wait. The next 4H close draws a new map, and the question is asked again |
| No clean zone to aim at, or under 1R, or outside his hours | Skip. No trade is a good trade |

None is preferred: "a professional trader react to what the price is actually doing". The answer changes when a candle closes
against it, never because the wait was long.

## What the first exam found unclear (settled 23 December 2026, open to correction)

- **Swing or internal:** the internal structure leads on every timeframe. The swing structure says where the big highs and lows are.
- **Just turned:** a turn is fresh until price came back once to the level that broke. After that it is old news.
- **Timeframes disagree:** the bigger one says where price can go, the smaller one only when. A 1H turn against a fresh 4H turn is
  the way back you wait for, no trade of its own. When the 4H stands in a daily or weekly zone against its turn, wait for the close
  that leaves the zone.
- **A used zone in the way** still blocks. Never aim past it. No clean zone before it means no trade.
- **Where to enter:** the level that broke, or the near edge of the zone at that level. Never the middle by feel.
- **Limit or stop order:** a limit, on the way back. A stop order only when the plan is a break that has not closed yet.
- **An unfilled order** ends when price reaches the target first. That is no loss and no win.
- **Wait or skip:** wait when you can name the one event that decides and it can come within a day. Else skip.
- **A tight range:** price turns between the same two edges on the 1H and no zone is left. Skip, or wait for a close outside.
- **Flat candles with jumps between them:** a thin market. Skip.

**Sure** is how often you expect to be right, in 100. A target of 2R is hit about 33 times in 100 by chance. Say more than 50 only
when you would take a bet on it.

Teachers behind it: JeaFx (youtu.be/GKN-iVjJpyA: the higher timeframe's place, the lower one's edges, either or at a zone) and his
own corrections (`reading-days.md`).

## The classes

| Class | Reader | Cases | Trades filled | R a trade | The script on the same cases |
|---|---|---|---|---|---|
| exam1 (23 Dec) | the guide only, before the part "unclear" | 40 | 20 | +0.01 (95 in 100 between -0.61 and +0.64) | -0.09 on 26 |
| train1 (23 Dec) | the guide with "unclear" settled, told what price did | 40 | 20 | -1.04, or -0.11 on 19 without one freak print of -18.67R | +0.08 on 19 |
| exam2 (23 Dec) | the settled guide, the third disguise, nothing of the lessons | 40 | 15 | -0.14 (95 in 100 between -0.78 and +0.50) | -0.00 on 32 |

exam1 in plain words: no better than chance. The same orders turned to the other side made +0.01R too. It was 38 to 43 sure on every
trade, so it could not tell a strong case from a weak one. It read 38 of 40 cases once and traded 34. Forty cases can show only a very
large skill: what a class finds is a question, and the count on thousands of trades is its answer.

**Its way made a rule** (`reader_count.py FILE --return`): the 4H and 1H the same way, a limit at the first return to a fresh 1H zone,
3,054 trades, 30% won, +0.018R a trade. A coin for the side of the same trades: +0.002R. So nothing. Without its best 1 in 100 trades
it is -0.083R. Read every "better by" beside `--flip`: random entries read about 0.05R low on this rule for a coin too.

**The disguise broke once.** Plain percents and weekdays: a fresh agent named the market and the year of 7 of 21 charts, right each
time it was 55 or more sure. exam1 and train1 were dealt that way. Since then every market's usual day is stretched to 5 percent,
days carry no weekday and thin weeks are left out. The next agent still named 5 of 21, all in weeks of a known shock. So weeks with
a day more than twice the usual and clock change weeks are left out too, and every answer says when the reader believes it knows the
chart (exam2: none did). That last disguise has had no attack of its own yet.

## What the training gave, counted on thousands (23 December 2026)

Three Claudes, 120 charts, 55 trades with a known result: no better than chance, never able to say which case is strong ("sure" stood
between 38 and 51), and almost never waiting. So no Claude decides a trade. What it is good for: finding questions, faults and leaks.

| Lesson | Count | Verdict |
|---|---|---|
| Its own way: 4H and 1H agree, limit at the fresh 1H zone | +0.018R on 3,054, a coin +0.002R | nothing |
| Trade only with the 15m structure and 15m EMAs on its side | t 1.6 on learn, 2.3 on confirm | close, not enough. Watch it |
| Skip when the daily is against | t -1.1 and +1.3 | nothing |
| The limit on the way back misses the best trades, enter at once | A break: +0.180R at once, +0.131R with the limit | a question worth asking |

**The candidate: B at once.** Price stands in a 4H, daily or weekly zone, a 15m candle closes through it, enter there, stop behind the
zone, target before the next clean zone (`reader_count.py FILE --now --only=break`): 529 trades, 43% won, +0.180R, random 0.000 (t 2.4),
+0.144R on learn and +0.219R on confirm. The same moments on the other side (`--against`): -0.104R.

- Against it: it is the best of more than twenty looks at the same weeks, so part of it is luck. 2018, 2021 and 2023 lost. "Confirm" was
  looked at too, so it is no unseen half any more. On the lab's record the best rule lost half its strength on new days.
- It fits the lab's older fact: "a market (stop) order at the level keeps the edge that a limit order back into the range loses".
- About 3 to 4 trades a week over the 7 markets. Even at +0.18R that is about 55 trades, some 15 weeks, to +10 percent at 1 percent risk.
- Next: his word on it, then a trial with its bar written first, on the Check weeks, once.

**A, back out of a zone at the first 15m turn, loses**: -0.129R on 2,077 trades (t -3.5), worse at once (t -4.3). The first 15m turn
in a zone is no confirmation. JeaFx asks for a 1H close there.

## In Chrome, on his chart (the way he asked for, from 23 December 2026)

"You were supposed to train with claude extension." The classes above were text only, which was wrong. The text classes stay for counting
a question fast. The training is this: `playground.py deal school` opens a calm day in disguise on his page, Claude looks at it through
the extension, reads daily, 4H, 1H and 15m, draws the map, says its plan before it plays, moves on one candle at a time, and writes
what it read wrong. The weekly comes in words only (`read --tf 1w`): a year of weekly candles made Claude think of a market at once.
A day it thinks it knows is dropped, and said so. `python -m unittest test_day_playground` holds the disguise.

| Chart | Read | Done | Result | Mistake |
|---|---|---|---|---|
| 1 | 4H turned up right under a 4H supply, demand far below | Waited, then short when the 1H broke a 1H demand between the two | -1R, at best +1.3R | Traded in the middle: neither 4H zone was reached. Named the 1H demand in the way and aimed past it, before it was under 1R: skip |
| 2 | 4H up into a 4H supply, 4H demand under it | Waited five days. The supply held once, then a 1H candle closed over all of it with every timeframe up | No trade counted. A long at 109.06, stop 105.80, target 121.30 would have made about 3.75R, seen only after | Played on before the position or the skip was written down. From now on: the decision is placed or written first, then play. No result is claimed for a trade not placed |
| 3 | By eye, no script. 4H squeeze (highs 105.6, 103.4, 101.65, lows 95.2, 99.0, 99.1), price in the middle of a 1H supply (100.89 to 101.45) and a 1H demand (99.79 to 100.36) | Played in 15m candles at a zone and 1H between. Skipped the sell at 11:00 (about half an R). Demand swept at 14:30, turned at 16:00, buy limit 100.11, stop 99.65, target 100.85 | No trade. The limit missed by 0.11 and was cancelled at 100.85. Price went on to 101.46 | 1. Both paths at 08:00 went down first, price went up first: draw one up and one down. 2. His rule says back to the change of character level (100.34), the limit sat lower, at half the leg. 3. From 19:00 to 22:00 on 1H candles while price came back to the demand: at a zone it is 15m. 4. Half was measured on the whole leg from the sweep (100.11). On the candles that made the turn it is 100.22, and price turned there. Open: whether a supply already pierced still blocks the target. One chart does not settle it |
| 4 | By eye. Daily range, 4H leg up giving some back, price in Monday's 1H demand (97.34 to 98.61), 1H supply above from 99.44 | Demand held, 15m turn at 08:30. Line 98.44, gap 98.19 to 98.40, half 98.40, marked before price came back. Buy limit 98.42, stop 97.90, target 99.35 | +1.79R. Lowest after the fill 98.23, then 100.41 | None in the plan. The paths ran out of the view on the lower timeframe (fixed: a path shows on its own timeframe only). One trade proves nothing |
| 5 | By eye. 4H up with a higher low, yesterday's high swept, price falling to the 1H demand (98.34 to 99.09), supply from 100.26 | Demand touched, 15m turn at 09:45. Line 99.26, 5m gap 98.96 to 99.30, half 99.12. Buy limit 99.20, stop 98.72, target 100.20 | -1R at 13:29. Then the demand broke, low 97.4, and by 21:15 back at 99.6. Path B gave no trade: price came back to about 98.2 only | The turn broke a small bump (99.26), not the last lower high of the fall (99.76). Both stops of charts 4 and 5 stood inside the zone, before the place where the reading is wrong |
| 6 | By eye. Weekly swing down, daily and 4H down, price in the middle of 1H supply (101.04 to 101.71) and 1H demand (98.60 to 99.18) | Waited. The 15:30 drop took 98.60 to 97.72 and closed back: a sweep on the 1H, called a break too soon on the 15m. Higher lows 97.99 and 98.21. Close over 99.66 at 20:30, buy limit 99.10, never filled, lowest after it 99.45. A second Claude, blind: same demand, same trigger candle, limit 99.28, no fill | No trade. The trader showed the entry both missed: the turn from the higher low at 19:30, seen only after | The line is the high of the first bounce, 98.75, not the far high. See `his-trades.md` |

Ideas to count, not rules yet (each seen on one or two charts only, so it may be chance):

- The turn counts only when a candle closes past the last lower high of the fall (the last higher low of a rise), not past a small bump on the way. Chart 4 did and won, chart 5 did not and lost.
- The stop beyond the whole zone, where the reading is wrong, against the stop beyond the turn's own low.

### How Claude draws (his words, 23 December 2026: "readable and clean and separate concerns")

One command, `playground.py show`, four purposes: places, ways, entry, trade. Never `draw`, `zone` or `line` by hand on a school day.

1. **Places** first, on the 1H or 4H: at most three a side, the ones near price, never on each other. They stay.
2. **Ways** A and B, on the timeframe being read, only there. They go once the entry or the trade is drawn.
3. **Entry**, one box where the line, the gap and the half meet, named with what meets there. Then the **trade** in its place.
4. A place shows on its own timeframe and the lower ones, never as a sliver on a higher one.
5. The command refuses names on each other, boxes on each other, a box too thin to see. A refusal is right: draw less.
6. Look at a screenshot after each change, on every timeframe used, before playing on.

### Where to enter after a change of character (his words, 23 December 2026)

Price comes back to one of three places, then goes on. The more of them meet, the better:

1. **The line:** the level the change of character broke.
2. **The gap:** a fair value gap left by the candles that made it. Look one or two timeframes lower too: the 15m may show none where the 5m does.
3. **The half:** 0.5 of the candles that made it, from the last low before the break to the high of the break (a sell the other way round).
   Not the whole leg from the sweep. That was the mistake on chart 3.

On chart 3 (15m, Friday 16:00): the line 100.34, the 5m gap 100.20 to 100.32, the half of 99.99 to 100.45 at 100.22. Price came back to 100.22
and ran to 101.46. One chart, not a proof. Each place, and each pair, is to be counted beside random entries before it is a rule.

What others say, none of it a proof: LuxAlgo and other teachers measure the push that broke structure and enter at 0.62 to 0.79, with 0.5 as the
border. A tool vendor's test on EURUSD found that price touched gaps (82 percent) no more than ordinary levels (86 percent), so "price came back
to the gap" alone says little (forextester.com/blog/fair-value-gap-backtest).

**The view:** every timeframe opens wide, the newest candle at about 70 percent of the width, and each candle has at least 7 pixels sideways (his 243: "candles breath more sideways"). So a view holds about 107 candles on a small laptop window, up to 190 on a big screen. On the same timeframe his zoom stays.
