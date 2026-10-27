# The events table (item s2.1, 2026-10-26, rebuilt by item s2.2b on 2026-10-27)

## The leak closed on 2026-10-27 (item s2.5): a window's open price known at its open

The cut test of 2026-10-27 (`cut.md`) found one event value read from a later minute. A window's `openPrice` was the open of
the first traded minute at or after the window's open, while its `open` event is known at the open (`knownAt`). On a thin coin
that minute can come an hour later (learning JTO, 2025-11-09 01:00 UTC, the first trade at 01:49 UTC). Now a window's open price
is **the last close at or before its open**: the close of the last 1m candle that opened before the window, known when the
window opens. It is `null` only when no minute closed before the open. A window with no candle keeps that open price too. The
window's high, low and close price are unchanged. No stage 2 builder reads `openPrice` (only `01_audit/definitions_pick.js`
names it), so the touches and the reading rows do not move with it.

The test `a window's open price is the last close at or before its open, known at the open when the first minutes hold no trade`
in `tests/concepts-events.test.js` removes the first 20 minutes of London on the hand made day and fails on the old rule (the
open of 07:20 instead of the close of 06:59). The file now holds 11 tests, all pass.

Rebuilt on 2026-10-27 from 04:12 to 04:17 Berlin (22:12 to 22:17 New York on 26 October) in the queue jobs `leak-events-1`
(learning) and `leak-events-2` (validation and exam), both exit code 0, after the v36a build was moved to
`%LOCALAPPDATA%/nexus-cockpit/research/concepts/v36a-build/`. Against it, learning 337,547 of 5,819,844 events, validation
135,915 of 2,323,984 and exam 68,617 of 1,001,113 differ, every one a window's open or close event with a new open price and
nothing else changed. The traced case now reads 0.78673, the close before 01:00 UTC. The cut test on the new build finds 0
differences (`cut.md`).

## The rebuild of 2026-10-27 (item s2.2b): the definitions made to match the Cockpit chart

`events.js` now follows `rules.md` and `SPEC.md`, the sections of 2026-10-27 03:15 Berlin (2026-10-26 21:15 New York).
Rebuilt on 2026-10-27 from 03:38 to 03:41 Berlin (21:38 to 21:41 New York) in the queue jobs `fix-events-1` (learning) and
`fix-events-2` (validation and exam), both with exit code 0, the history read only. The build of 2026-10-26 (v35) was moved,
never deleted, to `%LOCALAPPDATA%/nexus-cockpit/research/concepts/v35-build/`, and `concepts/events-counts.json` was written
again by `events_counts.py` (the v35 copy beside the old folders). The sections after this one describe the v35 build where
they are not restated here. Two things changed:

1. **The previous 4H, Daily and Weekly levels die at the end of their own candle (rule 1).** A level of a period lives from
   its birth to its birth plus 4 hours, a day or a week (`lv.expire`), no longer to the close of the last window that
   overlaps it. Item 2 of "What SPEC left open" below now reads so: on New York daylight time two of the six 4H levels a day
   lived 1 to 1.5 hours longer, on standard time five of six 1 to 3 hours, and the previous day's and week's levels one hour
   into the next UTC day on standard time. A touch after the end counts under `touchedAfterExpiry` and makes no row.
2. **The ledger reads the minutes with the bad prints cut (rule 9).** The first touch of a level is found on the 1m candles
   cut by `clean.js` at 10 percent and on the 5m candles rebuilt from them (`clean.rebar`). The windows, the boxes, the
   levels' prices, the structure and the FVGs read the history as it is. Cut minutes inside the sets: 107 on the learning,
   83 on the validation, 55 on the exam (`badPrints` in each summary).

The test `tests/concepts-events.test.js` holds 10 tests (2 of them fail on the v35 file), passed on 2026-10-27 03:54 Berlin.

