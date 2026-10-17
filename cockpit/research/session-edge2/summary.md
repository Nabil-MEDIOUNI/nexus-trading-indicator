# The session edge program, second round: summary (D139, 2026-10-17)

The trader asked for stops and targets on real levels, demand and supply zones, the S/R channels, FVGs, volume, every timeframe,
the 15m as well as the 5m, day trades only, the time outside the killzones, many trades, and more than half of them won.

## The answer in short

- **Eight setups held on two hold outs they were never chosen on:** 2019 to 2022 (never read by the program) and the check year.
  Each wins 47 to 56 percent on both and makes money on both.
- **Together, 2019 to 2026, one trade per coin at a time: 3,214 trades, 50.3 percent won, +0.23R a trade, +753R.** Every year
  is in profit (2019 +42R, 2020 +36R, 2021 +75R, 2022 +111R, 2023 +120R, 2024 +136R, 2025 +135R, 2026 so far +99R).
- **The deepest fall was 20.5R and the longest losing run 16.** At 1 percent risk that still breaks the evaluation's 6 percent
  limit. At 0.25 percent risk a trade the deepest fall is about 5 percent, and the eight years would have paid about 188 percent
  simple, about 24 percent a year.
- **Day trades:** the medians are 0.2 to 9 hours, every trade is closed within 36 hours (193 of 3,797 closed at the 36 hours).
- **3,797 trades in Found** (each setup's own, before the one per coin rule across setups), each checked against the 1m candles:
  every fill, stop, target and 36 hour close the same.

## The eight setups

| # | Setup | Trades | Won | R a trade | 2019 to 2022 | Check year |
|---|---|---|---|---|---|---|
| 1 | London: Asia low break, low taken before, in S/R, 15m entry, stop past 15m swing, 1.5R | 762 | 51% | +0.21 | 51%, +0.21 | 48%, +0.10 |
| 2 | NY AM: London high reversal, 5m FVG off the sweep, weekdays, 5m entry, stop past sweep, 1.5R | 665 | 49% | +0.21 | 47%, +0.17 | 47%, +0.17 |
| 3 | NY AM: London high break, shallow take, CHoCH, 15m entry, stop past pullback, 1.5R | 375 | 53% | +0.33 | 51%, +0.28 | 56%, +0.41 |
| 4 | NY midday: NY AM high reversal, untouched before, 5m FVG off the sweep, weekends, 5m entry, stop past zone, 1.5R | 427 | 53% | +0.30 | 55%, +0.33 | 51%, +0.25 |
| 5 | London: Asia low break, CHoCH, weekdays, 5m entry, stop past zone, 1.5R | 527 | 51% | +0.24 | 52%, +0.26 | 51%, +0.25 |
| 6 | NY AM: London high reversal, high taken before, with Daily and 4H, CHoCH, 5m entry, stop past 15m swing, 1.5R | 338 | 50% | +0.22 | 49%, +0.19 | 49%, +0.18 |
| 7 | NY AM: London high break, high taken before, in a zone, CHoCH, 15m entry, stop past pullback, 1.5R | 329 | 50% | +0.26 | 48%, +0.21 | 54%, +0.36 |
| 8 | NY AM: London high reversal, high taken before, in S/R, weekdays, 5m entry, stop past 15m swing, 1.5R | 375 | 49% | +0.20 | 48%, +0.17 | 51%, +0.23 |

Every rule in words, each setup's numbers and the eight together by year: `v1/i1/setups.md`.

## How each window trades

- **London:** against Asia, the low. When London reaches the Asia low first it keeps going down (setups 1 and 5): the break,
  entered on the 5m or 15m structure break, the stop on structure (past the zone or the 15m swing).
- **New York AM:** against London's high, both ways. A reversal of the take of London's high (setups 2, 6, 8) when a 5m FVG forms
  off the sweep, or the higher timeframes agree, or the sweep reached an S/R channel. A break of London's high (setups 3, 7)
  when the take was shallow or the pullback held in a zone, entered on the 15m.
- **New York PM:** no setup held. Its candidates passed training but failed a hold out.
- **Outside the killzones:** the session levels reverse more often than random ranges there too (5 to 10 points, the same as
  in the killzones). One setup held: between New York AM and PM on weekends, New York AM's untouched high reversed.

## What changed from the first round, and why it works better

- **Nearer targets:** at 1.5R the setups win half their trades; the far level targets of the first round won 10 to 44 percent.
  Of the 294 candidates, 236 target 1.5R.
- **Stops on structure:** past the zone the sweep reached or past the 15m swing, not only past the sweep's tip: 5 of the 8.
- **The 15m confirmation:** 3 of the 8 enter on the 15m close.
- **The conditions are the trader's:** a 5m FVG off the sweep (displacement), the zone or S/R channel the sweep reached, the change
  of character, the higher timeframes agreeing.

## What was left out, and the caveats

- **About 2 million rules were tried on the training years.** Many passed there by luck: 294 candidates, and only 8 held on both
  hold outs. The hold outs were read once.
- **The check year was read before**, by the first round, for five other setups. 2019 to 2022 is the clean hold out.
- **Volume** passed in no accepted setup: the take or the confirmation on high volume did not hold.
- **The morning the US clocks change**, a session can start an hour off the New York clock: one trade fell outside its window and
  was left out.
- **The trader's five reviewed trades** are all London reversals of the Asia high or low. No accepted setup is a London reversal,
  so the eight catch none of them. The London finder of D134 to D136 still catches all five.
