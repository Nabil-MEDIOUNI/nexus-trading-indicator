# Changelog

What changed, newest first. Plain English, Berlin time. The reasons are in `docs/system.md` (Decisions) and
`cockpit/research/autopsy/00_rules.md`.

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
