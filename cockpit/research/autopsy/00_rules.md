# The rules of the research

Written before the runs they govern and never changed during them. A change is a new dated section with its reason. R is R.
Nothing here speaks of costs.

## The trader's criteria, in their order

1. At least 60 percent of the trades won at the first target, which is 1.5R or more. Below 60 percent a setup is not accepted,
   whatever its R.
2. A high number of trades, measured against the 65,700 killzone windows of the last 4 years (3 killzones, 15 coins, 365 days,
   4 years). The trader's aim is at least half of that.
3. The last 4 years only.
4. Each of the 4 years on its own at 60 percent.
5. Mixed conditions from the whole system, both sides, every window, inside and outside the killzones: the killzone behaviour,
   the structure on every timeframe, the EMA, the RSI, volume, FVG, order blocks, S/R channels, Liquidity Swings and the levels.
6. Beats random by 10 points of win rate.
7. Tradable by the trading rules (`docs/trading-rules.md`): the stop on a real level, the first target 1.5R or more, one trade
   per coin at a time, no fill in a window's first 30 or last 10 minutes, a stop beyond 3 percent is no trade, no time exit.
8. A plain chain the trader can see on the chart, named like the trader's own setups.
9. It replays the same in the app and is detected live by the same code.
10. No luck: every rule tried is counted, the same search runs on shuffled outcomes and its count is said beside the real one, a
    family whose result depends on a handful of days is dropped, and a family must hold on months the search never read.

## Levels (the trader, 2026-10-24 and 2026-10-25)

1. A level is used the moment price touches it. A wick that reaches it counts: a high by a 1m high at or above it, a low by a 1m
   low at or below it. Touched and swept are one state, dead, and a dead level never comes back.
2. Each level belongs to its own timeframe, touches are seen on 1m candles. A 1m wick that reaches a 4H or a daily level kills it.
3. An untouched level stays alive until it is touched. No level dies by age, by the end of a day or by the next session.
4. A supply or demand zone and an S/R channel are used on their first touch: a zone below price when a 1m low reaches its top,
   a zone above when a 1m high reaches its bottom.
5. A setup can never use a dead level. A setup's take happens inside the window it trades. A level touched before the window
   opened is dead for that window.
6. Whether an older untouched level (yesterday's New York PM high in today's New York PM) makes a good setup is a research
   question: the level's age is a condition the search may use, judged by the criteria.
7. Where these words do not settle a case, the reading closest to how a trader reads the chart, logged with its reason.

How the open cases are read: a level exists from the moment it is known (a session's high and low at the session's end, the
previous day's at 00:00 UTC, the previous 4H's at its close, the previous week's at Monday 00:00 UTC, an FVG or an order block
at the close that confirms it, an equal high or low at the close that confirms its second leg, a swing point at its confirmation,
a Liquidity Swings level at its pivot's confirmation, an S/R channel from the candle at which the pine first draws it). A level
read later must be alive at the read (a condition's distance, the count of levels in the path, the zone a stop goes past, the
level a target sits before). A state ("the previous day's high is taken") may be read, it is not a use. The 15m swing a stop goes
past is untouched from its confirmation to the take. The previous day is the previous UTC day. An exact touch is a touch. A
channel drawn around the close is untouched until price has left it. The ladder of targets reads 15m swings within 40 days and
equal levels within 30 days (5m, 15m) or 120 days (1H), the same from every caller.

One reader of a level's state: `engine/level-ledger.js`.

## The data and the windows

- The master dataset (every candle of 5m, 15m, 1H, 4H, Daily and Weekly from 2017 with what the engine knew at its close) and
  the window rows (every window of every day against its reference session: the take, the turn, the features, the trades), both
  rebuilt on the fixed engine on 2026-10-25, outside OneDrive in `%LOCALAPPDATA%/nexus-cockpit/research/`.
- The windows on the New York clock: Asia 20:00 to 24:00, London 02:00 to 05:00, New York AM 09:30 to 11:00, New York PM 13:30
  to 16:00, and between them after London 05:00 to 09:30, New York midday 11:00 to 13:30, after New York PM 16:00 to 20:00. The
  pairs: each window against the session before it, against yesterday's London, New York AM and New York PM, against yesterday's
  whole range, against the same session yesterday, and against two days ago. 35 pairs, no early take.
- The four years: 2022-04-25 to 2026-04-25. The final exam: 2026-04-25 to 2026-10-25, never read by a search. The exam months
  were read by the rebuild of 2026-10-25 and are used up as a hold out: the next hold out is the forward record on the fixed
  engine from 2026-10-25 on.

## The judge

A rule is a window pair, a kind (reversal or continuation), a confirmation (5m or 15m), an entry (the turn's close or the middle
of the turn), a stop (past the sweep, the zone or the 15m swing), a target (1.5R, 2R or the next level when it pays 1.5R) and at
most three conditions on the features.

- **A1** at least 120 trades in the four years, at least 60 percent won at the first target.
- **A2** each year at 60 percent with at least 15 trades.
- **A3** each coin group (A: BTC ETH SOL XRP DOGE LTC ADA ALGO, B: the rest) at 55 percent.
- **A4** 10 points of win rate over the random baseline (the same coin, window and side, a random candle, the same stop and
  target distances).
- **A5** plain words the trader can check on the chart.
- Counted one trade per coin at a time per setup. In the system one trade per take and one per coin at a time.
- The control: the same search on outcomes shuffled inside each window, side and year, its count beside the real one.
- The robustness test: the family's win rate without its 10 best days at 60 or more, its 5 busiest days under 10 percent of its
  trades. (Flagged on 2026-10-25 as stricter than A1 allows at 120 trades, to be rewritten before the next search.)
- The exam: at least 10 trades at 60 percent on the hold out.

## What the record says (2026-10-25)

- The level audit: 69 percent of the backtest trades before it broke the level rules. Everything built before stands on that
  and was archived. `research/audit/04_morning_report.md`.
- The search on clean levels, five readings of the trading rules, 1.2 billion rules tried: hundreds of rules at 60 percent on the
  four years, none holding 60 on the six exam months.
- The trader's trap turn (a 5m turn against the take before the entry): no effect on the raw takes (about 40 percent with it and
  without), 3 rules used it as a condition, none held.
