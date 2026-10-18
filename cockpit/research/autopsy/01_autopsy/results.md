# The autopsy of the losers (stage 1, D145)

Read from `trades.csv` (3169 Found trades of 2022-10-17 to 2026-10-16, each with the master dataset's row at its confirmation candle, the 15m, 1H and 4H reads, the path to the target and, for the second round's trades, the 35 features of the confirmation). Rules: `00_rules.md`. Written by `autopsy.py`, nothing edited by hand.

## How to read it

Each setup's trades are split by every feature Nexus showed at the entry. A condition passes A1 to A3 when the setup with it has at least 120 trades at 60 percent, each of the 4 years at 60 percent on at least 15 trades, and both coin groups at 55 percent. The years are year 1 2022-10-17 to 2023-10-17, year 2 to 2024-10-16, year 3 to 2025-10-16, year 4 to 2026-10-16. The random baseline (A4) is read in stage 3 on the rerun of each candidate.

## The trader's own London setup (every variant together)

46 trades, 100% won, +1.50R a trade. By year: year 1 0 at -, year 2 0 at -, year 3 0 at -, year 4 46 at 100%.

The buckets that lift the win rate most (at least 30 trades), then the ones that sink it most:

| Condition | Trades | Won | R a trade | Years | Judge |
|---|---|---|---|---|---|
| emaState = 0 | 44 | 100% | +1.50 | - - - 100% | 44 trades |
| ema_5m = 0 | 44 | 100% | +1.50 | - - - 100% | 44 trades |
| srInside_1h = 0 | 40 | 100% | +1.50 | - - - 100% | 40 trades |
| sw_1w = -1 | 39 | 100% | +1.50 | - - - 100% | 39 trades |
| inZoneKind = 1 | 38 | 100% | +1.50 | - - - 100% | 38 trades |
| srInside_4h = 0 | 37 | 100% | +1.50 | - - - 100% | 37 trades |
| in_1w = -1 | 36 | 100% | +1.50 | - - - 100% | 36 trades |
| srInside_15m = 0 | 35 | 100% | +1.50 | - - - 100% | 35 trades |
| ema_1w = -1 | 34 | 100% | +1.50 | - - - 100% | 34 trades |
| chochAge_1d <= 11 | 33 | 100% | +1.50 | - - - 100% | 33 trades |
| minIntoWindow <= 90 | 33 | 100% | +1.50 | - - - 100% | 33 trades |
| hourNY <= 3.5 | 33 | 100% | +1.50 | - - - 100% | 33 trades |
| ... | | | | | |
| rsi_4h > 44.38 | 30 | 100% | +1.50 | - - - 100% | 30 trades |
| atrPct_4h <= 2.051 | 30 | 100% | +1.50 | - - - 100% | 30 trades |
| atrPct_4h > 1.339 | 30 | 100% | +1.50 | - - - 100% | 30 trades |
| pathNearestR <= 0.3135 | 30 | 100% | +1.50 | - - - 100% | 30 trades |
| againstNearestR <= 0.1643 | 30 | 100% | +1.50 | - - - 100% | 30 trades |
| againstNearestR > 0.04607 | 30 | 100% | +1.50 | - - - 100% | 30 trades |

## NY AM: London high reversal, 5m FVG off the sweep, weekdays, 5m entry, stop past sweep, 1.5R

426 trades, 50% won, +0.23R a trade. By year: year 1 68 at 51%, year 2 99 at 52%, year 3 111 at 50%, year 4 148 at 47%.

The buckets that lift the win rate most (at least 30 trades), then the ones that sink it most:

| Condition | Trades | Won | R a trade | Years | Judge |
|---|---|---|---|---|---|
| f2_topDownAgainst = 1 | 48 | 69% | +0.71 | 67% 81% 53% 75% | 48 trades |
| chochAge_1h <= 3 | 169 | 65% | +0.61 | 70% 56% 65% 68% | year 2: 39 trades at 56 percent |
| obBelowSize_4h in (1.534, 2.746] | 134 | 60% | +0.48 | 65% 62% 62% 55% | year 4: 38 trades at 55 percent |
| asiaLowTaken = 1 | 227 | 59% | +0.46 | 62% 67% 55% 55% | 59 percent |
| f2_trendAgainst = 1 | 97 | 59% | +0.46 | 67% 65% 45% 65% | 97 trades |
| srInside_4h = 1 | 58 | 59% | +0.45 | 46% 47% 60% 81% | 58 trades |
| fvgBelowSize_own > 0.4161 | 142 | 58% | +0.45 | 50% 59% 60% 60% | 58 percent |
| pdhDist > 3.86 | 142 | 58% | +0.43 | 47% 57% 72% 55% | 58 percent |
| asiaLowDist > -0.9593 | 142 | 58% | +0.43 | 63% 77% 53% 46% | 58 percent |
| f2_premium = 0 | 169 | 57% | +0.42 | 57% 68% 61% 50% | 57 percent |
| fvgAboveSize_4h in (0.9088, 1.917] | 142 | 57% | +0.40 | 64% 50% 59% 57% | 57 percent |
| chochAge_4h <= 5 | 169 | 57% | +0.41 | 62% 58% 60% 50% | 57 percent |
| ... | | | | | |
| relVol_1h <= 1.044 | 142 | 40% | -0.00 | 57% 33% 42% 36% | 40 percent |
| liqAbove_1h <= 2.351 | 65 | 40% | -0.03 | 50% 30% 50% 34% | 65 trades |
| chochAge_1h > 3 | 257 | 40% | -0.02 | 37% 48% 43% 32% | 40 percent |
| asiaLowTaken = 0 | 199 | 39% | -0.03 | 36% 31% 45% 39% | 39 percent |
| chochAge_1h in (3, 10] | 124 | 38% | -0.08 | 33% 48% 41% 31% | 38 percent |
| liqAbove_15m > 1.314 | 53 | 36% | -0.11 | 40% 67% 44% 17% | 53 trades |

