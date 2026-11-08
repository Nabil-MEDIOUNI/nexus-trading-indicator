# Idea 1: the verdict

Written 2026-11-08 02:51. The gate of `docs/ideas/IDEA_TEMPLATE.md` section 4, in its order. The first check that fails
is the verdict.

**Verdict: no setup. The trader's reversal trade fails check 3, a plateau: none of its 24 neighbours earns above 0R on
the learning years, and the trade itself loses 0.115R a trade.**

The trade: London touches an untouched Asia level, the first 5m change of character against the sweep closes inside
London, a limit at the line it broke, the stop at the sweep extreme, the target at the nearest live level of 1R or more
(else 1.5R), the fill inside London.

| Check | Result | Numbers |
|---|---|---|
| 1. The rules came first | passed | `rules.md` 2026-11-08 01:50 (step 4), committed `836077e` before the run, the baseline corrected at 01:57 before the rerun |
| 2. Enough trades | passed | 2,163 trades on 898 days, learning years |
| 3. A plateau, not a peak | **failed** | 0 of 24 neighbours above 0R (windows W0 and W1, stops 0.75 to 1.25 times the sweep's distance, the level target and 1.5R to 3R). The best neighbour lost 0.035R a trade. The trade itself -0.115R (-0.243 to 0.002), t -1.80 |
| 4. Every year | failed too | above 0R in 1 of 4 learning years (-0.161, -0.095, -0.208, +0.015R) |
| 5. Better than random | failed too | -0.067R against the random entry after the trigger (-0.179 to 0.038) |
| 6. Not too good | passed | win rate 33.4 percent, three losing years |
| 7. The sealed year | failed too | read once: 632 trades, 33.1 percent against a 39.5 break even, -0.062R a trade (-0.207 to 0.092), +0.019R against the random entry (-0.089 to 0.129) |
| 8. Shadow, then the forward record | not reached | |

The template asks for stops from 50 to 150 percent and window edges 15 and 30 minutes either way. The grid of step 4
played 75 to 125 percent and the window cut by 30 minutes at the start and 10 at the end (W1). On that part of the
region no cell is above 0R. The wider region is unknown, and it cannot turn 0 of 24 into most.

## Beside it

| Record | Learning years | Sealed year | Level |
|---|---|---|---|
| The 15m change of character, entry at the close, stop at the extreme, the level rule | 1,215 trades, +0.046R (-0.046 to 0.135), random entry +0.030R | 299 trades, +0.109R (-0.077 to 0.294), random entry +0.081R | leans: above 0 in both, level with the random entry in both |
| The continuation trade, the first 5m close beyond the level | 3,630 trades, -0.001R, random entry -0.055R | not played, it did not pass step 6 | not shown |
| The earlier study's best context on the same event | +0.26R | +0.01R | the comparison the prompt asked for: idea 1's exact trade does not beat it |

## Not proven

- Whether the trader's own eye, which takes 25 of 27 drawn trades at the line the code finds, chooses better days than
  the code. The 27 examples cover three weeks, too few to say alone.
- The window edges 15 minutes either way and the stops at 50 and 150 percent were not played.

## What goes where

- **The Backtest page:** nothing. The prompt sends "the trades that hold", and none held. Importing the trader's trade
  anyway is the trader's call (question 16 in `progress.md`).
- **The Reviews page and the detector:** nothing.
