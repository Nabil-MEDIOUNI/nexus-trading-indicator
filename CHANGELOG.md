# Changelog

Kept at the trader's request from the edge program (D142) on. The decision log in `docs/cockpit.md` section 0.3 holds the reasons;
this file lists what changed, newest first. Plain English, Berlin time.

## Unreleased, branch `edge-program`

### 2026-10-18, the autopsy program (D145 to D147)

- Five tabs instead of nine pages: Trade (the Chart, the Plan), Setups (the setups, Found, Live now), Journal (your trades, their reviews, the statistics), Research, and Settings behind the gear. Each tab's views sit in a row under the bar, the Journal's own tabs reused. The old addresses forward (`/plan`, `/chart`, `/playbook`, `/review`, `/analytics`). How it works tells the five tabs. (D146, plan 11.6)
- The research found no condition that lifts the 13 old setups to 60 percent: the winners and the losers look the same at the entry on every read. The new search works on every 5m structure event and every level take of the last 4 years, mixes the conditions of the whole system, both sides, every window, and judges each rule on its own trades one at a time per coin, each year at 60 percent, both coin groups, against random, and against the same search on shuffled outcomes. Result: 384 setup variants in 26 families, 26,385 trades over the 4 years, each variant at 60 percent or more on its own trades, all together 58 percent and +0.41R a trade; on shuffled outcomes the same search finds about one rule in five of that count, so the list is mostly signal and the live rows are the judge from here. One leak was found and closed on the way (a feature read after the entry), and its first result thrown away. (D145, D147, plan 11.1 to 11.4, `cockpit/research/autopsy/`, the report in `docs/cockpit.md` 0.13)
- Found holds the newest 9,000 of those trades under the source autopsy, named by family and conditions; the second round's nine and the Judas swings left Found and the detector (half won, their record stays on the Setups page). The Setups page shows one section per family with its variants, each year and the random baseline, and "Every trade of this setup in Found" filters the whole family. (D145, plan 11.4)
- The detector raises every setup on every coin, whether or not the coin has a trade open: a row on a busy coin says "Another trade of this coin is open" with the other setup's win rate and backtest beside its own. Your call, the system hides nothing. The 392 variants run live from one file of definitions, read by the same module as the research, in 12 seconds for the 15 coins. (D147, plan 11.5)
- Found takes setups in the Asia window too, and a setup's name can carry its conditions. (D145)
- Fees are not mentioned anywhere any more, not in the research, the judge, the app or a report. (D145)

### 2026-10-18

- Settings has a Trading page: sounds on or off, the account's size, target, floor and day stop, risk per trade, the coins watched and the setups active. The live setup alerts and the Plan follow them. (D143, plan 10.10d)
- One trade, two records linked: a review's "Log in the Journal" makes the journal trade from its position and the two point at each other. Add trade takes the setup, how you felt and what went wrong. The Review shows Similar trades under the position: your other trades of the setup and what the setup did in Found. (D143, plan 10.10d)
- Analytics: each setup beside its backtest, by killzone, by coin, by timeframe, by weekday, after a loss, what each mistake cost. How it works describes the Cockpit as it is now. (D143, plan 10.10d)
- Research, Playbook and Plan are pages now, no longer Coming soon. Research shows the research folder's record (the edge program's summary, the judge, the definitions, each track, the second and first rounds, the concept findings, the trading rules, this changelog) and takes a new research question. Playbook has one page per validated setup with its rules and numbers and a link to every one of its trades in Found. Plan shows the day's killzones in Berlin time, the R used today against the 1R day stop, the open trades, the setups forming or running now, every coin's bias on the Daily, 4H and 1H with the previous day's and 4H's levels, and the Step by step rules. (D143, plan 10.10a to 10.10c)
- Live detection: the validated setups run on the live candles every five minutes; Found has a Live view with Forming, Entry and Running rows, and the page says a new forming or entry out loud with a toast and a sound. (D143, plan 10.9)
- Price alerts on the chart and on every page (the bell in the top bar): set at the price under a right click or by a typed price, named, listed, edited, deleted, drawn as a price line, fired by the live price with a toast, a notification and a sound. Add to Review from a right click on a drawn position. (D143, plan 10.8)

### 2026-10-17

- Part 1 checkpoint (D144): the seven tracks run on the 15 coins (122 results), the judge accepted the Judas swing in New York AM over London's high and under London's low (4 results), 778 trades posted to Found, `research/edge/summary.md`.

- The edge program started (D142, section 0.12): the plan's phase 10, this file, `cockpit/research/edge/`.
- Stage 0: the master dataset (`engine/features.js`, 127 features per candle on 5m to Weekly, `research/edge/00_master_dataset/build.js`, the data dictionary, the cut test); two bugs of the new code fixed before any data was read (`research/edge/bugs_fixed.md`). Stage 1: `01_definitions.md`. Stage 2: `my_trading_profile.md`. Stage 3 scaffolding: the shared library (trades by the trading rules, fees as a sensitivity, the random baseline, walk forward), the runner, 51 hypotheses in seven tracks, the judge's rules J1 to J5, the setup builder.
- Before the branch, on `foundation` (D137 to D141): the session edge program's two rounds, the audit of every Found trade and
  three bugs fixed (the features at the trade's own confirmation, a session box split by a gap, the previous session's
  behaviour missing from the rebuilt position), nine setups in Found at half won and +0.23R a trade.