Two conditions together (the best singles paired, at least 120 trades):

| Conditions | Trades | Won | R a trade | Years | Judge |
|---|---|---|---|---|---|
| asiaLowTaken = 1 and asiaLowDist > -0.9593 | 130 | 58% | +0.42 | 65% 76% 53% 44% | 58 percent |
| kzBeforeDid = 1 and f2_refReversed = 1 | 134 | 55% | +0.35 | 67% 58% 54% 48% | 55 percent |

## NY AM: London high break, high taken before, late take, weekdays, 15m entry, stop past pullback, 1.5R

304 trades, 51% won, +0.27R a trade. By year: year 1 51 at 47%, year 2 89 at 52%, year 3 76 at 54%, year 4 88 at 50%.

The buckets that lift the win rate most (at least 30 trades), then the ones that sink it most:

| Condition | Trades | Won | R a trade | Years | Judge |
|---|---|---|---|---|---|
| minIntoWindow <= 30 | 122 | 62% | +0.56 | 60% 56% 50% 86% | year 2: 45 trades at 56 percent |
| hourNY <= 10 | 122 | 62% | +0.56 | 60% 56% 50% 86% | year 2: 45 trades at 56 percent |
| f2_firstHalf = 1 | 122 | 62% | +0.56 | 60% 56% 50% 86% | year 2: 45 trades at 56 percent |
| f2_clearPath = 1 | 49 | 61% | +0.53 | 70% 64% 69% 42% | 49 trades |
| weekday = 2 | 64 | 61% | +0.52 | 60% 44% 70% 68% | 64 trades |
| srBelow_1h <= -2.465 | 96 | 60% | +0.51 | 56% 61% 57% 65% | 96 trades |
| obBelow_1h > -1.292 | 101 | 60% | +0.51 | 53% 63% 70% 56% | 101 trades |
| againstNearestR in (0.2675, 0.67] | 101 | 60% | +0.51 | 55% 60% 79% 46% | 101 trades |
| ema_1h = -1 | 35 | 60% | +0.50 | 67% 60% 55% 62% | 35 trades |
| pdlDist <= -6.007 | 102 | 59% | +0.47 | 69% 68% 52% 44% | 102 trades |
| inZoneKind = 2 | 70 | 59% | +0.46 | 54% 53% 71% 57% | 70 trades |
| asiaHighTaken = 0 | 70 | 59% | +0.46 | 25% 67% 61% 62% | 70 trades |
| ... | | | | | |
| inZoneTf = 2 | 60 | 42% | +0.04 | 50% 43% 33% 47% | 60 trades |
| eqlDist_1h absent | 51 | 41% | +0.03 | 40% 50% 43% 37% | 51 trades |
| weekday = 1 | 55 | 40% | +0.00 | 17% 55% 43% 27% | 55 trades |
| ema_1h = 0 | 58 | 38% | -0.05 | 12% 33% 50% 44% | 58 trades |
| minIntoWindow in (30, 45] | 103 | 35% | -0.13 | 33% 40% 41% 30% | 103 trades |
| hourNY in (10, 10.25] | 103 | 35% | -0.13 | 33% 40% 41% 30% | 103 trades |

Two conditions together (the best singles paired, at least 120 trades):

| Conditions | Trades | Won | R a trade | Years | Judge |
|---|---|---|---|---|---|
| minIntoWindow <= 30 and hourNY <= 10 | 122 | 62% | +0.56 | 60% 56% 50% 86% | year 2: 45 trades at 56 percent |
| minIntoWindow <= 30 and f2_firstHalf = 1 | 122 | 62% | +0.56 | 60% 56% 50% 86% | year 2: 45 trades at 56 percent |
| hourNY <= 10 and f2_firstHalf = 1 | 122 | 62% | +0.56 | 60% 56% 50% 86% | year 2: 45 trades at 56 percent |

## London: Asia low break, low taken before, in a zone, with 4H internal, 15m entry, stop past 15m swing, 1.5R

300 trades, 51% won, +0.23R a trade. By year: year 1 95 at 47%, year 2 45 at 62%, year 3 76 at 45%, year 4 84 at 54%.

The buckets that lift the win rate most (at least 30 trades), then the ones that sink it most:

| Condition | Trades | Won | R a trade | Years | Judge |
|---|---|---|---|---|---|
| liqAbove_15m > 2.541 | 37 | 68% | +0.55 | 80% 75% 50% 69% | 37 trades |
| againstNearestR > 0.1484 | 100 | 64% | +0.52 | 69% 90% 59% 54% | 100 trades |
| eqlDist_own absent | 34 | 62% | +0.51 | 43% 100% 67% 62% | 34 trades |
| eqlDist_15m absent | 34 | 62% | +0.51 | 43% 100% 67% 62% | 34 trades |
| srBelow_15m <= -0.9123 | 65 | 62% | +0.46 | 58% 82% 52% 67% | 65 trades |
| weekday = 6 | 46 | 61% | +0.43 | 31% 100% 83% 65% | 46 trades |
| liqAbove_15m > 1.617 | 74 | 61% | +0.43 | 64% 86% 47% 61% | 74 trades |
| ema_4h = 1 | 43 | 60% | +0.48 | 57% 73% 64% 43% | 43 trades |
| atrPct in (0.2403, 0.3461] | 100 | 60% | +0.45 | 62% 50% 67% 55% | 100 trades |
| atrPct_15m in (0.2403, 0.3461] | 100 | 60% | +0.45 | 62% 50% 67% 55% | 100 trades |
| p4lTaken = 0 | 35 | 60% | +0.39 | 41% 80% 67% 86% | 35 trades |
| ema_1d = 1 | 62 | 60% | +0.44 | 88% 60% 43% 50% | 62 trades |
| ... | | | | | |
| atrPct_4h <= 1.623 | 100 | 41% | +0.02 | 38% 59% 36% 36% | 100 trades |
| liqAbove_15m <= 1.617 | 37 | 41% | +0.06 | 33% 80% 33% 36% | 37 trades |
| rsi_1h in (38.79, 44.67] | 100 | 40% | -0.00 | 36% 78% 30% 44% | 100 trades |
| againstNearestR <= 0.05749 | 100 | 40% | +0.04 | 26% 53% 38% 50% | 100 trades |
| ema_1h = 0 | 41 | 39% | +0.01 | 18% 50% 60% 50% | 41 trades |
| inZoneTf = 3 | 32 | 31% | -0.16 | 11% 80% 25% 30% | 32 trades |

