# Rounds

A round is one bet, tested and judged. Rounds are small on purpose: a round that changes ten things cannot say which one
helped.

## Before round 1

- The task's state exists with the goal sheet filled ([frame the goal](frame-the-goal.md)).
- The deciding test exists and was tested (it scores today's work, the reference or a known answer passes it, a deliberate
  break is caught). Building and testing it is round 1 when it does not.
- Every check has a counted measure you can run today. If one does not, building that measure comes next.
- The baseline: run every measure once and write the starting counts in the goal sheet, the regression suites too. Progress
  is counted from here. Regression failures that were already there go to the follow ups. The regression bar is: nothing that
  passed at the baseline now fails. A failure that does not repeat on an immediate second run is written down as flaky.
- The handoff lists the files that already had edits before round 1. No round ever reverts them.

## The round in full

1. **Read.** The handoff, the goal sheet, the ledger's last rounds and its open questions. Check the repo matches the handoff.
2. **Pick.** The first check in state open, in the sheet's written order, unless the ledger shows a later one unblocks it.
   States are open, passing, waiting (on the user or outside) and out of reach. Only open checks are picked.
3. **Bet, written before acting.** A ledger entry with:
   - the check and its count now
   - what you will try and why you expect it to help (the cause you believe, the source that says so)
   - the result that counts as progress (for a number, at least the smallest step written beside its bar), and the result
     that makes you drop the idea
   - for a diagnosis, the list of suspects this round can rule out
   - the size: what files or parts it touches.
4. **Do.** The smallest change that tests the bet.
   - Code where the project has tests: write the test first and see it fail, then make it pass.
   - Code or config with no tests, styles, docs, writing: the measure is a script, a command's output or a written look check
     recorded in the ledger. Build a test harness only when a check needs it and it is in scope.
   - Research and data: the rules and the numbers are written before the run.
   - Long jobs run detached with their log in a file.
5. **Measure.** The check's own measure, the deciding test's score (or its fast slice), plus the regression checks the
   change can reach (the tests of the touched files, lint). The full suites wait for the finish, see "The machine is
   shared". Paste the command and its output with counts, or the number, into the ledger entry.
6. **Decide.**
   - **Keep**: the check's count moved toward its bar and nothing that passed now fails. This is the new best.
   - **Keep, learned**: on a check that is a diagnosis (find the cause of a bug, explain a result), a suspect from the bet's
     list ruled out with its numbers is progress. The next round must use it. After five suspects ruled out with no cause,
     the next round must change the level or the tool (pivots 6 and 7).
   - **Revert**: it did not help, or something else broke. Undo this round's own change by reversing its own edits. Never check
     out, restore, stash or clean a file that had edits before the round. The entry stays in the ledger with its numbers.
   - **Pivot**: the second round on this check without progress. See [judging and pivots](judging-and-pivots.md).
7. **Record.** The ledger entry's result and decision, the check's count and evidence in the goal sheet, the handoff's next
   step and best version. Commit only as the project's git rules allow, or with the user's word for this task.
8. **Report.** Two or three plain lines to the user: the deciding test's score, what moved, what is next. Then the next round, without
   waiting, unless a decision of theirs is now needed.

## The machine is shared

The user works on the same machine while the rounds run. A round that fills the memory or the processor stops their work and
can crash both. Measure with what the change can reach, not with everything every time:

- **In a round**: the check's own measure, the deciding test's fast slice, and the tests of the files the change touches
  (for example the one test file of the module changed). Not the full suites.
- **The full suites** (every unit, server and browser file) run once before the finish, and again only when a change
  touches shared code. Browser suites and anything that starts a browser or a server run one file at a time, never two at
  once, and never beside another heavy job.
- **Before a heavy job** (a full suite, a browser test, a long data run, a build), look at the free memory and the processes
  already running. When memory is under about a quarter free, or another heavy job of yours is running, wait for it or run
  the smaller measure.
- **Clean up**: every process a round starts (servers, browsers, watchers, detached jobs) is stopped by the same round, by
  its own process id. Before the turn ends, nothing of yours is left running unless it is a long job written in the handoff.
- **Parallel rounds** count toward this too: two or three at most, and only when none of them runs a heavy job.

## Keeping it fast

Slow loops come from measuring too much too often, not from the rounds. Four rules, learned on a build that ran its full
suites nine times and its review nine times in one task:

- **A long build runs in phases.** Each phase has its own deciding test and its own finish. A phase is small enough that
  its diff can be reviewed in one pass. The finish of the whole task is the last phase's finish plus the deciding test of
  the whole.
- **Three tiers of checks, each with its moment.**
  1. In a round: the tests of the touched files and lint. Seconds.
  2. At the end of a task inside a phase: the phase's deciding test. A minute or two.
  3. At the end of a phase, once: the full suites, the browser files the phase can reach, and one fresh review of the
     phase's diff.
  Write down how long each tier takes the first time. A tier that outgrows its moment is split or moved, not run anyway.
