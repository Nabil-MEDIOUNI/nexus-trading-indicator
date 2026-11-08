# Idea 1: the map of the full search

Written by `node cockpit/research/ideas/idea-01/map.js` from `map.json`. The method is `search-plan.md`. 45 rows: 27 open, 18 running, 0 screened, 0 kept, 0 dropped.

## Entries

| Row | What | State | Round | Result |
|---|---|---|---|---|
| E1 | reversal, a market at the 5m change of character's close | running | p8r1 |  |
| E2 | reversal, a limit at the 5m change of character's line until London's close | running | p8r1 |  |
| E3 | reversal, a market at the 15m change of character's close | running | p8r1 |  |
| E4 | reversal, a limit at the 15m change of character's line | running | p8r1 |  |
| E5 | continuation, a market at the first 5m close beyond the Asia level | running | p8r1 |  |
| E6 | continuation, a market at the first 5m break with the push | running | p8r1 |  |
| E7 | continuation, a market at the first 15m close beyond the Asia level | running | p8r1 |  |
| E8 | continuation, a market at the first 15m break with the push | running | p8r1 |  |
| E9 | reversal, a limit in the 5m gap the turning move leaves | open |  |  |
| E10 | reversal, a limit at the order block the turning move leaves | open |  |  |
| E11 | continuation, a limit back at the Asia level after the first close (weak in phase 2, read again per category) | open |  |  |
| E12 | continuation, a limit in the gap or order block the push leaves | open |  |  |

## Stops

| Row | What | State | Round | Result |
|---|---|---|---|---|
| S1 | at the sweep extreme (reversal) | running | p8r1 |  |
| S2 | past the sweep extreme by 0.1, 0.25, 0.5 or 1 15m ATR (reversal) | running | p8r1 |  |
| S3 | half or three quarters of the sweep from the entry (reversal) | running | p8r1 |  |
| S4 | beyond the nearest level past the extreme or the far side (tested on the 5m line in phase 2 round 1, never per category) | running | p8r1 |  |
| S5 | past the far side by 0.25, 0.5 or 1 ATR (continuation) | running | p8r1 |  |
| S6 | 0.75, 1 or 1.25 of the distance to the far side (continuation) | running | p8r1 |  |
| S7 | beyond the order block of the turn or the push | open |  |  |

## Targets

| Row | What | State | Round | Result |
|---|---|---|---|---|
| T1 | 1, 1.2, 1.5, 2 and 2.5R | running | p8r1 |  |
| T2 | the nearest level from 1R to 2R, else 1.5R | running | p8r1 |  |
| T3 | the first level from 0.5R to 3R, under 1R included | running | p8r1 |  |

## The slop rule

| Row | What | State | Round | Result |
|---|---|---|---|---|
| R1 | no minimum risk, 0.5 ATR or more, 1 ATR or more | running | p8r1 |  |

## Facts

| Row | What | State | Round | Result |
|---|---|---|---|---|
| X1 | the day before and Asia: story, range, direction, close position, Asia's range and volume | open | p8r1 |  |
| X2 | London: its path to the touch, the minutes in, the coins at the same side, the touch volume, the open position | open | p8r1 |  |
| X3 | BTC's daily, 4H and 1H direction and SMT | open | p8r1 |  |
| X4 | per timeframe 5m to 1d: swing, internal structure, last break, EMAs | open | p8r1 |  |
| X5 | per timeframe: RSI on the trade's side, RSI divergence | open | p8r1 |  |
| X6 | per timeframe: volume against its usual level, the legs | open | p8r1 |  |
| X7 | per timeframe: inside a gap, the nearest gap | open | p8r1 |  |
| X8 | per timeframe: liquidity ahead and behind (liquidity swings) | open | p8r1 |  |
| X9 | per timeframe: inside an S/R channel | open | p8r1 |  |
| X10 | order blocks at the touch (obfacts.js) | open | p8r1 |  |
| X11 | at the trade: minutes from the touch, the sweep depth in ATR, the wait to the fill | open | p8r1 |  |
| X12 | at the trigger's close: the 5m and 15m state (swing, EMAs, RSI), absorption, displacement, the regime, the draw | open |  |  |

## Coins

| Row | What | State | Round | Result |
|---|---|---|---|---|
| M1 | all coins together | open | p8r1 |  |
| M2 | each coin on its own (the coin as a fact, alone and in pairs) | open | p8r1 |  |
| M3 | BTC leading: BTC's own touch and turn earlier the same morning | open |  |  |
| M4 | many coins at once: the coins touching or turning the same way by the trade | open |  |  |

## Combinations

| Row | What | State | Round | Result |
|---|---|---|---|---|
| C1 | every fact alone in every cell | open | p8r1 |  |
| C2 | pairs of facts that lift a cell alone | open | p8r1 |  |

## Losers

| Row | What | State | Round | Result |
|---|---|---|---|---|
| L1 | the causes of every kept category's losers, each cause a new row | open |  |  |

## The trader's locked trades

| Row | What | State | Round | Result |
|---|---|---|---|---|
| F1 | the trader's locked trades found, missed and why, every round | open |  |  |

## The book

| Row | What | State | Round | Result |
|---|---|---|---|---|
| B1 | the kept categories as one book, one trade per coin and day | open |  |  |

## The last check

| Row | What | State | Round | Result |
|---|---|---|---|---|
| O1 | the old years 2013 to 2018, once, on the final categories | open |  |  |
