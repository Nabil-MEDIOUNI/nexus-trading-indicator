# The cut test (item s2.5, 2026-10-27)

`02_common/cut.js` builds section 4 of `SPEC.md`. For one set and one coin it draws 20 touches with a deciding 5m close (seed
20261026) and for each rebuilds the events (`events.js` build), the touch row (`touches.js` build) and the reading row
(`reading.js` build) from candles cut at the signal's close plus one minute: the 1m candles from the cut on removed, every
higher timeframe candle opening at or after the cut removed, the candle still forming rebuilt from the minutes before the
cut, the master table rows closing after the cut not read. Every value known by the cut is compared with the stored outputs.
Beside each cut rebuild a control rebuild of the same rows from the uncut candles tells a cut difference from a difference
of the rebuild itself. The test of the harness is `tests/concepts-cut.test.js`.

## The result on the final tables of 2026-10-27 05:25 Berlin

The final tables are the touch tables and readings rebuilt after the stop is never rounded (rules.md 2026-10-27 05:05): the
jobs `stopfix-b-touches-1` to `-3` and `stopfix-b-reading-1` and `-2`, all exit code 0, ended at 05:25 Berlin (00:25 New
York). On them the cut test counts 240,221,129 values compared on 140 touches (7 coins, 20 touches each, each on its own day),
**0 differ**. The bar is 0, so the item passes.

| Set | Coin | Touches | First touch | Last touch | Event values | Touch row values | Reading values | Differ |
|---|---|---|---|---|---|---|---|---|
| learning | BTC | 20 | 2022-10-12 | 2025-12-27 | 42,281,518 | 8,181 | 1,420 | 0 |
| learning | ETH | 20 | 2022-10-10 | 2025-12-28 | 45,008,344 | 8,040 | 1,420 | 0 |
| learning | SOL | 20 | 2022-10-11 | 2025-12-29 | 48,431,845 | 7,596 | 1,420 | 0 |
| learning | DOGE | 20 | 2022-10-09 | 2025-12-28 | 48,541,000 | 8,153 | 1,420 | 0 |
| learning | JTO | 20 | 2024-03-30 | 2026-02-15 | 22,654,759 | 8,513 | 1,420 | 0 |
| exam | BTC | 20 | 2019-03-06 | 2020-05-17 | 15,858,825 | 8,620 | 1,420 | 0 |
| exam | XRP | 20 | 2019-03-05 | 2020-05-19 | 17,377,618 | 8,177 | 1,420 | 0 |
| all | | 140 | | | 240,153,909 | 57,280 | 9,940 | 0 |

The control rebuild differs from the stored rows in 0 of 57,280 touch values and 0 of 9,940 reading values. No event is
missing from a cut rebuild and none is extra. The first and last touch of every coin and every count of values are the same
as in the run of 04:35 below: the stop change kept every row of the tables, and the touches are drawn from the rows with the
same seed.

Run through the queue on 2026-10-27 from 05:31 to 05:38 Berlin (00:31 to 00:38 New York), at most 4 jobs at once, one job per
coin with the commands of the run of 04:35: `final-cut-learning-BTC`, `-ETH`, `-SOL`, `-DOGE`, `-JTO`, `final-cut-exam-BTC`
and `final-cut-exam-XRP`, all exit code 0 (their records under `%LOCALAPPDATA%/nexus-cockpit/research/concepts/jobs/`). Commit
`72924f8` with the uncommitted work of the branch `concepts-research`, the history opened read only. The results are
`<set>/cut-<coin>.json` under `%LOCALAPPDATA%/nexus-cockpit/research/concepts/`, written over those of 04:35. The planted leak
was not run again: the harness `cut.js` is unchanged since 03:29 Berlin, so the probe of 04:35 below still shows it sees a cut.

## The result on the build of 2026-10-27 04:35 Berlin

240,221,129 values compared on 140 touches (7 coins, 20 touches each, each on its own day), **0 differ**. The bar is 0, so the
item passes.

| Set | Coin | Touches | First touch | Last touch | Event values | Touch row values | Reading values | Differ |
|---|---|---|---|---|---|---|---|---|
| learning | BTC | 20 | 2022-10-12 | 2025-12-27 | 42,281,518 | 8,181 | 1,420 | 0 |
| learning | ETH | 20 | 2022-10-10 | 2025-12-28 | 45,008,344 | 8,040 | 1,420 | 0 |
| learning | SOL | 20 | 2022-10-11 | 2025-12-29 | 48,431,845 | 7,596 | 1,420 | 0 |
| learning | DOGE | 20 | 2022-10-09 | 2025-12-28 | 48,541,000 | 8,153 | 1,420 | 0 |
| learning | JTO | 20 | 2024-03-30 | 2026-02-15 | 22,654,759 | 8,513 | 1,420 | 0 |
| exam | BTC | 20 | 2019-03-06 | 2020-05-17 | 15,858,825 | 8,620 | 1,420 | 0 |
| exam | XRP | 20 | 2019-03-05 | 2020-05-19 | 17,377,618 | 8,177 | 1,420 | 0 |
| all | | 140 | | | 240,153,909 | 57,280 | 9,940 | 0 |