- **After a review, measure only what the fixes touch.** The fixes get their own tests and the deciding test. The full
  suites run once more only at the phase's last cycle, never after every cycle.
- **The caps hold.** Three review cycles a phase, then what is left goes to the user. Two rounds on one check without
  progress change the approach. A fix of the same kind tried twice is not tried a third time: the design is wrong, go back
  to it. Say so to the user in one line and carry on with the new approach.

While a long suite runs, do work that cannot disturb it (the next task's test, the docs, the plan). Never edit files the
running suite serves or reloads.

Learned on a loop that passed about one item an hour, most of it waiting (an owner's note, 2026-11-26):

- **Light ticks.** A scheduled tick with no new note and a run still going reads the run's log tail and ends in one
  line. A full orient only after a run ends, a note comes, or a compaction.
- **The change tier fits the change.** Map each file to the tests its imports reach (`reaches` in `.until-done.json`),
  so a change to one file runs its own tests, not the same list every time. Measure the tier before and after.
- **Never idle while a run goes.** Prepare the next item: its failing tests in a new file, its design entry, the code it
  will change, read. Never edit the source or an existing test a live run reads: a run's servers break under the edit,
  and the failure looks like a flaky test.
- **Group small things.** One commit and one change tier for small items or review fixes in one area, highs apart.
- **Edit with the editing tool.** A script that writes code through escapes slips: real line breaks where `\n` was meant,
  `\\b` where `\b` was. Scripts change data files only.
- **One rerun under load, logged.** A test that fails twice under load is a defect: fix its cause or move it to the full
  tier.
- **A checkpoint and the pace at each chapter's end.** Where the owner can try it, three lines on what to try, and the
  items, hours and minutes of waiting, measured.

## Many checks at once

Independent checks (different files, different pages) may run as parallel rounds in Claude, two or three at most, none of
them running a heavy job while another does, one subagent or worktree each,
each with its own ledger entries. Shared files are never edited by two rounds at the same time. You review and merge each
result yourself before the next wave. In Codex they run one after another.

## Checkpoint

After every ten rounds, or three rounds in a row with neither a check newly passing nor the deciding test's score moving,
write a short status to the user (the deciding test's score, the sheet's counts, the best version, the next bet) and carry
on. Long work is fine while the score keeps moving.

## The stop rules

Stop only when one of these is true, and say which:

1. **Finished**: the deciding test passes in full, every check passes with evidence, the regression checks pass, and the finish below holds. For research and
   data, "the claim does not hold", with its numbers and the count of tries, is also finished: a verdict, not a failure that
   calls for more pivots.
2. **The user says stop**, or changes the goal (then frame it again).
3. **The budget is spent** (rounds, time or money in the goal sheet): report where the sheet stands and what the next round
   would be.
4. **Blocked**: every open check waits on the user or on something outside (an approval, a review, an account, a broken
   service). Write the open decision in the handoff, ask once with options and a recommendation, and stop scheduling wakes.
   Carry on when the answer comes.
5. **Out of reach, shown**: when every pivot that can apply to a check was tried, each with its numbers in the ledger, and
   the facts show its bar cannot be met, that check is marked out of reach and the rounds go on with the others. A pivot
   that cannot apply is skipped with a one line reason. The work stops here only when every check still open is out of reach
   or waiting. Report the numbers, the nearest goal that is reachable, and what would change the answer.
6. **The default budget**: with no budget from the user, two checkpoints in a row where the deciding test's score did not
   move and no check newly passed (see Checkpoint). Report and stop. The user can lift it.

Never stop because the work "looks done", because a round failed, or because the next step is hard.

## Finish

1. Run every measure on the sheet again from a fresh state: a fresh install and build in the same tree, or a new worktree
   with the uncommitted work applied to it (`git diff HEAD | git -C <worktree> apply`, plus copies of untracked files).
   Never by wiping the working tree. A measure the project marks as read once (a sealed or hold out data set) is not run
   again: check its logged output and the fingerprint of its input instead. Paste the results.
2. **The fresh review**: a reviewer that never saw your reasoning gets the goal sheet and the work (the diff, the pages, the
   files), not your conclusions, and sorts what it finds into the three levels of [frame the goal](frame-the-goal.md).
   - In Claude: a subagent.
   - In Codex: a new process from the shell with only the goal sheet and the diff, for example `codex exec` or `claude -p`.
     If neither runs, ask the user to open a new session for the review.
3. **Blocking** and **should fix** findings inside the scope become rounds. Findings outside the scope go to the handoff's
   follow ups. **Style** findings are dropped with a line in the ledger unless the project's own rules cover them.
4. Finished when a review finds nothing blocking and nothing to fix inside the scope. After three review cycles, what is left
   goes to the user as decisions.
5. Write `Status: finished` in the handoff and give the user the summary: what was asked, what passes with its evidence, what
   was decided, the follow ups, what was left out of scope.
