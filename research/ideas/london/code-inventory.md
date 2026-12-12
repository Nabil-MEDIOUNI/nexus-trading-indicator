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
