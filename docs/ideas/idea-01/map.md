# Idea 1: the map of the full search

Written by `node cockpit/research/ideas/idea-01/map.js` from `map.json`. The method is `search-plan.md`. 70 rows: 18 open, 11 running, 35 screened, 5 kept, 1 dropped.

## Entries

| Row | What | State | Round | Result |
|---|---|---|---|---|
| E1 | reversal, a market at the 5m change of character's close | screened | p8r1 | rounds 1 to 3: no edge over shuffled facts out of sample (round-p8-1.md, ledger) |
| E2 | reversal, a limit at the 5m change of character's line until London's close | screened | p8r1 | rounds 1 to 3: no edge over shuffled facts out of sample (round-p8-1.md, ledger) |
| E3 | reversal, a market at the 15m change of character's close | screened | p8r1 | rounds 1 to 3: no edge over shuffled facts out of sample (round-p8-1.md, ledger) |
| E4 | reversal, a limit at the 15m change of character's line | screened | p8r1 | rounds 1 to 3: no edge over shuffled facts out of sample (round-p8-1.md, ledger) |
| E5 | continuation, a market at the first 5m close beyond the Asia level | screened | p8r1 | rounds 1 to 3: no edge over shuffled facts out of sample (round-p8-1.md, ledger) |
| E6 | continuation, a market at the first 5m break with the push | screened | p8r1 | rounds 1 to 3: no edge over shuffled facts out of sample (round-p8-1.md, ledger) |
| E7 | continuation, a market at the first 15m close beyond the Asia level | screened | p8r1 | rounds 1 to 3: no edge over shuffled facts out of sample (round-p8-1.md, ledger) |
| E8 | continuation, a market at the first 15m break with the push | screened | p8r1 | rounds 1 to 3: no edge over shuffled facts out of sample (round-p8-1.md, ledger) |
| E9 | reversal, a limit in the 5m gap the turning move leaves | running | p8r5 |  |
| E10 | reversal, a limit at the order block the turning move leaves | running | p8r5 |  |
| E11 | continuation, a limit back at the fib 0.5 to 0.79 of the push leg | running | p8r5 |  |
| E12 | continuation, a limit in the gap or order block the push leaves | running | p8r5 |  |
| E13 | the trader's fib: limits at 0.5, 0.618, 0.705 and 0.79 of the turning leg, targets -0.236 and -0.618 | screened | p8r5 | the fib on the 5m leg alone loses every year (plain-m3.md), the trader draws it on the 1H and 4H swing (H1 to H3) |

## Stops

| Row | What | State | Round | Result |
|---|---|---|---|---|
| S1 | at the sweep extreme (reversal) | screened | p8r1 | rounds 1 to 3: no edge over shuffled facts out of sample (round-p8-1.md, ledger) |
| S2 | past the sweep extreme by 0.1, 0.25, 0.5 or 1 15m ATR (reversal) | screened | p8r1 | rounds 1 to 3: no edge over shuffled facts out of sample (round-p8-1.md, ledger) |
| S3 | half or three quarters of the sweep from the entry (reversal) | screened | p8r1 | rounds 1 to 3: no edge over shuffled facts out of sample (round-p8-1.md, ledger) |
| S4 | beyond the nearest level past the extreme or the far side (tested on the 5m line in phase 2 round 1, never per category) | screened | p8r1 | rounds 1 to 3: no edge over shuffled facts out of sample (round-p8-1.md, ledger) |
| S5 | past the far side by 0.25, 0.5 or 1 ATR (continuation) | screened | p8r1 | rounds 1 to 3: no edge over shuffled facts out of sample (round-p8-1.md, ledger) |
| S6 | 0.75, 1 or 1.25 of the distance to the far side (continuation) | screened | p8r1 | rounds 1 to 3: no edge over shuffled facts out of sample (round-p8-1.md, ledger) |
| S7 | beyond the order block of the turn or the push | running | p8r5 |  |
| H2 | beyond the 1H or 4H swing point behind the sweep, beyond the untaken previous day's level (the trader's script) | running | p8r6a |  |

## Targets

