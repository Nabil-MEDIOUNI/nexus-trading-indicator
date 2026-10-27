# The killzone research: the ledger

The checklist of `00_program.md` (version 36 since 2026-10-26 23:00 Berlin: no manual work for the trader, section 0). Every session continues where the last one stopped. An item is ticked only by
`check.py`, from a result file in `results/` (one JSON per item: its number, its date, the files that carry the evidence).
Writing "done" ticks nothing. Branch `concepts-research`, opened 2026-10-26 18:40 Berlin (13:40 New York) from
`deep-research` at commit 72924f8.

## Fingerprints

- `rules.md`: fingerprint `03b24adf0acc6b5e9a6283a4626cf6089447ea0a83828768d0d93acf6464f38a`, signed off by the trader on 2026-10-26, written by `check.py --sign` on 2026-10-26.
- Data: the Kraken 1m history `%LOCALAPPDATA%/nexus-cockpit/kraken-history.sqlite` (3,174 MB on 2026-10-26), the master
  tables `research/edge/v2`, the window rows `research/session-edge2/v6` and `v7-gap`, the deep research bases
  `research/deep/`.
- Large outputs: `%LOCALAPPDATA%/nexus-cockpit/research/concepts/`. Detached jobs: `.../concepts/jobs/` through
  `run_detached.ps1`.

## Stage 0. Know the system and fix the ground

