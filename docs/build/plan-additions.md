# Additions to PLAN.md

From the trader, 2026-11-25. PLAN.md stays as it is. These additions fill gaps in it, and where one says more than
PLAN.md, the addition wins. Each "Done when" line becomes a new item in PROGRESS.json, with an id starting "a" (a1-001
and so on). No existing item is deleted or reworded.

## A1. Ideas of every shape, not only one session window

PLAN.md Chapter 3 starts from "one session window" and writes the scout for London sweeps Asia only. Ideas come in other
shapes, and the idea card, the condition grammar, the scout, the count and the blind serving handle each one.

The shapes, each with a known-answer world in the test world (Chapter 15):
1. A session level event: London takes the Asia high or low, untouched since Asia closed.
2. A higher timeframe state with a retracement entry: the 1H swing structure is bearish, a limit at 0.5 of the last leg,
   the target at the -0.236 extension, the stop beyond the leg's high.
3. A retest of a zone (a gap, a level) in the direction of the trend.
4. A combination: one confirmed idea used as a condition of another.

For every shape the card states:
- When a window opens. Only at the close of a candle, and only after every pivot it uses is confirmed (a swing high
  exists only when its pivot length of candles has closed after it).
- Whether its anchors are fixed when the window opens, or follow the leg when price makes a new extreme first.
- When it expires: a session's end, a number of candles, the leg's invalidation, or the style's longest hold.
- How often: one window per session, or one per leg, never counted twice.
- Entry, stop and target as engine facts, R worked out per window. His rule that a trade is never under 1R is a recorded
  skip with its reason, never a hidden filter.

A window that lasts longer than a session (hours or days) is served blind from its open, stepped like any other, and
counts toward the session limit as one window. A window that crosses from Study into the gap before Check, or into Check
or Exam, belongs to none and is never served.

Done when
- The four shapes each pass a known-answer test: the scout finds exactly the planted windows, opened at the right
  minute, never earlier.
- A shape 2 idea is taken from his sentence to a confirmed condition and a count, as Chapter 3 does for shape 1.

## A2. The facts the shapes need

- Legs: the swing leg and the internal leg of any timeframe, at a chosen pivot length (default 8 below 1H, 10 at 1H and
  above, his live chart uses 10 below 1H too), each with the moment it became known.
- Fibonacci levels at any ratio of a leg, extensions included (-0.236, -0.618, 1.272 and so on).
- A part of an idea the engine has no fact for (a wedge, three pushes) becomes a proposal for a new fact, with its own
  no-lookahead test, built only after he confirms it. It is never forced into the nearest fact.

Done when
- Each new fact passes the no-lookahead test (tests/engine-edge-cases.test.js style) and a known-answer test.

## A3. An idea can start from a chart

- He can open any market and date of Study, or search Study by facts ("days London took the Asia low", "1H legs down
  over 3 percent"), and draw the idea with his own tools.
- Claude reads the drawings and the engine's data at that moment (never a picture) and writes the condition. Each
  anchor is mapped to an engine event, as PLAN.md Chapter 5 does for trades. Where more than one reading fits (pivot
  length 8 or 10, swing or internal leg), the card shows each reading on the chart side by side and he picks one. The
  product asking him on the card is the product working. The build agent still asks him nothing.
- Every day he opens or is shown while finding an idea is marked seen.

Done when
- He can go from a drawing on a chart he picked to a confirmed condition, with no sentence typed.

## A4. The example loop, both ways

PLAN.md shows clear cases, near misses and edge cases, and a "no" changes the wording. Two additions:
- Each example is drawn on the chart: the levels, the leg, the moment the window opens, and for a near miss the one part
  that failed and by how much.
- A missed case: he can open any Study chart and say "this should be one". The search answers which part of the
  condition failed and by how much, and offers the change. This checks what the search misses, not only what it finds.
- Every example he confirmed or refused is kept as a fixture: the condition must still match the confirmed ones and
  still refuse the refused ones after every later change.

Done when
- A missed case he points to gets an answer naming the failed part, in a browser test.
- Changing a confirmed condition so it loses a confirmed example fails a test.

## A5. The search engine

- Claude turns words, drawings and his "no, because" into a condition. The search is plain code over engine facts: no
  AI, no hindsight, the same answer every time.
- The facts are read from an index built read only from the history, one per engine version, rebuilt when the engine
  changes. The index never writes the history.
- The cheapest part of a condition is tested first (the session, the timeframe), the costly parts last.
- Examples come back within 5 seconds. The full count runs in the background, shows its progress, can be stopped, and
  is kept by the condition's fingerprint, so the same condition is never counted twice.
- With AI off, he can still edit a condition part by part on the card. Every part he can say, he can also pick.

Done when
- The index gives the same facts as the live engine on 1,000 random moments (a parity test).
- A 5-year count over his 73 markets finishes in the background without slowing the page.
- A condition is edited and counted with Claude switched off.

## A6. Results that hold up

- Neighbours: Gate 4's single Check run plays the frozen rules and their near neighbours (each number one step either
  way, the pivot length one step either way) in the same visit. The gate needs the frozen rules to pass and most
  neighbours to stay positive. A result on a narrow peak is luck (Bailey and Lopez de Prado on overfitting). This costs
  no extra visit and no extra try.
