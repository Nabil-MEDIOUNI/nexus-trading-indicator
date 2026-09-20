# What blocks an edge

Generated on 2026-09-19 by `scanner/research/research_styles.js` from the Binance cache (15 coins, 700 days, older 70% and newer 30%, fee 0.05% per side, 5m and 15m together). Engine 2026-09-19-e. Every trade is a closed-candle setup, so the live scan and this study see the same thing. Plain numbers, no tuning to reach a positive result.

## Summary

Four killzone styles were built from the scenarios in `docs/research/killzone-behavior.md`. Each one joins a killzone scenario with Nexus features (Daily, 4H and 1H swing, internal structure, the 5m, 15m and 4H EMA) as gate, trigger or grade:

| Style | Scenario | Trigger | Gate and grade (Nexus features) |
|---|---|---|---|
| Killzone sweep + CHoCH | The killzone pierces the previous killzone's extreme and closes back inside (24% to 28% of killzones) | 5m or 15m CHoCH back the other way, closing inside the killzone | Gate: 1H swing agrees, no EMA against. Grade: A+ when the 4H swing is not with the trade |
| Broken level retest | The killzone breaks the previous extreme and holds (45% to 55% of killzones) | Price comes back to the broken level and holds, then a 5m or 15m CHoCH or BOS in the break direction | Gate: 15m EMA at the killzone start agrees, 1H swing agrees. Grade: A+ when Daily, 4H and 1H swing all agree |
| Killzone break and continue | Same break and hold | A pullback, then a 5m or 15m CHoCH or BOS in the break direction | Same gate and grade as the retest |
| Killzone breakout | Same break | The first 15m close beyond the previous extreme | Gate: 15m EMA at the start, 1H swing and 15m internal structure agree |

Stops, targets and fees are the same for all: stop just beyond the sweep, the pullback, the retest wick or the level (0.05% buffer), a fixed 1.5R target, and a setup is skipped when the round-trip fee would cost more than 0.15R.

**No style has an edge after fees.** Default rules, 15 coins, 700 days:

| Style | Trades per coin per day | Gross R | Net R | Older 70% | Newer 30% | Random control gross |
|---|---|---|---|---|---|---|
| Killzone sweep + CHoCH | 0.27 | +0.02 | -0.06 | -0.07 | -0.04 | -0.01 |
| Broken level retest | 0.28 | +0.05 | -0.05 | -0.04 | -0.08 | 0.00 |
| Killzone break and continue | 0.62 | +0.01 | -0.08 | -0.08 | -0.10 | +0.00 |
| Killzone breakout | 0.39 | -0.05 | -0.13 | -0.12 | -0.15 | -0.02 |

The random control enters at a random 5m candle of the same killzone on the same coin, in a random direction, with the same stop distance, reward and fees. Its net result is -0.09R to -0.10R for every style, so the simulator is fair and fees alone cost about that much.

**Default styles: the sweep and the broken level retest.** The retest has the best gross result (+0.05R, about 2 standard errors above its random control) and the same net as the sweep, and it covers the most common scenario (break and hold). Neither is net positive. Break and continue and the breakout lost more than the sweep after fees, so they stay in `STYLES_EXTRA` for research and are not scanned. Together the two default styles give 5672 setups over 700 days (about 0.54 per coin per day, 8 a day across 15 coins, 3 of them A+), -0.06R per trade (older -0.05R, newer -0.07R). The A+ group is +0.01R over 2116 trades and the A group is -0.10R, so the grade separates them a little, but +0.01R is not proof of anything.

## What is blocking an edge, ranked

1. **Fees.** Average stops are 1.2% to 1.8% of price, so a round trip at 0.05% per side costs 0.08R to 0.10R. That is the whole loss for the sweep, the retest and break and continue. Break-even fee per side: 0.024% for the retest, 0.013% for the sweep, 0.006% for break and continue, never for the breakout. At 0.02% per side the retest would be +0.01R, the sweep -0.01R and break and continue -0.03R. The real Kraken fee is still unknown, and it decides more than any rule change tested here.
2. **The setups carry almost no direction information.** Gross is +0.02R (sweep) and +0.05R (retest) against random entries at -0.01R and 0.00R. That is at most +0.05R of edge before fees, with a standard error of about 0.02R. The breakout is worse than random.
3. **Tight stops.** Stops under 0.7% of price lose 0.17R to 0.48R net because the fee is 0.18R to 0.39R of the stop. The fee cap already removes them, but they are 64% to 79% of the raw setups (10,766 to 19,728 raw setups against 2,789 to 6,556 kept). Stops of 1.5% and wider are close to break-even (-0.05R to +0.01R) but that is where the setups are rarest.
4. **Nexus features help a little, none is enough.** Features with the trade beat features against the trade by 0.04R to 0.07R for the 15m internal structure, the 15m EMA and the 1H swing in the sweep style, and for the 1H swing and the Daily, 4H and 1H alignment in the retest and break and continue styles (the breakout shows no difference). The best condition in any style still nets -0.05R to 0.00R. The 4H swing and the 4H EMA do the opposite in the sweep style (against the trade is better by 0.04R). The 15m EMA at the killzone start predicts which side is broken, but the trades it gates are no better (-0.05R with, -0.13R against in the sweep on only 817 trades, flat in the break styles).
5. **Where price goes.** The best move inside 24 hours before the stop has a median of 0.9R to 1.1R. 40% to 41% of trades reach 1.5R before the stop, and a 1.5R target needs 40% to break even, so the market gives exactly what is needed and nothing more. Fixed rewards of 1R to 3R change gross by less than 0.07R and no reward makes any style net positive. The closest is the retest at 3R (+0.07R gross, -0.03R net, 27% wins).

