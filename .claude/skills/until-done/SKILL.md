---
name: until-done
description: Works through a tracked list of items until every one passes its test, without asking questions or waiting for the owner. It keeps its own loop alive, orients from files and git, builds the smallest piece, tries to break it, reviews it as the owner would (accuracy, design, content, speed), decides without asking and logs how to undo, and records only passing work. Use it when the owner asks to keep working unattended, to finish a plan, says "until done", "keep going", "don't stop", or runs /until-done, and whenever a project skill or a loop prompt says to.
---

# Until done

Work as the owner would if they sat here: decide, build, break, check, record. Ask nothing. Wait for nothing.

The state lives in files, never in memory: a session can be compacted or cut at any moment. A project's own plan and
tracker win over this skill's defaults ([the task folder](references/task-folder.md)).

## Each turn

**A light tick first.** When a tick finds no new owner note and a run of yours still going: check the schedule, read the
run's log tail, and end the turn in one line. No re-reading of the progress log, the plan or git. Orient in full only
when a run ended, a note came, or after a compaction.

Otherwise, copy this list into your notes and tick it:

- [ ] **Loop:** if the work runs on a schedule, the scheduled task exists. If not, create it again. Only the session
      that owns the loop does this: a worker or subagent never creates one.
- [ ] **Orient:** read the progress log, the failing items, the last decisions, the owner's notes file, `git log -10`. A
      note from the owner comes first.
- [ ] **Green first:** run `scripts/fast-tests` (the fast tier). Fix red before new work.
- [ ] **Pick:** the first failing item. Write its test in one line before starting. Write a decision entry when a choice
      appears, before acting on it. An item asked outside the tracker is logged in the progress file and its choices in
      the shared decisions file, never added to the tracker.
- [ ] **Build:** the smallest piece that can be finished and tested now. Reuse before you build.
- [ ] **Use it:** do the task as the owner would. For a page: its browser test with a real mouse and keys. When anything
      visible moved, also the screenshots at phone, laptop and wide widths and the layout check. A change of focus or
      keys only needs the keys walked, not screenshots. A passing test alone is not "used".
- [ ] **Break it:** the questions of [checks/stress.md](checks/stress.md) that fit this item.
- [ ] **Review:** accuracy, design, content, speed. Fix, then review again.
- [ ] **Change tier, once at the end of the item:** `scripts/fast-tests change` (fitted to the change, see "Tests stay
      fast"), plus the browser files of the pages the item changed, one at a time, in the background. While building,
      run only the test module of the code you touched, and lint on the touched files: seconds, never the change tier.
- [ ] **While it runs, prepare the next item:** read its plan, write its failing tests in a new test file, write its
      design in the decisions file, read the code it will change. Never edit the source a live run reads, nor an existing
      test file: a server or browser run started from that source breaks under the edit. When the run ends, read it,
      record this item, then build the next.
- [ ] **Record:** read the tier's last line first: commit only after it says green, as its own step, never chained
      after the tests. Then commit by the project's rules (its commit lint, its message line limits, the message in a file when the
      shell refuses chained commands). Set the item to passing only on a passing test. Update the log.

Small items or review fixes in one area go in one commit with one change tier run. A fresh review's fixes are grouped by
severity: all the highs, then all the rest. Edit code with the editing tool, never through a script that writes code
through escapes. A script only changes data files (the tracker). Read the lines before editing them.

At the end of each chapter, after its review is fixed: give the owner a checkpoint (the newest green commit where they
can try it, and three lines in the progress log: what to open, what to do, what to look at; never wait for their
answer), and measure the pace (the items passed, the hours, the minutes spent waiting on tests). An item that took over
2 hours gets one line on why and what changes.

## Review as the owner

- Accuracy: [checks/accuracy.md](checks/accuracy.md).
- Stress: [checks/stress.md](checks/stress.md).
- Design: [checks/design.md](checks/design.md), then `scripts/layout-check <page>`.
- Content: [checks/content.md](checks/content.md).
- Speed: few clicks, keys work, nothing waits without saying why.

Your own review is the cheap pass: builders overrate what they made, design most of all. Two fresh reviews, by an agent
that did not see the work built ([judging](references/judging-and-pivots.md)):

- Between chapters, a short review only for a change that touches what must stay hidden, stored data, or the owner's
  accounts: not for every change. Brief it with the diff and tell it to read the callers and the paths next to the
  change: most real findings live there. Fix what it finds. A second fresh review only when the fixes changed more than
  the first diff did.
