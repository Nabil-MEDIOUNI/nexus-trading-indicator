# The deep research

Started 2026-10-25 night, branch `deep-research`. The rules: `00_rules.md`, "The deep research", written before the runs. One
question at a time, seven stages, each stage's answer written here before the next starts. Every number is one trade per
coin at a time where it says so, in R. The hold out is every fourth week of the four years 2022-04-25 to 2026-04-25 (52 weeks
of 209), never read while learning, read once per round at the end. The forward record from 2026-10-25 is the last judge.

## Stage 1. Where the trades are (2026-10-25, 20:30 Berlin)

The map: `08_deep/map.md` (every level and window, the full tables), built by `08_deep/map_sessions.js` (the 39 session, day
and overnight pairs from the engine's own rows), `08_deep/level_takes.js` (the indicator levels from the master dataset, the
minute from the 1m candles) and `08_deep/map_report.py`. Takes are counted on the learning set and the hold out apart, every
outcome is read on the learning set only (157 weeks).

**The 65,700 question.** The trader's reference is 65,700 killzone windows in four years. The data holds far more takes than
that, and far fewer trades at the bar.

| What | Takes in four years | A year |
|---|---|---|
| The session, day and overnight references (39 pairs) | 164,076 | 41,019 |
| The indicator levels inside the seven windows | 1,168,395 | 292,099 |
| The indicator levels in the two hours between Asia and London (no window trades them) | 93,597 | 23,399 |

Seven pairs carry 85,000 of the 164,076 session takes: each window against the session before it and against the overnight
range (after London on London's high and low 17,597, London on the overnight range 17,299, after New York PM on New York
PM's 17,102, New York midday on New York AM's 16,917, Asia on the overnight range 16,113, New York PM on the overnight range
14,800, New York AM on the overnight range 14,198). The 32 other pairs share 36,000, the references of two days ago under
500 each. Of the indicator levels, the 5m FVG (451,004) and the 5m order block (268,182) are 62 percent of the takes. Then
the previous 4H (85,109), the 15m S/R channel (71,124), the 1H FVG (46,863), the 5m equal highs and lows (37,812), the 1H
order block (25,397), today's session levels (24,954 London, 22,496 New York AM, 17,169 New York PM, 14,590 Asia), the 1H S/R
channel (19,045), the 15m Liquidity Swings (16,322), the 15m equal highs and lows (15,796), the previous day (15,162), the 4H
FVG (13,190), the 4H order block (6,626), the 1H Liquidity Swings (5,805), the 4H S/R channel (4,879), the 1H equal highs and
lows (4,578) and the previous week (2,292). A coin sees 53 level takes a day.

**Which levels and windows carry the turns.** Nearly all of them, and that is the finding: the turn is not the scarce thing.

- A 5m close back inside the window follows 77 to 86 percent of the session takes and 74 to 84 percent of the level takes in
  every window. The 5m internal event against the take follows 36 to 92 percent (it depends on the window's length: 39 to
  58 in the 90 minutes of New York AM, 91 after London). The 15m event follows 7 to 66 percent.
- The turn comes fast: the 5m close back 8 minutes after the take on the median (4 to 17), the 1m close back 4 minutes, the
  15m close back 15 minutes, the 5m event 39 minutes. The sweep's depth at the 5m turn is 0.14 of a 1H ATR on the median
  (0.05 to 0.34). The risk with the stop past the sweep is 0.32 percent of the price on the median at the 5m close back
  (0.16 to 0.62) and 0.22 at the 1m close back.
- After the take, price comes back through the level by the window's end by 1.9R of that stop on the median (0.9 to 4.1),
  0.47 of a 1H ATR (0.20 to 0.94). After the turn, the best excursion before the stop is hit is 1.1R on the median (0.2 to
  2.3): half the turns never reach 1R before the stop, 43 percent reach 1.5R. That one number is the whole record.
- The windows and the references are alike: by window the 5m close back reversal wins 40.7 (New York AM) to 42.1 percent
  (Asia) at 1.5R, by level kind 36.8 (the previous week, 1,050 trades) to 44.1 (New York PM's own high and low after New
  York PM, 7,968). On the session pairs the same trade wins 36 to 46 percent, the seven big pairs 40 to 42.
