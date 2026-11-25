# Review of Chapters 0 and 1

Branch `simulator`, worktree `simulator`, HEAD `e375bc82`. Read only. Every claim below names its file and line or the
command I ran.

## Blocking findings

### B1. The leak test can pass while a real leak exists

What it covers (`cockpit/tests/test_simulator_leak.py`): one fresh BTC day of the kind "taken", moved to 08:00, with no
position, no drawing, no note, no talk and no locked setup. It compares six GET answers, the candles of each timeframe
(lines 46 to 60) and one talk prompt, `T.prompt(course, round, None, start=True)` (line 71), before and after the minutes
after the moment are replaced.

Run: `cd cockpit/tests && python -m unittest test_simulator_leak` gave `Ran 2 tests in 7.297s OK`. It passes, and its
second test proves it can catch a cut one hour early. So it works for what it touches. What it does not touch:

1. Data stored at the deal. The cut is applied after the day is dealt (line 84). Anything the server worked out from the
   future at the deal and stored can never change under the cut. The real case: `simulator_check.seal` (lines 113 to 138)
   reads the whole day's calls of every locked setup at the deal and writes them as `round.sealed`. Only the status check
   in `simulator_check.day` (line 373, `if r.get("status") != "done": return None`) keeps them from `_one`
   (`simulator_courses.py` lines 2250 to 2267). The leak test locks no setup, so no seal exists. If that status check
   were dropped, the leak test would still pass. A guard exists elsewhere (`test_simulator_check.py` line 94,
   `assertNotIn("check", ...)`), but only in that test's one state.
2. A day with positions. `simulator_rounds.view` sends `fill`, `filled_at`, `filled_r` and `result` (lines 508 to 533)
   and the day's talk prompt sends `_outcome` of each position (`simulator_talk.py` lines 97 to 99 and 159 to 177). None
   of these runs in the test, because the day has no position.