## NY midday: NY AM high reversal, untouched before, 5m FVG off the sweep, weekends, 5m entry, stop past zone, 1.5R

284 trades, 52% won, +0.28R a trade. By year: year 1 54 at 69%, year 2 77 at 43%, year 3 83 at 51%, year 4 70 at 51%.

The buckets that lift the win rate most (at least 30 trades), then the ones that sink it most:

| Condition | Trades | Won | R a trade | Years | Judge |
|---|---|---|---|---|---|
| pwhDist in (4.259, 13.5] | 94 | 65% | +0.62 | 79% 59% 52% 69% | 94 trades |
| liqAbove_1h > 5.211 | 45 | 64% | +0.57 | 67% 54% 68% 71% | 45 trades |
| liqBelow_1h > -3.173 | 50 | 62% | +0.53 | 69% 50% 58% 70% | 50 trades |
| f2_takesP4 = 1 | 59 | 61% | +0.51 | 67% 53% 69% 56% | 59 trades |
| ema_1d = 0 | 74 | 61% | +0.50 | 83% 53% 56% 60% | 74 trades |
| liqAbove_1h > 2.108 | 89 | 61% | +0.47 | 74% 54% 71% 44% | 89 trades |
| srAbove_15m absent | 43 | 60% | +0.51 | 75% 38% 64% 62% | 43 trades |
| inZoneTf = 2 | 58 | 60% | +0.51 | 55% 50% 69% 67% | 58 trades |
| srAbove_4h > 4.973 | 83 | 60% | +0.46 | 71% 52% 65% 58% | 83 trades |
| fvgAbove_own > 0.3264 | 95 | 60% | +0.46 | 79% 50% 65% 50% | 95 trades |
| fvgAboveSize_own > 0.3113 | 95 | 60% | +0.47 | 67% 52% 68% 57% | 95 trades |
| nyamLowDist <= -0.9927 | 95 | 60% | +0.49 | 86% 48% 62% 61% | 95 trades |
| ... | | | | | |
| liqBelow_1h <= -6.383 | 50 | 42% | -0.02 | 67% 20% 53% 56% | 50 trades |
| liqAbove_15m <= 2.129 | 48 | 42% | +0.05 | 56% 43% 50% 29% | 48 trades |
| eqlDist_1h absent | 54 | 41% | -0.01 | 50% 43% 67% 29% | 54 trades |
| srAbove_1h absent | 32 | 38% | -0.06 | 67% 33% 44% 0% | 32 trades |
| srAbove_4h absent | 36 | 36% | -0.09 | 64% 31% 18% 0% | 36 trades |
| liqBelow_15m in (-2.707, -1.169] | 30 | 33% | -0.18 | 60% 25% 38% 23% | 30 trades |

## After London: London low break, untouched before, weekends, clear path, 5m entry, stop past pullback, 1.5R

260 trades, 51% won, +0.28R a trade. By year: year 1 58 at 47%, year 2 51 at 51%, year 3 80 at 52%, year 4 71 at 54%.

The buckets that lift the win rate most (at least 30 trades), then the ones that sink it most:

| Condition | Trades | Won | R a trade | Years | Judge |
|---|---|---|---|---|---|
| liqBelow_1h in (-4.783, -2.159] | 38 | 71% | +0.78 | 67% 80% 58% 86% | 38 trades |
| srInside_15m = 1 | 54 | 65% | +0.62 | 46% 73% 56% 92% | 54 trades |
| srBelow_1h in (-2.444, -0.9545] | 69 | 64% | +0.59 | 56% 67% 67% 65% | 69 trades |
| liqBelow_1h > -4.783 | 77 | 64% | +0.59 | 57% 60% 68% 71% | 77 trades |
| inZoneTf = 2 | 61 | 62% | +0.56 | 42% 50% 89% 60% | 61 trades |
| chochAge_4h in (5, 16] | 74 | 62% | +0.55 | 62% 67% 64% 50% | 74 trades |
| f2_lateTake = 0 | 42 | 62% | +0.55 | 54% 100% 64% 33% | 42 trades |
| srBelow_15m <= -1.219 | 67 | 61% | +0.53 | 42% 68% 61% 67% | 67 trades |
| f2_volLeg = 1 | 38 | 61% | +0.51 | 67% 67% 67% 45% | 38 trades |
| fvgBelow_1h > -0.7754 | 83 | 60% | +0.51 | 56% 67% 61% 60% | 83 trades |
| liqBelow_15m <= -0.7535 | 40 | 60% | +0.50 | 50% 83% 56% 64% | 40 trades |
| liqAbove_1h <= 2.994 | 40 | 60% | +0.50 | 59% 50% 50% 73% | 40 trades |
| ... | | | | | |
| pathNearestR in (1.343, 4.378] | 85 | 40% | +0.00 | 36% 50% 39% 39% | 85 trades |
| stopAtr in (0.2138, 1.595] | 86 | 40% | -0.01 | 40% 33% 33% 50% | 86 trades |
| targetAtr in (0.3207, 2.392] | 86 | 40% | -0.01 | 40% 33% 33% 50% | 86 trades |
| obBelow_4h absent | 31 | 39% | -0.03 | 100% 33% 36% 38% | 31 trades |
| obBelowSize_4h absent | 31 | 39% | -0.03 | 100% 33% 36% 38% | 31 trades |
| f2_trendAgainst = 1 | 59 | 36% | -0.11 | 45% 27% 32% 43% | 59 trades |