- The window's own label says the same: the window closes back inside the reference's range (a reversal by the close) after
  30 to 50 percent of the takes. On the seven big pairs that is 6 to 9 points above a random range at matched distances
  (after London 30.4 against 24.3, Asia on the overnight range 36.9 against 28.6, New York PM on it 40.5 against 31.5). On the
  older references (yesterday's sessions, two days ago) the random range reverses as often or more often than the real one.
- The opposite side of a range is reached by the window's end after 1 to 22 percent of the takes (after London 22, London on
  the overnight range 20, Asia on yesterday's range 1) and by the day's end after 3 to 66 percent. The next untouched level
  in the trade's direction is reached before the stop in 32 to 35 percent of the session turns (the engine's ladder) and in
  26 percent of the level turns (the master dataset's nearest level), when it stood at least 1.5R away.

**The trades, before any condition** (the learning set, the 5m close back, the stop past the sweep, the entry inside the
window's tradable minutes, the stop within 3 percent, one trade per take):

| Exit | Trades | Won | R a trade |
|---|---|---|---|
| 1R | 574,108 | 49.4 | -0.01 |
| 1.5R | 574,108 | 41.7 | +0.04 |
| 2R | 574,108 | 36.1 | +0.08 |
| The next level, 1.5R or more away | 269,019 | 25.7 | +0.59 |

The triggers on the same takes at 1.5R: the 5m close back 41.7 percent (574,108), the 5m event 40.8 (544,027), the 15m close
back 41.1 (541,191), the 15m event 40.2 (267,815), the 1m close back 43.4 (591,088). The break with the take wins 41.4 at
1.5R. The 1m close back wins a little more because its stop is nearer and its entry earlier: its risk is two thirds of the
5m turn's.

The pairs with the best raw rate at 1.5R on 500 trades or more: the 4H FVG in London 47.0 percent on 853 (+0.18R a trade),
the 1H order block in New York PM 45.0 on 1,327, the 4H order block after London 44.7 on 675, the 15m Liquidity Swings in
New York PM 44.1 on 786, New York PM's own high and low after New York PM 44.1 on 7,959, the previous day in Asia 44.0 on
2,866, the previous 4H after New York PM and in Asia 44.0 on 7,070 and 7,337. The worst: the previous day after London 37.1
on 1,145, the 1H S/R channel in London 37.4 on 1,008, the previous day in New York midday 37.9. The breaks: the 1H S/R
channel in New York AM 46.5 on 822, the previous day in London 46.1 on 940, the 15m Liquidity Swings in London 45.4 on
1,167.

**In one page.** The trades are everywhere and the turns are everywhere: eight of ten takes turn within ten minutes, on every
level and in every window. The levels that carry the takes are the 5m zones, the sessions' own highs and lows and the
overnight range. The levels that turn best are the 4H and 1H zones, the previous 4H and New York PM's own level after New
York PM, at 44 to 47 percent at 1.5R, five points over the pool. Nothing turns at 60. The question for the next stages is not
where to find takes (the data holds twenty times the trader's 65,700) but what selects the four turns in ten that run 1.5R
before the stop, since the median turn runs 1.1R and then comes back. The eight families' 60 percent came from that
selection on seven of these pairs. Stage 2 reads what the families' winners have that their losers do not.

## Stage 2. Why the families win and why they lose (2026-10-25, 20:45 Berlin)

The report: `08_deep/winners_losers.md` (every feature with its gap), built by `08_deep/winners_losers.py` from the 11,306
trades of `04_setups/found.json` (7,552 distinct trades once a trade two setups of one family share is counted once: 4,287
won, 56.8 percent, +0.42R a trade), their base rows, the 5m replay and a 1m reading of every stop (`08_deep/stop_1m.js`).

**How the losers lose.** The stop was wicked and not closed through on the 5m candle in 23.7 percent of the 3,265 losers,
but on the 1m candle in only 6.7 percent: the sweep of the stop is a 5m picture, the minute that hit the stop closed past it
13 times in 14. Price was back at the entry within 6 candles after the stop in 13.6 percent (within 30 minutes on the 1m in
8.8), and went on past the stop by 0.53R on the median within the hour (0.23 to 1.10). The turn was never a turn (the next
candle closed back, no excursion past 0.3R) in 34.4 percent. The losers' best excursion before the stop was 0.42R on the
median (0.10 to 0.98): 45 percent reached 0.5R, 24 percent reached 1R. 1R would have paid in 23.3 percent of the losers, the
next level in 4.7. The target came within 48 candles after the stop in 20.8 percent. The stop came 150 minutes after the
entry on the median (65 to 369).

**How the winners win.** Their worst excursion before the target was 0.30R on the median (0.60 to 0.09 on the 1m candles), 32
percent went under 0.5R against them first. The target came 190 minutes after the entry on the median (75 to 470). 2R would
have paid in 78.6 percent of the winners, the next level in 74.9.

**The exits on the same trades.** 1R wins 61.7 percent for +0.24R a trade, 1.5R (the families' own) 56.8 for +0.42R, 2R 46.7
for +0.41R, the next level (7,452 trades where it stood at least 1.5R away) 44.5 for +0.48R. The 1.5R target is the
families' best exit by R per trade together with the level, and the only one at the trader's bar for the win rate.

**The five biggest differences between winners and losers**, as the gap in win rate between the best and the worst quarter of
a feature (about 1,900 trades a quarter, a 4 point gap is three standard errors, 98 features read):

1. **The year.** 58.0, 58.2, 61.1 and 51.3 percent in the four years of the record, the oldest first: a gap of 9.9 points,
   and the last year is the weak one. No condition can use this. It says the families' 60 percent was never steady, as the
   forward exam of 2026-10-25 said (52.7 on the last 12 months).
2. **The 4H EMA.** With the EMA between its lines (neither with nor against the trade) the trades win 60.4 percent on 2,168,
   with the EMA against the trade 54.8 on 1,929, with it 55.6 on 3,455. A gap of 5.6 points. No setup uses it.
3. **The speed of the turn.** A turn that closed more than 95 minutes after the take wins 58.3 percent on 1,901, a turn
   within 30 minutes 54.3 on 1,617 (gap 4.0). The same from two flags: a take candle that closed straight back inside wins
   54.7 against 57.9 when it did not (2,711 against 4,841), a turn confirmed within three candles 54.6 against 57.0. The
   fast rejection is the weaker turn. No setup uses the time from the take to the turn.
4. **The position in the swing leg.** At the leg's start (the lowest quarter) 58.9 percent, deep in the leg (the highest
   quarter) 55.6 (gap 4.4). This is the condition the setups use most: 24 of 98 already ask for it.
5. **Volatility and room.** With the 4H ATR above 2.45 percent the trades win 58.4, under 1.38 percent 54.5 (gap 3.9). A 4H
   FVG more than 18.7 percent ahead 58.8 against 55.0 within 3.6 (gap 3.8). A sweep that took equal highs or lows 60.2 on 836
   against 56.3 (gap 3.8). One setup asks for the 4H ATR, none for the other two.

Behind those: the levels in the path to 1.5R (more levels in the path wins more, 58.0 against 54.8, which four setups ask
for), the 1H change of character within one candle (58.4 against 54.9 after 14 or more, five setups ask for it), the nearest
level behind within 0.3R (57.5 against 54.4 beyond 1.37R, three setups). Of 98 features 17 have a gap of 3 points or more
and 5 a gap of 4 or more, about what chance gives among 98 features with a few true effects. What makes no difference at all:
the Daily and 4H swing structure (0.1 to 0.6 points), the 1H swing (1.0), the confirmation being a change of character
(0.6), the take's volume, the turn's volume and the leg's volume (0.6 to 0.9), the sweep being shallow (0.7), the turn inside
a zone (0.2), the trap turn (0.6).

**What the setups use and what they do not.** The 98 setups' conditions lean on the position in the swing leg (24), the
weekday (21), the 1H swing with the trade (19), the Daily and 4H swing with the trade (18), the position in today's range
(10). The structure conditions (37 uses) separate nothing on these trades: the trades with the 1H swing win 56.4, without it
57.4. **The gap**: the 4H EMA between its lines, the time from the take to the turn (and the take candle not closing straight
back), the 4H volatility, the room to the next 4H FVG and the equal highs or lows taken by the sweep. Those are the causes
stage 5 writes its changes from, each with three fixed values, before any test.

## Stage 3. The remaining trades (2026-10-25, 21:50 Berlin, the session pairs first)

The judge of `03_judge/grow.py` with up to four conditions (`08_deep/search.py`, the rules in `00_rules.md` stage 3), on the
learning set only, every trigger and every exit, the same search on shuffled outcomes beside it. The full tables:
`08_deep/search.md`. A rule is kept when it has 120 trades at 60 percent at its first target, each year of the learning set at
60 with 15 trades, each coin group at 55, one trade per coin at a time. The exits whose first target is under 1.5R (1R and
half at 1R) are judged by R per trade and passes per year, their win rate written for what it is.

**The session, day and overnight pairs** (base L, `autopsy-s1`): 24 pairs of a window, a reference and a kind with 500 takes
or more in the learning set and no family on them, 792 searches, 150.9 million rules tried against 157.9 million on shuffled
outcomes, 4,102 seconds.

| Exit | Searches | Rules kept at the bar | Kept on shuffled outcomes |
|---|---|---|---|
| 1.5R | 216 | 390 | 196 |
| 2R | 216 | 26 | 1 |
| The next level | 216 | 21 | 2 |
| 1R | 72 | 1,414 | 1,158 |
| Half at 1R, the rest at 2R | 72 | 20 | 1 |

At a first target of 1.5R or more the real search keeps 437 rules and the shuffled search 199: about one kept rule in two is
what chance gives at this depth. At 1R the two are the same (1,414 against 1,158): a 60 percent rule at 1R is noise. By
trigger (1.5R or more): the 5m turn 193 against 96, the 15m turn 151 against 65, the 15m turn with the 5m turn before it 93
against 38. By stop: past the sweep 280 against 106, past the 15m swing 141 against 71, past the zone 16 against 22. By kind:
the break 289 against 131, the reversal 148 against 68. The ratio to the shuffle is two to one everywhere: no trigger, stop
or kind stands out.

The pairs where the real search keeps far more than the shuffle, the surplus the hold out will test: after London on
London's high and low, the break, 38 against 6. After New York PM on New York PM's, the break, 33 against 3. New York AM on
the overnight range, the reversal, 21 against 3. New York PM on New York AM's, the break, 10 against 1. New York AM on
London's, the break, 7 against 1. The overnight pairs keep the most rules and about half of them on the shuffle too: London
on the overnight range 64 against 29 (break) and 57 against 20 (reversal), Asia on it 49 against 23 and 40 against 14. The
pairs where the shuffle keeps as many or more: New York midday on New York AM's break 37 against 29, after London on Asia's
12 against 10 and 2 against 7, Asia on yesterday's New York PM reversal 8 against 8, after New York PM on New York AM's
break 2 against 9. Nothing on either side: New York midday on London's, after London on yesterday's range.

The kept rules at 1.5R or more: 130 trades at 63.8 percent and +0.61R a trade on the median, 3 to 6 accounts passed in the
three years of the learning set each, none failed in most. The biggest: London on the overnight range, the reversal at the
15m turn with the stop past the sweep, 231 trades at 62.8 percent (+0.57R, 9 passed, 0 failed), when the entry sits above
0.718 of yesterday's range toward the trade, a 5m FVG stands more than 3.46 percent ahead and the reference range is tight
(the shuffled search kept 1 rule on the same pair and exit). At 2R: 26 rules, the best Asia on the overnight range, the break
at the 5m turn on Mondays with the 5m change of character more than 9 candles old and the entry at the leg's start, 135
trades at 65.2 percent for +0.96R. At the next level: 21 rules, the best London on the overnight range, the reversal at the
15m turn on Fridays with the 1H RSI on the trade's side and a 4H FVG within 20.7 percent behind, 144 trades at 69.4 percent
for +1.02R. The half exit keeps 20 rules, each the twin of a 2R rule. Where nothing passed (412 of 792 searches) the best
rule the beam found had 120 trades at 58 percent on the median (52 to 62).

**What the shape says.** The raw pools win 37 to 44 percent at 1.5R. Four conditions find 120 to 230 trade subsets at 60 to
69 percent on every pair, and on shuffled outcomes they find half as many. The 2026-10-25 search found the same surplus on
the four years (187 against 29) and it did not carry into the six months after. Every kept rule here goes to round 1's hold
out read, unchanged, with the level and retracement rules. Nothing is chosen on the learning set.

**A leak found and closed before the hold out was read (22:00).** The first run of the indicator levels kept 5,403 rules
against 85 on shuffled outcomes, a ratio no honest search gives. 3,040 of them used "the 5m turn before the 15m turn", which
in the level base says whether a 15m event followed the 5m event inside the window: future to every trigger run there (in the
session base the same column exists only for the 15m trigger, where the 5m turn before it is in the past). And 1,451 of the
1,721 rules on the 1m trigger used features measured at the 5m close back (the sweep's depth, the risk, the levels in the
path), which the 1m entry cannot know since it comes first. The column was blanked for the level base and the 1m trigger
reads a feature matrix without the later ones (`search.py`, `round.py` read the base the same way). The 42 level searches
were run again from scratch. The leaky results are kept aside in `research/deep/search_leaky/` and count for nothing.

**The indicator levels** (base T, `level_takes.js`, after the leak was closed): 119 pairs of a level kind and a window with
500 takes or more in the learning set (none has a family), 5,360 searches over the four triggers (the 5m close back, the 5m
event, the 15m close back, the 1m close back) and five exits, 491.6 million rules tried against 491.6 million on shuffled
outcomes.

| Exit | Rules kept at the bar | Kept on shuffled outcomes |
|---|---|---|
| 1.5R | 1,037 | 0 |
| 2R | 207 | 0 |
| The next level | 9 | 0 |
| 1R and half at 1R | 2,196 | 82 |

By level kind at 1.5R or more: the previous 4H 175, the 1H FVG 140, the 5m order block 114, the 15m S/R channel 101, the 5m
FVG 95, the 5m equal highs and lows 93, the 1H order block 84, the 15m Liquidity Swings 74, the 4H FVG 63, the previous day
54, New York AM's own level 51, the 1H S/R channel 45, the 15m equal highs and lows 44, Asia's and London's own level 40
each, New York PM's 34, and 0 to 3 on the 1H Liquidity Swings, the 1H equal highs and lows, the 4H S/R channel, the 4H order
block and the previous week. By trigger: the 1m close back 526, the 5m close back 270, the 5m event 240, the 15m close back
217. Reversals 649, breaks 604. By window: after New York PM 265, Asia 249, London 206, after London 174, New York midday
145, New York PM 115, New York AM 99. The median kept rule: 131 trades at 63.6 percent, +0.60R a trade, 6 accounts passed in
the three years (3 to 23).

The biggest: the 5m order block in Asia, the reversal at the 5m event with the stop past the sweep, 737 trades at 61.5
percent (+0.54R, 23 accounts passed and 1 failed in three years) when the take came in the window's first 60 minutes, the 5m
close back more than 80 minutes after the window opened and more than two levels stood in the path to 1.5R. The five biggest
rules share that shape, an early take and a late turn: New York PM's own level after New York PM (508 trades at 61.8), the
5m order block after New York PM (494 at 61.5), the 5m FVG in New York PM (484 at 65.7), the previous 4H in Asia (399 at
63.7). It is the third difference of stage 2 read on new levels: the slow turn wins more than the fast rejection.

**What the shuffle does and does not say here.** On the level base the shuffled search keeps nothing at 1.5R or more in any of
the 21 kinds, while the real one keeps 1,253. That ratio is not what the session pairs gave (437 against 199) and it should
not be read as 1,253 real edges. A coin takes 53 levels a day, dozens in one window, and their outcomes move together on the
same price path. The shuffle breaks that bond, so on shuffled outcomes no condition can collect a cluster of sessions, while
on the real ones a condition that names a weekday, a volatility or an hour can. The rules' robustness test (each day capped
at its first three trades, 100 trades at 57 percent, no day above 5 percent) is written for exactly this and gates what goes
into the system in round 1. The hold out, whose weeks the search never read, is the judge of the rest. Where nothing passed
the best rule the beam found had 120 trades at 60 percent on the median (55 to 64), on raw pools of 41 to 42 percent.

**Stage 3 in one page.** The data does hold more trades at the bar on the learning set: 437 session rules and 1,253 level
rules at a first target of 1.5R or more, two rules on the retracement, a median rule of 130 trades at 64 percent for +0.6R a
trade, in every window and on nearly every level. The shapes repeat the map: the overnight range and the sessions' own
levels, the 4H and 1H zones and the previous 4H carry the most rules, the 1m close back the most of any trigger, the 1.5R
exit far more than 2R or the next level, and a slow turn after an early take is the one pattern the biggest rules share.
Against it stand the shuffle's half on the session pairs and the clustering on the levels. None of it is a trade until the
hold out read of round 1, where every kept rule goes in unchanged.

## Stage 4. The retracement entry as its own trigger (2026-10-25, 21:20 Berlin)

The base: `08_deep/retrace.js`, 36,000 1H changes of character on the 15 coins in the four years (the master dataset's own
rule), each with its leg from the origin to the breaking candle's far end, the 1H FVG the leg left and the leg's order block,
and seven limit orders placed at the breaking candle's close: the leg's 0.5, the FVG's near edge, the order block's near
edge, the 0.5 inside the FVG, the 0.5 inside the order block, the overlap of the FVG and the order block, and the 0.5 inside
that overlap. Filled or cancelled on the 1m candles (cancelled when the 1.5R target came first, a 1m close went past the
stop, the 1H turned against the trade, or 48 hours passed), the stop past the leg's origin, the targets 1R, 1.5R, 2R and the
next level. Clear by the trader's definition: the leg left an FVG and no 1H wick came back into the order block before the
signal. On the learning set (the four years without the hold out weeks):

| Order | Orders | Filled | Won at 1R | At 1.5R | R a trade at 1.5R | At 2R |
|---|---|---|---|---|---|---|
| The leg's 0.5, every signal | 25,052 | 11,500 (46 percent) | 44.0 | 36.6 | -0.08 | 31.0 |
| The leg's 0.5, clear signals only | 1,036 | 407 (39) | 42.5 | 34.9 | -0.13 | 30.7 |
| The FVG's edge | 3,864 | 1,532 (40) | 47.0 | 38.5 | -0.04 | 32.7 |
| The order block's edge | 6,641 | 3,100 (47) | 45.9 | 37.5 | -0.06 | 31.4 |
| The 0.5 inside the FVG | 1,538 | 579 (38) | 46.1 | 38.3 | -0.04 | 33.5 |
| The 0.5 inside the FVG, clear | 363 | 133 (37) | 48.1 | 42.9 | +0.07 | 36.1 |
| The 0.5 inside the order block | 3,493 | 1,516 (43) | 43.9 | 36.7 | -0.08 | 31.4 |
| The FVG and the order block together | 1,079 | 211 (20) | 43.1 | 34.1 | -0.15 | 28.9 |
| All three together, clear | 49 | 18 (37) | 61.1 | 44.4 | +0.11 | 33.3 |

What the base says before any condition:

- Only 1,036 of 25,052 signals are clear by the trader's definition (an FVG in the leg and no wick back into the order
  block): 4 percent. The clear ones do not win more than the rest at the 0.5 (34.9 against 36.6).
- Half the orders never fill: price runs to the 1.5R target without the retracement in 52 percent of the orders at the 0.5,
  and the 1H turns against the trade before the fill in 4 percent. A filled order came 66 minutes after the signal on the
  median (29 to 135), its stop 1.0 percent of the price away (0.63 to 1.54), the leg 2.0 1H ATRs long.
- Filled, the retracement wins less than the sweep turns of stage 1 (41 to 43 percent at 1.5R): 35 to 38 percent at 1.5R
  on every order kind with 500 fills or more, 44 to 47 at 1R, and loses R on every one of them at every target. The best
  excursion after the fill is 0.77R on the median (0.20 to 2.03). By window the fills at the 0.5 win 34 (New York AM, after
  New York PM) to 39 percent (New York PM). With the Daily and 4H swing with the trade 36.0, against or mixed 36.9.
- The only entries above 42 percent are the 0.5 inside the FVG when the signal is clear (42.9 on 133 fills) and the three
  zones together when clear (44.4 on 18): the trader's "one is good, two better, all three best" reads as a few points on a
  few trades, not as a setup.

**The judge** (`08_deep/search.py R`, up to four conditions, every window, the fill's window as a segment, 23.1 million rules
tried against 23.3 million on shuffled outcomes): at 1.5R, 2 rules kept on the learning set and 0 on shuffled outcomes. Both
are the leg's 0.5 in every window: 153 trades at 61.4 percent (+0.54R a trade, 4 accounts passed and 0 failed in three
years) with the previous week's level more than 27.7 percent behind, the position in the swing leg at most 0.162, the 4H
internal structure with the trade and the 15m RSI more than 7.8 on the trade's side, and 124 trades at 64.5 percent
(+0.61R) with the previous week's level more than 18 percent behind, the confirmation within 108 minutes of the window's
start, the previous day's level behind not taken and the 4H relative volume at most 1.51. At 2R, the next level and the half
exit: 0 kept, 0 shuffled. At 1R: 56 kept against 0 shuffled, at 61 to 72 percent for +0.21 to +0.44R a trade on 120 to 218
trades, 1 to 4 accounts passed each in three years, most of them the 0.5 and the order block in every window or in after
London, New York midday and New York PM. The 1R exit is under the trader's first target and is judged by R per trade and
passes per year only.

