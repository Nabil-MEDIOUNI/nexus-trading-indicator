# The events table against the independent level calculator (item s3.5, 2026-10-26)

`02_common/events_check.py` draws 30 coin days in each of the three sets, runs `research/audit/check/second_calc.py`
`levels()` on each and compares its levels with the `level` and `touch` events of `events.js` for the same coin and day.
Run on 2026-10-26 at 23:00 Berlin (18:00 New York) in the foreground, 2 to 8 seconds a set, commit `72924f8`, the history
`kraken-history.sqlite` opened read only (3,175,030,784 bytes, last changed 2026-10-26 21:58 UTC by the keeper of the trader's
server, which only appends new minutes, so the old days the sets hold are the same ones `events.js` read). The full record,
every coin day with both sides of every level, is `concepts/audit/events_check-<set>.json` under `%LOCALAPPDATA%/nexus-cockpit/research/`.
The test `tests/test_concepts_events_check.py` passed 8 of 8.

## How the coin days are drawn

The random generator is seeded with `20261026|<set>`. A draw picks a coin uniformly among the coins the set has events for
(15 learning, 12 validation, 9 exam) and a day uniformly between 9 days after the set's start and 10 days before its end, so
every reading span (a week at most) lies inside the set. A day is the New York trading day of the calculator (Asia from
20:00 New York the evening before). It is kept when at least 720 of its 1,440 minutes hold a 1m candle, otherwise it is
drawn again. A pair drawn twice is skipped.

| Set | Draws | Kept | Coins (days) | Fewest minutes of a kept day |
|---|---|---|---|---|
| learning | 59 | 30 | ADA 6, XRP 5, ETH 4, SOL 4, BTC 3, DOGE 3, LTC 2, ATOM 1, DOT 1, LINK 1 | 749 |
| validation | 50 | 30 | DOGE 5, BTC 4, LINK 4, LTC 4, XRP 4, ATOM 3, DOT 3, ETH 2, ALGO 1 | 736 |
| exam | 107 | 30 | BTC 13, ETH 10, XRP 6, LTC 1 | 842 |

The exam drew 77 thin days: before 2020 most coins other than BTC, ETH and XRP trade less than half the minutes on Kraken.

## What is compared

The kinds both define, 24 levels a coin day:

| Calculator | Events | Levels a day |
|---|---|---|
| `asia`, `london`, `nyam`, `nypm` high and low | `Asia`, `London`, `NYAM`, `NYPM` high and low (`levelKind` `kz`, `ownerDay` the day) | 8 |
| `utcday` | `PDH`, `PDL` born at UTC midnight of the day | 2 |
| `h4`, the six 4H candles of the UTC day | `P4HH`, `P4HL` whose candle starts in the UTC day | 12 |
| `week`, the previous Monday week | `PWH`, `PWL` of that week | 2 |

Left out: the Lunch box high and low, which only the events table holds, and `pday` (the previous trading day from its Asia
start to its New York PM end), which only the calculator holds. Neither holds a level of two days ago.

A pair matches when the name and the birth minute are the same, the price is the same to the last digit, and the first touch
minute is the same. The calculator searches the first touch for ten days, the events table reads a level only through its
reading span (`events.md`, what SPEC left open 2) and writes no touch after it. So the check computes the span on its own
from the New York wall clock: a box of Asia, London or New York AM to the close of After PM (20:00 New York), New York PM to
the next Asia's close (midnight New York), a daily level for one period (a UTC day, 4 hours, a week) and then to the close of
the window that holds the period's end. The calculator's touch is the expected touch when it falls before that end, else the
expected answer is no touch.

## The result

| Set | Calculator levels | Events levels | Matched | Only in the calculator | Only in the events | Calculator in events | Events in calculator |
|---|---|---|---|---|---|---|---|
| learning | 720 | 720 | 720 | 0 | 0 | 100.0% | 100.0% |
| validation | 720 | 720 | 720 | 0 | 0 | 100.0% | 100.0% |
| exam | 720 | 720 | 720 | 0 | 0 | 100.0% | 100.0% |
| all | 2,160 | 2,160 | 2,160 | 0 | 0 | 100.0% | 100.0% |

The lower share is 1.00, the bar is 0.95: passed. Every price, every birth and every first touch minute agrees.

What the matched pairs hold, so the agreement is not an empty one:

| Set | Touched inside the span (minute compared) | Touched after the span (no touch row) | Not touched in ten days | Span end equal to the events' `expire` |
|---|---|---|---|---|
| learning | 406 | 244 | 70 | 720 of 720 |
| validation | 409 | 234 | 77 | 720 of 720 |
| exam | 390 | 248 | 82 | 720 of 720 |

1,205 first touch minutes were compared one for one and all agree. The span end computed here from the wall clock equals the
`expire` the events table carries on all 2,160 levels.

## Every difference and its cause

There is none inside the definition. The one class of difference a compare without the reading span would report is the
726 levels (244, 234, 248) the calculator finds touched after the span ends: the events table holds no touch row for them
by design and counts them under `touchedAfterExpiry`. Every one of the 726 is of that class (the count of raw touch
differences equals the count of touches after the span in every set).

## What this does not cover

The Lunch box is built by the same code path as the four boxes compared here, but this calculator does not check it. The touch outcomes (the 5m and 15m deciding
closes, `rel`) and the `never` rows are not part of the calculator. Program section 0.2 also asks for 10 of these coin days
through the chart reader (`03_reader/shoot.js`), which is a separate step and not run here.