## NY AM: London high reversal, high taken before, in S/R, weekdays, 5m entry, stop past 15m swing, 1.5R

253 trades, 50% won, +0.22R a trade. By year: year 1 64 at 58%, year 2 53 at 42%, year 3 71 at 48%, year 4 65 at 51%.

The buckets that lift the win rate most (at least 30 trades), then the ones that sink it most:

| Condition | Trades | Won | R a trade | Years | Judge |
|---|---|---|---|---|---|
| liqBelow_15m in (-2.965, -1.58] | 38 | 66% | +0.62 | 73% 50% 73% 58% | 38 trades |
| ema_1d = 0 | 57 | 65% | +0.58 | 79% 62% 53% 69% | 57 trades |
| liqBelow_1h <= -5.569 | 51 | 65% | +0.61 | 86% 65% 58% 62% | 51 trades |
| weekday = 1 | 52 | 63% | +0.60 | 88% 50% 50% 38% | 52 trades |
| liqAbove_15m present | 32 | 62% | +0.52 | 57% 88% 50% 57% | 32 trades |
| londonLowDist in (-2.412, -1.402] | 83 | 61% | +0.49 | 77% 58% 55% 55% | 83 trades |
| eqlDist_1h in (-38.19, -11.11] | 69 | 61% | +0.49 | 62% 67% 57% 58% | 69 trades |
| liqAbove_1h <= 1.316 | 38 | 61% | +0.54 | 75% 67% 57% 43% | 38 trades |
| f2_volTake = 1 | 107 | 60% | +0.47 | 63% 50% 61% 63% | 107 trades |
| obAbove_1h > 3.465 | 84 | 60% | +0.46 | 58% 58% 57% 64% | 84 trades |
| srAbove_15m in (0.3417, 0.753] | 64 | 59% | +0.45 | 52% 60% 56% 77% | 64 trades |
| liqBelow_1h <= -3.343 | 100 | 59% | +0.46 | 74% 54% 53% 61% | 100 trades |
| ... | | | | | |
| ema_5m = -1 | 47 | 40% | -0.01 | 25% 38% 50% 43% | 47 trades |
| f2_volConf = 1 | 75 | 40% | -0.02 | 36% 21% 39% 54% | 75 trades |
| eqlDist_1h > -11.11 | 70 | 40% | -0.00 | 48% 11% 28% 56% | 70 trades |
| fvgAbove_1h in (0.7228, 1.91] | 84 | 38% | -0.07 | 44% 47% 27% 36% | 84 trades |
| chochAge_15m in (5, 12] | 69 | 38% | -0.06 | 31% 41% 35% 42% | 69 trades |
| ema_1h = 0 | 37 | 32% | -0.20 | 45% 14% 20% 44% | 37 trades |

## NY AM: London high break, in a 1H or 4H zone, prior quiet, 5m entry, stop past zone, 1.5R

252 trades, 50% won, +0.24R a trade. By year: year 1 64 at 52%, year 2 53 at 62%, year 3 52 at 38%, year 4 83 at 49%.

The buckets that lift the win rate most (at least 30 trades), then the ones that sink it most:

| Condition | Trades | Won | R a trade | Years | Judge |
|---|---|---|---|---|---|
| liqBelow_15m > -1.395 | 44 | 64% | +0.51 | 78% 40% 50% 67% | 44 trades |
| obAbove_4h <= 2.029 | 82 | 63% | +0.53 | 54% 77% 70% 63% | 82 trades |
| relVol <= 0.596 | 84 | 61% | +0.49 | 56% 81% 42% 57% | 84 trades |
| relVol_4h in (0.3335, 0.5994] | 84 | 61% | +0.48 | 60% 73% 42% 65% | 84 trades |
| minIntoWindow <= 40 | 98 | 60% | +0.45 | 64% 72% 48% 56% | 98 trades |
| hourNY <= 10.17 | 98 | 60% | +0.45 | 64% 72% 48% 56% | 98 trades |
| f2_firstHalf = 1 | 98 | 60% | +0.45 | 64% 72% 48% 56% | 98 trades |
| srAbove_4h <= 1.948 | 77 | 60% | +0.43 | 65% 69% 56% 52% | 77 trades |
| fvgAboveSize_own <= 0.1749 | 84 | 60% | +0.44 | 56% 68% 50% 60% | 84 trades |
| weekday = 4 | 32 | 59% | +0.45 | 71% 50% 33% 67% | 32 trades |
| liqBelow_15m <= -2.488 | 44 | 59% | +0.47 | 33% 71% 70% 57% | 44 trades |
| obAbove_1h <= 1.201 | 83 | 59% | +0.43 | 44% 75% 47% 72% | 83 trades |
| ... | | | | | |
| rsi in (65.39, 69.68] | 84 | 39% | -0.00 | 42% 61% 24% 35% | 84 trades |
| minIntoWindow in (40, 60] | 85 | 39% | -0.01 | 43% 47% 33% 35% | 85 trades |
| hourNY in (10.17, 10.5] | 85 | 39% | -0.01 | 43% 47% 33% 35% | 85 trades |
| f2_takesP4 = 1 | 34 | 38% | -0.04 | 12% 100% 25% 50% | 34 trades |
| f2_trendAgainst = 1 | 77 | 34% | -0.11 | 46% 30% 38% 22% | 77 trades |
| f2_topDownAgainst = 1 | 55 | 31% | -0.17 | 40% 67% 25% 21% | 55 trades |

