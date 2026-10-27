# Changelog

What changed, newest first. Plain English, Berlin time. The reasons are in `docs/system.md` (Decisions) and
`cockpit/research/autopsy/00_rules.md`.

## 2026-10-26 night, branch `concepts-research`: the killzone research, stages 0 to 3

- The trader's program `cockpit/research/autopsy/09_concepts/00_program.md` (version 35) run with a workflow from stage 0, stop
  time 07:00 Berlin on 2026-10-27. The checklist `09_concepts/ledger.md` is ticked only by `09_concepts/check.py` from result
  files (21 tests), the fixed values are `09_concepts/rules.md` for the trader's sign off, the long jobs run through the one
  queue `09_concepts/run_detached.ps1`, the items that need the trader are on `09_concepts/review/index.html` (35 definitions
  with 105 chart examples cut at the moment, the sign off, the workload: 12 evenings of 45 minutes).
- Stage 0 found: the account rules give about 22 passes a year at 60 percent and 1.5R with three signals a day, not 50
  (`01_audit/aim.md`). The eight families on your trades with the 2 minute delay: 61.4 percent on 7,708 trades and 15.7
  passes a year on the learning span, 43.2 percent on the used up months (`01_audit/score.md`). The validation and exam years
  were judged on once by three retired programs (1,197 candidates, 17 accepted, none running), and the families' condition
  vocabulary descends from one of them (`01_audit/unread.md`), so the trader decides whether those years stay the exam.
  29 of the 98 setups carry a feature the chart does not draw (`01_audit/features.md`). Wald's test for the new weeks decides
  in 44 trades on average at 60 percent (`08_loop/wald.md`). The outage rule of rules.md was rewritten before the sign off
  (an outage is a run with no BTC candle), the futures against spot comparison is being redone on each series' own levels.
- Stage 1: unit 403 of 405 (2 skipped), server 437, browser 258 passed over the eight files one at a time on Chrome, lint
  clean except the files the fix up agents still hold. The TradingView captures of the eleven uncovered coins taken into
  `%LOCALAPPDATA%/nexus-cockpit/research/concepts/tv/`.
- Stage 2: the common data specified once in `09_concepts/02_common/SPEC.md` (the events table, the touch outcomes on every
  geometry, the chart reading of the 28 factors, the cut test, the random baseline, the planted edges) and built from it by
  the stage 1 and 2 workflow. The state at the stop is in the ledger's Handoff.
