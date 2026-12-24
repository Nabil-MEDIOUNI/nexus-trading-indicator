# Which Nexus features help, counted

His word, 23 December 2026: "find what nexus features to use to help find the entry and Sl/Tp", "claude knows when to skip the day and
when to take the trade". Readers and script writers use this page. A new setup starts from it.

**How it was counted.** Every turn of his shape on the 7 markets, entered at his line, played to its stop or target, with no other
filter. 31 questions about what Nexus showed at that moment, a list fixed before the first count. The Study weeks lie in two halves by a
fixed draw. A question is found on the first half and asked once more on the second. Command: `python cockpit/lab/feature_count.py`.

## The first half (23 December 2026): 4,980 trades, every turn taken -0.036R a trade

| Question | Yes | No | t of the difference |
|---|---|---|---|
| Daily: price over both EMAs, the fast over the slow (for a buy) | +0.099R | -0.106R | 2.9 |
| 4H internal structure points the same way | +0.060R | -0.109R | 2.7 |
| 4H EMAs the same way | +0.095R | -0.089R | 2.5 |
| The turn closed in a kill zone | +0.035R | -0.097R | 2.5 |
| of those, London | +0.062R | -0.071R | 2.1 |
| Price went into the place, not only near it | -0.079R | +0.077R | -2.5 |

The other 25 say nothing either way (t under 2). Among them many we lean on: which level was taken, equal lows, a gap left, the 15m
CHoCH label, volume, the 1H side, a zone against a gap, a 4H place against a 1H one, room of 2R.

With 31 questions a t of 3.2 is needed before one alone may be believed. None has it. So nothing here is a fact yet.

## Written before the second half was opened (23 December 2026, 23:27)

1. **Take:** daily EMAs the same way, and the turn closed in a kill zone. His stop, his target. First half: +0.216R on 803 trades.
   Holds when the second half reads above 0 with t 1.65 or more.
2. **Skip:** neither the daily EMAs, nor the 4H EMAs, nor the 4H structure point the same way. First half: -0.172R on 2,152 trades, t -4.4.
   Holds when the second half reads under 0 with t -1.65 or less.
3. The six questions above, each alone: holds when the difference has the same sign with t 2.4 or more.

## The second half, opened once (23 December 2026, 23:27, the same run, after the lines above were saved): 5,525 trades, every turn taken -0.006R a trade

| Written before | First half | Second half | Held? |
|---|---|---|---|
| Take: daily EMAs with it, in a kill zone | +0.216R (t 2.5) | +0.004R (t 0.1) | **No** |
| Skip: daily EMAs, 4H EMAs and 4H structure all not with it | -0.172R (t -4.4) | -0.066R (t -1.5) | **No**, though the sign is the same |
| Daily EMAs, yes less no | +0.205R (t 2.9) | +0.143R (t 2.2) | **No** by the bar of 2.4. The nearest of all |
| 4H structure, 4H EMAs | +0.169R, +0.184R | +0.061R, +0.058R (t 1.0, 0.8) | **No** |
| Kill zone, London | +0.131R, +0.133R | -0.028R, -0.040R | **No**, the sign turned |
| Price went into the place | -0.155R | -0.076R (t -1.3) | **No** |

## What a reader and a script writer take from it

1. **No single thing Nexus shows makes this turn pay.** Taken every time it earns nothing. The edge is not in the shape.
2. **The daily EMAs are the one question worth keeping.** With them the turns earned +0.099R and +0.088R a trade, against them -0.106R and
   -0.054R. A lead, no proof. Say on every order whether the daily is with it.
3. **A kill zone is a time to look, no reason to enter.** In the halves it was worth +0.13R and then -0.03R.
4. **A level taken, a gap left, a CHoCH label, volume:** no difference in either direction on the first half. Name them, never count them
   as proof. Three of them together are not a better trade.
5. These halves are used up for these questions. The Check weeks and the blind year are untouched, and stay so until one rule is written.

## Where the stop stands: the same entries, two stops

| | First half | Second half |
|---|---|---|
| Behind the low of the turn, less behind the whole place. Target the 4H zone | +0.046R a trade (t 3.5) | +0.033R (t 2.7) |
| The same, target 2R | +0.037R (t 3.0) | +0.053R (t 4.2) |
| Behind the higher low, less behind the low of the turn. Target 2R | -0.039R (t -1.8) | -0.028R (t -1.3) |