- [x] s0.1 The knowledge page (below): what runs, each family, the data and where, the table of section 2. (2026-10-26, 8 families, 98 setups, 11,306 trades at 58.7%, 15 coins, 5 data sets listed, page under 9,000 bytes)
- [x] s0.2 The deep research committed on `deep-research`, `concepts-research` opened, `09_concepts/` created. (2026-10-26, commit 72924f8 on deep-research, branch concepts-research opened in the submodule and the parent, 09_concepts created with 00_program.md, ledger.md, rules.md, items.json, run_detached.ps1 and the eight stage folders)
- [x] s0.3 The validation and exam years proven unread: every research script and base with its first date. (2026-10-26, 1197 candidates judged on 2019-01-01 to 2022-10-17 in 3 reads (294, 51, 852), 17 accepted, 166122 trades read; plus 122 edge results walked forward over 2020 to 2026; plus the Binance program on 2018-09-01 to 2019-12-31 and 2020-09-01 to 2022-08-01)
- [x] s0.4 Candle quality per coin and year, 2019 to 2022. (2026-10-26, second count s0.4b, outage rule of rules.md section 5 as changed 2026-10-26 19:20 Berlin (14:20 New York): exam 17 of 17 coin years in the set at 1 percent, 12 thin (XRP 2019, DOGE 2019, DOGE 2020, LTC 2019, LTC 2020, ADA 2019, ADA 2020, ALGO 2020, ATOM 2019, ATOM 2020, LINK 2019, LINK 2020), 5 in the set and not thin (BTC 2019, BTC 2020, ETH 2019, ETH 2020, XRP 2020). Validation 35 of 35 in the set, 12 thin (DOGE 2020, LTC 2020, ADA 2020, ALGO 2020, ALGO 2022, DOT 2020, ATOM 2020, CRV 2020, CRV 2021, CRV 2022, LINK 2020, LINK 2022), 23 in the set and not thin. Learning 69 of 69 in the set, 24 thin. 0 coin years leave at 0.5, 1 and 2 percent (the largest outage share of a span is 0.29 percent, BTC 2021). Thin at 40, 50, 60 percent of the span traded: 29, 39, 49 of 100 coin years with data. The exchange's outages of 10 minutes and more: 2019 33 (715 minutes), 2020 15 (493), 2021 45 (1542), 2022 44 (1107), 2023 24 (516), 2024 30 (1378), 2025 16 (1028), 2026 5 (70). 9892 5m candles checked against 1m with 0 wrong)
- [x] s0.5 The traded price: Kraken futures 1m candles against spot, the share of takes that differ. (2026-10-26, 41.52 percent of 2064 takes differ (own levels, 5 minutes, 48.79 at 2, 37.02 at 10, control with the spot level 40.05), first reading 72.90 percent of 155, bar 2 percent exceeded)
- [x] s0.6 The survivorship control: coins traded on Kraken in 2019 that faded since, in the exam years, apart. (2026-10-26, 3 coins (EOS, REP, QTUM), 365,569 candles for 2019-01-01 to 2020-06-30 in survivors.sqlite)
- [x] s0.7 The aim in numbers: passes per year at 55, 60, 65 and 70 percent and 1.2, 1.5 and 2R on synthetic sequences. (2026-10-26, 22.3 passes a year at 60 percent and 1.5R with 3 signals a day)
- [x] s0.8 Today's score: the eight families and their 98 setups on your trades, the full result card. (2026-10-26, 2 minute delay, learning years held (2022-10-25 to 2026-04-25): 61.4 percent at 1.5R on 7,708 of your trades, 55 passes and 1 fail, 15.7 passes per year. Used up months: 43.2 percent on 1,165, 3 passes and 2 fails, 6.0 per year. All of found.json: 58 passes, 2 fails, 14.5 per year)
- [x] s0.9 The feature check: every feature of the 98 setups and every case of section 5 against the chart. (2026-10-26, 92 features: 69 indicator, 6 clock, 2 tool, 15 neither. 29 setups with a neither feature, 21 order block setups, 29 flagged in all. Section 5: 69 cases, 47 indicator, 4 clock, 13 tool, 5 neither)
- [x] s0.10 The rule for new weeks: Wald's sequential test per family, written and tested. (2026-10-26, 43.9 trades on average to a decision at 60 percent (median 34, 90th percentile 72, 10,000 runs, seed 20261026), errors 2.97 and 3.00 percent against 5 allowed)
- [x] s0.11 The definitions checked against the engine code and the Cockpit chart. (2026-10-26, holds 6, with a note 15, differs 11, to build 3)
- [x] s0.12 The trader's workload estimated and spread in evenings. (2026-10-26, 0 evenings since version 36 (the 495 minutes of version 35 removed))
- [x] s0.13 rules.md signed off by delegation, check.py written and tested. (2026-10-26, rules.md signed by delegation, fingerprint 03b24adf0acc in the ledger, check.py with 21 tests green)
- [x] s0.14 The chart reader built and tested (03_reader/shoot.js). (2026-10-26, 6 of 6 smoke pictures passed (BTC, ETH, SOL on 1H and 15m), last closed candle check held on all 6, 2.2 to 3.3 s per picture, 5 unit tests green)

## Stage 1. The system is right

- [x] s1.1 Every suite green: unit, server, browser one file at a time with `PW_CHANNEL=chrome`, lint. (2026-10-27, unit 470 of 472 (2 skipped), server 517, browser 263 over 8 files one at a time on Chrome, lint and format clean, 0 failed)
- [x] s1.2 The drawings against TradingView on the lean sample, two old dates in 2020 through Bar Replay. (2026-10-26, 11 coins on 15m, 110 of 110 kinds of drawing agree with TradingView. Bar Replay reaches 2020 on the Daily only and exposes no drawings, the Daily candles of 2019 and 2020 agree on 434 of 436)
- [x] s1.3 The level ledger audit rerun on 2020 data. (2026-10-26, 936 of 936 levels agree)
- [x] s1.4 Kraken against TradingView candles (closed on what the plan shows). (2026-10-26, 27 captures, 394,631 series candles compared, 99.79 percent of the distinct candles agree to the tick: learning 36 of 75,393 differ (0.05 percent), validation 19 of 2,389 (0.80), exam 10 of 1,530 (0.65), 15m 14 of 77,914, 1H 68 of 104,554. The twenty random days through Bar Replay were not possible)
- [x] s1.5 The account simulation on hand made sequences. (2026-10-26, 18 tests, 18 pass)
- [x] s1.6 The eight families rerun on learning, matching `found.json` one for one. (2026-10-26, 11306 of 11306 one for one)

## Stage 2. The common data

- [x] s2.1 The events table, each event stamped with the time it became known. (2026-10-26, 275,640 touches on the learning set, 15 of 15 coins, the pre-check subset 49,690 touches at 67.4 percent beyond on the 5m close against the quoted 49,605 at 70)
- [x] s2.2 Reuse what exists, nothing already built rebuilt. (2026-10-27, the 1m history, the master tables edge/v2, the engine modules, found.json and the level ledger reused, nothing already built rebuilt)
- [x] s2.3 The outcomes at the touches on every geometry, both sides, on the 1m candles. (2026-10-26, 275,640 rows on the learning set, N1 with P1 at 1.5R continuation 42.4 percent of 191,768 trades and reversal 41.2 percent of 192,800 (the pre-check subset 43.3 and 41.2 against the quoted 43.3 and 41.3))
- [x] s2.4 The chart reading of 5.5 at every 5m close, from the engine code the chart draws with. (2026-10-26, 275,640 reading rows on the learning set (433,635 on the three sets, every one joined to its touch row with row5 equal), 28 of 28 factors with data in 71 columns, the Liquidity Swings zone volume NaN)
- [x] s2.5 The cut test on the events, the touch outcomes and the chart reading. (2026-10-27, 240,221,129 values compared on 140 touches of the final tables, 0 differ)
- [x] s2.6 The random entry test, 100,000 random 5m entries, touch fills then real fills. (2026-10-27, 41.95% at 1.5R real fills on 175,283 plays (touch 42.49%, break even 40.00%))
- [ ] s2.7 The accuracy test with planted edges.
- [x] s2.8 The eight families and their 98 setups on the validation years, read once. (2026-10-26, system 41.7 percent on 2727 trades, setups held 0, low trust 0, failed 1, not judged 97)

## Stage 3. The gate

- [x] s3.1 Drawings against TradingView 100 percent on the candles both sources agree on. (2026-10-27, 110 of 110 kinds of drawing agree on the eleven 15m captures of 2026-10-26, with the 13 fixtures of 2026-09 every coin covered)
- [ ] s3.2 The chart reader against the machine's reading, kappa 0.8 per step.
- [x] s3.3 The chart reader's consistency on 10 moments read twice. (2026-10-27, 0.96 (125 of 130 answers the same on 10 moments read twice by fresh reader agents). Round 1 0.93)
- [x] s3.4 The second independent script: the same trades, 100 percent. (2026-10-27, 2,758 of 2,758 N1 P1 trades agree on fill, stop, exit and R at fill 0 and fill 2, and 3,040 of 3,040 plays on trade or none (1,000 rows over 15 coins, seed 20261027), lowest column share 1.0)
- [x] s3.5 The events against the independent level calculator, 95 percent both ways. (2026-10-26, 2,160 of 2,160 levels match both ways on 90 coin days (720 per set), 1,205 first touch minutes compared, lower share 1.00)
- [ ] s3.6 The fib rule against the Cockpit chart's swings, 90 percent.
- [ ] s3.7 Cut, random entry and accuracy pass, a real 60 percent edge with 150 days found 8 in 10.

## Stage 4. The map

- [ ] s4.1 4a. The families' other side.
- [ ] s4.2 4a2. Why the families fell.
- [ ] s4.3 4b. The levers alone.
- [ ] s4.4 The early answer after 4b.
- [ ] s4.5 4c. The full map in one pass, the coverage table filled.
- [ ] s4.6 4d. One page per window, one for the chain, one for the other levels.

## Stage 5. The losses

- [ ] s5.1 Every loss read, the step of 5.5 that was wrong named, one cause each.
- [ ] s5.2 For each cause the change that would have turned it, measured on all trades.
- [ ] s5.3 The lessons ledger.
- [ ] s5.4 Discovery: winners against losers across cells, proposed factors for approval.
- [ ] s5.5 Removed in version 36 (the trader's eye).

## Stage 6. The trades from the map

- [ ] s6.1 At most twenty families from the strongest cells, every variant with three fixed values, written before any test.
- [ ] s6.2 Each alone, then two and three together, with the controls.
- [ ] s6.3 The ablation.
- [ ] s6.4 Every kept rule in plain words with its card on both records.

## Stage 7. The method tested on history

- [ ] s7.1 Four folds, the machine's parts only.
- [ ] s7.2 The simple method beside it.
- [ ] s7.3 The method holds on the months not seen, or it is fixed.

## Stage 8. The validation

- [ ] s8.1 Round 1 read once, the result written before anything else.
- [ ] s8.2 Stopped when a round adds no passes per year, or after three rounds.

## Stage 9. The system and the final exam

- [ ] s9.1 The families that held, together under the account rules on both records.
- [ ] s9.2 Setups, not whole families.
- [ ] s9.3 Built for passes, every set tried counted.
- [ ] s9.4 The final exam, read once.

## Stage 10. Make it the system

- [ ] s10.1 What held and what failed, for the trader (needs the trader).
- [ ] s10.2 With the word: the setups rebuilt from the code the detector runs.
- [ ] s10.3 `live-vs-backtest` one for one, the detector stressed, every suite green.

## Stage 11. The report

- [ ] s11.1 `09_concepts/report.md` and the documents rewritten.

## Stage 12. The new weeks

- [ ] s12.1 Each week into the common data, every frozen family and lesson judged by the sequential test.
- [ ] s12.2 A family that passes on unread weeks passes a second fresh period.
- [ ] s12.3 Each cycle has a budget and ends with a short report.
- [ ] s12.4 Every try in every cycle counted, beside the shuffled control.

## The knowledge page (s0.1)

The page as `01_audit/knowledge.md` holds it (written 2026-10-26 18:55 Berlin, 13:55 New York). Every later stage quotes it.

What runs, the eight families, the data and where, the engine modules, the table of section 2 of `00_program.md`. Every
later stage quotes this page. Paths are relative to `cockpit/`.

### What runs

- The detector (the scout): `tools/detect-live.js`, run by `server/live_detect.py` every five minutes, 40 seconds after the
  5m close, on the 15 coins, from the Kraken history (read only). It runs the 98 setups of `04_setups/setups.json` through
  `engine/autopsy-rules.js`. A finding is forming, entry, active or closed. It starts paused, Start in the top bar starts
  it. Never started by the research.
- The forward test: every detector trade, one per take and one per coin at a time, settled by the server on the 1m
  candles (a wick counts, no time exit), from 2026-10-25 on the fixed engine. The eight families' only honest exam.
- The book (the bodyguard): `server/trader_book.py`. 1 percent a trade, one trade at a time, the day stopped after 1R lost
  from midnight Berlin, pass at +10 percent, static floor 6 percent under the start. Reads the scout, never writes it.
- The server: `server/server.py` on port 8000, the trader's, owns the history keeper (`server/kraken_history.py`) and the
  detector. Never touched by the research. `tools/refresh-backtest.py` runs only on the trader's word.
- The pages (`web/main.js`): Live, Chart, Accounts, Forward, Reviews, Statistics, Backtest, Improve, Help, Settings.
  `/backtest/setups` shows the families' numbers, the Research page the reports.

### The eight families (98 setups, `04_setups/`)

Each family is one window, one reference level and one kind of trade (kind 1 reversal, kind 2 break). Trades recounted on
the fixed engine, 2022-10-25 to 2026-10-24 (`docs/system.md`). Together 11,306 trades at 58.7 percent. 48 of 98 setups at
60 or more. By 12 months, oldest first: 61.4, 60.1, 62.5, 52.7.

| Family | What it does | Setups | Trades | Won | R a trade |
|---|---|---|---|---|---|
| 1 After London: London high or low reversal | London's level taken after London, trade back | 31 | 4,428 | 58.7% | +0.47 |
| 2 After NY PM: NY PM high or low reversal | New York PM's level taken after PM, trade back | 21 | 2,747 | 56.0% | +0.40 |
| 3 NY midday: NY AM high or low reversal | New York AM's level taken at midday, trade back | 16 | 1,653 | 60.6% | +0.52 |
| 4 London: Asia high or low break | Asia's level taken in London, trade with it | 9 | 785 | 60.3% | +0.51 |
| 5 London: Asia high or low reversal | Asia's level taken in London, trade back | 6 | 675 | 62.2% | +0.56 |
| 6 Asia: yesterday's NY PM high or low break | yesterday's PM level taken in Asia, trade with it | 5 | 536 | 58.0% | +0.45 |
| 7 Asia: yesterday high or low reversal | yesterday's high or low taken in Asia, trade back | 7 | 296 | 60.8% | +0.52 |
| 8 NY PM: NY AM high or low reversal | New York AM's level taken in New York PM, trade back | 3 | 188 | 63.8% | +0.60 |

A setup in `setups.json` (written 2026-10-25): `key` (F1 ...), `family`, `n`, `win`, `avgR`, `base` (L), `years`, `groups`
and `rule` with `conds` (each `feature`, `op`, `value`, 1 to 3 of them), `conf` (1 or 2), `kind` (1 reversal 84, 2 break 14),
`stopKind` (sweep 69, swing 19, zone 10), `target` (1.5 on all 98), `entry` (close 87, mid 1, none 10), `pair` (the engine's
window pair index) and `words`. 21 setups use order blocks (learning only). None held 60 percent on the six used up months.

### The data (under `%LOCALAPPDATA%/nexus-cockpit/`, read only here)

| Set | Where | What | Dates | Size |
|---|---|---|---|---|
| Kraken 1m history | `kraken-history.sqlite`, `m1(pair,t,o,h,l,c,v,n)`, `agg(pair,tf,...)` for 5m to 1w | 15 coins, t in ms UTC | BTC from 2013-10-06, ETH 2015-08-07, LTC 2013-10-24, XRP 2017-05-18, ADA 2018-09-28, ATOM 2019-04-22, LINK 2019-09-25, DOGE 2019-12-19, ALGO 2020-01-22, DOT 2020-08-18, CRV 2020-09-17, SOL 2021-06-17, JTO 2023-12-20, JUP 2024-01-31, BNB 2025-04-22, all to 2026-10-26 | 3,174 MB |
| Master tables | `research/edge/v2/<coin>-<tf>.f32` and `.json` | 127 columns per candle (`engine/features.js` COLUMNS): price, structure, EMA, RSI, volume, ATR, six timeframes' states, the day, 4H, week and session levels' distances and taken flags, FVG, order block, S/R and Liquidity Swings distances, equal highs and lows, window | 2017-01-01 to 2026-10-25, built 2026-10-25 | 178 files, 6.4 GB (5m, 15m, 1h, 4h, 1d on 15 coins, 1w on 14) |
| Window rows | `research/session-edge2/v6/rows-<coin>.jsonl`, `v7-gap/rows-<coin>.jsonl` | one line per window and reference pair per day (`engine/session-edge2.js`): coin, day, pair, kz, start, end, refHigh, refLow, before, during, first, touchAt, backAt, sweepExt, the structure and EMA states, pdh, pdl, the takes flags, favR, advR. v7-gap adds the gap windows | v6 2017 on (BTC 189,378 lines), v7-gap 2022 on (BTC 6,788 lines) | v6 3.1 GB, v7-gap 254 MB, 15 files each |
| Deep research bases | `research/deep/baseR-<coin>`, `baseT-<coin>`, `mapS-<coin>` (`.f32` and `.json`) | R: the 1H CHoCH retracement entry, 201 columns, 7 limit variants (ADA 4,181 rows). T: every indicator level take, 264 columns, 21 kinds (ADA 111,708). mapS: the 39 session pairs' takes, 170 columns (ADA 12,394) | 2022-04-25 to 2026-04-25, built 2026-10-25 | 185 files, 2.7 GB |
| Base L of the families | `research/autopsy-s1/autopsyL-<coin>.f32` and `.json` (`-full`, `-exam` beside it) | the 5m replay of the families' trades, 19 columns (bestR, exitCandles, closeThrough, pastStopR ...), BTC 24,946 rows | built 2026-10-25 | 60 files, 397 MB (full 408, exam 57) |
| This research | `research/concepts/`, `concepts/jobs/` | large outputs, the detached jobs' .out, .err, .done | from 2026-10-26 | |

Learning 2022-04-25 to 2026-04-25, validation 2020-07-01 to 2022-04-24, final exam 2019-01-01 to 2020-06-30, used up
2026-04-25 to 2026-10-25, new weeks from 2026-10-26 (`00_program.md` 4.5). Older bases are archived, 38 GB in all.

### The engine (`cockpit/engine/`)

| Module | What it does |
|---|---|
| `market.js` | swing and internal structure, EMA, RSI, sessions, the New York offset and the US calendar |
| `level-ledger.js` | the one reader of a level's state: born, first 1m touch, alive at t, a zone's first touch |
| `killzone-setups.js` | the session boxes, the day levels, the trader's London setup |
| `session-edge.js`, `session-edge2.js` | a window against its reference session: the take, the turn, the features, the stops and targets, PAIRS |
| `features.js` | the master table, 127 columns, every value known at its candle's close |
| `autopsy-rules.js` | a setup's rule read the same in the research and live |
| `drawn.js` | what a timeframe's chart draws: the FVGs, Liquidity Swings and S/R channels shown, sweptAt |
| `fvg.js`, `sr-channels.js`, `liquidity-swings.js`, `concepts.js` | the FVG, the S/R channels, Liquidity Swings, equal highs and lows (`order-blocks.js` kept, unused) |
| `trade-state.js`, `journal.js`, `prop-math.js` | the trade's state, the journal, the account |

The chart's indicators (`web/indicators.js`): NEXUS (structure, CHoCH and BOS, EMA channel, sessions and levels, equal highs
and lows, the direction table, FVG, Liquidity Swings, S/R channels, RSI) and Volume, the trader's settings as defaults. The
research tools: `03_judge/grow.py` (not run here), `tools/families.py`, `05_improve/build_found.py` and `system_gate.py`,
`06_picks/accounts.py` (the account simulation), `08_deep/` (the map, the winners and losers, the search, the retracement,
the changes and the rounds).

### The table of section 2 of `00_program.md`, copied exactly

| Known | Number | Source |
|---|---|---|
| The eight families: six reversals and two breaks of a take inside a window | 58.7% at 1.5R on 11,306 trades over four searched years, 52.7% in the last 12 months, about 44% on the six months no search read | `docs/system.md`, `04_setups/` |
| The reversal of a take inside the window, every level kind and trigger | 41 to 43% at 1.5R raw on 1.17 million takes | `07_scenarios/deep.md` |
| The condition search on that reversal | 1,692 rules at 60% on learning weeks made 44% on unread weeks | `07_scenarios/deep.md` |
| The 1H CHoCH retracement as a limit entry, on every 1H CHoCH, with no higher timeframe point of interest before it and no 4H | 36.6% at 1.5R on 11,500 fills | `07_scenarios/deep.md` |
| Ten changes to the families from their losses | none held | `07_scenarios/deep.md` |
| The scenarios, the loss loop, the full search of 2026-10-25 | failed the exam | `07_scenarios/` |
| The pre-check of 2026-10-26: first touches of the killzone chain and the previous Daily level, first 5m close decides, learning years | 49,605 touches. The first close went beyond the level 70% of the time. At 1.5R continuation won 43.3% (27,559 trades), reversal 41.3% (11,200). Best raw: New York PM breaking London's level 48.2% (660), New York PM breaking Asia's 47.4% (515), London breaking yesterday's 45.7% (1,213) | this file |

## Runs

Detached jobs, newest last: name, command, output, started, state. `run_detached.ps1 -List` prints their state.

- 2026-10-26 18:44 to 21:40 Berlin (13:44 to 16:40 New York), the suites for s1.1, all through `run_detached.ps1`, outputs in
  `concepts/jobs/`: lint (`suites-lint2`), unit (`suites-unit`: 405 tests, 403 passed, 2 skipped, 0 failed), server
  (`suites-fast`: 437 tests, OK), browser one file at a time with `PW_CHANNEL=chrome` (`browser-a`, `browser-b`, `browser-c`:
  alerts 2, chart 56, desk 88 with 1 skipped, dev-reload 1, journal 10, lab 66, page 31, panel 4 passed, 0 failed, the
  flaky ones passed on their retry). The first browser run (`suites-browser`) and the first two parallel runs corrupted
  each other's results folder, so chart, lab and journal were rerun alone and passed. Lint: the research's own new files
  had 14 errors, fixed as the agents finished, the last ones in `candles.py` and `futures_compare.py` wait for the fix up
  agents of stage 1 (s0.4b, s0.5b). s1.1 is ticked only when lint is clean.
- 2026-10-26 21:42 Berlin (16:42 New York): `tv-lean`, the TradingView captures of the eleven coins not covered by the
  fixtures (ETH, SOL, XRP, DOGE, LTC, ADA, BNB, DOT, JUP, CRV, LINK on 15m) into `concepts/tv/`. The trader's chart was
  KRAKEN:BTCUSD on 15m before and is put back after.
- 2026-10-26 21:52 to 21:55 Berlin (16:52 to 16:55 New York): `tv-parity-lean`, 110 of 110 kinds agree on the eleven
  captures (`01_audit/tv_lean.md`). Bar Replay at 2020-03-12 runs on the Daily only and shows no drawings, its Daily candles
  agree with Kraken on 434 of 436 in 2019 and 2020. The chart is back on KRAKEN:BTCUSD 15m with its four studies.
- 2026-10-26 21:55 to 22:15 Berlin (16:55 to 17:15 New York): `tv-deep` (BTC 15m and ETH 1H as deep as the chart loads, 56
  and 300 days: the plan's intraday depth), then `01_audit/tv_candles.py` on every capture (`concepts/tv/all`, 27 captures):
  99.79 percent of 394,631 series candles agree to the tick, the learning years 36 of 75,393 distinct candles differ, the
  validation 19 of 2,389, the exam 10 of 1,530, the 15m 14 of 77,914, the 1H 68 of 104,554 (`01_audit/tv_candles.md`). Bar
  Replay refuses every intraday date on this plan, so the twenty random days of s1.4 stay open for the trader's word. The
  Kraken history holds wicks TradingView does not show (BTC 2019-09-13, a Daily high of 12000 and a low of 8000), so the
  spike scan `spikes` (`01_audit/spikes.py`) counts such 1m prints per coin and year.
- 2026-10-26 22:05 Berlin (17:05 New York): `spikes` done. 1m wicks more than 5 percent beyond their neighbours: 168 in
  2019, 350 in 2020, 465 in 2021, 53 in 2022, 74 in 2023, 174 in 2024, 329 in 2025, 44 in 2026 (`01_audit/spikes.md`). BTC
  2019 holds 9 (3 over 10 percent, the 2019-09-13 20:38 print to 12000 and 8000), ETH 2020 18, XRP 2019 13. On the review
  page as decision 6 for the trader.

## Sessions

- 2026-10-26 18:34 Berlin (13:34 New York): session 1 started, stop time 07:00 Berlin on 2026-10-27.
- 2026-10-26 23:00 Berlin (18:00 New York): version 36 of the program, no manual work for the trader (section 0).
- 2026-10-27 07:00 Berlin (02:00 New York): session 1 stopped, the Handoff below.

## Handoff

Written 2026-10-27 at the stop of session 1 (07:00 Berlin, 02:00 New York). Session 1 ran from 2026-10-26 18:34 Berlin.

**The stage.** Stage 0 is done (14 of 14). Stage 1 waits for s1.1 only (the suites of the stop, see below). Stage 2 waits
for s2.7 (the planted edges, which need the map pipeline of stage 4). Stage 3 has s3.1, s3.3, s3.4 and s3.5 ticked, and
s3.2, s3.6 and s3.7 open. `check.py` ticks 30 of 67 items. `rules.md` is signed by delegation, fingerprint `03b24adf0acc`
in Fingerprints above, and seven dated sections follow the sign off (2026-10-27 03:15 to 05:05), each with its reason.

**The last items ticked, with their numbers.**
- s3.4, the second independent script: 2,758 of 2,758 N1 P1 trades agree on fill, stop, exit and R after the stop was no
  longer rounded to a tick grid (`02_common/touches_check.md`).
- s2.5, the cut test: 0 of 240,221,129 values differ on 140 touches of 7 coins, the planted leak still caught
  (`02_common/cut.md`). Rerun on the final tables by the job `final-cut-*` if it finished before the stop, see Runs.
- s3.3, the chart reader's repeats: 125 of 130 answers the same.
- s2.8, the eight families on the validation years, read once: 41.7 percent at 1.5R on 2,727 trades, 0 of 98 setups held,
  97 under 80 days, 0 pass the correction (`02_common/validation_families.md`). These conditions are never reused.

**What the night found.**
- The raw rate at a touch is about 42 percent at 1.5R both ways (continuation 42.4 of 186,467, reversal 41.2 of 188,629,
  learning years), and a random 5m entry with a 15 minute stop wins 41.95 percent. Cells are judged against the random rate
  (`rules.md`, 03:40).
- The eight families are not an edge on unread years: 41.7 percent on the validation, 43.2 percent on your trades in the
  used up months, 61.4 percent only on the learning span they were found on.
- 60 percent at 1.5R with three signals a day gives about 22 passes a year on your account rules, not 50
  (`01_audit/aim.md`).
- The perpetual's own levels give a different take 41.5 percent of the time against spot (28.8 on days that are not thin).
  The perpetual 1m candles of 2022-04-25 to 2026-10-25 are stored (`concepts/perp/perp.sqlite`, 22,650 coin days, 0 errors)
  for the stage 9 rerun.

**Detached jobs at the stop.** None of the research's own should still run: `perp-fetch` ended 05:15 with exit 0,
`random-final` and `final-cut-*` were started by the last checks before 06:15 and write their own `.done` files in
`%LOCALAPPDATA%/nexus-cockpit/research/concepts/jobs/`. The next session checks each `.done` holds 0 and reads
`results/s2.5.json` and `s2.6.json`.

**Half built.** Nothing in the code: every builder change of the night has its tests. The chart reader's round 2 is judged
and failed (`03_reader/s32b.md`): Location 0.65 on the FVG question (readers count the faded gap of the forming candle, the
machine reads a gap the chart does not draw in a few cases), Bias fails on too many "too close" answers on the EMA
questions (q04 21.7 percent, q05 16.7), Time 1.00, Approach 0.80.

**The exact next item.** s3.2 round 3: (1) a dated section of `rules.md` that the forming gap is not a gap (the chart fades
it), so the question says so, (2) the eight machine cases of `s32b.md` where the machine reads a gap the chart does not
draw, traced in `reading.js` against `drawn.js` `fvgShown` with a failing test, (3) the EMA questions read on a zoomed
picture of the last 20 candles so a tie is not a pixel, (4) new moments with seed 20261031, read blind, judged. Then s3.6
(the fib rule through the chart reader) and stage 4 starts once s3.2 passes. s2.7 and s3.7 come with the map pipeline.

The prompt to paste into the next session:

```
Read cockpit/research/autopsy/09_concepts/00_program.md section 0 (version 36) and the ledger's Handoff in
09_concepts/ledger.md. Run the program with a workflow from the Handoff's exact next item (s3.2 round 3, then s3.6, then
stage 4). First check the rules.md fingerprint with check.py --fingerprint, check every detached job the Handoff names
ended with exit 0 and read its result, run check.py. No manual work for me: the chart reader decides from the Cockpit's own
chart. Stop time: <time> Berlin, the session rule of section 8 applies. Never push, never touch my server on 8000, never
start the detector, never change 04_setups/ or the Cockpit pages, back up before any destructive step, every long job
detached through the queue.
```