**In short.** As an entry of its own the retracement does not hold: 36 percent at 1.5R on 11,500 fills, the clear signals no
better, and the trader's three zones together are too rare to judge (49 clear orders in three years of weeks). The structure
that the search finds (two rules at 1.5R, 56 at 1R, none of them on shuffled outcomes) goes into round 1's hold out read
with the other searches, unchanged. The hold out and the forward record decide, not the learning set.

## Stage 5 and 6, round 1: the hold out read once (2026-10-25, 23:20 Berlin)

The rules: `00_rules.md`, "Stage 5, round 1: the changes" (the ten changes and their values, written before the test) and
"The guards" (the hold out read once per round at the end). The reports: `08_deep/changes.md` (the ten changes),
`08_deep/round1.md` (every kept rule on the hold out, the system before and after), built by `changes.py` and `round.py`.

**The ten changes from stage 2, each alone on the families' trades of the learning set** (4,496 trades at 58.0 percent,
+0.45R a trade, 62 accounts passed and 1 failed in three years of weeks): none holds. The 4H EMA between its lines lifts the
win rate 3.9 points to 61.9 but keeps 30 percent of the trades (1,334), the shuffled outcomes show 2.0 of the 3.9, and the
passes fall from 62 to 32. Room ahead (no 4H FVG within 18.7 percent) lifts 2.6 points on 32 percent of the trades. The
slow turn (no entry within 45 minutes of the take) lifts 0.4. The 4H ATR, the fresh 1H turn, the level at the back, the
leg's start, the equal highs or lows taken: 0.1 to 1.9 points, each on fewer trades, each with fewer passes. The exit (the
next level instead of 1.5R when it stands 1.5, 2 or 3R away) loses 1.0 to 1.9 points of win rate and adds 3 to 5 fails. A
filter that keeps the win rate and cuts the trades cuts the passes: on these families nothing lifts passes per year.

