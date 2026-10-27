# The aim in numbers (s0.7)

Written 2026-10-26 by `01_audit/aim.py`, seed 20261026, commit 72924f8, 2,000 synthetic years per cell, each 365 days on the 2025 Berlin calendar. Signals come about 3 a day (Poisson) at random minutes from 06:00 to 24:00 Berlin (00:00 to 18:00 New York), outcomes independent, a win +T and a loss 1R. Each trade lasts a time drawn from the 11,306 real durations of the families' trades in `04_setups/found.json` (SHA-256 6733db0c85d2, median 175 minutes, 90th percentile 942 minutes, longest 10225 minutes). Every sequence is played through `06_picks/accounts.py` simulate() unchanged: 1 percent a trade, one trade at a time, the day stopped after 1R lost from midnight Berlin, pass at +10, floor at 6 under the start, the next account on the next trade. The longest losing streak and the deepest drop are read on the taken trades of each year in order, across accounts. Every number is in `%LOCALAPPDATA%/nexus-cockpit/research/concepts/audit/aim.json`.

## The twelve cells at about 3 signals a day

| Win rate % | Target R | Signals a day | Passes a year (5th to 95th) | Fails a year (5th to 95th) | Days per pass | Days per fail | Trades a year taken of signals | Trades per pass | Longest losing streak | Deepest drop in R | R per trade |
|---|---|---|---|---|---|---|---|---|---|---|---|
| 55 | 1.2 | 3 | 9.5 (6.0 to 13.0) | 1.1 (0.0 to 3.0) | 32.9 | 25.2 | 453.9 of 1095.8 | 47.8 | 7.1 (p95 10.0, 88% of years at 6 or more) | 10.9 (p95 17.0, 99% of years at 6R or more) | 0.21 |
| 55 | 1.5 | 3 | 16.4 (12.0 to 21.0) | 0.8 (0.0 to 2.0) | 20.5 | 16.2 | 453.2 of 1094.7 | 27.6 | 7.2 (p95 10.0, 89% of years at 6 or more) | 9.3 (p95 14.0, 98% of years at 6R or more) | 0.37 |
| 55 | 2.0 | 3 | 28.6 (23.0 to 34.0) | 0.7 (0.0 to 2.0) | 12.1 | 10.4 | 454.5 of 1096.3 | 15.9 | 7.2 (p95 10.0, 89% of years at 6 or more) | 8.0 (p95 12.0, 95% of years at 6R or more) | 0.65 |
| 60 | 1.2 | 3 | 14.2 (11.0 to 18.0) | 0.5 (0.0 to 2.0) | 23.9 | 16.7 | 467.3 of 1094.5 | 32.9 | 6.3 (p95 9.0, 70% of years at 6 or more) | 8.3 (p95 12.2, 91% of years at 6R or more) | 0.32 |
| 60 | 1.5 | 3 | 22.3 (18.0 to 27.0) | 0.4 (0.0 to 2.0) | 15.6 | 13.1 | 467.3 of 1095.3 | 20.9 | 6.3 (p95 9.0, 69% of years at 6 or more) | 7.4 (p95 11.0, 84% of years at 6R or more) | 0.50 |
| 60 | 2.0 | 3 | 35.9 (30.0 to 42.0) | 0.3 (0.0 to 1.0) | 9.9 | 9.3 | 466.8 of 1095.4 | 13.0 | 6.3 (p95 9.0, 67% of years at 6 or more) | 6.7 (p95 10.0, 77% of years at 6R or more) | 0.80 |
| 65 | 1.2 | 3 | 19.4 (15.0 to 23.0) | 0.2 (0.0 to 1.0) | 18.0 | 13.2 | 480.5 of 1094.8 | 24.7 | 5.5 (p95 8.0, 43% of years at 6 or more) | 6.6 (p95 9.8, 63% of years at 6R or more) | 0.43 |
| 65 | 1.5 | 3 | 28.5 (24.0 to 34.0) | 0.1 (0.0 to 1.0) | 12.4 | 10.4 | 481.0 of 1095.9 | 16.9 | 5.5 (p95 8.0, 45% of years at 6 or more) | 6.2 (p95 9.0, 59% of years at 6R or more) | 0.63 |
| 65 | 2.0 | 3 | 43.6 (37.0 to 50.0) | 0.2 (0.0 to 1.0) | 8.2 | 8.0 | 480.4 of 1094.3 | 11.0 | 5.6 (p95 8.0, 45% of years at 6 or more) | 5.8 (p95 8.0, 53% of years at 6R or more) | 0.95 |
| 70 | 1.2 | 3 | 25.1 (21.0 to 29.0) | 0.1 (0.0 to 1.0) | 14.1 | 11.4 | 495.1 of 1095.8 | 19.7 | 4.8 (p95 7.0, 22% of years at 6 or more) | 5.5 (p95 8.0, 33% of years at 6R or more) | 0.54 |
| 70 | 1.5 | 3 | 35.1 (30.0 to 40.0) | 0.1 (0.0 to 1.0) | 10.1 | 8.8 | 494.2 of 1094.0 | 14.1 | 4.9 (p95 7.0, 23% of years at 6 or more) | 5.2 (p95 7.5, 30% of years at 6R or more) | 0.75 |
| 70 | 2.0 | 3 | 52.1 (46.0 to 58.0) | 0.1 (0.0 to 1.0) | 6.9 | 7.4 | 495.0 of 1094.9 | 9.5 | 4.8 (p95 7.0, 21% of years at 6 or more) | 5.0 (p95 7.0, 26% of years at 6R or more) | 1.10 |