| Set | Touches before | after | Never rows before | after | Touched after the end before | after | Events after |
|---|---|---|---|---|---|---|---|
| learning | 275,640 | 268,653 | 1,228,856 | 1,236,469 | 193,199 | 200,055 | 5,819,844 |
| validation | 105,555 | 102,691 | 473,749 | 476,976 | 71,290 | 74,030 | 2,323,984 |
| exam | 52,440 | 50,965 | 244,183 | 246,034 | 37,258 | 38,666 | 1,001,113 |

The touches lost are the previous 4H levels touched after their own 4 hours (learning P4HH 59,016 to 55,604, P4HL 58,250 to
54,845), a few previous day's and week's levels (PDH 9,154 to 9,079, PDL 9,090 to 9,052, PWH 1,256 to 1,251, PWL 1,318 to
1,309) and 43 box levels whose first touch was a bad print (137,556 to 137,513, the level now taken later or never inside
its span). On the learning set the touches are now 113,171 before (113,193), 86,842 within (88,280), 57,994 after (63,515)
and 10,646 none (10,652). The share of first 5m closes beyond the level stays 67.9 percent (68.6 validation, 71.1 exam).
The pre-check subset holds 49,659 touches (49,690 before) at 67.4 percent beyond, the same as before.

## The build of 2026-10-26 (v35)

`02_common/events.js` builds section 1 of `SPEC.md` for one set and one coin. Built on 2026-10-26 between 21:55 and 22:01
Berlin (16:55 and 17:01 New York) through the queue, four jobs `events-1` to `events-4` (their `.cmd`, `.out`, `.err` and
`.done` under `%LOCALAPPDATA%/nexus-cockpit/research/concepts/jobs/`), all four with exit code 0. Commit `72924f8`, the
history `kraken-history.sqlite` of 3,174,924,288 bytes last changed 2026-10-26 21:02 UTC, read in read only mode, no seed
(the build is deterministic). The counts below come from `02_common/events_counts.py`, which reads the 45 `.json` summaries
and writes `concepts/events-counts.json`. The test `tests/concepts-events.test.js` passed 8 of 8 on 2026-10-26 22:20 Berlin
(17:20 New York).

## The definition in short

- Every event carries `t` (the minute it happened) and `knownAt` (the minute it became known). Nothing in an event reads a
  candle after `knownAt`. The file is sorted by `knownAt`, every event with `from <= knownAt < to` of its set is kept.
- `window`: the ten windows of every Nexus trading day on the New York wall clock with the real US calendar
  (`engine/market.js` `nyOffsetHours`). An `open` event at the open, a `close` event at the close with the high, the low,
  the open and close prices and the count of 1m candles. The day is the UTC date of the New York midnight the Asia window
  runs into. On the autumn change Sunday the Gap holds three hours, on the spring one the Gap and London two hours each.
- `level`: the five killzone boxes' highs and lows from `engine/killzone-setups.js` `sessionBoxes`, born at the box's end
  (`levelKind` `kz`), and the previous UTC day's (`dayLevels`), the previous 4H candle's and the previous week's high and low,
  born at the candle's close (`levelKind` `daily`). Its `id` is `name|born`.