**The best place on average is a little behind the low of the turn**: the whole 4H place costs more than it saves, and the higher low is too
near. It was not written down before, but it shows on both halves by itself. His SOL stop stood behind the whole place. The readers go on
doing it his way, because the training copies him. A later setup is tried with both stops, and he is told.

A target of 1R, 2R, 3R or the next 4H zone: no difference that holds. The target does not make the edge.

## A or B at a level: a close past it, or a wick that closes back

JeaFx's sentence ([Always wait for this](https://www.youtube.com/watch?v=JD_sWSjIiJE), 0:00 to 6:04): a candle that closes past a swing goes
on, one that is rejected turns. Counted on every first touch of a swing on both sides, `node cockpit/lab/level-ways.js`. The question:
does price go one average candle of that timeframe the way it says before it goes one the other way? 50 in 100 is a coin.

| At the swing of | A close past it goes on: first half, second half | A wick past it turns: first half, second half |
|---|---|---|
| 15m | 48.1, 47.8 | 49.2, 49.6 |
| 1H | 49.3, 49.5 | 48.3, 48.8 |
| 4H | **57.1, 52.6** (t 4.2, 1.7) | 45.6, 47.6 |
| Yesterday's high or low, read on the 1H | 50.9, 49.5 | 48.6, 51.5 |

- **A 4H close past a 4H swing tends to go on.** It held by the bar written before, just so, and half as strong. The one close that says something.
- **A wick past a swing turns nothing by itself**, on no timeframe. A sweep alone is no reason for scenario B.
- **After a 15m break price comes back a little more often than not.** So wait for the way back, as he does. Never chase it.
- So A and B are drawn to be ready for both. The level itself does not say which one it will be. The 4H close says a little.

## When to stay out: what teachers say

