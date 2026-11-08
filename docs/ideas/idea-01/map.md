# Idea 1: the map of the full search

Written by `node cockpit/research/ideas/idea-01/map.js` from `map.json`. The method is `search-plan.md`. 45 rows: 11 open, 0 running, 34 screened, 0 kept, 0 dropped.

## Entries

| Row | What | State | Round | Result |
|---|---|---|---|---|
| E1 | reversal, a market at the 5m change of character's close | screened | p8r1 | round 1: chosen by win rate, no edge out of sample (round-p8-1.md) |
| E2 | reversal, a limit at the 5m change of character's line until London's close | screened | p8r1 | round 1: chosen by win rate, no edge out of sample (round-p8-1.md) |
| E3 | reversal, a market at the 15m change of character's close | screened | p8r1 | round 1: chosen by win rate, no edge out of sample (round-p8-1.md) |
| E4 | reversal, a limit at the 15m change of character's line | screened | p8r1 | round 1: chosen by win rate, no edge out of sample (round-p8-1.md) |
| E5 | continuation, a market at the first 5m close beyond the Asia level | screened | p8r1 | round 1: chosen by win rate, no edge out of sample (round-p8-1.md) |
| E6 | continuation, a market at the first 5m break with the push | screened | p8r1 | round 1: chosen by win rate, no edge out of sample (round-p8-1.md) |
| E7 | continuation, a market at the first 15m close beyond the Asia level | screened | p8r1 | round 1: chosen by win rate, no edge out of sample (round-p8-1.md) |
| E8 | continuation, a market at the first 15m break with the push | screened | p8r1 | round 1: chosen by win rate, no edge out of sample (round-p8-1.md) |
| E9 | reversal, a limit in the 5m gap the turning move leaves | open |  |  |
| E10 | reversal, a limit at the order block the turning move leaves | open |  |  |
| E11 | continuation, a limit back at the Asia level after the first close (weak in phase 2, read again per category) | open |  |  |
| E12 | continuation, a limit in the gap or order block the push leaves | open |  |  |

## Stops

| Row | What | State | Round | Result |
|---|---|---|---|---|
| S1 | at the sweep extreme (reversal) | screened | p8r1 | round 1: chosen by win rate, no edge out of sample (round-p8-1.md) |
| S2 | past the sweep extreme by 0.1, 0.25, 0.5 or 1 15m ATR (reversal) | screened | p8r1 | round 1: chosen by win rate, no edge out of sample (round-p8-1.md) |
| S3 | half or three quarters of the sweep from the entry (reversal) | screened | p8r1 | round 1: chosen by win rate, no edge out of sample (round-p8-1.md) |
| S4 | beyond the nearest level past the extreme or the far side (tested on the 5m line in phase 2 round 1, never per category) | screened | p8r1 | round 1: chosen by win rate, no edge out of sample (round-p8-1.md) |
| S5 | past the far side by 0.25, 0.5 or 1 ATR (continuation) | screened | p8r1 | round 1: chosen by win rate, no edge out of sample (round-p8-1.md) |
| S6 | 0.75, 1 or 1.25 of the distance to the far side (continuation) | screened | p8r1 | round 1: chosen by win rate, no edge out of sample (round-p8-1.md) |
| S7 | beyond the order block of the turn or the push | open |  |  |

## Targets

| Row | What | State | Round | Result |
|---|---|---|---|---|
| T1 | 1, 1.2, 1.5, 2 and 2.5R | screened | p8r1 | round 1: chosen by win rate, no edge out of sample (round-p8-1.md) |
| T2 | the nearest level from 1R to 2R, else 1.5R | screened | p8r1 | round 1: chosen by win rate, no edge out of sample (round-p8-1.md) |
| T3 | the first level from 0.5R to 3R, under 1R included | screened | p8r1 | round 1: chosen by win rate, no edge out of sample (round-p8-1.md) |

## The slop rule

