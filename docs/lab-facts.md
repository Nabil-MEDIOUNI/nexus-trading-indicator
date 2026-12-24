# What the lab learned, 18 to 21 December 2026

The facts of four days of testing, written once so they never have to be learned again. Every number comes from the lab's
records, kept whole on the branch `archive/autolab-2026-12` (TRIED.md, LEDGER.md, notes/base-audit.md).

## The result in one paragraph

107 ideas were tested on Kraken's 1m history. 71 missed their bar, 10 stopped before a result, and 7 had too few trades
to read. Only one was proven to lose. One held above 0 on days it never saw: the opening range break, +0.119R a trade on
761 trades. On the Check weeks it then read +0.057R as played, too small once a real fill is paid. No idea was proven
to be a system.

## Why nothing held

- **The lab searched.** It tried 271 variants of ideas and kept the best. A search finds luck, and luck fades on new
  days. The best rule lost about half its strength at each new step: +0.28R, then +0.19R, then +0.12R, then +0.06R.
  The Simulator's own design (docs/simulator.md) names this failure and forbids it.
- **The robot took every setup.** The trader skips most of them. His skip was never measured, so his edge, if he has
  one, was never in any test.
- **The bar was too strict for the step.** A bar for 271 tries sat on the finding step and on top of the blind steps.
  A true edge of +0.20R had about 18 chances in 100 to clear it.
- **Two checking mistakes, both fixed.** The measure read low for limit-entry setups: a trade still open at the
  end of the data was not valued at its last close, and the controls were drawn differently from the setup's orders. The robot placed stops inside the liquidity, where the trader places them
  beyond it.

## What held as fact

- The killzones differ in speed: New York AM moves 1.43 times the day's average.
- A stop beyond the swept level beats a stop at it. Withdrawn as a reason: "of 164 losers in one setup, 103 went on to
  reach the target after the stop" (63 in 100). Random trades with the same stop do so just as often (63 in 100), so it says nothing about the stop.
- A market (stop) order at the level keeps the edge that a limit order back into the range loses. Limit fills read
  -0.09R to -0.375R.
- Coins move with BTC at once. More coins add trades on the same moves, not new edges.
- The engine's drawings matched the trader's eye on 20 of 20 charts for the sweep setups.
- The 1m history, the blind split of the years and the strict trade player were audited and stand.

## What did not hold, by family

- Higher timeframe bias as the side of a lower timeframe turn: no better than a coin.
- Levels drawing price (fair value gaps, old highs and lows, round numbers): no better than any minute.
- Asia, London and New York sweeps, with change of character and point of interest: about 0R, no better than random
  entries placed the same way.
- Published rules (ICT 2022, order blocks, TJR, TTrades, Seiden, Brooks High 2, Crabel): about 0R or below.
- Forecasting the day's side: a coin.
- Filters on a found rule (day of week, volume, first hour): found on one span only.

## What this means for the next test

- One idea, written and frozen before any result. At most two counted changes. No variant hunt.
- A random entry in the same windows beside every number.
- The finding step reads at t 2.5 by whole dates. The strict bar is spent on the blind steps only.
- The skip is part of the idea. A setup is tested with the trader's confirmation, and without it.
- Expect a passing setup to be small: +0.1R to +0.3R a trade.
- About 7 in 100 prop challenge buyers ever get a payout (FPFX Tech data from 10 firms, Finance Magnates, September
  2024).
