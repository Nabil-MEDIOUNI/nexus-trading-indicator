# The random entry baseline

Built 2026-10-27 05:38 Berlin (00:38 New York) by `random.js` (SPEC section 5, item s2.6), commit 72924f8, seed 20261026. The data: `%LOCALAPPDATA%/nexus-cockpit/research/concepts/learning/random.json`.

## What was played

100,000 random 5m closes of the learning set (2022-04-25 to 2026-04-25 UTC) over the 15 coins, spread by each coin's 5m candle count, every close inside one of the ten windows (0 outside). Each close is played long and short: a market entry at the next 1m open, the stop one tick past the extreme of the 15 minutes before the close, the targets 1.2R, 1.5R, 2R, 2.5R and 3R on the 1m candles, the same play as `touches.js` (its `playOne` and `resolve`). With touch fills the target counts when price touches it, with real fills when price trades through it by one tick. The stop counts on a touch, and a minute touching both is the stop. That makes 200,000 plays. The standard error is sqrt(p (1 minus p) / n) on the plays with a result.

## In all

| Target | Plays with a result | Break even | Touch fills | Real fills | Touch minus real (points) | Touch against break even (standard errors) | R per play, real fills, the stop at its price | R per play, real fills, the stop at its fill | Losses past 2R |
|---|---|---|---|---|---|---|---|---|---|
| 1.2R | 175,283 | 45.45% | 46.35% ± 0.12 | 45.71% ± 0.12 | 0.65 | 7.55 | 0.006 | -0.819 | 5,264 |
| 1.5R | 175,283 | 40.00% | 42.49% ± 0.12 | 41.95% ± 0.12 | 0.53 | 21.05 | 0.049 | -0.781 | 5,494 |
| 2R | 175,283 | 33.33% | 37.41% ± 0.12 | 36.95% ± 0.12 | 0.46 | 35.24 | 0.108 | -0.729 | 5,817 |
| 2.5R | 175,283 | 28.57% | 33.37% ± 0.11 | 33.04% ± 0.11 | 0.34 | 42.64 | 0.156 | -0.688 | 6,081 |
| 3R | 175,283 | 25.00% | 30.31% ± 0.11 | 30.02% ± 0.11 | 0.29 | 48.39 | 0.201 | -0.649 | 6,322 |

The stop fills at the worse of its price and the open of the stop minute. Losses past 2R come from a stop minute opening far past a stop a few ticks from the fill, so the R per play with the stop at its fill is pulled down by 5,494 losses of 101,749 at 1.5R. The win rate is what this baseline measures.

## Per window, touch fills then real fills

| Window | Plays at 1.5R | 1.2R touch, real | 1.5R touch, real | 2R touch, real | 2.5R touch, real | 3R touch, real |
|---|---|---|---|---|---|---|
| Asia | 29,167 | 46.37%, 45.73% | 42.39%, 41.86% | 37.48%, 37.03% | 33.48%, 33.17% | 30.60%, 30.27% |
| Gap | 14,035 | 45.79%, 45.20% | 42.20%, 41.72% | 37.35%, 36.99% | 33.43%, 33.01% | 30.50%, 30.15% |
| London | 20,972 | 46.47%, 45.72% | 42.71%, 42.16% | 37.76%, 37.30% | 33.82%, 33.48% | 30.87%, 30.57% |
| AfterLondon | 32,154 | 46.73%, 46.12% | 42.96%, 42.38% | 37.65%, 37.14% | 33.66%, 33.35% | 30.54%, 30.28% |
| NYAM | 11,535 | 46.12%, 45.47% | 42.13%, 41.66% | 36.99%, 36.65% | 33.12%, 32.85% | 29.90%, 29.61% |
| BeforeLunch | 7,629 | 45.80%, 45.25% | 41.96%, 41.50% | 36.57%, 36.19% | 32.38%, 32.05% | 29.18%, 28.94% |
| Lunch | 7,734 | 45.31%, 44.83% | 41.23%, 40.72% | 36.00%, 35.56% | 32.05%, 31.61% | 28.72%, 28.48% |
| BeforePM | 3,692 | 45.83%, 45.18% | 42.28%, 41.60% | 36.32%, 35.89% | 32.26%, 31.91% | 29.09%, 28.76% |
| NYPM | 19,163 | 46.22%, 45.53% | 42.29%, 41.73% | 37.33%, 36.83% | 33.17%, 32.78% | 29.97%, 29.74% |
| AfterPM | 29,202 | 46.78%, 46.10% | 42.80%, 42.29% | 37.77%, 37.30% | 33.58%, 33.27% | 30.55%, 30.22% |

The break even rates: 1.2R 45.45%, 1.5R 40.00%, 2R 33.33%, 2.5R 28.57%, 3R 25.00%. One standard error per window at 1.5R is about 0.81 points at most.