## After London: Asia low break, in a 1H or 4H zone, 5m FVG off the sweep, 5m entry, stop past 15m swing, 1.5R

246 trades, 51% won, +0.22R a trade. By year: year 1 59 at 59%, year 2 45 at 49%, year 3 70 at 46%, year 4 72 at 51%.

The buckets that lift the win rate most (at least 30 trades), then the ones that sink it most:

| Condition | Trades | Won | R a trade | Years | Judge |
|---|---|---|---|---|---|
| weekday = 0 | 48 | 71% | +0.77 | 64% 82% 79% 58% | 48 trades |
| f2_topDown = 1 | 44 | 66% | +0.53 | 68% 50% 100% 61% | 44 trades |
| pwhDist > 10.93 | 82 | 65% | +0.60 | 63% 50% 73% 62% | 82 trades |
| f2_trendWith = 1 | 71 | 63% | +0.52 | 71% 54% 73% 58% | 71 trades |
| p4lTaken = 0 | 38 | 63% | +0.56 | 73% 60% 50% 62% | 38 trades |
| obBelow_1h in (-3.877, -1.335] | 80 | 62% | +0.52 | 68% 58% 71% 52% | 80 trades |
| f2_weekend = 1 | 77 | 62% | +0.54 | 62% 71% 67% 50% | 77 trades |
| srBelow_15m absent | 69 | 62% | +0.49 | 65% 50% 59% 67% | 69 trades |
| p4hDist > 1.933 | 82 | 62% | +0.45 | 57% 53% 61% 74% | 82 trades |
| eqhDist_15m <= 4.141 | 79 | 62% | +0.48 | 67% 59% 67% 55% | 79 trades |
| srInside_1h = 1 | 57 | 61% | +0.47 | 53% 80% 54% 63% | 57 trades |
| rsi_1h in (39.93, 46.54] | 82 | 61% | +0.49 | 56% 56% 61% 67% | 82 trades |
| ... | | | | | |
| pathNearestR <= 0.04366 | 82 | 41% | -0.04 | 45% 42% 38% 42% | 82 trades |
| obBelow_1h <= -3.877 | 81 | 41% | -0.02 | 38% 41% 37% 48% | 81 trades |
| weekday = 3 | 37 | 41% | +0.05 | 50% 29% 29% 67% | 37 trades |
| pwhDist in (5.172, 10.93] | 82 | 39% | -0.06 | 45% 35% 30% 43% | 82 trades |
| f2_topDownAgainst = 1 | 31 | 35% | -0.16 | 33% 44% 36% 0% | 31 trades |
| obBelowSize_4h in (1.458, 2.183] | 78 | 35% | -0.18 | 33% 37% 29% 40% | 78 trades |

Two conditions together (the best singles paired, at least 120 trades):

| Conditions | Trades | Won | R a trade | Years | Judge |
|---|---|---|---|---|---|
| in_4h = -1 and f2_h4IntWith = 1 | 126 | 59% | +0.42 | 64% 53% 62% 55% | 59 percent |

## NY PM: NY AM low break, high volume take, prior reversed, 5m entry, stop past 15m swing, 1.5R

234 trades, 52% won, +0.25R a trade. By year: year 1 70 at 47%, year 2 42 at 50%, year 3 63 at 57%, year 4 59 at 54%.

The buckets that lift the win rate most (at least 30 trades), then the ones that sink it most:

| Condition | Trades | Won | R a trade | Years | Judge |
|---|---|---|---|---|---|
| liqAbove_1h > 5.609 | 39 | 69% | +0.61 | 60% 57% 86% 62% | 39 trades |
| p4hDist > 2.216 | 78 | 68% | +0.57 | 65% 58% 77% 67% | 78 trades |
| srAbove_15m > 0.7362 | 78 | 65% | +0.56 | 65% 64% 75% 55% | 78 trades |
| asiaHighDist > 2.532 | 78 | 64% | +0.48 | 60% 56% 79% 56% | 78 trades |
| chochAge_1d in (5, 10] | 60 | 63% | +0.45 | 53% 70% 60% 70% | 60 trades |
| ema_1w = 0 | 54 | 63% | +0.53 | 64% 40% 74% 64% | 54 trades |
| londonLowDist > 0.9426 | 78 | 63% | +0.45 | 62% 57% 71% 58% | 78 trades |
| rsi_1h <= 40.93 | 78 | 63% | +0.46 | 50% 60% 77% 57% | 78 trades |
| obAbove_1h > 2.362 | 77 | 62% | +0.51 | 55% 54% 68% 70% | 77 trades |
| fvgBelowSize_4h > 1.896 | 77 | 62% | +0.44 | 56% 65% 67% 67% | 77 trades |
| f2_zoneHTF = 0 | 111 | 62% | +0.48 | 48% 58% 68% 70% | 111 trades |
| sw_1h = -1 | 121 | 62% | +0.47 | 47% 67% 73% 63% | year 1: 34 trades at 47 percent |
| ... | | | | | |
| liqAbove_1h <= 2.924 | 39 | 38% | -0.10 | 19% 43% 67% 50% | 39 trades |
| p4hDist <= 1.6 | 78 | 37% | -0.03 | 43% 40% 15% 38% | 78 trades |
| srBelow_15m in (-0.8907, -0.3374] | 54 | 37% | -0.09 | 35% 50% 21% 46% | 54 trades |
| f2_zoneOb = 1 | 45 | 36% | -0.09 | 41% 38% 17% 50% | 45 trades |
| liqAbove_15m <= 1.56 | 40 | 32% | -0.15 | 40% 25% 29% 30% | 40 trades |
| liqBelow_1h in (-3.388, -1.499] | 41 | 32% | -0.16 | 38% 29% 30% 27% | 41 trades |