- `touch`: the first 1m touch of a level through `engine/level-ledger.js` `touch` (a wick reaching the price, an exact touch
  is a touch), the window `w` it fell in, `rel` against the level's killzone W0 (`before`, `within`, `after`, `none`), the
  first 5m and 15m closes at or after the touch minute with `beyond5` and `beyond15` (1 when the close is beyond the level in
  the touch's direction, 0 back inside). A `before` touch also carries `kzClose5` and `kzClose15`, the killzone's first
  deciding closes after its open, where the program says the trade starts.
- `never`: a level that stood untouched through a window that reads it, known at the window's close.
- `bos` and `choch`: `engine/market.js` `internalStructureSeries` with pivots of 1 (`internal`) and pivots of 10 (`swing`)
  on 5m, 15m, 1h, 4h and 1d, known at the candle's close.
- `fvg`: `engine/fvg.js` `fvgs`, the trader's definition, `born` at the third candle's close and `ended` at the first close
  through it, on the same five timeframes.

The candles: the 1m candles from 8 days before the set to 2 days after it, the higher timeframes through
`tools/find-setups.js` `T.load` with a longer warm up (5m and 15m 20 days, 1H 40, 4H 120, Daily 400, Weekly 1,500).

## The counts per set

| Set | Coins built | Events | Touches | Never | Windows | Levels | 1m candles | Runtime |
|---|---|---|---|---|---|---|---|---|
| learning (2022-04-25 to 2026-04-25) | 15 of 15 | 5,819,218 | 275,640 | 1,228,856 | 195,700 | 474,812 | 17,444,141 | 200 s in all, 3.6 to 23.1 s a coin |
| validation (2020-07-01 to 2022-04-25) | 12 of 15 (BNB, JUP, JTO have no candles yet) | 2,323,621 | 105,555 | 473,749 | 74,771 | 181,446 | 7,101,452 | 83 s |
| exam (2019-01-01 to 2020-07-01) | 9 of 15 (SOL, BNB, DOT, JUP, CRV, JTO have no candles yet) | 1,000,737 | 52,440 | 244,183 | 38,043 | 91,494 | 2,298,463 | 29 s |

The coins without candles are the ones the knowledge page lists as starting later (DOT 2020-08-18, CRV 2020-09-17, SOL
2021-06-17, JTO 2023-12-20, JUP 2024-01-31, BNB 2025-04-22). Their files exist with 0 events. The exam coins DOGE (from
2019-12-19), ALGO (2020-01-22) and LINK (2019-09-25) hold part of the exam only.

BTC on the learning set as the reference: 14,610 windows (1,461 days times 10, 10 of them with no candle, the exchange's
outages), 35,466 levels (1,461 of each Asia, NYAM, PDH and PDL side, 1,460 London, 1,459 NYPM, 1,458 Lunch, 8,764 of each
4H side, 209 of each weekly side), 20,223 touches, 92,388 never rows, 52,048 BOS, 57,054 CHoCH, 52,733 FVGs born and 51,923
ended, 391,055 events in 22.7 s of which 17.1 s load the candles. The `.jsonl` holds 391,055 lines, sorted by `knownAt`,
every `t` at or before its `knownAt`, the first `knownAt` 2022-04-25 00:00 UTC and the last 2026-04-24 23:30 UTC. The three
folders hold 922 MB, 367 MB and 162 MB under `%LOCALAPPDATA%`, nothing in OneDrive.

Levels touched after their reading span ended (so no touch row, counted under `touchedAfterExpiry`): 193,199 on the
learning set, 71,290 on the validation, 37,258 on the exam.

## The touches per window, learning set, 15 coins

| Window | Touches | Before | Within | After | None | Beyond on the 5m close | Beyond on the 15m close | Never rows |
|---|---|---|---|---|---|---|---|---|
| 1 Asia | 30,796 | 0.0 | 99.2 | 0.8 | 0.0 | 69.3 | 61.6 | 101,984 |
| 2 Gap | 22,998 | 85.0 | 0.0 | 15.0 | 0.0 | 70.4 | 63.0 | 110,139 |
| 3 London | 26,920 | 0.0 | 84.9 | 15.1 | 0.0 | 70.4 | 63.5 | 122,321 |
| 4 AfterLondon | 53,938 | 68.3 | 0.0 | 31.7 | 0.0 | 67.9 | 59.6 | 125,998 |
| 5 NYAM | 12,897 | 0.0 | 75.7 | 24.3 | 0.0 | 63.4 | 55.5 | 95,823 |
| 6 BeforeLunch | 22,187 | 81.3 | 0.0 | 18.7 | 0.0 | 65.7 | 58.1 | 120,521 |
| 7 Lunch | 13,443 | 0.0 | 85.1 | 14.9 | 0.0 | 65.3 | 56.8 | 122,106 |
| 8 BeforePM | 17,199 | 77.4 | 0.0 | 22.6 | 0.0 | 67.5 | 60.0 | 143,863 |
| 9 NYPM | 25,708 | 0.0 | 53.1 | 46.9 | 0.0 | 67.2 | 61.0 | 131,725 |
| 10 AfterPM | 49,554 | 51.4 | 0.0 | 27.1 | 21.5 | 67.7 | 59.4 | 154,376 |
| all | 275,640 | 41.1 | 32.0 | 23.0 | 3.9 | 67.9 | 60.2 | 1,228,856 |

Shares in percent of the window's touches. Every touch has its 5m and 15m close inside the window, because every window
opens and closes on a half hour, so the `neither` outcome of program 5.3 never happens on the 5m or the 15m close.

## The touches per level kind and name, learning set

| Level | Touches | Before | Within | After | None | Beyond on the 5m close | Beyond on the 15m close |
|---|---|---|---|---|---|---|---|
| kz (the five boxes) | 137,556 | 59.4 | 21.1 | 19.4 | 0.0 | 68.0 | 60.3 |
| daily (previous day, 4H, week) | 138,084 | 22.8 | 42.9 | 26.6 | 7.7 | 67.7 | 60.0 |
| Asia high | 14,058 | 43.1 | 23.1 | 33.8 | 0.0 | 69.7 | 62.7 |
| Asia low | 14,227 | 41.1 | 22.9 | 36.1 | 0.0 | 67.5 | 60.5 |
| London high | 14,596 | 73.4 | 10.6 | 16.0 | 0.0 | 68.0 | 60.4 |
| London low | 15,231 | 71.7 | 12.8 | 15.5 | 0.0 | 66.8 | 58.0 |
| NYAM high | 13,042 | 55.9 | 14.1 | 29.9 | 0.0 | 68.5 | 59.7 |
| NYAM low | 13,288 | 53.5 | 15.9 | 30.6 | 0.0 | 66.0 | 59.0 |
| Lunch high | 14,202 | 47.9 | 37.2 | 14.9 | 0.0 | 69.7 | 62.9 |
| Lunch low | 13,765 | 47.3 | 37.7 | 15.0 | 0.0 | 66.6 | 59.1 |
| NYPM high | 13,019 | 83.0 | 17.0 | 0.0 | 0.0 | 68.7 | 61.6 |
| NYPM low | 12,128 | 80.0 | 20.0 | 0.0 | 0.0 | 68.4 | 59.4 |
| PDH | 9,154 | 7.4 | 37.9 | 54.8 | 0.0 | 67.1 | 60.6 |
| PDL | 9,090 | 5.3 | 36.2 | 58.5 | 0.0 | 64.6 | 57.1 |
| P4HH | 59,016 | 26.3 | 44.0 | 20.0 | 9.7 | 68.6 | 61.1 |
| P4HL | 58,250 | 25.2 | 44.7 | 21.6 | 8.5 | 67.6 | 59.4 |
| PWH | 1,256 | 3.5 | 17.2 | 79.3 | 0.0 | 64.4 | 58.0 |
| PWL | 1,318 | 4.4 | 17.6 | 78.0 | 0.0 | 62.4 | 57.4 |

The validation and the exam read the same way: all touches 105,555 (before 42.0, within 30.9, after 23.1, none 3.9,
beyond 68.6 on the 5m and 61.9 on the 15m) and 52,440 (41.5, 30.4, 23.9, 4.3, beyond 71.1 and 64.3). The full tables per
window and per name of the three sets are in `concepts/events-counts.json`.

## Against the pre-check of the program's section 2

The pre-check counted first touches of the killzone chain and the previous Daily level inside the killzones on the learning
years: 49,605 touches, the first 5m close beyond the level 70 percent of the time. The same subset here (touches that fell
inside one of the five killzones, of a box level or of PDH and PDL) holds 49,690 touches, 85 more (0.17 percent), the first
5m close beyond the level 67.4 percent of the time (33,473 of 49,690). Within the level's own killzone 35,830 touches at
68.4 percent beyond, after it 13,860 at 64.7. The validation gives 18,020 at 68.2 percent and the exam 8,919 at 70.4.

The touch count matches to a fifth of a percent, so the levels, the touches and the windows are the same. The beyond share
sits 2.6 points under the quoted 70. The pre-check's script is not in the repository (the program quotes it and says it is
never rebuilt), so the reason cannot be checked. The likely one is the deciding close: here it is the close of the 5m candle
that holds the touch minute (the first 5m close at or after the touch, as SPEC says), and a pre-check that read the next
5m close after the touch candle would see more closes beyond. Stage 4 reads the shares from this table and never from the
quote.

