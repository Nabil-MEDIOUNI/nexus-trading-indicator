# What the code already holds, step by step

Board line 1.7. Read in the code of `lab` at a2a5ed7, on 12 December 2026. "Holds" means the file is there and its own
tests pass (unit 570 of 572, 2 skipped, server 1192 of 1192, on this laptop). Each piece still answers a hand-made case
before one of its numbers goes in the report.

## Step 2. Say the family

- **Holds.** An idea read back in words, and the facts a condition may name: `tools/condition-cli.js` (check, setup,
  catalogue), `tools/fact-catalogue.js`, `tools/rule-kit.js`. Session highs and lows taken: the fact `taken`, read at
  5m closes, for the last 6 hours.
- **Holds.** The session clock by New York, with the weeks the clocks change apart: `engine/market.js`.
- **Missing.** A take at the price of the line. The engine and the chart take a line at a price beyond it
  (`engine/map-events.js`). The lab reads both today (`research/lab/mornings.js`). The reader needs a fact of its own.
- **Missing.** The map of a family: one rule that puts every morning in one of Early, London, Late or inside.

## Step 3. See it, and count it

- **Holds.** Examples, 3 clear, 3 near misses and 2 hard, cut at the trigger: `tools/search.js`. The count by part:
  `condition-cli.js` count, `search.js` count.
- **Holds.** The silences of the exchange: `engine/silences.js`, twin of `server/silences.py`.
- **Missing.** The first take read on 1m candles. The reader decides at 5m closes. The lab counts by the minute.
- **Missing.** Ties at the line counted apart. The watch on live candles, compared each finished day.

## Step 4. What price did, from the event to the end of the day

- **Holds.** Paths, the fan, which came first, the range of luck from whole days, the year check: `tools/paths.js`,
  `search.js`.
- **Missing.** A path to 23:59. Paths stop at the expiry of the window. A path that starts at the taken line, not at the
  next close.
- **Missing.** The splits by bias and by the board of levels. The ledger of tries: no file in the code keeps one.

## Step 5. Mark the trade, and name the variants

- **Holds.** A setup written as data, one reader for the check, the backtest and live: `tools/condition-reader.js`.
  `problems()` says what is wrong with a setup.
- **Holds.** The cut test, for the reader: `tests/condition-reader.test.js`.
- **Missing.** The trades you can take (an alert plus your time). The noise test. A variant as two setups, one a side,
  from one file of yours.

## Step 6. Prove it

- **Holds.** The backtest of a locked setup with random moments as its baseline: `tools/scout.js`,
  `server/simulator_scout.py`. The sealed agreement check and "mine or not mine": `server/simulator_check.py`,
  `server/simulator_mine.py`.
- **Missing.** The random baseline on the side (side flipped at random). The lab count of Check visits.

## Step 7. Play the accounts

- **Holds.** The account code against the firm's three limits: `server/trader_book.py`. The bodyguard: only earned
  setups, one trade at a time, the stronger record first, and the account runs: `server/simulator_guard.py`.
- **Missing.** Your own limits: the day stop at 1R, 5 trades a day, 3 on one side, risk halved at -3 percent. No line of
  `trader_book.py` or `simulator_guard.py` names them.
- **Missing.** Kraken's day from 00:30 UTC. Your decision of 25 November names it. No line of the account code does.

## Step 8. The blind year, the bridge, then live

- **Holds.** The exam, once a version, with its ledger: `server/simulator_exam.py`. The live detector and its replay
  against the backtest: `tools/detect-live.js`, `server/live_detect.py`, `tools/live-vs-backtest.js`,
  `tools/stress-forming.js`.
- **Missing.** The early alarm, the bands and the ladder of ranks. The lab runner for the watch, the shadow run and the day
  check.

## Step 10. Live, accounts and payouts

- **Holds.** The alerts, on the computer and on the phone: `server/notify.py`.
- **Missing.** Your fills and the ledger of accounts. The ranks read by the bodyguard.

## Step 11. Review, retire, improve

- **Missing.** The weekly page: each live variant against its two bands.

## The replay

- **Holds.** Blind windows, served once, a window to the end of its day, the strict player plays your trade:
  `server/simulator_courses.py`.
- **Missing.** Windows that come back, for Gate 2. A date is dealt once, and nothing deals it again.

## The whole road, after Step 2 (13 December)

Your decision of 13 December: the lab leverages the platform as it is (the chart, the indicators, the engine, the
candles, the strict player, the account code, the exam and the detector) and builds what is missing in the lab. The
Simulator is not changed. Each line below is built and tested before the step that needs it. Done marks what exists.

| Step | What is missing | Where it is built | State |
|---|---|---|---|
| 2 | The map of the family, the take at the price | `research/lab/family-map.js`, `clocks.js` | Done |
| 3 | The touch at the price on the charts and the engine | the platform, its own branch | Before Step 3 counts |
| 3 | The first take on 1m candles, ties at the line apart, the count on the whole history | the lab, on the map | Step 3 |
| 3 | The watch on live candles, compared each finished day | the lab runner | Step 3 |
| 4 | A path from the taken line to 23:59, read at 15:30 and 23:59 | the lab, on `tools/paths.js` | Before Step 4 |
| 4 | The splits by bias and by the five places of the levels | the lab | Step 4 |
| 4 | The ledger of tries | the lab | Before the first split |
| 4, 5 | The replay page: Study days only, at the touch, the decision saved before the rest is shown, no morning twice | the lab, on the platform's chart | Before blind batch 1 |
| 5 | A variant as two setups, one a side, from one file of yours | the lab, on `tools/condition-reader.js` | Step 5 |
| 5 | The trades you can take: the forming alert plus 2 minutes | the lab | Step 5 |
| 5 | The forming sheet: formings, filled, called off, expired, results by time to fill | the lab, on `tools/stress-forming.js` | Before a lock |
| 5 | The noise test | the lab | Before a lock |
| 6 | The random baseline on the side, the count of Check visits | the lab, on `tools/scout.js` | Step 6 |
| 6 | Windows that come back, for Gate 2 | the replay page | 21 days after batch 1 |
| 7 | Your own limits: the day stop at 1R, 5 trades a day, 3 on one side, risk halved at -3 percent | the lab, around `server/trader_book.py` | Step 7 |
| 7 | Kraken's day from 00:30 UTC | the lab, around the account code | Step 7 |
| 8 | The early alarm, the bands, the ladder of ranks | the lab | Before the exam |
| 8 | The lab runner: the watch, the shadow run, the day check, the alerts | the lab, on `tools/detect-live.js` and `server/notify.py` | From the lock |
| 9 | The family report, every part with real numbers and its pictures | `research/lab/report.js` | Each step fills its part |
| 10 | Your fills, the ledger of accounts, the ranks read by the bodyguard | the lab | Before live |
| 11 | The weekly page: each live variant against its two bands | the lab | After live |
| apart | Your watchlist and search list | the platform, its own branch | When you ask |
