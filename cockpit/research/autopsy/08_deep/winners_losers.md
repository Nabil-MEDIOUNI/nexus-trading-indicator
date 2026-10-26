# The winners and the losers of the eight families (stage 2)

Written 2026-10-25 20:35 Berlin by `08_deep/winners_losers.py`. The 11,306 trades of `04_setups/found.json` (the last four years to today), 7552 distinct trades once a trade two setups of one family share is counted once, joined to their base rows (`autopsy-s1-full`), the 5m replay (`autopsyL`) and the 1m reading of the stop (`stop_1m.js`). 4287 won, 56.8 percent, +0.42R a trade. A gap of 4 points between two quarters of about 2,800 trades is three standard errors.

## The losers

- 3265 losers. The stop was wicked and not closed through on the 5m candle in 23.7 percent, on the 1m candle in 6.7.
- Price was back at the entry within 3, 6 and 12 candles after the stop in 7.2, 13.6 and 24.3 percent, within 15, 30 and 60 minutes on the 1m candles in 3.6, 8.8 and 17.6.
- How far past the stop price went within the hour, in R: 0.23 / 0.53 / 1.10 (quartiles).
- The target came within 48 candles after the stop (an early entry) in 20.8 percent. The turn was never a turn (the next candle closed back, no excursion past 0.3R) in 34.4.
- The losers' best excursion before the stop, in R: 0.10 / 0.42 / 0.98 (quartiles). 45.0 percent reached 0.5R, 23.9 reached 1R.
- 1R would have paid in 23.3 percent of the losers. The next level (known for 98.5 percent of them) would have paid in 4.7.
- Minutes from the entry to the stop: 65 / 150 / 369 (quartiles).

## The winners

- 4287 winners. Their worst excursion before the target, in R on the 1m candles: -0.60 / -0.30 / -0.09 (quartiles). 32.0 percent went under -0.5R first.
- Minutes from the entry to the target: 75 / 190 / 470 (quartiles).
- 2R would have paid in 78.6 percent of the winners, the next level in 74.9.

## The exits on all the trades

