# The research protocol

How every count, run and rule is made honest. The sources: Lopez de Prado, Advances in Financial Machine Learning
(2018), chapters 11 to 14. Bailey, Borwein, Lopez de Prado and Zhu, Pseudo Mathematics and Financial Charlatanism
(2014). Bailey and Lopez de Prado, The Deflated Sharpe Ratio (2014). White, A Reality Check for Data Snooping (2000).
Hansen, A Test for Superior Predictive Ability (2005). Benjamini and Hochberg (1995) on the false discovery rate.
Harvey, Liu and Zhu (2016) on the t statistic of 3. Carver, Systematic Trading, on not optimising. Davey on walk
forward. The trader's criteria in `SKILL.md` are the bar. An idea's verdict lives in its own folder's `report.md`, and
lessons for the method go into this skill.

## Contents

1. Write it before the run
2. The register of tries
3. The data checks, before anything else
4. Leakage, the usual doors
5. The baseline
6. The family test: many tries, one hypothesis
7. Whole days
8. The sets: walk forward, markets left out, the sealed year
9. The plateau and the drop off
10. The claim and its size
11. One code
12. The book's own chain
13. Real fills for a fast idea
14. The accounts

## 1. Write it before the run

Do not backtest until the research question is written. The dated section in `rules.md` holds the event, the trade,
the grid of variants, the baseline, the sets, the family test, and what would make the step fail, written and committed
before the script runs. This is pre-registration: the commit time proves the rule came first. A backtest report is never
used to change the rule it reports on. A change is a new dated section and a new try in the register. A number produced
before its rule is thrown away and the try still counts.

## 2. The register of tries

Every variant ever counted goes into the register in `rules.md`: the date, the rule in one line, the trades, the win
rate, the R a trade, the years it held, the shuffled count, and the decision. About 45 tries on 5 years almost guarantee
a backtest that looks good at a true edge of zero (Bailey et al.). The register is the defence: a result is read against
the number of tries that produced it. A try abandoned halfway still counts.

The shuffled count: the same search run on outcomes shuffled within their days. It says what the search finds when
there is nothing to find. It stands beside every real count.

## 3. The data checks, before anything else

- Candles by market and year, the first and last candle, the share of missing minutes. A market's thin early years are
  named, not silently included.
- Exchange silences (`cockpit/engine/silences.js`): a reading that spans a silence is unknown, not zero.
- Duplicate minutes, minutes out of order, candles with a high under the low.
- The session clock: the idea's window on both sides of the European and the American daylight change, checked on a
  day of each. Sessions follow New York time, so Berlin times shift for a few weeks in March and October.
- The cut test: 1,000 events rebuilt from candles cut at the moment, compared field by field with the stored line. Cut
  right at the event's close, and break the code on purpose to see the test fail. A difference is a leak.
- The second reading: 1,000 days read from the trader's words alone, in another language, on the raw candles, with no
  engine code. The two readings must agree. Where they differ, the words decide which one is wrong.

## 4. Leakage, the usual doors

- A value known at a candle's close that changes when later candles arrive (`cockpit/tests/engine-edge-cases.test.js`).
- A 5m or 15m candle still forming, read as if closed.
- A level's touch in the same minute as the event. Known means closed before.
- The other markets' touches of the same minute.
- A random baseline drawn before the event, raced against the event's own prices, or drawn only when something happens
  later (the trade's fill, a trigger): each knows where price goes.
- A stop or target set from the event's price, not from the fill. Measure R from the fill, and test that risk equals
  reward at 1R for every trade.
- A fill that gaps past its own stop or target, counted as an instant result.
- Trades with no end left out. Every trade ends at its target or its stop. A trade still open after 36 hours breaks the
  hold criterion and is counted as such, never closed by force. A trade with no known end (an exchange silence) holds
  the account's place. A large share of open trades means stops too far for the trade.
- The platform's own order rules skipped: apply them from the first round (no trade with its stop over 3 percent from
  the entry).
- A filter that uses what happened after (events dropped by their outcome).
- The sealed year read, even by a summary count, before the end.

## 5. The baseline

A random minute after the same event, within the window, raced from its own price with the same stop distance and the
same target R, on the same days. A rule that cannot beat a coin flip after the same event has no information in it,
whatever its win rate says (Carver).

- The baseline knows nothing the trade does not know at its own entry. When the trade needs a later event (a limit fill,
  a change of character), use the trade's own fill with the same risk and target in R, played on both sides, and take
  the average of the two. One coin flip per trade adds noise larger than the margins being read.
- Test every baseline on a random walk first: there the trade and its twin must both sit at the break even win rate.
- **The twin is a label, never a gate.** It is printed beside every number and enters the family test. A variant is not
  thrown out because it trails its twin on one slice.

## 6. The family test: many tries, one hypothesis

A family is tested once, as one hypothesis, before any variant is chosen. Testing each slice against its own bar kills
real small edges by noise, and choosing the best slice without a correction keeps luck.