Two conditions together (the best singles paired, at least 120 trades):

| Conditions | Trades | Won | R a trade | Years | Judge |
|---|---|---|---|---|---|
| sw_1h = -1 and f2_h1With = 1 | 121 | 62% | +0.47 | 47% 67% 73% 63% | year 1: 34 trades at 47 percent |

## NY AM: Judas swing under the London low, buy, target 1.5R

169 trades, 50% won, +0.26R a trade. By year: year 1 36 at 50%, year 2 40 at 50%, year 3 32 at 34%, year 4 61 at 59%.

The buckets that lift the win rate most (at least 30 trades), then the ones that sink it most:

| Condition | Trades | Won | R a trade | Years | Judge |
|---|---|---|---|---|---|
| srBelow_4h in (-4.548, -1.994] | 50 | 68% | +0.70 | 64% 56% 67% 86% | 50 trades |
| ema_1w = 1 | 40 | 65% | +0.62 | 57% 54% 67% 82% | 40 trades |
| chochAge_1w in (4, 13] | 59 | 64% | +0.60 | 50% 50% 67% 76% | 59 trades |
| srBelow_15m > -0.3708 | 51 | 63% | +0.55 | 50% 57% 20% 89% | 51 trades |
| obAbove_4h <= 2.253 | 56 | 62% | +0.55 | 60% 62% 80% 61% | 56 trades |
| atrPct_4h in (1.669, 2.205] | 56 | 62% | +0.56 | 67% 40% 80% 68% | 56 trades |
| todayPos > 0.5235 | 56 | 61% | +0.53 | 64% 67% 38% 76% | 56 trades |
| pathN in (6, 8] | 47 | 60% | +0.47 | 58% 82% 33% 56% | 47 trades |
| eqhDist_own in (4.406, 17.09] | 54 | 59% | +0.49 | 70% 50% 50% 64% | 54 trades |
| fvgBelow_own in (-0.7733, -0.3711] | 56 | 59% | +0.46 | 50% 50% 44% 74% | 56 trades |
| obBelowSize_own in (0.1511, 0.3625] | 56 | 59% | +0.47 | 80% 40% 60% 62% | 56 trades |
| fvgAbove_1h <= 0.8524 | 56 | 59% | +0.49 | 53% 60% 40% 67% | 56 trades |
| ... | | | | | |
| atrPct_1h > 1.037 | 57 | 39% | -0.04 | 50% 54% 23% 44% | 57 trades |
| atrPct_4h > 2.205 | 57 | 39% | -0.04 | 50% 73% 15% 39% | 57 trades |
| stopAtr <= 2.736 | 57 | 39% | -0.04 | 45% 33% 7% 57% | 57 trades |
| targetAtr <= 4.104 | 57 | 39% | -0.04 | 45% 33% 7% 57% | 57 trades |
| chochAge_1w <= 4 | 58 | 36% | -0.09 | 38% 47% 14% 43% | 58 trades |
| eqhDist_own > 17.09 | 55 | 35% | -0.14 | 27% 53% 14% 40% | 55 trades |

## NY AM: Judas swing under the London low, buy, target 2R

169 trades, 41% won, +0.21R a trade. By year: year 1 36 at 42%, year 2 40 at 42%, year 3 32 at 25%, year 4 61 at 49%.

The buckets that lift the win rate most (at least 30 trades), then the ones that sink it most:

| Condition | Trades | Won | R a trade | Years | Judge |
|---|---|---|---|---|---|
| srBelow_4h in (-4.548, -1.994] | 50 | 56% | +0.67 | 50% 50% 50% 71% | 50 trades |
| eqhDist_own in (4.406, 17.09] | 54 | 54% | +0.55 | 60% 50% 50% 55% | 54 trades |
| obAbove_4h <= 2.253 | 56 | 54% | +0.55 | 47% 46% 80% 57% | 56 trades |
| srBelow_15m > -0.3708 | 51 | 53% | +0.55 | 43% 43% 0% 83% | 51 trades |
| fvgBelowSize_4h in (0.9069, 2.009] | 55 | 53% | +0.52 | 62% 47% 12% 71% | 55 trades |
| chochAge_1w in (4, 13] | 59 | 53% | +0.50 | 42% 40% 42% 68% | 59 trades |
| todayPos > 0.5235 | 56 | 52% | +0.50 | 50% 56% 31% 71% | 56 trades |
| obBelowSize_4h > 2.878 | 55 | 51% | +0.47 | 57% 44% 21% 72% | 55 trades |
| obAbove_own > 1.182 | 57 | 51% | +0.45 | 57% 50% 25% 62% | 57 trades |
| p4hTaken = 1 | 70 | 50% | +0.44 | 43% 64% 17% 60% | 70 trades |
| atrPct_4h in (1.669, 2.205] | 56 | 50% | +0.48 | 56% 33% 60% 55% | 56 trades |
| ema_1w = 1 | 40 | 50% | +0.46 | 29% 54% 44% 64% | 40 trades |
| ... | | | | | |
| eqlDist_own > -6.447 | 55 | 33% | -0.02 | 25% 45% 9% 43% | 55 trades |
| fvgAbove_1h in (0.8524, 1.936] | 56 | 32% | -0.05 | 43% 31% 25% 29% | 56 trades |
| eqhDist_own > 17.09 | 55 | 31% | -0.08 | 18% 47% 14% 40% | 55 trades |
| pdlDist in (-3.877, -1.203] | 56 | 30% | -0.11 | 16% 44% 14% 43% | 56 trades |
| srAbove_1h > 2.017 | 54 | 30% | -0.12 | 17% 50% 21% 27% | 54 trades |
| pwhDist > 11.4 | 57 | 28% | -0.16 | 14% 50% 18% 33% | 57 trades |