**Not blockers.** Entry timing: entering on a pullback limit at 50% of the leg misses 23% to 25% of trades and lowers the per signal result (sweep -0.17R against -0.06R, retest -0.11R against -0.05R). The killzone: London, NY AM and NY PM are within about 0.07R of each other in every style, all negative. Direction: long and short are within about 0.06R in the sweep style, all negative.

**Regime.** By coin, at least 30 trades and net positive in both halves: sweep BTC, ALGO and CRV; retest DOT and ATOM; break and continue ADA; breakout none. That is 6 of 60 coin and style cells, no more than luck would give. By month, 7, 8, 7 and 2 of 24 months were positive and only 1, 3, 1 and 0 of the newest 8 months. No coin or period is a stable source of edge.

## Nexus features by combination

362 conditions were tested (single Nexus features, killzone, direction, scenario, and pairs of a killzone or scenario with one Nexus feature). The rule for "holds" is net above 0 in both halves with at least 100 trades in each. **One held**: the broken level retest in a "broke low, holding" killzone when the Daily, 4H and 1H swing all point down (524 trades, +0.10R net, older +0.13R, newer +0.00R on 100 trades). It is one of 362 tests, the newer half is zero, and it was found after looking, so it is a lead for the journal and not a rule. It was not adopted.

## Sample size and overfitting

- The 15 coins are highly correlated (same killzones, same market moves), so 2,800 trades behave like fewer independent samples.
- The styles were chosen from the study before any backtest, and the gates come from Nexus features and the study, not from searching. The screen above is a screen of what was already built, not a search for a rule.
- The default choice (sweep plus retest) used the backtest result to drop two styles, which is a mild form of selection. Both defaults are net negative, so nothing here should be read as an edge.
- Never judge a change on under about 700 days or 100 trades per half.

## Top 3 next experiments

1. **Find the real fee.** If Kraken charges 0.04% or less per side (or the trader can enter with limit orders at the confirmation price and pay the maker fee), the retest style moves from -0.05R to about 0R to +0.01R with no other change (break-even is 0.024% per side). Test a limit at the confirmation close (filled on the next candle) to see how much of the fill rate and the R survives.
2. **Retest with a wider target.** The retest at 3R is the closest to break-even (+0.07R gross, -0.03R net, 2,898 trades). Test 2R and 3R fixed targets on the retest only, with stops of 1% and wider, and only keep it if both halves are positive. 1.5R stays the locked minimum, 3R respects it.
3. **Early confirmation.** In the break styles, entries where the 5m fired before the 15m internal structure flipped had gross +0.08R to +0.10R against about 0R for the rest (1,966 trades in break and continue). Test "5m CHoCH or BOS while the 15m internal structure has not flipped yet" as its own rule with 100 trades per half, and keep journaling: the journal is what tells us which of these the trader's judgement adds to.

## How to reproduce

```
node scanner/tools/backtest2.js --days 700 --styles killzone-level-retest --dump file.json
node scanner/tools/control_sweep.js file.json --repeat 10
node scanner/research/research_styles.js
node scanner/tools/check_norepaint.js BTC SOL DOGE
```

# Tables

Generated by `research_styles.js`. Section 6 uses the first confirmation of each killzone with no gate and no fee cap (so a condition can be judged before the gate hides it), the other sections use the default rules of each style.

## 0. The styles at their default rules (15 coins, 700 days, fee 0.05% per side)

| Style | Trades | Per coin per day | Win rate | Gross R | Net R | Older 70% net | Newer 30% net | Older n / newer n |
|---|---|---|---|---|---|---|---|---|
| Killzone sweep + CHoCH | 2789 | 0.27 | 41% | +0.02 | -0.06 | -0.07 | -0.04 | 2129 / 660 |
| Broken level retest | 2927 | 0.28 | 42% | +0.05 | -0.05 | -0.04 | -0.08 | 2149 / 778 |
| Killzone break and continue | 6556 | 0.62 | 40% | +0.01 | -0.08 | -0.08 | -0.10 | 4763 / 1793 |
| Killzone breakout | 4048 | 0.39 | 38% | -0.05 | -0.13 | -0.12 | -0.15 | 2987 / 1061 |


## 1. Fee drag

The stop is measured against the entry price. The round trip fee in R is `2 x fee / stop distance`. Rows are the default rules of each style; the fee cap (0.15R at 0.05%) is applied at the 0.05% level only for the base column, the other fee columns re-price the same trades.

| Style | Avg stop | Fee cost 0.02% | Fee cost 0.05% | Fee cost 0.10% | Net 0.02% | Net 0.05% | Net 0.10% | Break-even fee per side |
|---|---|---|---|---|---|---|---|---|
| Killzone sweep + CHoCH | 1.49% | 0.03R | 0.08R | 0.17R | -0.01 | -0.06 | -0.14 | 0.013% |
| Broken level retest | 1.18% | 0.04R | 0.10R | 0.20R | +0.01 | -0.05 | -0.15 | 0.024% |
| Killzone break and continue | 1.29% | 0.04R | 0.09R | 0.19R | -0.03 | -0.08 | -0.18 | 0.006% |
| Killzone breakout | 1.82% | 0.03R | 0.08R | 0.15R | -0.08 | -0.13 | -0.20 | never (gross is not positive) |


Without the fee cap (all trades that pass the 0.15% minimum stop), fee drag of the whole population:

| Style | Trades | Avg stop | Gross R | Fee cost at 0.05% | Net at 0.05% |
|---|---|---|---|---|---|
| Killzone sweep + CHoCH | 10766 | 1.15% | -0.05 | 0.13R | -0.18 |
| Broken level retest | 11431 | 0.83% | +0.04 | 0.18R | -0.14 |
| Killzone break and continue | 18305 | 1.02% | +0.01 | 0.15R | -0.14 |
| Killzone breakout | 19728 | 0.89% | -0.03 | 0.23R | -0.27 |