What the shares say: price takes the next level and closes beyond it about two times in three in every window, every level
kind and every set (63 to 74 percent on the 5m, 55 to 69 on the 15m). The box levels are taken mostly before their killzone
opens (59.4 percent before, 21.1 within), the London box more than the rest (73.4 and 71.7 percent before New York AM). The
4H levels are the largest kind (117,266 of the 275,640 touches).

## The runtime

A coin on the learning set takes 3.6 to 23.1 s, 17 of BTC's 22.7 s loading the candles. The whole learning set took 200 s
of compute, the three sets 312 s, in four queue jobs that ran 5 minutes and 44 seconds from 21:55 to 22:01 Berlin (16:55 to
17:01 New York). A rebuild of one coin runs in the foreground under two minutes.

## What SPEC left open and how it was read

1. **The level's killzone W0 of a daily level.** SPEC defines `before`, `within` and `after` against "the level's
   killzone". A box has one: the first killzone that reads it (London for Asia, New York AM for London, Lunch for New York
   AM, New York PM for Lunch, the next day's Asia for New York PM). A daily level has none of its own, so its W0 is the first
   killzone that reads it after its birth. A level whose reading span holds no killzone (a 4H level born at 20:00 UTC in
   summer, read through After PM only) gets `rel` `none`: 10,652 touches on the learning set, 3.9 percent, all in After PM.
