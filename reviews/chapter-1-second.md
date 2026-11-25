# Second review of Chapter 1

Branch `simulator`, worktree `simulator`, HEAD `ef62b1b6`. The fixes are the six commits after e375bc82. I changed the
repo only for two deliberate breaks, each copied aside first and copied back after (sha256 checked). At the end
`git status --short` and `git status --short cockpit/server` are both empty.

## Blocking findings

### N1. answers.md check 4 is not true to the code, and its test pins the helper, not the code

answers.md, "The five checks of Chapter 1", row 4 says a take saves only its order and moment, that "Chapter 4's record
adds the grade", and that "A skip saves nothing of its own: a day ended with no position is the only trace".

The code says otherwise:
- The grade exists today. `simulator_courses.py` line 98 `GRADES = ("A", "B", "C")  # his grade of a trade, before its
  result`, lines 1737 to 1739 check it, lines 1796 to 1797 write it into `round.placed`, line 452 keeps it on the
  position, and `simulator_rounds.view` sends it.
- A skipped day saves its reason. The `round.ended` fold (lines 522 to 535) refuses a day with no position unless it
  carries a `why`, then keeps `r["pass"] = True` and `r["why"]`. The view sends both (`"pass"`, `"why"`).

`test_chapter1_checks.WhatATakeAndASkipSave` asserts `"grade"` is not in `round.placed`, but only because its `plan`
helper sends no grade. It would pass the same way if the record already held every Chapter 4 field the caller left out.
And `assertNotIn("round.skipped", ...)` proves only that no event has that name.