**The new rules on the hold out, unchanged.** 4,958 rules were kept at the bar on the learning set by the three searches.
1,384 of them have a first target of 1.5R or more and pass the robustness test of the rules (each day capped at its first
three trades, 100 at 57 percent, no day above 5 percent): 1,057 on the indicator levels, 325 on the session pairs, 2 on the
retracement. Read once on the 52 hold out weeks:

| Group | Rules | Hold out trades | Won | Rules at 60 percent on 10 trades | Expected by chance at the pool's rate |
|---|---|---|---|---|---|
| In the system (1.5R or more, robust) | 1,384 | 64,552 | 44.1 | 45 | 29 |
| At the bar, not robust | 308 | 12,671 | 40.3 | 5 | |
| First target 1R or half at 1R | 3,266 | 195,589 | 50.6 (+0.03R a trade) | 376 | |

The median rule had 63.5 percent on the learning set and has 43.5 on the hold out (37.3 to 50.0 across the rules). Twelve
hundred rules of 120 to 150 learning trades make 43.2 percent on the hold out, the 202 rules of 150 to 200 trades 44.9, the
29 rules of 200 to 300 trades 52.0, the 9 rules of 300 trades or more 57.4. By trigger the 5m event does best on the hold
out (48.7 percent over 220 rules, 21 of the 45 that hold), the 1m close back 44.5, the 5m and 15m close back 42 to 44, the
session triggers 40 to 42. Reversals 45.4, breaks 42.6. The retracement's two rules: 81 hold out trades at 39.5.