- The eight families that run (`04_setups/setups.md`): kept by the search at 60 percent on the four years with 120 trades or
  more, the level taken inside the window. Recounted on the fixed engine over the last four years to today: 11,306 trades at
  58.7 percent, 48 of the 98 setups at 60 or more, the last 12 months at 52.7. They run from the moment
  the trader presses Start, Live offers their trades in the book's order, and the forward record is their exam.

## The scenario research on clean levels (2026-10-25, written before the runs)

The trader's words: "find the opportunity to do it for all killzones and compared to each other and within and beyond them
and all nexus features involved and all other indicators and total awareness of all timeframes. I would expect 60 percent at
least per each and my whole system still at least 60 percent, and way more trades. No luck trades. Transparency, consistency
and confidence in the detection."

The scenarios, each with its plain name, tested alone first:

1. **The overnight level.** The high and the low made since the previous session ended and before this window opened, as a
   level of its own, taken inside the window. Asia reads the range after New York PM (16:00 to 20:00 New York), London the
   range between Asia's end and its own open (00:00 to 02:00), New York AM the range after London (05:00 to 09:30), New York
   PM the midday range (11:00 to 13:30). Built as four new window pairs, `Asia|gap`, `London|gap`, `NYAM|gap`, `NYPM|gap`.
2. **The open inside yesterday.** Where the window opens inside yesterday's range (the previous day's high and low), and which
   side it takes first. Read from the window's open against the previous day's high and low, and the first side taken.
3. **The day's sequence.** What Asia, London and New York did before this window, as a sequence: the side each took first and
   whether it reversed or continued. Read from the rows of the same day, closed before the window opens.
4. **The retracement entry.** After a clear 1H change of character toward the trade, the turn at the leg's 0.5, inside an FVG
   or inside an order block. Read as: the 1H changed character within the last 12 candles and the 1H internal structure is with
   the trade, and the turn's extreme sits in an FVG, an order block, or between 0.4 and 0.6 of the swing leg.
5. **The trigger.** The 5m turn, the 15m turn, and the 5m turn confirmed by the 15m (both closed, the 5m first). Read from the
   confirmation's timeframe and whether the 5m turn came before the 15m turn of the same take.
6. **The depth of the sweep.** How far the wick went past the level, in 1H ATRs, at the order. Read from the sweep's extreme
   up to the order against the level, divided by the 1H ATR at the take.
7. **The regime.** The Daily swing structure: with the trade, against it, or none.

