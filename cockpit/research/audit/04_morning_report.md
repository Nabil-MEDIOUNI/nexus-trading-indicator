# The morning report (D183, Phase 12, 2026-10-25)

Branch `level-audit`, nothing committed. Times in Berlin. R only.

## The short version

1. **You were right.** The system did not know when a level was touched. It had ten separate causes, the one you found the
   largest: a reference level taken before the window was replaced by the gap's extreme under the reference's name. 69 percent of
   the 46,736 backtest trades broke your level rules; the forward test 131 of 232; the book 3 of 7 (`01_bug_report.md`).
2. **Every cause is fixed, one at a time, each with a test that failed before and passes after**, through one level ledger
   (`engine/level-ledger.js`) that the detector, the backtest, the forward test, Live and the replay page all read. The symptom
   counts went to zero for every bug. 403 unit, 436 server and 263 browser tests pass; an independent calculator written from your
   rules alone agrees with the system on 1,558 levels over 60 days to the minute; the 24 hour replay of the detector is clean;
   Live against the backtest on 45 days: 734 of 735 the same, the one difference traced to an eleventh cause (the ladder's
   horizon) and fixed too.
3. **On clean levels the old research does not hold.** Rescored unchanged on the fixed engine, 1 of the 347 setups meets the
   criteria on the four years; of the 85 families, none passes the robustness test and the final exam; all their trades in the
   six exam months together: 2,002 at 54.4 percent.
4. **The new search found no family that passes the exam** in any reading of your rules: strict (direction and retracement entry
   built in) 0 rules; retracement entry only 13 rules, 8 families, 0 pass; direction only 54 rules, 18 families, 0 pass; open 392
   rules, 68 families, 0 pass; the fifth pass with your trap turn 394 rules, 68 families, 0 pass. Rules that fit the four years at 60 percent win 36 to
   52 percent on the six months after. Your criteria say no setup below 60 percent to reach a number, and no luck: so nothing
   goes live. The old setups are archived as built on broken levels; the detector runs an empty list until a family passes.
5. **Your trap turn observation** was tested first on its own (every pair, both kinds): the fact moves nothing on the raw takes
   (about 40 percent with it and without it); then as a condition in the search (the fifth pass): 3 of the 392 rules that beat random use it, none of their families passes the exam. The data does not hold the observation, with or without conditions around it.

The rest of this report is the evidence, section by section, as the prompt asked.

## 1. What was fixed, cause by cause

Every fix in `00_progress.md` (the fix log) with its test in `tests/level-audit.test.js` and the symptom count from
`research/audit/symptoms.js` (BTC and ETH, 60 days from 15 February 2026) before and after.

| # | Cause | Where | Test | Symptoms before, after |
|---|---|---|---|---|
| B1 | A reference level taken before the window replaced by the gap's extreme under the reference's name | `session-edge.js` `label` | rules 1 and 5, the window pair | 945, 0 |
| B3 | Zones, S/R channels and Liquidity Swings standing until a close through, not the first touch | `session-edge2.js` `zonesOf`, `zonesAt`, `srAt`, `liqAt`; `features.js`; `level-ledger.js` | rule 4 | 177,227, 0 |
| B2 | Distances and `htfLevel` read dead levels | `features.js` `level()`; `session-edge2.js` | rule 5, read later | 1,466, 0 |
| B6 | The previous day columns read the day before yesterday | `features.js:216` | the previous day is yesterday | 2,880, 0 |
| B9 | Orders after midnight UTC read the day before yesterday | `session-edge.js` `pdAt` | after midnight UTC | (not counted by symptoms.js) |
| B10 | The opposite side a target after it was touched | `session-edge2.js` ladder, `session-edge.js` | the ladder's opposite side | (not counted) |
| B7 | Equal highs and lows taken at their candle's open, before the wick | `session-edge.js` `equals`, `features.js` | rules 1 and 2 | 442, 0 |
| B5 | An exact touch did not take a level | `features.js`, `session-edge.js`, `session-edge2.js`, `killzone-setups.js` | rule 1 | 500 (mostly B6), 0 |
| S | The stop past a used 15m swing | `session-edge2.js` `stopsAt` | the stop past a swing | 42 trades in the audit |
| B8 | London's box an hour early on the March clock change Sunday | `killzone-setups.js` `sessionBoxes` | the clocks | 2, 0 |
| B11 | The ladder's horizon: 15m swings and equal levels as far back as the caller's candles reached (Live 70 days, the backtest 300) | `session-edge2.js` ladder (`SWING_LOOK`, `EQ_LOOK`) | one look-back | 1 of 735 trades in 45 days, 0 after |