[When to avoid trading](https://www.youtube.com/watch?v=lVX67RYizV8) (DodgysDD): before the 08:30 New York news and until a clean structure
stands after it (0:25), when price cuts back and forth without taking a high or low cleanly (2:00), the day before the US jobs report (4:02),
after a morning that already moved well (5:03). [Top down](https://www.youtube.com/watch?v=csZXLLu0KzU) (JeaFx): no trade while the daily and
the hourly differ (0:28). Of these only the last has a number here: with the daily EMAs it was the better side on both halves.
Outside evidence says the same and no more: trends over days are the best supported effect in crypto, and it is weaker after real fills
([Han, Kang and Ryu](https://acfr.aut.ac.nz/__data/assets/pdf_file/0009/918729/Time_Series_and_Cross_Sectional_Momentum_in_the_Cryptocurrency_Market_with_IA.pdf)).

**A morning that already moved well** was counted without being named here: the question `spent` (today already moved a whole average day) is one of the 31 above and said nothing. Skipping small ranges, by size
and on Fridays was tried too (TRIED.md, row 36) and failed on the second span of years.

**Chop, written before its count (24 December 2026, 01:38).** The question `chop`: the last 24 closed hours went nowhere, less than a tenth of their steps added up. One size, no other is tried.
**Skip a chopping day** holds when the turns taken in chop earn less than the others with t minus 2.5 or lower on the first half, and then, asked once, with t minus 1.65 or lower on the second half with
the turns in chop under 0. Anything else is a no, and the second half is not opened for it.

**The result (24 December 2026, 01:59): no.** First half, 4,087 trades: in chop minus 0.007R on 1,156, the others minus 0.059R on 2,931, t plus 0.8. The sign is the other way round. The second half was not
opened for it. So none of the reasons to stay out that were counted holds yet. The news and the day before the US jobs report were counted later: no difference (the end of this page).

What this cannot say: how he chooses. He takes few of these turns. The count takes all of them.

## The lead: enter at the 4H close that breaks a 4H swing (23 December 2026, 23:33)

`cockpit/lab/four-hour.js`. A 4H candle is the first past a 4H swing and closes past it, between 08:00 and 22:00. Stop a little behind the
last 4H swing on the other side. Target 2R. Both halves of the Study weeks, every signal taken:

| Entry | First half | Second half |
|---|---|---|
| At the close | +0.097R on 1,022 (t 1.9) | +0.080R on 1,075 (t 1.5) |
| At the close, daily EMAs with it | +0.178R on 462 (t 2.3) | +0.103R on 491 (t 1.5) |
| **Waiting for the way back to the broken line** | -0.032R on 685 | +0.063R on 707 |

- Other swing sizes (1, 3, 5 candles a side) and a 3R target: all above 0. Six of 7 markets above 0, LTC at 0. Eight of 10 years above 0.
- Beside random entries of the same side and distances, one trade at a time, first half: +0.155R better, t 1.4. Thin.
- **Waiting costs here.** A break that is good leaves. The one that comes back to the line is more often the weak one. On the 15m it is the
  other way round: there price does come back.
- Why it is no setup yet: found by looking, about 36 versions were read. The profit sits in trades whose stop is three 4H candles wide or
  more, so they run for days. In 2024 and 2025 the daily version lost a little. A year holds few of them on one account.

**Counted again, stricter (23:43).** Trades that run for days overlap, so every t above, counted by days, flatters. By whole weeks, both
halves together: the lead +0.156R (t 2.8) with one candle a side and the daily EMAs, +0.139R (t 2.4) with two. Since 2022 only +0.064R and
+0.073R. The stop behind the turn's own low less behind the whole place: +0.039R (t 4.2) to the 4H zone, +0.045R (t 5.0) at 2R. The daily
EMAs alone: +0.093R (t 2.3). `feature_count.py` now counts by weeks.

**The measure's own zero.** `python cockpit/lab/null_walk.py` runs a rule on markets with no direction. The first 12 walks said +0.07R at 2R, t 2.2,
out of nothing. The next 60 said -0.018R. So the measure is fair, and a t of 2 on overlapping trades is worth little. No rule goes to unseen weeks without this.

**What was left out above, said here (24 December 2026, 00:35).** One trade at a time on the first half, the lead itself lost: minus 0.028R on 356 trades. It
was "better by 0.155R" only because random entries read minus 0.183R, and in that comparison 286 of 642 trades were still open where the weeks end and were dropped. 164 of the 315
Study weeks have no Study week after them, so trades are cut there. **The card below is on hold.** The count was repaired:

**The repaired count (24 December 2026, `python cockpit/lab/four_count.py`).** Entries only in the 151 weeks followed by another Study week, open trades at their last price
(2 to 9 in 100), four random entries beside each, certainty by weeks. Random now reads about zero, as it must: minus 0.045R to +0.091R.

| Daily EMAs with it | Trades | R a trade | Better than random | Since 2022, better than random |
|---|---|---|---|---|
| 1R | 694 | +0.073R | +0.093R (t 1.4) | minus 0.021R |
| **2R, the card** | 681 | +0.175R | +0.148R (t 1.6) | **minus 0.018R** on 319 |
| 3R | 674 | +0.250R | +0.250R (t 2.2) | +0.144R (t 0.9) on 318 |

One trade at a time at 2R: 178 trades in 151 weeks, +0.177R, better by 0.086R (t 0.7).
**Verdict: on hold.** About 36 versions were read, and the best t is 2.2. The card's version did nothing beyond chance since 2022. The Check weeks are not spent on it, and 3R is not
taken instead because it looks best here: that would be choosing by the result. It may come back as one part of a setup, never as the setup.

## Which of the two places first? (written 24 December 2026, 01:26, before the count ran)

The question under A and B: price stands between a clean place over it and one under it (`topdown` in [backbone.md](backbone.md)). Without any edge the nearer one comes first exactly as often as the
distances say: the way up first with the chance (distance down) / (distance up + distance down). `node cockpit/lab/ways-count.js` asks it at 08:00, 12:00, 16:00 and 20:00 Berlin, Monday to Friday, on the 151
Study weeks followed by another Study week, the 7 markets.
**A yes** needs all of: the place the bias points to comes first at least 3 in 100 more often than the distances say, t by weeks 2.5 or more, above zero in both halves and since 2022.
Everything else it prints (a split bias, price inside a place, the hour) is looked at only, never taken from here as a rule.

**The result: no.** 14,268 moments, 11,771 of them with a place on both sides and one reached first.

| Whose way | Moments | First | By the distances alone | More by | t by weeks |
|---|---|---|---|---|---|
| The bias, daily and 4H agree | 6,180 | 51.9% | 53.2% | minus 1.2 | minus 1.4 |
| Its two halves | 2,488 and 3,692 | 53.4% and 50.9% | 53.6% and 52.9% | minus 0.2 and minus 2.0 | |
| Since 2022 | 2,706 | 52.0% | 52.1% | minus 0.1 | minus 0.1 |
| Looked at only: split, the 4H's way | 5,591 | 50.1% | 50.7% | minus 0.6 | minus 0.7 |
| Looked at only: price inside a demand, up | 3,502 | 49.0% | 52.3% | minus 3.3 | minus 2.6 |

Counted once more at 01:37, after the places were mended (a target that touches the place price stands in is no target): the answer stays no. The bias 51.5% against 53.1% by distance on 5,647 moments,
t minus 1.5, its halves plus 0.3 and minus 2.9, since 2022 minus 0.4. The table above is the first run.

So the last break of the daily and the 4H together do not tell where price goes first, and standing in a demand does not either. A good top down reading is needed to know the places. By itself it is
no reason for a trade. What is left to find is an event at a place that changes the odds. The sweep and the close back are not among the open ones: they were counted many times (the section "A or B at a level" here, and the sweep rows of
TRIED.md) and changed nothing. Before any event is asked this way, look it up there first, and write its bar before the run.

## The way as coded, one trade at a time (24 December 2026, 00:52)

`python cockpit/lab/reader_count.py --card={"rule":"his"}`, the first half of the Study weeks, a new trade only once the one before it ended: **1,235 trades, minus 0.096R
a trade, random minus 0.039R, worse than random by 0.057R (t minus 1.1)**. Before the zone rule let a clean pause inside a too tall range count (the drills, 24 December), it was minus 0.120R on
1,290. The change was made because a reader and the eye see that pause, not for this number, and it changes nothing in the verdict: the way as coded has no edge. Trades still open where a week
ends are left out here, which can hurt or flatter it (see the repaired count below).

## The card of the 4H break, written before any unseen week (23 December 2026, 23:44)

- **Take:** a 4H candle that is the first past a 4H swing (one lower candle a side) and closes past it, its close from 08:00 to 22:00, price
  past both daily EMAs and the fast past the slow the same way, all on closed candles. The 7 markets.
- **Entry** at that close. **Stop** 2 percent of the way behind the last 4H swing on the other side. **Target** 2R.
- **Judge:** the Check weeks, once. Every signal taken. About as many trades as the Study weeks gave, 1,400.
- **Bar:** above 0 with t 1.65 or more by whole weeks, and at least +0.078R, half of the Study weeks. The part since 2022 above 0. Then the accounts, one trade at a
  time under his rules: more passes than fails.
- **What it cannot do even when it holds:** on the Study weeks one account took 25 weeks to pass, one trade at a time. That is not his month or two.
  So alone it is a first brick, no system.
- **Before the weeks are opened:** a second program written from these lines alone by someone who has not seen the first gives the same trades. Twenty
  signals looked at by eye. A stranger reads the card and names what could be wrong. Changes after that make a new card.

## His clean setup of 21 December: the change of character of the 4H or the daily (`cockpit/lab/character.js`)

Written on 24 December 2026 before any count. It was coded once in the old lab, stopped half way, and never counted.

His words: "the price 4 hours makes a clean change of character. Then if you go down to the lower time frames, you'll see the price
started to range, consolidate in the same place. Then you see a reversal on the lower time frames. That means the 4 hour is about to
retrace. So we can trade that retracement to where the change of character happened, or to fair value gap, or to the 0.5", "you can also
trade the continuation", "What's important is waiting for the confirmation. Then if nothing shows, he skips it."

- Four ways: back (the way back) and on (the continuation), on the 4H with the 15m and on the daily with the 1H. The code's head says each rule.
- **The bar, for each of the four:** on the first half of the Study weeks at least 100 trades, above 0R a trade, better than random entries by
  t 2.5 (counted by days, eight looks), and better than the same trade without waiting for the confirmation. What passes is read once on the second half: above
  0R and better than random by t 1.65. Only then the gate for the Check weeks.
- **Killed by** missing any of these. No version is changed after its number is seen.
- Who loses to it, if it works: whoever chases the 4H move at its end, and on the way back whoever takes the return for a reversal.

**Counted, 24 December, 04:39. None of the four passes, so the second half stays closed.**

| Way, first half | With the confirmation | Better than random by | Without waiting |
|---|---|---|---|
| 4H, back to the level, gap or half | -0.117R on 185 | -0.100R (t -0.9) | -0.011R on 487 |
| 4H, the continuation | +0.006R on 689 | +0.004R (t 0.1) | unfit: stops of nearly nothing beside the entry give single results of many R |
| Daily, back | -0.260R on 51 (under 100) | -0.265R (t -1.5) | -0.120R on 132 |
| Daily, the continuation | -0.077R on 139 | -0.020R (t -0.1) | +0.103R on 288 (t 0.6) |

Waiting for the lower timeframe's change of character did not pay on any way that can be compared. A coin for each side gives +0.005R (t 0.0), so the count is
sound. Not tried again in this form.

## Two questions of the prompter: where three prices meet, and the second turn

Written on 24 December 2026 before their results. Seen before: only how often each is a yes on the first half, 136 and 1,387 of 5,010 turns.

- `meet`: the line, the edge of the gap and the half stand within a quarter of an average candle of the turn's timeframe. His words: "it'll be perfect if all
  sit in the same place could be a high conluence".
- `second`: an earlier turn stood at the same 4H place, then this low went under its low while the place held. Who loses: the first buyers, stopped out.
- **The bar for each**, first half: 100 played trades or more, above 0R a trade, and better than the other turns by t 2.5 counted by whole weeks. `second` is held
  against the other turns at a 4H place, `meet` against the other turns that left a gap. What passes is read once on the second half: above 0R and t 1.65.
- **Killed by** missing any of these. The quarter of a candle is not changed afterwards.

**Counted, 24 December, 04:43. Neither passes, the second half stays closed.**

| Question | Yes | The others it is held against | Difference |
|---|---|---|---|
| `meet` | -0.324R on 112 | -0.047R on 1,403 | -0.277R (t -1.9) |
| `second` | -0.082R on 1,134 | -0.063R on 1,773 | -0.019R (t -0.3) |

So three prices that meet are no reason to take a turn. They lean the other way, which is not sure either. His sentence stays as how he
reads an entry, it is no filter in the script.

**The script since 04:50** (his Thursday read as he did, no second zone behind the stop): -0.106R a trade on 1,297, random -0.039R, better by -0.066R (t -1.4).
Before: -0.095R on 1,252. Changed because his own trade says so, not for the money, and no edge either way.

## The break after a failed turn (`cockpit/lab/failed.js`)

Written on 24 December 2026 before any count. The prompter's third idea, and the B of a place: a 15m turn closed at a 4H zone, then a 15m candle closes through its
far edge. Who loses: those who took the turn. The entry is that close, the stop behind the whole zone, the target before the next 4H zone, 1R or more.

- **The bar**, first half: 100 trades or more, above 0R a trade, better than random entries by t 2.5 counted by days, and better than the breaks no turn came
  before. What passes is read once on the second half: above 0R and t 1.65.
- **Killed by** missing any of these. Nearest known: every break at once, +0.180R on 529, the best of over twenty looks.

**Counted, 24 December, 04:57. It misses the bar (t 1.2, 2.5 asked), the second half stays closed.**

| Break of a 4H zone | R a trade | Random | Better by |
|---|---|---|---|
| After a failed turn | +0.097R on 222 | -0.042R | +0.139R (t 1.2) |
| No turn before it | -0.099R on 264 | -0.100R | +0.001R (t 0.0) |

A clue and no more: it leans the way the idea says, and so few trades cannot tell it from luck. 34 of the 256 were still open where their part of the history
ends and are not in the result. Sells earned it (+0.348R), buys lost (-0.123R). No other version is made from these numbers.

**Counted again on 24 December, after his correction of the zones** (a run is no pause), rule and bar unchanged: +0.214R on 233, random -0.098R, better by +0.312R
(t 2.4, 2.5 asked). **It still misses, and the second half stays closed.** It is a second look, so it is worth less than its t says. The corrected zones took 28 trades out, put 42 in and
changed the result of 25 more. Sells +0.531R on 110, buys -0.070R on 123. The clue to come back to when edges are looked for again. His way, counted again: -0.099R on 1,216, no change.

## The turn only when the markets agree (`cockpit/lab/agree.js`)

Written on 24 December 2026 before any count. The prompter's fifth idea: take a turn only when the 4H arrow of five or more of the seven markets points its way.
Who loses: whoever fades one coin against the whole market. Close to it and dead: Bitcoin leading the others.

- Asked of every turn, no place and no reason needed. Held against turns whose **own** 4H points their way while fewer than five markets do, so the own arrow
  is not counted twice. Only moments when five markets or more had an arrow.
- **The bar**, first half: 100 trades or more, above 0R a trade, better than those others by t 2.5 by whole weeks. Then once on the second half: above 0R, t 1.65.
- **Killed by** missing any of these. Five is not changed afterwards.

**Counted, 24 December, 04:58. It misses the bar by a hair (t 2.465, 2.5 asked), so the second half stays closed.**

| Own 4H points the turn's way, and | R a trade | Trades |
|---|---|---|
| five markets or more agree | +0.106R (t 1.3 against zero) | 996 |
| fewer agree | -0.159R | 633 |

The strongest clue of this night, and no edge: without its ten best trades it makes +0.01R, the five best of its 140 weeks earn more than the whole, and 2020
(-0.30R) and 2025 (-0.22R) lost. Weeks shuffled by a coin give a t this large 2 times in 100, and it was the fifth idea tried tonight. A next version needs a reason of
its own, written first, not a lower bar.

## The 4H break when the whole market moves with it

Written on 24 December 2026 before any count. The reason: a break that five or more of the seven markets make together is new money for the whole market, and
goes on. A coin that breaks alone is one trader's push, and is faded. Who loses: whoever sells the first break of a market wide move.

- The trades are those of `four_count.py`, unchanged: entry at the 4H close, stop behind the last 4H swing, 2R, one candle a side. No daily EMA asked, so nothing is
  chosen twice. The 4H arrows of the seven at that close, the breaking market's own among them, five or more its way, against fewer.
- **The bar**, first half: 100 trades or more, better than its random entries by t 2.5 by whole weeks, and above the breaks made with fewer by t 1.65. Then once on
  the second half: better than random by t 1.65, and above 0R since 2022.
- **Killed by** missing any of these. Both halves were read before for the break alone, so even a pass is only a reason to write a card, never a proof.

**Counted, 24 December, 05:09. It fails, the second half stays closed.** Five markets or more: +0.074R on 421, better than random by 0.118R (t 1.1). Fewer: +0.047R on 200,
better by 0.080R (t 0.6). The difference is 0.026R (t 0.2). The whole market moving along says nothing about a break, and so the clue at the turns
(t 2.465) is weaker than it looked: its reason did not hold on the trades it was not found on.

## The days of planned US news (`cockpit/lab/news_count.py`)

Written on 24 December 2026 before any count. `news`: the day of a planned rate decision, inflation or jobs report. `eve`: the day before the jobs report, which DodgysDD
[stays out of](https://www.youtube.com/watch?v=lVX67RYizV8). All known days ahead. Tried once on another setup: no difference. Never on his turns.

- **A reason to stay out** when turns on such days earn less than on other days by t 2.5 by whole weeks, first half, 100 trades or more. Then once on the second half, t 1.65.
- **Killed by** missing that. A day that is better by as much would be told too, and needs its own card.

**Counted, 24 December, 05:23. Neither is a reason to stay out.** News days -0.098R on 373, other days -0.063R (t -0.4). The day before the jobs report -0.114R on 148,
others -0.064R (t -0.3). A model's word on whether the news is good or bad is not tested by this: that needs the headlines of the past, each with its time.

## His turn entered at its close, not on the way back

Written on 24 December 2026 before any count (`reader_count.py FILE --now --card='{"rule":"his"}'`). The reason: a limit on the way back takes every losing turn, price comes back
through it, and misses the winners that leave. Readers noted it in rounds 10, 11 and 13, and `docs/lab-facts.md` found it on other setups.

- The same turns, stop and target, entered at the close that made the turn, where that still pays 1R. Two looks: his whole way, and every turn with no place or reason asked.
- **The bar**, first half: 100 trades or more, above 0R a trade, better than random by t 2.5 by days. Then once on the second half: above 0R, t 1.65.
- **Killed by** missing any of these. It is not how he enters (both his trades waited), so even a pass is told to him as a difference, never put in his name.

**Counted, 24 December, 05:39. Neither passes, the second half stays closed.**

| First half | On the way back | At the close |
|---|---|---|
| His whole way | -0.106R on 1,297, better than random by -0.066R (t -1.4) | -0.046R on 1,097, by -0.027R (t -0.5) |
| Every turn | -0.098R on 1,963, by -0.078R (t -1.9) | -0.117R on 1,722, by -0.100R (t -2.4) |

So the orders that never fill are not where the money is. **The 15m turn is closed as a source of money**: its place, reason, entry, stop, 34 yes or no questions, the news
and the other markets were all counted. The script stays, it reads as he does. The next idea must be another kind of trade, not one more filter.

## Two slower trades (`cockpit/lab/slow.js`, `slow_count.py`)

Written on 24 December 2026 before any result. Another kind of trade, found by a fresh agent in the records and in what others measured. Seen before: only how many trades there are.

- **"trend"**: a coin's daily close over its 20 closes before, until a close under the middle of the last 20. At 08:00 buy, stop one average day below, 2R. Buys alone. Source:
  [Catching Crypto Trends](https://concretumgroup.com/wp-content/uploads/2026/02/Catching-Crypto-Trends.pdf), Bitcoin 2015 to 2025, Sharpe 1.60 at 20 days. [A rerun](https://dev.to/oluomotoso/we-re-ran-21-published-crypto-trading-results-slow-trend-cut-drawdown-not-return-3h69)
  found less after 2022. Who loses: those who sell strength early. Nearest here: TREND20, +0.097R, no better than its side alone, its stop was much nearer.
- **"weekend"**: Monday 08:00, a stop order past the high (low) of Saturday and Sunday with the same state, stop at the range's middle, 2R. Source: [Concretum](https://concretumgroup.com/seasonality-in-bitcoin-intraday-trend-trading/),
  Bitcoin 2018 to 2025. Who loses: those who faded a thin weekend's move.
- **The bar for each**, both Study halves once: 100 trades or more, +0.10R or more, better than random entries of the same year, side and distances by t 2.0 by whole weeks, above 0R in
  both halves and since 2022. **Killed by** any miss. No versions. A pass goes to the gate for the Check weeks.
- **What it can see** (`--power`): a true +0.20R would read t 1.1 to 3.2 on the trend's 573 trades. The weekend has fewer, so a miss there can also mean too few trades, and is then told so.

**Counted once, 24 December, 05:46. Both miss the bar and are closed. The Check weeks stay untouched.**

| | Trades | R a trade | Better than random by | First half, second half | Since 2022 |
|---|---|---|---|---|---|
| Trend | 573 | +0.092R | -0.049R (t -0.6) | +0.102R, +0.085R | -0.144R on 245 |
| Weekend | 228 | +0.117R | +0.024R (t 0.2) | +0.163R, +0.064R | -0.193R on 128 |

- What they made is what random entries on the same side of the same years made: the market's rise, not the rule. Since 2022 both lost.
- How sure: from the spread seen, a true +0.20R over random would have read about t 2.4 on the trend and t 1.7 on the weekend. So the trend is a clear no. The weekend is a no by its bar, on too few trades to rule out a small edge.
- Single coins (Bitcoin +0.278R and +0.400R) are seven looks each, and random buys of Bitcoin made +0.269R beside the trend. No version is made from them.
- An edge planted into the past trades: done at 07:46, the last part of this page.

## Can the count find an edge at all? (`cockpit/lab/plant_count.py`, 24 December, 07:46)

An edge of known size was planted into the 1,133 past trades of his way (losers taken out by a coin until the rest was that much better than random), then the days were drawn again 400 times.

| Planted | Trades | Middle t | Passes t 2.5 | Passes t 2.0 |
|---|---|---|---|---|
| 0 | 1,048 | 0.0 | 0 of 100 | 2 of 100 |
| +0.10R | 926 | 1.6 | 20 of 100 | 40 of 100 |
| +0.15R | 901 | 2.4 | 48 of 100 | 68 of 100 |
| +0.20R | 859 | 3.1 | 79 of 100 | 90 of 100 |
| +0.30R | 806 | 4.5 | 98 of 100 | 99 of 100 |

- **What it says:** with about 900 trades the bar of t 2.5 finds an edge of +0.20R four times in five, one of +0.10R once in five. So "missed the bar" on that many trades rules out a big edge, not a small one.
- **His way itself:** 0.081R worse than random (t -1.6). One of +0.10R would have to lie about 3.5 spreads higher, so that is a clear no.
- **No old number is reopened by this.** A bar is not moved after a result. From now on each bar is written with what it can see: the planted edge first, then the count.
- **What it does not say:** the edge was planted in the results, not in the candles. That the script reads the candles right is checked by the readers and by its own tests.
