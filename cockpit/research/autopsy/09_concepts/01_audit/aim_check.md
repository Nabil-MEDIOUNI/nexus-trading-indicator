# The aim in numbers, checked by a second script (s0.7)

Written 2026-10-26 by `01_audit/aim_check.py`, seed 20261026, 2,000 synthetic years per cell, each 365 days on the 2025 Berlin calendar, run in 39 seconds. The script writes the account rules of `rules.md` section 1 itself and reads nothing from `01_audit/aim.py` or `06_picks/accounts.py`: 1 percent a trade, one trade at a time, the day stopped after 1R lost from midnight Berlin, pass at +10R, static floor at 6R under the start, the next account on the next trade. Signals come Poisson at the cell's mean a day at random moments from 06:00 to 24:00 Berlin (00:00 to 18:00 New York), outcomes independent, a win +T and a loss 1R, each trade lasting a time drawn from the 11,306 real durations of `04_setups/found.json` (SHA-256 6733db0c85d2, median 175 minutes, 90th percentile 942 minutes, longest 10225 minutes). The first script ran 2,000 years per cell at commit 72924f8 on the same durations file (SHA-256 6733db0c85d2).

Choices made where the rule text leaves room, written before the run: a trade's R counts for the day stop on the Berlin day of its close, the day stop is the trader's day so a new account opened on a stopped day waits for the next day, an account's days run from its first entry to the close of the trade that ends it, the losing streak and the deepest drop are read on the year's taken trades in order across accounts.

Agreement: the second mean inside the first script's 5th to 95th percentile band (where it gives one) and within 10 percent of its mean, on passes a year, fails a year and days per pass. The item passes on the headline cell, 60 percent at 1.5R with 3 signals a day. Random draws differ, so trade for trade equality is not expected.

## Both scripts side by side

| Win rate % | Target R | Signals a day | Passes a year, first (5th to 95th) | Passes a year, second | Difference | Fails a year, first (5th to 95th) | Fails a year, second | Difference | Days per pass, first | Days per pass, second | Difference | Agrees |
|---|---|---|---|---|---|---|---|---|---|---|---|---|
| 55 | 1.2 | 3 | 9.5 (6.0 to 13.0) | 9.2 | 3.4 percent | 1.1 (0.0 to 3.0) | 1.1 | 0.8 percent, 0.01 a year | 32.9 | 33.7 | 2.4 percent | yes |
| 55 | 1.5 | 3 | 16.4 (12.0 to 21.0) | 15.9 | 3.3 percent | 0.8 (0.0 to 2.0) | 0.8 | 3.6 percent, 0.03 a year | 20.5 | 20.8 | 1.7 percent | yes |
| 55 | 2.0 | 3 | 28.6 (23.0 to 34.0) | 27.5 | 4.0 percent | 0.7 (0.0 to 2.0) | 0.7 | 3.3 percent, 0.02 a year | 12.1 | 12.3 | 1.3 percent | yes |
| 60 | 1.2 | 3 | 14.2 (11.0 to 18.0) | 13.8 | 2.7 percent | 0.5 (0.0 to 2.0) | 0.5 | 2.6 percent, 0.01 a year | 23.9 | 24.2 | 1.1 percent | yes |
| 60 | 1.5 | 3 | 22.3 (18.0 to 27.0) | 21.6 | 3.3 percent | 0.4 (0.0 to 2.0) | 0.4 | 0.8 percent, 0.00 a year | 15.6 | 15.8 | 1.4 percent | yes |
| 60 | 2.0 | 3 | 35.9 (30.0 to 42.0) | 34.8 | 2.9 percent | 0.3 (0.0 to 1.0) | 0.3 | 5.1 percent, 0.02 a year | 9.9 | 9.8 | 0.2 percent | yes |
| 65 | 1.2 | 3 | 19.4 (15.0 to 23.0) | 19.0 | 2.4 percent | 0.2 (0.0 to 1.0) | 0.2 | 3.2 percent, 0.01 a year | 18.0 | 18.1 | 0.5 percent | yes |
| 65 | 1.5 | 3 | 28.5 (24.0 to 34.0) | 27.8 | 2.4 percent | 0.1 (0.0 to 1.0) | 0.1 | 2.1 percent, 0.00 a year | 12.4 | 12.4 | 0.0 percent | yes |
| 65 | 2.0 | 3 | 43.6 (37.0 to 50.0) | 42.7 | 1.9 percent | 0.2 (0.0 to 1.0) | 0.2 | 6.7 percent, 0.01 a year | 8.2 | 8.0 | 1.7 percent | yes |
| 70 | 1.2 | 3 | 25.1 (21.0 to 29.0) | 24.5 | 2.3 percent | 0.1 (0.0 to 1.0) | 0.1 | 4.9 percent, 0.00 a year | 14.1 | 14.1 | 0.1 percent | yes |
| 70 | 1.5 | 3 | 35.1 (30.0 to 40.0) | 34.6 | 1.5 percent | 0.1 (0.0 to 1.0) | 0.1 | 2.6 percent, 0.00 a year | 10.1 | 10.0 | 1.3 percent | yes |
| 70 | 2.0 | 3 | 52.1 (46.0 to 58.0) | 50.9 | 2.3 percent | 0.1 (0.0 to 1.0) | 0.1 | 8.1 percent, 0.01 a year | 6.9 | 6.7 | 1.9 percent | yes |
| 60 | 1.5 | 1 | 12.0 (9.0 to 15.0) | 11.5 | 4.2 percent | 0.2 (0.0 to 1.0) | 0.2 | 8.7 percent, 0.02 a year | 27.7 | 28.6 | 3.5 percent | yes |
| 60 | 1.5 | 2 | 18.6 (14.0 to 23.0) | 17.7 | 4.7 percent | 0.3 (0.0 to 1.0) | 0.3 | 2.8 percent, 0.01 a year | 18.6 | 19.1 | 3.2 percent | yes |
| 60 | 1.5 | 4 | 24.7 (20.0 to 30.0) | 24.4 | 1.3 percent | 0.4 (0.0 to 2.0) | 0.4 | 3.5 percent, 0.02 a year | 14.2 | 14.1 | 0.9 percent | yes |