Fix: rewrite row 4 (a take saves the order, its moment and an optional A, B or C grade. A whole day passed saves its
reason. What Chapter 4 adds is a skip per window, the why as the first message, the drawings and entry state at commit,
the limit's end time and the cursor minute). Make the test send a grade and assert it is kept, and end a day with no
position and assert its `why` is kept.

### N2. The full day leak test never lets the position fill or close, so B1 point 2 is still not covered

The first review asked for a day with positions, because `view` sends `fill`, `filled_at`, `filled_r` and `result`.
`LeakOfAFullDay.played_day` moves to 08:00, then places a market position, then reads every answer. The cursor never
moves after the position, and `_settle` (the only code that writes a fill or a result, `simulator_courses.py` line 1302)
runs only on a move (lines 1263, 1280) or before a change to the day (line 1913), when no position is open yet. So in both
builds the position has no fill and no result, and the settle path is never compared.

Evidence: a probe that subclasses the test and adds one move to 08:05 after the position
(`r2_leak_with_move_20261125.py` in the scratchpad) shows the fill appears only after that move
(`MOVE 200 [(False, 100.01661163, None)]`). On the true code that probe passes in both builds, so I found no leak there.
The gap is coverage, not a leak today.

Fix: add that move (with the cut at the moment after it) to `played_day`, and let one position close by its stop or
target before the cursor, so `result` is compared too.

## What I checked, point by point

### B1. The leak test

- It now builds the day twice: once true, once on a copy of the made up history whose `m1` minutes and `agg` candles
  after the cursor are wild before the setup is locked and the day dealt (`test_simulator_leak.py` lines 212 to 239).
  `NEXUS_KRAKEN_DB` is put back by `ConditionsBase.tearDown`, so it does not leak into later tests.
- It reads a locked setup (so the deal writes a seal), a market position, a drawing, the talk, `/api/v1/systems`, the
  answers to the move and the position, and both talk prompts.
- Run: `python -m unittest test_simulator_leak test_chapter1_checks`, 10 tests OK in 54.6 s.
- Break 1, my own: `simulator_talk._candles` fetches and keeps one candle past the moment (`upto + B.TF_MS[tf]`). The leak
  test failed in both classes: `['talk prompt']` in `Leak`, and `['talk of the day', 'talk of the position']` in
  `LeakOfAFullDay` (3 tests, 2 failures, 34.9 s). Restored, sha256 `a8faf964...` the same as before.
- Break 2, my own: `_settle` plays the position one hour past the moment (`ends = [r["moment"] + 60 * B.M]`), then also
  its write guard moved one hour. The leak test passed both times. With the probe of N2 the wild build did play to a stop
  at 08:05 (`{'exit': 'stop', 'R': -1.0, ...}`), but nothing reached an answer: the `round.closed` fold (lines 645 to 657)
  passes over a result the day has not reached. So this break was not a visible leak, and the code has three layers of
  guard here. It does show N2: the official test never even runs this path with a position. Restored, sha256
  `d934b91c...` the same as before.
- Smaller, left open: the test's docstring names the routes of a locked setup as not blind, but not `/api/data/export`,
  which returns every course's raw events with true coin, date and times (`settings_store._courses_export`). It is his
  own export by design, so it is right to leave it out, but say so. The POST answers of `talk` (Claude's reply) and of
  `positions/{pid}/read|kept|point` are still not compared (B1 point 4).

### B2. The four other checks

- Check 2, the chat: the test asserts the day is hidden, no "BTC" and no ".png". The answer "No picture on the
  simulator's talk" is true: `simulator_courses.py` line 1698 calls `claude_runner.ask_claude(ask)` with text only. The
  cut is proven by the leak test (break 1 above). True.
- Check 3, the strict player: the four tests match `play_strict` (lines 56 to 86): the stop wins in a minute touching
  both, a touch is not a fill and a trade through is, `expires_at` stops a later fill, and there is no time exit. True.
  One detail: `play_strict` has a `stop_entry` mode, while answers.md "Entry types" says "No stop entry". That row is
  about what the simulator offers, which is right, but it could say the player already has it.
- Check 4: not true, see N1.
- Check 5, the same R: a stopped trade reads -1R on the day, the simulation and the list. The system pages are deferred to
  Chapter 10 with a written reason. True for what it claims.
- Run: `test_chapter1_checks`, 7 tests, all OK (inside the 10 above).

### B3. The engine rows of inventory.md

Every file the rows name exists. I checked six rows against the code:
- Prop math: right. `trader_book.py` plays every trade at `riskPct` against `floorPct` -6, `dayLossPct` 3 and the pass
  target, and knows no other limit. No `prop-math` file is in git.
- The bodyguard, half: right. `simulator_guard.choose` keeps only Earned setups, one trade at a time. None of the plan's
  limits (5 a day, 3 on one side, -1R a day, risk halving) is in it.
- The detector, half: right. `tools/detect-live.js` line 21 still reads `setups/setups.json`.
- The strict player, exists: right, gap right (no exit at a set time).
- The level ledger, half: the state is right, but "each level and its touches, by time" overstates it. `map-events.js`
  has no touch: it has session highs and lows with one "taken" event when first traded through (lines 114 to 115), and an
  FVG's end. PLAN.md line 556 ("no 1m wick on either level") needs a wick to the level, not only a break. Fix the
  wording, or the Chapter 3 scout will look for touches that do not exist.
- Live against backtest, exists with no gap: thin. Its only test, `live-vs-backtest-idle.test.js`, proves it ends cleanly
  with no setup. Nothing proves it gives the same trades one for one. By the inventory's own rule ("runs and has tests")
  that is half, or "exists" with that gap written.

### O1 to O8

- O1: fixed. c1-003 is `False`, "Reopened by the Chapter 1 review ... passes when Chapter 2's reviewer confirms".
- O2: fixed. "the prices scaled so the day's first price reads 100 (a scale, never a shift)".
- O3: fixed. conflicts.md row 8 and the trading-rules row in answers.md both say 3 on the same side, the -1R day stop and
  risk halving, as his settings in `cockpit/data`.
- O4: fixed. The plan's numbers are labelled as its defaults, conflict 13 sets the Exam year to 2025-11-01 to 2026-10-31
  with a reason, and HANDOFF.md lists the three answers taken without his word.
- O5: fixed. `web/fake-clock.js`, and no semicolon left in inventory.md or the skill's `stress-and-edge-cases.md`.
- O6: mostly fixed. The design doc's Build order now points to PLAN.md, and no file under `cockpit/` that git tracks names
  the old plan. Left: `docs/simulator.md` line 3 still says "How it is being built is in `docs/simulator-plan.md`".
- O7: fixed. `reviews/chapter-0-skill-tests.md` keeps both skill test reports, and `reviews/chapter-1.md` keeps the review.
- O8: left with no written reason. Conflict 9 names Chapter 10, but no PROGRESS item or note says CLAUDE.md line 63
  ("Nothing goes to the Reviews page unless the trader asks") must change when it lands. Add one line to the Chapter 10
  item.

### Anything new broken

- `npm run lint`: "All checks passed!", 121 files formatted.
- `npm run test:unit`: 447 tests, 445 pass, 0 fail, 2 skipped, 44.2 s.
- `python -m unittest test_clean_ground test_simulator_lifecycle`: 17 tests OK, 9.5 s.
- The header commit a738212e touches 43 files, not 42. 42 are comment or docstring lines only (every changed line is
  `docs/simulator-plan.md` turned into "the old plan (git 118643b9^)", and `git cat-file -e 118643b9^:docs/simulator-plan.md`
  finds it). The 43rd is `.until-done.json`: its change tier command now also runs `test_chapter1_checks`. That is code
  of a kind, but it is right and it runs green.
- Nothing else found broken.

## Verdict

No, Chapter 1 does not hold yet, but it is close. B3 and the eight smaller findings are fixed or nearly so, and the leak
test is now real: my own one candle leak in the talk failed it at once. Two things are left. Check 4 of answers.md is
wrong about the code: the grade and a passed day's reason are already saved (N1). And the full day leak test still never
lets its position fill or close, so the part of B1 about positions is not covered (N2). Both are small fixes. Beside them:
fix the level ledger and live against backtest rows, the line in `docs/simulator.md`, and note O8 in the Chapter 10
item.