## 2. How far price goes after the entry

For every default-rule trade: the best move in R inside the next 24 hours before the stop is touched (stop checked first inside a candle). The reach shares use the same 24 hours. The fixed reward grid uses the engine's 48 hour hold and only trades that resolved.

| Style | Trades | Median best move (24h) | Reached 1R | Reached 1.5R | Reached 2R | Reached 3R | Stopped out within 24h |
|---|---|---|---|---|---|---|---|
| Killzone sweep + CHoCH | 2789 | 0.95R | 49% | 40% | 32% | 21% | 70% |
| Broken level retest | 2927 | 1.05R | 51% | 41% | 34% | 24% | 78% |
| Killzone break and continue | 6556 | 0.99R | 50% | 40% | 32% | 23% | 78% |
| Killzone breakout | 4048 | 0.88R | 46% | 35% | 27% | 17% | 71% |


Fixed reward to risk on the same entries and stops (the trader locked 1.5R as the minimum, this shows what the market gives):

| Style | Fixed reward | Resolved trades | Win rate | Gross R | Net R |
|---|---|---|---|---|---|
| Killzone sweep + CHoCH | 1R | 2789 | 49% | -0.02 | -0.10 |
| Killzone sweep + CHoCH | 1.5R | 2789 | 41% | +0.02 | -0.06 |
| Killzone sweep + CHoCH | 2R | 2764 | 35% | +0.04 | -0.05 |
| Killzone sweep + CHoCH | 3R | 2690 | 25% | +0.01 | -0.08 |
| Broken level retest | 1R | 2927 | 51% | +0.02 | -0.08 |
| Broken level retest | 1.5R | 2927 | 42% | +0.05 | -0.05 |
| Broken level retest | 2R | 2913 | 35% | +0.05 | -0.05 |
| Broken level retest | 3R | 2898 | 27% | +0.07 | -0.03 |
| Killzone break and continue | 1R | 6556 | 50% | +0.00 | -0.09 |
| Killzone break and continue | 1.5R | 6556 | 40% | +0.01 | -0.08 |
| Killzone break and continue | 2R | 6522 | 33% | +0.00 | -0.09 |
| Killzone break and continue | 3R | 6442 | 25% | +0.00 | -0.09 |
| Killzone breakout | 1R | 4048 | 48% | -0.05 | -0.12 |
| Killzone breakout | 1.5R | 4048 | 38% | -0.05 | -0.13 |
| Killzone breakout | 2R | 3964 | 31% | -0.06 | -0.14 |
| Killzone breakout | 3R | 3840 | 22% | -0.11 | -0.18 |


## 3. Stop width

Whole population with no fee cap and no gate, grouped by stop distance as a share of price. Net uses 0.05% per side.

| Style | Stop distance | Trades | Win rate | Fee cost (R) | Gross R | Net R | Older / newer net |
|---|---|---|---|---|---|---|---|
| Killzone sweep + CHoCH | 0.15% to 0.40% | 1094 | 37% | 0.33R | -0.08 | -0.43 | -0.36 / -0.54 |
| Killzone sweep + CHoCH | 0.40% to 0.70% | 2441 | 37% | 0.18R | -0.08 | -0.26 | -0.27 / -0.24 |
| Killzone sweep + CHoCH | 0.70% to 1.00% | 2251 | 37% | 0.12R | -0.09 | -0.21 | -0.21 / -0.20 |
| Killzone sweep + CHoCH | 1.00% to 1.50% | 2479 | 39% | 0.08R | -0.03 | -0.11 | -0.12 / -0.08 |
| Killzone sweep + CHoCH | 1.50% to 2.50% | 1844 | 40% | 0.05R | +0.00 | -0.05 | -0.05 / -0.05 |
| Killzone sweep + CHoCH | 2.50% to up | 657 | 40% | 0.03R | +0.00 | -0.03 | -0.01 / -0.15 |
| Broken level retest | 0.15% to 0.40% | 2310 | 41% | 0.34R | +0.04 | -0.32 | -0.33 / -0.31 |
| Broken level retest | 0.40% to 0.70% | 3631 | 41% | 0.18R | +0.02 | -0.17 | -0.16 / -0.19 |
| Broken level retest | 0.70% to 1.00% | 2417 | 41% | 0.12R | +0.03 | -0.09 | -0.09 / -0.11 |
| Broken level retest | 1.00% to 1.50% | 1864 | 42% | 0.08R | +0.06 | -0.02 | +0.00 / -0.11 |
| Broken level retest | 1.50% to 2.50% | 969 | 43% | 0.05R | +0.07 | +0.01 | +0.04 / -0.14 |
| Broken level retest | 2.50% to up | 240 | 48% | 0.03R | +0.20 | +0.17 | +0.20 / -0.08 |
| Killzone break and continue | 0.15% to 0.40% | 2243 | 40% | 0.33R | +0.01 | -0.34 | -0.37 / -0.30 |
| Killzone break and continue | 0.40% to 0.70% | 4871 | 41% | 0.18R | +0.01 | -0.17 | -0.17 / -0.18 |
| Killzone break and continue | 0.70% to 1.00% | 4223 | 40% | 0.12R | -0.01 | -0.13 | -0.11 / -0.18 |
| Killzone break and continue | 1.00% to 1.50% | 3720 | 41% | 0.08R | +0.03 | -0.06 | -0.06 / -0.06 |
| Killzone break and continue | 1.50% to 2.50% | 2458 | 41% | 0.05R | +0.01 | -0.04 | -0.04 / -0.04 |
| Killzone break and continue | 2.50% to up | 790 | 40% | 0.03R | -0.00 | -0.03 | +0.00 / -0.24 |
| Killzone breakout | 0.15% to 0.40% | 7465 | 38% | 0.39R | -0.06 | -0.48 | -0.48 / -0.47 |
| Killzone breakout | 0.40% to 0.70% | 4379 | 40% | 0.19R | +0.00 | -0.19 | -0.18 / -0.20 |
| Killzone breakout | 0.70% to 1.00% | 2451 | 40% | 0.12R | -0.00 | -0.12 | -0.13 / -0.11 |
| Killzone breakout | 1.00% to 1.50% | 2301 | 38% | 0.08R | -0.04 | -0.12 | -0.13 / -0.10 |
| Killzone breakout | 1.50% to 2.50% | 1891 | 38% | 0.05R | -0.04 | -0.09 | -0.09 / -0.11 |
| Killzone breakout | 2.50% to up | 1241 | 38% | 0.03R | -0.04 | -0.07 | -0.05 / -0.15 |


