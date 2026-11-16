# The Fibonacci of a clean higher timeframe CHoCH: the ledger

## Round 0, 2026-11-16 12:00 Berlin: the frame

- **The bet:** the trader's fib (a clean 1H or 4H CHoCH leg, the 0.5, the entry on the 5m) can be measured on the 73
  markets with the Cockpit's own engine, against a chance that is known by geometry (50 percent at the 0.5) and a twin.
- **Done:** the goal sheet, the rules (written before any code), the task folder in the main folder.
- **Next:** check 1, commit the rules. Then the code, then check 2 (20 legs on the replay chart).

## Round 1, 2026-11-16 12:20 Berlin: the code, the first market, the calibration started

- **The bet:** the rules can be coded on the engine as written, and BTC gives sensible counts before any outcome is read.
- **Done:** rules committed (f6ae87e, check 1). `cockpit/research/concepts/fib/legs.js` and `read.js`. BTC: 4,134 legs in
  10 seconds (1H internal 2,638, 1H swing 730, 4H internal 599, 4H swing 167, about the same each year). Clean flags:
  a fair value gap inside only 8 percent of internal legs (they are short), the origin took liquidity in 55 to 80 percent
  of internal legs and nearly all swing legs. Two fixes before any outcome: the origin breaks on a wick strictly beyond it,
  the pivot search starts at the right candle. The online research saved in the skill (`references/outside-research.md`).
- **Running:** 20 BTC legs checked on the desk's replay chart (port 1113) by a reader, and all 73 markets
  (`concepts/fib/run-all.log`). No outcome read yet.
- **Next:** the calibration's result (check 2). If 19 of 20 or better, `read.js` and checks 3 to 6.

## Round 2, 2026-11-16 12:30 Berlin: the trader's tool as it is

- **Calibration 1** (try 1 of the leg): 13 of 20. All 10 swing legs right, 7 internal origins wrong. **Try 2** (origin
  from the last break the other way): 16 of 17, one miss (G13, a lower high after a spike).
- **Q1 and Q2 of try 2** (read once, then set aside): price came back to the 0.5 in 94 percent of internal legs (twin 91
  to 96), and from the 0.5 made a new extreme before the 1 broke 46 to 49 percent (chance 50, twin 41 to 42).
- **Q3 of try 2:** the reward cap and R in the order's risk were missing (R in the billions from stops of a tick, rules
  12:15 and 12:18). With them, the 5m CHoCH market entry made about +0.13R a trade on the 1H, the twin the same: a general
  mechanic, not the fib.
- **The trader, with two pictures:** the tool's levels are 1, 0.5, 0, -0.236, -0.618. The trade is the retracement from 0
  to 0.5 and the continuation from 0.5 to -0.236 and -0.618, not to the 0. Tries 1 and 2 aimed at the wrong level: their
  Q2 and Q3 are not read for the concept. **Try 3** (rules 12:21): trades A1 to A3 (both stops, the trader's answer) and
  B1, B2 (both entries).
- **The trader's own drawing** (BTC daily 2026-10-08): the 1 is where the breaking leg starts (the last pivot before the
  break), not the extreme since the last break. **Try 4** (rules 12:23), the daily added, the swingToo flag (rules 12:25),
  `cockpit/tests/fib-leg.test.js` holds the code to his drawing (3 pass).
- **The trader: understand deeply with many examples before any conclusion** (rules 12:28): definition, a 60 leg atlas
  read on the chart, then numbers.
- **Running:** calibration 3 (20 legs, all timeframes), the full run of try 4 on 73 markets.

## Round 3, 2026-11-16 12:45 Berlin: the definition holds, the entry methods coded

- **Calibration 3** (try 4, 1H, 4H, daily, internal and swing): **20 of 20** on the chart. Check 2 passes. The weekly is
  new and is checked in the atlas.
- **Done:** `legs.js` rewritten for rules 12:31: the 1H to the weekly (weeks from Monday UTC, `weeksOf`), the lower
  timeframes of each, the entry methods E1 to E4 with both stops and both targets, the retracement B on each lower
  timeframe, the FVG at the 0.5, the context at every entry (weekly, daily, 4H bias, EMA, killzone). BTC: 4,276 legs in
  30 seconds. The fib's test passes (3 of 3).
- **Running:** the full run of 73 markets. **Next:** the atlas (rules 12:28 step 2).
