# The account simulation on hand made sequences (item s1.5, 2026-10-26)

The simulator is `06_picks/accounts.py` `simulate(trades)`. The result card reads passes, fails, open accounts, trades,
winners and days per pass and fail from it, and adds the longest losing streak and the deepest drop in R from
`01_audit/accounts_extra.py`. Both are held to hand made trade lists in `cockpit/tests/test_concepts_accounts.py`: every
list is written by hand with the record it must give, and the test asserts that exact record. 18 tests, all pass.
Run: `python -m unittest discover -s cockpit/tests -p "test_concepts_accounts.py"` from the repo root. Ruff check and
format are clean on the test and the helper. Clock times are Berlin with New York beside them.

## The rules the simulator was held to

1 percent a trade (1R), one trade at a time, the day stopped after 1R lost from midnight Berlin, pass at +10, static floor
6 under the start, the next account on the next trade. These are the account rules of `rules.md` section 1.

## The cases and their outcome

| Case | The hand made sequence | The record it must give | Outcome |
|---|---|---|---|
| 1 Pass at exactly +10 | 21 wins of +0.5R, 2 March 2026 from 10:00 Berlin (04:00 New York), one every 15 minutes, 10 minutes long | account 1 passes at equity 10.0 after 20 trades, endAt the close of trade 20, peak 10.0, low 0.0. Account 2 starts on trade 21 with equity 0.5 and stays open. 2 accounts, 1 pass, 0 fails, 1 open, 21 trades, 21 won | pass |
| 1b No pass under +10 | 19 wins of +0.5R | equity 9.5, 0 passes, 1 open | pass |
| 2 The floor at exactly 6 under | 6 losses of 1R, 2 to 7 February 2026 at 10:00 Berlin (04:00 New York), the sixth closing 22:00 (16:00 New York) | equity -6.0, failed, 6 trades, 0 won, low -6.0, days 5.5, daysPerFail 5.5, daysPerPass None, byYear 2026 0 passes 1 fail | pass |
| 2b No fail above the floor | 5 losses of 1R on 5 days | equity -5.0, 0 fails, 1 open | pass |
| 3 The day stop, winter | 15 January 2026: losses of 0.5R at 23:10 and 23:30 Berlin (17:10 and 17:30 New York), a win ordered 23:50 Berlin, which is 22:50 UTC, a win ordered 00:10 Berlin on 16 January, which is 23:10 UTC on 15 January | the 23:50 trade is skipped, the 00:10 trade is taken, 3 trades, equity 0.5 | pass |
| 3 The day stop, summer | 15 July 2026, the same clock times: the third trade is 21:50 UTC, the fourth 22:10 UTC on 15 July | the same record, 3 trades, equity 0.5 | pass |
| 3b One full loss stops the day alone | 1R lost, then two wins the same day | 1 trade, equity -1.0 | pass |
| 3c Half a loss does not stop the day | 0.5R lost, then two wins | 3 trades, equity 2.5 | pass |
| 3d The day's loss sums the losses only | 0.5R lost, 1.5R won, 0.5R lost, then a win | the fourth trade is skipped, 3 trades, equity 0.5 | pass |
| 4 One trade at a time | 1 June 2026: a win open 10:00 to 10:30 Berlin (04:00 to 04:30 New York), losses ordered 10:15 and 10:29, a win ordered 10:30 | the two losses are skipped, the 10:30 trade (the exact minute of the close) is taken, 2 trades, equity 3.0 | pass |
| 5 A trade past midnight counts to the day it was ordered | a loss ordered 23:50 Berlin on 10 March 2026 (18:50 New York) closing 00:10 on 11 March, a loss ordered 00:15, a win ordered 00:40 | the 00:15 loss is taken (a new day), the 00:40 win is skipped (11 March stopped by the 00:15 loss), 2 trades, equity -2.0 | pass |
| 6 Days per pass and fail | April 2026: a pass of exactly 2.0 days, a pass of exactly 4.0 days, a fail of exactly 5.5 days | days 2.0, 4.0, 5.5, daysPerPass 3.0, daysPerFail 5.5 | pass |
| 6b A pass inside one day | 20 wins in 200 minutes | days 1, daysPerPass 1.0 | pass |
| 7 An account open at the end | 1.5R won, 0.5R lost, 1.5R won | 1 account, 0 passes, 0 fails, 1 open, 3 trades, 2 won, endAt None, daysPerPass and daysPerFail None, byYear empty | pass |
| 8 The record by year | a fail in June 2025, a pass whose last trade closes 23:30 UTC on 31 December 2025, which is 00:30 Berlin on 1 January 2026 (18:30 New York on 31 December) | byYear 2025: 0 passes 1 fail, 2026: 1 pass 0 fails | pass |
| 8b Empty list and trades without a result | no trades, then a trade with result None, one with R None and one real trade | 0 accounts and winRate None, then 1 account starting on the real trade, 1 trade | pass |
| 9 The streak and the drop | six sequences, each computed by hand in the test with its own loop and written out as numbers | `[1.5, -1, -1, 1.5, -1, -1, -1, 1.5, 1.5]` streak 3 drop 3.5R, `[-1, -1]` 2 and 2.0R, `[]` 0 and 0R, `[1.5, 1.5]` 0 and 0R, `[-1, 1.5, -1]` 1 and 1.0R, `[1.5, 1.5, -1, -1, -1, -1, 1.5, -1, -1, -1, -1, -1, 1.5]` 5 and 7.5R, the card keys `longestLosingStreak` and `deepestDropR` | pass |

## The mutation check

The same 18 tests were run once more with the simulator's zone switched from Europe/Berlin to UTC. 4 tests failed: the
winter day stop, the summer day stop, the trade past midnight and the record by year. So the clock cases do bite, a
simulator that reads days in UTC cannot pass them. With the real simulator all 18 pass.

## What was learned about the simulator

- The day stop fires at exactly 1R lost (`day_loss <= -1.0`), so one full loss stops the day alone and two losses of
  0.5R stop it together. Wins never reduce the day's loss (case 3d). This matches the rule "the day stopped after 1R lost".
- A trade ordered at the exact minute another closes is taken (`at < open_until` skips, equal does not).
- The pass and the floor are read on the equity after each close, equal counts (`>= 10`, `<= -6`).
- Days of an account are `max(1, (endAt - startAt) / 86,400,000)`, so an account closed inside one day counts one day.
- The year of an account is the Berlin year of its closing trade's close.
- One observation, not a failure: the next account's `startAt` is the `orderAt` of the first trade seen after the close,
  even when that trade is skipped because it was ordered while the closing trade was still open. The days of the next
  account can start a few minutes before its first taken trade. No test here pins that, the cases avoid the overlap.

## What was not touched

No server, no detector, nothing under `04_setups/`, `web/` or `server/`, no engine file, no commit, no checkout, the
Kraken history not opened. The helper `01_audit/accounts_extra.py` existed already and was not changed, only tested.
