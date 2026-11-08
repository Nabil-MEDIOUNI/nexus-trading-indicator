# Idea 1, phase 2: what the self improving search found

Written 2026-11-08 09:52 for the trader. Every number comes from a command named in `findings.md` and `rules.md`.
R is on the Cockpit's strict player. An account is played in real order: 1 percent risk, the day stops after a 1
percent loss, +10 percent passes, -6 percent fails, and the next account starts with the next trade.

## The answer

The idea has a setup on each side. Both win above their break even in every year from 2019 to 2026, and both beat a
random entry taken after the same moment.

| Setup | Trades a year | Win rate | Break even | R a trade | Accounts 2019 to 2026 |
|---|---|---|---|---|---|
| G1, the reversal | 73 | 41.5 | 33.3 | +0.173 | 15 passed, 8 failed |
| C1, the continuation | 90 | 43.8 | 33.3 | +0.175 | 20 passed, 6 failed |
| **G1 and C1 together** | **162** | **42.8** | **33.3** | **+0.174** | **34 passed, 11 failed** |

Together that is about 4 accounts passed a year, one pass every 21 trades on average. The trades are on the Backtest page
(1,297, labelled by period).

## The two setups, in chart words

**G1, the reversal.** London touches an Asia level that nobody touched since the box closed. If the 15m change of
character against the sweep closes within 60 minutes of the touch, enter at that 15m close. Stop at half the distance
from the entry to the sweep's high or low. Target 2R.

**C1, the continuation.** London first moves the other way (a fake move), then pushes through the Asia level. Enter at
the first 5m close beyond the level, the push's way. Stop beyond the other side of the level, at 125 percent of the
distance from the entry to the lowest low (for a long) or highest high (for a short) since the touch. Target 2R.

## Year by year

| Year | G1 win rate (trades) | C1 win rate (trades) |
|---|---|---|
| 2019 | 36.8 (19) | 56.5 (23) |
| 2020 | 44.4 (63) | 48.6 (72) |
| 2021 | 38.4 (73) | 42.1 (133) |
| 2022 | 46.9 (98) | 40.5 (74) |
| 2023 | 47.1 (87) | 36.6 (101) |
| 2024 | 35.3 (68) | 41.7 (103) |
| 2025 | 36.7 (90) | 51.9 (108) |
| 2026 | 41.1 (73) | 42.7 (89) |

The break even of both is 33.3 percent.

## What your losers taught (your method)

| What went wrong | What was tried | What it did |
|---|---|---|
| The stop was in the way (the target traded after the stop) | wider stops, the stop beyond the next level, a buffer | each saves some losers and loses more winners. The stop stays at half the sweep |
| The trade went 1R and came back | the stop moved to the entry at +1R or +0.8R | lowers the R a trade (G1 +0.258 to +0.173 on the racer). Not used |
| Wrong from the start | skip a 15m RSI stretched 60 or more on the push's side | H1: 43.2 percent, +0.222R, but fewer trades: 11 passed and 4 failed |
| Entered too early or too late | the 5m line, the 15m line, the 5m line after the 15m, cancel a waiting order | waiting for price to come back to the line loses on every timeframe. Enter at the close |
| Unrealistic target | 1R, 1.1R, 1.2R, 1.3R, 1.5R, 2R, 2.5R, the nearest level | 1.2R wins more often (about 51 percent) but 2R passes more accounts |
| Wrong day | the other coins, the bias, volume, RSI, the time, BTC | the coin filters fit some years and failed others. Only the 15m within 60 minutes held everywhere |

## What did not hold, and the bugs found

- **Your first written trade** (the 5m line, the stop at the sweep extreme): 33.4 percent, still not shown.
- **The round 3 finalists** (a coin sweeping alone, 55 to 60 percent at 1.2R on 2022 to 2025) failed on 2019 to 2021:
  they fit their years.
- **Bug 1, the rounding:** prices were cut to 4 decimals, moving stops on cheap coins. Fixed with a test.
- **Bug 2, the racer:** my fast player took every stop at -1R. When price jumps past a stop, the real loss is bigger.
  It made tight stops look better. Fixed with a test, every round run again.

## What is still uncertain

- These years were also used to choose the setups. A clean test would be years nobody has looked at. Kraken's 1m
  history before 2017 is too thin (2013 to 2018 gave 21 trades). The forward record is the clean test when you start it.
- 162 trades a year over 15 coins is about 3 a week. Two setups can fire on the same coin on the same day.

## Files

`judge-g.md` (G1 to G4), `judge-h.md` (H1, H2), `judge-c.md` (C1, C2), `round-1.md` to `round-6.md`, `findings.md`
(phase 2), `rules.md` (every rule before its run, the register of tries).