The control rebuild differs from the stored rows in 0 of 57,280 touch values and 0 of 9,940 reading values. No event is
missing from a cut rebuild and none is extra. The harness still sees a cut: the planted leak (`--probe`, the candles cut 4
minutes before the signal's close while the values compared stay those known one minute after it) is counted on all 5 touches
of learning ETH (2,148 of 10,168,329 values differ) and all 5 of exam BTC (884 of 3,566,339).

Run through the queue on 2026-10-27 from 04:35 to 04:44 Berlin (22:35 to 22:44 New York on 26 October), one job per coin:
`leak-cut2-learning-BTC`, `-ETH`, `-SOL`, `-DOGE`, `-JTO`, `leak-cut2-exam-BTC`, `leak-cut2-exam-XRP` and the probe
`leak-cut2-probe`, all exit code 0 (their records under `%LOCALAPPDATA%/nexus-cockpit/research/concepts/jobs/`). Commit
`72924f8` with the uncommitted work of the branch `concepts-research`, the history opened read only. The results are
`<set>/cut-<coin>.json` and `<set>/cut-probe-<coin>.json` under `%LOCALAPPDATA%/nexus-cockpit/research/concepts/`. The touches
drawn are not those of the first runs below, because the rebuild of item s2.2b changed the touch tables they are drawn from.

## The two leaks closed

The run of 03:02 Berlin on the v35 build found 3 values that differ, two leaks of the builders. Both are closed, each with a
test that fails on the old code, and the three builders were rebuilt on the three sets.

1. **A window's open price read from a later minute (`events.js`).** Learning JTO, the window opening 2025-11-09 01:00 UTC
   (02:00 Berlin, 20:00 New York on 8 November): the `open` event, known at 01:00 UTC, carried `openPrice` 0.79114, the open of
   the first traded minute 49 minutes later. The open price is now the last close at or before the window's open, known at the
   open (`events.md`, the section of item s2.5). The same event now carries 0.78673. Learning 337,547, validation 135,915 and
   exam 68,617 window events (the open and the close event of a window) carry a new open price, every other event is
   unchanged. No stage 2 builder reads `openPrice`, and the touch tables of all 45 coin sets are byte for byte the same.
2. **The typical stop read from plays filled after the touch (`reading.js`).** Exam XRP, the touch of 2020-03-18 00:00 UTC
   (01:00 Berlin, 20:00 New York on 17 March): `rTyp` took two plays of the day before filled at 00:06 UTC. It now reads only
   the plays filled before the touch minute (`reading.md`, the section of item s2.5). The stored row now holds `rTyp` 0.9723
   and `sr15m_rev` 0, the values the cut rebuild gave (1.0543 and 2 before). `rTyp` moved on 3,453 of 268,653 learning rows,
   1,689 of 102,691 validation rows and 1,053 of 50,965 exam rows, and the zone states that read it on 261, 120 and 91 values.

The first rebuild of the reading (jobs `leak-reading-1` and `leak-reading-2`, 04:26 to 04:30 Berlin) gave every row a NaN
typical stop: the build reads the touch table through `slim` with the column list `TT_COLS`, which did not hold the fill
minute. Three cut jobs started on it were stopped before they ended (`leak-cut-learning-BTC`, `-ETH`, `-SOL`, their `.done`
says so). The fill minute is now in `TT_COLS`, the test `the touch table as the build slims it gives the same row as the full
table` fails without it, and the reading was rebuilt (`leak-reading-1-b`, `leak-reading-2-b`, 04:33 to 04:35 Berlin).

## The rebuild of 2026-10-27 (item s2.5)

The build of item s2.2b (v36a) was moved, never deleted, to `%LOCALAPPDATA%/nexus-cockpit/research/concepts/v36a-build/`
(the learning, validation and exam folders and the four count files). The random baseline files of the learning set and
`found_validation.json` and `validation_judge.json` of the validation set were copied back. The jobs, all exit code 0:
`leak-events-1` and `leak-events-2` (04:12 to 04:17 Berlin), `leak-touches-1` to `leak-touches-3` (04:17 to 04:28),
`leak-reading-1-b` and `leak-reading-2-b` (04:33 to 04:35), the same commands as `fix-events-1` and so on. The rows are the
same as before: 268,653 learning, 102,691 validation, 50,965 exam touches. `events-counts.json`, `touches-counts.json` and
`reading-counts.json` were written again (only their run times changed). The tests: `tests/concepts-events.test.js` 11,
`tests/concepts-reading.test.js` 8, `tests/concepts-touches.test.js` 13, all 32 pass.

## The first run's 619 other differences: a rule of the harness, fixed

The first run (`cut-test`, `cut-test-2`, `cut-test-exam`, 02:49 to 02:55 Berlin) counted 619 differences in the touch row on
31 touches beside the 3 values above. All 31 touches share one cause: the minute at the signal's close holds no trade, so the
market fill of N1 at the next open is at a later minute, after the cut. `touches.js` is right to fill there. The harness had
assumed the fill at the signal minute. `touchKnown` now reads the first traded minute from the full minutes and compares the
fill fields only when that minute is inside the cut. The test `a market fill after a minute without a trade is known only once
its traded minute is inside the cut` fails on the old rule.