How each scenario is judged alone, on the four years 2022-04-25 to 2026-04-25 and on the six exam months 2026-04-25 to
2026-10-25 apart, one trade per coin at a time, both entries (the turn's close), the stop past the sweep:
- the count, the win rate and the R per trade at 1R, 1.5R and 2R;
- by window (every one of the seven), by year, by coin group;
- the random baseline on the same windows (the same coin, window and side, a random candle, the same stop and target);
- a scenario holds when it reaches 120 trades at 60 percent on the four years at a target of 1.5R or more, each year at 60,
  both coin groups at 55, 10 points over random, and 60 percent on the exam with 10 trades or more.
- Only a scenario that holds alone is combined, and only with one condition from another scenario. A combination is judged
  the same way.

The robustness test, rewritten to be consistent with the judge's minimum of 120 trades (the old one dropped 10 whole days and
could fail any family of 120 trades by itself): a family's trades are counted with each day capped at its first three trades,
the capped count must be at least 100 and the capped win rate at least 57 percent (the bar less one standard error at 120
trades), and no single day may hold more than 5 percent of the family's trades.

The whole system: beside the scenarios, the full search of the judge (every feature, up to three conditions) runs on the
rebuilt base with the new columns, the shuffled control beside it, and is judged on the exam. The account simulation
(`06_picks/accounts.py`): the system's trades one per coin at a time, 1R a trade, the day stopped after 1R lost from midnight
Berlin, an account closed at +10 percent or at the static floor of 6 percent under its start and the next one started, over
the four years: how many accounts passed and how many failed.

The eight families run from the moment the trader presses Start (the detector is paused until then), Live offers their
trades in the book's order, and the forward record from 2026-10-25 is their exam. Nothing new goes live under 60 percent on
the exam.

### What the scenario research found (2026-10-25, `07_scenarios/scenarios.md`)

- 148 variants of the seven scenarios, alone: none holds. The best sit between 42 and 50 percent at 1.5R on the four years
  (random about 40), at 1R the same takes win about 49. No combination was allowed, since nothing held alone.
- The overnight level is taken as often as a session's level and turns as often (42 percent). The 5m and the 15m trigger win
  the same (41), the 5m confirmed by the 15m no more (40). Deeper sweeps turn no more often. The Daily regime moves the
  rate by one point. The retracement read as a condition: 42 to 44 percent.
- The stop: on 49,011 takes with every stop known, the sweep stop wins 41.3 percent at 1.5R, the zone stop 40.1, the 15m
  swing stop 40.3. A wider stop does not win more often.
- The account simulation on the eight families' backtest trades: 80 accounts in four years, 76 passed, 3 failed, a pass in
  18 days on average, 1,827 trades taken at 57 percent (`07_scenarios/accounts.md`).
