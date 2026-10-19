# Changelog

Kept at the trader's request from the edge program (D142) on. The decision log in `docs/cockpit.md` section 0.3 holds the reasons;
this file lists what changed, newest first. Plain English, Berlin time.

## Unreleased, branch `edge-program`

### D158, nothing stale and nothing missed after the computer sleeps (2026-10-19)

- The server ends every open forward trade itself from the 1m candles, whatever the detector last said; a run on stale candles never reopens one.
- After a wake the detector waits for the candles, runs at once and reads back to its last run (14 days at most).
- Live shows Catching up instead of old rows until the server has checked everything since the wake.
- Fixed: every detection failed from 2026-10-18 22:06 (a review name too long for a forward loss).
- Remove from review keeps the trade in Forward or Backtest; Reviews shows where each trade comes from; the lists show each setup's rank.

### D157, the review loop and the calm desk (2026-10-18, not committed)

- Alerts: one toast, one sound and one desktop notification a check, then 30 seconds of quiet; a mute on the bell.
- Add to review on every system trade, the trade stays in its list; forward losses go to Reviews by themselves; a taken trade still gets its result.
- Retire a setup family on its page: no new trades, no alerts, its record kept.
- The replay plays past the last closed candle to the present and back; a stop inside a forming candle shows.
- A forming trade shows its planned position and the level taken; a setup that ended without a trade leaves Live.
- Live: soft green and red rows, hyphens in empty cells, stacking family and day rows that fold, a footer of live facts.
- The rail's foot holds Help and Settings; the price chip says Live prices; tooltips keep to one line; no scrollbar gutter.
- No Mine anywhere; Statistics System first and compact; the setup picture's steps and conditions in plain sentences.
- Settings in cards that save by themselves.
- Every closed system trade checked on the 1m candles; a system trade's review ends with Keep, Improve or Retire.
- Live's cards show the windows between the killzones, each with its open and closed trades; the footer counts down to the next check.
- Speed: the server answers on the IPv6 loopback (200 ms less a request on localhost), Statistics 2.6 s to 0.23 s.
- The server tests clean their temp folders (3 GB of them deleted).

### 2026-10-18 evening, dates and pages (D156), not committed yet

- Every list of trades filters by date: today, yesterday, the last 7 days, this or last month, this or last year, any month or year with trades, or a range of days. One day is a range from that day to that day.
- Lists show 100 trades a page, with Previous and Next.
- A sticky row no longer lets the rows behind it show through, on any page.
- The logo takes you home.
- The top of every trade list is simpler: the search, the dates and one Filters button that opens over the list.
- Each day row says how many trades won and lost and the day's R.
- Only a newly forming trade alerts you. Entries, wins and losses close quietly.
- Info icons explain the ranking, the progress bar and the statistics, and their tips stay while you read them.

### 2026-10-18 evening, the desk's fourth pass (D155), not committed yet

- Live shows only trades from setups with a record. A forming trade now carries its setup's name, so you see its rank, its backtest and its forward test.
- A trade goes from Forming to In trade. Waiting for entry only shows while a trade actually waits.
- A trade still open opens on the chart at the present. A closed one opens at its entry.
- How this setup works is drawn for the trade's own side, in two plain sentences and fewer colours.
- Notifications can be filtered, marked read, removed and cleared, and each one opens its trade.
- The plus at the price scale keeps the crosshair still and only asks for a name.
- The Chart's Live trades lists every coin. A click opens the chart on that coin with the position drawn.
- Statistics reads the forward test, the backtest or the system as a whole, with profit factor, the longest losing run and a record by year.
- Pages show a skeleton until their data is in. On Live the header and each setup's row stay in view while you scroll.

### 2026-10-18 evening, the desk's third pass (D154), not committed yet

- Live is the home page. The killzone cards sit on top, then every trade the system found that is still open, whatever day it began. The trades are grouped by setup, the setups with the best record come first, and each row shows the live price, the open R, how far it is from stop to target and its step: Forming, Order placed or In trade.
- Forward, Backtest and Reviews all use the review page you know: the list beside the chart, fast switching, each trade at its own address. Forward holds the closed trades of the live system, Backtest the trades of the research program.
- A trade of the system goes straight to Review with Claude. Its page draws how the setup works, as a small line chart with the sessions, the level, the entry, the stop and the target, and lists its conditions.
- Statistics reads the forward test, and sets each setup's live record beside its backtest.
- The Chart has no Take button and no date picker. Replay and Alert carry their icons. Alerts is a list with a plus, and a plus at the price scale sets an alert where the crosshair is.
- Settings is one short page. Every coin shows checked when all are watched.
- The top bar stays put while you scroll. How it works shows the loop in five steps.

### 2026-10-18 afternoon, the desk (D148 to D152), not committed yet

- One rail of three areas on the left: Journal (home, your forward test), Chart (where you trade), Backtest (the system's record), with Settings behind the gear. The tabs and the row of views are gone. Every place has its address and the old ones forward. (D148)
- The Journal is the home page: Today with the killzones, the R used today, the next killzone and your notes of the day, then Now with every setup the detector sees forming, at its entry or running, each with Chart, Take and Skip. Take makes the trade, links it to its review and opens its page. Then Open and Closed on the same page, and Statistics. (D148)
- Every taken trade has one page at its own address: the chart replayed from the entry, what happened, the talk with Claude, your verdict and the script. A found trade has the same page under Backtest. Nothing is drawn on TradingView from the Journal any more. (D148)
- The Chart is built like TradingView: the top bar with the symbol, the timeframes, Indicators, Replay, Alert, a screenshot, fullscreen and Take; the drawing tools on the left; a right rail that opens the watchlist, the alerts, Now, the plan of the day or your notes; a bottom bar with the ranges, Go to date and the clock. (D149)
- The bell is one list of every signal: price alerts, setups forming, entries and closed trades, each with a link to its place, the new ones counted. (D150)
- The Backtest draws the edge: the road of the program on its home with the 26 families, and on each family's page the chain of the trade as a picture and its four years against random. (D151)
- Statistics shows the System Quality Number with its band in words. (D152)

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
