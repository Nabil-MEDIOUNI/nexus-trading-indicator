# The account simulation

The eight families' backtest trades (`04_setups/found.json`, the last four years to today) played through evaluation accounts: first come first served, one trade at a time on the account, 1R a trade (1 percent), the day stopped after 1R lost from midnight Berlin, an account closed at +10 percent or at the static floor 6 percent under its start, the next one started on the next trade. The script: `06_picks/accounts.py`.

**80 accounts in the four years: 76 passed, 3 failed, 1 still open.** 1827 trades taken, 57.1 percent won. A pass took 18 days on average, a fail 10.

| Year | Passed | Failed |
|---|---|---|
| 2022 | 2 | 0 |
| 2023 | 22 | 0 |
| 2024 | 21 | 0 |
| 2025 | 19 | 1 |
| 2026 | 12 | 2 |

What this says and what it does not: the trades are the backtest's, recounted on the fixed engine, so the simulation is as honest as the backtest and no more. The families have not yet held 60 percent on months the search never read, so the forward test decides. One trade at a time on the account leaves most of the 11,306 trades untaken: the account sees 1827 of them.

## The exam months

The same simulation on the exam months (2026-04-25 to 2026-10-25, the families' trades on the exam base, from `lessons.md`): 5 accounts, 3 passed, 1 failed, 1 open, 260 trades taken at 44.2 percent, a pass in 49 days. The exam is the number to read: the four years were searched, the exam was not.