- Version 36 of the program at 23:00 Berlin, the trader's word: no manual work. The review page is retired, a chart reader
  (a Claude agent reading screenshots of the Cockpit's own replay on a probe server, never 8000) replaces every reading by
  the trader, the open questions were decided by delegation in `rules.md`, which is signed and fingerprinted.
- The definitions checked against the engine and 105 Cockpit chart moments: 11 of 35 differed from what the chart draws and
  were made to match it (`rules.md`, 2026-10-27 03:15), the common data rebuilt with a test for each.
- Stage 2 built: 268,653 learning touches played on every geometry, the 28 factors read at each, the cut test 0 of 240
  million values after two look ahead leaks were closed, the random baseline 41.95 percent at 1.5R (cells are judged
  against it), the bad prints over 10 percent cut, the perpetual 1m candles of four years stored.
- Stage 3: the second independent script agrees on 2,758 of 2,758 trades (after a stop rounding was removed), the events
  on 2,160 of 2,160 levels with the independent calculator, the chart reader at kappa 1.00 on Time, 0.90 on Bias (too many
  ties on the EMA), 0.80 on Approach, 0.65 on Location after two rounds.
- The eight families on the validation years, read once: 41.7 percent at 1.5R on 2,727 trades, no setup held.


## 2026-10-25 night, branch `deep-research`: the deep research, seven stages, done

- The rules written first in `00_rules.md` ("The deep research"): the hold out is every fourth week of the four years
  2022-04-25 to 2026-04-25 (52 of 209 weeks), never read while learning, read once per round at the end. The answers in
  `research/autopsy/07_scenarios/deep.md`, the scripts and tables in `research/autopsy/08_deep/`, the data in
  `%LOCALAPPDATA%/nexus-cockpit/research/deep/`, a shelf of their own on the Research page.
- Stage 1, the map (`map.md`): 164,076 session, day and overnight takes and 1,168,395 indicator level takes in the four
  years. Eight of ten takes turn within ten minutes on every level in every window, the median turn runs 1.1R before the
  stop, the raw reversal wins 41 to 43 percent at 1.5R everywhere, the best raw pairs 44 to 47.
- Stage 2, the families' winners and losers (`winners_losers.md`): the year (51 percent in the last of the four), the 4H
  EMA between its lines, the speed of the turn, the position in the swing leg, the 4H volatility, 4 to 6 points each. The
  stop is wicked on the 1m candle in 7 percent of the losers, not 24.
- Stage 3, the search with four conditions on every pair without a setup, every trigger and exit, the shuffled control
  beside it (`search.md`): 437 session rules, 1,253 level rules at 60 percent on the learning set (the shuffle 199 and 0).
  A leak in the level base (a column that read a later 15m event, the 1m trigger reading the later 5m turn) was found on the
  first run, closed, and the 42 level searches were run again.
- Stage 4, the retracement entry as a trigger (`retrace.js`): 36 percent at 1.5R on 11,500 fills, the clear signals no
  better, 2 rules kept at 1.5R.
- Stage 5 and 6, two rounds with the hold out read once each (`changes.md`, `round1.md`, `round2.md`): none of the ten
  changes holds, the 1,384 robust rules make 44 percent on the hold out and the system with them passes 10 and fails 6
  against the families' 20 and 0 (in sample), the 38 rules of 200 learning trades or more make 54 percent, 19 and 2. Two
  rounds added nothing, the loop stopped. The hold out survivors are candidates only the forward record can judge.
- Stage 7: nothing changed the detector, the eight families run paused as they were. Suites green: unit 403 of 405 (2
  skipped), server 437, browser 262 of 263 (1 skipped) on Chrome, lint, build. `docs/system.md`, `00_rules.md`, `README.md`
  say the state.

## 2026-10-25 evening, branch `level-audit`: the scenario research and the loss autopsy loop

- The seven scenarios in the trader's words, written in `00_rules.md` before the run, each tested alone on clean levels at
  1R, 1.5R and 2R, by window, by year, against random, the four years and the six exam months apart
  (`03_judge/scenarios.py`, `07_scenarios/scenarios.md`): none is a setup alone (42 to 50 percent at 1.5R, random 40), so
  nothing was combined. The stop is not the lever either (the sweep, zone and swing stops win 40 to 41 percent on the same
  takes).
- The loss autopsy loop (`03_judge/loss_autopsy.js`, `lessons.py`, `07_scenarios/lessons.md`): every losing take read on
  the 5m candles, ten lessons with three fixed values each, the shuffled control beside every real number, the exam once a
  round. No lesson holds; the "sweep of the stop" is one loser in six. The loop stopped after one round.
- The account simulation (`06_picks/accounts.py`, `07_scenarios/accounts.md`): the families' trades through evaluation
  accounts, 80 accounts in the four years with 76 passed, 5 on the exam months with 3 passed and 1 failed.
- The full search on the rebuilt base with the scenario columns as conditions and its shuffled control, judged on the exam
  (`03_judge/exam.py`, `07_scenarios/search.md`): 187 rules kept on the four years against 29 shuffled, 12 at 60 percent
  on the exam, about what chance gives, all of them together 39.6 percent on the exam. Nothing goes live; the 12 are in
  `04_setups/candidates.json`, not run.
- The engine: four overnight-level pairs (`Asia|gap`, `London|gap`, `NYAM|gap`, `NYPM|gap`), the detector and the trade
  builder read the five scenario columns and the sweep risk for both kinds (live against the backtest 48 of 48 on five days).
- The robustness test rewritten in `00_rules.md` to be consistent with the judge's minimum of 120 trades.

## 2026-10-25, branch `level-audit`: the clean system

- The engine knows when a level is used: a 1m wick that reaches a level kills it, on every timeframe, for good; a zone or an S/R
  channel is used on its first touch; a setup's take happens inside the window it trades. One reader of a level's state,
  `cockpit/engine/level-ledger.js`, read by the detector, the backtest, the forward test and Live. Eleven causes fixed, each
  with a test that failed before (`cockpit/tests/level-audit.test.js`), the symptoms at zero, an independent calculator written
  from the rules alone agreeing on 1,558 levels of 60 days to the minute, Live against the backtest 734 of 734 on 45 days. The
  audit: `cockpit/research/audit/`.
- The old 347 setups stood on the broken levels (69 percent of their backtest trades) and leave: removed from the repo (git keeps
  them), their forward record archived by the server.
- Eight families, 98 setups, built on the fixed engine, kept by the search at 60 percent on the four years to 25 April 2026,
  the level taken inside the window, now run the detector (`cockpit/research/autopsy/04_setups/`). Recounted over the last four years to today they
  stand at 58.7 percent over 11,306 trades (the last 12 months at 52.7), and none has yet held 60 percent on months it had not seen, so the forward
  record from today is their exam. Live offers their trades to the account in the book's order from the moment the trader
  presses Start.
- The system starts paused; Start in the top bar starts it. The app started fresh: Forward, Statistics, the account and the
  log from today; the Backtest page holds the eight families' trades only.
- The repo cleaned: the old research records, outputs and search runners removed, the builders kept; `README.md`, `CLAUDE.md`,
  `docs/trading-rules.md` and `docs/system.md` rewritten; the Research page shows the record that stands; the Backtest page
  lists each family's setups in one table with their own numbers. The Improve page's Run the backtest says it is not wired to
  the families yet instead of failing halfway.