| Row | What | State | Round | Result |
|---|---|---|---|---|
| T1 | 1, 1.2, 1.5, 2 and 2.5R | screened | p8r1 | rounds 1 to 3: no edge over shuffled facts out of sample (round-p8-1.md, ledger) |
| T2 | the nearest level from 1R to 2R, else 1.5R | screened | p8r1 | rounds 1 to 3: no edge over shuffled facts out of sample (round-p8-1.md, ledger) |
| T3 | the first level from 0.5R to 3R, under 1R included | screened | p8r1 | rounds 1 to 3: no edge over shuffled facts out of sample (round-p8-1.md, ledger) |
| H3 | the 1H and 4H swing leg's 0, -0.236 and -0.618 (the trader's fib on the higher timeframe) | running | p8r6a |  |

## The slop rule

| Row | What | State | Round | Result |
|---|---|---|---|---|
| R1 | no minimum risk, 0.5 ATR or more, 1 ATR or more | screened | p8r1 | rounds 1 to 3: no edge over shuffled facts out of sample (round-p8-1.md, ledger) |

## Facts

| Row | What | State | Round | Result |
|---|---|---|---|---|
| X1 | the day before and Asia: story, range, direction, close position, Asia's range and volume | screened | p8r1 | rounds 1 to 3: no edge over shuffled facts out of sample (round-p8-1.md, ledger) |
| X2 | London: its path to the touch, the minutes in, the coins at the same side, the touch volume, the open position | screened | p8r1 | rounds 1 to 3: no edge over shuffled facts out of sample (round-p8-1.md, ledger) |
| X3 | BTC's daily, 4H and 1H direction and SMT | screened | p8r1 | rounds 1 to 3: no edge over shuffled facts out of sample (round-p8-1.md, ledger) |
| X4 | per timeframe 5m to 1d: swing, internal structure, last break, EMAs | screened | p8r1 | rounds 1 to 3: no edge over shuffled facts out of sample (round-p8-1.md, ledger) |
| X5 | per timeframe: RSI on the trade's side, RSI divergence | screened | p8r1 | rounds 1 to 3: no edge over shuffled facts out of sample (round-p8-1.md, ledger) |
| X6 | per timeframe: volume against its usual level, the legs | screened | p8r1 | rounds 1 to 3: no edge over shuffled facts out of sample (round-p8-1.md, ledger) |
| X7 | per timeframe: inside a gap, the nearest gap | screened | p8r1 | rounds 1 to 3: no edge over shuffled facts out of sample (round-p8-1.md, ledger) |
| X8 | per timeframe: liquidity ahead and behind (liquidity swings) | screened | p8r1 | rounds 1 to 3: no edge over shuffled facts out of sample (round-p8-1.md, ledger) |
| X9 | per timeframe: inside an S/R channel | screened | p8r1 | rounds 1 to 3: no edge over shuffled facts out of sample (round-p8-1.md, ledger) |
| X10 | order blocks at the touch (obfacts.js) | screened | p8r1 | rounds 1 to 3: no edge over shuffled facts out of sample (round-p8-1.md, ledger) |
| X11 | at the trade: minutes from the touch, the sweep depth in ATR, the wait to the fill | screened | p8r1 | rounds 1 to 3: no edge over shuffled facts out of sample (round-p8-1.md, ledger) |
| X12 | at the trigger's close: the 5m and 15m state (swing, EMAs, RSI), absorption, displacement, the regime, the draw | running | p8r4 |  |
| H1 | where the sweep sits in the 15m, 1H, 4H and daily swing leg, the trader's fib (discount, the 0.618 to 0.79 zone), the leg's way | running | p8r6a |  |
| S1 | straight days (London straight to the level): every trade type and every fact value | dropped | p8r16 | noise: every trade type near 0R, no fact value holds |

## Sequence rules (research of 2026-11-08)