| Set | System | Taken | Won | Passed | Failed |
|---|---|---|---|---|---|
| The learning set (157 weeks) | The eight families | 1,384 | 58.7 | 62 | 1 |
| | The new rules alone | 2,505 | 58.5 | 125 | 1 |
| | The families with the new rules | 2,497 | 58.4 | 123 | 2 |
| The hold out (52 weeks) | The eight families | 489 | 57.7 | 20 | 0 |
| | The new rules alone | 648 | 40.9 | 7 | 6 |
| | The families with the new rules | 644 | 42.4 | 10 | 6 |

**What it says.** Round 1 adds nothing on the hold out, it takes away: the families alone pass 20 accounts and fail none on
the hold out weeks, the families with the 1,384 new rules pass 10 and fail 6. The new rules as a whole are the pool they
came from (44 percent), and the account takes their trades first because there are many more of them. The families' 20 and 0
is no exam of the families: their 98 setups were kept by a search that read these very weeks, so on the hold out they are
in sample, and their exam stays the forward record (they failed the six months after their four years). Of the 45 rules at 60
percent on the hold out against 29 expected by chance, the biggest are the 5m FVG in New York PM (the reversal at the 5m
event: 484 learning trades at 65.7, 155 hold out trades at 64.5 for +0.61R), the previous 4H in Asia (399 at 63.7, then 112
at 64.3), the 5m order block in New York midday (four near twins, 200 at 62 to 67, then 71 to 82 at 62 to 70), the previous
day in Asia (170 at 67.1, then 77 at 64.9), the 1H FVG in Asia (208 at 64.4, then 75 at 62.7), London's own level after
London (167 at 62.9, then 57 at 64.9). The biggest rule of all, the 5m order block in Asia at the 5m event, went from 737
trades at 61.5 to 252 at 59.5 (+0.49R). These 45 were picked by the hold out itself, so the hold out cannot judge them: they
are written as candidates (`08_deep/held_round1.json`) that only the forward record can judge, and nothing in the detector
runs them.

