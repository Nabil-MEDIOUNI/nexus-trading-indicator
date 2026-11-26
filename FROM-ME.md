2026-11-26 Update 2: how we build. Read this first, then carry on. Do not stop the loop. Finish and commit the item you
are on exactly as now, then work by these rules from the next item on. They change how you work, never what you build,
and never any rule of PLAN.md "Never". Log this update in DECISIONS.md and PROGRESS.md.

Why: today about 1 item an hour. Most of the time was waiting: ticks that only said "still running", a 5 minute change
tier before every commit whatever changed, browser files after every small fix, and patch scripts that broke on escapes.
Keep the quality: one item at a time, the failing test first, never passing without a test, the chapter's fresh review,
root cause before any fix. Cut the waiting.

1. Light ticks. When a tick finds no new note in FROM-ME.md and a run of yours still going, do only this: check the
   schedule, read the run's log tail, end the turn in one line. No re-reading of PROGRESS.md, PLAN.md or git log.
   Orient fully only when a run ended, a note came, or after a compaction.

2. Checks by risk, three moments only:
   a. While building an item: run only the test module of the code you touched (python -m unittest <module>.<Class>,
      node --test <file>) and ruff on the touched files. Seconds to a minute. Never the change tier here.
   b. Once at the end of an item: the change tier, plus the browser files of the pages the item changed, one at a time.
      In the background. Commit when they read green.
   c. Once at the end of a chapter: the full tier, the browser files of the chapter, and the fresh reviewer.
   Make the change tier fit the change: list in .until-done.json which test modules each server and web file reaches,
   so a change to one file runs its own modules, not the same 12 every time. Do this first, as its own small item, and
   measure the tier before and after in PROGRESS.md.

3. Never idle while a run goes. While a background run checks item N, prepare item N+1 without touching what the run
   reads: read the plan for it, write its failing tests in a new test file, write its design in DECISIONS.md, read the
   code it will change. Never edit a file under cockpit/server, cockpit/web or an existing test file while a server or
   browser run is live: that broke the test servers today. When the run ends: read it, commit item N, then build N+1.

4. Group small things. Small items or review fixes in the same area go in one commit with one change tier run. A fix
   of a fresh review is grouped by severity (all highs, then all the rest), as you did for Chapter 5.

5. Edit with the Edit tool, never with a Python or shell script that writes code through escapes. Use a script only to
   change data files (PROGRESS.json). Read the lines before editing them.

6. Reviews: keep the fresh reviewer at the end of each chapter, briefed on the code, not your conclusions. Between
   chapters, a short fresh review only for a change that touches what a blind window can see, stored data, or my
   account. Not for every change.

7. One rerun only for a test that fails under load, logged. A test that fails twice under load is a defect: fix its
   cause or move it to the full tier, never rerun until green.

8. Checkpoints for me. At the end of each chapter, after its review is fixed: update the desk at 1112's folder to the
   newest green commit (its own checkout, never the folder you edit), and write in PROGRESS.md under "For Nabil to try"
   three lines: what to open, what to do, what to look at. I review there and answer in FROM-ME.md. Do not wait for me.

9. Measure the pace. At each chapter end write in PROGRESS.md: the items passed, the hours, the minutes spent waiting
   for tests. If an item takes over 2 hours, write why in one line and what you change.

10. Make these rules last: once this update is applied, copy rules 1 to 9 into the until-done skill
    (~/.agents/skills/until-done/SKILL.md, section "Each turn" and "Tests stay fast", and references/rounds.md,
    "Keeping it fast"), written for any project, keeping every other rule of the skill. Note the change in the skill's
    decisions.md. This edits the skill files only, nothing in the repo.

Then carry on with the next failing item in PROGRESS.md's order (Update 1's U1-1). Ask me nothing.