| Row | What | State | Round | Result |
|---|---|---|---|---|
| Q1 | RSI failure swing on 5m or 15m at the sweep (Wilder) | open |  |  |
| Q2 | RSI hidden divergence on the pullback after the change of character (Cardwell reversal) | open |  |  |
| Q3 | RSI reset: the 5m RSI back to 40 to 50 (long) after the change of character before the entry | open |  |  |
| Q4 | the 1H and 4H RSI range regime (bull: above 40 and touched 80, bear: below 60 and touched 20) | open |  |  |
| Q5 | stopping volume at the sweep: 2 times the median volume, 1.5 ATR range, a close back inside in its outer half | open |  |  |
| Q6 | no supply (long) or no demand (short) on the pullback: a small bar on volume below the two before it | open |  |  |
| Q7 | effort against result: the change of character candle's volume above the sweep candle's, or a big volume sweep with a small body | open |  |  |
| Q8 | the retest on lower volume than the sweep leg, not past the sweep extreme (Wyckoff spring test) | open |  |  |
| Q9 | displacement: the turning leg's largest body 1.5 ATR or more, 70 percent body, leaving a gap | open |  |  |
| Q10 | the sweep's depth past the level in ATR, a close back inside within 1 to 3 candles, a body close beyond as continuation | open |  |  |
| Q11 | a double sweep: the Asia level and the previous day's high or low taken by the same move | open |  |  |
| Q12 | SMT pairwise: on the same 5m candle the coin takes its Asia level while BTC (or ETH) does not | open |  |  |
| Q13 | power of three: longs only after a low sweep below the New York midnight open, shorts above it | open |  |  |
| H4 | the sweep reaches into a 1H S/R zone or 1H order block and closes back out of it (the trader's late variant) | open |  |  |
| H5 | the sweep fills a 1H or 4H fair value gap and turns | open |  |  |

## Coins

| Row | What | State | Round | Result |
|---|---|---|---|---|
| M1 | all coins together | screened | p8r1 | rounds 1 to 3: no edge over shuffled facts out of sample (round-p8-1.md, ledger) |
| M2 | each coin on its own (the coin as a fact, alone and in pairs) | screened | p8r1 | rounds 1 to 3: no edge over shuffled facts out of sample (round-p8-1.md, ledger) |
| M3 | BTC leading: BTC's own touch and turn earlier the same morning | running | p8r4 |  |
| M4 | many coins at once: the coins touching or turning the same way by the trade | running | p8r4 |  |

## Combinations

| Row | What | State | Round | Result |
|---|---|---|---|---|
| C1 | every fact alone in every cell | screened | p8r1 | rounds 1 to 3: no edge over shuffled facts out of sample (round-p8-1.md, ledger) |
| C2 | pairs of facts that lift a cell alone | screened | p8r1 | rounds 1 to 3: no edge over shuffled facts out of sample (round-p8-1.md, ledger) |

## Losers

| Row | What | State | Round | Result |
|---|---|---|---|---|
| L1 | the causes of every kept category's losers, each cause a new row | open |  |  |

## The trader's locked trades

| Row | What | State | Round | Result |
|---|---|---|---|---|
| F1 | the trader's locked trades found, missed and why, every round | screened |  | rounds 1 to 3: no edge over shuffled facts out of sample (round-p8-1.md, ledger) |

## The book

| Row | What | State | Round | Result |
|---|---|---|---|---|
| B1 | the kept categories as one book, one trade per coin and day | open |  |  |
| K1 | the fake move continuation (London first moved the other way) on the first 5m and 15m close beyond and break, with absorption at the touch: 1.2R 58.5 percent, +0.263R, 57 a year, 12 passed and 0 failed | kept | p8r13 | holds on the honest years and on 2022 to 2025 (round-p8-13.md) |
| K2 | the pullback reversal (London retraced first, the daily swing with the trade, the 5m change of character at its close, 1.2R) | kept | p8r15 | every period above 0R, 41 a year, 52.5 percent, +0.147R |
| B1 | the book of K1 and K2 at 1.2R, one trade per coin and day (B2 adds G1) | kept | p8r15 | B1 89 a year 56.0 percent +0.217R 17 passed 1 failed, B2 155 a year 49.8 percent +0.196R 26 and 1 |
| K3 | the 15m reversal within 60 minutes (G1, 2R) on days London did not go straight to the level | kept | p8r17 | 9 a year, 53.6 percent, +0.591R |
| B4 | the book of K1, K2 and K3, one trade per coin and day | kept | p8r17 | 98 a year, 55.8 percent, +0.251R, 21 passed and 2 failed, every period above 0R |

## The last check

| Row | What | State | Round | Result |
|---|---|---|---|---|
| O1 | the old years 2013 to 2018, once, on the final categories | open |  |  |