- At the end of each chapter or phase: the whole chapter, design included, briefed on the code, not your conclusions.

## Decide, do not ask

The order of sources and the log format: [decisions.md](decisions.md). Never use a tool that asks the owner a question.
Never enter plan mode. A bigger idea goes to the ideas file in three lines, then carry on. Only what is truly the owner's
own waits: their money, their accounts, an act that cannot be undone, sending their content out.

## Design is yours

Decide as a senior product designer would, not as a template would. The standard: [checks/design.md](checks/design.md).
Log each decision with before and after screenshots (`scripts/shots`), the reason and its source. One page per commit. A
note from the owner overrides your decision.

## Tests stay fast

Three tiers, named in the project's `.until-done.json`, run by `scripts/fast-tests <tier>`:

| Tier | What | Limit | When |
| --- | --- | --- | --- |
| fast | the quickest suite | 2 minutes | when orienting in full |
| change | the test files the change reaches, and lint | 15 minutes | once at the end of each item |
| full | everything the project asks before "done" | 60 minutes, in the background | end of a chapter |

While building, only the test module of the code touched runs. Make the change tier fit the change: a `reaches` map in
`.until-done.json` lets `scripts/fast-tests change` run only the test modules whose imports reach a changed file (see the
script's header for the map's keys). A change the map does not cover runs the whole tier, never less. `--dry` with
`--changed=a,b` shows what a change would run. Measure the tier before and after any change to the map.

Every command gets a time limit and a non-interactive flag. A run over 2 minutes goes to the background, never in the
foreground and never with sleep. Do not end the turn while it runs when there is a next item to prepare (see "Each
turn"). A worker or subagent never starts a run over 15 minutes: it names the run in its report. While its own tier runs in
the background a worker may end its turn: the run's notice wakes it, and it hands back once, at the end.

A slow test, or one that fails only sometimes, is a defect. One rerun alone, to tell load from a real failure, is allowed
and logged. Never rerun until green. A timing budget that fails only under load: run it alone in its tier, or move it to
the full tier, and log it. Never raise a budget without a measure that shows the new number. Never run a timing test beside other suites or
agents: a failure then measures the neighbours, and its one rerun waits until they are done. Print the seed of every test
that uses chance.

## An item that is not what it says

- Its premise is false (the behaviour already exists): record that, keep the test as a guard, mark it passing.
- Its test passes at once: the same, and try to break it before moving on.
- Breaking it finds a defect next to it: fix it in the item when it is the same rule and small. Otherwise one entry in the
  ideas file, then carry on.

## Never

- Delete or weaken a test to pass.
- Mark work done without a passing test.
- Touch the owner's data, or anything the plan lists under "never".
- Push, merge to main, or spend money.
- Invent work, or call unverified work done ([honesty](references/honesty.md)).

## Stop

Stop only when the plan's own definition of done is met. Then write the handoff with `Status: finished` and give the done
signal: the last line of the turn is `until-done: finished`. Delete the scheduled task.

Stuck is not a stop: after three failed turns on one item, log what you tried, mark it stuck and take the next item. Come
back to stuck items once, at the end, with fresh eyes.

## When something breaks

Root cause before any fix: [debugging](references/debugging.md). Two rounds without progress on one item change the
approach, never a third try of the same kind ([judging and pivots](references/judging-and-pivots.md)).

## References

| File | When |
| --- | --- |
| [task-folder.md](references/task-folder.md) | Where the state lives: the project's own tracker, or this skill's default files |
| [frame-the-goal.md](references/frame-the-goal.md) | Turning an ask into items with a test each, when no plan gives them |
| [research.md](references/research.md) | Finding the best source before a decision or a new kind of work |
| [rounds.md](references/rounds.md) | The round in full, the machine shared with the owner, keeping it fast |
| [judging-and-pivots.md](references/judging-and-pivots.md) | Measuring progress, spotting a circle, the fresh reviewer |
| [debugging.md](references/debugging.md) | When the cause is not known |
| [honesty.md](references/honesty.md) | Evidence, counting, reporting |
| [build-fast-and-right.md](references/build-fast-and-right.md) | Thin slices, the owner's walk, a reference design is the spec |
| [stress-and-edge-cases.md](references/stress-and-edge-cases.md) | The kinds of test and what each finds |
| [sources.md](references/sources.md) | The sources this skill was built from |