## NY AM: Judas swing over the London high, sell, target 1.5R

111 trades, 49% won, +0.21R a trade. By year: year 1 22 at 68%, year 2 19 at 47%, year 3 30 at 43%, year 4 40 at 42%.

The buckets that lift the win rate most (at least 30 trades), then the ones that sink it most:

| Condition | Trades | Won | R a trade | Years | Judge |
|---|---|---|---|---|---|
| ema_1d = 0 | 34 | 71% | +0.74 | 71% 80% 70% 67% | 34 trades |
| relVol <= 0.2269 | 37 | 65% | +0.62 | 80% 62% 75% 56% | 37 trades |
| atrPct_1h > 1.144 | 37 | 65% | +0.62 | 100% 78% 58% 57% | 37 trades |
| fvgBelowSize_1h > 0.9804 | 36 | 64% | +0.57 | 83% 86% 62% 47% | 36 trades |
| obBelowSize_1h > 1.361 | 36 | 64% | +0.60 | 88% 75% 64% 40% | 36 trades |
| obBelow_own <= -1.274 | 37 | 62% | +0.55 | 40% 67% 56% 71% | 37 trades |
| atrPct_15m > 0.5874 | 37 | 62% | +0.55 | 100% 83% 57% 53% | 37 trades |
| atrPct_4h > 2.455 | 37 | 62% | +0.55 | 100% 75% 46% 58% | 37 trades |
| srBelow_4h <= -5.272 | 31 | 61% | +0.50 | 100% 80% 64% 50% | 31 trades |
| ema_1w = 1 | 36 | 61% | +0.53 | 82% 67% 50% 25% | 36 trades |
| fvgBelowSize_4h <= 0.7426 | 36 | 61% | +0.53 | 83% 57% 50% 62% | 36 trades |
| obBelowSize_4h > 2.654 | 36 | 61% | +0.53 | 75% 43% 78% 56% | 36 trades |
| ... | | | | | |
| fvgBelowSize_1h <= 0.3907 | 36 | 33% | -0.17 | 43% 33% 27% 33% | 36 trades |
| relVol in (0.2269, 1.034] | 37 | 32% | -0.19 | 62% 67% 17% 9% | 37 trades |
| obAbove_own <= 0.468 | 37 | 32% | -0.19 | 43% 14% 22% 43% | 37 trades |
| relVol_4h in (0.4561, 0.8948] | 37 | 32% | -0.19 | 75% 25% 30% 27% | 37 trades |
| srBelow_15m in (-0.8869, -0.4403] | 35 | 31% | -0.24 | 29% 25% 40% 30% | 35 trades |
| obBelowSize_4h <= 1.57 | 36 | 31% | -0.24 | 70% 0% 20% 15% | 36 trades |

## NY AM: Judas swing over the London high, sell, target 2R

111 trades, 44% won, +0.30R a trade. By year: year 1 22 at 59%, year 2 19 at 42%, year 3 30 at 37%, year 4 40 at 42%.

The buckets that lift the win rate most (at least 30 trades), then the ones that sink it most:

| Condition | Trades | Won | R a trade | Years | Judge |
|---|---|---|---|---|---|
| atrPct_1h > 1.144 | 37 | 62% | +0.86 | 100% 78% 50% 57% | 37 trades |
| ema_1d = 0 | 34 | 62% | +0.81 | 57% 60% 60% 67% | 34 trades |
| srBelow_4h <= -5.272 | 31 | 61% | +0.79 | 100% 80% 64% 50% | 31 trades |
| fvgBelowSize_1h > 0.9804 | 36 | 61% | +0.75 | 83% 71% 62% 47% | 36 trades |
| obBelowSize_1h > 1.361 | 36 | 61% | +0.83 | 88% 75% 57% 40% | 36 trades |
| atrPct_15m > 0.5874 | 37 | 59% | +0.78 | 100% 83% 50% 53% | 37 trades |
| atrPct_4h > 2.455 | 37 | 59% | +0.78 | 100% 75% 38% 58% | 37 trades |
| obBelowSize_4h > 2.654 | 36 | 58% | +0.71 | 75% 43% 67% 56% | 36 trades |
| pathN > 9 | 35 | 57% | +0.67 | 60% 67% 75% 52% | 35 trades |
| relVol <= 0.2269 | 37 | 57% | +0.70 | 60% 50% 62% 56% | 37 trades |
| atrPct > 0.4018 | 37 | 57% | +0.66 | 100% 83% 50% 47% | 37 trades |
| liqBelow_15m <= -1.434 | 32 | 56% | +0.69 | 100% 60% 29% 53% | 32 trades |
| ... | | | | | |
| obAbove_own <= 0.468 | 37 | 30% | -0.15 | 43% 14% 11% 43% | 37 trades |
| relVol_4h in (0.4561, 0.8948] | 37 | 30% | -0.11 | 75% 12% 30% 27% | 37 trades |
| liqAbove_1h <= 5.952 | 37 | 27% | -0.19 | 42% 0% 14% 29% | 37 trades |
| srBelow_15m in (-0.8869, -0.4403] | 35 | 26% | -0.27 | 29% 12% 30% 30% | 35 trades |
| fvgBelowSize_1h <= 0.3907 | 36 | 22% | -0.33 | 14% 33% 9% 33% | 36 trades |
| obBelowSize_4h <= 1.57 | 36 | 22% | -0.33 | 50% 0% 10% 15% | 36 trades |

## All setups together

3169 trades, 51% won, +0.27R a trade. By year: year 1 699 at 53%, year 2 672 at 50%, year 3 806 at 47%, year 4 992 at 53%.

The buckets that lift the win rate most (at least 30 trades), then the ones that sink it most:

