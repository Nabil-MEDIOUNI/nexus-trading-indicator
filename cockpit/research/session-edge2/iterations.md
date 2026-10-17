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

## The audit before iteration 2 (2026-10-17)

The trader: "before doing the iterations, go through the trades that you found ... check what the system found, see if it's
accurately describing what it found". Every one of the 3,797 Found trades was read again from the raw candles with the structure,
zones and S/R channels recomputed from candles cut at the moment each fact claims to know it (`scratchpad/audit_edge2.js`,
read only), and a sample of them opened in the Review with the chart at the order.

- **Right on every trade:** the fills, stops, targets and 36 hour closes on the 1m candles (3,797 of 3,797), the first side the
  window took (3,796), the state before the window (3,794), the stops past the sweep, the zone or the 15m swing, the 5m FVG off
  the sweep, the Daily and 4H alignment, weekdays and weekends.
- **Bug 1, the confirmation's features:** 538 trades said change of character where the candles showed a break of structure or
  the other way round, and in 363 the CHoCH condition was not met on the trade's own timeframe. The engine read every feature at
  the first confirmation (5m or 15m) and gave it to the trade on the other timeframe too. The sweep's extreme, the zone at it,
  the shallow take and the volume were read there too, so 15 shallow and 21 S/R conditions were off as well. Fixed: every feature
  is read at the trade's own confirmation (`tests/session-edge2.test.js`: 10 of 1,048 fixture trades carried the other
  confirmation's change of character before the fix, 0 after).
- **Bug 2, a session split by a gap:** CRV's London high on 26 Apr 2024 read 0.438 where the candles say 0.442. A thin coin with
  more than two hours without a trade inside a session started a second session box, and the later part overwrote the session.
  4 of 3,797 ranges, 3 before states and 1 touch were off. Fixed in `engine/killzone-setups.js` (a box ends at its window's end,
  never at a gap), with a test. This touches the London finder of D134 as well: the same fix.
- **Not a bug:** the 1m and 5m candles agree with each other (the 5m is built from the 1m).

Because of the two bugs, iteration 1's eight setups are re-read in iteration 2 with the corrected engine before anything else.