## 60 percent at 1.5R, by signals a day

| Win rate % | Target R | Signals a day | Passes a year (5th to 95th) | Fails a year (5th to 95th) | Days per pass | Days per fail | Trades a year taken of signals | Trades per pass | Longest losing streak | Deepest drop in R | R per trade |
|---|---|---|---|---|---|---|---|---|---|---|---|
| 60 | 1.5 | 1 | 12.0 (9.0 to 15.0) | 0.2 (0.0 to 1.0) | 27.7 | 19.8 | 256.4 of 365.3 | 21.3 | 5.7 (p95 8.0, 47% of years at 6 or more) | 6.6 (p95 10.0, 63% of years at 6R or more) | 0.50 |
| 60 | 1.5 | 2 | 18.6 (14.0 to 23.0) | 0.3 (0.0 to 1.0) | 18.6 | 14.2 | 389.7 of 729.5 | 21.0 | 6.1 (p95 9.0, 62% of years at 6 or more) | 7.1 (p95 10.5, 78% of years at 6R or more) | 0.50 |
| 60 | 1.5 | 3 | 22.3 (18.0 to 27.0) | 0.4 (0.0 to 2.0) | 15.6 | 13.1 | 467.3 of 1095.3 | 20.9 | 6.3 (p95 9.0, 69% of years at 6 or more) | 7.4 (p95 11.0, 84% of years at 6R or more) | 0.50 |
| 60 | 1.5 | 4 | 24.7 (20.0 to 30.0) | 0.4 (0.0 to 2.0) | 14.2 | 12.1 | 515.8 of 1460.6 | 20.9 | 6.4 (p95 9.0, 72% of years at 6 or more) | 7.6 (p95 11.0, 87% of years at 6R or more) | 0.50 |

## What it means

200 passes in four years is 50 a year. At 60 percent and 1.5R with about 3 signals a day the simulation takes 467.3 trades a year of 1095.3 signals (one trade at a time and the day stop skip the rest), passes 22.3 accounts a year and fails 0.4, at 20.9 taken trades per pass, so 50 passes a year need about 1046 taken trades a year, about 2.9 a day taken against the 1.3 a day that 3 signals leave, and at 1, 2 and 4 signals a day the same rate gives 12.0, 18.6 and 24.7 passes a year.

55 percent at 1.5R with 3 signals a day gives 16.4 passes and 0.8 fails a year on 453.2 taken trades, 0.37R a trade, a longest losing streak of 7.2 in a typical year and a deepest drop of 9.3R, against 22.3 passes and 0.4 fails at 60 percent.

1.2R with 3 signals a day gives 9.5 passes and 1.1 fails a year at 55 percent, 14.2 and 0.5 at 60 percent, 19.4 and 0.2 at 65 percent, 25.1 and 0.1 at 70 percent, so at 1.2R a trade earns 0.32R at 60 percent against 0.50R at 1.5R and needs 32.9 trades per pass against 20.9.

The percentiles are over the synthetic years. Days per pass and per fail are the mean over every closed account of the cell. An account still open at the year's end counts neither as a pass nor as a fail.