- **The test:** all variants of the family against the random entry after the same event, by White's reality check or
  Hansen's SPA on whole days resampled. It asks whether the best variant beats the baseline by more than the best of that
  many random variants would.
- **The chosen variant's size:** reported deflated for the number of tries (the deflated Sharpe ratio of Bailey and
  Lopez de Prado, which corrects for the tries, the sample length and fat tails). A t statistic under 3 on the R a trade
  is called what it is: not shown (Harvey, Liu and Zhu).
- **Many variants claimed at once:** when several variants are kept, control the false discovery rate
  (Benjamini and Hochberg) on their day resampled p values, and say how many of the kept ones chance alone would give.
- **The probability of backtest overfitting** (combinatorial splits of the learning years, Bailey et al.) is printed
  when a choice was made over a grid: how often the best in one half is below the median in the other.
- Variants that share the event pool their trades to reach the trade count, and the family's combined account is
  judged, since accounts pass on the sum of setups.

## 7. Whole days

The markets of one day move together: there are far fewer independent events than events. A binomial p on events makes
noise look like survivors. Every p value, interval and bootstrap resamples whole days, never events.

## 8. The sets: walk forward, markets left out, the sealed year

- **The sealed year** is the last 12 months, written sealed in `rules.md` at intake with a SEALED file beside it, opened
  once in the last step on rules that did not change after they were sealed. A second look is a new study with a new
  sealed period. The trader's example trades may lie in it: they are checks of the event, never results.
- **Walk forward** on the learning years: a rule, a threshold or a selector chosen only on the years before each test
  year, read on that year. Write the efficiency (R a trade on the unseen years against the learning years).
- **Each market left out once.** Split the 73 markets into folds by a rule that reads no result, fixed before the first
  run. What is learned on the other folds is read on the fold left out, each in turn, with the mean R and an interval
  from whole days resampled. Say it as it is: carries, does not, or not shown.
- **A fact read on every year at once is a lead, never a result.** Read it walk forward (skip, take, pairs) before it
  counts. Rare facts help by being taken, not skipped. Pairs of facts can find what single facts cannot.
- A sealed set chosen before the data was brought up to date is read on the period it was sealed with. The newer days
  are a separate read, written before it opens.

## 9. The plateau and the drop off

The grid of neighbours is in `rules.md` before the run: the window's edges 15 and 30 minutes either way, the stop at 50
to 150 percent of its distance, the target at the next levels, the latest moment. The rule holds only when most of the
region is above 0R and above the baseline too. For each setting that matters, print the result as it moves away from
the chosen value in steps, and say where it turns to break even. A rule that falls off a cliff one step away is fragile,
whatever its peak.

## 10. The claim and its size

- Enough trades and days for the day p value (about 100 trades or more on the learning years). This is the size a claim
  needs, not a trade target: the trade target is the universe.
- The Wilson 95 percent lower bound of the win rate against the break even of the target R (50 percent at 1R, 40 at
  1.5R, 33 at 2R), beside the point estimate, always.
- A win rate over 90 percent, or no losing year, stops everything for a leak check.

## 11. One code

The backtest and Live run the same code: `cockpit/tools/live-vs-backtest.js` gives the same trades one for one, and
`cockpit/server/lab_result.py` `play_strict` is the one player. The accounts come from `cockpit/server/trader_book.py`.
A result from any other player is a sketch, not a result.

## 12. The book's own chain

One position at a time is applied last. Build the chain of trades after every filter of the book, from all its
candidates. A filter applied to a chain built on a wider set tests a slice the trader can never take. Check it for
every book: play the book's own candidates one at a time and compare the count with the trades tested.

## 13. Real fills for a fast idea

Measure execution on the exchange's own trades around each trade, never with a guessed slippage.

- A stop order triggers on a print and fills a moment later (one second is a fair reading), on the entry and on a stop
  exit.
- The candle player and the tape agree on the trigger: a touch, or a trade through. Trades that touch and never break
  nearly all lose. Place the order one tick through the level, or count the touches.
- When the tape for every trade is too much, sample by the event's time alone, never by what the trade does.
- At a fixed risk the position is the risk divided by the stop distance. Say what share of trades needs more than the
  account allows.

## 14. The accounts

- **Book each result at its exit.** At a fill the account knows only what closed before it. Several positions on
  markets that move together hide the worst day when results are booked at their fill.
- **Report the worst day** in percent of the account with every trade taken, how many days hold 2, 3 and 4 or more
  trades, and the share of those days all on one side. A book whose worst day passes the day stop is not finished.
- **Any start day, not one path.** Accounts run in a row are one path: each pass or fail moves the start of every later
  account. Start an account on every day, and drop a fifth of the trades at random a thousand times. The share that
  pass from any start day is the number to judge by, with the count in a row beside it.
- **All paths counted:** passed, passed within a year, failed, and no end, side by side. "Passed of ended" flatters a slow
  book.
- **Against random entries:** the same account played on the random twins of the same events.
- **Months:** an account started on the first day of every month, run to its first pass or fail, beside the rest.