- Per year: every gate report shows each year on its own. An edge that lives in one year is shown as such.
- His markets are today's list. Coins that died before today are missing from old years, which makes old years look
  better. Every report names this. Each market's windows start at its first full day of history. His market list is
  never changed.
- Agreement: Gate 3 reports Cohen's kappa (agreement with chance taken out) beside the percent, and the table of where
  he and the system differ, by part of the rules. A high percent on an idea that is skipped most of the time means
  little.

Done when
- A planted "narrow peak" world in the test world passes the frozen rules alone and is refused by the neighbour check.
- Gate 3's report shows kappa, and a planted world of an idea skipped 90 percent of the time shows a high percent with a
  low kappa.

## A7. The live price

The prop desk prices its markets from a mid feed close to Hyperliquid, not from Kraken spot. The forward test records,
for every trade, the prop desk's own fill when he took it, beside the strict player's result on Kraken candles, and the
report shows the difference. The way the cockpit talks to Kraken and keeps its history does not change.

Done when
- The forward report shows both results for every taken trade, and the difference in R.

## A8. One condition from the search to Live

The research names the main cause of backtests that fail live: the backtest and the live system run different code. The
cure is one code path fed point-in-time data. The plan already has one reader for the backtest and Live. The search
joins it:
- A search's condition is the same object, with the same fingerprint, as the scout, the setup's condition, the
  backtest and the live detector. Nothing is written twice.
- The path of one condition: search, examples, count and facts, blind windows, rules (the entry, stop and target parts
  added), the Check backtest, the Exam, the live detector, the forward test.
- Each step reads the condition by its fingerprint. A change anywhere is a new version, and every step after it starts
  again from that version.

Done when
- For one condition, the windows the search finds on a span, the windows the backtest plays on it, and the windows the
  live detector finds when that span is replayed minute by minute are the same, one for one.

## A9. The search as a page of its own

The search is useful beyond a simulation. A Search page in the rail lets him ask the history a question, in words or
with a drawing, with no simulation open:
- The answer: the count in total, per week and per year, the fact sheet with its random baseline, and examples drawn on
  the chart.
- "Make it an idea" carries the condition and every example he confirmed into a simulation's idea card, so nothing is
  done twice.
- It reads Study only. Check, Exam and Forward give counts only, never a chart or an outcome.
- Every day it shows him is marked seen, so it can never be served blind. The page shows how much of Study he has
  already seen, and how many unseen windows each idea has left: looking is not free.
- Every fact sheet split he opens is one more look at the data and counts in the try ledger.

Done when
- A question asked on the Search page and carried to a simulation keeps its condition, its fingerprint and its
  confirmed examples.
- The Search page never draws a chart of Check, Exam or Forward, in a browser test.

The [chart-first Search update](search-experience.md) defines the updated A9 and A10 layout and acceptance checks.

## A10. Charts that look like this one

He can ask for charts shaped like one he picked. The Keogh group's matrix profile is the standard way to find shapes
alike in a long series: a distance on prices scaled to the same size.
- The shape is taken from the candles before the cursor only.
- Shape search only proposes examples. It is never a condition, a filter or a part of a setup.
- What he confirms in those examples is written as engine facts through the normal example loop.

Done when
- A shape search returns charts from Study only, never uses a candle after the cursor, and gives the same list twice.

## A11. Claude's translation is judged by what it finds

Recent work on turning words into trading code finds that a model reads best when it writes into a small fixed language,
not free code, and that the result must be judged by its behaviour on cases, not by its words (Option Query Language,
ICLR 2026, MintEval 2026). The condition reader is that small language. In addition:
- Each translation is said back in his words and shown by what it finds: the examples, and the count.
- A translation that fails the reader's checks is refused before it reaches the search, with the reason.
- The test world holds a set of sentences and drawings, each with its right condition. The translation is measured on
  that set with the mock chat and, once a chapter, with the real Claude.

Done when
- The set of sentences and drawings exists, and the real Claude's score on it is written in the chapter's review.

## A12. The things a long life of the platform needs

- Ideas, setups and families live in a library across simulations, each with its history of versions, and can be
  exported and brought back.
- Unseen Study days are spent. The page shows how many are left and warns before an idea's blind pool runs out.
- A long job (a count, a backtest, a rebuild of the facts index) survives a restart, can be stopped, and never runs
  twice at once.
- His data of before is never lost: every change of the stored form adds and never drops.

Done when
- A count stopped by a restart finishes after it, with the same result as one that was never stopped.

## A13. The live end: the scout always brings the trade, and it reaches him in time