**Round 1 is written as adding nothing.** The next round goes back to stage 2 with the losers of the new system.

## Stage 6, round 2, and the stop (2026-10-25, 23:00 Berlin)

The rule of round 2 (`00_rules.md`, "Stage 6, round 2", written before the test): a new rule needs at least 200, 300 or 400
trades on the learning set, the largest value that leaves ten rules fixed before the read. On the learning set 400 leaves 6
rules, 300 leaves 9, 200 leaves 38 (231 trades at 62.8 percent on the median): the round's value is 200. The report:
`08_deep/round2.md`.

| Set | System | Taken | Won | Passed | Failed |
|---|---|---|---|---|---|
| The learning set (157 weeks) | The eight families | 1,384 | 58.7 | 62 | 1 |
| | The 38 rules alone | 2,273 | 60.1 | 114 | 4 |
| | The families with the 38 rules | 2,310 | 60.2 | 115 | 1 |
| The hold out (52 weeks) | The eight families | 489 | 57.7 | 20 | 0 |
| | The 38 rules alone | 695 | 50.5 | 20 | 4 |
| | The families with the 38 rules | 686 | 51.2 | 19 | 2 |

The 38 rules make 3,583 hold out trades at 54.2 percent together (the 1,384 of round 1 made 44.1), and 9 of them reach 60
percent on 10 trades or more against 5.5 expected by chance at that rate. The bigger the rule on the learning set, the less
it loses on the hold out, and the biggest still lose: the 5m order block in Asia at the 5m event, 737 learning trades at 61.5
percent, makes 252 hold out trades at 59.5 (+0.49R). What holds: the 5m FVG in New York PM at the 5m event (155 at 64.5), the
previous 4H in Asia (112 at 64.3), the 5m order block in London (79 at 63.3 and 69 at 62.3), in New York midday (77 at 62.3,
71 at 70.4) and after New York PM as a break at the 1m close back (71 at 62.0), the 5m FVG in Asia at 2R (84 at 61.9,
+0.86R), the 1H FVG in Asia (75 at 62.7). What falls: every session pair rule (London on the overnight range: 52 to 73 hold
out trades at 38 to 51 percent), every break at the 1m close back but one (30 to 57 percent), the 5m order block after London
(35 to 57). Round 2 adds nothing on the hold out: 19 passes and 2 fails against 20 and 0. **Two rounds in a row added
nothing. The loop stops here.**

