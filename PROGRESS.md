# Progress

The short log of the build. What the last turn did, what is next, and what a fresh reader must know. The full list of
items is PROGRESS.json, the plan is PLAN.md, the choices are DECISIONS.md.

## Must know
- The trader's server is on 1111: never touched, never written. The Simulator desk he uses is on 1112, a checkout of the
  last green commit of the branch simulator.
- Everything is built and tested in the test world (Chapter 15), never on his data. His Kraken history is opened read only.
- The loop: a scheduled task every 5 minutes, the text of .claude/loop.md. Check it exists at the start of every turn.
- Before PLAN.md (2026-11-25) the branch held phases 0 to 12 of the earlier plan, committed up to 6d9f4444, and an
  uncommitted proof (the condition reader's grammar for his words: a value a side, either one, a trigger on the entry).

## Log

### 2026-11-25
- PLAN.md saved from the build prompt, .claude/loop.md written, the 5 minute task scheduled.
- PROGRESS.json: 131 items from every "Done when", the test world's worlds, traders, runs, page questions, faults and
  laws, the layout tests and the known-answer tests. All failing.
- Chapter 0, step 1: plans brought together (docs/simulator/inventory.md Part 1). docs/simulator-plan.md removed
  (118643b9), its last edits committed first (e3983abb). Old trackers moved to ~/.agents/handoff/until-done/_retired.
- Chapter 0, step 3: the folder set up (c5439807).
- Chapter 0, step 2: the skill written beside the old one (~/.agents/skills/until-done-next: SKILL.md, checks/,
  decisions.md, scripts/ fast-tests, layout-check, shots). .until-done.json gives this repo's commands (05ab7ebf). A
  fresh agent runs its three test tasks in a worktree. Swap in after its report.
- c1-001 passes (a2aa92f5): inventory, answers, conflicts.
- c1-002 passes (0fca05bd): the leak test. The blind routes leak nothing today.
- The skill test's report: 3 tasks done with no question, but it waited on the full server suite. Its 13 findings are
  fixed (tiers fast, change, full in .until-done.json, workers never run over 15 minutes, a phone width in shots, the
  layout page names, the review after each change). Its three fixes are in the branch (cherry-picked, tests pass).
  The new skill is swapped in. The old one is in ~/.agents/skills-retired/until-done-2026-11-25.
- The cold list's speed test runs alone (DECISIONS.md, IDEAS.md).
- c0-001 and c0-003 pass.
- c0-004 passes: the 5-minute task deleted by hand at 11:31, the turn at 11:38 found none and created d6634d2a.
- c0-002 passes: the second skill test asked nothing, skipped no review, waited on no slow test. Its 12 findings are in
  the skill (every tier command runs and reports, reviewers read the callers, screenshots only when something visible
  moved, no timing test beside other runs). Its three fixes are in the branch, change tier green in 196 s, the
  wireframes file 5 of 5. Chapter 0 is done.
- Chapter 1 review (reviews/chapter-1.md): not holding yet. Fixed: B3 engine rows, O2 to O5 in the docs, c1-003
  reopened (0912bca0). B1 fixed (c31bee01): the leak test builds a full blind day twice, the second on a history copy
  wild after the cursor before the deal, and fails when the open day's seal guard is taken away.
- B2 fixed (7412bfb6): the four other checks by test, their answers in answers.md. O6 fixed (a738212e): 42 headers
  name the old plan by its place in git. O7 (ef62b1b6): the skill test reports in reviews/. O8 waits for Chapter 10.
- The second review (reviews/chapter-1-second.md) found two small gaps, fixed in 526be372: check 4 now tests a take's
  grade and a skip's why, and the full-day leak test fills and closes its position before the cursor. Chapter 1 holds.
  c1-003 waits for Chapter 2's reviewer.
- Chapter 15 part 1, the mock markets (a7109867): cockpit/tools/test-world/markets.js and its test (6 of 6, 12 s, in the
  fast tier). The known-answer check fails when nothing is planted, so it proves the plant. The guard inside a planted
  path never has to act at these sizes (a backstop).
- Part 1's calibration (c199c9ce): calibrate.js measured 3 months of 6 markets read only into shape.json (a minute's
  move 0.000527, NY AM 1.64 and London 0.85 of the day, weekend 0.76, clustering 0.25, together 0.63). The generator
  reads it, a test holds a measured world within a tolerance. 7 of 7, fast tier 452 green.
- Next: part 2, the mock clock (one clock for server, engine and page, a test that fails on a read of the system time
  outside it, jump, run fast, stop).

## Build order (set in Chapter 1 from docs/simulator/inventory.md)

The simulator stays usable at every step: random days keep working until the windows of an idea replace them, and his
data of before is kept and marked. Each step reuses what the inventory marks "exists" or "half", never rebuilds it.

1. Chapter 15, the test world, parts 1 to 6: mock markets, clock, Kraken feed and chat, the scripted traders, one
   command, the full-cycle runs, page stress, faults and the random journeys. Built on what exists: known-history.js,
   NEXUS_TODAY and fake-clock.js, fake-claude.py, the scripted helpers, serverPool's own port and data.
2. Chapter 2, the split at creation (Study, Check, Exam, Forward), the markets of a simulation, the style's fields. Extends
   _create, keeps the exam ledger.
3. Chapter 3, the idea card, the examples and near misses, the count and Gate 1. Reuses the condition writer and reader
   and the count.
4. Chapter 4, serving the idea's windows blind, commit, reveal, the decision record. Reuses the rounds' serving and blind
   view, replaces their source.
5. Chapter 5, the chat on demand with the engine's data, the drawings and the claims.
6. Chapter 6, batches of 40 and the batch report. Gate 2.
7. Chapter 7, rules from his trades, side by side, the system trades and he reviews. Gate 3 and the freeze.
8. Chapter 8, the Check backtest, the random baseline, the try ledger. Gate 4.
9. Chapter 9, the Exam year and accounts. Gate 5.
10. Chapter 10, forward, the live system from the release, the loss review. Gate 6.
11. Chapter 11, families together and the bodyguard's limits.
12. Chapter 12, the pages, Settings and Help around the cycle.
13. Chapter 13, the design standard and its tests. Its tokens file is read from the values listed in the inventory.
14. Chapter 14, the fresh reviewers and the known-answer tests, run at the end of each chapter above and once over all.
