# Item s0.3: were the validation years and the exam years ever read?

Written 2026-10-26, 19:05 Berlin (13:05 New York). The two sets under test: the validation years 2020-07-01 to 2022-04-24 and the final exam years 2019-01-01 to 2020-06-30 (program section 4.5, `rules.md`).

**The verdict in one line: both sets were read, and rules were judged on them, by three earlier programs.** The eight families that run today were searched on the learning years only, and no rule of theirs was chosen on those years, but their feature vocabulary was shaped in one of the programs that read them. The item does not pass as the bar is written. The detail, every number with its source, follows.

## 1. How the audit was done

1. Every script under `cockpit/research` and `cockpit/tools` in the tree (85 files) was grepped for date constants (`Date.UTC`, every `20xx-xx-xx`, `AUTOPSY_START`, `AUTOPSY_END`, `Y0`, `Y4`, `PERIOD`, `from`, `to`). Every script deleted from those folders in any commit (113 files) was read in its last version from git and grepped the same way.
2. Every research base under `%LOCALAPPDATA%/nexus-cockpit/research` was read through its small `.json` metadata (`01_audit/base_dates.py`, never a `.f32` or a `.jsonl`), plus the first line of the session edge row files.
3. The research run ledger (`cockpit/research/findings/ledger.json`, 36 registered runs, read from git at `1554c6b`), the git history of `cockpit/research` (47 commits on all branches), the commit messages, the old `docs/cockpit.md` (deleted at the reset of 2026-09-28, read from git at `163d39e^`) and the second round's own files (`session-edge2/v1/i1`, `v2/i2`, `v2/i3`, read from git at `e7c8596`) were searched for 2019, 2020 and 2021.
4. The deciding count was recomputed by a second script, `01_audit/holdout_reads.py`, from the hold out tables alone.

## 2. The scripts in the tree, with the first and last date their judged results cover

Every script that judges or builds judged data. Scripts with no date of their own inherit the base they read (the base table in section 3 gives the dates). Tools that only serve the Cockpit (`help-shots.js`, `tv-parity.js`, `self-check.py`, `day-check.js`) read no research years and are left out.

| Script | First date | Last date | What it reads | Touches 2019 to 2022-04-24 |
|---|---|---|---|---|
| `autopsy/02_base/base_l.js` | 2022-04-25 (default `Y0`, or `AUTOPSY_START`) | 2026-04-25 (default `Y4`, or `AUTOPSY_END`) | the session edge rows of `session-edge2/v2` (built from 2017-01-01), skips every row before `FROM` and from `Y4` on (line 66) | no, a table cut at 2022 |
| `autopsy/02_base/base_c.js` | 2022-04-25 | 2026-04-25 | the master dataset `edge/v2` (built from 2017-01-01), rows from `rowAt(tab, Y0)` to `rowAt(tab, Y4)` (line 39) | no, a table cut at 2022 |
| `autopsy/03_judge/grow.py` | the base's `from` | the base's `to` | base L or C | no |
| `autopsy/03_judge/exam.py` | 2022-04-25 (train) | 2026-10-25 (exam 2026-04-25 to 2026-10-25) | the exam base | no |
| `autopsy/03_judge/scenarios.py`, `rank.py`, `lessons.py`, `loss_autopsy.js` | 2022-04-25 or 2022-10-17 | 2026-10-25 | the bases, `EPOCH` 2017-01-01 is only the minute origin | no |
| `autopsy/04_setups/found_l.js` | the base's `Y0` | the base's `Y4` | base L and the 1m candles | no |
| `autopsy/05_improve/*.py` | 2022-04-25 | 2026-10-25 | `found.json`, `family-backtest.json` | no |
| `autopsy/06_picks/takes.py`, `best_trade.py` | 2022-10-21 (`Y0` = 1666310400000) | 2026-10-21 | base L of `autopsy-v3` | no |
| `autopsy/06_picks/accounts.py`, `picks.py` | the found file's first trade | its last | `found.json` | no |
| `autopsy/08_deep/level_takes.js`, `retrace.js`, `map_sessions.js`, `search.py`, `round.py`, `map_report.py` | 2022-04-25 | 2026-04-25 | `edge/v2` and the session rows, takes outside `Y0` to `Y4` skipped, the hold out is every fourth week inside | no |
| `edge/00_master_dataset/build.js` | 2017-01-01 | the build day | the Kraken history, read only | builds over them, judges nothing |
| `edge/lib/edge-lib.js` | 2016-12-01 (5m candles loaded for warm up) | today | the master dataset. `walkForward` tests the years 2020 to 2026 (lines 110 to 113) | **yes, when a judge calls `walkForward`** (section 4, the edge program) |
| `session-edge2/label.js` | 2017-01-01 | 2026-10-17 | the Kraken history, writes `session-edge2/v2` rows | builds over them, judges nothing |
| `session-edge2/search.js` | 2022-10-17 | 2025-10-17 | the rows of the training years only, `windowOf` labels 2019 to 2022 as `early` and 2017 to 2018 as `early1` for the hold out script | no |
| `session-edge2/rejudge.js` (D140) | 2017-01-01 | 2026-10-17 | re-reads iteration 1's 8 setups on the training years, 2017 to 2018, 2019 to 2022 and the check year | **yes, 8 setups re-read on 2019 to 2022** |
| `session-edge2/setups.js` | 2017-01-01 | 2026-10-17 | the hold out tables, writes the description | reports them |
| `lib/harness.js` | 2022-07-01 (`PERIOD.from`) | 2026-07-01 | the killzone lab studies of 2026-10-03 to 2026-10-16 | no |
| `tools/backtest.js`, `tools/build-map.js` | 2022-07-01 | 2026-07-01 | the killzone lab (strategies A, B, C), the hold out from 2026-07-01 | no |
| `tools/refresh-backtest.py`, `families.py`, `detect-live.js`, `find-setups.js`, `live-vs-backtest.js`, `stress-forming.js` | the base's `Y0` | today | the system's own cycle | no |
| `audit/replay_data.js`, `replay_day.js`, `check/second_calc.py` | the audited day minus warm up | the audited day | single days of 2024 to 2026 (the level audit of 2026-10-25) | no |