## 4. Entry timing

Entering on a limit at 50% of the leg (the leg runs from where the move started to the confirmation close) with the same stop and a new 1.5R target. A trade is missed when price hits the old target or never comes back inside 48 hours. Default gates and fee cap of the base run.

| Style | Trades | Fill rate | Filled and resolved | Close entry gross (filled only) | Close entry net (filled only) | Pullback gross | Pullback net | Per signal net, close entry (all trades) | Per signal net, pullback (missed = 0) | Avg stop with pullback |
|---|---|---|---|---|---|---|---|---|---|---|
| Killzone sweep + CHoCH | 2789 | 75% | 2087 | -0.48 | -0.56 | -0.06 | -0.22 | -0.06 | -0.17 | 0.76% |
| Broken level retest | 2927 | 75% | 2204 | -0.43 | -0.53 | +0.04 | -0.15 | -0.05 | -0.11 | 0.61% |
| Killzone break and continue | 6556 | 76% | 4959 | -0.47 | -0.56 | -0.00 | -0.18 | -0.08 | -0.14 | 0.67% |
| Killzone breakout | 4048 | 77% | 3129 | -0.51 | -0.58 | -0.05 | -0.19 | -0.13 | -0.15 | 0.93% |


The filled-only columns look bad for the close entry because price only comes back to the 50% level in trades that later fail. The fair comparison is the last two columns, which spread the result over every signal.


## 5. Coins and months

Net R per coin at the default rules, all / older 70% / newer 30%.

| Coin | Killzone sweep + CHoCH | Broken level retest | Killzone break and continue | Killzone breakout |
|---|---|---|---|---|
| BTC | +0.09 (+0.03 / +0.28) n=120 | -0.31 (-0.35 / -0.21) n=147 | -0.28 (-0.29 / -0.25) n=323 | -0.16 (-0.15 / -0.18) n=168 |
| ETH | -0.13 (-0.13 / -0.15) n=172 | -0.08 (-0.09 / -0.05) n=190 | -0.10 (-0.12 / -0.01) n=409 | -0.25 (-0.27 / -0.18) n=243 |
| SOL | -0.14 (-0.16 / -0.06) n=177 | -0.10 (-0.07 / -0.16) n=204 | -0.09 (-0.13 / +0.01) n=460 | -0.12 (-0.10 / -0.20) n=269 |
| XRP | -0.03 (+0.04 / -0.38) n=210 | -0.19 (-0.27 / +0.06) n=174 | -0.11 (-0.14 / -0.03) n=421 | +0.04 (+0.10 / -0.18) n=229 |
| DOGE | -0.03 (-0.09 / +0.23) n=174 | -0.03 (+0.01 / -0.15) n=185 | -0.04 (-0.01 / -0.10) n=447 | -0.04 (-0.02 / -0.11) n=289 |
| LTC | -0.13 (-0.15 / -0.07) n=191 | -0.01 (+0.02 / -0.09) n=165 | -0.11 (-0.11 / -0.11) n=385 | -0.27 (-0.25 / -0.34) n=223 |
| ADA | -0.14 (-0.12 / -0.21) n=238 | +0.07 (+0.11 / -0.03) n=217 | +0.04 (+0.05 / +0.02) n=483 | -0.06 (-0.06 / -0.06) n=278 |
| ALGO | +0.04 (+0.04 / +0.04) n=188 | +0.03 (-0.04 / +0.27) n=210 | -0.05 (-0.06 / -0.01) n=479 | -0.15 (-0.15 / -0.15) n=318 |
| BNB | -0.18 (-0.23 / -0.01) n=117 | -0.07 (-0.02 / -0.20) n=108 | -0.08 (-0.08 / -0.10) n=273 | -0.21 (-0.22 / -0.17) n=191 |
| DOT | -0.09 (-0.06 / -0.18) n=197 | +0.03 (+0.04 / +0.02) n=201 | -0.14 (-0.14 / -0.17) n=435 | -0.12 (-0.15 / -0.05) n=287 |
| JUP | -0.09 (-0.06 / -0.19) n=214 | -0.09 (-0.01 / -0.36) n=220 | -0.08 (-0.03 / -0.22) n=507 | -0.05 (-0.04 / -0.07) n=320 |
| ATOM | -0.10 (-0.20 / +0.23) n=199 | +0.06 (+0.03 / +0.13) n=217 | +0.03 (+0.10 / -0.15) n=451 | -0.17 (-0.21 / -0.04) n=272 |
| CRV | +0.08 (+0.11 / +0.01) n=217 | -0.11 (-0.10 / -0.17) n=236 | -0.20 (-0.19 / -0.23) n=516 | -0.22 (-0.15 / -0.41) n=357 |
| LINK | +0.02 (+0.02 / -0.02) n=188 | -0.01 (-0.01 / -0.04) n=224 | -0.08 (-0.08 / -0.07) n=452 | -0.15 (-0.11 / -0.27) n=259 |
| JTO | -0.06 (-0.08 / -0.03) n=187 | -0.05 (+0.03 / -0.24) n=229 | -0.02 (+0.01 / -0.09) n=515 | -0.05 (-0.06 / -0.02) n=345 |