- The full search on the rebuilt base with the scenario columns as conditions (`07_scenarios/search.md`): 187 million rules
  tried, 187 kept at the bar on the four years, 29 on shuffled outcomes. On the exam 12 of 187 reach 60 percent with 10
  trades, about what chance gives (10 expected at the exam pool's 41 percent), and all 179 rules with 10 exam trades
  together make 3,896 exam trades at 39.6 percent. Nothing from it goes live. The 12 are written as candidates in
  `04_setups/candidates.json` with the chance reading beside them, not run.

## The loss autopsy loop (2026-10-25, written before the first round)

The trader's words: "see what you can do better to position the stop loss instead of saying that is all I can do, most of
the time it was just a sweep of liquidity that we did not consider, understand what went wrong before concluding a
setup or family, improve and iterate until it figures it out." The guards: nothing is tuned on a number, a lesson's threshold
is one of three values written here, the exam is read once per round at the end and written down, a failed lesson is never
reused, and the loop is judged by the exam and the forward record only.

**The base and the autopsy.** The scenario base (`autopsy-s1`) and its exam. Every take with a 1.5R trade (the entry at the
turn's close, the stop past the sweep) is replayed on the 5m candles of the master dataset (`03_judge/loss_autopsy.js`,
exact OHLC, no guessing): the best excursion in R before the exit, whether a loser's stop candle closed through the stop or
only wicked it, whether price came back to the entry within 3, 6 or 12 candles after the stop (a sweep of the stop, and how
far past the stop in R it went), whether the target was reached within 48 candles after the stop (the entry was early),
whether the candle after the entry closed back against it with no excursion past 0.3R (the turn was never a turn), and
whether 1R or the next level would have paid. The same replay plays the alternatives a lesson needs: the entry at the
second close beyond the turn, the stop past the sweep plus a quarter, a half and one 1H ATR.

**The lessons, in the trader's words, with their three values.** At most ten a round, the same list every round, a kept or a
failed one never tried again:

1. Wait for the second 5m close beyond the turn before entering (one form).
2. Put the stop past the sweep plus a quarter, a half or one 1H ATR.
3. No entry while a level stands within 1R, 1.5R or 2R ahead.
4. Take 1R instead of 1.5R (one form, judged on R per trade as well).
5. No entry when the sweep went deeper than 1, 1.5 or 2 1H ATRs past the level.
6. No entry later than 60, 90 or 120 minutes after the window opened.
7. No entry when the turn's 5m volume is under 0.8, 1.0 or 1.2 times its usual.
8. Enter only when the turn is a change of character (one form).
9. Enter only with the Daily swing structure (one form).
10. No entry when the reference range is wider than 1, 2 or 3 percent of the price.

**The test.** Each lesson alone on every take of the four years (reversals and breaks, 5m and 15m, each counted one per
coin at a time), then on the eight families' trades, then on the scenarios' variants: the count, the win rate, the R per trade
at 1R, 1.5R and 2R, by year and by window, the random baseline of the pool, and the shuffled control (the lesson applied to
outcomes shuffled inside each window, side and year, its lift counted). A lesson holds when it lifts the win rate at least 3
points in every one of the four years on 120 trades or more without losing more than a third of the trades. Only lessons
that hold alone are combined, two at a time, then three, judged the same way. Added after the first run of 2026-10-25
18:48, before the second: a lesson whose shuffled lift is more than half of its real lift does not hold, because the lift
then comes from the payoff it changes (a nearer target wins more often on any outcomes), not from what it selects. The first
run had kept lesson 4 (take 1R) on a lift of 9 points with a shuffled lift of 8.8, and the exam failed it anyway.

**The exam, the accounts, the rounds.** Once per round the kept lessons are applied to the exam months and the result is
written down here before the next round. A kept lesson under 60 percent with 10 trades on the exam is marked failed and
never reused. Every round runs `06_picks/accounts.py` on the trades after the kept lessons (the four years and the exam
apart). The next round starts from the losers that remain. Stop after five rounds, when a round keeps nothing, or when the
exam fails twice in a row. Every round goes into `07_scenarios/lessons.md`, held or not, the shuffled count beside every
real one. Nothing changes the detector by itself: a family with kept lessons that holds 60 percent on the exam is written as
a candidate in `04_setups/`, and the trader decides whether the detector runs it.

### What the loop found (2026-10-25, `07_scenarios/lessons.md`)

- The losers of the four years (191,860 losing takes), read on the 5m candles: the stop was wicked and not closed through in
  25 percent, price was back at the entry within 6 candles after the stop in 17 percent (28 within 12), the target came
  within 48 candles after the stop in 25 percent, the turn was never a turn in 38 percent, the best excursion reached 1R in
  16 percent. The "sweep of the stop" is one loser in six, not most of them. Breaks lose to a sweep more often than
  reversals (21 against 14 percent back within 6 candles).
- None of the ten lessons holds. A wider stop (plus one 1H ATR) lifts the pool 0.2 to 2.1 points a year and costs the
  families 5 points. Waiting for the second close loses 40 percent of the trades for nothing. A level within 1 to 2R ahead,
  the depth of the sweep, the minutes into the window, the turn's volume, the change of character, the Daily regime and the
  reference's width move the pool by a point or less. Taking 1R lifts the win rate 9 points, and the shuffled outcomes show
  the same 8.8: the payoff, not an edge; on the exam the families with 1R reach 53 percent, not 60.
- The loop kept nothing and stopped after one round. The account simulation on the families: the four years 80 accounts
  with 76 passed, the exam months 5 accounts with 3 passed and 1 failed (260 trades at 44 percent): the exam is the number.

## What is open

- The robustness test against A1's minimum.
- A fresh hold out: the forward record from 2026-10-25.
- The scenarios to research next, each written here before its run: the overnight extreme as a level of its own, where the window
  opens inside yesterday's range, the day's sequence of sessions, the bias alignment as a family, the retracement entry (the 0.5,
  the FVG, the order block after a clear 1H change of character) as the trigger, the trigger's timeframe, the windows beyond the
  killzones in their own right, the trap turn by session, the day of the week and the regime, the depth of the sweep.