**Why, with the numbers.** The four conditions the judge allows fit the learning set: 437 session rules, 1,253 level rules and 2
retracement rules at 60 percent or more on 157 weeks, and on the 52 weeks the search never read the same rules make 44
percent, the pool they came from (41 to 43). More trades per rule halve the fall (54 percent at 200 trades or more) and do
not close it. The ten changes from the families' own winners and losers lift nothing that the shuffle does not lift too, and
every filter that keeps the win rate cuts the passes. The families' 20 and 0 on the hold out is in sample (their search read
those weeks) and their only exam, the six months after their four years, gave 44 percent and 3 passes against 1 fail. The
retracement entry as a trigger wins 36 percent before conditions. The map says why: eight of ten takes turn within ten
minutes on every level in every window, and the median turn runs 1.1R before the stop, so 1.5R wins four times in ten
whatever the level, and a condition set that lifts that to six in ten on the years it read does not carry to the weeks it did
not. The year itself is the strongest difference stage 2 found (51 percent in the last of the four), and no condition reads
the year.

**The aim, measured.** Every family and setup at 60 percent at 1.5R: not reached on any data the search did not read. The
families stand at 58.7 percent on their four years and 44 on their six exam months. The best new rules stand at 54 percent on
the hold out, 6 points under the bar, the rest at 44, 16 points under. The whole system at 60: 58.7 in sample, under 50 on
every honest read since the clean levels. As many trades as the data holds: the data holds 1.17 million level takes and
164,000 session takes in four years, 20 times the trader's 65,700, and at 41 to 43 percent raw none of them is a trade at the
bar without a selection that the next weeks do not confirm. Passes per year: the eight families pass 20 accounts in the 52
hold out weeks in sample, the honest number is the forward record's, which starts at zero on 2026-10-25. No luck: the
hold out and the shuffle did their work, and that is why the answer is what it is.