| Row | What | State | Round | Result |
|---|---|---|---|---|
| R1 | no minimum risk, 0.5 ATR or more, 1 ATR or more | screened | p8r1 | round 1: chosen by win rate, no edge out of sample (round-p8-1.md) |

## Facts

| Row | What | State | Round | Result |
|---|---|---|---|---|
| X1 | the day before and Asia: story, range, direction, close position, Asia's range and volume | screened | p8r1 | round 1: chosen by win rate, no edge out of sample (round-p8-1.md) |
| X2 | London: its path to the touch, the minutes in, the coins at the same side, the touch volume, the open position | screened | p8r1 | round 1: chosen by win rate, no edge out of sample (round-p8-1.md) |
| X3 | BTC's daily, 4H and 1H direction and SMT | screened | p8r1 | round 1: chosen by win rate, no edge out of sample (round-p8-1.md) |
| X4 | per timeframe 5m to 1d: swing, internal structure, last break, EMAs | screened | p8r1 | round 1: chosen by win rate, no edge out of sample (round-p8-1.md) |
| X5 | per timeframe: RSI on the trade's side, RSI divergence | screened | p8r1 | round 1: chosen by win rate, no edge out of sample (round-p8-1.md) |
| X6 | per timeframe: volume against its usual level, the legs | screened | p8r1 | round 1: chosen by win rate, no edge out of sample (round-p8-1.md) |
| X7 | per timeframe: inside a gap, the nearest gap | screened | p8r1 | round 1: chosen by win rate, no edge out of sample (round-p8-1.md) |
| X8 | per timeframe: liquidity ahead and behind (liquidity swings) | screened | p8r1 | round 1: chosen by win rate, no edge out of sample (round-p8-1.md) |
| X9 | per timeframe: inside an S/R channel | screened | p8r1 | round 1: chosen by win rate, no edge out of sample (round-p8-1.md) |
| X10 | order blocks at the touch (obfacts.js) | screened | p8r1 | round 1: chosen by win rate, no edge out of sample (round-p8-1.md) |
| X11 | at the trade: minutes from the touch, the sweep depth in ATR, the wait to the fill | screened | p8r1 | round 1: chosen by win rate, no edge out of sample (round-p8-1.md) |
| X12 | at the trigger's close: the 5m and 15m state (swing, EMAs, RSI), absorption, displacement, the regime, the draw | open |  |  |

## Coins

| Row | What | State | Round | Result |
|---|---|---|---|---|
| M1 | all coins together | screened | p8r1 | round 1: chosen by win rate, no edge out of sample (round-p8-1.md) |
| M2 | each coin on its own (the coin as a fact, alone and in pairs) | screened | p8r1 | round 1: chosen by win rate, no edge out of sample (round-p8-1.md) |
| M3 | BTC leading: BTC's own touch and turn earlier the same morning | open |  |  |
| M4 | many coins at once: the coins touching or turning the same way by the trade | open |  |  |

## Combinations

| Row | What | State | Round | Result |
|---|---|---|---|---|
| C1 | every fact alone in every cell | screened | p8r1 | round 1: chosen by win rate, no edge out of sample (round-p8-1.md) |
| C2 | pairs of facts that lift a cell alone | screened | p8r1 | round 1: chosen by win rate, no edge out of sample (round-p8-1.md) |

## Losers

| Row | What | State | Round | Result |
|---|---|---|---|---|
| L1 | the causes of every kept category's losers, each cause a new row | open |  |  |

## The trader's locked trades

| Row | What | State | Round | Result |
|---|---|---|---|---|
| F1 | the trader's locked trades found, missed and why, every round | screened |  | round 1: chosen by win rate, no edge out of sample (round-p8-1.md) |

## The book

| Row | What | State | Round | Result |
|---|---|---|---|---|
| B1 | the kept categories as one book, one trade per coin and day | open |  |  |

## The last check

| Row | What | State | Round | Result |
|---|---|---|---|---|
| O1 | the old years 2013 to 2018, once, on the final categories | open |  |  |