| Exit | Won | R a trade |
|---|---|---|
| 1R | 61.7 | +0.24 |
| 1.5R (the families' own) | 56.8 | +0.42 |
| 2R | 46.7 | +0.41 |
| The next level, on the 7452 trades where it stood 1.5R or more away | 44.5 | +0.48 |

## By family

| Family | Trades | Won | Losers never a turn | Stop wicked | Back at the entry within 6 candles |
|---|---|---|---|---|---|
| After London: London high or low reversal | 2488 | 54.5 | 34.5 | 24.7 | 14.2 |
| After NY PM: NY PM high or low reversal | 1874 | 55.7 | 33.0 | 22.7 | 13.8 |
| NY midday: NY AM high or low reversal | 1197 | 59.4 | 33.0 | 24.5 | 6.5 |
| London: Asia high or low break | 721 | 59.6 | 37.2 | 19.2 | 20.2 |
| Asia: yesterday's NY PM high or low break | 499 | 56.7 | 40.8 | 20.8 | 16.2 |
| London: Asia high or low reversal | 475 | 59.8 | 35.0 | 23.0 | 15.0 |
| NY PM: NY AM high or low reversal | 163 | 62.6 | 37.3 | 32.8 | 23.7 |
| Asia: yesterday high or low reversal | 135 | 57.8 | 24.6 | 38.6 | 7.0 |

## Every feature, by its gap in win rate

Numbers: the win rate of the lowest and the highest quarter of the feature (the quarters' edges in brackets) and the gap between the best and the worst quarter. Codes: the win rate per value. Used: how many of the 98 setups have a condition on it.

| Feature | Trades | Lowest quarter | Highest quarter | Gap | Direction | Used by setups |
|---|---|---|---|---|---|---|
| year of the four | 7552 | 1: 58.0 on 1894, 2: 58.2 on 1786, 3: 61.1 on 1673, 4: 51.3 on 2199 | | 9.9 | 3 wins 61.1 on 1673, 4 wins 51.3 on 2199 | 0 |
| 4H EMA | 7552 | -1: 54.8 on 1929, -0: 60.4 on 2168, 1: 55.6 on 3455 | | 5.6 | -0 wins 60.4 on 2168, -1 wins 54.8 on 1929 | 0 |
| Liquidity Swings 15m distance ahead | 2717 | 56.6 (up to 0.607) | 57.6 (from 2.42) | 5.3 | higher is better | 1 |
| position in the swing leg | 7552 | 58.9 (up to 0.00203) | 55.6 (from 0.917) | 4.4 | lower is better | 24 |
| FVG 1H distance ahead | 7293 | 58.9 (up to 1.83) | 58.5 (from 10.6) | 4.4 | lower is better | 2 |
| minutes from the take to the turn | 7552 | 54.3 (up to 30) | 58.3 (from 95) | 4.0 | higher is better | 0 |
| 4H ATR percent | 7552 | 54.5 (up to 1.38) | 58.4 (from 2.45) | 3.9 | higher is better | 1 |
| FVG 4H distance ahead | 7029 | 55.0 (up to 3.63) | 58.8 (from 18.7) | 3.8 | higher is better | 0 |
| second round: takesEq | 7552 | 0: 56.3 on 6716, 1: 60.2 on 836 | | 3.8 | 1 wins 60.2 on 836, 0 wins 56.3 on 6716 | 0 |
| levels in the path before 1.5R | 7528 | 56.3 (up to 0) | 58.0 (from 5) | 3.5 | higher is better | 4 |
| candles since the 1H change of character | 7552 | 58.4 (up to 1) | 54.9 (from 14) | 3.5 | lower is better | 5 |
| nearest level behind in R | 7528 | 57.5 (up to 0.306) | 54.4 (from 1.37) | 3.4 | lower is better | 3 |
| order block 5m distance ahead | 7436 | 58.3 (up to 0.538) | 54.9 (from 4.49) | 3.4 | lower is better | 2 |
| the sweep's depth in 1H ATRs | 7552 | 55.9 (up to 0.13) | 56.2 (from 0.613) | 3.3 | higher is better | 0 |
| second round: rejected | 7552 | 0: 57.9 on 4841, 1: 54.7 on 2711 | | 3.3 | 0 wins 57.9 on 4841, 1 wins 54.7 on 2711 | 0 |
| candles since the Daily change of character | 7537 | 56.1 (up to 2) | 55.0 (from 15) | 3.1 | lower is better | 2 |
| minutes from the window's start to the confirmation | 7552 | 56.3 (up to 70) | 58.3 (from 150) | 3.1 | higher is better | 6 |
| 1H internal structure | 7552 | -1: 58.1 on 4149, 1: 55.1 on 3403 | | 3.0 | -1 wins 58.1 on 4149, 1 wins 55.1 on 3403 | 0 |
| order block 4H distance ahead | 6829 | 56.7 (up to 7.02) | 58.0 (from 41) | 3.0 | higher is better | 4 |
| minutes from the window's start to the take | 7552 | 55.6 (up to 0) | 55.5 (from 70) | 2.9 | lower is better | 5 |
| 15m RSI on the trade's side | 7552 | 57.3 (up to -5.36) | 57.1 (from 7.95) | 2.9 | lower is better | 5 |
| Weekly EMA | 7550 | -1: 56.4 on 2344, 0: 58.6 on 1989, 1: 55.9 on 3217 | | 2.7 | 0 wins 58.6 on 1989, 1 wins 55.9 on 3217 | 1 |
| position in the previous day's range toward the trade | 7552 | 57.5 (up to 0.332) | 54.9 (from 0.946) | 2.7 | lower is better | 9 |
| the window's open in yesterday's range | 7552 | 55.9 (up to 0.196) | 56.1 (from 0.777) | 2.6 | higher is better | 0 |
| second round: firstHalf | 7552 | 0: 58.1 on 3675, 1: 55.5 on 3877 | | 2.6 | 0 wins 58.1 on 3675, 1 wins 55.5 on 3877 | 0 |
| 1H EMA | 7552 | -1: 58.3 on 2766, 0: 55.8 on 2782, 1: 56.0 on 2004 | | 2.5 | -1 wins 58.3 on 2766, 0 wins 55.8 on 2782 | 0 |
| 15m EMA | 7552 | -1: 55.3 on 2383, -0: 57.1 on 2732, 1: 57.8 on 2437 | | 2.5 | 1 wins 57.8 on 2437, -1 wins 55.3 on 2383 | 2 |
| hour New York | 7552 | 57.5 (up to 6.08) | 56.9 (from 17.3) | 2.4 | lower is better | 2 |
| 15m internal structure | 7552 | -1: 55.3 on 3097, 1: 57.8 on 4455 | | 2.4 | 1 wins 57.8 on 4455, -1 wins 55.3 on 3097 | 0 |
| second round: clearPath | 7552 | 0: 57.1 on 6361, 1: 54.7 on 1191 | | 2.4 | 0 wins 57.1 on 6361, 1 wins 54.7 on 1191 | 0 |
| second round: quick | 7552 | 0: 57.0 on 6962, 1: 54.6 on 590 | | 2.4 | 0 wins 57.0 on 6962, 1 wins 54.6 on 590 | 0 |
| second round: m15With | 7552 | 0: 55.3 on 2862, 1: 57.7 on 4690 | | 2.3 | 1 wins 57.7 on 4690, 0 wins 55.3 on 2862 | 0 |
| Liquidity Swings 1H distance ahead | 3795 | 58.4 (up to 1.44) | 56.1 (from 5.14) | 2.3 | lower is better | 9 |
| candles since the Weekly change of character | 7442 | 56.0 (up to 2) | 58.1 (from 16) | 2.3 | higher is better | 0 |
| 4H relative volume | 7551 | 57.9 (up to 0.336) | 56.8 (from 1.05) | 2.3 | lower is better | 2 |
| 5m RSI on the trade's side | 7552 | 56.5 (up to 0.155) | 58.3 (from 12.9) | 2.2 | higher is better | 6 |
| 4H RSI on the trade's side | 7552 | 55.8 (up to -3.67) | 57.1 (from 10.3) | 2.2 | higher is better | 3 |
| 15m swing structure | 7552 | -1: 57.8 on 3776, 1: 55.7 on 3776 | | 2.1 | -1 wins 57.8 on 3776, 1 wins 55.7 on 3776 | 0 |
| S/R channel 4H distance ahead | 5702 | 56.0 (up to 3.12) | 55.8 (from 10.3) | 2.1 | lower is better | 2 |
| weekday | 7552 | 0: 56.5 on 1791, 1: 56.9 on 948, 2: 57.6 on 976, 3: 56.4 on 828, 4: 57.2 on 841, 5: 57.8 on 870, 6: 55.7 on 1298 | | 2.1 | 5 wins 57.8 on 870, 6 wins 55.7 on 1298 | 21 |
| the reference range percent | 7552 | 56.9 (up to 0.653) | 57.7 (from 1.62) | 2.1 | higher is better | 5 |
| previous 4H level distance ahead | 5486 | 55.7 (up to 0.405) | 55.7 (from 1.45) | 2.0 | lower is better | 3 |
| 15m relative volume | 7552 | 57.8 (up to 0.197) | 55.9 (from 1.37) | 2.0 | lower is better | 3 |
| 1H RSI on the trade's side | 7552 | 57.3 (up to -6.13) | 56.0 (from 6.32) | 1.9 | lower is better | 6 |
| previous day level distance ahead | 4664 | 58.1 (up to 1.26) | 58.9 (from 4.19) | 1.9 | higher is better | 2 |
| second round: refNothing | 7552 | 0: 57.8 on 3339, 1: 56.0 on 4213 | | 1.8 | 0 wins 57.8 on 3339, 1 wins 56.0 on 4213 | 0 |
| nearest level ahead in R | 7526 | 56.6 (up to 0.216) | 57.6 (from 0.981) | 1.8 | higher is better | 1 |
| position in today's range toward the trade | 7550 | 57.8 (up to 0.36) | 56.0 (from 0.837) | 1.7 | lower is better | 10 |
| 5m relative volume at the turn | 7552 | 57.8 (up to 0.113) | 56.0 (from 1.49) | 1.7 | lower is better | 4 |
| 1H ATR percent | 7552 | 56.2 (up to 0.551) | 56.5 (from 1.06) | 1.6 | higher is better | 1 |
| previous week level distance ahead | 4594 | 56.3 (up to 4.51) | 56.9 (from 13.5) | 1.6 | higher is better | 4 |
| S/R channel 15m distance ahead | 6103 | 57.2 (up to 0.518) | 56.8 (from 1.98) | 1.6 | lower is better | 1 |
| sweep stop in ATRs | 7528 | 56.2 (up to 2.75) | 57.8 (from 5.17) | 1.6 | higher is better | 0 |
| 1H relative volume | 7552 | 57.2 (up to 0.281) | 57.3 (from 1.15) | 1.6 | higher is better | 3 |
| second round: premium | 7552 | 0: 56.2 on 4717, 1: 57.7 on 2835 | | 1.5 | 1 wins 57.7 on 2835, 0 wins 56.2 on 4717 | 0 |
| candles since the 4H change of character | 7551 | 56.2 (up to 3) | 57.0 (from 17) | 1.4 | higher is better | 1 |
| second round: refReversed | 7552 | 0: 56.9 on 7035, 1: 55.5 on 517 | | 1.3 | 0 wins 56.9 on 7035, 1 wins 55.5 on 517 | 0 |
| Daily internal structure | 7552 | -1: 57.6 on 3138, 1: 56.2 on 4409 | | 1.3 | -1 wins 57.6 on 3138, 1 wins 56.2 on 4409 | 0 |
| 15m ATR percent | 7552 | 56.5 (up to 0.219) | 56.0 (from 0.456) | 1.3 | lower is better | 4 |
| second round: d1IntWith | 7552 | 0: 57.5 on 3143, 1: 56.2 on 4409 | | 1.3 | 0 wins 57.5 on 3143, 1 wins 56.2 on 4409 | 1 |
| order block 1H distance ahead | 7177 | 57.3 (up to 3.27) | 56.1 (from 20.9) | 1.2 | lower is better | 2 |
| candles since the 15m change of character | 7552 | 57.4 (up to 2) | 56.2 (from 9) | 1.2 | lower is better | 8 |
| second round: disp | 7552 | 0: 56.3 on 4494, 1: 57.4 on 3058 | | 1.0 | 1 wins 57.4 on 3058, 0 wins 56.3 on 4494 | 0 |
| Daily EMA | 7552 | -1: 56.2 on 2015, 0: 56.4 on 1944, 1: 57.3 on 3593 | | 1.0 | 1 wins 57.3 on 3593, -1 wins 56.2 on 2015 | 0 |
| risk percent with the sweep stop | 7528 | 56.2 (up to 0.364) | 57.2 (from 1.02) | 1.0 | higher is better | 1 |
| second round: zoneFvg | 7552 | 0: 56.9 on 6304, 1: 55.9 on 1248 | | 1.0 | 0 wins 56.9 on 6304, 1 wins 55.9 on 1248 | 0 |
| S/R channel 1H distance ahead | 5788 | 57.3 (up to 1.39) | 56.5 (from 4.65) | 1.0 | lower is better | 2 |
| 5m swing bias | 7552 | -1: 57.2 on 4325, 1: 56.2 on 3227 | | 1.0 | -1 wins 57.2 on 4325, 1 wins 56.2 on 3227 | 0 |
| 1H swing structure | 7552 | -1: 57.4 on 2766, 1: 56.4 on 4786 | | 1.0 | -1 wins 57.4 on 2766, 1 wins 56.4 on 4786 | 0 |
| second round: h1With | 7552 | 0: 57.4 on 2766, 1: 56.4 on 4786 | | 1.0 | 0 wins 57.4 on 2766, 1 wins 56.4 on 4786 | 19 |
| 5m EMA | 7552 | -1: 57.3 on 171, 0: 56.3 on 3070, 1: 57.1 on 4311 | | 0.9 | 1 wins 57.1 on 4311, 0 wins 56.3 on 3070 | 0 |
| second round: volConf | 7552 | 0: 57.0 on 5557, 1: 56.1 on 1995 | | 0.9 | 0 wins 57.0 on 5557, 1 wins 56.1 on 1995 | 0 |
| second round: zoneSr | 7552 | 0: 56.7 on 6420, 1: 57.4 on 1132 | | 0.8 | 1 wins 57.4 on 1132, 0 wins 56.7 on 6420 | 0 |
| second round: shallow | 7552 | 0: 57.1 on 4244, 1: 56.3 on 3308 | | 0.7 | 0 wins 57.1 on 4244, 1 wins 56.3 on 3308 | 1 |
| Weekly swing structure | 7550 | -1: 57.2 on 3583, 1: 56.4 on 3967 | | 0.7 | -1 wins 57.2 on 3583, 1 wins 56.4 on 3967 | 0 |
| second round: volLeg | 7552 | 0: 56.5 on 4891, 1: 57.2 on 2661 | | 0.7 | 1 wins 57.2 on 2661, 0 wins 56.5 on 4891 | 0 |
| second round: trendWith | 7552 | 0: 56.5 on 4305, 1: 57.2 on 3247 | | 0.7 | 1 wins 57.2 on 3247, 0 wins 56.5 on 4305 | 18 |
| second round: weekend | 7552 | 0: 57.1 on 4343, 1: 56.4 on 3209 | | 0.7 | 0 wins 57.1 on 4343, 1 wins 56.4 on 3209 | 0 |
| Weekly internal structure | 7550 | -1: 57.2 on 3492, 1: 56.5 on 3990 | | 0.7 | -1 wins 57.2 on 3492, 1 wins 56.5 on 3990 | 0 |
| 4H internal structure | 7552 | -1: 57.2 on 2921, 1: 56.5 on 4631 | | 0.7 | -1 wins 57.2 on 2921, 1 wins 56.5 on 4631 | 0 |
| second round: h4IntWith | 7552 | 0: 57.2 on 2921, 1: 56.5 on 4631 | | 0.7 | 0 wins 57.2 on 2921, 1 wins 56.5 on 4631 | 0 |
| second round: trapTurn | 7552 | 0: 56.5 on 4451, 1: 57.1 on 3101 | | 0.6 | 1 wins 57.1 on 3101, 0 wins 56.5 on 4451 | 0 |
| second round: topDown | 7552 | 0: 56.9 on 5659, 1: 56.3 on 1893 | | 0.6 | 0 wins 56.9 on 5659, 1 wins 56.3 on 1893 | 0 |
| second round: volTake | 7552 | 0: 57.0 on 4505, 1: 56.4 on 3047 | | 0.6 | 0 wins 57.0 on 4505, 1 wins 56.4 on 3047 | 0 |
| Daily swing structure | 7552 | -1: 56.4 on 3107, 1: 57.0 on 4445 | | 0.6 | 1 wins 57.0 on 4445, -1 wins 56.4 on 3107 | 0 |
| the confirmation is a change of character | 7552 | 0: 57.3 on 1186, 1: 56.7 on 6366 | | 0.6 | 0 wins 57.3 on 1186, 1 wins 56.7 on 6366 | 0 |
| FVG 5m distance ahead | 7487 | 56.7 (up to 0.545) | 57.3 (from 3.16) | 0.6 | higher is better | 3 |
| second round: htfLevel | 7552 | 0: 56.6 on 4833, 1: 57.1 on 2719 | | 0.5 | 1 wins 57.1 on 2719, 0 wins 56.6 on 4833 | 0 |
| second round: takesP4 | 7552 | 0: 56.9 on 5242, 1: 56.4 on 2310 | | 0.5 | 0 wins 56.9 on 5242, 1 wins 56.4 on 2310 | 1 |
| second round: lateTake | 7552 | 0: 57.0 on 3849, 1: 56.5 on 3703 | | 0.4 | 0 wins 57.0 on 3849, 1 wins 56.5 on 3703 | 2 |
| 5m ATR percent | 7552 | 56.7 (up to 0.11) | 56.6 (from 0.249) | 0.4 | lower is better | 1 |
| second round: zone | 7552 | 0: 56.8 on 4880, 1: 56.6 on 2672 | | 0.2 | 0 wins 56.8 on 4880, 1 wins 56.6 on 2672 | 0 |
| second round: tightRef | 7552 | 0: 56.8 on 5579, 1: 56.6 on 1973 | | 0.2 | 0 wins 56.8 on 5579, 1 wins 56.6 on 1973 | 0 |
| second round: liqLevel | 7552 | 0: 56.8 on 7018, 1: 56.9 on 534 | | 0.2 | 1 wins 56.9 on 534, 0 wins 56.8 on 7018 | 0 |
| 4H swing structure | 7552 | -1: 56.7 on 2796, 1: 56.8 on 4756 | | 0.1 | 1 wins 56.8 on 4756, -1 wins 56.7 on 2796 | 0 |
| second round: zoneOb | 7552 | 0: 56.8 on 6936, 1: 56.7 on 616 | | 0.1 | 0 wins 56.8 on 6936, 1 wins 56.7 on 616 | 0 |
| second round: zoneHTF | 7552 | 0: 56.7 on 6127, 1: 56.8 on 1425 | | 0.1 | 1 wins 56.8 on 1425, 0 wins 56.7 on 6127 | 0 |
| second round: trendAgainst | 7552 | 0: 56.8 on 5954, 1: 56.8 on 1598 | | 0.0 | 0 wins 56.8 on 5954, 1 wins 56.8 on 1598 | 1 |
