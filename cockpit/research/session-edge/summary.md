# The session edge program: summary (D137, 2026-10-17)

The trader's plan, run from start to finish: what London, New York AM and New York PM do against the session before them, which
structure, levels and entries turn that into R, setups checked on a year kept back, and every trade in the Found list. 15 coins,
2022-10-17 to 2026-10-17, R without fees. Definitions: `01_session_behavior_study/definitions.md`. Every rule was written before
its run and fingerprinted in `cockpit/research/findings/ledger.json`. 715 comparisons in all (80, 225, 45, 360, 5).

## The answer in short

- **Three setups held on the check year, all New York.** Together over the four years: 1,500 trades, +234R, +0.16R a trade. On the
  check year alone: 393 trades (about 7.6 a week), +57R, +0.15R a trade.
- **They are small edges with long losing runs.** The deepest fall from a peak was 44R on the check year and 48R over four
  years. The longest losing runs: 35, 16 and 14 trades. At 1R = 1 percent of the account that breaks the evaluation's 6 percent
  limit many times over. These setups are not for the evaluation at 1 percent risk. At about 0.1 percent risk they stay inside
  the limit and the check year would have paid about 5.7 percent.
- **London had the strongest scenario of phase 1 but no setup:** its best rows paid +0.31 to +0.44R a trade, but on 61 to 124
  training trades, under the 200 the rules ask.
- **2,512 trades went into Found** (the three setups and the two candidates that failed the check, labelled candidate). Each was
  checked against the 1m candles: all fill inside the killzone window, and 2,510 exit exactly as the minutes say (2 have a hole
  in the minute history at the exit).
- **None of the trader's five reviewed trades is caught by the new setups**, because all five are London. The London finder
  (D134 to D136) catches all five, as its test proves.

## The setups

| Setup | Status | Four years | Win | Average R | Check year | Longest losing run |
|---|---|---|---|---|---|---|
| New York AM, London high reversal, London high taken before, 0.5 entry, target previous day | Accepted | 563 | 10% | +0.199 | +0.163 on 156 | 35 |
| New York AM, London high reversal, London low taken before, CHoCH close entry, target 2R | Accepted | 319 | 39% | +0.166 | +0.163 on 98 | 16 |
| New York PM, AM low reversal, AM high taken before, CHoCH close entry, target 1.5R | Accepted | 618 | 44% | +0.112 | +0.115 on 139 | 14 |
| New York PM, AM high reversal, AM high taken before, Daily and 4H against, CHoCH close entry, target 3R | Candidate | 719 | 27% | +0.096 | -0.026 on 156 | 23 |
| New York PM, London high reversal, London high taken before, FVG entry, target previous 4H | Candidate | 293 | 24% | +0.266 | -0.052 on 70 | 15 |

Each setup's rules and numbers by year, coin group, weekday and weekend: `05_setups/v1/<setup>.md`.

## The phases

1. **Behaviour** (`01_session_behavior_study`): each killzone splits about a third nothing, a third continuation, 28 to 29 percent
   reversal. After a sweep continuation is more common, but real session levels reverse 5 to 10 points more often than random
   levels of the same distance: 15 strong scenarios, all reversals, none continuation.
2. **Structure** (`02_structure_layer`): v1 had a look into the future (two filters read to the killzone's end, "5m swing turned"
   rose 0.4R). v2 reads every filter at the order, and the rise was gone. Kept: the Daily and 4H swing against the trade
   (London after the Asia high was taken before, and New York PM), the 5m EMA with the trade and the confirmation within 6
   candles (New York PM).
3. **Levels** (`03_levels_layer`): the sweep also taking the previous 4H high or low lifted four scenarios, London most (+0.21R on
   163). Previous day's levels and equal highs or lows did not.
4. **Entries** (`04_entry_models`): 4 entries times 6 targets on each scenario. Five candidates met every condition (+0.10R, 200
   trades, positive in 2 of 3 years and in both coin groups). The CHoCH close entry won three of the five.
5. **Setups** (`05_setups`): three of five held on the check year.

## What we learned

- The reversal edge sits where a side of the reference range was already taken before the open: 13 of the 15 strong scenarios.
  Then the first side the killzone reaches turns more often than random, whether it is the side taken before (New York AM at
  London's new high) or the other one (New York PM at New York AM's low after AM's high was taken).
- Structure alignment did not help the reversal. Where the Daily and 4H mattered, they helped when against the trade: the
  reversal of a sweep that ran with the higher timeframes.
- The previous 4H level inside the sweep is the one level that adds.

## What to research next

1. **London on more years.** The strongest London rows failed only the trade count. The history holds BTC from 2013, ETH from 2015,
   XRP 2017, ADA 2018: a new study (rules first) of London's scenarios on 2017 to 2022, never read, would answer it.
2. **Risk for the evaluation.** The losing runs decide whether a setup can pass a 6 percent limit. A study of risk per trade, of
   one trade a day at most, and of the trader's own filters (the confirmation within six candles, the 1m turn) on the losing runs.
3. **A forward test** of the three setups: the Found list fills each day, the trader reviews them, nothing traded until the
   forward test agrees with the check year.
4. **The finder learning from the trader's reasons** (plan 9.123): every Not my setup reason as a candidate rule.
