# The rule for the new weeks: Wald's sequential test per family

Written 2026-10-26, item s0.10 of the concepts program. Code: `08_loop/wald.py`. Test: `cockpit/tests/test_concepts_wald.py`
(11 tests, green, run with `npm run test:server`).

## The rule in plain words

Every family keeps a running record of its wins and losses on the weeks the search never read. After each new week the
record is judged once, between two rates:

- H0, the break even rate at the family's target: p0 = 1 / (1 + T). At a 1.5R target that is 0.40. A family at this rate
  makes nothing.
- H1, the family's bar: p1 = 0.60.

Each win adds log(p1 / p0) to a running score, each loss adds log((1 - p1) / (1 - p0)). At p0 0.40 and p1 0.60 a win adds
+0.405 and a loss adds 0.405 the other way, so the score is 0.405 times (wins minus losses).

The score is read against two bounds, with both errors at 5 percent (alpha 0.05 and beta 0.05):

- pass when the score reaches A = log((1 - beta) / alpha) = +2.944
- fail when the score reaches B = log(beta / (1 - alpha)) = 2.944 below zero
- continue otherwise

Nothing is judged before 30 trades, whatever the score says. With these numbers the pass needs wins minus losses of at least
8 (7.26 rounded up), so the earliest pass is 19 wins against 11 losses at 30 trades, and the earliest fail is 11 wins
against 19 losses. A family that passes on the unread weeks then passes a second fresh period of the same length before it
goes to the trader (rules.md section 9).

Formula, as the code reads it:

    llr = wins * log(p1 / p0) + losses * log((1 - p1) / (1 - p0))
    pass if n >= 30 and llr >= log((1 - beta) / alpha)
    fail if n >= 30 and llr <= log(beta / (1 - alpha))

The weekly walk (`walk_weeks`) adds each week's wins and losses to the running totals and returns the first week where the
state left "continue", with the state and the totals at that week.

## Expected trades to a decision

10,000 simulated sequences at each true rate, seed 20261026, p0 0.40, p1 0.60, alpha 0.05, beta 0.05, min_n 30, each
sequence allowed up to 2,000 trades. Every sequence decided. Wald's closed form without the 30 trade floor is beside it.

| True rate | Mean trades | Median | 90th percentile | Longest | Passed | Failed | Wald formula |
|---|---|---|---|---|---|---|---|
| 0.40 | 43.8 | 34 | 72 | 218 | 2.97 percent | 97.03 percent | 32.7 |
| 0.50 | 70.9 | 54 | 136 | 548 | 49.76 percent | 50.24 percent | no drift |
| 0.60 | 43.9 | 34 | 72 | 302 | 97.00 percent | 3.00 percent | 32.7 |
| 0.65 | 35.2 | 30 | 48 | 160 | 99.54 percent | 0.46 percent | 23.7 |

At the bar of 60 percent a family needs 43.9 trades on average and 72 at the 90th percentile, under the 120 trade bar of
the program. The 30 trade floor lifts the mean above Wald's 32.7 because a run that would have decided earlier waits for
trade 30 and may have drifted back by then.

## Error rates found

- A family at break even (0.40) passed 297 of 10,000 sequences, 2.97 percent, against the 5 percent allowed.
- A family at the bar (0.60) failed 300 of 10,000 sequences, 3.00 percent, against the 5 percent allowed.
- Both errors sit under the thresholds because the score moves in steps of 0.405 and overshoots the bounds, which Wald's
  bounds already allow for. The test keeps a slack of about 2 points on each side.
- A family at 0.50, exactly between the two rates, is a coin flip (49.76 percent pass) and takes the longest to decide
  (70.9 trades on average, 548 at the worst). This is the known weakness of the test: a mediocre family is slow to leave.
  The second fresh period of the same length is what catches it.

## The neighbours of the thresholds

Same seed and runs, alpha and beta moved together to the neighbours named in the program:

| alpha = beta | Mean trades at 0.60 | Fail rate at 0.60 | Pass rate at 0.40 |
|---|---|---|---|
| 0.025 | 52.1 | 1.40 percent | 1.28 percent |
| 0.05 | 43.9 | 3.00 percent | 2.97 percent |
| 0.10 | 37.3 | 5.48 percent | 5.32 percent |

A clear 65 percent sequence (wins spread evenly, 200 trades) passes under all nine pairs of alpha and beta in
{0.025, 0.05, 0.10}, each before trade 120, and a 35 percent sequence fails under all three matched pairs. The test
`test_neighbour_thresholds_decide_the_same_on_a_clear_65_percent` holds this.

## How to use it

    python -I cockpit/research/autopsy/09_concepts/08_loop/wald.py --wins 19 --losses 11
    pass  n 30  wins 19  losses 11  llr 3.244  pass at 2.944  fail at -2.944

    python -I cockpit/research/autopsy/09_concepts/08_loop/wald.py --simulate

A family with another target uses `--p0` at 1 / (1 + T), for example 0.333 at 2R or 0.5 at 1R. The bar p1 stays 0.60.