| Condition | Trades | Won | R a trade | Years | Judge |
|---|---|---|---|---|---|
| in_1w = 0 | 32 | 66% | +0.71 | - 67% 62% - | 32 trades |
| chochAge_1w absent | 45 | 64% | +0.63 | - 66% 60% - | 45 trades |
| liqAbove_15m > 2.346 | 302 | 58% | +0.41 | 65% 60% 50% 60% | 58 percent |
| londonHighDist absent | 346 | 57% | +0.40 | 47% 62% 45% 70% | 57 percent |
| londonLowDist absent | 346 | 57% | +0.40 | 47% 62% 45% 70% | 57 percent |
| window = 2 | 346 | 57% | +0.40 | 47% 62% 45% 70% | 57 percent |
| kzBefore = 0 | 374 | 57% | +0.40 | 48% 63% 44% 70% | 57 percent |
| inZoneTf = 4 | 55 | 56% | +0.39 | 77% 47% 50% 53% | 55 trades |
| eqhDist_15m absent | 87 | 56% | +0.40 | - 50% 53% 83% | 87 trades |
| nyamLowDist <= -0.5833 | 174 | 56% | +0.36 | 76% 42% 57% 55% | 56 percent |
| nyamHighDist > 1.381 | 174 | 55% | +0.31 | 49% 54% 59% 57% | 55 percent |
| obAbove_own > 1.551 | 1055 | 55% | +0.36 | 61% 56% 49% 56% | 55 percent |
| nyamHighTaken = 1 | 371 | 54% | +0.32 | 63% 48% 56% 52% | 54 percent |
| f2_zoneHTF = 0 | 625 | 54% | +0.34 | 53% 56% 52% 57% | 54 percent |
| f2_liqLevel = 1 | 271 | 54% | +0.34 | 52% 56% 57% 54% | 54 percent |
| srAbove_4h <= 1.82 | 954 | 54% | +0.33 | 57% 49% 53% 55% | 54 percent |
| liqAbove_15m <= 1.177 | 302 | 54% | +0.36 | 51% 48% 47% 63% | 54 percent |
| obBelowSize_4h > 2.655 | 1011 | 54% | +0.35 | 55% 47% 51% 62% | 54 percent |
| weekday = 0 | 488 | 54% | +0.35 | 55% 54% 56% 50% | 54 percent |
| chochAge_1h <= 4 | 1216 | 54% | +0.34 | 53% 55% 47% 57% | 54 percent |
| ... | | | | | |
| inZoneTf = 0 | 132 | 42% | +0.06 | 26% 48% 37% 55% | 42 percent |
| fvgBelow_1h absent | 50 | 42% | +0.08 | 75% 33% 25% 37% | 50 trades |
| fvgBelowSize_1h absent | 50 | 42% | +0.08 | 75% 33% 25% 37% | 50 trades |
| fvgBelow_4h absent | 97 | 41% | +0.04 | 65% 50% 18% 38% | 97 trades |
| fvgBelowSize_4h absent | 97 | 41% | +0.04 | 65% 50% 18% 38% | 97 trades |
| kzBeforeDid = 3 | 42 | 38% | -0.01 | 50% 30% 50% 35% | 42 trades |

Two conditions together (the best singles paired, at least 120 trades):

| Conditions | Trades | Won | R a trade | Years | Judge |
|---|---|---|---|---|---|
| londonHighDist absent and londonLowDist absent | 346 | 57% | +0.40 | 47% 62% 45% 70% | 57 percent |
| londonHighDist absent and window = 2 | 346 | 57% | +0.40 | 47% 62% 45% 70% | 57 percent |
| londonHighDist absent and kzBefore = 0 | 346 | 57% | +0.40 | 47% 62% 45% 70% | 57 percent |
| londonLowDist absent and window = 2 | 346 | 57% | +0.40 | 47% 62% 45% 70% | 57 percent |
| londonLowDist absent and kzBefore = 0 | 346 | 57% | +0.40 | 47% 62% 45% 70% | 57 percent |
| window = 2 and kzBefore = 0 | 346 | 57% | +0.40 | 47% 62% 45% 70% | 57 percent |

## What the losers had that the winners did not (all setups)

| Feature | Losers | Winners | Difference |
|---|---|---|---|
| pathN (median) | 7 | 7 | +0 |
| pathNearestR (median) | 0.111 | 0.114 | +0.00293 |
| againstNearestR (median) | 0.117 | 0.128 | +0.0109 |
| stopAtr (median) | 4.31 | 4.4 | +0.0874 |
| targetAtr (median) | 6.71 | 6.87 | +0.154 |
| relVol (median) | 0.854 | 0.766 | -0.088 |
| relVol_15m (median) | 1 | 0.937 | -0.0678 |
| relVol_1h (median) | 0.915 | 0.98 | +0.0645 |
| relVol_4h (median) | 0.551 | 0.541 | -0.00981 |
| rsi (median) | 46.3 | 46.3 | -0.00314 |
| rsi_15m (median) | 50.7 | 51.1 | +0.434 |
| rsi_1h (median) | 51.2 | 50.5 | -0.637 |
| rsi_4h (median) | 48.5 | 49.1 | +0.617 |
| atrPct (median) | 0.254 | 0.261 | +0.00718 |
| swLegPos (median) | 0.213 | 0.206 | -0.00706 |
| minIntoWindow (median) | 57.5 | 60 | +2.5 |
| dayPos (median) | 0.479 | 0.506 | +0.0271 |
| todayPos (median) | 0.49 | 0.51 | +0.0205 |
| riskPct (median) | 1.16 | 1.24 | +0.0779 |
| chochAge_5m (median) | 0 | 0 | +0 |
| chochAge_15m (median) | 6 | 6 | +0 |
| chochAge_1h (median) | 7 | 7 | +0 |

## The candidates that pass A1 to A3

None. No single condition and no pair of conditions lifts a setup to 60 percent in each of the 4 years.
