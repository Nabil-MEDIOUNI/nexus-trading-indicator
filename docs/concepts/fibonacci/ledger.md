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