3. The talk of a position. `T.prompt` with a position (`simulator_talk.py` line 112 on) is never built.
4. POST answers that return data: `moves`, `positions`, `talk` (Claude's reply), `positions/{pid}/read|kept|point`
   (`simulator_courses.py` lines 1095 to 1133). The PROGRESS note for c1-002 says "every blind GET", which is true of the
   course GETs, but point 1 of the plan says "Try every API route" and names "an event or a chat answer".
5. The setup routes in a non empty state. `/how` and `/account` are read, but with no lines, setups, locks or backtest
   report, so they answer empty. The scout report (`simulator_scout.py` lines 300 to 420) lists trades with market and
   formed time over the history before the exam, and blind days are dealt from the same history. Whether such a list can
   show a trade of the open day is not tested.
6. `/api/v1/systems`, a simulation with `prices_as_percent` off, and a second moment of the day.

Fix: build the leak fixture from a locked setup, then deal, place a market position and a plan, draw, note and talk,
then compare every answer, POST answers and both talk prompts included. Add one run where the future minutes are already
wild before the deal and compare with a clean deal, so data stored at the deal is covered too.

### B2. Four of the five checks of Chapter 1 were not done with tests, and none is written down

PLAN.md lines 424 to 429 ask five checks "with tests, not by reading". Only the leak test exists. Nothing in
`docs/simulator/*.md`, PROGRESS.md or DECISIONS.md answers the other four (search for "same R", "decision record",
"context" found only the build order line in PROGRESS.md line 53).

- What the chat receives and whether it can be cut at a minute: partly in the leak test (the day opener only).
- The strict player: the answer exists in code and fixtures but is not recorded. `cockpit/tests/fixtures/position-play-strict-cases.json`
  has "a minute that touches the stop and trades through the target" (stop wins), limit fills and expiry
  (`expires_at`). `play_strict` (`server/position_result.py` lines 56 to 86) has no exit at a set time, only an end of
  the rows given. That is a gap for Chapter 4 that nobody logged.
- What a take and a skip save, against the decision record of Chapter 4: answers.md lists the events but makes no
  comparison.
- The same R on every page: no test, no note.

These are not "Done when" bullets, so c1-001 to c1-003 still pass by their own words. But the chapter's body is not done.
Fix: one short test or a recorded run for each, with the result in inventory.md or answers.md.

### B3. The inventory leaves out the engine sweep, so "nothing is rebuilt" cannot be held

PLAN.md line 414 asks for the level ledger, the market map, entry state, the strict player, the bodyguard, prop math,
the detector and `tools/live-vs-backtest.js`. inventory.md has no row for any of them (grep for "prop-math", "level
ledger", "market map", "entry state", "live-vs-backtest", "strict player" in inventory.md: no match). The Reviews chat
and Claude's drawing tools (line 413) have one shared row with no detail.

Why it matters: the plan names `prop-math.js` (lines 581, 1030, 1132). No such file is in git (`git ls-files | grep -i prop`
is empty). The account math it stands for already exists in `server/trader_book.py` and `server/simulator_guard.py`. The
level ledger (line 556) has no file of that name either. A later chapter could build a second account player or ledger
beside the ones that work. c1-003 ("No chapter starts by rebuilding something the inventory marks exists") is marked
passing while the inventory cannot answer it for these pieces.

Fix: add the engine rows (exists, half or missing, the file, the gap), and say that prop math is read from
`trader_book.py` and the guard's accounts, not built new.

## Other findings

### O1. c1-003 is marked passing on a promise

PROGRESS.json c1-003: "No chapter starts by rebuilding something the inventory marks exists". No chapter after 1 has
started, so nothing tests it. The note says each chapter's reviewer will ask again. Fix: keep it failing until Chapter 2
starts and its reviewer confirms, or mark it as a standing rule with a check at each chapter start.

### O2. answers.md is wrong on how prices are hidden

answers.md, "Hiding the market's name": "the prices shifted by a hidden amount". The code scales prices so the day's open
reads 100 and shifts only the time: `simulator_blind.py` line 5 "a scale, never a shift", `simulator_rounds.py`
`shown_price` (lines 367 to 373) and `shift_of` (lines 108 to 113, in ms). Fix the sentence.

### O3. conflicts.md misquotes the plan's account rules, and answers.md misses the plan's own list

conflicts.md row 8 quotes PLAN.md as "4 on one side". The plan says 3: line 1016 "at most 5 trades a day, 3 on the same
side, one trade open, risk halves once the account is down 3 percent", line 1124 "my limit of 3 on the same side", line
1461 "a fourth on the same side" is refused. answers.md, the docs/trading-rules.md row, takes "The words" example
(line 260) as the default and leaves out the same side limit and the risk halving. Line 1016 settles it as "My rules".
Fix both rows from line 1016, and keep them as his settings in `cockpit/data`, not fixed in code (CLAUDE.md, the repo
holds no limits of his own).

### O4. "assumed" answers that the plan or the code settles, and HANDOFF.md does not list them

- The batch of 40, the session limit of 20 and Gates 3 to 6 are the plan's numbers. PLAN.md line 140 says "This document.
  Its defaults are my defaults", and line 142 keeps "assumed" for when nothing settles it. They are settled.
- The Exam year 2025-11-25 to 2026-11-24 follows the code's convention, `simulator_rounds.sealed_from` (lines 400 to 408,
  the same day of the month back). It is not assumed. It does differ from PLAN.md line 493 (Chapter 2 table), "The last
  12 full months before the build day", which reads as calendar months (2025-11-01 to 2026-10-31). That is a conflict and
  is not in conflicts.md.
- answers.md says "Those are also in HANDOFF.md". HANDOFF.md holds only two live checks, no assumed answer. PLAN.md
  line 1576 asks for them there.

Fix: relabel the plan defaults, add the Exam month conflict with a decision, and copy what stays assumed into HANDOFF.md.

### O5. Small errors in the inventory

- "Mock clock ... e2e/fake-clock.js": the file is `cockpit/web/fake-clock.js` (`ls cockpit/e2e/fake-clock.js`: no such
  file).
- inventory.md line 81 has a semicolon in text, between "the simulations" and "the help pages", against CLAUDE.md, Writing. The skill
  file `references/stress-and-edge-cases.md` line 56 has one too.

### O6. Dead references to the deleted plan

`docs/simulator-plan.md` was deleted in 118643b9, but 69 files under `cockpit/` still name it in their headers
(`grep -rln simulator-plan cockpit | wc -l` gives 69), and `docs/simulator-design.md` "Build order" (line 858 on) says
"In docs/simulator-plan.md: thirteen phases". Not a second tracker, but a reader is sent to a file that is gone. Fix:
point them at PLAN.md or git history, and drop the design doc's Build order section.

### O7. Chapter 0 evidence lives only in notes

c0-002 (the skill's three tasks) and c0-004 (the loop recreated) are notes in PROGRESS.json and PROGRESS.md. No report of
the skill tests is kept, and `reviews/` holds only its README, although PLAN.md line 74 asks for one file a chapter review.
I could not check either item myself. Fix: keep each skill test report and this review in `reviews/`.

### O8. conflict 9 leaves a CLAUDE.md rule standing

Conflict 9 lets live losses fill the Reviews page. CLAUDE.md still says "Nothing goes to the Reviews page unless the
trader asks". PLAN.md step 13 is him asking, so the decision holds, but CLAUDE.md should say it when Chapter 10 lands.

## What I checked and found sound

- Inventory rows that survive a test:
  - Step 1 "exists": `PW_CHANNEL=chrome npx playwright test cockpit/e2e/simulator.spec.js -g "the first visit"`, 1 passed
    (9.6 s).
  - Freeze "exists" and Step 10 "exists": `python -m unittest -k fingerprint -k family -k families -k lock
    test_simulator_conditions test_simulator_how`, 8 tests OK (75.9 s), including "the lock is a fingerprint, the same
    again is nothing new, a change is the next version" and "a family of two setups".
  - Own instance "exists": `serverPool` in `cockpit/e2e/fixtures.js` line 76.
  - Step 2 "half", no market choice: `simulator_rounds.py` line 426 deals from all of `markets.COINS`.
  - Step 12 "half": `tools/detect-live.js` line 21 still reads `setups/setups.json`, while `simulator_guard.py` line 384
    writes the release.
  - Step 6 "half": `simulator_conditions._count` (line 350) exists.
- answers.md on the windows and styles matches `web/simulator-view.js` lines 23 and 26. Its desk counts match the desk
  data, read only: 4 days dealt, 23 placed, 17 filled, 23 closed, 55 lines, every dealt day of kind "blind" with all three
  blindness flags on. The seen dates (2021 to 2025-10-30) all fall before the Exam year. The Reviews store holds 0 trades
  and a 7 line log, so the 27 reviewed trades are indeed not on this machine.
- c0-003: a script over PLAN.md finds 58 "Done when" bullets and all 58 are items word for word. PROGRESS.json holds 131
  items, 124 failing.
- c0-001: no other plan or tracker file is in git. The old trackers were moved to `_retired`, not deleted, which fits the
  rule to move data you cannot rebuild.
- The skill: SKILL.md is 124 lines, has the nine points, the checks, `decisions.md` and the three scripts. It is not
  marked `disable-model-invocation`. `.claude/loop.md` matches the plan's loop prompt word for word.
- The never list: no change under `cockpit/data`, `cockpit/engine/markets.js` or `cockpit/setups` since e3983abb.
  The trader's `settings.json` was last written on 2026-11-18. The branch has no remote branch, so nothing was pushed.
  PLAN.md has one commit only (c5439807). No picture is in git (`*.png` is ignored, `design/` holds a README). No em or
  en dash in the new docs or the added code (one match was a zero width space inside a test name).

## Verdict

Chapter 1 does not hold yet. Its three files exist, the leak test runs green and can fail, and the "exists" rows I tested
survive. But the leak test cannot see data stored at the deal or any day with positions, talk or setups (B1), four of the
five checks were never run (B2), and the inventory has no engine rows, so the rule against rebuilding cannot be held for
the account math and the level ledger (B3). Chapter 0 holds, with O6 and O7 to tidy.
