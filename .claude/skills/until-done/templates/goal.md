# Goal: <the outcome in one sentence>

Asked: <date, time> by <who>, in their words: "<the ask>"
Budget: <rounds, hours or none given>. Finished when every check passes with evidence and a fresh review finds nothing
blocking and nothing to fix inside the scope.

## The hardest real use

<two or three sentences: the user putting the finished work through its worst realistic day>

## The deciding test

- What it does: <the scenario, run by the agent, against <the reference> or as a round trip>
- Command: <how to run it, and its fast slice for rounds>
- Score now: <x of N> (start: <x of N>)
- Tested: runs <yes or no>, the reference or a known answer passes <yes or no>, a deliberate break is caught <yes or no>

## Checks

Written before round 1. Each measure is counted (x of y, a number). Beside a numeric bar, write the smallest step that counts as a move. State is open, passing, waiting (on the user or
outside) or out of reach. A check changes only as frame-the-goal.md allows, with a ledger row.

| # | Check | Measure | Bar | Start | Now | State | Evidence |
|---|---|---|---|---|---|---|---|
| 1 | <statement> | <command, test, script, screenshot look> | <number or state> | <value> | <value> | open | <ledger row, test name> |

## Regression checks

What must keep passing the whole way: <the project's test suites, lint, build, its own rules>, with their counts at the
baseline. The bar: nothing that passed at the baseline now fails. Failures from before round 1 go to the follow ups.

## Out of scope

- <what no round touches>

## Changes to the sheet

- <date> <who>: <the change and why, the ledger row>
