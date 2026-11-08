# Idea 1, phase 8: the categories that hold

Written 2026-11-08 for the trader. Every number is on the Cockpit's strict player (play_strict), all 15 coins, 2019 to
2026. Accounts in real order: 1 percent risk, the day stops after a 1 percent loss, +10 percent passes, -6 percent fails,
the next account starts with the next trade. "Every period" means 2019 to 2021, 2022 to Nov 2025 and the last year (Nov 2025
to Nov 2026) each read apart. 2019 to 2021 never shaped any of these stories.

## The book (B5)

| | Trades a year | Win rate | R a trade | Accounts at 1 percent | At 0.5 percent | Longest run of losers |
|---|---|---|---|---|---|---|
| **B5, 2019 to 2026** | **106** | **55.9** | **+0.245** | **21 passed, 1 failed** | **10 passed, 0 failed** | **7** |
| 2019 to 2021 | 69 | 53.4 | +0.180 | 4 passed, 1 failed | 2 passed, 0 failed | 6 |
| 2022 to Nov 2025 | 125 | 57.1 | +0.278 | 13 passed, 0 failed | 6 passed, 0 failed | 7 |
| The last year | 146 | 55.5 | +0.228 | 3 passed, 0 failed | 1 passed, 0 failed | 5 |

One trade per coin and day, the first to fill. About 5 percent of trades close within 5 minutes.

## The categories

| Category | The story | Entry, stop, target | Trades a year | Win rate | R a trade |
|---|---|---|---|---|---|
| K1, the fake move continuation | London first moves the other way, then pushes back through the untaken Asia level. Skipped when 4 or more coins took the same side by the touch | A market at the first 5m or 15m close beyond, or the first 5m or 15m break with the push. The stop 1 15m ATR past the far side. 1.2R | 25 to 41 per entry | 55 to 63 | +0.20 to +0.36 |
| K2, the pullback reversal | London pulled back before the touch, the daily swing runs the trade's way | A market at the 5m change of character's close. The stop 0.25 15m ATR past the sweep. 1.2R | 41 | 52.5 | +0.147 |
| K3, the 15m reversal off straight days | The 15m change of character against the sweep within 60 minutes, on a day London did not go straight to the level | A market at its close. The stop at half the sweep. 2R | 9 | 53.6 | +0.591 |

Every category is above 0R in every period.

## What the work found

- **Straight days are noise.** On about 75 percent of events London goes straight to the Asia level. There every trade type
  (continuation, the break, the 5m and 15m reversal) sits near 0R in every period, and none of 571 fact values separates the
  winners. The edge lives on the days London first moves the other way or pulls back.
- **The day can be read, the trade often cannot collect it.** A shallow sweep, a quick close back inside, the previous day's
  level not taken, stopping volume, or a shallow dip inside a 4H internal leg mark reversal days every year, but the move on
  those days (half an Asia range) is barely larger than a stop the second sweep does not reach.
- **The second sweep is the main loss of the 5m reversal**: 57.5 percent of its losers reach the target after the stop. A stop
  past what winners suffer lifts the win rate to 57 to 72 percent and takes the R with it.
- **Screening millions of fact combinations found luck.** Nine rounds (up to 8.4 million tries) did no better than the same
  facts shuffled across days. Two of them had bugs that made them look better (a lookahead, slop with tiny stops); both were
  found and fixed with tests.
- **The trader's fib** belongs on the 1H and 4H internal leg (the swing on 5m and 15m). On the 5m leg alone its 0.5 entry
  loses every year. On the 4H internal leg the sweep's place reads the day: a shallow dip in a 4H leg the trade's way reverses
  on half the days, a sweep that breaks the leg on a quarter.

## What is still open

- **The trader's own straight day winners.** 18 of the trader's 27 locked trades are straight days. No fact in the data
  separates them from the straight day losers, so the book finds only 1 of the 23 locked winners.
- **More trades a year.** 106 a year is the book's honest size on this event. More would need another event or session.

The detail of every round is in `ledger.md`, the rules written before each run in `rules.md`, the map in `map.md`.
