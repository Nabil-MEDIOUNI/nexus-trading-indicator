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
  58.7 percent, 48 of the 98 setups at 60 or more, the last 12 months at 52.7. They run in the forward
  test only, and a family is offered to the account once it holds 60 percent on the forward record.

## What is open

- The robustness test against A1's minimum.
- A fresh hold out: the forward record from 2026-10-25.
- The scenarios to research next, each written here before its run: the overnight extreme as a level of its own, where the window
  opens inside yesterday's range, the day's sequence of sessions, the bias alignment as a family, the retracement entry (the 0.5,
  the FVG, the order block after a clear 1H change of character) as the trigger, the trigger's timeframe, the windows beyond the
  killzones in their own right, the trap turn by session, the day of the week and the regime, the depth of the sweep.