Coins net positive in both halves (at least 30 trades): Killzone sweep + CHoCH: BTC, ALGO, CRV; Broken level retest: DOT, ATOM; Killzone break and continue: ADA; Killzone breakout: none. With 15 coins and two halves, about 4 of 15 coins would be positive in both halves by luck alone if there were no edge.

| Style | Months | Months with net R above 0 | Older months positive | Newer months positive | Best month (sum R) | Worst month (sum R) |
|---|---|---|---|---|---|---|
| Killzone sweep + CHoCH | 24 | 7 of 24 | 6 of 16 | 1 of 8 | +34.79R | -51.84R |
| Broken level retest | 24 | 8 of 24 | 5 of 16 | 3 of 8 | +21.68R | -42.84R |
| Killzone break and continue | 24 | 7 of 24 | 6 of 16 | 1 of 8 | +62.58R | -81.17R |
| Killzone breakout | 24 | 2 of 24 | 2 of 16 | 0 of 8 | +4.37R | -94.48R |


## 6. Killzone scenario x Nexus features

Every trade is the first confirmation of each killzone with no gate, and only trades whose stop is wide enough for the 0.15R fee cap at 0.05%. The real engine can still take a later confirmation in the same killzone when the first one is gated out, so its trade counts are higher. The columns say how the trades did when the Nexus feature was with or against the trade at the entry candle. A condition counts as **holding** when net R is above 0 in both the older 70% and the newer 30% with at least 100 trades in each half.


### Killzone sweep + CHoCH

| Nexus feature | Trades | Win rate | Gross R | Net R | Older net (n) | Newer net (n) |  |
|---|---|---|---|---|---|---|---|
| Daily swing with the trade | 3682 | 39% | -0.02 | -0.11 | -0.11 (2791) | -0.11 (891) |  |
| Daily swing against the trade | 3843 | 38% | -0.05 | -0.14 | -0.13 (2975) | -0.16 (868) |  |
| 4H swing with the trade | 3637 | 38% | -0.06 | -0.15 | -0.14 (2762) | -0.16 (875) |  |
| 4H swing against the trade | 3888 | 39% | -0.01 | -0.10 | -0.09 (3004) | -0.10 (884) |  |
| 1H swing with the trade | 3345 | 39% | -0.01 | -0.10 | -0.10 (2556) | -0.11 (789) |  |
| 1H swing against the trade | 4180 | 38% | -0.06 | -0.14 | -0.13 (3210) | -0.15 (970) |  |
| 4H internal with the trade | 3536 | 39% | -0.02 | -0.11 | -0.09 (2740) | -0.15 (796) |  |
| 4H internal against the trade | 3989 | 38% | -0.05 | -0.13 | -0.14 (3026) | -0.12 (963) |  |
| 1H internal with the trade | 1971 | 38% | -0.05 | -0.13 | -0.13 (1477) | -0.14 (494) |  |
| 1H internal against the trade | 5554 | 39% | -0.03 | -0.12 | -0.11 (4289) | -0.13 (1265) |  |
| 15m internal with the trade | 2786 | 40% | +0.00 | -0.08 | -0.08 (2142) | -0.05 (644) |  |
| 15m internal against the trade | 4739 | 38% | -0.06 | -0.15 | -0.14 (3624) | -0.18 (1115) |  |
| 5m internal with the trade | 7459 | 39% | -0.04 | -0.12 | -0.12 (5723) | -0.13 (1736) |  |
| 5m internal against the trade | 66 | 42% | +0.06 | -0.03 | -0.04 (43) | -0.01 (23) |  |
| 15m EMA with the trade | 835 | 40% | -0.00 | -0.07 | -0.09 (639) | -0.00 (196) |  |
| 15m EMA against the trade | 3300 | 38% | -0.05 | -0.14 | -0.15 (2540) | -0.12 (760) |  |
| 5m EMA with the trade | 4271 | 39% | -0.02 | -0.10 | -0.09 (3254) | -0.15 (1017) |  |
| 4H EMA with the trade | 2273 | 38% | -0.05 | -0.14 | -0.13 (1747) | -0.15 (526) |  |
| 4H EMA against the trade | 3354 | 39% | -0.03 | -0.11 | -0.12 (2550) | -0.09 (804) |  |
| 15m EMA at the killzone start with the trade | 817 | 41% | +0.03 | -0.05 | -0.03 (621) | -0.09 (196) |  |
| 15m EMA at the killzone start against the trade | 4677 | 38% | -0.04 | -0.13 | -0.12 (3515) | -0.14 (1162) |  |
| Daily, 4H and 1H swing all with the trade | 1370 | 38% | -0.04 | -0.13 | -0.11 (1081) | -0.18 (289) |  |
| Daily, 4H and 1H swing all against the trade | 1762 | 37% | -0.07 | -0.15 | -0.13 (1417) | -0.21 (345) |  |


Killzone, direction and scenario alone:

| Condition | Trades | Win rate | Gross R | Net R | Older net (n) | Newer net (n) |  |
|---|---|---|---|---|---|---|---|
| London | 2398 | 37% | -0.07 | -0.16 | -0.17 (1808) | -0.13 (590) |  |
| NY AM | 2735 | 39% | -0.02 | -0.10 | -0.09 (2122) | -0.14 (613) |  |
| NY PM | 2392 | 39% | -0.02 | -0.11 | -0.10 (1836) | -0.13 (556) |  |
| long | 3886 | 38% | -0.05 | -0.14 | -0.16 (2937) | -0.08 (949) |  |
| short | 3639 | 39% | -0.02 | -0.10 | -0.08 (2829) | -0.19 (810) |  |
| 15m confirm | 1964 | 41% | +0.03 | -0.05 | -0.05 (1498) | -0.05 (466) |  |
| killzone swept low, back inside | 2572 | 38% | -0.04 | -0.12 | -0.13 (1927) | -0.12 (645) |  |
| killzone swept high, back inside | 2513 | 40% | -0.00 | -0.09 | -0.06 (1949) | -0.18 (564) |  |
| killzone broke low, holding | 783 | 35% | -0.12 | -0.21 | -0.29 (573) | +0.01 (210) |  |
| killzone broke high, holding | 653 | 37% | -0.08 | -0.17 | -0.13 (496) | -0.29 (157) |  |
| killzone both sides | 648 | 40% | -0.00 | -0.07 | -0.08 (519) | -0.03 (129) |  |


Pairs of a killzone or scenario with one Nexus feature (only pairs that hold in both halves are listed):

None held.


### Broken level retest

| Nexus feature | Trades | Win rate | Gross R | Net R | Older net (n) | Newer net (n) |  |
|---|---|---|---|---|---|---|---|
| Daily swing with the trade | 2939 | 43% | +0.07 | -0.02 | -0.00 (2277) | -0.09 (662) |  |
| Daily swing against the trade | 2903 | 41% | +0.02 | -0.07 | -0.05 (2251) | -0.17 (652) |  |
| 4H swing with the trade | 2939 | 43% | +0.07 | -0.02 | -0.02 (2304) | -0.03 (635) |  |
| 4H swing against the trade | 2903 | 41% | +0.02 | -0.08 | -0.03 (2224) | -0.22 (679) |  |
| 1H swing with the trade | 3355 | 43% | +0.07 | -0.03 | -0.01 (2616) | -0.08 (739) |  |
| 1H swing against the trade | 2487 | 41% | +0.02 | -0.08 | -0.05 (1912) | -0.19 (575) |  |
| 4H internal with the trade | 3234 | 43% | +0.08 | -0.01 | -0.00 (2521) | -0.06 (713) |  |
| 4H internal against the trade | 2608 | 40% | +0.00 | -0.09 | -0.06 (2007) | -0.21 (601) |  |
| 1H internal with the trade | 4485 | 42% | +0.06 | -0.04 | -0.02 (3482) | -0.11 (1003) |  |
| 1H internal against the trade | 1357 | 41% | +0.02 | -0.08 | -0.05 (1046) | -0.19 (311) |  |
| 15m internal with the trade | 4480 | 41% | +0.03 | -0.06 | -0.03 (3462) | -0.16 (1018) |  |
| 15m internal against the trade | 1362 | 44% | +0.09 | -0.00 | -0.00 (1066) | -0.02 (296) |  |
| 5m internal with the trade | 5801 | 42% | +0.05 | -0.05 | -0.02 (4506) | -0.12 (1295) |  |
| 15m EMA with the trade | 4727 | 42% | +0.04 | -0.05 | -0.03 (3648) | -0.13 (1079) |  |
| 15m EMA against the trade | 248 | 44% | +0.10 | +0.00 | +0.00 (199) | +0.02 (49) |  |
| 5m EMA with the trade | 4986 | 42% | +0.04 | -0.05 | -0.03 (3841) | -0.12 (1145) |  |
| 4H EMA with the trade | 2635 | 42% | +0.06 | -0.04 | -0.02 (2047) | -0.08 (588) |  |
| 4H EMA against the trade | 1719 | 42% | +0.06 | -0.04 | -0.02 (1307) | -0.11 (412) |  |
| 15m EMA at the killzone start with the trade | 3590 | 42% | +0.05 | -0.05 | -0.02 (2713) | -0.16 (877) |  |
| 15m EMA at the killzone start against the trade | 607 | 42% | +0.04 | -0.05 | -0.05 (471) | -0.05 (136) |  |
| Daily, 4H and 1H swing all with the trade | 1398 | 44% | +0.09 | +0.00 | -0.01 (1115) | +0.06 (283) |  |
| Daily, 4H and 1H swing all against the trade | 1073 | 40% | -0.01 | -0.11 | -0.06 (844) | -0.28 (229) |  |


Killzone, direction and scenario alone:

| Condition | Trades | Win rate | Gross R | Net R | Older net (n) | Newer net (n) |  |
|---|---|---|---|---|---|---|---|
| London | 1728 | 42% | +0.04 | -0.06 | -0.01 (1339) | -0.22 (389) |  |
| NY AM | 2153 | 43% | +0.08 | -0.01 | +0.00 (1664) | -0.06 (489) |  |
| NY PM | 1961 | 41% | +0.01 | -0.08 | -0.07 (1525) | -0.13 (436) |  |
| long | 2864 | 42% | +0.04 | -0.06 | -0.05 (2198) | -0.08 (666) |  |
| short | 2978 | 42% | +0.06 | -0.04 | -0.00 (2330) | -0.18 (648) |  |
| 15m confirm | 858 | 41% | +0.04 | -0.06 | +0.00 (662) | -0.26 (196) |  |
| killzone swept low, back inside | 651 | 41% | +0.02 | -0.08 | -0.05 (509) | -0.21 (142) |  |
| killzone swept high, back inside | 655 | 44% | +0.10 | -0.00 | -0.00 (529) | -0.01 (126) |  |
| killzone broke low, holding | 2044 | 42% | +0.06 | -0.04 | -0.00 (1584) | -0.17 (460) |  |
| killzone broke high, holding | 1955 | 40% | +0.01 | -0.09 | -0.07 (1462) | -0.13 (493) |  |
| killzone both sides | 482 | 46% | +0.15 | +0.06 | +0.07 (397) | +0.05 (85) |  |