PLAN.md Chapter 10 has the pause ladder, the stale feed pause, the loss review and his fill beside the setup's. Added:
- Detection lag. Every alert carries how many seconds passed between the close of the candle that made it and the
  alert. An alert whose entry price has already been passed is marked "late" and is never shown as takeable. The
  forward report shows the lag of every alert.
- Missed trades. When the laptop slept, the server was down or the feed stopped, the day's re-run (live-vs-backtest)
  lists the trades the scout would have brought in those minutes as "missed while down". They count in the setup's
  record and never in his own.
- Uptime. A daily health line: minutes the detector ran, alerts sent, late, missed, and whether live and backtest
  matched. A day under its uptime is shown, never hidden.
- Delivery. An alert reaches him where he is. A phone needs the LAN and HTTPS change already noted in HANDOFF.md, his
  decision. Until then the page says that alerts reach this laptop only.
- The size. Every alert shows the position size for his account: risk at riskPct, the stop distance, rounded to the
  desk's size step, and the real risk after rounding. R stays the measure.
- His own no-trade days. He can mark days or hours as no-trade in his settings (for example a big economic release).
  Alerts on them are marked and not shown as takeable. The record still plays them, so the setup's record is never
  cleaned of hard days.

Done when
- A replayed day with a planted outage lists its trades as "missed while down".
- An alert whose entry was already passed is shown as late, in a browser test.

## A14. Every phase of the account

The plan models the evaluation only. A system that trades his money needs every phase:
- The rule set of each phase (evaluation, funded, after a payout) is its own dated record from the firm's own page,
  kept in his settings. The bodyguard plays the phase's rule set and refuses a phase whose rules are not filled in.
- The firm's day and his day can differ. PLAN.md, from Kraken's page, has the daily loss measured from the balance at
  00:30 UTC. The code (trader_book.py) turns the day at midnight Berlin. This is his account rule: it is never changed
  by the build. It is listed in HANDOFF.md as his decision: the firm's day for the firm's 3 percent rule, and his own
  day for his own limits, or one day for both.
- The firm checks breaches on equity, open trades included. The bodyguard's report shows, for every day, the worst
  point of the open trade against the daily and the floor limits, not only the closed trades.
- Reconciliation. Once a day he can enter the desk's real balance. The page shows the gap between the bodyguard's book
  and the real account, and a gap over a set size is shown on the Live page until explained.

Done when
- A replayed day where an open trade's worst point would breach the daily limit is shown as a breach on equity.
- The balance he enters and the book's balance are shown side by side with their gap.

## A15. His data is safe

- His simulations, ideas, reviews and settings are copied once a day to a folder he chooses, the newest few kept. The
  history has its own backup already. A copy is checked by opening it.
- Bringing a copy back is one documented command, tested in the test world.

Done when
- A copy made by the daily backup is brought back into a fresh test world and every simulation opens with the same
  answers.

The [trader experience and release checks](trader-experience.md) extend Chapters 12 to 17, including every screen's loading states, technical evidence and review gates.

## Order

1. Finish the item in progress, then the rest of Chapter 1.
2. Chapter 15, parts 1 and 2 only (the mock markets, clock and chat), with a known-answer world for each shape of A1.
3. A2, A5, A8 and A11 (the facts, the search, one condition path, the translation set), then Chapter 2.
4. Chapter 3 with A1, A3 and A4, then A9 and A10 (the Search page, the shape search).
5. Then the build order in PROGRESS.md, with A6 inside Chapters 7 and 8, A7, A13 and A14 inside Chapters 9
   to 11, and A12 and A15 inside Chapter 12. The rest of Chapter 15 grows beside each chapter.

## Sources

- Bailey and Lopez de Prado, The Probability of Backtest Overfitting: https://papers.ssrn.com/abstract=2326253
- Bailey and Lopez de Prado, The Deflated Sharpe Ratio: https://papers.ssrn.com/abstract=2460551
- Cohen's kappa: https://en.wikipedia.org/wiki/Cohen%27s_kappa
- Combining strategies works mainly at low correlation:
  https://cdn.shanghai.nyu.edu/sites/default/files/grace_wei_thesis_nyush_honors_2026.pdf
- A liquidity sweep has no standard definition, so the trader's examples define it:
  https://www.tmgm.com/en/academy/trading-academy/liquidity-sweep
- One code path for the backtest and live trading: https://dev.to/weston_carnes_d580b505e0c/backtest-vs-live-trading-why-they-must-share-one-code-path-2k4g
- Event-based backtests release data only when it would have been known:
  https://www.interactivebrokers.com/campus/ibkr-quant-news/a-practical-breakdown-of-vector-based-vs-event-based-backtesting/
- The matrix profile (Keogh group): https://www.cs.ucr.edu/~eamonn/Top_Ten_Things_Matrix_Profile.pdf
- Matrix profiles on financial series (Cartwright, Crane, Ruskin): https://doras.dcu.ie/26068
- A model as a parser into a small query language, Option Query Language: https://arxiv.org/abs/2603.16434
- Judging generated strategy code by its behaviour, MintEval: https://arxiv.org/pdf/2610.03080
