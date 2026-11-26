# Review of Chapter 4: the simulator session, serve blind, commit, reveal

Reviewed on 2026-11-26, the commits 8993be9c..03b156b4 on branch `simulator` (window rounds and the leak test, one R
everywhere, the keys, a doc fix, the batch of 40 with the worst and best in R, the stop in percent and the frozen entry
state). Code read against PLAN.md Chapter 4 and the top of DECISIONS.md, and checked by running the server tests
(test_simulator_leak, test_simulator_batch, TheSameREverywhere, WindowRounds: 12 tests, all pass) and small scripts
against `excursions`, `play_strict` and `day_bounds` (kept in the reviewer's scratchpad, nothing in the repo changed
except this file). The browser tests were read, not run.

One high finding, seven medium, six low.

## High

### H1. The idea's fact sheet shows him how the very windows he is served blind turned out

- Where: cockpit/tools/condition-cli.js:97 and :122 (`out.facts` measured on the Study windows), :123
  (`out.study.moments`, the same list), cockpit/server/simulator_ideas.py:361 (`window_choices` serves from that list),
  cockpit/web/simulator-view.js:476 (`factsOf(p.facts)` on the idea card).
- What is wrong: the fact sheet measures what price did after every Study window of the idea: the share higher after
  30 minutes, 1 hour, 3 hours and the window's end, the middle return, and how far it ran up and down. The window
  rounds are dealt from exactly those Study windows. So before he commits on a served window, the card has already
  told him how that window, and every one like it, ended. With a small idea the sheet is close to the answer itself:
  with 10 windows, "higher in 90% after 3 hours, ran up 1.4%" says which side to take and where to put the target.
  The by year, by market and by weekday rows of the same card name where the windows are.
- Scenario: he confirms an idea, counts it, reads the card, then asks for a window. Every window served is one whose
  forward moves the card already summed up. Nothing hides or holds back the facts once a window session starts, and
  nothing keeps part of Study apart for serving.
- Why the tests pass: the leak test works by change. It replaces the minutes after the cursor and asks the routes
  again. The facts were computed and stored before the window was dealt, so they do not change, and `/ideas` passes.
  `_count_view` removes `moments` only.
- How sure: read only. The path from the count to the served list is direct, the same `s` list in ideaCount.

## Medium

### M1. A simulation made before the whole Berlin day loses every window between 00:00 and 07:00

- Where: cockpit/server/simulator_courses.py:508 (the `moment` of a window falls back to `start`), with
  cockpit/server/simulator_rounds.py:25 (`day_from` is 7 for an older simulation) and :41 (`day_bounds`).
- What is wrong: `window_choices` names a window's day by its Berlin calendar date. On a simulation whose days start at
  07:00, a window at 03:00 lies before the day's start, the fold finds the moment outside the day and silently opens
  the round at 07:00. He is served a window that already happened four hours before his cursor, and the day is marked
  seen, so the real window is never served.
- Scenario, run: `day_bounds("2023-06-06", 7)` starts at 07:00 Berlin. A window at 03:00 Berlin that day is outside
  it (`inside: False`). Nothing in `_rounds` refuses a window round on such a simulation.
- Why the tests pass: every test simulation starts its days at 00:00.
- How sure: confirmed by running the bounds, read only for the round itself.

### M2. A window round skips the simulation's own day rules that a blind day keeps

- Where: cockpit/server/simulator_ideas.py:407 against cockpit/server/simulator_rounds.py:436 to 469 (`candidates`).
- What is wrong: a blind day is drawn from `readable_days.pool`, which keeps the simulation's settings: no weekends
  unless he asked (the default is `weekends: False`), at least `readable_pct` of the day's minutes, nothing from
  `watched_live_from` on, and never a day when the clock changes (its 23 or 25 hours "would give the date away", the
  comment says). `window_choices` checks only the market, the seen dates and Study. A window on a Saturday is served to
  a simulation that deals no weekends. A window on the last Sunday of March or October shows a day of 23 or 25 hours,
  which names the week of the year he is meant not to know. A day with large holes is served though the simulation
  set 80 percent.