Pairs of a killzone or scenario with one Nexus feature (only pairs that hold in both halves are listed):

| Condition | Trades | Win rate | Gross R | Net R | Older net (n) | Newer net (n) |  |
|---|---|---|---|---|---|---|---|
| killzone broke low, holding and Daily, 4H and 1H swing all with the trade | 524 | 48% | +0.20 | +0.10 | +0.13 (424) | +0.00 (100) | **holds** |


### Killzone break and continue

| Nexus feature | Trades | Win rate | Gross R | Net R | Older net (n) | Newer net (n) |  |
|---|---|---|---|---|---|---|---|
| Daily swing with the trade | 5962 | 41% | +0.02 | -0.07 | -0.06 (4565) | -0.11 (1397) |  |
| Daily swing against the trade | 5799 | 40% | +0.00 | -0.09 | -0.08 (4410) | -0.13 (1389) |  |
| 4H swing with the trade | 6038 | 40% | +0.01 | -0.08 | -0.07 (4635) | -0.10 (1403) |  |
| 4H swing against the trade | 5723 | 40% | +0.01 | -0.08 | -0.06 (4340) | -0.14 (1383) |  |
| 1H swing with the trade | 7120 | 41% | +0.03 | -0.06 | -0.05 (5411) | -0.08 (1709) |  |
| 1H swing against the trade | 4641 | 39% | -0.03 | -0.12 | -0.10 (3564) | -0.18 (1077) |  |
| 4H internal with the trade | 6678 | 41% | +0.04 | -0.05 | -0.04 (5063) | -0.10 (1615) |  |
| 4H internal against the trade | 5083 | 39% | -0.03 | -0.12 | -0.11 (3912) | -0.15 (1171) |  |
| 1H internal with the trade | 9445 | 41% | +0.01 | -0.08 | -0.06 (7219) | -0.11 (2226) |  |
| 1H internal against the trade | 2316 | 40% | -0.01 | -0.10 | -0.09 (1756) | -0.15 (560) |  |
| 15m internal with the trade | 9795 | 40% | -0.01 | -0.10 | -0.08 (7464) | -0.13 (2331) |  |
| 15m internal against the trade | 1966 | 43% | +0.08 | -0.01 | +0.01 (1511) | -0.05 (455) |  |
| 5m internal with the trade | 11671 | 40% | +0.01 | -0.08 | -0.07 (8921) | -0.12 (2750) |  |
| 5m internal against the trade | 90 | 32% | -0.19 | -0.29 | -0.21 (54) | -0.40 (36) |  |
| 15m EMA with the trade | 10160 | 40% | +0.00 | -0.09 | -0.08 (7736) | -0.12 (2424) |  |
| 15m EMA against the trade | 280 | 46% | +0.15 | +0.06 | +0.03 (215) | +0.17 (65) |  |
| 5m EMA with the trade | 10514 | 40% | -0.00 | -0.09 | -0.08 (7992) | -0.13 (2522) |  |
| 4H EMA with the trade | 5499 | 41% | +0.03 | -0.06 | -0.04 (4170) | -0.12 (1329) |  |
| 4H EMA against the trade | 3131 | 40% | +0.00 | -0.08 | -0.08 (2389) | -0.09 (742) |  |
| 15m EMA at the killzone start with the trade | 8095 | 40% | +0.00 | -0.09 | -0.08 (6095) | -0.12 (2000) |  |
| 15m EMA at the killzone start against the trade | 911 | 40% | +0.01 | -0.08 | -0.07 (694) | -0.09 (217) |  |
| Daily, 4H and 1H swing all with the trade | 2912 | 41% | +0.03 | -0.06 | -0.06 (2306) | -0.06 (606) |  |
| Daily, 4H and 1H swing all against the trade | 1973 | 39% | -0.03 | -0.12 | -0.09 (1575) | -0.25 (398) |  |


Killzone, direction and scenario alone:

| Condition | Trades | Win rate | Gross R | Net R | Older net (n) | Newer net (n) |  |
|---|---|---|---|---|---|---|---|
| London | 3213 | 40% | -0.00 | -0.10 | -0.08 (2470) | -0.17 (743) |  |
| NY AM | 4429 | 41% | +0.03 | -0.05 | -0.04 (3322) | -0.08 (1107) |  |
| NY PM | 4119 | 40% | -0.01 | -0.10 | -0.09 (3183) | -0.13 (936) |  |
| long | 5728 | 40% | -0.01 | -0.10 | -0.11 (4337) | -0.05 (1391) |  |
| short | 6033 | 41% | +0.02 | -0.07 | -0.03 (4638) | -0.19 (1395) |  |
| 15m confirm | 1556 | 39% | -0.03 | -0.11 | -0.09 (1140) | -0.18 (416) |  |
| killzone swept low, back inside | 861 | 40% | +0.00 | -0.09 | -0.04 (665) | -0.27 (196) |  |
| killzone swept high, back inside | 867 | 42% | +0.05 | -0.04 | -0.04 (688) | -0.07 (179) |  |
| killzone broke low, holding | 4523 | 41% | +0.02 | -0.07 | -0.05 (3457) | -0.16 (1066) |  |
| killzone broke high, holding | 4326 | 40% | -0.01 | -0.10 | -0.12 (3235) | -0.05 (1091) |  |
| killzone both sides | 651 | 40% | +0.01 | -0.06 | -0.06 (525) | -0.07 (126) |  |


