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

## Round 4, 2026-11-16 13:40 Berlin: the atlas, the hypotheses, the numbers, the lesson

- **The atlas:** 52 legs (15 a timeframe, the weekly only 7 in years 1 to 3), 27 markets, read blind at the 0.5 by a
  fresh reader, then forward. Its blind verdicts did not pick winners (15 of 29 takes and 11 of 23 skips reached -0.236).
  It named H1 to H6 (rules 13:13), written before their numbers.
- **Measured** (`read.md`, 167,207 legs, years 1 to 3 and year 4): the 0.5 comes back in 95 percent of 1H and 4H legs
  (twin 90 to 95). The limit at the 0.5 loses (1H -0.089R, 4H -0.119R), better than the twin (-0.171, -0.197). E6 at
  chance. E4 on the 4H +0.035 and +0.077 on 171 and 113 trades (twin -0.012). The 5m CHoCH at the 0.5 of a 1H leg, the stop
  beyond the retracement: +0.120R (+0.087 to +0.153) and +0.179R (+0.125 to +0.235), the twin +0.137 and +0.170: a general
  mechanic. E3 loses. B on the 1H 5m +0.061 and +0.064 (twin +0.091). H2, H3, H3b, H6: no split above chance. H4: a higher
  win rate from a nearer entry, chance moves with it. The daily and weekly: 81 and 97 percent of trades still open after
  36 hours.
- **Learned:** the fib is the story and the place, not the trigger. The limit at the 0.5 alone loses, the context splits
  the atlas saw were the luck of 52 examples, the lower timeframe CHoCH with the tight stop pays and is a general mechanic,
  the daily and weekly fib are the draw for day trades, not their entry leg.
- **Done:** `docs/concepts/fibonacci.md` (check 7), the skill points at it (check 8). **Open for the research:** E4 on
  more trades, the stop beyond the liquidity beyond the 1, a smallest leg, the accounts of the 5m CHoCH entry.

## Round 5, 2026-11-16 14:00 Berlin: the trader corrects the drawings

- **The fresh review** found five blocking problems (rules 13:43): numbers outside `read.js`, a false "before their
  numbers", the 5m entry recommended against the study's own rule, 63 markets not named, the old aim in the skill. Fixed:
  `read.js` prints every quoted fact, the lesson says the 5m entry does not hold by this study's rule, the 10 markets
  that start inside the sealed year are named, the skill's aim lines corrected.
- **The trader: the fib is the map, not the trade.** The lesson and the skill reframed (validity: until the 1 breaks,
  redrawn only when a new leg breaks structure, the lower timeframe gives the entry, with sources).
- **The trader corrected SUI 1H (A06):** the 1 at the sweep low 1.7447 (18:00 UTC), not the last pivot 1.791. His position
  (entry 1.7963 at the 0.5, stop 1.7424 under the 1, target 1.8718 at -0.236) filled at 05:46 UTC, its lowest price after
  1.789, the target at 08:17: +1.40R. My last pivot rule drew the 1 too close. No simple rule tested gives both of his
  drawings (BTC daily and SUI 1H): the last pivot, the extreme since the broken pivot, the extreme since the last lower
  timeframe break each fail one.
- **Done:** all 52 atlas examples on the Reviews page (`drawn by Claude`), my drawings saved in
  `fibonacci/claude-drawings.json`. The study's data deleted (rebuilt by `legs.js all`).
- **Next:** when the trader has corrected the 52, compare his fib and position with mine one by one, name each mistake,
  then write the rule of the 1 from his drawings, test it on all of them, and only then rerun the study.
