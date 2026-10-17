# The edge program, Part 1: summary (D142 to D144, 2026-10-17)

The trader's prompt: find real, tested edges on every candle, every timeframe, every hour, with seven research tracks and one
judge, then build the setups and put every trade in Found. This is the checkpoint in plain words. Every number is in the files
named; every rule was written before its run.

## The answer in short

- **One edge passed the judge: the Judas swing in New York AM.** London's high (or low) is taken in New York AM's first 30 minutes
  and the 5m candle closes back inside; the first 5m change of character against the take after minute 30 is the entry, the stop
  just past the extreme since the take, the target 1.5R or 2R. Over London's high: 162 trades in ten years on 15 coins, 52 percent
  won at 1.5R, +0.29R a trade (+0.17R after the fee of 0.05 percent round trip and slippage of 0.02 percent a side), against a
  random baseline of 44 percent and +0.10R, positive in every walk forward test year. Under London's low: 227 trades, 48 percent
  at 1.5R, +0.21R (+0.08R after fees), random 41 percent and +0.02R, positive in every test year. The two variants at 2R passed
  too (46 and 40 percent won, +0.35R and +0.17R gross). That is 16 to 23 trades a year across the 15 coins: an edge, not a
  volume of trades.
- **Everything else sits on its random baseline.** 122 results were judged, 4 accepted. Of the 118 rejected, 109 did not beat
  random by 5 points of win rate or 0.10R, 74 were not positive in two thirds of the test years, 111 were negative after fees
  (several for more than one reason). The 5m change of character with the 1H swing in a killzone, the trading rules' trigger,
  wins 42 percent at 1.5R and makes +0.06R a trade on 35,517 trades: random candles entered the same way make +0.04R.
- **Fees decide the 5m.** A structure stop on 5m is about 0.3 percent of price; the round trip of 0.09 percent (fee and slippage)
  is then 0.3R of every trade. Every 5m rule that was slightly positive gross (+0.04R to +0.14R) is negative net. The 15m entries
  carry wider stops and come out near break even after fees (the 15m change of character with the 4H swing, or with the 1H swing
  and the 1H EMA, +0.10R to +0.13R gross at 3R, +0.04R or less net), still under the judge's bar against random.
- **The four accepted setups are in Found with their 778 trades** (the two targets of each of the two sides), beside the second
  round's nine setups and 4,105 trades (D141). Every trade of the 778 replays the same on the 1m candles.
- **None of the trader's 20 trades is caught by the accepted setups**: they are London reversals at the Asia level and New York
  AM has no London reversal in the four. The London finder of D134 catches the five reviewed ones. The nine setups of the second
  round and the four of this program are the system's edges; the trader's own setup remains the trader's.

## What each track found

- **A, killzone behaviour:** no window's direction leans more than six points from a coin flip given what the killzone before it
  did; after a quiet New York PM the night expands (the PM's high taken 62 percent and its low 56 percent of the time); after a
  continuing PM the night pulls back mildly (44 percent same direction). Weekends read like weekdays.
- **B, ICT:** sweeps of the previous day's and the previous 4H levels with a 5m change of character: random. The Silver Bullet
  hour: random. CRT on the Daily: +0.13R at 2R on 352 trades against random -0.06R, positive in 4 of 7 years (rejected on
  consistency). The Judas swing in New York AM: accepted. The Judas swing in London at Asia's levels: random.
- **C, SMC and supply and demand:** the first return into a 1H order block with the Daily bias, the 5m order block, the S/R
  channel, the Liquidity Swings level taken, equal highs and lows as targets, premium and discount: all random.
- **D, indicators:** volume, the EMA 8 and 14 aligned or against, an RSI extreme, the 15m RSI side of 50: random. The 15m trigger
  with the 1H EMA: +0.04R net, the best after fees of the 5m and 15m triggers, 0.07R over random.
- **E, time:** New York AM is the best window for the trigger (+0.15R gross, the only window positive after fees at +0.02R),
  London the worst after fees (the tightest stops), New York AM after a quiet London +0.15R gross on 2,463 trades (random
  +0.07R). Weekends and weekdays the same.
- **F, multi timeframe:** each alignment adds two to eight hundredths of an R over the bare trigger; the full top down (Weekly,
  Daily, 4H, 1H) +0.14R gross at 3R, 7 of 7 years positive, 0.09R over random, negative after fees on 5m.
- **G, cross coin:** the coins move with BTC (hourly correlations 0.6 to 0.9); after a BTC 5m change of character the other coins
  gain 0.04 percent in the next hour against 0.006 random, positive 50.9 percent of the time: real, tiny. Trading the other coin
  on BTC's trigger: +0.14R gross against +0.05R random, negative after fees.

## What was learned about the system

- The master dataset reads the chart right: 9 of 10 random candles match the chart's Nexus table exactly, the tenth was a stale
  first paint of the table when the chart is driven from the console (to be checked through the UI in Part 2). The cut test
  caught two bugs in the new code before any result was read (the candle time in 32 bits, the S/R channels cached stale); the
  audit of the second round's Found trades caught three (D140).
- The 36 hour close, one trade per coin at a time, no fill in a window's first 30 or last 10 minutes, and the stop beyond 3
  percent excluded, are the trading rules as the runner applies them. The Judas swing was first written with its entry inside
  the first 30 minutes and found 0 trades, which is the rules working: the entry belongs after the fake move.

## Failed ideas, kept as the record

Every rejected result with its reason is in `03_judge/ranked_edges.md`. The ideas that looked best and did not hold: CRT on the
Daily (consistency), the Judas swing at 3R (the last year negative on 32 trades), the 15m trigger with the 1H EMA (not clearly
over random), the second round's 55 percent setups (D141).

## What to research next

1. The Judas swing in New York AM in the forward test: Found fills each day, nothing is traded until live results agree.
2. The 15m as the working timeframe for a fee paying trader: the second round's search on 15m confirmations only, with the
   fee in the rule.
3. The trader's own London reversal with the trader's conditions (the quick change of character, the 1m turn, the previous day's
   level behind the stop), judged as one pre-written setup, not searched.
4. Maker orders: the 0.5 entry as a resting limit pays the maker fee (0.02 percent), which halves the cost that kills the 5m.

Files: `00_master_dataset/data_dictionary.md`, `01_definitions.md`, `my_trading_profile.md`, `02_agents/<track>/results.md`,
`03_judge/ranked_edges.md`, `04_setups/*.md`, `04_setups/my_trades_match.md`, `bugs_fixed.md`, `CHANGELOG.md`.