2. **How long a daily level is read.** "Nothing older than yesterday" and "the previous 4H candle" are read as a reading
   span of one period: the previous day's high and low are read for one UTC day, the previous 4H candle's for the next 4
   hours, the previous week's for one week. A touch after the span is counted under `touchedAfterExpiry` and makes no row.
   A box is read through the last window of the program's table (After PM, or the next day's Asia for New York PM).
3. **The spring clock change.** On the Sunday the New York clock skips 02:00 to 02:59, so London opens when the clock reads
   03:00 and the Gap and London hold two hours each. On the autumn Sunday the Gap holds three hours. Every window keeps its
   wall clock open and close, as the Cockpit's session boxes do.
4. **A box with no candle.** A window with no 1m candle (an outage) has no high, low or close price (`null`) and makes no
   level. Its open price is still the last close before its open (item s2.5).
   BTC has 10 such windows in four years, the thin coins more (JTO 274 on the learning set, DOGE 479 on the exam).
5. **The touch of a level before its set.** A level born before `from` whose first touch falls inside the set makes a touch
   row (its `level` id names a level event the previous days hold, not this file). The test checks that every touch of a
   level born inside the set has its level event.
6. **The deciding close of a `before` touch.** The program says the trade of a `before` touch starts at the killzone's first
   deciding close after the open. The touch row carries both: `close5` and `close15` at the touch, `kzClose5` and `kzClose15`
   at the killzone's open, so stage 2.3 can play either without a rebuild.
7. **The 5m and 15m candles.** They come from `T.load`, the same minutes aggregated on UTC boundaries, and the week from
   Monday 00:00 UTC. The test rebuilds them from the hand made minutes with `aggregate()` in the same file.

## Not touched

The trader's server on 8000, the detector, `04_setups/`, `cockpit/web/`, `cockpit/server/` and `cockpit/engine/` were not
touched. No commit, no checkout. The history was opened read only (`new DatabaseSync(path, { readOnly: true })`).