## Per side and on your trades

| Plays | Plays at 1.5R | 1.2R touch, real | 1.5R touch, real | 2R touch, real | 2.5R touch, real | 3R touch, real |
|---|---|---|---|---|---|---|
| Long | 87,632 | 46.63%, 45.97% | 42.60%, 42.08% | 37.35%, 36.91% | 33.30%, 32.98% | 30.19%, 29.91% |
| Short | 87,651 | 46.08%, 45.44% | 42.37%, 41.82% | 37.46%, 36.99% | 33.45%, 33.09% | 30.44%, 30.13% |
| Your trades (06:00 to 24:00 Berlin, stop within 3 percent) | 131,190 | 46.33%, 45.68% | 42.50%, 41.96% | 37.40%, 36.94% | 33.36%, 33.01% | 30.26%, 29.99% |

## Per coin at 1.5R

| Coin | Closes drawn | Plays with a result | Touch fills | Real fills |
|---|---|---|---|---|
| BTC | 8,500 | 16,695 | 43.26% | 43.21% |
| ETH | 8,495 | 16,230 | 42.91% | 42.84% |
| SOL | 8,431 | 15,981 | 40.94% | 39.71% |
| XRP | 8,263 | 14,935 | 42.03% | 41.87% |
| DOGE | 8,199 | 14,522 | 42.09% | 42.08% |
| LTC | 8,403 | 15,165 | 41.23% | 39.91% |
| ADA | 8,163 | 14,186 | 43.09% | 43.07% |
| ALGO | 6,905 | 10,925 | 43.15% | 42.73% |
| BNB | 1,888 | 3,139 | 41.80% | 41.61% |
| DOT | 8,149 | 14,269 | 43.05% | 42.88% |
| JUP | 3,188 | 4,657 | 44.28% | 44.08% |
| ATOM | 7,083 | 11,174 | 43.49% | 43.38% |
| CRV | 4,811 | 8,070 | 40.24% | 35.39% |
| LINK | 7,837 | 13,115 | 43.14% | 43.13% |
| JTO | 1,685 | 2,220 | 44.50% | 44.50% |

Plays without a result at 1.5R: 24,716 the stop on the wrong side of the entry, 1 unresolved within 30 days of candles.

## The second count

`random_check.py` works every play out again from the definition alone (numpy, none of random.js or touches.js) on the same drawn closes: 450 counts compared (per coin, side and target the plays with a result, the real wins and the touch wins), 1 differ, 0 ticks differ. The one is CRV long at 1.2R with touch fills, 1,654 in random.js against 1,653 in the recount. Since the stop is no longer rounded (rules.md 2026-10-27 05:05) a CRV stop sits on the coin's finer price step of 0.0001, so at 1.2R a best price can miss the target by exactly 0.02 ticks, the tolerance both counts allow, and float noise decides on which side it falls. Ten CRV plays sit on that edge and one falls differently. Before the change the recount agreed on 450 of 450, and the 1.5R numbers are unchanged to the hundredth: 41.95% with real fills and 42.49% with touch fills before and after, on 175,263 plays then and 175,283 now.

## The tick

The tick is the smallest price step of the set's first month (touches.js `tickOf`). CRV trades on 0.0001 in the set's last month against its tick of 0.001: on such a coin a stop sits one coarse tick past the extreme, never rounded to a grid (rules.md 2026-10-27 05:05). touches.js reads the tick and builds the stop the same way.

## The verdict

The bar: at touch fills the win rate sits within two standard errors of break even, every target, in all. It fails on 1.2R, 1.5R, 2R, 2.5R, 3R. At 1.2R touch fills won 46.35% against 45.45%, 7.55 standard errors. At 1.5R touch fills won 42.49% against 40.00%, 21.05 standard errors. At 2R touch fills won 37.41% against 33.33%, 35.24 standard errors. At 2.5R touch fills won 33.37% against 28.57%, 42.64 standard errors. At 3R touch fills won 30.31% against 25.00%, 48.39 standard errors.

What it means: random closes with this stop win more often than break even, by 0.90 points at 1.2R up to 5.31 at 3R with touch fills, in 10 of 10 windows, on both sides and on 12 of 15 coins at 1.5R with real fills. 24,716 plays of 200,000 (12.36%) are left out because the next 1m open already sat past the stop, a choice this bar does not see. So break even is not the ground a cell is read against: a cell of the map is read against the random win rate at its target (rules.md, the random entry baseline, 3 points above it).

The deciding number for the map: at 1.5R with real fills random entries won 41.95% ± 0.12 on 175,283 plays, the break even is 40.00%. Real fills cost 0.53 points against touch fills at 1.5R.

Read with care: the long and the short of the same close share their minutes, and closes of one coin a few minutes apart overlap, so the plays are not fully independent and the true standard error is somewhat larger than the one shown.
