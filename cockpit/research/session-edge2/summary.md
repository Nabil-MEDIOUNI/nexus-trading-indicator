# The session edge program, second round: summary (D139, D140, D141, 2026-10-17)

The trader asked for stops and targets on real levels, demand and supply zones, the S/R channels, FVGs, volume, every timeframe,
the 15m as well as the 5m, day trades only, the time outside the killzones, many trades, more than half of them won, and then for
an audit of what the system finds and more iterations toward 60 to 70 percent won.

## The answer in short

- **Nine setups hold on data they were never chosen on.** Chosen on 2022 to 2025, each wins about half its trades at 1.5R on
  2017 to 2018 (where it has trades), on 2019 to 2022 and on the check year, and makes money on each.
- **Together, 2017 to 2026, one trade per coin at a time: 3,819 trades, 50.1 percent won, +0.23R a trade, +883R.** Every year
  is in profit, from +3R on 81 trades in 2017 to +157R in 2025. The deepest fall was 24R, the longest losing run 10.
- **More than half won does not hold.** Iteration 2 asked 55 percent and three conditions: 51 setups passed on the training years
  at 55 to 62 percent, and their win rate fell to 41 to 45 percent on every hold out. None held. At 1.5R on these windows, the
  setups that survive win about half; every raise of the bar left only luck. The 60 to 70 percent is not in this data with
  these rules.
- **The audit found and fixed three bugs** before the iterations: the features of the first confirmation given to the trade on
  the other timeframe (538 trades said change of character where the candles showed a break of structure), a session split by a
  gap on a thin coin, and the previous session's behaviour missing from the position rebuilt for Found. Each has a test that
  failed before the fix. After the fixes, every one of the 4,105 Found trades replays the same on the 1m candles and the
  independent audit reads the confirmation right on all of them.
- **In the Review's Found list:** 4,105 trades of the nine setups (each setup's own, before the one per coin rule across setups),
  each with its facts, its result and the study's numbers; a sample opened in the replay showed the chart at the order with no
  swept liquidity or filled gap drawn.
- **For the evaluation:** at 1 percent risk a 24R fall breaks the 6 percent limit; at 0.25 percent a trade it stays near 6
  percent, and the nine years would have paid about 220 percent simple.

## The nine setups

| # | Setup | Trades | Won | R a trade | 2017 to 2018 | 2019 to 2022 | Check year |
|---|---|---|---|---|---|---|---|
| 1 | NY AM: London high reversal, 5m FVG off the sweep, weekdays, 5m entry, stop past sweep | 696 | 49% | +0.22 | 60% on 30 | 47% | 47% |
| 2 | NY midday: NY AM high reversal, untouched before, 5m FVG off the sweep, weekends, 5m entry, stop past zone | 442 | 53% | +0.29 | 47% on 15 | 55% | 51% |
| 3 | NY AM: London high break, high taken before, late take, weekdays, 15m entry, stop past pullback | 536 | 53% | +0.33 | 52% on 27 | 57% | 50% |
| 4 | After London: London low break, untouched before, weekends, clear path, 5m entry, stop past pullback | 452 | 50% | +0.24 | 44% on 25 | 49% | 54% |
| 5 | London: Asia low break, low taken before, in a zone, with 4H internal, 15m entry, stop past 15m swing | 478 | 50% | +0.22 | 57% on 28 | 47% | 54% |
| 6 | NY PM: NY AM low break, high volume take, prior reversed, 5m entry, stop past 15m swing | 343 | 50% | +0.19 | 30% on 20 | 48% | 54% |
| 7 | NY AM: London high break, in a 1H or 4H zone, prior quiet, 5m entry, stop past zone | 366 | 48% | +0.19 | 23% on 22 | 48% | 49% |
| 8 | NY AM: London high reversal, high taken before, in S/R, weekdays, 5m entry, stop past 15m swing | 403 | 49% | +0.20 | 50% on 28 | 48% | 51% |
| 9 | After London: Asia low break, in a 1H or 4H zone, 5m FVG off the sweep, 5m entry, stop past 15m swing | 389 | 50% | +0.20 | 47% on 19 | 48% | 51% |

All target 1.5R and enter at the close of the confirming candle. Setups 6 and 7 read badly on 2017 to 2018 but with fewer than
the 30 trades the gate asks: accepted by the rule, weak by the read. Every rule in words and each setup's numbers by window:
`v2/i3/setups.md`. The iterations and what each changed: `iterations.md`.

## How each window trades

- **London:** the Asia low. When London reaches the Asia low after it was already taken before the open, and the pullback holds in
  a zone with the 4H internal pointing down, the break continues (setup 5, 15m entry).
- **After London (11:00 to 15:30 Berlin):** the Asia low break into a 1H or 4H zone with a 5m FVG (setup 9), and on weekends the
  London low break with a clear path to the target (setup 4).
- **New York AM:** London's high, both ways. A reversal when a 5m FVG forms off the sweep on a weekday, or the sweep reached an
  S/R channel (setups 1, 8). A break when the take came after the first 30 minutes (setup 3, the strongest), or the pullback
  held in a 1H or 4H zone after a quiet London (setup 7).
- **New York midday (17:00 to 19:30 Berlin):** on weekends, New York AM's untouched high reverses with a 5m FVG off the sweep
  (setup 2).
- **New York PM:** the New York AM low break on a high volume take after London reversed (setup 6, the weakest read).
- **Outside the killzones** the session levels reverse 5 to 10 points more often than random ranges, as inside them.

## What held and what did not, across the three iterations

- Held: the nearer target (1.5R), the stop on structure (zone or 15m swing) as often as past the sweep, the 15m entry beside the
  5m, the 5m FVG off the sweep (displacement), the zone or S/R channel the sweep reached, the 1H or 4H zone, the 4H internal, the
  take after the first 30 minutes, a clear path to the target, the previous session's behaviour.
- Did not hold: the top down read with the Weekly, the Liquidity Swings level at the take, the take candle closing back, the
  tight reference range, volume on the confirmation, the Daily and 4H alignment (it held once in iteration 1 and not again),
  and every setup that asked 55 percent.

## Honesty notes

- About 2 million rules were tried in iteration 1, more in iterations 2 and 3. 2019 to 2022 and the check year were read three
  times, once per iteration, and guard less than at first. 2017 to 2018 is the clean hold out but thin: four coins traded then.
- Iteration 3's gate for 2017 to 2018 (required only with 30 trades or more) was set after seeing how thin those years are for
  iteration 1's setups, before iteration 3's hold outs were read.
- A fresh hold out needs new data. The forward test is the only clean judge left: Found fills each day, nothing is traded until
  it agrees with these numbers.
- The trader's five reviewed trades are London reversals of the Asia high or low. No accepted setup is a London reversal, so the
  nine catch none of them; the London finder of D134 to D136 catches all five.