One ledger: every "was this level touched" question in the engine goes through `engine/level-ledger.js` (`touch`, `multi`,
`channelTouch`); `research/audit/lib/ledger.js` re-exports it, so the audit and the engine cannot drift.

## 2. The proof (Phase 10), check by check

| Check | Result |
|---|---|
| 10.1 The independent check | `check/second_calc.py` (a fresh agent, from the rules alone): 30 Phase 6 days, 778 levels, 0 disagreements; 30 new days, 780 levels, 0 disagreements (`check_days/`, `check_days_phase10/`, a sheet and a 1440 px replay screenshot per day) |
| 10.2 Every indicator on every timeframe | The parity suite against TradingView captures is unchanged and green (`tests/nexus-overlay.test.js`, `chart-swings`, `sr-channels`, `liquidity-swings`, `rsi-divergence`, `order-blocks`, `fvg`): structure, CHoCH and BOS, FVG, order blocks, EMA, S/R, Liquidity Swings, equal highs and lows on 5m to daily; the levels' touch and sweep by the ledger tests above and the 60 check days |
| 10.3 No looking into the future | "no look ahead: the level states read at t are the same from the candles cut at t" (every hour of a day: zones, channels, equal levels, the ladder); the cut tests of the suite (`session-edge2`, `features`, `concepts-map`) green |
| 10.4 Live equals the backtest | 45 days (9 September to 24 October 2026) on the fixed engine: 735 backtest trades, 734 the same live, 0 missed, 0 only live, 10 unfilled limits, 1 at another price (ADA N16, the ladder's horizon, fixed as B11); after the fix (the old setups rebuilt on the fixed ladder, 20,986 trades): 734 backtest trades, 734 the same live, 0 at another price, 0 missed, 0 only live, 2 still open past the data, 10 unfilled limits (`research/d183/live-vs-backtest-45-2.json`) |
| 10.5 The clock change weeks | "the clocks" test: every session box of March, October and November of 2022 to 2026 holds exactly the 5m candles whose New York wall time is inside the session; the Europe only weeks right because the sessions are New York times |
| 10.6 Stress | `stress-forming.js` 24 hours (867 runs, 15 coins): 657 rows, 0 gone, 0 moved, 11 tight stops (as D182); `live-vs-backtest.js` above; `day-check.js` 24 and 25 October: 0 missed, 0 moved, 11 extra that Live took on the old engine (8 flagged by the audit, 2 the XRP trades of D182, 1 a zone stop with no living zone); unit 403 pass 2 skipped, server 437 OK (one HTTP timeout once, 3 of 3 OK alone), browser 263 passed in 8 files one at a time before the switch; after the switch 259 passed and 4 skipped (the Help family page and the retire test skip when the checkout holds no setup, as their siblings did), 0 failed, two load flakes that passed alone and on the rerun; lint and format clean |
| 10.7 The audit gives zero invalid trades | The symptom counts above are 0 for every bug on the fixed engine; the full per trade audit (`levels_audit.js`) was built for the old engine's base and is the record of what was wrong, it is not rerun on a base that no longer holds the columns it corrects |

## 3. The old setups on the fixed system

| | Old engine | Fixed engine, four years to 25 April 2026 | Fixed engine, the old window to 17 October |
|---|---|---|---|
| Setups meeting the criteria (A1 to A3) | 347 | 1 (N6, 151 trades at 65.6) | 18 |
| Mean win rate | 64.1 | 53.1 | 54.3 |
| Trades | 46,767 | 21,202 | 22,239 |
| Families passing the robustness test and the exam | | 0 of 85 | |
| The exam months, every family together | | 2,002 trades at 54.4 | |

The old window gives 18 passers against 1: the six months to October carried the old setups' best stretch, and the exam is
exactly those months, read fresh.

## 4. The new search

Written before any run: `00_rules.md` "The rebuild on clean levels" (the four years to 25 April 2026, the exam the six months
after, the judge A1 to A5, the trading rules built in, the robustness test, every rule tried counted, a shuffled control beside
each pass) and "The other readings" (the four readings of the built in rules, decided after the strict count and before any
variant ran).

| Pass | Built in | Rules tried | Pass the four years | Shuffled control | Beat random | Families | Hold without their 10 best days | Pass the exam | Both |
|---|---|---|---|---|---|---|---|---|---|
| strict | direction, mid entry | 46,222,882 | 0 | 0 of 50,616,505 | | | | | |
| midonly | mid entry | 185,484,511 | 13 | 0 of 214,595,294 | 13 | 8 | 0 | 2 (13 and 19 trades) | 0 |
| dironly | direction | 127,062,683 | 54 | 9 of 147,395,238 | 54 | 18 | 0 | 1 (10 trades) | 0 |
| open | neither | 444,972,168 | 392 | 60 of 478,292,281 | 391 | 68 | 1 | 1 | 0 |
| fifth | neither, plus the trap turn (v6 rows, the ladder's one look-back) | 445,394,611 | 394 | 60 of 478,868,724 | 392 | 68 | 1 | 2 | 0 |

The level's age (rule 6): the pairs against two days ago were searched (16 new pairs); no family of any age passes the exam, so
the data gives no answer in favour of older levels, and none against yesterday's: the question stays open until a family passes
at all. The trap turn on its own: `07_trap/trap.md`.

## 5. The account study

No family passed, so there is nothing to run the account rules on. The D179 study stands as the last on the old data and is
marked so.

## 6. What went live (the switch, 2026-10-25 afternoon)

The 347 setups, their trades and the families' table are in `research/autopsy/archive/d183-broken-levels/` with a README
(moved, not deleted; `tools/d183-archive.py`). The detector's setups file holds no setup. The server reads an empty list as
"every setup left" (a server change with its test): the old forward trades left Live, Forward and Statistics into the server's
archive (D164), where every review stays. Live shows no system trade until a family passes the judge and the exam; the setting up
rows of the old list expire by themselves within two hours. The Backtest page still shows the old list's imported rows in your own
store: they were not deleted, by your rule; `tools/refresh-backtest.py --use` on a passing candidate replaces them, or say the word
and they go. To undo the switch: move the archive's eight files back into `04_setups/`.

**A fresh agent reviewed the pick** (`05_pick_review.md`): the pick is right under the written rules; the thresholds in the code
match them, the exam is cut at the right date, hand recounts agree. Its flags, which I pass on as they are: the robustness test
(60 percent without the 10 best days) cannot be met by a family at A1's minimum of 120 trades, so the two tests are inconsistent
and should be rewritten before any next search (not decisive here: the exam alone rejects every family); the exam months have now
been read six times and are used up as a hold out, a fresh one must accumulate; criterion 3's window was moved back six months to
make the exam, logged before the run, and you should know it. Its option, for you only: a shadow list in the scout for the forward
test (no Live trade, no alert) so a fresh hold out builds up.

## 7. Screenshots

`research/audit/shots/`: the replay page on the Phase 3 trade and two flagged trades at 1440, 1024 and 390; Live and a trade
page before the switch (`app-live-*.png`, `app-trade-*.png`, the ATOM trade of this morning) and Live after the switch
(`after-switch/app-live-*.png`: no trade, the forward test at zero) at the three widths; the 30 check days in `check_days/`.

## 8. What changed, file by file

- Engine: `level-ledger.js` (new), `session-edge.js`, `session-edge2.js` (also the two days ago pairs and the trap turn feature),
  `features.js`, `killzone-setups.js`, `autopsy-rules.js` (F2).
- Tools: `detect-live.js` (ZONES_V 2, the pairs from the engine), `d183-rebuild.py`, `d183-found.py`, `d183-oldexam.py`,
  `d183-archive.py` (new).
- Research: `autopsy/00_rules.md` (Levels, the rebuild, the readings, the trap turn), `02_base/base_l.js`, `03_judge/grow.py`
  (`--entries`, `--direction`, rules tried), `rank.py`, `04_setups/words.js`, `found_l.js`, `07_trap/` (new), `audit/` (new,
  everything of the audit), `archive/d183-broken-levels/` (at the switch).
- Server: `server.py` (`archived`: a setups file with no setup means every setup left, so the old forward record leaves Live, Forward and Statistics at the switch; `active_setup_keys` forgets a missing file).
- Web: `playbook-view.js` (the Backtest home says why no setup runs), `research/autopsy/04_setups/setups.md` (the same, for the Research page).
- Tests: `tests/level-audit.test.js` (13 tests) and two fixtures; `tests/test_lab_findings.py` (the empty list); `e2e/page.spec.js` and `e2e/desk.spec.js` (the empty state and the skips); `session-edge.test.js`, `features.test.js`,
  `session-edge2.test.js` adjusted for D183.
- Docs: `docs/cockpit.md` (D183, the plan), `CHANGELOG.md`.
- Nothing committed. The CI fix of the night before is committed and pushed on `best-trade`.
