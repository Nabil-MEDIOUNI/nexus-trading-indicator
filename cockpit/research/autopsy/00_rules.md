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


## The deep research (2026-10-25 night, written before the runs)

The trader's aim, in the trader's words: every family and setup at 60 percent or more at the first target of 1.5R, the whole
system at 60 or more, as many trades as the data honestly holds (the reference is 65,700 in four years on 15 coins), as many
evaluation accounts passed as possible under the account rules, and no luck: a result counts only when it holds on data the
search never read. Passes per year is the score of every round. One question at a time, in seven stages, each stage's
answer written into `07_scenarios/deep.md` before the next starts. Nothing changes the detector until stage 7, and the
detector stays paused until the trader presses Start.

### The guards, fixed before anything runs

1. Clean levels: `engine/level-ledger.js` is the one reader of a level's state, as above.
2. The four years 2022-04-25 to 2026-04-25. The six months to 2026-10-25 were read by the searches of 2026-10-25 and are
   used up. They are not read here.
3. **The hold out: every fourth week.** Weeks are counted from Monday 2022-04-25 00:00 UTC. Week k runs from 2022-04-25 plus
   7k days for seven days. The hold out is every week with k modulo 4 equal to 3 (the 4th, the 8th, the 12th week and so
   on): 52 of the 209 weeks. The other 157 weeks are the learning set. A take belongs to a week by the start of the window it
   trades. A retracement order (stage 4) belongs to a week by the close of the 1H candle that placed it. The hold out is
   never read while learning. It is read once per round at the end, and the result is written down before the next round
   starts. A trade of the learning set may run into a hold out week to its stop or target: the outcome is read on the candles
   as they fell, the hold out's own takes are never read. What this hold out can and cannot say: its weeks share their
   regimes with the learning set, so a result that holds on it is weaker evidence than the six forward months were, and the
   forward record stays the last judge.
4. Every number is counted one trade per coin at a time (`grow.counted`).
5. Every rule tried is counted. The same search runs on outcomes shuffled inside each window, side and year, and its count
   is written beside the real one.
6. A lesson's or a change's threshold is one of three values written here before the test.
7. A setup, a lesson or a change that fails the hold out is written as failed and never reused.
8. A lift the shuffled outcomes show too is the payoff, not an edge.
9. The forward record on the fixed engine from 2026-10-25 is the last judge.
10. The score of a round: passes and fails per year under the account rules (1 percent a trade, one trade at a time on the
    account, the day stopped after 1R lost from midnight Berlin, pass at +10 percent, the static floor 6 percent under the
    start, the next account started on the next trade), `06_picks/accounts.py`, on the learning set and on the hold out
    apart.

### The words of the map (stage 1), fixed before it is built