Pairs of a killzone or scenario with one Nexus feature (only pairs that hold in both halves are listed):

None held.


### Killzone breakout

| Nexus feature | Trades | Win rate | Gross R | Net R | Older net (n) | Newer net (n) |  |
|---|---|---|---|---|---|---|---|
| Daily swing with the trade | 4234 | 38% | -0.04 | -0.12 | -0.14 (3264) | -0.08 (970) |  |
| Daily swing against the trade | 4003 | 40% | -0.00 | -0.08 | -0.07 (2983) | -0.13 (1020) |  |
| 4H swing with the trade | 4302 | 39% | -0.03 | -0.11 | -0.11 (3288) | -0.11 (1014) |  |
| 4H swing against the trade | 3935 | 39% | -0.01 | -0.10 | -0.10 (2959) | -0.10 (976) |  |
| 1H swing with the trade | 5154 | 39% | -0.01 | -0.09 | -0.08 (3855) | -0.12 (1299) |  |
| 1H swing against the trade | 3083 | 39% | -0.04 | -0.12 | -0.13 (2392) | -0.09 (691) |  |
| 4H internal with the trade | 4760 | 40% | -0.01 | -0.09 | -0.09 (3577) | -0.08 (1183) |  |
| 4H internal against the trade | 3477 | 39% | -0.04 | -0.12 | -0.12 (2670) | -0.14 (807) |  |
| 1H internal with the trade | 6909 | 40% | -0.01 | -0.09 | -0.09 (5266) | -0.08 (1643) |  |
| 1H internal against the trade | 1328 | 37% | -0.08 | -0.18 | -0.16 (981) | -0.21 (347) |  |
| 15m internal with the trade | 7669 | 39% | -0.03 | -0.11 | -0.11 (5801) | -0.11 (1868) |  |
| 15m internal against the trade | 568 | 44% | +0.10 | +0.01 | +0.02 (446) | -0.03 (122) |  |
| 5m internal with the trade | 6591 | 38% | -0.04 | -0.12 | -0.11 (4968) | -0.14 (1623) |  |
| 5m internal against the trade | 1646 | 42% | +0.04 | -0.04 | -0.07 (1279) | +0.06 (367) |  |
| 15m EMA with the trade | 7557 | 39% | -0.03 | -0.12 | -0.11 (5716) | -0.14 (1841) |  |
| 5m EMA with the trade | 6222 | 39% | -0.02 | -0.10 | -0.10 (4689) | -0.12 (1533) |  |
| 5m EMA against the trade | 513 | 46% | +0.14 | +0.05 | -0.02 (394) | +0.29 (119) |  |
| 4H EMA with the trade | 3957 | 41% | +0.02 | -0.06 | -0.05 (2936) | -0.11 (1021) |  |
| 4H EMA against the trade | 2067 | 37% | -0.06 | -0.15 | -0.16 (1631) | -0.11 (436) |  |
| 15m EMA at the killzone start with the trade | 6707 | 38% | -0.05 | -0.13 | -0.13 (5023) | -0.12 (1684) |  |
| 15m EMA at the killzone start against the trade | 389 | 39% | -0.02 | -0.12 | -0.10 (318) | -0.23 (71) |  |
| Daily, 4H and 1H swing all with the trade | 2145 | 39% | -0.03 | -0.11 | -0.11 (1703) | -0.10 (442) |  |
| Daily, 4H and 1H swing all against the trade | 1349 | 39% | -0.03 | -0.11 | -0.10 (1080) | -0.17 (269) |  |


Killzone, direction and scenario alone:

| Condition | Trades | Win rate | Gross R | Net R | Older net (n) | Newer net (n) |  |
|---|---|---|---|---|---|---|---|
| London | 1687 | 40% | +0.01 | -0.08 | -0.06 (1297) | -0.15 (390) |  |
| NY AM | 3542 | 40% | +0.01 | -0.07 | -0.07 (2627) | -0.09 (915) |  |
| NY PM | 3008 | 37% | -0.07 | -0.15 | -0.17 (2323) | -0.10 (685) |  |
| long | 3987 | 38% | -0.05 | -0.13 | -0.12 (2962) | -0.15 (1025) |  |
| short | 4250 | 40% | +0.00 | -0.08 | -0.09 (3285) | -0.05 (965) |  |
| 15m confirm | 8237 | 39% | -0.02 | -0.10 | -0.10 (6247) | -0.11 (1990) |  |
| killzone broke low, holding | 4086 | 40% | -0.00 | -0.09 | -0.10 (3136) | -0.05 (950) |  |
| killzone broke high, holding | 3821 | 38% | -0.04 | -0.12 | -0.12 (2824) | -0.14 (997) |  |
| killzone both sides | 330 | 39% | -0.02 | -0.11 | -0.05 (287) | -0.52 (43) |  |


Pairs of a killzone or scenario with one Nexus feature (only pairs that hold in both halves are listed):

None held.


### Everything that held in both halves

| Style | Condition | Trades | Net R | Older net | Newer net |
|---|---|---|---|---|---|
| Broken level retest | killzone broke low, holding and Daily, 4H and 1H swing all with the trade | 524 | +0.10 | +0.13 | +0.00 |


362 conditions were tested across the styles and 1 held in both halves. Many of the conditions are the same trades seen through different filters, so they are not independent tests. With an average result near -0.08R, passing both halves is rare, so 1 of 362 is what a no-edge world also gives. A condition that passes still has to be confirmed on new data, for example the journal.