## 3. The bases under `%LOCALAPPDATA%/nexus-cockpit/research`

From the `from` and `to` fields of each base's `baseL-BTC.json`, `baseC-BTC.json`, `baseR`, `baseT`, `mapS` or `BTC-5m.json`. Kind: learning (searched freely), exam (read once by a judge), table (built over all years, only read from a cut by its consumers).

| Base | First date | Last date | Kind | Touches 2019 to 2022-04-24 |
|---|---|---|---|---|
| `autopsy` | 2022-10-17 | 2026-10-17 | learning (the first autopsy, D164) | no |
| `autopsy-v3` | 2022-10-21 | 2026-10-21 | learning (the third search, the picks study) | no |
| `autopsy-d183`, `autopsy-d183-v6` | 2022-04-25 | 2026-04-25 | learning (the eight families' base, the clean levels) | no |
| `autopsy-d183-oldwindow` | 2022-10-17 | 2026-10-17 | learning (the old window rerun) | no |
| `autopsy-d183-exam`, `-exam-v6` | 2022-10-25 (`examFrom` 2026-04-25) | 2026-10-25 | exam (the six months 2026-04-25 to 2026-10-25) | no |
| `autopsy-d183-examfull`, `-examfull-v6`, `autopsy-final` | 2022-10-25 | 2026-10-25 | the four years to today (the refresh) | no |
| `autopsy-s1`, `autopsy-s1-full` | 2022-04-25 and 2022-10-25 | 2026-04-25 and 2026-10-25 | learning (the scenario search) | no |
| `autopsy-s1-exam` | 2026-04-25 | 2026-10-25 | exam (the scenario exam) | no |
| `deep` (`baseR`, `baseT`, `mapS`) | 2022-04-25 | 2026-04-25 | learning, with every fourth week held out inside | no |
| `second`, `third`, `fourth`, `d183`, `rebuild-d183`, `trader-setups`, `picks` | the bases above | | search outputs, logs, setups, found lists on the bases above | no |
| `level-audit`, `level-audit-x` | 2022-04-25 | 2026-10-25 | the level ledger audit (jsonl, not read here), the four years of the families and the forward days | no |
| `edge/v1` | 2017-01-01 | 2026-10-21 | table (the master dataset, D142), consumers: the edge program's tracks A to G, which read it whole | **read whole by the edge program (section 4)** |
| `edge/v2` | 2017-01-01 | 2026-10-25 | table (the master dataset rebuilt), consumers: `base_c.js` from `Y0` 2022-04-25, `08_deep` from 2022-04-25, `loss_autopsy.js` on the base's trades, the refresh from the base's `Y0` | no, every consumer cuts at 2022-04-25 or later |
| `session-edge/v1` | 2022-10-17 | 2026-10-17 | the first round's rows (D137 to D138), the check year withheld | no |
| `session-edge2/v1`, `v2` | 2017-01-01 (first row 2017-01-01 and 2019-01-01) | 2026-10-17 | table (the second round's rows), consumers: `search.js` from 2022-10-17, `holdout.js` on 2017 to 2018 and 2019-01-01 to 2022-10-17, `base_l.js` from `Y0` | **read by `holdout.js` and `rejudge.js` (section 4)** |
| `session-edge2/v4`, `v5`, `v6` | 2017-01-01 | 2026-10-17 | table (rows rebuilt for the autopsy, D164 to D183), consumers cut at `Y0` | no |
| `session-edge2/v7-gap` | 2022-04-25 (first row 2022-03-01, the warm up) | 2026-10-25 | the gap pairs, built for the clean system | no |
| `concepts/` | | | this program's folders, empty but for `futures` and `jobs` | no |

The 36 registered runs of the research ledger agree: 31 run on 2022-07-01 to 2026-07-01 or 2022-10-17 to 2026-10-17 (the killzone lab, the first round, the searches), 1 on 2026-07-01 to 2026-09-03 (`killzone-lab-holdout-h1d`), 3 are the second round's hold outs on 2019-01-01 to 2022-10-17 (`session-edge2-holdout`, `-i2`, `-i3`, the last two also on 2017-01-01 to 2018-12-31), and 1 is `edge-judge` with no period field (its judge reads the whole master dataset).

## 4. The exceptions: what read the two sets, on which engine, and what descends from it

### 4.1 The session edge program, second round (D139 to D141, 2026-10-17, Kraken candles, `engine/session-edge2.js`)

- `holdout.js` judged every candidate of each iteration once on 2019-01-01 to 2022-10-17, a span that contains the whole validation set and the whole exam set. Counted from the three `holdout.csv` tables (`01_audit/holdout_reads.py`): iteration 1, 294 candidates, 8 accepted, 41,722 trades read. Iteration 2, 51 candidates, 0 accepted, 5,894 trades read. Iteration 3, 852 candidates, 9 accepted, 118,506 trades read. **In all 1,197 candidates, 17 accepted, 166,122 trades read on those years, in three reads** (the script's own comment calls the third read weaker "so they guard less than they did"). Iterations 2 and 3 also read 2017-01-01 to 2018-12-31. `rejudge.js` (D140) re-read the 8 setups of iteration 1 on the same years after the engine fix, a fourth read of 8 rules.
- A read shaped the next search: iteration 3's rule (`search.js` lines 15 to 17) was written "after iteration 2's hold outs rejected all 51 of its candidates", with a lower bar and the new features. So the feature list of iteration 3 was chosen knowing the hold out had refused iteration 2.
- The nine setups accepted in iteration 3 (`v2/i3/setups.md`) do not run today: the research records were deleted from the repo in `1554c6b` (2026-10-25) and no file under `04_setups/` names them.
- What does descend: the eight families' learning base (`base_l.js`) is built from the second round's rows (`session-edge2/v2`, `ROWS2`, line 16), and its 36 `f2_` condition columns (`F2`, line 21: zone, zoneHTF, zoneFvg, premium, trendWith, volTake, shallow, quick, choch, weekend, takesPD and the rest) are the second round's features, which `grow.py` offers as "second round: ..." conditions (line 249). The condition values the families use were read on the learning years only, but the vocabulary they choose from was built and twice extended in a program that had read 2019 to 2022. Two of the eight families share window, reference and kind with second round setups: family 3 "NY midday: NY AM high or low reversal" with setup 2 "NY midday: NY AM high reversal", and family 4 "London: Asia high or low break" with setup 5 "London: Asia low break". The families come from the exhaustive 39 pairs times two kinds of `grow.py`, so the overlap is by enumeration, not by copying a rule, and the two families' conditions are different.

### 4.2 The edge program (D142 to D144, 2026-10-17 to 2026-10-18, Kraken candles, the master dataset `edge/v1`, `engine/features.js`)

- Seven tracks A to G ran on the master dataset "2017 to 2026, 15 coins" (track A's own report line). The judge (`edge/03_judge/judge.js`, rule J3) tested every result on "the test years 2020 to 2026", through `edge-lib.walkForward` (years 2020 to 2026 as folds). 122 results judged, 4 accepted (`edge-judge` in the ledger, `ranked_edges.md`: B7c Judas swing over the London high and three more). So 122 rules were judged on the validation years and on 2020 of the exam years, and the whole dataset from 2017 was read by the tracks' statistics.
- Nothing of it runs today: `edge/02_agents`, `03_judge` and `04_setups` were deleted in `1554c6b`, and the eight families do not use the Judas setups. The master dataset itself (`edge/v2`, rebuilt) is the table the families' base C and the deep research read from 2022-04-25, and the program's `rules.md` points the indicator levels at it. A table built over the years is not a read, and its consumers cut at 2022-04-25.

### 4.3 The pre reset program (2026-09-26 to 2026-09-27, the old engine `legacy/engine-2026-09-25-a`, Binance USDT candles, not Kraken)

- `research/experiments.js` with the plans `research/plans/make-batch-01.js` to `make-batch-16.js` (all deleted at the reset of 2026-09-28, `163d39e`). Its windows (`make-batch-16.js` lines 38 to 44): development 2022-08-15 to 2026-09-19, an "old years" hold out 2018-09-01 to 2019-12-31 on 8 coins "read in batches 03 to 15", a hold out 2020-09-01 to 2022-08-01 "partly used" (read for each finalist that passed the other two), a new coins hold out on ten coins the system never trades. The old `docs/cockpit.md` (git `163d39e^`, lines 843 to 1033) records the reads: batch 05 "2018 to 2019 +0.027R", the NY AM candidate's "2020 to 2022 window flipped from a flat +0.013R to a real" loss, result tables with a "2018 to 2019" and a "2020 to 2022" column. The direction study (`direction-study.js`) measured every CHoCH and BOS on "three periods (2018 to 2019, ...)" on a `binance-2018-19` candle set.
- So the exam years 2019-01-01 to 2019-12-31 and the validation years 2020-09-01 to 2022-04-24 were read, on another exchange's candles and an engine that no longer exists. The killzone study of 2026-09-25 (`killzone-matrix.js`, 165,306 moments, 730 days) and the group backtest (`tools/group-backtest.js`, the last four years from its run day) read from 2024-09-25 and about 2022-09-25 on, so they did not touch the sets.
- Nothing descends by rule: the strategies, the frozen candidates (`b04`, `b08`, `b12`) and the engine went out at the reset (`docs/system.md`, "Foundation reset", 2026-09-28), and the eight families' pipeline (`base_l.js`, `grow.py`, `families.py`) was written from 2026-10-18 on. The ideas shared with that program (a killzone's level swept then reclaimed, the previous session's extremes) are the trader's own concepts from the Miro board, not rules learned on those years.

## 5. The verdict per set

| Set | Dates | Read by a judge | By whom | Clean for the program as written |
|---|---|---|---|---|
| Validation | 2020-07-01 to 2022-04-24 | yes | the second round's hold out, 1,197 candidates in three reads, 2026-10-17 (Kraken, the current engine's rows). The edge judge's walk forward, 122 results, 2026-10-18. The pre reset program's 2020-09-01 to 2022-08-01 hold out for its finalists, 2026-09-27 (Binance, the old engine) | no |
| Final exam | 2019-01-01 to 2020-06-30 | yes | the same second round hold out (the whole set lies inside 2019-01-01 to 2022-10-17). The edge judge's walk forward for its year 2020. The pre reset program's old years 2018-09-01 to 2019-12-31, read in batches 03 to 15 (Binance, the old engine) | no |

What stays true: no learning search of the eight families or of their candidates ever read either set. The bases of `grow.py`, the deep research and the scenario research all begin on 2022-04-25 or 2022-10-17, every consumer of the master tables cuts there, and the 36 registered runs confirm it. The sets were read by hold out judges of programs that are retired, 1,197 plus 122 rules judged once each on the current engine's data, and by a Binance program on an engine that is gone.

## 6. What needs the trader

The bar of item s0.3 is "nothing judged a rule on those years". It is missed. `docs/system.md` (decision d of 2026-10-26) proposed keeping the sets with the read written beside them. That decision was taken on the belief of one read of 2019 to 2022 by the second round. The count is three reads of 1,197 candidates plus the edge judge's 122 and the Binance program, so the trader should decide with these numbers whether the sets stay (the reads judged rules that are retired, and no rule running today was chosen on them) or whether the exam moves to the new weeks only (stage 12), which no one has read. Either way the feature vocabulary of `session-edge2.js` carries a mark from those years and the report of every family should say so.
