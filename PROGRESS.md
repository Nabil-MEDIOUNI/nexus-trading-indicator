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
- Next: cleanup.md from the inventory, the build order into PROGRESS.md, c1-003. Then Chapter 15, the test world.
