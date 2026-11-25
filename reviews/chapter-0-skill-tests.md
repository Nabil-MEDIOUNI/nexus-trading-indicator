# Chapter 0: the two tests of the new until-done skill

Each test was a fresh agent in its own worktree, given three small tasks and the skill alone.

## Test 1 (2026-11-25, the skill as first written)

| Task | Result | Commit |
|---|---|---|
| An "either one" of three checks said in full | Passed at once. Breaking it found a nested "either one" said as "or either", fixed | 8abd10a3 (in the branch as its cherry-pick) |
| The Archived fold's count with its unit | Red first, fixed with the page's plural helper, the browser file 4 of 4, the layout check green | 0c7f09d2, d8221444 |
| A deleted simulation's name used again | The premise was false: the name was free already. Two real defects found next to it and fixed | 2f0e57a5, 8128a23 |

Against c0-002: no question asked. It skipped no review. It waited on a slow test: it ran the whole server suite past its
10 minute limit. So c0-002 did not pass. Its 13 findings on the skill were fixed: three tiers with limits, no long runs
for a worker, a phone width in the screenshots, the layout page names, a review after each change, and what to do with
an item whose premise is false.

## Test 2 (2026-11-25, the skill with the fixes, swapped in)

| Task | Result | Commit |
|---|---|---|
| A by-side value with equal sides said once | Red first, fixed for compared values, fields and where values, logged | 6de39fe0 |
| The Delete control by keys alone | Red first: focus fell to the page after Escape. Fixed, the review found four more key defects, fixed | 4f533060 |
| "London " and "london" | The same name already. Casefold, canonical accents, rename under create's lock, fixed | bed5b622 |

Against c0-002: no question, no skipped review, no wait on a slow test. One allowed rerun of the speed test while other
agents ran beside it. c0-002 passes. Its 12 findings were folded into the skill: every tier command runs and reports,
reviewers read the callers, screenshots only when something visible moved, no timing test beside other runs.