**The next honest step.** Three things, in this order. First, the forward record: the eight families run paused until the
trader presses Start, and nothing here changes them. Second, the 45 rules that held on the hold out in round 1 and the 9 of
round 2 (`08_deep/held_round1.json`, `round2.json`) are candidates the hold out cannot judge because it picked them: the
one pattern they share, a reversal at the 5m event on a 5m zone, the previous 4H or a 1H FVG in Asia, London and New York
midday, with the turn coming late after an early take, is the one shape that repeated from stage 2 through round 2. If the
trader wants them judged, the detector needs a level take engine for the indicator levels (the detector knows the session
pairs only), and they would run in the forward test beside the families, never on the account, until 60 percent on 30
forward trades. Third, the judge itself: a minimum of 200 trades a rule and the robustness test are what cut the fall from 16
points to 6, and any next search should start from there, with one trigger (the 5m event) and one exit (1.5R), on a hold out
cut before it runs.

## Stage 7. The system as it stands (2026-10-25, 23:10 Berlin)

Nothing held on the hold out at the system's level, so the detector's setups are the eight families as they were on
2026-10-25 (`04_setups/setups.json`, 98 setups), paused, and nothing stale was added: the deep research is on the Research
page (a shelf of its own with this file, the map, the winners and the losers, the search, the changes and the two rounds),
and the detector, the Backtest page, the families' pages and the forward record are untouched. The suites: unit 403 of 405
(2 skipped), server 437, browser 262 of 263 (1 skipped) on Chrome one file at a time, lint and build clean. The detector
against the backtest and the stress run were not run again because nothing they read changed since 2026-10-25 (734 of 734
on 45 days, 48 of 48 on five days). `docs/system.md`, `00_rules.md`, `CHANGELOG.md` and `README.md` say the state as it
stands.

## Where it stands

The seven stages are written. The loop stopped after two rounds that added nothing on the hold out. The eight families run paused as they were, the forward record from 2026-10-25 is the last judge, and the hold out survivors are candidates in `08_deep/held_round1.json` and `round2.json` that only the forward record can judge.