## The second script's other numbers

| Win rate % | Target R | Signals a day | Trades a year taken of signals | Trades per pass | Days per fail | Longest losing streak (p95, share of years at 6 or more) | Deepest drop in R (p95, share of years at 6R or more) | R per trade |
|---|---|---|---|---|---|---|---|---|
| 55 | 1.2 | 3 | 438.4 of 1096.6 | 47.8 | 24.9 | 7.2 (10.0, 87%) | 10.9 (17.2, 99%) | 0.21 |
| 55 | 1.5 | 3 | 438.5 of 1094.9 | 27.6 | 16.7 | 7.1 (10.0, 87%) | 9.1 (13.5, 97%) | 0.37 |
| 55 | 2.0 | 3 | 439.1 of 1096.1 | 16.0 | 11.2 | 7.1 (10.0, 89%) | 8.0 (12.0, 95%) | 0.65 |
| 60 | 1.2 | 3 | 453.7 of 1095.6 | 32.9 | 18.3 | 6.3 (9.0, 70%) | 8.4 (12.4, 90%) | 0.32 |
| 60 | 1.5 | 3 | 453.3 of 1096.0 | 21.0 | 12.8 | 6.2 (9.0, 67%) | 7.3 (10.5, 84%) | 0.50 |
| 60 | 2.0 | 3 | 454.2 of 1095.0 | 13.0 | 9.4 | 6.2 (9.0, 66%) | 6.6 (9.0, 77%) | 0.80 |
| 65 | 1.2 | 3 | 469.2 of 1093.9 | 24.7 | 14.2 | 5.5 (8.0, 42%) | 6.6 (9.8, 63%) | 0.43 |
| 65 | 1.5 | 3 | 469.2 of 1094.7 | 16.9 | 10.6 | 5.5 (8.0, 44%) | 6.2 (9.0, 58%) | 0.62 |
| 65 | 2.0 | 3 | 469.8 of 1095.3 | 11.0 | 8.7 | 5.5 (8.0, 42%) | 5.7 (8.0, 49%) | 0.95 |
| 70 | 1.2 | 3 | 484.5 of 1094.9 | 19.8 | 11.5 | 4.8 (7.0, 22%) | 5.5 (8.0, 32%) | 0.54 |
| 70 | 1.5 | 3 | 484.7 of 1094.4 | 14.0 | 9.3 | 4.8 (7.0, 22%) | 5.2 (7.5, 27%) | 0.75 |
| 70 | 2.0 | 3 | 484.9 of 1094.6 | 9.5 | 7.7 | 4.8 (7.0, 21%) | 4.9 (7.0, 24%) | 1.10 |
| 60 | 1.5 | 1 | 245.1 of 365.2 | 21.3 | 21.0 | 5.6 (8.0, 46%) | 6.5 (10.0, 63%) | 0.50 |
| 60 | 1.5 | 2 | 372.6 of 729.4 | 21.1 | 14.9 | 6.1 (9.0, 64%) | 7.1 (10.5, 79%) | 0.50 |
| 60 | 1.5 | 4 | 510.0 of 1459.1 | 20.9 | 12.3 | 6.4 (9.0, 72%) | 7.6 (11.0, 87%) | 0.50 |

## What it means

At 60 percent and 1.5R with 3 signals a day the second script gives 21.6 passes a year (5th to 95th percentile 17 to 26) against the first script's 22.3 (18 to 27), 0.36 fails a year against 0.37, and 15.8 days per pass against 15.6. The largest relative difference on the headline cell is 3.3 percent, so the two scripts agree on the aim in numbers. Over the 15 cells 15 agree on all three measures, the largest relative difference in the grid is 8.7 percent and the largest absolute difference in fails a year is 0.03.

Every number is in `%LOCALAPPDATA%/nexus-cockpit/research/concepts/audit/aim_check.json`. The percentiles are over the synthetic years. Days per pass and per fail are the mean over every closed account of the cell. An account still open at the year's end counts neither as a pass nor as a fail.