- Scenario: any idea that fires on weekends, on the default settings.
- Why the tests pass: WindowRounds checks only that the day was not seen and the moment is a window.
- How sure: read only.

### M3. The worst and the best point count the part of the fill minute before the fill

- Where: cockpit/server/simulator_courses.py:2063 (`excursions` reads the whole fill minute).
- What is wrong: a limit fills at its price inside a minute. The minute's high (for a long) can come before the price
  came down to the entry. `excursions` counts it as the best point he had, though he was not in yet. The strict player
  itself does not let the target count in that minute for this reason.
- Scenario, run: a long limit at 100, stop 99, target 102.5. The fill minute opens at 102.4, trades down through 100,
  the next minute hits the stop. `play_strict` gives stop, -1R. `excursions` gives `best_R: 2.45`: a loser recorded as
  having been 2.45R in profit, almost at its target, which never happened after the fill.
- Why the tests pass: the batch of 40 places only market entries, which fill at the minute's open. The three hand
  cases fill at minute 0's open.
- How sure: confirmed by running.

### M4. A stop through a gap is recorded with a worst of -1R and a result worse than that

- Where: cockpit/server/simulator_courses.py:2082 (`worst = max(worst, -1.0)`).
- What is wrong: `play_strict` fills a stop at the worse of the stop and the minute's open, so a gap gives an R below
  -1. `excursions` then cuts the worst point at -1. The record says the worst point against him was -1R while the
  result says -2.5R. The worst point can never be better than where it ended.
- Scenario, run: a long from 100, stop 99. The next minute opens at 97.5. Result `R: -2.5`, `worst_R: -1.0`.
- Why the tests pass: the batch test asserts `worst_R == -1.0` for every stop and its market never gaps. The hand case
  has no gap.
- How sure: confirmed by running.

### M5. "The same R in Accounts" compares the R with itself

- Where: cockpit/tests/test_chapter1_checks.py:220 (`trader_book.book` fed `{"R": on_the_day}`), with
  cockpit/server/trader_book.py:122 to 126 (the book copies `result["R"]`).
- What is wrong: the book never plays the trade. It takes the R it is given and copies it into its row, so the
  accounts check holds for any R. The test does compare three players honestly (the server's `play_strict`, the
  engine's `position-play.js` strict and the scout's `play`), but on one case only: a plan that ends at its stop, -1R,
  which nearly any player gets right. A gap, a limit that fills inside a minute, a plan that expires or is cancelled on
  its target, and an open result are not compared. No simulator trade reaches the Backtest or Accounts pages at all,
  so the done when line is met by stand ins.
- Why the tests pass: by construction.
- How sure: read only, the book's code read.

### M6. A window can only be dealt by the API: no page asks for one, and the keys and the batch run on blind days

- Where: cockpit/web (no script sends `kind: "window"`), cockpit/e2e/simulator-day.spec.js (the two "by the keys"
  tests open a blind day), cockpit/tests/test_simulator_batch.py (40 blind days), cockpit/tests/test_simulator_leak.py
  (the window round is written by hand with `C._write`, never through `_pick_window`).
- What is wrong: the chapter is the window session, yet he cannot start one from the page, and "Next" after a window
  deals a blind day. The leak test for a window writes the deal event itself and places nothing, so the frozen state,
  the fill and the result of a take inside a window are never put through the change test. The batch of 40 stubs
  `ENTRY_STATE`, places only market entries, and never a plan, a gap or a window. The done when lines "a whole window
  from the keyboard" and "a batch of 40" hold for blind days.
- Why the tests pass: they test the blind day, which works.
- How sure: read only (a search of cockpit/web for the kind).

### M7. The count and the even spread tell him which market and year a window is

