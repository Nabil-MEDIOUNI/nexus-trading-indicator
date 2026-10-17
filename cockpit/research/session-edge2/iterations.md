# The second round's iterations (D139)

Each iteration: what changed, why, what the training years said. The hold outs (2019-01-01 to 2022-10-17 and the check year
2025-10-17 to 2026-10-17) are read once, for the iteration that goes to the Found list, never to choose between iterations.

## Before the first iteration: what the engine was taught (2026-10-17)

- **From the first round (D137):** the sweep alone does not pay, the reversal at real session levels beats random by 5 to 10
  points, the 5m confirmation alone, a fixed stop past the sweep and far level targets gave win rates of 10 to 44 percent.
- **From the trader:** stops and targets on real levels, demand and supply zones, the S/R channels, FVGs, volume, every timeframe,
  the 15m as well as the 5m, day trades only (36 hours at most), more than half won, and the time outside the killzones.
- **Built:** the three windows outside the killzones, the zones of 15m, 1H and 4H (FVG, order block, S/R channel as it stood),
  the volume of the take and of the confirmation, the 15m confirmation, the stops past the sweep, past the zone the sweep reached
  and past the 15m swing, the level ladder for targets, the 36 hour close. Two look aheads found and closed before any result:
  the levels taken by the sweep counted only once it closed back inside by the order, and the confirmation's features read from
  the first confirmation only (the cut test in `tests/session-edge2.test.js` caught the second).

## Iteration 1 (2026-10-17)

- **Tested:** 220 scenarios (11 window and reference pairs, the state before, the first side, reversal or continuation) times 253
  filter sets (none, one or two of 21 features, and weekdays only) times 36 trade keys (5m or 15m confirmation, close or 0.5
  entry, three stops, three targets). About 2 million rules on 158,343 training rows.
- **Passed S1:** 825, folded into 294 distinct setups (a setup sharing more than 70 percent of its trades with a better one is the
  same setup).
- **What they share:** 236 of the 294 target 1.5R (the next level 40, 2R 18: at 50 percent won the nearer target wins), 278 enter
  at the confirming candle's close, 167 confirm on 5m and 127 on 15m, 198 are continuations and 96 reversals; every window has
  some (after London 36, between New York AM and PM 71, after New York PM 48, London 41, New York AM 39, New York PM 59).
- **The 8 accepted:** all target 1.5R and enter at the close; 5 are New York AM against London's high, 2 London against the Asia
  low, 1 between New York AM and PM.
- **Hold outs, read once:** 8 of 294 accepted (S2). Together, one trade per coin at a time, 2019 to 2026: 3,214 trades, 50.3
  percent won, +0.23R a trade, every year in profit, the deepest fall 20.5R, the longest losing run 16.

## What the outside windows do (training years, `v1/i1/behaviour.csv`)

The same as the killzones: the session levels reverse 5 to 10 points more often than random ranges at the same distance. The
largest: after New York PM, at New York AM's low, 52.8 percent reversal against 43.1 random; between New York AM and PM, at
London's low, 51.2 against 44.3. Right after a killzone, its own high or low is often taken from both sides (18 to 23 percent
both).