- **A take.** The first 1m wick at or past a level alive at that minute, inside a window. The session, day and overnight
  references (each session's high and low, yesterday's and two days ago's sessions and ranges, the overnight range) are read
  from the rows of `engine/session-edge2.js` (the 39 pairs, `session-edge2/v6` and `v7-gap`). The indicator levels (the
  previous day, 4H and week high and low, the equal highs and lows of 5m, 15m and 1H, the Liquidity Swings levels of 15m and
  1H, the S/R channel edges of 15m, 1H and 4H, the FVG and order block edges of 5m, 1H and 4H) are read from the master
  dataset (`edge/v2`): the nearest alive level of a kind at a 5m close, reached by the next 5m candle, the minute of the touch
  from the 1m candles. When one candle sweeps several levels of one kind, the nearest counts as the take. Every level of the
  master dataset is alive by the ledger's rules (a touched level has no distance there).
- **A turn.** A 5m close back across the level inside the window, and a 15m close back. The system's own trigger, the first
  5m or 15m internal change of character or break of structure the trade's way (`session-edge2.js kindOf`), is counted
  beside it. A break: the first 5m or 15m close beyond the level after the take.
- **The sweep stop.** Past the extreme from the take to the turn, by the buffer of 0.01 percent. R is that distance from the
  turn's close.
- **The excursion after the take.** How far price went back through the level, to the window's end and to 24 hours after the
  take, in R of the sweep stop at the 5m turn where one exists, else in 1H ATRs.
- **The excursion after the turn.** The best excursion from the turn's close before the stop is hit, in R, clipped at 20.
  The median and the quartiles are written.
- **The opposite side.** For the ranges only (a session, a day, the overnight range): reached by the window's end and by the
  day's end. **The next level**: the nearest untouched level in the trade's direction at the turn, the engine's ladder for
  the session pairs (`R_sweep_level`), the master dataset's nearest level ahead for the indicator levels, reached before the
  stop when it paid at least 1.5R.
- **The windows.** The seven windows on the New York clock. The two hours between Asia's end (24:00) and London (02:00) belong
  to no window and trade nothing: takes there are counted apart and never traded.
- **The 65,700 question.** The map writes the number of takes per level and window in the four years beside the trader's
  reference of 65,700 killzone windows.

### Stage 2, the winners and the losers of the families

The 11,306 trades of the eight families (`04_setups/found.json`, the last four years to today) joined to their base rows
(`autopsy-s1-full`) and to the 5m replay (`03_judge/loss_autopsy.js`), the stop hit read on the 1m candles too. For the
winners and the losers apart: the structure of 15m, 1H, 4H and Daily at the order, the position in the swing leg and in the
day's range, the levels within 1.5R ahead, the sweep's depth, the turn's length in minutes, the volume of the take and the
turn, the stop hit (wicked or closed through, price back at the entry within 3, 6 and 12 candles), the best excursion of the
losers, what 1R and the next level would have paid. The five biggest differences are the ones with the largest gap in win
rate between the lowest and the highest quarter of a feature on 500 trades or more, written in plain words with their
numbers. Then which of them the 98 setups' conditions already use and which they do not. No change is made in stage 2.

### Stage 3, the search for the remaining trades

A pair qualifies when it has 500 takes or more in the learning set and no setup of the eight families on it. The judge is
`03_judge/grow.py` with up to four conditions (DEPTH 4), on the learning set only, the shuffled control beside it:

- The triggers: the 5m turn, the 15m turn, the 5m turn confirmed by the 15m (the 15m turn with a 5m turn before it), and the
  1m turn as a base of its own (the first 1m close back across the level, entry at that close, the stop past the 1m extreme).
- The exits: the stop past the sweep, the zone and the 15m swing where the engine knows them (the session pairs), the 1m
  extreme for the 1m base (the 1m swing). The targets 1R, 1.5R, 2R, the next level, and half at 1R with the rest at 2R
  (read as half of the 1R outcome plus half of the 2R outcome, the stop never moved).
- The bar as the judge's: 120 trades, 60 percent at the first target, each year of the learning set at 60 with 15 trades,
  each coin group at 55, 10 points over random. An exit whose first target is under 1.5R (1R, the half at 1R) is judged by
  R per trade and by passes per year, and its win rate is written for what it is.
- Every pair's shape is written, held or not: the count, the win rate and the R per trade of the best rule at each exit,
  against random and against the shuffled search.

### Stage 4, the retracement entry as the trigger

A base of its own (`research/autopsy/08_deep/retrace.js`), from the 1H candles, the fills on the 1m candles:

- The signal: a 1H internal change of character (`market.js internalStructureSeries`, isChoch) toward the trade. The leg: from
  its origin (the extreme against the trade between the broken pivot and the breaking candle) to the breaking candle's far
  end. Clear when the leg left an FVG of 1H known at the breaking candle's close (`fvg.js`, the trader's definition) and no
  1H wick came back into the origin area (the order block of the leg when one exists, else the origin candle's range) before
  that close.
- The orders, placed at the breaking candle's close: a limit at the leg's 0.5, at the FVG's near edge, at the order block's
  near edge, at the 0.5 inside the FVG, at the 0.5 inside the order block, at the overlap of the FVG and the order block, and
  at all three together. An order that has no zone is no order.
- Filled on the 1m candles when a wick reaches the price. Cancelled when price reaches the 1.5R target first, when a 1m close
  goes past the stop before the fill, when the 1H closes an internal event against the trade before the fill, or 48 hours
  after the order. The stop past the leg's origin by the buffer. The targets 1R, 1.5R, 2R and the next level (the master
  dataset's nearest level ahead at the fill, when it pays at least 1.5R). No fill in a window's first 30 or last 10 minutes
  is not applied to a standing limit order: the fill's minutes into its window are a condition the judge may use.
- Judged as stage 3: every window (the fill's window), every context (the 1H row at the signal and the 5m row at the fill),
  up to four conditions, one trade per coin at a time, the shuffled control, the learning set, then the hold out once.

### Stage 5, the changes, and stage 6, the rounds

The changes are written as a new dated section here when stage 2 is done, at most ten, each with three fixed values, before
any is tested. Each is tested alone on the learning set and on the shuffled outcomes. A change is kept when it lifts the win
rate at the first target by at least 3 points on 120 trades or more without losing more than a third of the trades, or lifts
passes per year on the learning set by at least one, and the shuffled outcomes show less than half of that lift. The kept
ones are combined two and three at a time and judged the same way. The hold out is read once per round, on the system before
and after: passes and fails per year, the win rate, the R per trade. A round is kept when it adds passes per year on the hold
out. A round that adds nothing is written down. After two rounds in a row that add nothing on the hold out the loop stops,
and the reason is written with the numbers and the next honest step.

### Stage 7, the system

Everything that held on the hold out becomes the detector's setups, built from the same code the detector runs
(`04_setups/setups.json`, `found.json`, `setups.md`, `family-backtest.json`), the app started fresh, every suite green, the
detector against the backtest one for one over 45 days, stressed every five minutes over a day, the open and switch times
measured, paused for the trader's Start. If nothing held, the eight families stay as they are and the answer says by how
much the aim was missed and what the data says.


### Stage 5, round 1: the changes (2026-10-25, 21:05 Berlin, written before any is tested)

From the five differences of stage 2 (`07_scenarios/deep.md`), in the trader's words, each with its three fixed values. The
test: each change alone on the eight families' trades of the learning set (the four years without the hold out weeks), the
win rate at 1.5R before and after, by year, the trades kept, the R per trade, passes and fails per year under the account
rules, and the same change on outcomes shuffled inside each window, side and year. Kept when it lifts the win rate by at least
3 points on 120 trades or more without losing more than a third of the trades, or lifts passes per year by at least one, and
the shuffled outcomes show less than half of that lift. The kept ones are combined two and three at a time. The hold out is
read once at the end of the round, on the system before and after.

1. **Trade only when the 4H EMA is between its lines**, neither with nor against the trade (one form).
2. **No entry when the turn closed within a few minutes of the take**: 15, 30 or 45 minutes.
3. **No entry when the take candle itself closed straight back inside the level** (one form).
4. **Trade only when the 4H moves**: the 4H ATR at least 1.4, 1.8 or 2.45 percent of the price.
5. **Room ahead**: no 4H FVG within 3.6, 8.8 or 18.7 percent in the trade's direction.
6. **The sweep took equal highs or lows** (one form).
7. **A fresh 1H turn**: the 1H changed character within the last 1, 6 or 13 candles.
8. **A level at the back**: the nearest level behind the entry within 0.3, 1.0 or 1.4R.
9. **Enter at the leg's start**: the position in the swing leg at most 0.002, 0.27 or 0.92 (the condition the setups use
   most, here as one rule for every family).
10. **Take the next level instead of 1.5R** when it stands at least 1.5, 2 or 3R away, else 1.5R (the exit that paid the
    most per trade in stage 2, judged by R per trade and passes per year, its win rate written for what it is).

The new setups from stage 3 and the retracement entry from stage 4 join the round as changes 11 and 12 only if they hold
their own bar on the learning set with the shuffled control beside them, each written here with its numbers before the hold
out is read.


### Stage 6, round 2 (2026-10-25, 23:30 Berlin, written before the test)

What round 1 taught (its hold out read, `07_scenarios/deep.md`): the losers of the new system are the small rules. The 1,144
rules of 120 to 150 learning trades make 43 percent on the hold out, the 29 of 200 to 300 trades 52, the 9 of 300 or more
57. The judge's minimum of 120 trades lets four conditions fit the learning set. Round 2 changes the judge, not the trades:

11. **A new rule needs more trades than 120 on the learning set**: at least 200, 300 or 400.

The value is fixed before the hold out is read: the largest of the three that leaves at least ten rules at the bar and robust
on the learning set (a system needs something to add). On the learning set each value is written with the rules it leaves
and their numbers. The round's system is the eight families with those rules. The hold out is read once for it, the system
before and after, and the round is kept only when it adds passes per year on the hold out. Because round 1's hold out read
pointed to this rule, round 2's read is weaker evidence than a first read would be, and the forward record stays the judge.
After two rounds in a row that add nothing on the hold out the loop stops.

### What the deep research found (2026-10-25 night, `07_scenarios/deep.md`)

- The map: 164,076 session, day and overnight takes and 1,168,395 indicator level takes in the four years. Eight of ten
  takes turn within ten minutes on every level in every window, the median turn runs 1.1R before the stop, the raw reversal
  wins 41 to 43 percent at 1.5R everywhere, the best raw pairs 44 to 47.
- The families' winners and losers: the year (51 percent in the last of the four), the 4H EMA between its lines, the speed
  of the turn, the position in the swing leg and the 4H volatility, 4 to 6 points each. The stop is wicked on the 1m candle
  in 7 percent of the losers. None of the ten changes written from them holds on the learning set.
- The search with four conditions kept 437 session rules, 1,253 level rules and 2 retracement rules at a first target of
  1.5R or more on the learning set (the shuffle kept 199, 0 and 0). On the hold out the 1,384 robust ones make 44 percent
  and the system with them passes 10 and fails 6 against the families' 20 and 0 (in sample). The 38 rules of 200 learning
  trades or more make 54 percent, 19 passes and 2 fails. Two rounds added nothing, the loop stopped.
- The retracement entry as a trigger wins 36 percent at 1.5R on 11,500 fills, the clear signals no better.
- The hold out survivors (45 of round 1, 9 of round 2) are candidates only the forward record can judge
  (`08_deep/held_round1.json`, `round2.json`). Nothing changed the detector.

## What is open

- The forward record on the fixed engine from 2026-10-25: the only exam left for the eight families, weeks not hours.
- The hold out survivors of the deep research as forward test candidates, if the trader wants them judged: the detector
  needs a level take engine for the indicator levels first (it knows the session pairs only), and they run beside the
  families, never on the account, until 60 percent on 30 forward trades.
- Any next search starts from what cut the fall from 16 points to 6: 200 trades a rule at least, the robustness test, one
  trigger (the 5m event) and one exit (1.5R), on a hold out cut before it runs. The robustness test is in the judge's
  words above and not yet in `grow.py` itself.