- Where: cockpit/server/simulator_courses.py:1392 (`_pick_window`, the least served year, then market), with the card's
  "By year" and "By market" rows (cockpit/web/simulator-view.js:473).
- What is wrong: the market and the date are hidden. But the card lists the markets and years the idea's Study windows
  fall on, and the deal is not random: it takes the year served least, then the market served least. Every revealed
  day names its market and year, so he can keep the tally and predict the next one. An idea that fires on two markets
  is close to named outright. The secret price factor that would help is logged as not built (DECISIONS.md).
- How sure: read only.

## Low

### L1. A target's minute adds no worst point

- Where: cockpit/server/simulator_courses.py:2063 to 2080.
- What is wrong: in the minute a target fills, the low may come first. The strict player only tells us the stop was
  not touched. `excursions` leaves that minute's low out, so the worst point can be understated.
- Scenario, run: a long from 100, stop 99, the target minute's low at 99.1. Result target, `worst_R: -0.2` where the
  trade was at -0.9R.
- How sure: confirmed by running. A choice more than a bug, but it should be said in DECISIONS.md.

### L2. The frozen entry state can be missing for good, silently

- Where: cockpit/server/simulator_courses.py:2442 to 2480 (`_entry_state`, `_freeze_state` in a daemon thread).
- What is wrong: the state is written by a thread after the take. A server restart within the up to 120 seconds, a
  failed node call or no history leaves the take with no state, and nothing retries it or marks the record
  incomplete. In every server and browser test `NEXUS_HISTORY` is 0, so the real subprocess path (its arguments and
  its JSON) never runs in a test.
- How sure: read only.

### L3. Enter presses Go from any focused element that is not a button or a link

- Where: cockpit/web/simulator-day.js:492.
- What is wrong: the check excludes buttons, links and `role=button`, not a `summary`, a row or grip with a tabindex,
  or a `contenteditable` other than "true". Enter on a focused `summary` both opens it and places the trade. The draw
  tools' own Enter (finish a path) runs on the same key: which handler runs first depends on load order.
- How sure: read only.

### L4. A grade of A, B or C, where the plan says A+ or A

- Where: cockpit/server/simulator_courses.py:98 (`GRADES`), the keys a, b and c.
- What is wrong: PLAN.md Chapter 4 asks for the grade A+ or A. The keys are built on the older scale. Not new in this
  chapter, but the keys now fix it in his hands.
- How sure: read only.

### L5. When an idea's windows run out, he is told he has seen every past day

- Where: cockpit/server/simulator_courses.py:1809.
- What is wrong: the window path reuses the blind day's "No day left: you have seen every past day there is. The newest
  12 months are kept back." For a window round the truth is that this idea has no unseen Study window left.
- How sure: read only.

### L6. At most one window a calendar day, and no stop distance for a plan that never filled

- Where: cockpit/server/simulator_ideas.py:407 (a seen day is never served again), cockpit/server/simulator_courses.py:2055.
- What is wrong: the plan allows 2 windows from one calendar day. A day once served is seen, so the build serves at
  most 1. Stricter, not leaking, but it throws away the second window of every day with two and should be logged. The
  stop's distance in percent is saved only when the trade filled, though it is known at the commit.
- How sure: read only.

## Open, not bugs

- The unmarked repeat of 1 window in 10 (logged, Chapter 6 reads it).
- The secret price factor per window beyond the shown percent (logged).
- The session limit of 20 windows or 90 minutes, and the seconds spent on each decision (the limit is logged).
- The why as his first chat message before commit (logged for Chapter 5).
- A limit valid until a time he sets: a plan now waits until the day's end.
- After commit, the variant and the read suggested from his claims and confirmed with one key.
- The loss tag after the reveal ("plan held, variance", "I misread something I could see", "rule idea") and a rule idea
  sent to the proposals list with the window's id.
- A window spoiled by a crash that showed the future, and a window tagged thin when a hole is found inside it.
- A correction after the reveal as a new note linked to the record.
